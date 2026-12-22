"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import BagDrawer from "./bag-drawer";
import CatalogHeader from "./catalog-header";
import ProductCard from "./product-card";
import ProductModal from "./product-modal";
import {
  toNumeric,
  type BagItem,
  type Product,
  type StoreSettings,
} from "./types";

interface CatalogClientProps {
  products: Product[];
  settings: StoreSettings;
}

const BAG_KEY = "sol_y_lino_bag_v1";
const BAG_EVENT = "sol-y-lino-bag-updated";
let memoryBagFallback = "[]";

function subscribeBag(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(BAG_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(BAG_EVENT, onStoreChange);
  };
}

function readBagSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(BAG_KEY) ?? memoryBagFallback;
  } catch {
    return memoryBagFallback;
  }
}

function readServerBagSnapshot(): string {
  return "[]";
}

function writeBagSnapshot(items: BagItem[]) {
  const serialized = JSON.stringify(items);
  memoryBagFallback = serialized;
  try {
    window.localStorage.setItem(BAG_KEY, serialized);
  } catch {
    // Si el navegador bloquea localStorage, la bolsa sigue en memoria.
  }
  window.dispatchEvent(new Event(BAG_EVENT));
}

function parseBag(raw: string): BagItem[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BagItem[]) : [];
  } catch {
    return [];
  }
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function syncProductQueryParam(code: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set("p", code);
  } else {
    url.searchParams.delete("p");
  }
  window.history.replaceState({}, "", url.toString());
}

