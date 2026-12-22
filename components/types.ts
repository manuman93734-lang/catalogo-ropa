export type ThemeName = "terracota" | "salvia" | "editorial";
export type ProductStatus = "disponible" | "apartado" | "agotado";

export interface Product {
  id: string;
  code: string;
  name: string;
  category: string;
  price_nio: number | string;
  sizes: string[];
  status: ProductStatus;
  is_new: boolean;
  description: string;
  images: string[];
  created_at: string;
}

export interface StoreSettings {
  id: number;
  store_name: string;
  whatsapp_number: string;
  exchange_rate: number | string;
  theme: ThemeName;
  updated_at?: string;
}

export interface BagItem {
  key: string;
  productId: string;
  code: string;
  name: string;
  size: string;
  priceNio: number;
  image: string | null;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  id: 1,
  store_name: "Sol & Lino",
  whatsapp_number: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "50585140442",
  exchange_rate: Number(process.env.NEXT_PUBLIC_EXCHANGE_RATE) || 36.6243,
  theme: "terracota",
};

export function toNumeric(value: number | string | null | undefined, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatNio(amount: number | string): string {
  const value = toNumeric(amount, 0);
  const fixed = Number.isInteger(value) ? value.toString() : value.toFixed(2);
  const [intPart, decPart] = fixed.split(".");
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart ? `C$${withCommas}.${decPart}` : `C$${withCommas}`;
}

export function formatUsd(amountNio: number | string, exchangeRate: number | string): string {
  const rate = toNumeric(exchangeRate, 36.6243);
  const safeRate = rate > 0 ? rate : 36.6243;
  const usd = toNumeric(amountNio, 0) / safeRate;
  return `$${usd.toFixed(2)}`;
}