export type Role = "owner" | "staff";

export interface Shop {
  brand?: Record<string, string>;
  id: string;
  slug: string;
  name: string;
  description: string | null;
  whatsapp: string | null;
  telegram: string | null;
  currency: string;
  is_active: boolean;
  created_at: string;
}

export interface Product {
  barcode?: string;
  threshold?: number;
  featured?: boolean;
  sort_rank?: number;
  allocation?: Record<string, number>;
  id: string;
  shop_id: string;
  name: string;
  category: string | null;
  description: string | null;
  site_price: number;
  delivery_cost: number;
  markup: number;
  unit_cost: number;
  price: number;
  sizes: string[];
  photos: string[];
  is_published: boolean;
  is_archived: boolean;
}

export interface Stock {
  variants?: Record<string, number>;
  unassigned?: number;
  available?: number;
  product_id: string;
  bought: number;
  sold: number;
  stock: number;
  stock_cost: number;
  stock_value: number;
  revenue: number;
  profit: number;
}

export interface Movement {
  size?: string | null;
  id: string;
  product_id: string;
  date: string;
  qty: number;
  unit_cost: number;
  unit_price: number;
  note: string | null;
  created_at: string;
}

export interface Sale extends Movement {
  ticket?: string;
  payment?: string;
  discount: number;
  revenue: number;
  profit: number;
  order_id: string | null;
}

export interface Order {
  timeline?: Record<string, string>;
  id: string;
  number: number;
  customer_name: string;
  phone: string;
  comment: string | null;
  channel: "form" | "whatsapp" | "telegram";
  status:
    "new" | "confirmed" | "ready" | "delivery" | "completed" | "cancelled";
  total: number;
  created_at: string;
  order_items: {
    id: string;
    product_id: string | null;
    product_name: string;
    size: string | null;
    qty: number;
    unit_price: number;
  }[];
}

export interface MonthRow {
  month: string;
  bought: number;
  sold: number;
  purchase_cost: number;
  revenue: number;
  cogs: number;
  profit: number;
  stock_cost_end: number;
}

export interface CatalogProduct {
  available_sizes?: string[];
  featured?: boolean;
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  price: number;
  sizes: string[];
  photos: string[];
  in_stock: boolean;
}

export interface Catalog {
  shop: {
    brand?: Record<string, string>;
    name: string;
    slug: string;
    description: string | null;
    whatsapp: string | null;
    telegram: string | null;
    currency: string;
  };
  products: CatalogProduct[];
}
