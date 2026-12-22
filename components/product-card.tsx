"use client";

import { useState } from "react";
import { formatNio, formatUsd, type Product } from "./types";

interface ProductCardProps {
  product: Product;
  exchangeRate: number | string;
  onSelect: (product: Product) => void;
}

const STATUS_STYLES: Record<
  Product["status"],
  { label: string; className: string }
> = {
  disponible: {
    label: "Disponible",
    className: "bg-background/90 text-foreground border border-border",
  },
  apartado: {
    label: "Apartado",
    className: "bg-amber-100 text-amber-900 border border-amber-200",
  },
  agotado: {
    label: "Agotado",
    className: "bg-foreground/85 text-background border border-transparent",
  },
};

export default function ProductCard({
  product,
  exchangeRate,
  onSelect,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const coverUrl = !imgError ? product.images?.[0] : undefined;
  const statusInfo = STATUS_STYLES[product.status] ?? STATUS_STYLES.disponible;
  const sizes = Array.isArray(product.sizes) ? product.sizes : [];

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-left text-card-foreground transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-muted">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={product.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
              product.status === "agotado" ? "opacity-75 grayscale-[25%]" : ""
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <svg
              className="h-9 w-9 opacity-60"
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
            <span className="text-xs tracking-wider uppercase">#{product.code}</span>
          </div>
        )}

        <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm ${statusInfo.className}`}
          >
            {statusInfo.label}
          </span>

          {product.is_new && product.status === "disponible" && (
            <span className="inline-flex items-center rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground">
              Nuevo
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="truncate uppercase tracking-wider">{product.category}</span>
          <span className="shrink-0 font-mono">#{product.code}</span>
        </div>

        <h3 className="line-clamp-2 font-sans text-sm font-medium leading-snug text-foreground sm:text-base">
          {product.name}
        </h3>

        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-1">
          <span className="text-base font-semibold text-foreground">
            {formatNio(product.price_nio)}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatUsd(product.price_nio, exchangeRate)}
          </span>
        </div>

        {sizes.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {sizes.slice(0, 4).map((size) => (
              <span
                key={size}
                className="rounded border border-border bg-secondary/60 px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground"
              >
                {size}
              </span>
            ))}
            {sizes.length > 4 && (
              <span className="rounded px-1 py-0.5 text-[10px] text-muted-foreground">
                +{sizes.length - 4}
              </span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}