export default function CatalogClient({ products, settings }: CatalogClientProps) {
  const rawBag = useSyncExternalStore(
    subscribeBag,
    readBagSnapshot,
    readServerBagSnapshot
  );
  const bag = useMemo(() => parseBag(rawBag), [rawBag]);

  const [selectedCategory, setSelectedCategory] = useState("Todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<"recent" | "price_asc" | "price_desc">(
    "recent"
  );
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get("p")?.trim().toUpperCase().replace(/^#/, "");
    if (!codeParam) return;
    const match = products.find((item) => item.code.toUpperCase() === codeParam);
    if (match) {
      setActiveProduct(match);
    }
  }, [products]);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 480);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  const handleSelectProduct = (product: Product) => {
    setActiveProduct(product);
    syncProductQueryParam(product.code);
  };

  const handleCloseProduct = () => {
    setActiveProduct(null);
    syncProductQueryParam(null);
  };

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const product of products) {
      const cat = product.category?.trim();
      if (cat) unique.add(cat);
    }
    return ["Todas", ...Array.from(unique).sort((a, b) => a.localeCompare(b, "es"))];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = normalizeText(searchQuery.trim().replace(/^#/, ""));

    const list = products.filter((product) => {
      if (selectedCategory !== "Todas" && product.category !== selectedCategory) {
        return false;
      }
      if (onlyAvailable && product.status !== "disponible") {
        return false;
      }
      if (!query) return true;

      const haystack = normalizeText(
        `${product.code} ${product.name} ${product.category} ${product.description ?? ""}`
      );
      return haystack.includes(query);
    });

    if (sortBy === "price_asc") {
      return [...list].sort(
        (a, b) => toNumeric(a.price_nio) - toNumeric(b.price_nio)
      );
    }
    if (sortBy === "price_desc") {
      return [...list].sort(
        (a, b) => toNumeric(b.price_nio) - toNumeric(a.price_nio)
      );
    }
    return list;
  }, [products, selectedCategory, onlyAvailable, searchQuery, sortBy]);

  const handleAddToBag = (product: Product, size: string, openBag = false) => {
    const key = `${product.id}__${size}`;
    const exists = bag.some((item) => item.key === key);

    if (!exists) {
      const next: BagItem[] = [
        ...bag,
        {
          key,
          productId: product.id,
          code: product.code,
          name: product.name,
          size,
          priceNio: toNumeric(product.price_nio),
          image: product.images?.[0] ?? null,
        },
      ];
      writeBagSnapshot(next);
    }

    handleCloseProduct();

    if (openBag) {
      setBagOpen(true);
    } else {
      showToast(
        exists
          ? `${product.name} (talla ${size}) ya estaba en tu bolsa`
          : `Agregada: ${product.name} (talla ${size})`
      );
    }
  };

  const handleRemoveItem = (key: string) => {
    writeBagSnapshot(bag.filter((item) => item.key !== key));
  };

  const handleClearBag = () => {
    writeBagSnapshot([]);
  };

  const cleanWa = settings.whatsapp_number.replace(/\D/g, "");
  const exchangeRate = toNumeric(settings.exchange_rate, 36.6243);

  return (
    <div
      data-theme={settings.theme}
      className="min-h-screen flex flex-col bg-background text-foreground"
    >
      <CatalogHeader
        storeName={settings.store_name}
        bagCount={bag.length}
        onOpenBag={() => setBagOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 sm:py-10">
        <section className="mb-7 flex flex-col gap-2 border-b border-border pb-6 sm:mb-8">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            Colección actual
          </span>
          <h1 className="font-heading text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
            Prendas pensadas para cada día
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Explora el catálogo, elige tu talla y envía tu selección directo por WhatsApp.
          </p>
        </section>

        <section className="mb-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <svg
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Buscar prenda o código (ej. R001)..."
                aria-label="Buscar prenda o código"
                className="h-10 w-full rounded-full border border-input bg-card pr-4 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyAvailable((prev) => !prev)}
                className={`h-10 rounded-full border px-4 text-xs font-medium transition-colors ${
                  onlyAvailable
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                Solo disponibles
              </button>

              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(
                      event.target.value as "recent" | "price_asc" | "price_desc"
                    )
                  }
                  aria-label="Ordenar prendas"
                  className="h-10 appearance-none rounded-full border border-input bg-card pr-9 pl-4 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="recent">Más recientes</option>
                  <option value="price_asc">Precio: menor a mayor</option>
                  <option value="price_desc">Precio: mayor a menor</option>
                </select>
                <svg
                  className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>
          </div>

          {categories.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {categories.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center">
            <h2 className="font-heading text-2xl font-semibold text-foreground">
              {products.length === 0
                ? "Pronto subiremos nuevas prendas"
                : "No encontramos prendas con esos filtros"}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {products.length === 0
                ? "Mientras tanto puedes escribirnos por WhatsApp para consultar lo que tenemos disponible."
                : "Prueba limpiando la búsqueda o eligiendo otra categoría."}
            </p>
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("Todas");
                  setSearchQuery("");
                  setOnlyAvailable(false);
                }}
                className="mt-1 rounded-full bg-primary px-5 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                Ver todo el catálogo
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                exchangeRate={exchangeRate}
                onSelect={handleSelectProduct}
              />
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-center text-xs text-muted-foreground sm:flex-row sm:px-6 sm:text-left">
          <div>
            <span className="font-heading text-lg font-semibold text-foreground">
              {settings.store_name}
            </span>
            <p>Tipo de cambio ref.: C${exchangeRate.toFixed(4)} por USD</p>
          </div>

          {cleanWa && (
            <a
              href={`https://wa.me/${cleanWa}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              Escribir por WhatsApp
            </a>
          )}
        </div>
      </footer>

      <ProductModal
        product={activeProduct}
        exchangeRate={exchangeRate}
        onClose={handleCloseProduct}
        onAddToBag={handleAddToBag}
        onNotify={showToast}
      />

      <BagDrawer
        isOpen={bagOpen}
        items={bag}
        settings={settings}
        onClose={() => setBagOpen(false)}
        onRemoveItem={handleRemoveItem}
        onClearBag={handleClearBag}
      />

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Subir arriba"
          className="fixed right-4 bottom-20 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-colors hover:bg-muted sm:bottom-6"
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
            <path d="m18 15-6-6-6 6" />
          </svg>
        </button>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-full border border-border bg-foreground px-4 py-2.5 text-xs font-medium text-background shadow-lg">
          <span className="truncate">{toast}</span>
          <button
            type="button"
            onClick={() => {
              setToast(null);
              setBagOpen(true);
            }}
            className="shrink-0 underline underline-offset-2 hover:opacity-80"
          >
            Ver bolsa
          </button>
        </div>
      )}
    </div>
  );
}