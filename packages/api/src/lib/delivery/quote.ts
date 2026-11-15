import { AddressLike, deliveryDistanceKm, isSameCity } from "./geo";
import { cityMatches, legQualifiesByProductRules, LegItem, orderThresholdLabel, ruleLabel } from "./rules";
import { DeliverySettings } from "./settings";

export type DeliveryQuote = {
  amount: number;
  free: boolean;
  /** Why it is free, e.g. "Free delivery on orders from $300 in Harare". */
  free_reason?: string;
  km?: number;
  estimated?: boolean;
  /** Customer is in another town: flat bus fee instead of distance pricing. */
  out_of_city?: boolean;
};

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** Popup / checkout text for customers in another town from the vendor. */
export const outOfCityNotice = (fee: number, fromCity?: string | null, toCity?: string | null) =>
  `${fromCity ? `This vendor is in ${fromCity}` : "This vendor is in another town"}${toCity ? `, not ${toCity}` : ""}. ` +
  `The ${money(fee)} delivery fee takes your parcel to the bus station${fromCity ? ` in ${fromCity}` : ""} and puts it on a bus to your town. ` +
  `The bus fare is not included: you pay the bus company whatever they charge when you collect it. ` +
  `We'll let you know when your parcel is on the bus. Delivery times are estimates.`;

export class DeliveryQuoteError extends Error {}

const roundUp = (amount: number, step: number) => (step > 0 ? Math.ceil(amount / step - 1e-9) * step : amount);

/**
 * Price of one vendor's delivery to the customer.
 * 0. Customer in another town from the vendor → flat OUT_OF_CITY_FEE: we take the parcel to the
 *    bus station in the vendor's town; the customer pays the bus fare to the bus company.
 * 1. Whole cart ≥ FREE_DELIVERY_MIN_ORDER (in the listed cities) → free.
 * 2. Every product from this vendor meets its free-delivery rule → free.
 * 3. Otherwise base fee + per-km × road distance (min fee, rounded up).
 */
export async function quoteDelivery({
  from,
  to,
  items,
  goodsTotal,
  settings,
}: {
  from: AddressLike;
  to?: AddressLike | null;
  items: LegItem[];
  goodsTotal: number;
  settings: DeliverySettings;
}): Promise<DeliveryQuote> {
  if (!to || (!to.city && !to.address_1 && !(to.metadata as Record<string, unknown> | undefined)?.lat)) {
    throw new DeliveryQuoteError("Enter your delivery address to see the delivery price.");
  }

  if (!(await isSameCity(from, to, settings.googleMapsApiKey, settings.sameCityKm))) {
    const fee = Math.max(0, settings.outOfCityFee);
    return { amount: fee, free: fee === 0, out_of_city: true, ...(fee === 0 ? { free_reason: "Free delivery to the bus station (bus fare not included)" } : {}) };
  }

  if (settings.freeMinOrder > 0 && goodsTotal >= settings.freeMinOrder && cityMatches(settings.freeOrderCities, to.city)) {
    return { amount: 0, free: true, free_reason: orderThresholdLabel(settings) };
  }

  if (legQualifiesByProductRules(items, to.city)) {
    const rules = items.map((i) => i.rule!).filter(Boolean);
    const labels = [...new Set(rules.map(ruleLabel))];
    return { amount: 0, free: true, free_reason: labels.length === 1 ? labels[0] : "Free delivery on these items" };
  }

  const distance = await deliveryDistanceKm(from, to, settings.googleMapsApiKey);
  if (!distance) {
    throw new DeliveryQuoteError("We couldn't work out the distance to this address. Check the town or city.");
  }

  const raw = settings.baseFee + settings.perKm * distance.km;
  const amount = roundUp(Math.max(raw, settings.minFee), settings.roundTo);
  return {
    amount: Math.round(amount * 100) / 100,
    free: false,
    km: Math.round(distance.km * 10) / 10,
    estimated: distance.estimated,
  };
}
