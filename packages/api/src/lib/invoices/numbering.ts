import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";

/**
 * Invoice numbers: one running sequence per vendor, e.g. EZD-000177, EZD-000178…
 *
 * Kept on the seller (seller.metadata):
 *   invoice_prefix  letters before the number   (default: first 3 letters of the store name)
 *   invoice_next    the next number to give out (default 1; the vendor can set it, e.g. 177
 *                   to carry on from their previous system)
 *   invoice_last    the last number given out   (the next number can't go at or below it,
 *                   so no number is ever used twice)
 *
 * An order gets its number once (order.metadata.invoice_number) when it is placed,
 * or the first time its invoice is opened if it was placed before this existed.
 */

export const PAD = 6;

export const defaultPrefix = (name?: string | null) => (name ?? "").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "INV";
export const cleanPrefix = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
export const formatInvoiceNumber = (prefix: string, n: number) => `${prefix}-${String(n).padStart(PAD, "0")}`;

export type InvoiceSettings = { prefix: string; next: number; last: number | null; prefix_is_default: boolean };

export function readInvoiceSettings(seller: { name?: string | null; metadata?: Record<string, unknown> | null }): InvoiceSettings {
  const m = seller.metadata ?? {};
  const set = cleanPrefix(m.invoice_prefix);
  const last = Number.isInteger(Number(m.invoice_last)) && Number(m.invoice_last) > 0 ? Number(m.invoice_last) : null;
  const nextRaw = Number(m.invoice_next);
  const next = Number.isInteger(nextRaw) && nextRaw > 0 ? Math.max(nextRaw, (last ?? 0) + 1) : (last ?? 0) + 1;
  return { prefix: set || defaultPrefix(seller.name), next, last, prefix_is_default: !set };
}

/** Problems with what a vendor typed, in plain words (empty = fine). */
export function invoiceSettingsProblems(input: { prefix?: unknown; next?: unknown }, current: InvoiceSettings): string[] {
  const out: string[] = [];
  if (input.prefix !== undefined && input.prefix !== "" && !cleanPrefix(input.prefix)) out.push("The prefix can only use letters and numbers (up to 8).");
  if (input.next !== undefined) {
    const n = Number(input.next);
    if (!Number.isInteger(n) || n < 1 || n > 99_999_999) out.push("The next invoice number must be a whole number from 1.");
    else if (current.last !== null && n <= current.last) {
      out.push(`Invoice number ${current.last} has already been issued on Cepstrum3D, so the next number must be ${current.last + 1} or higher.`);
    }
  }
  return out;
}

/**
 * The order's invoice number, giving it the vendor's next number if it has none.
 * Row locks on the order and the seller make two requests at once get different numbers.
 */
export async function ensureInvoiceNumber(container: MedusaContainer, orderId: string): Promise<string | null> {
  const k = container.resolve(ContainerRegistrationKeys.PG_CONNECTION);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({ entity: "order", fields: ["id", "metadata", "seller.id"], filters: { id: orderId } });
  const row = data[0] as { metadata?: Record<string, unknown> | null; seller?: { id?: string } | null } | undefined;
  if (!row) return null;
  if (row.metadata?.invoice_number) return String(row.metadata.invoice_number);
  const sellerId = row.seller?.id;
  if (!sellerId) return null;

  return k.transaction(async (trx) => {
    const order = await trx("order").where({ id: orderId }).forUpdate().first("id", "metadata");
    const meta = (order?.metadata ?? {}) as Record<string, unknown>;
    if (meta.invoice_number) return String(meta.invoice_number);

    const seller = await trx("seller").where({ id: sellerId }).forUpdate().first("id", "name", "metadata");
    if (!seller) return null;
    const s = readInvoiceSettings(seller);
    const number = formatInvoiceNumber(s.prefix, s.next);

    await trx("seller")
      .where({ id: sellerId })
      .update({ metadata: JSON.stringify({ ...(seller.metadata ?? {}), invoice_last: s.next, invoice_next: s.next + 1 }) });
    await trx.raw(`UPDATE "order" SET metadata = COALESCE(metadata, '{}'::jsonb) || ?::jsonb WHERE id = ?`, [
      JSON.stringify({ invoice_number: number, invoice_seq: s.next }),
      orderId,
    ]);
    return number;
  });
}
