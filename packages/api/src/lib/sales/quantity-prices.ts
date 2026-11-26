import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils";
import { refreshCartItemsWorkflow } from "@medusajs/medusa/core-flows";
import { liveSaleLimitsForOffers, liveSalePricesForOffers } from "./sale-limits";
import { applyVariantThumbnails } from "../catalog/variant-thumbnails";

/**
 * Quantity price ranges ("1–3: $10 each, 4 and above: $9 each").
 *
 * A vendor sets ranges on a listing (offer.metadata.quantity_prices):
 *   [{ min_quantity: 1, max_quantity: 3, unit_price: 10 },
 *    { min_quantity: 4, max_quantity: null, unit_price: 9 }]   // null = "and above"
 *
 * When the cart quantity falls in a range, EVERY item on that line is charged the
 * range's price (4 items = 4 × $9). A quantity no range covers pays the normal price.
 * Stock stays on the listing (one item = one unit of stock).
 *
 * Limited sales are handled here too: units still available at the sale price
 * get it, the rest of the line pays the normal price (see applyQuantityPrices).
 *
 * The price is set here on the server after every cart change and again at
 * checkout, so customers can't set it themselves.
 */

export type QuantityRange = { min_quantity: number; max_quantity: number | null; unit_price: number };

const MAX_QTY = 100000;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Cleaned-up ranges from offer metadata, sorted by start; overlapping/invalid ones dropped. */
export function readRanges(metadata: unknown): QuantityRange[] {
  const raw = (metadata as any)?.quantity_prices;
  if (!Array.isArray(raw)) return [];
  const ranges: QuantityRange[] = [];
  for (const t of raw) {
    const min = Number(t?.min_quantity);
    const max = t?.max_quantity === null || t?.max_quantity === undefined || t?.max_quantity === "" ? null : Number(t.max_quantity);
    const price = Number(t?.unit_price);
    if (!Number.isInteger(min) || min < 1 || min > MAX_QTY) continue;
    if (max !== null && (!Number.isInteger(max) || max < min)) continue;
    if (!Number.isFinite(price) || price <= 0) continue;
    ranges.push({ min_quantity: min, max_quantity: max, unit_price: r2(price) });
  }
  ranges.sort((a, b) => a.min_quantity - b.min_quantity);
  // Drop any range that overlaps the one before it.
  return ranges.filter((r, i) => i === 0 || (ranges[i - 1].max_quantity !== null && r.min_quantity > ranges[i - 1].max_quantity!));
}

/** Problems with a vendor's ranges, in plain words (empty = fine). */
export function rangeProblems(raw: unknown[]): string[] {
  const problems: string[] = [];
  const rows = raw.map((t: any) => ({
    min: Number(t?.min_quantity),
    max: t?.max_quantity === null || t?.max_quantity === undefined || t?.max_quantity === "" ? null : Number(t.max_quantity),
    price: Number(t?.unit_price),
  }));
  rows.forEach((r, i) => {
    const n = `Row ${i + 1}`;
    if (!Number.isInteger(r.min) || r.min < 1) problems.push(`${n}: "from" must be a whole number of 1 or more.`);
    if (r.max !== null && (!Number.isInteger(r.max) || r.max < r.min)) problems.push(`${n}: "to" must be empty (= and above) or a whole number not below "from".`);
    if (!Number.isFinite(r.price) || r.price <= 0) problems.push(`${n}: price must be above 0.`);
  });
  const sorted = [...rows].sort((a, b) => a.min - b.min);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    if (prev.max === null || sorted[i].min <= prev.max) {
      problems.push(`The ranges starting at ${prev.min} and ${sorted[i].min} overlap.`);
    }
  }
  return problems;
}

/** Price per item for `qty`, or null if no range covers it. */
export function rangePrice(qty: number, ranges: QuantityRange[]) {
  const r = ranges.find((x) => qty >= x.min_quantity && (x.max_quantity === null || qty <= x.max_quantity));
  return r ? r.unit_price : null;
}

type CartItem = {
  id: string;
  quantity: number;
  unit_price: number;
  is_custom_price?: boolean;
  product_title?: string | null;
  metadata?: Record<string, any> | null;
};

/** Keys this re-pricing writes on a cart line (copied onto the order line). */
const PRICING_KEYS = ["regular_unit_price", "quantity_price", "sale_units", "sale_price", "sale_price_list_id"];

/**
 * Re-price every cart line whose listing has quantity ranges and/or a live sale.
 *
 *   normal price per item = the quantity range's price for this quantity, else the listing's normal price
 *   sale units            = min(quantity, units left at the sale price)   (all of them if the sale has no limit)
 *   line total            = sale units × sale price + the rest × normal price per item
 *
 * So 2 printers with 1 left on sale = $295 + $350. Returns the lines whose
 * price went up (used at checkout to ask the customer to check the cart).
 */
