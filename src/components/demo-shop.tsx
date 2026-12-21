"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ChartNoAxesCombined,
  Check,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Store,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import { money } from "@/lib/format";

const products = [
  {
    ru: "Кроссовки",
    ky: "Кроссовка",
    image: "1542291026-7eec264c27ff",
    stock: 9,
    price: 4200,
    cost: 2800,
  },
  {
    ru: "Часы",
    ky: "Саат",
    image: "1523275335684-37898b6baf30",
    stock: 5,
    price: 3200,
    cost: 2300,
  },
  {
    ru: "Сумка",
    ky: "Сумка",
    image: "1548036328-c9fa89d128fa",
    stock: 8,
    price: 2700,
    cost: 1800,
  },
  {
    ru: "Футболка",
    ky: "Футболка",
    image: "1521572163474-6864f9cf17ab",
    stock: 16,
    price: 1100,
    cost: 700,
  },
];
const historySeed = [
  { i: 0, q: 1 },
  { i: 1, q: 1 },
];
const empty = products.map(() => 0);
const week = [9800, 16300, 13200, 21500, 18200, 24900, 29200];

function Trend({ extra }: { extra: number }) {
  const { lang, t } = useT();
  const values = week.map((v, i) => (i === 6 ? v + extra : v));
  const points = values.map((v, i) => [
    i * 80 + 6,
    112 - (v / values[6]) * 100,
  ]);
  const line = points.reduce(
    (path, [x, y], i) =>
      i
        ? path + ` C${x - 40} ${points[i - 1][1]} ${x - 40} ${y} ${x} ${y}`
        : `M${x} ${y}`,
    "",
  );
  return (
    <div className="mt-5">
      <svg
        aria-label={t("m.revenue")}
        role="img"
        viewBox="0 0 492 120"
        className="w-full overflow-visible"
      >
        <defs>
          <linearGradient id="demoTrend" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#68daaa" stopOpacity=".55" />
            <stop offset="1" stopColor="#68daaa" stopOpacity=".02" />
          </linearGradient>
        </defs>
        {[14, 46, 78, 110].map((y) => (
          <path
            key={y}
            d={`M6 ${y}h480`}
            stroke="#dce6df"
            strokeDasharray="4 4"
          />
        ))}
        <path d={line + " V119 H6 Z"} fill="url(#demoTrend)" />
        <path
          d={line}
          fill="none"
          stroke="#098262"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {points.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            fill="#098262"
            stroke="white"
            strokeWidth="2"
            r={i === 6 ? 6 : 4}
          >
            <title>{money(values[i])}</title>
          </circle>
        ))}
      </svg>
      <div className="flex justify-between text-[11px] text-[#5b7169]">
        {(lang === "ru" ? "Пн Вт Ср Чт Пт Сб Вс" : "Дш Шш Шр Бш Жм Иш Жк")
          .split(" ")
          .map((d) => (
            <span key={d}>{d}</span>
          ))}
      </div>
    </div>
  );
}

