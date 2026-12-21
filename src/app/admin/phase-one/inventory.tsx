import Image from "next/image";
import { useState, type FormEvent } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  Input,
  Modal,
} from "@/components/ui";
import type { Item, Props, Variant } from "./model";

const split = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ),
];
const key = (color: string, size: string) => JSON.stringify([color, size]);
const photos = [
  "1521572163474-6864f9cf17ab",
  "1523275335684-37898b6baf30",
  "1542291026-7eec264c27ff",
  "1548036328-c9fa89d128fa",
].map((file) => "/demo/" + file + ".jpg");

function validPhoto(url: string) {
  return (
    /^\/demo\/[\w.-]+\.(jpg|jpeg|png|webp|avif)$/i.test(url) ||
    (url.startsWith("https://") && URL.canParse(url))
  );
}

export default function Inventory(props: Props) {
  const { data, ky, busy } = props;
  const [draft, setDraft] = useState<Item | null>(null);
  const [query, setQuery] = useState("");
  const items = data.products.filter((p) =>
    [
      p.name,
      p.brand,
      p.category,
      ...p.variants.flatMap((v) => [v.size, v.color]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-44 flex-1">
          <Search
            size={17}
            className="absolute top-3.5 left-3 text-stone-400"
          />
          <Input
            className="min-h-11 pl-10"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              ky ? "Аты, бренд же категория" : "Название, бренд или категория"
            }
          />
        </label>
        <Button
          disabled={busy}
          onClick={() =>
            setDraft({
              id: "",
              name: "",
              brand: "",
              category: "",
              price: 0,
              cost: 0,
              photo: photos[0],
              specs: {},
              variants: [],
            })
          }
        >
          <Plus size={17} />
          {ky ? "Товар кошуу" : "Добавить товар"}
        </Button>
      </div>
      <Card className="divide-y divide-stone-100">
        {!items.length && (
          <p className="p-6 text-center text-sm text-stone-500">
            {ky ? "Товар табылган жок" : "Товары не найдены"}
          </p>
        )}
        {items.map((p) => {
          const total = p.variants.reduce((sum, v) => sum + v.stock, 0);
          return (
            <button
              type="button"
              key={p.id}
              disabled={busy}
              onClick={() => setDraft(p)}
              className="flex w-full items-center gap-3 p-3 text-left hover:bg-stone-50 sm:gap-5 sm:p-4"
            >
              {validPhoto(p.photo) && (
                <Image
                  src={p.photo}
                  unoptimized
                  alt=""
                  width={60}
                  height={72}
                  className="h-16 w-14 rounded-xl bg-stone-100 object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{p.name}</div>
                <div className="truncate text-xs text-stone-500">
                  {[p.brand, p.category].filter(Boolean).join(" · ")}
                </div>
                <div className="mt-1 truncate text-xs text-stone-500">
                  {[...new Set(p.variants.map((v) => v.size))].join(" · ")}
                </div>
              </div>
              <div className="text-right">
                <div className="mb-1 text-sm font-semibold tabular-nums">
                  {p.price.toLocaleString("ru-RU")} сом
                </div>
                <Badge tone={total ? "green" : "red"}>
                  {total} {ky ? "даана" : "шт."}
                </Badge>
              </div>
              <Pencil size={16} className="hidden text-stone-400 sm:block" />
            </button>
          );
        })}
      </Card>
      {draft && <Editor {...props} item={draft} close={() => setDraft(null)} />}
    </div>
  );
}

function Editor({
  item,
  data,
  save,
  busy,
  ky,
  close,
}: Props & { item: Item; close: () => void }) {
  const [photo, setPhoto] = useState(item.photo);
  const [specs, setSpecs] = useState(Object.entries(item.specs));
  const [colors, setColors] = useState(
    [...new Set(item.variants.map((v) => v.color))].join(", "),
  );
  const [sizes, setSizes] = useState(
    [...new Set(item.variants.map((v) => v.size))].join(", "),
  );
  const [stock, setStock] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      item.variants.map((v) => [key(v.color, v.size), String(v.stock)]),
    ),
  );
  const [error, setError] = useState("");
  const rows = split(colors),
    columns = split(sizes);
  const locked = new Set([
    ...data.tickets.flatMap((t) => t.lines.map((l) => l.variant)),
    ...data.promos.map((p) => p.gift),
  ]);
  const referenced =
    item.variants.some((v) => locked.has(v.id)) ||
    data.collections.some((c) => c.products.includes(item.id)) ||
    data.promos.some(
      (p) => p.scope === "products" && p.targets.includes(item.id),
    ) ||
    data.tickets.some((t) => t.lines.some((l) => l.product === item.id));
  const lockedCategory =
    data.promos.some(
      (p) => p.scope === "category" && p.targets.includes(item.category),
    ) &&
    !data.products.some(
      (p) => p.id !== item.id && p.category === item.category,
    );
  const removeLabel = ky ? "Өчүрүү" : "Удалить";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    if (!get("name") || !get("category") || !validPhoto(photo.trim()))
      return setError(
        ky
          ? "Атын, категориясын жана сүрөт шилтемесин текшериңиз"
          : "Проверьте название, категорию и ссылку на фото",
      );
    const entries = specs
      .map(([k, v]) => [k.trim(), v.trim()])
      .filter(([k, v]) => k || v);
    if (
      entries.some(([k, v]) => !k || !v) ||
      new Set(entries.map(([k]) => k)).size !== entries.length
    )
      return setError(
        ky
          ? "Ар бир касиетке уникалдуу ат жана маани бериңиз"
          : "Заполните характеристики и уберите повторяющиеся названия",
      );
    const variants: Variant[] = [];
    for (const color of rows)
      for (const size of columns) {
        const value = stock[key(color, size)];
        if (!value) continue;
        const old = item.variants.find(
          (v) => v.size === size && v.color === color,
        );
        variants.push({
          id: old?.id ?? crypto.randomUUID(),
          color,
          size,
          stock: Number(value),
        });
      }
    if (!variants.length)
      return setError(
        ky
          ? "Түстү, өлчөмдү жана санын киргизиңиз"
          : "Укажите цвет, размер и остаток хотя бы одного варианта",
      );
    const removed = item.variants.filter(
      (v) => !variants.some((n) => n.id === v.id),
    );
    if (removed.some((v) => locked.has(v.id)))
      return setError(
        ky
          ? "Сатууда же акцияда колдонулган вариантты өчүрүүгө болбойт"
          : "Нельзя удалить вариант из продажи или акции. Восстановите его и укажите остаток 0.",
      );
    if (
      removed.length &&
      !confirm(
        (ky ? "Бул варианттарды өчүрөсүзбү? " : "Удалить эти варианты? ") +
          removed.map((v) => v.color + " / " + v.size).join(", "),
      )
    )
      return;
    const product: Item = {
      id: item.id || crypto.randomUUID(),
      name: get("name"),
      brand: get("brand"),
      category: get("category"),
      price: Number(get("price")),
      cost: Number(get("cost")),
      photo: photo.trim(),
      specs: Object.fromEntries(entries),
      variants,
    };
    if (
      await save({
        products: item.id
          ? data.products.map((p) => (p.id === item.id ? product : p))
          : [product, ...data.products],
      })
    )
      close();
    else
      setError(
        ky
          ? "Сакталган жок. Маалыматты текшериңиз"
          : "Не удалось сохранить. Проверьте данные.",
      );
  }
  async function remove() {
    if (
      referenced ||
      lockedCategory ||
      !confirm(removeLabel + " «" + item.name + "»?")
    )
      return;
    if (await save({ products: data.products.filter((p) => p.id !== item.id) }))
      close();
    else setError(ky ? "Өчүрүлгөн жок" : "Не удалось удалить");
  }
  return (
    <Modal
      open
      wide
      title={item.id ? item.name : ky ? "Жаңы товар" : "Новый товар"}
      onClose={() => !busy && close()}
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label={ky ? "Аты" : "Название"} className="col-span-2">
            <Input required name="name" defaultValue={item.name} />
          </Field>
          <Field label="Бренд">
            <Input name="brand" defaultValue={item.brand} />
          </Field>
          <Field label="Категория">
            <Input
              required
              name="category"
              readOnly={lockedCategory}
              defaultValue={item.category}
              list="categories"
            />
          </Field>
          <datalist id="categories">
            {[...new Set(data.products.map((p) => p.category))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </datalist>
          <Field label={ky ? "Баасы, сом" : "Цена, сом"}>
            <Input
              required
              name="price"
              type="number"
              min="1"
              defaultValue={item.price || ""}
            />
          </Field>
          <Field label={ky ? "Өздүк наркы, сом" : "Себестоимость, сом"}>
            <Input
              required
              name="cost"
              type="number"
              min="0"
              defaultValue={item.cost}
            />
          </Field>
        </div>
        <div>
          <Field
            label={ky ? "Сүрөт • HTTPS же /demo/" : "Фото • HTTPS или /demo/"}
          >
            <Input
              required
              value={photo}
              onChange={(e) => setPhoto(e.target.value)}
            />
          </Field>
          <div className="mt-2 flex gap-2">
            {photos.map((src, i) => (
              <button
                type="button"
                key={src}
                onClick={() => setPhoto(src)}
                aria-pressed={src === photo}
                className="rounded-lg aria-pressed:ring-2 aria-pressed:ring-emerald-700"
              >
                <Image
                  src={src}
                  alt={(ky ? "Сүрөт " : "Фото ") + (i + 1)}
                  width={48}
                  height={48}
                  className="size-12 rounded-lg object-cover"
                />
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          {specs.map((pair, i) => (
            <div key={i} className="flex items-center gap-2">
              {pair.map((value, j) => (
                <Input
                  key={j}
                  value={value}
                  placeholder={
                    j
                      ? ky
                        ? "Маани"
                        : "Значение"
                      : ky
                        ? "Касиет"
                        : "Характеристика"
                  }
                  onChange={(e) =>
                    setSpecs(
                      specs.map((row, r) =>
                        r === i
                          ? (row.map((cell, c) =>
                              c === j ? e.target.value : cell,
                            ) as [string, string])
                          : row,
                      ),
                    )
                  }
                />
              ))}
              <Button
                variant="ghost"
                aria-label={removeLabel}
                onClick={() => setSpecs(specs.filter((_, r) => r !== i))}
              >
                <X size={16} />
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => setSpecs([...specs, ["", ""]])}
          >
            <Plus size={16} />
            {ky ? "Касиет кошуу" : "Добавить характеристику"}
          </Button>
        </div>
        <div className="space-y-3 rounded-xl bg-stone-50 p-3">
          <h3 className="font-semibold">
            {ky ? "Кампадагы калдык" : "Остатки по вариантам"}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={ky ? "Түстөрдү үтүр менен бөлүңүз" : "Цвета через запятую"}
            >
              <Input
                required
                value={colors}
                placeholder={ky ? "Ак, Кара" : "Белый, Чёрный"}
                onChange={(e) => setColors(e.target.value)}
              />
            </Field>
            <Field
              label={
                ky ? "Өлчөмдөрдү үтүр менен бөлүңүз" : "Размеры через запятую"
              }
            >
              <Input
                required
                value={sizes}
                placeholder="S, M, L"
                onChange={(e) => setSizes(e.target.value)}
              />
            </Field>
          </div>
          <p className="text-xs text-stone-600">
            {ky
              ? "Бош уяча вариантты алып салат. Товар түгөнсө, 0 жазыңыз."
              : "Пустая ячейка исключает вариант. Если он закончился, укажите 0."}
          </p>
          {!!rows.length && !!columns.length && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>{ky ? "Түс" : "Цвет"}</th>
                    {columns.map((size) => (
                      <th className="px-1" key={size}>
                        {size}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((color) => (
                    <tr key={color}>
                      <th className="pr-2 font-medium">{color}</th>
                      {columns.map((size) => {
                        const id = key(color, size);
                        return (
                          <td key={size} className="min-w-24 p-1">
                            <Input
                              type="number"
                              min="0"
                              placeholder="—"
                              aria-label={color + " / " + size}
                              value={stock[id] ?? ""}
                              onChange={(e) =>
                                setStock({ ...stock, [id]: e.target.value })
                              }
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {item.id && (referenced || lockedCategory) && (
          <p className="text-xs text-stone-500">
            {ky
              ? "Товар же категория колдонууда. Өчүрүү мүмкүн эмес."
              : "Товар или категория используются в продаже, подборке или акции. Удаление недоступно."}
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap justify-end gap-2">
          {item.id && (
            <Button
              variant="danger"
              aria-label={removeLabel}
              className="mr-auto"
              disabled={busy || referenced || lockedCategory}
              onClick={remove}
            >
              <Trash2 size={16} />
            </Button>
          )}
          <Button variant="ghost" disabled={busy} onClick={close}>
            {ky ? "Жабуу" : "Отмена"}
          </Button>
          <Button type="submit" disabled={busy}>
            {ky ? "Сактоо" : "Сохранить"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