export async function applyQuantityPrices(container: MedusaContainer, cartId: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data: carts } = await query.graph({
    entity: "cart",
    fields: ["id", "completed_at", "currency_code", "items.id", "items.quantity", "items.unit_price", "items.is_custom_price", "items.product_title", "items.metadata"],
    filters: { id: cartId },
  });
  const cart = carts[0] as { completed_at?: string | null; currency_code?: string; items?: CartItem[] } | undefined;
  const increased: { title: string; before: number; after: number }[] = [];
  if (!cart || cart.completed_at) return increased;

  const items = (cart.items ?? []).filter((i) => i?.metadata?.offer_id);
  if (!items.length) return increased;
  const currency = String(cart.currency_code ?? "usd").toLowerCase();

  const offerIds = [...new Set(items.map((i) => String(i.metadata!.offer_id)))];
  const { data: offers } = await query.graph({
    entity: "offer",
    fields: ["id", "metadata", "prices.amount", "prices.currency_code", "prices.price_list_id", "prices.min_quantity"],
    filters: { id: offerIds },
  });
  type OfferRow = { id: string; metadata?: unknown; prices?: { amount: number; currency_code: string; price_list_id?: string | null; min_quantity?: number | null }[] };
  const byOffer = new Map((offers as OfferRow[]).map((o) => [o.id, o]));
  const sales = await liveSalePricesForOffers(container, offerIds);
  // Limited sales with nothing left: lines still at that sale price go back to the normal price.
  const limited = await liveSaleLimitsForOffers(container, offerIds);
  const soldOut = new Set(Object.entries(limited).filter(([, s]) => s.remaining === 0).map(([o]) => o));

  const updates: any[] = [];
  for (const item of items) {
    const offerId = String(item.metadata!.offer_id);
    const offer = byOffer.get(offerId);
    const ranges = readRanges(offer?.metadata);
    const sale = sales[offerId];
    const qty = Number(item.quantity);
    const managed = item.metadata?.regular_unit_price != null;

    if (!ranges.length && !sale && !soldOut.has(offerId)) {
      // Nothing special any more: hand the line back to the normal price.
      if (managed) {
        const rest = Object.fromEntries(Object.entries(item.metadata ?? {}).filter(([k]) => !PRICING_KEYS.includes(k)));
        updates.push({ id: item.id, unit_price: Number(item.metadata!.regular_unit_price), is_custom_price: false, metadata: rest });
      }
      continue;
    }

    // The listing's normal price (not on any price list).
    const base = offer?.prices?.find((p) => !p.price_list_id && (!p.min_quantity || Number(p.min_quantity) <= 1) && p.currency_code?.toLowerCase() === currency);
    const regular = base ? Number(base.amount) : Number(item.metadata?.regular_unit_price ?? item.unit_price);
    const normalEach = (ranges.length ? rangePrice(qty, ranges) : null) ?? regular;

    let saleUnits = 0;
    if (sale && sale.price < normalEach) saleUnits = sale.remaining === null ? qty : Math.min(qty, sale.remaining);
    const total = (saleUnits ? saleUnits * sale!.price : 0) + (qty - saleUnits) * normalEach;
    const unit = total / qty;

    const meta = { ...(item.metadata ?? {}) };
    for (const k of PRICING_KEYS) delete meta[k];
    Object.assign(meta, { regular_unit_price: regular, quantity_price: normalEach });
    if (saleUnits) Object.assign(meta, { sale_units: saleUnits, sale_price: sale!.price, sale_price_list_id: sale!.price_list_id });

    const same =
      item.is_custom_price &&
      Math.abs(Number(item.unit_price) - unit) < 0.0001 &&
      Number(item.metadata?.sale_units ?? 0) === saleUnits &&
      Number(item.metadata?.quantity_price) === normalEach;
    if (same) continue;
    // Price went up since the customer saw it (e.g. the last sale unit was bought by someone else).
    if (unit > Number(item.unit_price) + 0.004) {
      increased.push({ title: item.product_title ?? "An item", before: Number(item.unit_price) * qty, after: total });
    }
    updates.push({ id: item.id, unit_price: unit, is_custom_price: true, metadata: meta });
  }
  if (!updates.length) return increased;

  await container.resolve(Modules.CART).updateLineItems(updates as any);
  // Recalculate delivery, promotions and the payment amount with the new prices.
  await refreshCartItemsWorkflow(container).run({ input: { cart_id: cartId } });
  return increased;
}

/** After add-to-cart / quantity change: re-price before the response goes out. */
export function quantityPricesAfterCartChange(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const cartId = req.params.id;
  const json = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 400 || !cartId) return json(body);
    // The chosen variant's picture on the line (not the product's main one), then prices.
    applyVariantThumbnails(req.scope, cartId)
      .catch((e) => req.scope.resolve(ContainerRegistrationKeys.LOGGER).error(`[cart thumbnails] ${(e as Error).message}`))
      .then(() => applyQuantityPrices(req.scope, cartId))
      .catch((e) => req.scope.resolve(ContainerRegistrationKeys.LOGGER).error(`[cart pricing] ${(e as Error).message}`))
      .finally(() => json(body));
    return res;
  }) as typeof res.json;
  next();
}

/**
 * Just before checkout completes: re-price every line. If a price went up since
 * the customer last saw the cart (e.g. someone else bought the last sale unit),
 * stop and ask them to check the cart.
 */
export async function quantityPricesBeforeCheckout(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  try {
    // Carts filled before variant pictures were set on lines get them now, so the order has them.
    if (req.params.id) await applyVariantThumbnails(req.scope, req.params.id).catch(() => 0);
    const up = req.params.id ? await applyQuantityPrices(req.scope, req.params.id) : [];
    if (up.length) {
      return next(
        new MedusaError(
          MedusaError.Types.NOT_ALLOWED,
          `Prices in your cart changed: ${up.map((u) => `${u.title} is now ${u.after.toFixed(2)}`).join("; ")}. Please check your cart and place the order again.`
        )
      );
    }
  } catch (e) {
    req.scope.resolve(ContainerRegistrationKeys.LOGGER).error(`[cart pricing] checkout: ${(e as Error).message}`);
  }
  next();
}
