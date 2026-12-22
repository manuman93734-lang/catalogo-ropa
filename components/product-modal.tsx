"use client";

import { useEffect, useState } from "react";
import { formatNio, formatUsd, type Product } from "./types";

interface ProductModalProps {
  product: Product | null;
  exchangeRate: number | string;
  onClose: () => void;
  onAddToBag: (product: Product, size: string, openBag?: boolean) => void;
  onNotify?: (message: string) => void;
}

export default function ProductModal({
  product,
  exchangeRate,
  onClose,
  onAddToBag,
  onNotify,
}: ProductModalProps) {
  if (!product) return null;

  return (
    <ProductModalContent
      key={product.id}
      product={product}
      exchangeRate={exchangeRate}
      onClose={onClose}
      onAddToBag={onAddToBag}
      onNotify={onNotify}
    />
  );
}

function ProductModalContent({
  product,
  exchangeRate,
  onClose,
  onAddToBag,
  onNotify,
}: {
  product: Product;
  exchangeRate: number | string;
  onClose: () => void;
  onAddToBag: (product: Product, size: string, openBag?: boolean) => void;
  onNotify?: (message: string) => void;
}) {
  const images = Array.isArray(product.images) ? product.images : [];
  const sizes =
    Array.isArray(product.sizes) && product.sizes.length > 0
      ? product.sizes
      : ["Única"];

  const [activeIndex, setActiveIndex] = useState(0);
  const [failedIndexes, setFailedIndexes] = useState<Record<number, boolean>>({});
  const [selectedSize, setSelectedSize] = useState(
    sizes.length === 1 ? sizes[0] : ""
  );
  const [sizeError, setSizeError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const currentImage =
    images.length > 0 && !failedIndexes[activeIndex]
      ? images[activeIndex]
      : undefined;

  const isAvailable = product.status === "disponible";

  const handleAction = (openBag: boolean) => {
    if (!selectedSize) {
      setSizeError(true);
      return;
    }
    setSizeError(false);
    onAddToBag(product, selectedSize, openBag);
  };

  const handleCopyLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("p", product.code);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      onNotify?.(`Enlace de #${product.code} copiado.`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.("No se pudo copiar el enlace automáticamente.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-border bg-card text-card-foreground shadow-2xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar detalle"
          className="absolute top-3 right-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/90 text-foreground backdrop-blur-sm transition-colors hover:bg-muted"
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

        <div className="grid grid-cols-1 sm:grid-cols-2">
          <div className="flex flex-col bg-muted">
            <div className="relative aspect-[3/4] w-full overflow-hidden">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={product.name}
                  onError={() =>
                    setFailedIndexes((prev) => ({ ...prev, [activeIndex]: true }))
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                  <svg
                    className="h-12 w-12 opacity-60"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 6a2 2 0 1 0-2-2c0 1.4 2 2 2 3.5V9" />
                    <path d="M12 9 3.5 16.2A1.5 1.5 0 0 0 4.5 19h15a1.5 1.5 0 0 0 1-2.8L12 9Z" />
                  </svg>
                  <span className="text-xs uppercase tracking-wider">
                    Sin imagen disponible
                  </span>
                </div>
              )}

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Foto anterior"
                    onClick={() =>
                      setActiveIndex((prev) => (prev - 1 + images.length) % images.length)
                    }
                    className="absolute top-1/2 left-2.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm hover:bg-background"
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
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    aria-label="Foto siguiente"
                    onClick={() =>
                      setActiveIndex((prev) => (prev + 1) % images.length)
                    }
                    className="absolute top-1/2 right-2.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm hover:bg-background"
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
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto p-3">
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Ver foto ${idx + 1}`}
                    className={`h-14 w-12 shrink-0 overflow-hidden rounded-md border-2 transition-all ${
                      idx === activeIndex
                        ? "border-primary opacity-100"
                        : "border-transparent opacity-65 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={url}
                      alt={`${product.name} vista ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-5 p-5 sm:p-6">
            <div className="space-y-1.5 pr-8">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="uppercase tracking-wider">{product.category}</span>
                <span>•</span>
                <span className="font-mono">#{product.code}</span>
                {product.is_new && product.status === "disponible" && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 font-medium text-primary">
                    Nuevo
                  </span>
                )}
              </div>

              <h2
                id="product-modal-title"
                className="font-heading text-3xl font-semibold leading-tight text-foreground"
              >
                {product.name}
              </h2>

              <div className="flex items-baseline gap-2.5 pt-1">
                <span className="text-2xl font-semibold text-foreground">
                  {formatNio(product.price_nio)}
                </span>
                <span className="text-sm text-muted-foreground">
                  aprox. {formatUsd(product.price_nio, exchangeRate)} USD
                </span>
              </div>
            </div>

            {product.description?.trim() && (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Talla
                </span>
                {selectedSize && (
                  <span className="text-xs text-muted-foreground">
                    Elegida: <strong className="text-foreground">{selectedSize}</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {sizes.map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => {
                        setSelectedSize(size);
                        setSizeError(false);
                      }}
                      className={`min-w-12 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:border-primary/60 hover:bg-secondary"
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>

              {sizeError && (
                <p className="text-xs font-medium text-destructive">
                  Selecciona una talla antes de agregar la prenda.
                </p>
              )}
            </div>

            <div className="mt-auto flex flex-col gap-2.5 pt-2">
              {isAvailable ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleAction(false)}
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.99]"
                  >
                    Agregar a la bolsa
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(true)}
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-border bg-secondary px-5 text-sm font-medium text-secondary-foreground transition-colors hover:bg-accent active:scale-[0.99]"
                  >
                    Pedir ahora por WhatsApp
                  </button>
                </>
              ) : (
                <div className="rounded-lg border border-border bg-muted p-3 text-center text-sm text-muted-foreground">
                  {product.status === "apartado"
                    ? "Esta prenda está apartada temporalmente."
                    : "Esta prenda ya se encuentra agotada."}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-border bg-transparent px-4 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {copied ? "Enlace copiado" : "Copiar enlace de esta prenda"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}