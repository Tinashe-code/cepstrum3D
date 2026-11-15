import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { AddressLike, isSameCity } from "./geo";
import { DeliverySettings } from "./settings";

/**
 * Delivery time estimates, in working days (Monday–Friday; weekends don't count).
 *
 *   local_days  delivery inside the vendor's city   (0 = same day)
 *   other_days  delivery to other cities by bus      (at least 1)
 *
 * Where the numbers come from, first one set wins:
 *   1. the listing          offer.metadata.delivery_time   (vendor portal → Delivery times)
 *   2. the vendor's store   seller.metadata.delivery_time  (vendor portal → Delivery times)
 *   3. the platform default DELIVERY_LOCAL_DAYS / DELIVERY_OTHER_DAYS (admin → Delivery)
 *
 * Orders placed after the cut-off time (DELIVERY_CUTOFF, Harare time) or at the
 * weekend start counting from the next working day. Same day therefore means
 * "ordered on a weekday before the cut-off". Public holidays are not known, so
 * every date is an estimate.
 */

export type DeliveryTime = { local_days: number | null; other_days: number | null };

export const MAX_DAYS = 30;
const HARARE_OFFSET_MS = 2 * 60 * 60 * 1000; // Zimbabwe is UTC+2 all year (no daylight saving).
const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const days = (v: unknown, min: number) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= MAX_DAYS ? n : null;
};

/** Cleaned-up delivery time from offer or seller metadata, or null when none is set. */
export function readDeliveryTime(metadata: unknown): DeliveryTime | null {
  const raw = (metadata as { delivery_time?: Record<string, unknown> } | null | undefined)?.delivery_time;
  if (!raw || typeof raw !== "object") return null;
  const t = { local_days: days(raw.local_days, 0), other_days: days(raw.other_days, 1) };
  return t.local_days === null && t.other_days === null ? null : t;
}

/** Problems with a vendor's input, in plain words (empty = fine). */
export function deliveryTimeProblems(raw: unknown): string[] {
  const r = (raw ?? {}) as Record<string, unknown>;
  const out: string[] = [];
  const bad = (v: unknown, min: number) => v !== null && v !== undefined && v !== "" && days(v, min) === null;
  if (bad(r.local_days, 0)) out.push(`Delivery in your city must be 0 (same day) to ${MAX_DAYS} working days.`);
  if (bad(r.other_days, 1)) out.push(`Delivery to other cities must be 1 to ${MAX_DAYS} working days.`);
  return out;
}

/** Days for one listing: listing → store → platform default. */
export function resolveDeliveryTime(layers: (DeliveryTime | null | undefined)[], settings: DeliverySettings) {
  const pick = (k: keyof DeliveryTime) => {
    for (const l of layers) if (l && l[k] !== null) return l[k] as number;
    return null;
  };
  return {
    local_days: pick("local_days") ?? Math.max(0, Math.floor(settings.localDays)),
    other_days: pick("other_days") ?? Math.max(1, Math.floor(settings.otherDays)),
  };
}

// ---------------------------------------------------------------- dates (Harare time)

/** A Date whose UTC fields read as the Harare wall clock. */
const harare = (d: Date) => new Date(d.getTime() + HARARE_OFFSET_MS);
const startOfDay = (d: Date) => new Date(Math.floor(d.getTime() / DAY_MS) * DAY_MS);
const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
const nextWorkingDay = (d: Date) => {
  let n = new Date(d.getTime() + DAY_MS);
  while (isWeekend(n)) n = new Date(n.getTime() + DAY_MS);
  return n;
};

/** The Harare date the order should arrive, as YYYY-MM-DD. */
export function estimateDate(workingDays: number, cutoff: string, now = new Date()): string {
  const local = harare(now);
  const [h, m] = cutoff.split(":").map(Number);
  let day = startOfDay(local);
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  if (isWeekend(day) || minutes >= h * 60 + m) day = nextWorkingDay(day);
  for (let i = 0; i < workingDays; i++) day = nextWorkingDay(day);
  return day.toISOString().slice(0, 10);
}

