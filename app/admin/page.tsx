import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminPanel, { type AdminInquiry } from "@/components/admin-panel";
import {
  DEFAULT_SETTINGS,
  type Product,
  type StoreSettings,
  type ThemeName,
} from "@/components/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Panel Administrador — Sol & Lino",
};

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

async function AdminLoader() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: adminRow } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  const settingsRes = await supabase
    .from("store_settings")
    .select("id, store_name, whatsapp_number, exchange_rate, theme, updated_at")
    .eq("id", 1)
    .maybeSingle();

  const settings = normalizeSettings(
    settingsRes.data as Partial<StoreSettings> | null
  );

  if (!adminRow) {
    return (
      <AdminPanel
        isAuthorized={false}
        userId={user.id}
        userEmail={user.email ?? ""}
        initialProducts={[]}
        initialInquiries={[]}
        initialSettings={settings}
      />
    );
  }

  const [productsRes, inquiriesRes] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, code, name, category, price_nio, sizes, status, is_new, description, images, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("inquiries")
      .select(
        "id, customer_name, customer_phone, delivery_type, note, items, total_nio, status, created_at"
      )
      .order("created_at", { ascending: false }),
  ]);

  if (productsRes.error) {
    console.error("Error al cargar prendas en admin:", productsRes.error.message);
  }
  if (inquiriesRes.error) {
    console.error("Error al cargar pedidos en admin:", inquiriesRes.error.message);
  }

  return (
    <AdminPanel
      isAuthorized={true}
      userId={user.id}
      userEmail={user.email ?? ""}
      initialProducts={(productsRes.data ?? []) as Product[]}
      initialInquiries={(inquiriesRes.data ?? []) as AdminInquiry[]}
      initialSettings={settings}
    />
  );
}

function AdminFallback() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border bg-background/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="h-7 w-36 animate-pulse rounded bg-muted" />
          <div className="h-9 w-28 animate-pulse rounded-full bg-muted" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex gap-2">
          <div className="h-10 w-28 animate-pulse rounded-full bg-muted" />
          <div className="h-10 w-28 animate-pulse rounded-full bg-muted" />
          <div className="h-10 w-32 animate-pulse rounded-full bg-muted" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-44 animate-pulse rounded-xl border border-border bg-card"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminFallback />}>
      <AdminLoader />
    </Suspense>
  );
}