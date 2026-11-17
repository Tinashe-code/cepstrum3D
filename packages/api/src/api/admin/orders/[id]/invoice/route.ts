import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { loadInvoiceOrder, sendInvoice } from "../../../../../lib/invoices/invoice";

/** GET /admin/orders/:id/invoice → PDF invoice for any order (admins only). */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const order = await loadInvoiceOrder(req.scope, req.params.id);
  if (!order) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found");
  await sendInvoice(req.scope, order, res);
}
