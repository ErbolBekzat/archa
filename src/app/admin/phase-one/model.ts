export type Variant = {
  id: string;
  color: string;
  size: string;
  stock: number;
};
export type Item = {
  id: string;
  name: string;
  photo: string;
  category: string;
  price: number;
  cost: number;
  brand: string;
  specs: Record<string, string>;
  variants: Variant[];
};
export type Collection = { id: string; name: string; products: string[] };
export type Channel = "online" | "pos";
export type Promo = {
  id: string;
  name: string;
  description: string;
  image: string;
  fullscreen: boolean;
  enabled: boolean;
  start: string;
  end: string;
  channel: Channel | "both";
  kind: "percent" | "fixed" | "bundle" | "second" | "gift" | "minimum";
  value: number;
  buy: number;
  free: number;
  minimum: number;
  gift: string;
  scope: "all" | "products" | "category" | "collection";
  targets: string[];
  limit: number;
};
// start,end local YYYY-MM-DDTHH:mm Bishkek, gift = variant id, limit 0 unlimited per promo across tickets. minimum = threshold, value % for minimum, second, percent. bundle buy X plus Y cheapest free. gifts auto-added once per ticket.
export type Profile = {
  name: string;
  description: string;
  address: string;
  phone: string;
  socials: Record<string, string>;
  gallery: string[];
  hours: string[];
  verified: boolean;
};
// hours Monday first, 09:00-18:00 or empty
export type Line = { variant: string; qty: number; manual?: number }; // manual percentage
export type Priced = Line & {
  product: string;
  name: string;
  price: number;
  cost: number;
  discount: number;
  promo?: string;
  promoName?: string;
  gift?: boolean;
}; // discount TOTAL som for line
export type Quote = {
  lines: Priced[];
  total: number;
  savings: number;
  profit: number;
};
export type Ticket = Quote & {
  id: string;
  date: string;
  channel: Channel;
  status: "pending" | "completed" | "cancelled";
  customer: string;
};
export type State = {
  products: Item[];
  collections: Collection[];
  promos: Promo[];
  profile: Profile;
  tickets: Ticket[];
};
export type Props = {
  data: State;
  save: (patch: Partial<Omit<State, "tickets">>) => Promise<boolean>;
  ky: boolean;
  busy: boolean;
};
export type ShopProps = Props & {
  channel: Channel;
  cart: Line[];
  setCart: (lines: Line[]) => void;
  checkout: (customer: string) => Promise<boolean>;
  now: string;
};
