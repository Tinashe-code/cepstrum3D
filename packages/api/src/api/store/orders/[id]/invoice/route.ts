import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { loadInvoiceOrder, sendInvoice } from "../../../../../lib/invoices/invoice";

/** GET /store/orders/:id/invoice → PDF invoice, for the customer who placed the order. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const order = await loadInvoiceOrder(req.scope, req.params.id);
  if (!order || !order.customer_id || order.customer_id !== req.auth_context?.actor_id) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found");
  }
  await sendInvoice(req.scope, order, res);
}
