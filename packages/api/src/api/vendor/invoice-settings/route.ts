import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils";
import { cleanPrefix, formatInvoiceNumber, invoiceSettingsProblems, readInvoiceSettings } from "../../../lib/invoices/numbering";

const sellerOf = (req: MedusaRequest) => {
  const id = (req as any).seller_context?.seller_id as string | undefined;
  if (!id) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "No seller selected");
  return id;
};

const view = (s: ReturnType<typeof readInvoiceSettings>) => ({
  prefix: s.prefix,
  next_number: s.next,
  last_number: s.last,
  next_invoice: formatInvoiceNumber(s.prefix, s.next),
  last_invoice: s.last ? formatInvoiceNumber(s.prefix, s.last) : null,
});

/** GET /vendor/invoice-settings → prefix, next number and the last number issued. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const k = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION);
  const seller = await k("seller").where({ id: sellerOf(req) }).whereNull("deleted_at").first("name", "metadata");
  if (!seller) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Store not found");
  res.json(view(readInvoiceSettings(seller)));
}

/**
 * POST /vendor/invoice-settings { prefix?, next_number? }
 * e.g. { prefix: "EZD", next_number: 177 } to carry on from invoice 176 in another system.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = sellerOf(req);
  const body = (req.body ?? {}) as { prefix?: unknown; next_number?: unknown };
  const k = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION);

  const out = await k.transaction(async (trx) => {
    const seller = await trx("seller").where({ id: sellerId }).whereNull("deleted_at").forUpdate().first("name", "metadata");
    if (!seller) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Store not found");
    const current = readInvoiceSettings(seller);
    const problems = invoiceSettingsProblems({ prefix: body.prefix, next: body.next_number }, current);
    if (problems.length) throw new MedusaError(MedusaError.Types.INVALID_DATA, problems.join(" "));

    const metadata = { ...(seller.metadata ?? {}) } as Record<string, unknown>;
    if (body.prefix !== undefined) {
      const p = cleanPrefix(body.prefix);
      if (p) metadata.invoice_prefix = p;
      else delete metadata.invoice_prefix;
    }
    if (body.next_number !== undefined) metadata.invoice_next = Number(body.next_number);
    await trx("seller").where({ id: sellerId }).update({ metadata: JSON.stringify(metadata), updated_at: trx.fn.now() });
    return readInvoiceSettings({ name: seller.name, metadata });
  });
  res.json(view(out));
}
