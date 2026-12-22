export interface InquiryItem {
  code: string
  name: string
  size: string
  priceNio: number
}

export function buildWhatsAppUrl(params: {
  whatsappNumber: string
  storeName: string
  exchangeRate: number
  customerName: string
  customerPhone: string
  deliveryType: 'local' | 'envio'
  note?: string
  items: InquiryItem[]
}) {
  const cleanNumber = params.whatsappNumber.replace(/\D/g, '')
  const totalNio = params.items.reduce((sum, item) => sum + item.priceNio, 0)
  const totalUsd = (totalNio / params.exchangeRate).toFixed(2)

  const lines = [
    `Hola *${params.storeName}*, me interesan estas prendas:`,
    '',
    ...params.items.map(
      (item) =>
        `• *#${item.code}* ${item.name} — Talla: *${item.size}* (C$${item.priceNio.toFixed(0)} / $${(item.priceNio / params.exchangeRate).toFixed(2)})`
    ),
    '',
    `*Total estimado:* C$${totalNio.toFixed(0)} ($${totalUsd})`,
    `*Entrega:* ${params.deliveryType === 'local' ? 'Entrega local' : 'Envío'}`,
    `*Nombre:* ${params.customerName}`,
    `*Teléfono:* ${params.customerPhone}`,
    ...(params.note?.trim() ? [`*Nota:* ${params.note.trim()}`] : []),
  ]

  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(lines.join('\n'))}`
}
