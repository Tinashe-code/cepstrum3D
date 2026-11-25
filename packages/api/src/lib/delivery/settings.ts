/**
 * Delivery pricing settings — one platform rate for every vendor.
 *
 * Change them in packages/api/.env (restart the backend afterwards):
 *
 *   DELIVERY_BASE_FEE=2            fixed part of every delivery, USD
 *   DELIVERY_PER_KM=0.5            USD per road km from the vendor to the customer
 *   DELIVERY_MIN_FEE=3             a delivery never costs less than this (unless free)
 *   DELIVERY_ROUND_TO=0.5          prices are rounded up to this step
 *   FREE_DELIVERY_MIN_ORDER=300    whole-cart amount for free delivery (0 = off)
 *   FREE_DELIVERY_ORDER_CITIES=Harare   where that applies, comma separated ("" = anywhere)
 *   GOOGLE_MAPS_API_KEY=...        Geocoding + Routes APIs; without it distances are estimated
 *   OUT_OF_CITY_FEE=3              customer in another town: fee to take the parcel to the bus station (bus fare paid by the customer)
 *   SAME_CITY_KM=30                towns closer than this to the vendor's town count as the same city
 *   DELIVERY_LOCAL_DAYS=0          default delivery time in the vendor's city, working days (0 = same day)
 *   DELIVERY_OTHER_DAYS=3          default delivery time to other cities by bus, working days
 *   DELIVERY_CUTOFF=16:00          same-day orders must be placed by this time (Harare time), later = next working day
 *
 * The free-delivery amount and towns can also be changed live in the admin
 * panel (Delivery page). Those values are saved on the store record and win
 * over .env — see ./overrides.ts.
 */
import { getOverrides } from "./overrides";

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) ? n : fallback;
};

export const parseCities = (v: string | undefined | null) =>
  (v ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

/** "HH:MM" (24h), else 16:00. */
export const cutoffOrDefault = (v: unknown) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "").trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : "16:00";
};

export const envDeliverySettings = () => ({
  baseFee: num(process.env.DELIVERY_BASE_FEE, 2),
  perKm: num(process.env.DELIVERY_PER_KM, 0.5),
  minFee: num(process.env.DELIVERY_MIN_FEE, 3),
  roundTo: num(process.env.DELIVERY_ROUND_TO, 0.5),
  freeMinOrder: num(process.env.FREE_DELIVERY_MIN_ORDER, 300),
  freeOrderCities: parseCities(process.env.FREE_DELIVERY_ORDER_CITIES ?? "Harare"),
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || "",
  outOfCityFee: num(process.env.OUT_OF_CITY_FEE, 3),
  sameCityKm: num(process.env.SAME_CITY_KM, 30),
  localDays: num(process.env.DELIVERY_LOCAL_DAYS, 0),
  otherDays: num(process.env.DELIVERY_OTHER_DAYS, 3),
  cutoff: cutoffOrDefault(process.env.DELIVERY_CUTOFF),
});

/** .env values with any admin-panel changes applied on top. */
export const getDeliverySettings = () => ({ ...envDeliverySettings(), ...getOverrides() });

export type DeliverySettings = ReturnType<typeof getDeliverySettings>;

/** Fulfillment provider id as stored on shipping options. */
export const DISTANCE_DELIVERY_PROVIDER_ID = "distance-delivery_distance-delivery";
