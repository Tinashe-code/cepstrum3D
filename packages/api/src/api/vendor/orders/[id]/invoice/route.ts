import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { loadInvoiceOrder, sendInvoice } from "../../../../../lib/invoices/invoice";

/** GET /vendor/orders/:id/invoice → PDF invoice for one of this vendor's orders. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = (req as any).seller_context?.seller_id as string | undefined;
  const order = await loadInvoiceOrder(req.scope, req.params.id);
  if (!order || !sellerId || order.seller?.id !== sellerId) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found");
  await sendInvoice(req.scope, order, res);
}