export function DemoShop({
  tab,
  onTab,
}: {
  tab: number;
  onTab: (tab: number) => void;
}) {
  const { lang, t } = useT();
  const ky = lang === "ky";
  const [cart, setCart] = useState(empty);
  const [sold, setSold] = useState(empty);
  const [recent, setRecent] = useState(historySeed);
  const [notice, setNotice] = useState(0);
  const sum = (items: number[], field: "price" | "cost") =>
    items.reduce((a, q, i) => a + q * products[i][field], 0);
  const extra = sum(sold, "price");
  const total = sum(cart, "price");
  const tabs = [ky ? "Сереп" : "Обзор", "Касса", "Витрина"];
  const reset = ky ? "Демону жаңылоо" : "Сбросить демо";
  function checkout() {
    if (tab === 1) {
      setSold(sold.map((q, i) => q + cart[i]));
      setRecent(
        [...cart.flatMap((q, i) => (q ? [{ i, q }] : [])), ...recent].slice(
          0,
          2,
        ),
      );
      setCart(empty);
      onTab(0);
    } else {
      onTab(1);
    }
    setNotice(tab);
  }
  return (
    <section
      id="demo"
      aria-label={ky ? "Демо дүкөн" : "Демо-магазин"}
      className="scroll-mt-4 rounded-3xl bg-[#d8f3e6] p-2 sm:p-5"
      style={{
        backgroundImage: "radial-gradient(#9fd4bb 0.8px, transparent 1px)",
        backgroundSize: "16px 16px",
      }}
    >
      <div className="rounded-2xl border border-[#cde1d7] bg-white p-4 text-sm shadow-[0_14px_36px_-18px_#15593e66] sm:p-6">
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-[#123d32] p-2 text-white">
            <Store size={18} />
          </span>
          <strong className="text-base tracking-tight">Ala-Too Store</strong>
          <span className="rounded-full bg-[#ddf8e9] px-2 py-1 text-[11px] font-semibold text-[#126448]">
            Демо
          </span>
          <button
            className="ml-auto rounded-full p-2 hover:bg-emerald-50"
            type="button"
            title={reset}
            aria-label={reset}
            onClick={() => {
              setSold(empty);
              setCart(empty);
              setRecent(historySeed);
              onTab(0);
              setNotice(0);
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
        <div className="my-5 grid grid-cols-3 rounded-xl bg-[#f2f5f2] p-1">
          {[ChartNoAxesCombined, ShoppingBag, Store].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={tab === i}
              onClick={() => {
                onTab(i);
                setNotice(0);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold sm:text-sm ${tab === i ? "bg-white text-[#123d32] shadow-sm" : "text-[#526a61] hover:text-emerald-800"}`}
            >
              <Icon size={16} className="hidden sm:block" />
              {tabs[i]}
            </button>
          ))}
        </div>
        {notice === 1 && tab === 0 && (
          <p
            role="status"
            className="mb-3 flex items-center gap-2 text-emerald-800"
          >
            <Check size={17} />
            {ky ? "Сатуу катталды" : "Продажа учтена"}
          </p>
        )}
        {tab === 0 ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              {[t("m.revenue"), t("m.profit")].map((label, i) => (
                <div key={label}>
                  <p className="text-xs text-[#526a61]">
                    {label} · {ky ? "7 күн" : "7 дней"}
                  </p>
                  <p className="mt-1 text-[clamp(16px,4.7vw,26px)] font-semibold tracking-tight">
                    {money(
                      i
                        ? 39100 + extra - sum(sold, "cost")
                        : week.reduce((a, b) => a + b, 0) + extra,
                    )}
                  </p>
                </div>
              ))}
            </div>
            <Trend extra={extra} />
            <h3 className="mt-5 border-b border-[#e9eeeb] pb-2 font-semibold">
              {t("d.recent_sales")}
            </h3>
            {recent.map(({ i, q }, index) => (
              <div
                className="mt-3 flex items-center gap-3 text-xs sm:text-sm"
                key={index}
              >
                <Image
                  unoptimized
                  width={36}
                  height={36}
                  src={`/demo/${products[i].image}.jpg`}
                  alt=""
                  className="rounded-lg"
                />
                {products[i][lang]}
                {q > 1 ? ` ×${q}` : ""}
                <span className="ml-auto font-semibold">
                  {money(products[i].price * q)}
                </span>
              </div>
            ))}
          </>
        ) : (
          <>
            <p role="status" className="mb-3 text-xs text-[#526a61]">
              {tab === 2
                ? ky
                  ? "Товарды тандап, буйрутма бериңиз."
                  : "Выберите товары и оформите пробный заказ."
                : notice === 2
                  ? ky
                    ? "Буйрутма келди. Сатууну ырастаңыз."
                    : "Заказ получен. Подтвердите продажу."
                  : ky
                    ? "Товар кошуп, сатууну каттаңыз."
                    : "Добавьте товары и проведите продажу."}
            </p>
            {products.map((p, i) => {
              const available = p.stock - sold[i];
              return (
                <div
                  key={p.image}
                  className="flex items-center gap-2 border-b border-[#edf1ee] py-2"
                >
                  <Image
                    width={46}
                    height={46}
                    unoptimized
                    src={`/demo/${p.image}.jpg`}
                    alt=""
                    className="rounded-lg"
                  />
                  <div className="mr-auto text-xs">
                    <strong>{p[lang]}</strong>
                    <div>
                      {money(p.price)}
                      {tab === 1 && (
                        <span className="text-[#536961]">
                          {" "}
                          · {available} {ky ? "даана" : "шт."}
                        </span>
                      )}
                    </div>
                  </div>
                  {[-1, 0, 1].map((delta) =>
                    delta === 0 ? (
                      <span key={delta}>{cart[i]}</span>
                    ) : (
                      <button
                        className="rounded-lg border border-[#dae8e0] p-2 hover:bg-emerald-50 disabled:opacity-30"
                        key={delta}
                        aria-label={`${delta > 0 ? "+" : "−"} ${p[lang]}`}
                        disabled={delta > 0 ? cart[i] >= available : !cart[i]}
                        onClick={() =>
                          setCart(cart.map((q, j) => (i === j ? q + delta : q)))
                        }
                      >
                        {delta > 0 ? <Plus size={14} /> : <Minus size={14} />}
                      </button>
                    ),
                  )}
                </div>
              );
            })}
            <button
              disabled={!total}
              className="mt-4 w-full rounded-xl bg-[#123d32] py-3 text-sm font-semibold text-white disabled:opacity-50"
              onClick={checkout}
            >
              {tab === 1
                ? ky
                  ? "Сатуу"
                  : "Провести продажу"
                : ky
                  ? "Буйрутма берүү"
                  : "Оформить заказ"}{" "}
              · {money(total)}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
