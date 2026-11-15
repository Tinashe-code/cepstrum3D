import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils";
import { deliveryTimeProblems, readDeliveryTime } from "../../../../lib/delivery/timeline";
import { revalidateStorefront } from "../../../../lib/storefront-cache";

/**
 * POST /vendor/delivery-times/:offer_id { local_days, other_days }
 * One listing's own delivery time; nulls (or {}) go back to the store's times.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = (req as any).seller_context?.seller_id as string | undefined;
  if (!sellerId) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "No seller selected");
  const problems = deliveryTimeProblems(req.body);
  if (problems.length) throw new MedusaError(MedusaError.Types.INVALID_DATA, problems.join(" "));
  const time = readDeliveryTime({ delivery_time: req.body });

  const k = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION);
  const offer = await k("offer").where({ id: req.params.offer_id, seller_id: sellerId }).whereNull("deleted_at").first("id", "metadata");
  if (!offer) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Listing not found");
  const metadata = { ...(offer.metadata ?? {}) };
  if (time) metadata.delivery_time = time;
  else delete metadata.delivery_time;
  await k("offer").where({ id: offer.id }).update({ metadata: JSON.stringify(metadata), updated_at: k.fn.now() });

  await revalidateStorefront(["offers", "products"]).catch(() => undefined);
  res.json({ id: offer.id, delivery_time: time });
}