/** "today", "tomorrow" or "Wed 18 Nov". */
export function dateLabel(isoDate: string, now = new Date()) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const today = startOfDay(harare(now)).getTime();
  if (d.getTime() === today) return "today";
  if (d.getTime() === today + DAY_MS) return "tomorrow";
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Same day", "1 working day", "3 working days". */
export const daysLabel = (n: number) => (n === 0 ? "Same day" : `${n} working day${n === 1 ? "" : "s"}`);

export type Estimate = { days: number; date: string; label: string; days_label: string };

export function estimate(workingDays: number, settings: DeliverySettings, now = new Date()): Estimate {
  const date = estimateDate(workingDays, settings.cutoff, now);
  return { days: workingDays, date, label: dateLabel(date, now), days_label: daysLabel(workingDays) };
}

/**
 * One vendor's part of an order travels together, so it arrives when the
 * slowest item would: the largest number of days among its listings.
 */
export function legEstimate(
  offerTimes: (DeliveryTime | null)[],
  sellerTime: DeliveryTime | null,
  sameCity: boolean,
  settings: DeliverySettings,
  now = new Date()
): Estimate {
  const list = offerTimes.length ? offerTimes : [null];
  const n = Math.max(
    ...list.map((t) => {
      const r = resolveDeliveryTime([t, sellerTime], settings);
      return sameCity ? r.local_days : r.other_days;
    })
  );
  return estimate(n, settings, now);
}

// ---------------------------------------------------------------- lookups

/** Vendor's stock-location address (city) and store delivery time, by seller id. */
export async function sellerDeliveryInfo(container: MedusaContainer, sellerIds: string[]) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const out: Record<string, { name: string; address: AddressLike; time: DeliveryTime | null }> = {};
  if (!sellerIds.length) return out;
  const [{ data: sellers }, { data: links }] = await Promise.all([
    query.graph({ entity: "seller", fields: ["id", "name", "metadata"], filters: { id: sellerIds } }),
    query.graph({ entity: "stock_location_seller", fields: ["seller_id", "stock_location_id"], filters: { seller_id: sellerIds } }),
  ]);
  const locIds = (links as { stock_location_id: string }[]).map((l) => l.stock_location_id);
  const { data: locs } = locIds.length
    ? await query.graph({ entity: "stock_location", fields: ["id", "address.*"], filters: { id: locIds } })
    : { data: [] as unknown[] };
  for (const s of sellers as { id: string; name: string; metadata?: unknown }[]) {
    const link = (links as { seller_id: string; stock_location_id: string }[]).find((l) => l.seller_id === s.id);
    const loc = (locs as { id: string; address?: AddressLike }[]).find((l) => l.id === link?.stock_location_id);
    out[s.id] = { name: s.name, address: loc?.address ?? {}, time: readDeliveryTime(s.metadata) };
  }
  return out;
}

/** Estimated arrival for one placed order (null for collection orders). */
export async function orderDeliveryEstimate(
  container: MedusaContainer,
  order: {
    seller?: { id?: string } | null;
    items?: { metadata?: Record<string, unknown> | null }[];
    shipping_address?: AddressLike | null;
    created_at?: string | Date;
  },
  settings: DeliverySettings
) {
  const sellerId = order.seller?.id;
  if (!sellerId || !order.shipping_address) return null;
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const offerIds = [...new Set((order.items ?? []).map((i) => i.metadata?.offer_id).filter(Boolean))] as string[];
  const { data: offers } = offerIds.length
    ? await query.graph({ entity: "offer", fields: ["id", "metadata"], filters: { id: offerIds } })
    : { data: [] as unknown[] };
  const info = (await sellerDeliveryInfo(container, [sellerId]))[sellerId];
  if (!info) return null;
  const same = await isSameCity(info.address, order.shipping_address, settings.googleMapsApiKey, settings.sameCityKm);
  const now = order.created_at ? new Date(order.created_at) : new Date();
  return {
    same_city: same,
    from_city: (info.address.city as string) ?? "",
    ...legEstimate((offers as { metadata?: unknown }[]).map((o) => readDeliveryTime(o.metadata)), info.time, same, settings, now),
  };
}
