import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils";
import { getDeliverySettings } from "../../../lib/delivery/settings";
import { deliveryTimeProblems, readDeliveryTime, sellerDeliveryInfo } from "../../../lib/delivery/timeline";
import { revalidateStorefront } from "../../../lib/storefront-cache";

const sellerOf = (req: MedusaRequest) => {
  const id = (req as any).seller_context?.seller_id as string | undefined;
  if (!id) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "No seller selected");
  return id;
};

/**
 * GET /vendor/delivery-times: the store's delivery times, the platform
 * defaults, the vendor's city and every listing's own delivery time (if set).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = sellerOf(req);
  const settings = getDeliverySettings();
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const [info, { data }] = await Promise.all([
    sellerDeliveryInfo(req.scope, [sellerId]),
    query.graph({
      entity: "offer",
      fields: ["id", "sku", "metadata", "product.title", "product_variant.title"],
      filters: { seller_id: sellerId },
      pagination: { take: 1000, order: { created_at: "DESC" } },
    }),
  ]);
  res.json({
    city: (info[sellerId]?.address.city as string) || "",
    store: info[sellerId]?.time ?? { local_days: null, other_days: null },
    defaults: { local_days: settings.localDays, other_days: settings.otherDays, cutoff: settings.cutoff, out_of_city_fee: settings.outOfCityFee },
    listings: (data as any[]).map((o) => ({
      id: o.id,
      sku: o.sku,
      product_title: o.product?.title ?? "",
      variant_title: o.product_variant?.title ?? "",
      delivery_time: readDeliveryTime(o.metadata),
    })),
  });
}

/** POST /vendor/delivery-times { local_days, other_days } — the store default (null = platform default). */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = sellerOf(req);
  const problems = deliveryTimeProblems(req.body);
  if (problems.length) throw new MedusaError(MedusaError.Types.INVALID_DATA, problems.join(" "));
  const time = readDeliveryTime({ delivery_time: req.body });

  const k = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION);
  const seller = await k("seller").where({ id: sellerId }).whereNull("deleted_at").first("id", "metadata");
  if (!seller) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Store not found");
  const metadata = { ...(seller.metadata ?? {}) };
  if (time) metadata.delivery_time = time;
  else delete metadata.delivery_time;
  await k("seller").where({ id: sellerId }).update({ metadata: JSON.stringify(metadata), updated_at: k.fn.now() });

  await revalidateStorefront(["offers", "products"]).catch(() => undefined);
  res.json({ store: time ?? { local_days: null, other_days: null } });
}
