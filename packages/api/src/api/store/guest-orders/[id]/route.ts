import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { guestOrderSummary } from "../../../../lib/orders/guest-orders";

/** GET /store/guest-orders/:id → order confirmation for a checkout done without an account. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const summary = await guestOrderSummary(req.scope, req.params.id);
  if (!summary) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found");
  res.json({ order_group: summary });
}
