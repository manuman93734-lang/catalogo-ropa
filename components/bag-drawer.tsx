"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { buildWhatsAppUrl, type InquiryItem } from "@/lib/whatsapp";
import {
  formatNio,
  formatUsd,
  toNumeric,
  type BagItem,
  type StoreSettings,
} from "./types";

interface BagDrawerProps {
  isOpen: boolean;
  items: BagItem[];
  settings: StoreSettings;
  onClose: () => void;
  onRemoveItem: (key: string) => void;
  onClearBag: () => void;
}

export default function BagDrawer({
  isOpen,
  items,
  settings,
  onClose,
  onRemoveItem,
  onClearBag,
}: BagDrawerProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryType, setDeliveryType] = useState<"local" | "envio">("local");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [submittedUrl, setSubmittedUrl] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSubmittedUrl(null);
        setSaveWarning(null);
        setErrorMsg(null);
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const exchangeRate = toNumeric(settings.exchange_rate, 36.6243);
  const totalNio = items.reduce((sum, item) => sum + toNumeric(item.priceNio), 0);

  const handleClose = () => {
    setSubmittedUrl(null);
    setSaveWarning(null);
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);
    setSaveWarning(null);

    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();
    const trimmedNote = note.trim();

    if (items.length === 0) {
      setErrorMsg("Agrega al menos una prenda antes de enviar tu pedido.");
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setErrorMsg("Escribe tu nombre (entre 2 y 100 caracteres).");
      return;
    }
    if (trimmedPhone.length < 7 || trimmedPhone.length > 25) {
      setErrorMsg("Escribe un número de teléfono o WhatsApp válido.");
      return;
    }
    if (trimmedNote.length > 400) {
      setErrorMsg("La nota no puede pasar de 400 caracteres.");
      return;
    }
    if (totalNio <= 0) {
      setErrorMsg("El total del pedido no es válido.");
      return;
    }

    setSubmitting(true);

    try {
      const inquiryItems: InquiryItem[] = items.map((item) => ({
        code: item.code,
        name: item.name,
        size: item.size,
        priceNio: toNumeric(item.priceNio),
      }));

      const waUrl = buildWhatsAppUrl({
        whatsappNumber: settings.whatsapp_number,
        storeName: settings.store_name,
        exchangeRate: exchangeRate > 0 ? exchangeRate : 36.6243,
        customerName: trimmedName,
        customerPhone: trimmedPhone,
        deliveryType,
        note: trimmedNote,
        items: inquiryItems,
      });

      const supabase = createClient();
      const { error } = await supabase.from("inquiries").insert({
        customer_name: trimmedName,
        customer_phone: trimmedPhone,
        delivery_type: deliveryType,
        note: trimmedNote,
        items: inquiryItems,
        total_nio: totalNio,
        status: "pendiente",
      });

      if (error) {
        console.error("Error al registrar solicitud:", error.message);
        setSaveWarning(
          "No pudimos guardar una copia en el sistema, pero tu mensaje de WhatsApp ya está listo para enviarse."
        );
      }

      setSubmittedUrl(waUrl);
      onClearBag();
      setNote("");
    } catch (err) {
      console.error("Error inesperado al enviar pedido:", err);
      setErrorMsg("Ocurrió un problema al preparar tu pedido. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-foreground/45 backdrop-blur-[2px]"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bag-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-card text-card-foreground shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2
              id="bag-drawer-title"
              className="font-heading text-2xl font-semibold text-foreground"
            >
              Tu bolsa
            </h2>
            <p className="text-xs text-muted-foreground">
              {items.length} {items.length === 1 ? "prenda seleccionada" : "prendas seleccionadas"}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar bolsa"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted"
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

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {submittedUrl ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-8 text-center">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary">
                <svg
                  className="h-7 w-7"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-heading text-2xl font-semibold text-foreground">
                  ¡Tu pedido está listo!
                </h3>
                <p className="text-sm text-muted-foreground">
                  Pulsa el botón para abrir WhatsApp con el detalle de tus prendas y confirmar disponibilidad.
                </p>
              </div>

              {saveWarning && (
                <div className="w-full rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  {saveWarning}
                </div>
              )}

              <a
                href={submittedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95"
              >
                Abrir WhatsApp y enviar pedido
              </a>

              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:bg-accent"
              >
                Seguir viendo el catálogo
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 py-12 text-center text-muted-foreground">
              <svg
                className="h-11 w-11 opacity-55"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 8h12l1 12H5L6 8Z" />
                <path d="M9 8V6a3 3 0 0 1 6 0v2" />
              </svg>
              <p className="text-sm">Tu bolsa está vacía por ahora.</p>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-full border border-border px-4 py-2 text-xs font-medium text-foreground hover:bg-muted"
              >
                Explorar prendas
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="divide-y divide-border rounded-xl border border-border bg-background/60">
                {items.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 p-3">
                    <div className="h-16 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
                      {item.image && !failedImages[item.key] ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [item.key]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] font-mono text-muted-foreground">
                          #{item.code}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        #{item.code} · Talla <strong>{item.size}</strong>
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-foreground">
                        {formatNio(item.priceNio)}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({formatUsd(item.priceNio, exchangeRate)})
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.key)}
                      aria-label={`Quitar ${item.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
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
                        <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between rounded-xl bg-secondary px-4 py-3">
                <span className="text-sm font-medium text-secondary-foreground">
                  Total estimado
                </span>
                <div className="text-right">
                  <p className="text-lg font-semibold text-foreground">
                    {formatNio(totalNio)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatUsd(totalNio, exchangeRate)} USD
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Tu nombre
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder="Ej. Ana López"
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-phone"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Teléfono / WhatsApp
                  </label>
                  <input
                    id="customer-phone"
                    type="tel"
                    required
                    minLength={7}
                    maxLength={25}
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="Ej. 8888 1234"
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-foreground">
                    Entrega
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryType("local")}
                      className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                        deliveryType === "local"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      Entrega local
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryType("envio")}
                      className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                        deliveryType === "envio"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      Envío
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-note"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Nota (opcional)
                  </label>
                  <textarea
                    id="customer-note"
                    rows={2}
                    maxLength={400}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Barrio, horario o consulta sobre medidas..."
                    className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                {errorMsg && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 w-full items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting
                    ? "Preparando pedido..."
                    : "Enviar pedido por WhatsApp"}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}