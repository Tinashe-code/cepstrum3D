import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { claimGuestOrderGroup } from "../../../../../lib/orders/guest-orders";

/**
 * POST /store/guest-orders/:id/claim → add an order placed without an account
 * to the logged-in customer's account (same email address required).
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  res.json(await claimGuestOrderGroup(req.scope, req.params.id, req.auth_context.actor_id));
}
