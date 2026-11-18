import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils";

/**
 * Checkout rules enforced on the server (the shop asks for these too):
 *   - customers must be logged in to place an order (no guest checkout);
 *   - the delivery address needs a phone number we can call.
 * Runs on POST /store/carts/:id/complete after authenticate("customer").
 */
export async function requireAccountAndPhone(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  const actor = (req as any).auth_context?.actor_id as string | undefined;
  if (!actor) {
    return next(new MedusaError(MedusaError.Types.UNAUTHORIZED, "Please log in or create an account to place your order."));
  }
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
    const { data } = await query.graph({ entity: "cart", fields: ["id", "customer_id", "shipping_address.phone"], filters: { id: req.params.id } });
    const cart = data[0] as { customer_id?: string | null; shipping_address?: { phone?: string | null } | null } | undefined;
    const phone = String(cart?.shipping_address?.phone ?? "").replace(/[\s()-]/g, "");
    if (cart && !/^\+?\d{9,15}$/.test(phone)) {
      return next(new MedusaError(MedusaError.Types.INVALID_DATA, "Please add a phone number to your delivery details so we can call you about delivery."));
    }
  } catch (e) {
    req.scope.resolve(ContainerRegistrationKeys.LOGGER).error(`[checkout] phone check: ${(e as Error).message}`);
  }
  next();
}
