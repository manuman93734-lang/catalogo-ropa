"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { InquiryItem } from "@/lib/whatsapp";
import {
  formatNio,
  formatUsd,
  toNumeric,
  type Product,
  type ProductStatus,
  type StoreSettings,
  type ThemeName,
} from "./types";

export type InquiryStatus = "pendiente" | "atendido" | "vendido";

export interface AdminInquiry {
  id: string;
  customer_name: string;
  customer_phone: string;
  delivery_type: "local" | "envio";
  note: string;
  items: InquiryItem[];
  total_nio: number | string;
  status: InquiryStatus;
  created_at: string;
}

interface AdminPanelProps {
  isAuthorized: boolean;
  userId: string;
  userEmail: string;
  initialProducts: Product[];
  initialInquiries: AdminInquiry[];
  initialSettings: StoreSettings;
}

type AdminTab = "productos" | "pedidos" | "configuracion";

const BUCKET_NAME = "garments";
const PRESET_SIZES = ["XS", "S", "M", "L", "XL", "Única"];
const SUGGESTED_CATEGORIES = [
  "Vestidos",
  "Blusas",
  "Camisas",
  "Pantalones",
  "Faldas",
  "Conjuntos",
  "Abrigos",
  "Accesorios",
];

const PRODUCT_STATUS_META: Record<
  ProductStatus,
  { label: string; className: string }
> = {
  disponible: {
    label: "Disponible",
    className: "border-emerald-200 bg-emerald-50 text-emerald-900",
  },
  apartado: {
    label: "Apartado",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  agotado: {
    label: "Agotado",
    className: "border-border bg-foreground/90 text-background",
  },
};

const INQUIRY_STATUS_META: Record<
  InquiryStatus,
  { label: string; className: string }
> = {
  pendiente: {
    label: "Pendiente",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  atendido: {
    label: "Atendido",
    className: "border-sky-200 bg-sky-50 text-sky-900",
  },
  vendido: {
    label: "Vendido",
    className: "border-emerald-200 bg-emerald-50 text-emerald-900",
  },
};

const THEME_OPTIONS: {
  id: ThemeName;
  label: string;
  description: string;
  swatches: [string, string, string];
}[] = [
  {
    id: "terracota",
    label: "Terracota",
    description: "Lino cálido con acentos arcilla",
    swatches: ["#faf6ef", "#9e4d2e", "#e9dfd1"],
  },
  {
    id: "salvia",
    label: "Salvia",
    description: "Crema suave con verde olivo",
    swatches: ["#f5f7f2", "#3f6349", "#dfe6da"],
  },
  {
    id: "editorial",
    label: "Editorial",
    description: "Marfil limpio con negro carbón",
    swatches: ["#fbfbf9", "#1d1d1b", "#e8e8e4"],
  },
];

function extractStoragePath(publicUrl: string): string | null {
  const marker = `/storage/v1/object/public/${BUCKET_NAME}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = publicUrl.slice(idx + marker.length).split("?")[0];
  if (!rawPath) return null;
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

function buildCustomerReplyUrl(
  phone: string,
  customerName: string,
  storeName: string
): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const fullNumber = digits.length === 8 ? `505${digits}` : digits;
  const text = `Hola ${customerName}, te escribimos de ${storeName} respecto a tu pedido del catálogo.`;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(text)}`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("es-NI", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Managua",
    }).format(date);
  } catch {
    return date.toLocaleString("es-NI");
  }
}

