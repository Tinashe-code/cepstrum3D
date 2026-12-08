import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils";

/**
 * GET /vendor/inventory-overview: this vendor's stock grouped by product
 * (Loyverse-style) — one row per product with totals, its variants underneath.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = (req as any).seller_context?.seller_id as string | undefined;
  if (!sellerId) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "No seller selected");
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({
    entity: "offer",
    fields: [
      "id", "sku",
      "product.id", "product.title", "product.thumbnail",
      "product_variant.id", "product_variant.title",
      "prices.amount", "prices.currency_code", "prices.min_quantity",
      "inventory_item_link.required_quantity",
      "inventory_item_link.inventory_item.id",
      "inventory_item_link.inventory_item.title",
      "inventory_item_link.inventory_item.location_levels.location_id",
      "inventory_item_link.inventory_item.location_levels.stocked_quantity",
      "inventory_item_link.inventory_item.location_levels.reserved_quantity",
    ],
    filters: { seller_id: sellerId },
    pagination: { take: 5000, order: { created_at: "DESC" } },
  });

  const groups = new Map<string, any>();
  for (const o of data as any[]) {
    const link = (o.inventory_item_link ?? [])[0];
    const item = link?.inventory_item;
    const levels = (item?.location_levels ?? []).map((l: any) => ({
      location_id: l.location_id,
      stocked: Number(l?.stocked_quantity ?? 0),
      reserved: Number(l?.reserved_quantity ?? 0),
    }));
    const stocked = levels.reduce((s: number, l: any) => s + l.stocked, 0);
    const reserved = levels.reduce((s: number, l: any) => s + l.reserved, 0);
    const price = (o.prices ?? []).find((p: any) => !p?.min_quantity || Number(p.min_quantity) <= 1);

    const productId = o.product?.id ?? "none";
    if (!groups.has(productId)) {
      groups.set(productId, {
        id: productId,
        title: o.product?.title ?? "Not linked to a product",
        thumbnail: o.product?.thumbnail ?? null,
        variants: [],
      });
    }
    groups.get(productId).variants.push({
      offer_id: o.id,
      variant_id: o.product_variant?.id ?? null,
      title: o.product_variant?.title || item?.title || o.sku || "Default",
      sku: o.sku ?? null,
      inventory_item_id: item?.id ?? null,
      price: price ? Number(price.amount) : null,
      currency_code: price?.currency_code ?? "usd",
      stocked,
      reserved,
      available: stocked - reserved,
      levels,
    });
  }

  const products = [...groups.values()]
    .map((g) => {
      g.variants.sort((a: any, b: any) => String(a.title).localeCompare(String(b.title)));
      const prices = g.variants.map((v: any) => v.price).filter((p: any) => p != null);
      return {
        ...g,
        stocked: g.variants.reduce((s: number, v: any) => s + v.stocked, 0),
        reserved: g.variants.reduce((s: number, v: any) => s + v.reserved, 0),
        available: g.variants.reduce((s: number, v: any) => s + v.available, 0),
        min_price: prices.length ? Math.min(...prices) : null,
        max_price: prices.length ? Math.max(...prices) : null,
        currency_code: g.variants[0]?.currency_code ?? "usd",
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  res.json({ products });
}
