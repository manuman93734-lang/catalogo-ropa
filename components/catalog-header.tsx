"use client";

import Link from "next/link";

interface CatalogHeaderProps {
  storeName: string;
  bagCount: number;
  onOpenBag: () => void;
}

export default function CatalogHeader({
  storeName,
  bagCount,
  onOpenBag,
}: CatalogHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          {storeName}
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/admin"
            title="Panel administrador"
            aria-label="Ir al panel administrador"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </Link>

          <button
            type="button"
            onClick={onOpenBag}
            aria-label={`Abrir bolsa (${bagCount} ${bagCount === 1 ? "prenda" : "prendas"})`}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 8h12l1 12H5L6 8Z" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" />
            </svg>
            <span className="hidden sm:inline">Bolsa</span>
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary-foreground/20 px-1.5 py-0.5 text-xs font-semibold">
              {bagCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}