async function compressImageToWebp(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen."));
      el.src = objectUrl;
    });

    const maxSide = 1200;
    const largest = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
    const scale = Math.min(1, maxSide / largest);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.82)
    );

    if (!blob) return file;
    if (blob.size >= file.size && file.type === "image/webp") {
      return file;
    }

    const baseName =
      file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "") ||
      "prenda";
    return new File([blob], `${baseName}.webp`, { type: "image/webp" });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function AdminPanel({
  isAuthorized,
  userId,
  userEmail,
  initialProducts,
  initialInquiries,
  initialSettings,
}: AdminPanelProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  if (!isAuthorized) {
    const authSql = `insert into public.admin_users (user_id) values ('${userId}') on conflict do nothing;`;
    return (
      <div
        data-theme={initialSettings.theme}
        className="min-h-screen flex flex-col items-center justify-center bg-background px-4 py-10 text-foreground"
      >
        <div className="w-full max-w-lg space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="space-y-2">
            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-0.5 text-xs font-medium text-amber-900">
              Cuenta sin permiso de administrador
            </span>
            <h1 className="font-heading text-3xl font-semibold text-foreground">
              Falta autorizar tu usuario
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Iniciaste sesión como{" "}
              <strong className="text-foreground">
                {userEmail || "usuario"}
              </strong>
              , pero este usuario todavía no aparece en la tabla{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                public.admin_users
              </code>{" "}
              de Supabase.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Ejecuta esto en Supabase → SQL Editor
            </p>
            <pre className="overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs text-foreground">
              {authSql}
            </pre>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => router.refresh()}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Ya lo ejecuté, reintentar
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
            >
              {signingOut ? "Saliendo..." : "Cerrar sesión"}
            </button>
            <Link
              href="/"
              className="inline-flex h-10 items-center justify-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Ir al catálogo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AuthorizedAdmin
      userEmail={userEmail}
      initialProducts={initialProducts}
      initialInquiries={initialInquiries}
      initialSettings={initialSettings}
      signingOut={signingOut}
      onSignOut={handleSignOut}
    />
  );
}

function AuthorizedAdmin({
  userEmail,
  initialProducts,
  initialInquiries,
  initialSettings,
  signingOut,
  onSignOut,
}: {
  userEmail: string;
  initialProducts: Product[];
  initialInquiries: AdminInquiry[];
  initialSettings: StoreSettings;
  signingOut: boolean;
  onSignOut: () => void;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>("productos");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [inquiries, setInquiries] = useState<AdminInquiry[]>(initialInquiries);
  const [settings, setSettings] = useState<StoreSettings>(initialSettings);

  const [notice, setNotice] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = (type: "ok" | "error", text: string) => {
    setNotice({ type, text });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 3600);
  };

  // --- Estado de la pestaña Prendas ---
  const [productSearch, setProductSearch] = useState("");
  const [productStatusFilter, setProductStatusFilter] = useState<
    "todas" | ProductStatus
  >("todas");
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formPrice, setFormPrice] = useState("");
  const [formSizes, setFormSizes] = useState<string[]>([]);
  const [customSize, setCustomSize] = useState("");
  const [formStatus, setFormStatus] = useState<ProductStatus>("disponible");
  const [formIsNew, setFormIsNew] = useState(true);
  const [formDescription, setFormDescription] = useState("");
  const [formImages, setFormImages] = useState<string[]>([]);
  const [newlyUploadedUrls, setNewlyUploadedUrls] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  // --- Estado de la pestaña Pedidos ---
  const [inquiryFilter, setInquiryFilter] = useState<
    "todas" | InquiryStatus
  >("todas");
  const [busyInquiryId, setBusyInquiryId] = useState<string | null>(null);

  // --- Estado de la pestaña Configuración ---
  const [storeNameInput, setStoreNameInput] = useState(settings.store_name);
  const [whatsappInput, setWhatsappInput] = useState(settings.whatsapp_number);
  const [rateInput, setRateInput] = useState(
    String(toNumeric(settings.exchange_rate, 36.6243))
  );
  const [themeInput, setThemeInput] = useState<ThemeName>(settings.theme);
  const [savingSettings, setSavingSettings] = useState(false);

  const pendingCount = useMemo(
    () => inquiries.filter((item) => item.status === "pendiente").length,
    [inquiries]
  );

  const availableCount = useMemo(
    () => products.filter((p) => p.status === "disponible").length,
    [products]
  );

  const soldTotalNio = useMemo(
    () =>
      inquiries
        .filter((i) => i.status === "vendido")
        .reduce((sum, i) => sum + toNumeric(i.total_nio), 0),
    [inquiries]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>(SUGGESTED_CATEGORIES);
    for (const p of products) {
      if (p.category?.trim()) set.add(p.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase().replace(/^#/, "");
    return products.filter((p) => {
      if (productStatusFilter !== "todas" && p.status !== productStatusFilter) {
        return false;
      }
      if (!q) return true;
      return `${p.code} ${p.name} ${p.category}`.toLowerCase().includes(q);
    });
  }, [products, productSearch, productStatusFilter]);

  const filteredInquiries = useMemo(() => {
    if (inquiryFilter === "todas") return inquiries;
    return inquiries.filter((item) => item.status === inquiryFilter);
  }, [inquiries, inquiryFilter]);

  const exchangeRate = toNumeric(settings.exchange_rate, 36.6243);

  const handleCopyCatalogBroadcast = async () => {
    const list = products.filter((p) => p.status === "disponible").slice(0, 15);
    if (list.length === 0) {
      showNotice("error", "No hay prendas disponibles para copiar.");
      return;
    }
    const lines = [
      `*${settings.store_name} — Disponibles:*`,
      "",
      ...list.map(
        (p) =>
          `• *#${p.code}* ${p.name} — ${formatNio(p.price_nio)} (Tallas: ${
            p.sizes?.join(", ") || "Única"
          })`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showNotice("ok", "Lista copiada para estados de WhatsApp.");
    } catch {
      showNotice("error", "No se pudo copiar al portapapeles.");
    }
  };

  const cleanupStorageUrls = async (urls: string[]) => {
    const paths = urls
      .map(extractStoragePath)
      .filter((p): p is string => Boolean(p));
    if (paths.length === 0) return;
    try {
      const supabase = createClient();
      await supabase.storage.from(BUCKET_NAME).remove(paths);
    } catch (err) {
      console.error("No se pudieron limpiar imágenes antiguas:", err);
    }
  };

  const openNewProductForm = () => {
    setEditingProduct(null);
    setFormName("");
    setFormCategory("");
    setFormPrice("");
    setFormSizes(["M"]);
    setCustomSize("");
    setFormStatus("disponible");
    setFormIsNew(true);
    setFormDescription("");
    setFormImages([]);
    setNewlyUploadedUrls([]);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditProductForm = (product: Product) => {
    setEditingProduct(product);
    setFormName(product.name);
    setFormCategory(product.category);
    setFormPrice(String(toNumeric(product.price_nio, 0)));
    setFormSizes(Array.isArray(product.sizes) ? product.sizes : []);
    setCustomSize("");
    setFormStatus(product.status);
    setFormIsNew(Boolean(product.is_new));
    setFormDescription(product.description ?? "");
    setFormImages(Array.isArray(product.images) ? product.images : []);
    setNewlyUploadedUrls([]);
    setFormError(null);
    setFormOpen(true);
  };

  const closeProductForm = async (discardUploads = true) => {
    if (discardUploads && newlyUploadedUrls.length > 0) {
      await cleanupStorageUrls(newlyUploadedUrls);
    }
    setNewlyUploadedUrls([]);
    setFormOpen(false);
    setEditingProduct(null);
    setFormError(null);
  };

  const toggleSize = (size: string) => {
    setFormSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const handleAddCustomSize = () => {
    const clean = customSize.trim().toUpperCase();
    if (!clean) return;
    if (!formSizes.includes(clean)) {
      setFormSizes((prev) => [...prev, clean]);
    }
    setCustomSize("");
  };

  const handleUploadImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    event.target.value = "";
    setFormError(null);

    if (formImages.length + files.length > 8) {
      setFormError("Puedes subir hasta 8 fotos por prenda.");
      return;
    }

    setUploadingImages(true);
    try {
      const supabase = createClient();
      const uploaded: string[] = [];

      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          setFormError(`"${file.name}" no es una imagen válida.`);
          continue;
        }
        if (file.size > 12 * 1024 * 1024) {
          setFormError(`"${file.name}" supera el límite de 12 MB.`);
          continue;
        }

        const processed = await compressImageToWebp(file);
        const ext =
          processed.name
            .split(".")
            .pop()
            ?.toLowerCase()
            .replace(/[^a-z0-9]/g, "") || "webp";
        const filePath = `prendas/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(filePath, processed, {
            contentType: processed.type || "image/webp",
            upsert: false,
          });

        if (uploadError) {
          console.error("Error subiendo foto:", uploadError.message);
          setFormError(`No se pudo subir "${file.name}": ${uploadError.message}`);
          continue;
        }

        const { data: pubData } = supabase.storage
          .from(BUCKET_NAME)
          .getPublicUrl(filePath);

        if (pubData?.publicUrl) {
          uploaded.push(pubData.publicUrl);
        }
      }

      if (uploaded.length > 0) {
        setFormImages((prev) => [...prev, ...uploaded]);
        setNewlyUploadedUrls((prev) => [...prev, ...uploaded]);
      }
    } finally {
      setUploadingImages(false);
    }
  };

  const handleRemoveFormImage = (url: string) => {
    setFormImages((prev) => prev.filter((item) => item !== url));
  };

  const handleMoveImageFirst = (url: string) => {
    setFormImages((prev) => [url, ...prev.filter((item) => item !== url)]);
  };

  const handleSaveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const name = formName.trim();
    const category = formCategory.trim();
    const price = Number(formPrice);
    const description = formDescription.trim();

    if (!name) {
      setFormError("Escribe el nombre de la prenda.");
      return;
    }
    if (!category) {
      setFormError("Escribe o elige una categoría.");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setFormError("Ingresa un precio válido mayor a 0.");
      return;
    }
    if (formSizes.length === 0) {
      setFormError("Elige al menos una talla (por ejemplo M o Única).");
      return;
    }

    setSavingProduct(true);
    try {
      const supabase = createClient();

      if (editingProduct) {
        const previousImages = Array.isArray(editingProduct.images)
          ? editingProduct.images
          : [];
        const { data, error } = await supabase
          .from("products")
          .update({
            name,
            category,
            price_nio: price,
            sizes: formSizes,
            status: formStatus,
            is_new: formIsNew,
            description,
            images: formImages,
          })
          .eq("id", editingProduct.id)
          .select(
            "id, code, name, category, price_nio, sizes, status, is_new, description, images, created_at"
          )
          .single();

        if (error) {
          setFormError(`No se pudo actualizar: ${error.message}`);
          return;
        }

        const removedUrls = [
          ...previousImages.filter((url) => !formImages.includes(url)),
          ...newlyUploadedUrls.filter((url) => !formImages.includes(url)),
        ];
        if (removedUrls.length > 0) {
          void cleanupStorageUrls(removedUrls);
        }

        const updated = data as Product;
        setProducts((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
        showNotice("ok", `Prenda #${updated.code} actualizada.`);
      } else {
        const { data, error } = await supabase
          .from("products")
          .insert({
            name,
            category,
            price_nio: price,
            sizes: formSizes,
            status: formStatus,
            is_new: formIsNew,
            description,
            images: formImages,
          })
          .select(
            "id, code, name, category, price_nio, sizes, status, is_new, description, images, created_at"
          )
          .single();

        if (error) {
          setFormError(`No se pudo guardar: ${error.message}`);
          return;
        }

        const discardedUploads = newlyUploadedUrls.filter(
          (url) => !formImages.includes(url)
        );
        if (discardedUploads.length > 0) {
          void cleanupStorageUrls(discardedUploads);
        }

        const created = data as Product;
        setProducts((prev) => [created, ...prev]);
        showNotice("ok", `Prenda #${created.code} publicada en el catálogo.`);
      }

      setNewlyUploadedUrls([]);
      setFormOpen(false);
      setEditingProduct(null);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickProductStatus = async (
    product: Product,
    nextStatus: ProductStatus
  ) => {
    if (product.status === nextStatus) return;
    setBusyProductId(product.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("products")
        .update({ status: nextStatus })
        .eq("id", product.id);

      if (error) {
        showNotice("error", `No se pudo cambiar el estado: ${error.message}`);
        return;
      }

      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id ? { ...item, status: nextStatus } : item
        )
      );
      showNotice(
        "ok",
        `#${product.code} ahora está ${PRODUCT_STATUS_META[nextStatus].label.toLowerCase()}.`
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    const confirmed = window.confirm(
      `¿Eliminar "#${product.code} ${product.name}"? También se borrarán sus fotos.`
    );
    if (!confirmed) return;

    setBusyProductId(product.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", product.id);

      if (error) {
        showNotice("error", `No se pudo eliminar: ${error.message}`);
        return;
      }

      if (Array.isArray(product.images) && product.images.length > 0) {
        void cleanupStorageUrls(product.images);
      }

      setProducts((prev) => prev.filter((item) => item.id !== product.id));
      showNotice("ok", `Prenda #${product.code} eliminada.`);
    } finally {
      setBusyProductId(null);
    }
  };

  const handleUpdateInquiryStatus = async (
    inquiry: AdminInquiry,
    nextStatus: InquiryStatus
  ) => {
    if (inquiry.status === nextStatus) return;
    setBusyInquiryId(inquiry.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("inquiries")
        .update({ status: nextStatus })
        .eq("id", inquiry.id);

      if (error) {
        showNotice("error", `No se pudo actualizar el pedido: ${error.message}`);
        return;
      }

      setInquiries((prev) =>
        prev.map((item) =>
          item.id === inquiry.id ? { ...item, status: nextStatus } : item
        )
      );
      showNotice(
        "ok",
        `Pedido de ${inquiry.customer_name} marcado como ${INQUIRY_STATUS_META[nextStatus].label.toLowerCase()}.`
      );
    } finally {
      setBusyInquiryId(null);
    }
  };

  const handleDeleteInquiry = async (inquiry: AdminInquiry) => {
    const confirmed = window.confirm(
      `¿Eliminar el registro del pedido de ${inquiry.customer_name}?`
    );
    if (!confirmed) return;

    setBusyInquiryId(inquiry.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("inquiries")
        .delete()
        .eq("id", inquiry.id);

      if (error) {
        showNotice("error", `No se pudo eliminar el pedido: ${error.message}`);
        return;
      }

      setInquiries((prev) => prev.filter((item) => item.id !== inquiry.id));
      showNotice("ok", "Pedido eliminado.");
    } finally {
      setBusyInquiryId(null);
    }
  };

  const handleSaveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = storeNameInput.trim();
    const cleanPhone = whatsappInput.replace(/\D/g, "");
    const parsedRate = Number(rateInput);

    if (!trimmedName) {
      showNotice("error", "El nombre de la tienda no puede estar vacío.");
      return;
    }
    if (cleanPhone.length < 8) {
      showNotice(
        "error",
        "Ingresa el número de WhatsApp con código de país (ej. 50585140442)."
      );
      return;
    }
    if (
      !Number.isFinite(parsedRate) ||
      parsedRate <= 0 ||
      parsedRate > 9999.9999
    ) {
      showNotice("error", "Ingresa un tipo de cambio válido mayor a 0.");
      return;
    }

    setSavingSettings(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("store_settings")
        .update({
          store_name: trimmedName,
          whatsapp_number: cleanPhone,
          exchange_rate: parsedRate,
          theme: themeInput,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select(
          "id, store_name, whatsapp_number, exchange_rate, theme, updated_at"
        )
        .single();

      if (error) {
        showNotice(
          "error",
          `No se pudo guardar la configuración: ${error.message}`
        );
        return;
      }

      const updated = data as StoreSettings;
      setSettings(updated);
      setWhatsappInput(updated.whatsapp_number);
      setRateInput(String(toNumeric(updated.exchange_rate, 36.6243)));
      showNotice(
        "ok",
        "Configuración guardada. Recarga el catálogo para ver los cambios."
      );
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div
      data-theme={themeInput}
      className="min-h-screen flex flex-col bg-background text-foreground"
    >
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate font-heading text-2xl font-semibold text-foreground">
              {settings.store_name}
            </h1>
            <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
              Panel administrador · {userEmail}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-9 items-center justify-center rounded-full border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              Ver catálogo
            </Link>
            <button
              type="button"
              onClick={onSignOut}
              disabled={signingOut}
              className="inline-flex h-9 items-center justify-center rounded-full border border-border bg-secondary px-3.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent disabled:opacity-60"
            >
              {signingOut ? "Saliendo..." : "Cerrar sesión"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex gap-2 overflow-x-auto border-b border-border pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("productos")}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "productos"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground border border-border hover:bg-muted"
            }`}
          >
            Prendas ({products.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("pedidos")}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "pedidos"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground border border-border hover:bg-muted"
            }`}
          >
            <span>Pedidos ({inquiries.length})</span>
            {pendingCount > 0 && (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                  activeTab === "pedidos"
                    ? "bg-primary-foreground/25 text-primary-foreground"
                    : "bg-amber-200 text-amber-950"
                }`}
              >
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("configuracion")}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "configuracion"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground border border-border hover:bg-muted"
            }`}
          >
            Configuración
          </button>
        </div>

        {/* === TAB 1: PRENDAS === */}
        {activeTab === "productos" && (
          <section className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-card p-3.5">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Disponibles
                </p>
                <p className="mt-1 text-2xl font-semibold text-foreground">
                  {availableCount}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3.5">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Pendientes
                </p>
                <p className="mt-1 text-2xl font-semibold text-foreground">
                  {pendingCount}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3.5">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Vendido
                </p>
                <p className="mt-1 text-lg font-semibold text-foreground sm:text-xl">
                  {formatNio(soldTotalNio)}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="search"
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Buscar por nombre, categoría o código..."
                  className="h-10 w-full rounded-full border border-input bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none sm:max-w-xs"
                />
                <select
                  value={productStatusFilter}
                  onChange={(event) =>
                    setProductStatusFilter(
                      event.target.value as "todas" | ProductStatus
                    )
                  }
                  aria-label="Filtrar prendas por estado"
                  className="h-10 rounded-full border border-input bg-card px-4 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="todas">Todos los estados</option>
                  <option value="disponible">Disponibles</option>
                  <option value="apartado">Apartados</option>
                  <option value="agotado">Agotados</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCatalogBroadcast()}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Copiar lista
                </button>
                <button
                  type="button"
                  onClick={openNewProductForm}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  + Nueva prenda
                </button>
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
                <h2 className="font-heading text-2xl font-semibold text-foreground">
                  {products.length === 0
                    ? "Todavía no hay prendas"
                    : "Sin resultados con ese filtro"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {products.length === 0
                    ? "Pulsa «+ Nueva prenda» para subir la primera foto al catálogo."
                    : "Prueba cambiando el texto de búsqueda o el estado."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((product) => {
                  const cover = product.images?.[0];
                  const isBusy = busyProductId === product.id;
                  return (
                    <article
                      key={product.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs"
                    >
                      <div className="flex gap-3 p-3">
                        <div className="h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                          {cover ? (
                            <img
                              src={cover}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-muted-foreground">
                              #{product.code}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="font-mono font-semibold text-foreground">
                              #{product.code}
                            </span>
                            <span className="truncate uppercase tracking-wider">
                              {product.category}
                            </span>
                          </div>
                          <h3 className="line-clamp-2 font-sans text-sm font-semibold text-foreground">
                            {product.name}
                          </h3>
                          <p className="text-sm font-semibold text-foreground">
                            {formatNio(product.price_nio)}{" "}
                            <span className="text-xs font-normal text-muted-foreground">
                              ({formatUsd(product.price_nio, exchangeRate)})
                            </span>
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            Tallas: {product.sizes?.join(", ") || "—"}
                            {product.is_new ? " · Nuevo" : ""}
                          </p>
                        </div>
                      </div>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/50 px-3 py-2.5">
                        <select
                          value={product.status}
                          disabled={isBusy}
                          onChange={(event) =>
                            void handleQuickProductStatus(
                              product,
                              event.target.value as ProductStatus
                            )
                          }
                          aria-label={`Estado de ${product.name}`}
                          className={`h-8 rounded-full border px-2.5 text-[11px] font-semibold focus:outline-none disabled:opacity-50 ${
                            PRODUCT_STATUS_META[product.status].className
                          }`}
                        >
                          <option value="disponible">Disponible</option>
                          <option value="apartado">Apartado</option>
                          <option value="agotado">Agotado</option>
                        </select>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditProductForm(product)}
                            className="h-8 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteProduct(product)}
                            className="h-8 rounded-full border border-destructive/30 px-3 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
                          >
                            Borrar
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* === TAB 2: PEDIDOS === */}
        {activeTab === "pedidos" && (
          <section className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {(["todas", "pendiente", "atendido", "vendido"] as const).map(
                (filter) => {
                  const active = inquiryFilter === filter;
                  const label =
                    filter === "todas"
                      ? "Todos"
                      : INQUIRY_STATUS_META[filter].label;
                  return (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setInquiryFilter(filter)}
                      className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-card text-foreground hover:bg-muted"
                      }`}
                    >
                      {label}
                    </button>
                  );
                }
              )}
            </div>

            {filteredInquiries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
                <h2 className="font-heading text-2xl font-semibold text-foreground">
                  No hay pedidos en esta vista
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Cuando una clienta envíe su bolsa hacia WhatsApp, aparecerá registrada aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredInquiries.map((inquiry) => {
                  const itemsList = Array.isArray(inquiry.items)
                    ? inquiry.items
                    : [];
                  const replyUrl = buildCustomerReplyUrl(
                    inquiry.customer_phone,
                    inquiry.customer_name,
                    settings.store_name
                  );
                  const isBusy = busyInquiryId === inquiry.id;

                  return (
                    <article
                      key={inquiry.id}
                      className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-sans text-base font-semibold text-foreground">
                              {inquiry.customer_name}
                            </h3>
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                INQUIRY_STATUS_META[inquiry.status].className
                              }`}
                            >
                              {INQUIRY_STATUS_META[inquiry.status].label}
                            </span>
                            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
                              {inquiry.delivery_type === "local"
                                ? "Entrega local"
                                : "Envío"}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Tel.:{" "}
                            <strong className="text-foreground">
                              {inquiry.customer_phone}
                            </strong>{" "}
                            ·{" "}
                            <time
                              dateTime={inquiry.created_at}
                              suppressHydrationWarning
                            >
                              {formatDate(inquiry.created_at)}
                            </time>
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="text-lg font-semibold text-foreground">
                            {formatNio(inquiry.total_nio)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatUsd(inquiry.total_nio, exchangeRate)} USD
                          </p>
                        </div>
                      </div>

                      <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-background/60">
                        {itemsList.map((item, idx) => (
                          <li
                            key={`${inquiry.id}-${item.code}-${idx}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <span>
                              <strong className="font-mono">#{item.code}</strong>{" "}
                              {item.name} · Talla{" "}
                              <strong>{item.size}</strong>
                            </span>
                            <span className="shrink-0 font-medium">
                              {formatNio(item.priceNio)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {inquiry.note?.trim() && (
                        <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-foreground">
                          <strong>Nota:</strong> {inquiry.note}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <select
                          value={inquiry.status}
                          disabled={isBusy}
                          onChange={(event) =>
                            void handleUpdateInquiryStatus(
                              inquiry,
                              event.target.value as InquiryStatus
                            )
                          }
                          aria-label={`Estado del pedido de ${inquiry.customer_name}`}
                          className="h-9 rounded-full border border-input bg-background px-3.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none disabled:opacity-50"
                        >
                          <option value="pendiente">Marcar pendiente</option>
                          <option value="atendido">Marcar atendido</option>
                          <option value="vendido">Marcar vendido</option>
                        </select>

                        <div className="flex flex-wrap items-center gap-2">
                          {replyUrl && (
                            <a
                              href={replyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-9 items-center justify-center rounded-full bg-[#25D366] px-4 text-xs font-semibold text-white hover:opacity-95"
                            >
                              Responder por WhatsApp
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteInquiry(inquiry)}
                            className="h-9 rounded-full border border-destructive/30 px-3.5 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
                          >
                            Borrar
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* === TAB 3: CONFIGURACIÓN === */}
        {activeTab === "configuracion" && (
          <section className="max-w-2xl">
            <form
              onSubmit={handleSaveSettings}
              className="space-y-6 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7"
            >
              <div>
                <h2 className="font-heading text-2xl font-semibold text-foreground">
                  Ajustes de la tienda
                </h2>
                <p className="text-xs text-muted-foreground">
                  Cambia el nombre, el WhatsApp que recibe los pedidos, la tasa de cambio y los colores del catálogo.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cfg-store-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                >
                  Nombre de la tienda
                </label>
                <input
                  id="cfg-store-name"
                  type="text"
                  required
                  value={storeNameInput}
                  onChange={(event) => setStoreNameInput(event.target.value)}
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="cfg-whatsapp"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    WhatsApp (con código de país)
                  </label>
                  <input
                    id="cfg-whatsapp"
                    type="tel"
                    required
                    value={whatsappInput}
                    onChange={(event) => setWhatsappInput(event.target.value)}
                    placeholder="50585140442"
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Sin signos ni espacios (ej. 50585140442).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="cfg-rate"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Tipo de cambio (C$ por $1 USD)
                  </label>
                  <input
                    id="cfg-rate"
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    max="9999.9999"
                    required
                    value={rateInput}
                    onChange={(event) => setRateInput(event.target.value)}
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-foreground">
                  Tema visual del catálogo
                </span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {THEME_OPTIONS.map((option) => {
                    const active = themeInput === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setThemeInput(option.id)}
                        className={`flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-all ${
                          active
                            ? "border-primary bg-secondary ring-1 ring-primary"
                            : "border-border bg-background hover:bg-muted"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {option.swatches.map((color) => (
                            <span
                              key={color}
                              className="h-5 w-5 rounded-full border border-black/10"
                              style={{ backgroundColor: color }}
                            />
                          ))}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {option.label}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {option.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {savingSettings ? "Guardando..." : "Guardar configuración"}
              </button>
            </form>
          </section>
        )}
      </main>

      {/* === MODAL CREAR / EDITAR PRENDA === */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => {
            if (!savingProduct && !uploadingImages) void closeProductForm(true);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-form-title"
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:rounded-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="product-form-title"
                  className="font-heading text-2xl font-semibold text-foreground"
                >
                  {editingProduct
                    ? `Editar prenda #${editingProduct.code}`
                    : "Nueva prenda"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {editingProduct
                    ? "Modifica los detalles o fotos y guarda los cambios."
                    : "El código (R001, R002...) se asigna automáticamente."}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar formulario"
                disabled={savingProduct || uploadingImages}
                onClick={() => void closeProductForm(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground hover:bg-muted disabled:opacity-50"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="pf-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                >
                  Nombre de la prenda
                </label>
                <input
                  id="pf-name"
                  type="text"
                  required
                  value={formName}
                  onChange={(event) => setFormName(event.target.value)}
                  placeholder="Ej. Vestido midi de lino beige"
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pf-category"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Categoría
                  </label>
                  <input
                    id="pf-category"
                    list="category-suggestions"
                    type="text"
                    required
                    value={formCategory}
                    onChange={(event) => setFormCategory(event.target.value)}
                    placeholder="Ej. Vestidos"
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                  <datalist id="category-suggestions">
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pf-price"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Precio en córdobas (C$)
                  </label>
                  <input
                    id="pf-price"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formPrice}
                    onChange={(event) => setFormPrice(event.target.value)}
                    placeholder="Ej. 850"
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                  {Number(formPrice) > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      Equivale aprox. a {formatUsd(formPrice, exchangeRate)} USD
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-foreground">
                  Tallas disponibles
                </span>
                <div className="flex flex-wrap gap-2">
                  {PRESET_SIZES.map((size) => {
                    const active = formSizes.includes(size);
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => toggleSize(size)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-muted"
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                  {formSizes
                    .filter((s) => !PRESET_SIZES.includes(s))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleSize(custom)}
                        className="rounded-lg border border-primary bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                      >
                        {custom} ×
                      </button>
                    ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customSize}
                    onChange={(event) => setCustomSize(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        handleAddCustomSize();
                      }
                    }}
                    placeholder="Otra talla (ej. 28, XXL)"
                    className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSize}
                    className="h-9 rounded-lg border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent"
                  >
                    Agregar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pf-status"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Estado
                  </label>
                  <select
                    id="pf-status"
                    value={formStatus}
                    onChange={(event) =>
                      setFormStatus(event.target.value as ProductStatus)
                    }
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="disponible">Disponible</option>
                    <option value="apartado">Apartado</option>
                    <option value="agotado">Agotado</option>
                  </select>
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={formIsNew}
                      onChange={(event) => setFormIsNew(event.target.checked)}
                      className="h-4 w-4 accent-primary"
                    />
                    Mostrar etiqueta «Nuevo»
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pf-description"
                  className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                >
                  Descripción (opcional)
                </label>
                <textarea
                  id="pf-description"
                  rows={2}
                  value={formDescription}
                  onChange={(event) => setFormDescription(event.target.value)}
                  placeholder="Tela, corte, medidas o detalles..."
                  className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Fotos ({formImages.length}/8)
                  </span>
                  <label className="inline-flex h-8 cursor-pointer items-center rounded-full border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent">
                    <span>
                      {uploadingImages ? "Subiendo..." : "+ Subir fotos"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingImages || formImages.length >= 8}
                      onChange={(event) => void handleUploadImages(event)}
                      className="sr-only"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Se optimizan automáticamente a WebP antes de guardarse. La primera foto será la portada.
                </p>

                {formImages.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {formImages.map((url, idx) => (
                      <div
                        key={url}
                        className="group relative aspect-[3/4] overflow-hidden rounded-lg border border-border bg-muted"
                      >
                        <img
                          src={url}
                          alt={`Foto ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 rounded bg-foreground/80 px-1.5 py-0.5 text-[9px] font-semibold text-background">
                            Portada
                          </span>
                        )}
                        <div className="absolute top-1 right-1 flex gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMoveImageFirst(url)}
                              title="Usar como portada"
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-background/90 text-[10px] font-bold text-foreground shadow-sm"
                            >
                              ★
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveFormImage(url)}
                            title="Quitar foto"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-xs font-bold text-white shadow-sm"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {formError && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingProduct || uploadingImages}
                  onClick={() => void closeProductForm(true)}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProduct || uploadingImages}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
                >
                  {savingProduct
                    ? "Guardando..."
                    : editingProduct
                      ? "Guardar cambios"
                      : "Publicar prenda"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-full border px-4 py-2.5 text-center text-xs font-medium shadow-lg ${
            notice.type === "ok"
              ? "border-border bg-foreground text-background"
              : "border-destructive bg-destructive text-white"
          }`}
        >
          {notice.text}
        </div>
      )}
    </div>
  );
}