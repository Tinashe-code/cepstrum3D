import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { getDeliverySettings } from "../../../../lib/delivery/settings";
import { estimate, readDeliveryTime, resolveDeliveryTime, sellerDeliveryInfo } from "../../../../lib/delivery/timeline";

/**
 * GET /store/delivery/times?offer_id=offer_1,offer_2
 *
 * Estimated delivery for listings, for the product page: in the vendor's own
 * city (same day possible) and to other cities by bus (flat fee). Working
 * days only; orders after the cut-off or at the weekend count from the next
 * working day.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const ids = String(req.query.offer_id ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);
  const settings = getDeliverySettings();
  if (!ids.length) return res.json({ delivery_times: {} });

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { data: offers } = await query.graph({ entity: "offer", fields: ["id", "seller_id", "metadata"], filters: { id: ids } });
  const rows = offers as { id: string; seller_id: string; metadata?: unknown }[];
  const sellers = await sellerDeliveryInfo(req.scope, [...new Set(rows.map((o) => o.seller_id))]);

  const delivery_times: Record<string, unknown> = {};
  for (const o of rows) {
    const s = sellers[o.seller_id];
    const d = resolveDeliveryTime([readDeliveryTime(o.metadata), s?.time], settings);
    delivery_times[o.id] = {
      vendor_city: (s?.address.city as string) || "",
      local: estimate(d.local_days, settings),
      other: estimate(d.other_days, settings),
      out_of_city_fee: settings.outOfCityFee,
      cutoff: settings.cutoff,
    };
  }
  res.json({ delivery_times });
}
