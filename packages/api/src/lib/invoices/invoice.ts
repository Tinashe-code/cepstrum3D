import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import PDFDocument from "pdfkit";
import { sellerDeliveryInfo } from "../delivery/timeline";
import { siteName, storefrontUrl } from "../notifications/layout";
import { defaultPrefix, ensureInvoiceNumber, formatInvoiceNumber } from "./numbering";

/**
 * PDF invoice for one vendor order (an order on Cepstrum3D is split per vendor,
 * so the vendor is the one invoicing the customer).
 *
 * Layout follows the vendor's own invoice: logo and business details top
 * left, "Invoice" + number + balance due top right, bill-to and dates, a line
 * table (#, Description, Qty, Rate, Amount), totals, "Thanks for your business."
 *
 * Invoice number: the vendor's own running sequence, e.g. EZD-000177 (see ./numbering.ts).
 */

type Address = {
  company?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  address_1?: string | null;
  address_2?: string | null;
  city?: string | null;
  province?: string | null;
  postal_code?: string | null;
  phone?: string | null;
};
type Item = {
  title?: string | null;
  product_title?: string | null;
  variant_title?: string | null;
  quantity?: number;
  detail?: { quantity?: number };
  unit_price?: number;
  metadata?: Record<string, unknown> | null;
};
export type InvoiceOrder = {
  id: string;
  display_id: number;
  created_at: string | Date;
  email?: string | null;
  customer_id?: string | null;
  metadata?: Record<string, unknown> | null;
  currency_code: string;
  total?: number;
  item_total?: number;
  shipping_total?: number;
  discount_total?: number;
  seller?: {
    id: string;
    name: string;
    handle?: string | null;
    email?: string | null;
    phone?: string | null;
    logo?: string | null;
    website_url?: string | null;
    metadata?: Record<string, unknown> | null;
    address?: Address | null;
    professional_details?: { corporate_name?: string | null; registration_number?: string | null; tax_id?: string | null } | null;
  } | null;
  items?: Item[];
  shipping_methods?: { name?: string | null; amount?: number }[];
  shipping_address?: Address | null;
  billing_address?: Address | null;
  payment_collections?: { amount?: number; captured_amount?: number; status?: string }[];
};

const FIELDS = [
  "id",
  "display_id",
  "created_at",
  "email",
  "customer_id",
  "metadata",
  "currency_code",
  "total",
  "item_total",
  "shipping_total",
  "discount_total",
  "seller.id",
  "seller.name",
  "seller.handle",
  "seller.email",
  "seller.phone",
  "seller.logo",
  "seller.website_url",
  "seller.metadata",
  "seller.address.*",
  "seller.professional_details.*",
  "items.title",
  "items.product_title",
  "items.variant_title",
  "items.quantity",
  "items.detail.quantity",
  "items.unit_price",
  "items.metadata",
  "shipping_methods.name",
  "shipping_methods.amount",
  "shipping_address.*",
  "billing_address.*",
  "payment_collections.amount",
  "payment_collections.captured_amount",
  "payment_collections.status",
];

export async function loadInvoiceOrder(container: MedusaContainer, orderId: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({ entity: "order", fields: FIELDS, filters: { id: orderId } });
  return data[0] as unknown as InvoiceOrder | undefined;
}

export function invoiceNumber(o: InvoiceOrder) {
  if (o.metadata?.invoice_number) return String(o.metadata.invoice_number);
  // Only when numbering failed: fall back to the order number.
  return formatInvoiceNumber(String(o.seller?.metadata?.invoice_prefix ?? "") || defaultPrefix(o.seller?.name), o.display_id);
}

