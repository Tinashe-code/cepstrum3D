import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { buildDeliveryContext } from "../../../../../lib/delivery/context";
import { DeliveryQuoteError, outOfCityNotice, quoteDelivery } from "../../../../../lib/delivery/quote";
import { legEstimate, readDeliveryTime } from "../../../../../lib/delivery/timeline";
import { orderThresholdLabel } from "../../../../../lib/delivery/rules";
import { getDeliverySettings } from "../../../../../lib/delivery/settings";

/**
 * GET /store/carts/:id/delivery-quote
 *
 * Per-vendor delivery breakdown for checkout: price (not the distance), or why it's
 * free — the same numbers the "Delivery" shipping option charges. Also how
 * much more the cart needs for store-wide free delivery, the estimated
 * arrival per vendor (working days), and the bus-delivery notice for
 * customers in another town from a vendor.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const settings = getDeliverySettings();
  const cartId = req.params.id;

  const { data } = await query.graph({
    entity: "cart",
    fields: ["id", "shipping_address.*"],
    filters: { id: cartId },
  });
  const cart = data[0] as { shipping_address?: Record<string, unknown> | null } | undefined;
  if (!cart) {
    return res.status(404).json({ message: "Cart not found" });
  }

  const ctx = await buildDeliveryContext(req.scope, cartId);
  const locationIds = Object.keys(ctx.legs);
  const { data: locations } = locationIds.length
    ? await query.graph({
        entity: "stock_location",
        fields: ["id", "address.*"],
        filters: { id: locationIds },
      })
    : { data: [] as unknown[] };
  const { data: sellers } = locationIds.length
    ? await query.graph({
        entity: "seller",
        fields: ["id", "name", "metadata"],
        filters: { id: [...new Set(Object.values(ctx.legs).map((l) => l.seller_id))] },
      })
    : { data: [] as unknown[] };

  const vendors = await Promise.all(
    (locations as { id: string; address?: Record<string, unknown> }[])
      .filter((loc) => ctx.legs[loc.id]?.items.length)
      .map(async (loc) => {
        const leg = ctx.legs[loc.id];
        const seller = (sellers as { id: string; name: string; metadata?: unknown }[]).find((s) => s.id === leg.seller_id);
        const base = { seller_id: leg.seller_id, seller_name: seller?.name ?? "", from_city: (loc.address?.city as string) ?? "" };
        const eta = (sameCity: boolean) =>
          legEstimate(leg.items.map((i) => i.delivery_time ?? null), readDeliveryTime(seller?.metadata), sameCity, settings);
        try {
          const quote = await quoteDelivery({
            from: (loc.address ?? {}) as never,
            to: cart.shipping_address as never,
            items: leg.items,
            goodsTotal: ctx.goods_total,
            settings,
          });
          // Distance and the per-km rate stay on the server: customers see the price only.
          const { km: _km, estimated: _est, ...shown } = quote;
          return {
            ...base,
            ...shown,
            estimate: eta(!quote.out_of_city),
            ...(quote.out_of_city
              ? { notice: outOfCityNotice(quote.amount, base.from_city, cart.shipping_address?.city as string | undefined) }
              : {}),
          };
        } catch (e) {
          if (e instanceof DeliveryQuoteError) return { ...base, error: e.message };
          throw e;
        }
      })
  );

  const remaining = settings.freeMinOrder > 0 ? Math.round(Math.max(0, settings.freeMinOrder - ctx.goods_total) * 100) / 100 : null;

  res.json({
    delivery_quote: {
      vendors,
      total: vendors.reduce((sum, v) => sum + (("amount" in v && v.amount) || 0), 0),
      goods_total: Math.round(ctx.goods_total * 100) / 100,
      free_order: {
        label: orderThresholdLabel(settings),
        min_order: settings.freeMinOrder,
        cities: settings.freeOrderCities,
        remaining,
      },
      out_of_city_fee: settings.outOfCityFee,
      cutoff: settings.cutoff,
    },
  });
}
