import type ExcelJS from "exceljs";

export interface ImportProduct { name: string; site_price: number; delivery_cost: number; markup: number }
export interface ImportMove { name: string; date: string; qty: number; unit_cost: number | null; unit_price: number | null; discount?: number }
export interface ImportResult { products: ImportProduct[]; purchases: ImportMove[]; sales: ImportMove[]; skipped: number; sheetsFound: string[] }

type Cell = ExcelJS.CellValue;

/** Formula cells carry their last calculated result; use that */
function value(v: Cell): unknown {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    if ("result" in v) return (v as { result: unknown }).result;
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("");
    if ("text" in v) return (v as { text: string }).text;
    if ("error" in v) return null;
  }
  return v;
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) && v.trim() !== "" ? n : null;
  }
  return null;
}

function toStr(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "";
}

function toDate(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === "number" && v > 20000 && v < 80000) {
    // Excel serial date
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  }
  if (typeof v === "string") {
    const m = v.trim().match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(v.trim())) return v.trim().slice(0, 10);
  }
  return null;
}

/** Map header text → column number by prefix */
function columns(ws: ExcelJS.Worksheet, wanted: Record<string, string[]>) {
  const found: Record<string, number> = {};
  ws.getRow(1).eachCell((cell, col) => {
    const h = toStr(value(cell.value)).toLowerCase();
    for (const [key, prefixes] of Object.entries(wanted)) {
      if (found[key] === undefined && prefixes.some((p) => h.startsWith(p))) found[key] = col;
    }
  });
  return found;
}

function sheet(wb: ExcelJS.Workbook, names: string[]) {
  return wb.worksheets.find((w) => names.includes(w.name.trim().toLowerCase()));
}

export async function parseWorkbook(data: ArrayBuffer): Promise<ImportResult> {
  const { default: Excel } = await import("exceljs");
  const wb = new Excel.Workbook();
  await wb.xlsx.load(data);

  const res: ImportResult = { products: [], purchases: [], sales: [], skipped: 0, sheetsFound: [] };
  const priceByName = new Map<string, { cost: number; price: number }>();

  const wsP = sheet(wb, ["товары", "products"]);
  if (wsP) {
    res.sheetsFound.push(wsP.name);
    const c = columns(wsP, { name: ["товар", "назван"], site: ["цена на сайте"], delivery: ["доставка"], markup: ["наценка"] });
    wsP.eachRow((row, i) => {
      if (i === 1 || c.name === undefined) return;
      const name = toStr(value(row.getCell(c.name).value));
      if (!name) return;
      const site = toNum(value(row.getCell(c.site ?? 0).value)) ?? 0;
      const delivery = toNum(value(row.getCell(c.delivery ?? 0).value)) ?? 0;
      const markup = toNum(value(row.getCell(c.markup ?? 0).value)) ?? 0;
      res.products.push({ name, site_price: site, delivery_cost: delivery, markup });
      priceByName.set(name.toLowerCase(), { cost: site + delivery, price: site + delivery + markup });
    });
  }

  const moves = (names: string[], target: ImportMove[], isSale: boolean) => {
    const ws = sheet(wb, names);
    if (!ws) return;
    res.sheetsFound.push(ws.name);
    const c = columns(ws, {
      date: ["дата", "date"], name: ["товар", "product"], qty: ["количество", "продано", "qty"],
      cost: ["себестоимость за единицу", "стоимость за единицу"], price: ["цена для магазина за единицу"], discount: ["скидка"],
    });
    if (c.date === undefined || c.name === undefined || c.qty === undefined) return;
    ws.eachRow((row, i) => {
      if (i === 1) return;
      const date = toDate(value(row.getCell(c.date).value));
      const name = toStr(value(row.getCell(c.name).value));
      const qty = toNum(value(row.getCell(c.qty).value));
      if (!date && !name && qty === null) return; // fully empty row
      if (!date || !name || !qty || qty <= 0) { res.skipped++; return; }
      const fallback = priceByName.get(name.toLowerCase());
      const m: ImportMove = {
        name, date, qty: Math.round(qty),
        unit_cost: (c.cost !== undefined ? toNum(value(row.getCell(c.cost).value)) : null) ?? fallback?.cost ?? null,
        unit_price: (c.price !== undefined ? toNum(value(row.getCell(c.price).value)) : null) ?? fallback?.price ?? null,
      };
      if (isSale) {
        let d = c.discount !== undefined ? toNum(value(row.getCell(c.discount).value)) ?? 0 : 0;
        if (d > 1) d = d / 100; // "10" meaning 10%
        m.discount = Math.min(Math.max(d, 0), 1);
      }
      target.push(m);
    });
  };

  moves(["поступления", "purchases"], res.purchases, false);
  moves(["продажи", "sales"], res.sales, true);
  return res;
}