const money = (n: number, currency: string) => {
  const v = (Math.round(Number(n || 0) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency.toUpperCase() === "USD" ? `$${v}` : `${v} ${currency.toUpperCase()}`;
};
const plain = (n: number) => (Math.round(Number(n || 0) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "18 May 2026" in Harare time. */
const dateText = (d: string | Date) => {
  const h = new Date(new Date(d).getTime() + 2 * 3600_000);
  return `${String(h.getUTCDate()).padStart(2, "0")} ${MONTHS[h.getUTCMonth()]} ${h.getUTCFullYear()}`;
};
const lines = (a?: Address | null) =>
  [
    a?.company,
    a?.address_1,
    a?.address_2,
    [a?.city, a?.province].filter(Boolean).join(", "),
    a?.postal_code,
  ].filter((x): x is string => !!x && !!String(x).trim());

/** Invoice rows; a line partly bought at a sale price is split into two rows. */
export function invoiceRows(o: InvoiceOrder) {
  const rows: { title: string; detail: string; qty: number; rate: number; amount: number }[] = [];
  for (const i of o.items ?? []) {
    const qty = Number(i.quantity ?? i.detail?.quantity ?? 0);
    const title = i.product_title || i.title || "Item";
    const detail = [i.variant_title && i.variant_title !== "Default variant" ? i.variant_title : "", i.title && i.title !== title ? i.title : ""]
      .filter(Boolean)
      .join(" · ");
    const m = i.metadata ?? {};
    const saleUnits = Number(m.sale_units ?? 0);
    const salePrice = Number(m.sale_price);
    const normal = Number(m.quantity_price);
    if (saleUnits > 0 && saleUnits < qty && Number.isFinite(salePrice) && Number.isFinite(normal)) {
      rows.push({ title, detail: [detail, "sale price"].filter(Boolean).join(" · "), qty: saleUnits, rate: salePrice, amount: saleUnits * salePrice });
      rows.push({ title, detail, qty: qty - saleUnits, rate: normal, amount: (qty - saleUnits) * normal });
    } else {
      const rate = Number(i.unit_price ?? 0);
      rows.push({ title, detail: saleUnits >= qty && saleUnits > 0 ? [detail, "sale price"].filter(Boolean).join(" · ") : detail, qty, rate, amount: rate * qty });
    }
  }
  return rows;
}

async function fetchImage(raw?: string | null): Promise<Buffer | null> {
  if (!raw) return null;
  // Uploaded files can be stored as a path on this server ("/static/…").
  const origin = (process.env.FILE_BACKEND_URL || "http://localhost:9000/static").replace(/\/static\/?$/, "");
  const url = raw.startsWith("/") ? `${origin}${raw}` : raw;
  if (!/^https?:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // pdfkit reads PNG and JPEG only.
    const png = buf[0] === 0x89 && buf[1] === 0x50;
    const jpg = buf[0] === 0xff && buf[1] === 0xd8;
    return png || jpg ? buf : null;
  } catch {
    return null;
  }
}

export async function renderInvoicePdf(container: MedusaContainer, o: InvoiceOrder): Promise<Buffer> {
  const cur = o.currency_code || "usd";
  const seller = o.seller;
  let from = lines(seller?.address);
  if (!from.length && seller?.id) {
    const info = (await sellerDeliveryInfo(container, [seller.id]).catch(() => ({}) as never))[seller.id];
    from = lines(info?.address as Address | undefined);
  }
  const logo = await fetchImage(seller?.logo);

  const total = Number(o.total ?? 0);
  const paid = (o.payment_collections ?? []).reduce((s, p) => s + Number(p.captured_amount ?? 0), 0);
  const balance = Math.max(0, Math.round((total - paid) * 100) / 100);
  const rows = invoiceRows(o);
  const number = invoiceNumber(o);
  const billTo = o.billing_address?.address_1 ? o.billing_address : o.shipping_address;
  const customer = [billTo?.first_name, billTo?.last_name].filter(Boolean).join(" ") || o.email || "Customer";

  const doc = new PDFDocument({ size: "A4", margins: { top: 48, left: 48, right: 48, bottom: 20 }, info: { Title: `Invoice ${number}`, Author: seller?.name ?? siteName() } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const L = 48;
  const R = doc.page.width - 48;
  const W = R - L;
  const dark = "#111111";
  const grey = "#555555";

  // ---- Header: vendor (left), invoice + balance (right)
  let y = 48;
  if (logo) {
    try {
      doc.image(logo, L, y, { fit: [90, 70] });
      y += 78;
    } catch {
      // unreadable image: skip it
    }
  }
  doc.fillColor(dark).font("Helvetica-Bold").fontSize(11).text(seller?.name ?? siteName(), L, y);
  doc.font("Helvetica").fontSize(9).fillColor(dark);
  const sellerLines = [
    ...from,
    seller?.email,
    seller?.website_url || (seller?.handle ? `${storefrontUrl()}/sellers/${seller.handle}` : null),
    seller?.phone,
    seller?.professional_details?.tax_id ? `Tax ID: ${seller.professional_details.tax_id}` : null,
  ].filter(Boolean) as string[];
  for (const l of sellerLines) doc.text(l, L, doc.y, { width: 260 });
  const leftBottom = doc.y;

  doc.font("Helvetica").fontSize(28).fillColor(dark).text("Invoice", L, 48, { width: W, align: "right" });
  doc.font("Helvetica-Bold").fontSize(9).text(`# ${number}`, L, doc.y + 2, { width: W, align: "right" });
  doc.moveDown(1.2);
  doc.font("Helvetica-Bold").fontSize(8).fillColor(grey).text(balance > 0 ? "Balance Due" : "Status", L, doc.y, { width: W, align: "right" });
  doc.font("Helvetica-Bold").fontSize(12).fillColor(dark).text(balance > 0 ? money(balance, cur) : "PAID", L, doc.y + 2, { width: W, align: "right" });

  // ---- Bill to + dates
  y = Math.max(leftBottom, doc.y) + 30;
  doc.font("Helvetica-Bold").fontSize(10).fillColor(dark).text(customer, L, y);
  doc.font("Helvetica").fontSize(9);
  for (const l of [...lines(billTo), billTo?.phone, o.email].filter(Boolean) as string[]) doc.text(l, L, doc.y, { width: 250 });
  const billBottom = doc.y;

  const meta: [string, string][] = [
    ["Invoice Date :", dateText(o.created_at)],
    ["Order :", `#${o.display_id}`],
    ["Terms :", "Due on Receipt"],
    ["Due Date :", dateText(o.created_at)],
  ];
  let my = y + 2;
  for (const [k, v] of meta) {
    doc.font("Helvetica").fontSize(9).fillColor(dark).text(k, L + 250, my, { width: 140, align: "right" });
    doc.text(v, L + 400, my, { width: W - 400, align: "right" });
    my += 18;
  }

  // ---- Table
  y = Math.max(billBottom, my) + 24;
  const col = { n: L + 8, d: L + 34, q: L + W - 200, r: L + W - 125, a: L + W - 70 };
  doc.rect(L, y, W, 22).fill("#3C3C3C");
  doc.fillColor("#FFFFFF").font("Helvetica").fontSize(9);
  doc.text("#", col.n, y + 7);
  doc.text("Description", col.d, y + 7);
  doc.text("Qty", col.q, y + 7, { width: 50, align: "right" });
  doc.text("Rate", col.r, y + 7, { width: 50, align: "right" });
  doc.text("Amount", col.a, y + 7, { width: 62, align: "right" });
  y += 30;

  const ensureSpace = (h: number) => {
    if (y + h > doc.page.height - 90) {
      doc.addPage();
      y = 48;
    }
  };
  const row = (n: string, title: string, detail: string, qty: string, rate: string, amount: string) => {
    ensureSpace(36);
    doc.fillColor(dark).font("Helvetica").fontSize(9);
    doc.text(n, col.n, y);
    doc.text(title, col.d, y, { width: col.q - col.d - 10 });
    const titleBottom = doc.y;
    if (detail) doc.fillColor(grey).fontSize(8).text(detail, col.d, titleBottom + 1, { width: col.q - col.d - 10 });
    const bottom = doc.y;
    doc.fillColor(dark).fontSize(9);
    doc.text(qty, col.q, y, { width: 50, align: "right" });
    doc.text(rate, col.r, y, { width: 50, align: "right" });
    doc.text(amount, col.a, y, { width: 62, align: "right" });
    y = Math.max(bottom, y + 12) + 9;
    doc.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor("#D4D4D8").stroke();
    y += 9;
  };
  rows.forEach((r, i) => row(String(i + 1), r.title, r.detail, plain(r.qty), plain(r.rate), plain(r.amount)));
  const delivery = Number(o.shipping_total ?? 0);
  const method = (o.shipping_methods ?? []).map((m) => m.name).filter(Boolean).join(", ");
  if (delivery > 0 || method) row(String(rows.length + 1), "Delivery", method, "1.00", plain(delivery), plain(delivery));

  // ---- Totals
  ensureSpace(130);
  const totalsLine = (label: string, value: string, bold = false, shade = false) => {
    if (shade) doc.rect(L + W - 230, y - 6, 230, 24).fill("#F4F4F2");
    doc.fillColor(dark).font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9);
    doc.text(label, L + W - 300, y, { width: 150, align: "right" });
    doc.text(value, L + W - 140, y, { width: 132, align: "right" });
    y += 22;
  };
  const sub = rows.reduce((s, r) => s + r.amount, 0) + delivery;
  totalsLine("Sub Total", plain(sub));
  if (Number(o.discount_total ?? 0) > 0) totalsLine("Discount", `-${plain(Number(o.discount_total))}`);
  totalsLine("Total", money(total, cur), true);
  if (paid > 0) totalsLine("Paid", `-${money(paid, cur)}`);
  totalsLine("Balance Due", money(balance, cur), true, true);

  // ---- Footer
  y += 30;
  ensureSpace(60);
  doc.fillColor(dark).font("Helvetica").fontSize(9).text("Thanks for your business.", L, y);
  const footY = doc.page.height - 60;
  doc.moveTo(L, footY).lineTo(R, footY).lineWidth(0.5).strokeColor("#D4D4D8").stroke();
  doc.fillColor(grey).fontSize(8).text(`Sold on ${siteName()} · ${storefrontUrl().replace(/^https?:\/\//, "").replace(/\/[a-z]{2}$/, "")}`, L, footY + 8, {
    width: W,
    lineBreak: false,
  });

  doc.end();
  return done;
}

export const invoiceFileName = (o: InvoiceOrder) => `${invoiceNumber(o)}.pdf`;

/** Send the PDF for an order the caller is allowed to see. */
export async function sendInvoice(container: MedusaContainer, order: InvoiceOrder, res: { setHeader: (k: string, v: string) => void; send: (b: Buffer) => void }) {
  let o = order;
  if (!o.metadata?.invoice_number) {
    const n = await ensureInvoiceNumber(container, o.id).catch(() => null);
    if (n) o = { ...o, metadata: { ...(o.metadata ?? {}), invoice_number: n } };
  }
  const pdf = await renderInvoicePdf(container, o);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${invoiceFileName(o)}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(pdf);
}
