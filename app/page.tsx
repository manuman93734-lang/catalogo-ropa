import { Suspense } from "react";
import CatalogClient from "@/components/catalog-client";
import {
  DEFAULT_SETTINGS,
  type Product,
  type StoreSettings,
  type ThemeName,
} from "@/components/types";
import { createClient } from "@/lib/supabase/server";

const VALID_THEMES: ThemeName[] = ["terracota", "salvia", "editorial"];

function normalizeSettings(raw: Partial<StoreSettings> | null): StoreSettings {
  if (!raw) return DEFAULT_SETTINGS;

  const theme =
    raw.theme && VALID_THEMES.includes(raw.theme)
      ? raw.theme
      : DEFAULT_SETTINGS.theme;

  return {
    id: 1,
    store_name: raw.store_name?.trim() || DEFAULT_SETTINGS.store_name,
    whatsapp_number:
      raw.whatsapp_number?.trim() || DEFAULT_SETTINGS.whatsapp_number,
    exchange_rate: raw.exchange_rate ?? DEFAULT_SETTINGS.exchange_rate,
    theme,
    updated_at: raw.updated_at,
  };
}

async function CatalogLoader() {
  const supabase = await createClient();

  const [settingsResult, productsResult] = await Promise.all([
    supabase
      .from("store_settings")
      .select("id, store_name, whatsapp_number, exchange_rate, theme, updated_at")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("products")
      .select(
        "id, code, name, category, price_nio, sizes, status, is_new, description, images, created_at"
      )
      .order("created_at", { ascending: false }),
  ]);

  if (settingsResult.error) {
    console.error("Error al cargar configuración:", settingsResult.error.message);
  }
  if (productsResult.error) {
    console.error("Error al cargar prendas:", productsResult.error.message);
  }

  const settings = normalizeSettings(
    settingsResult.data as Partial<StoreSettings> | null
  );
  const products = (productsResult.data ?? []) as Product[];

  return <CatalogClient products={products} settings={settings} />;
}

function CatalogFallback() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border bg-background/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="h-7 w-32 animate-pulse rounded-md bg-muted" />
          <div className="h-10 w-24 animate-pulse rounded-full bg-muted" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8 space-y-3 border-b border-border pb-6">
          <div className="h-3 w-28 animate-pulse rounded bg-muted" />
          <div className="h-10 w-72 max-w-full animate-pulse rounded bg-muted" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="aspect-[3/4] w-full animate-pulse bg-muted" />
              <div className="space-y-2 p-3 sm:p-4">
                <div className="h-3 w-16 animate-pulse rounded bg-muted" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                <div className="h-4 w-20 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<CatalogFallback />}>
      <CatalogLoader />
    </Suspense>
  );
}