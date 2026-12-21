import type { State, Promo } from "./model";
export function seed(): State {
  const photos = [
    "1542291026-7eec264c27ff",
    "1521572163474-6864f9cf17ab",
    "1548036328-c9fa89d128fa",
    "1523275335684-37898b6baf30",
  ].map((id) => "/demo/" + id + ".jpg");
  const products = [
    "Кроссовки Sprint",
    "Футболка Basic",
    "Сумка City",
    "Часы Minimal",
  ].map((name, i) => ({
    id: "p" + i,
    name,
    price: [4800, 1200, 3200, 2700][i],
    cost: [2700, 660, 2100, 1300][i],
    brand: "Zirek",
    category: ["Обувь", "Одежда", "Аксессуары", "Аксессуары"][i],
    photo: photos[i],
    specs: { Материал: ["Текстиль", "Хлопок", "Кожа", "Сталь"][i] },
    variants: (i < 2
      ? [
          ["Красный", "Белый"],
          ["Белый", "Чёрный"],
        ][i]
      : [i === 2 ? "Коричневый" : "Серебро"]
    ).flatMap((color, j) =>
      (i === 0
        ? ["38", "39", "40"]
        : i === 1
          ? ["S", "M", "L"]
          : ["One size"]
      ).map((size, k) => ({
        id: "v" + i + j + k,
        color,
        size,
        stock: i === 0 && j === 1 && k === 2 ? 0 : 12,
      })),
    ),
  }));
  const base: Promo = {
    id: "summer",
    name: "Городской стиль",
    description: "На всю подборку City",
    image: "",
    enabled: true,
    fullscreen: false,
    start: "",
    end: "",
    kind: "percent",
    scope: "collection",
    targets: ["city"],
    channel: "both",
    value: 15,
    minimum: 5000,
    buy: 2,
    free: 1,
    gift: "",
    limit: 0,
  };
  return {
    products,
    collections: [
      { id: "city", name: "City", products: ["p0", "p2", "p3"] },
      { id: "hits", name: "Хиты", products: ["p1", "p0"] },
    ],
    promos: [
      base,
      {
        ...base,
        id: "bonus",
        kind: "bundle",
        name: "Базовый гардероб",
        description: "Третья футболка бесплатно",
        scope: "products",
        targets: ["p1"],
      },
    ],
    tickets: [],
    profile: {
      name: "Zirek",
      description: "Базовая одежда и аксессуары · Бишкек",
      address: "Бишкек, проспект Чуй",
      phone: "",
      socials: {},
      gallery: [],
      verified: true,
      hours: [
        "09:00-20:00",
        "09:00-20:00",
        "09:00-20:00",
        "09:00-20:00",
        "09:00-20:00",
        "10:00-18:00",
        "",
      ],
    },
  };
}
