import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils";
import { resolveMapsLocation } from "../../../lib/delivery/maps-link";
import { PlaceAddress, placeDetails, reverseGeocode } from "../../../lib/delivery/places";
import { getDeliverySettings } from "../../../lib/delivery/settings";

/**
 * The vendor's shop on the map. Delivery distances are measured from the
 * point saved here (stock location address metadata lat/lng), so it should be
 * the exact place parcels leave from.
 *
 * GET  /vendor/shop-location   → this vendor's locations and whether each is pinned
 * POST /vendor/shop-location   { location_id, place_id, session }   a place picked from search
 *                              { location_id, maps_link }           a Google Maps link or "lat, lng"
 *                              { location_id, lat, lng }            the vendor's current location
 */

type Address = {
  id?: string;
  address_1?: string | null;
  address_2?: string | null;
  city?: string | null;
  province?: string | null;
  postal_code?: string | null;
  country_code?: string | null;
  phone?: string | null;
  metadata?: Record<string, unknown> | null;
};
type Location = { id: string; name: string; address_id?: string | null; address?: Address | null };

const sellerOf = (req: MedusaRequest) => {
  const id = (req as any).seller_context?.seller_id as string | undefined;
  if (!id) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "No seller selected");
  return id;
};

async function sellerLocations(req: MedusaRequest, sellerId: string): Promise<Location[]> {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { data: links } = await query.graph({
    entity: "stock_location_seller",
    fields: ["stock_location_id"],
    filters: { seller_id: sellerId },
  });
  const ids = (links as { stock_location_id: string }[]).map((l) => l.stock_location_id);
  if (!ids.length) return [];
  const { data } = await query.graph({ entity: "stock_location", fields: ["id", "name", "address_id", "address.*"], filters: { id: ids } });
  return data as Location[];
}

const view = (l: Location) => {
  const m = (l.address?.metadata ?? {}) as Record<string, unknown>;
  const lat = Number(m.lat);
  const lng = Number(m.lng);
  const pinned = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  return {
    id: l.id,
    name: l.name,
    address_1: l.address?.address_1 ?? "",
    city: l.address?.city ?? "",
    province: l.address?.province ?? "",
    pinned,
    lat: pinned ? lat : null,
    lng: pinned ? lng : null,
    map_url: pinned ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null,
  };
};

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = sellerOf(req);
  const locations = await sellerLocations(req, sellerId);
  res.json({ google_enabled: !!getDeliverySettings().googleMapsApiKey, locations: locations.map(view) });
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = sellerOf(req);
  const body = (req.body ?? {}) as { location_id?: string; place_id?: string; session?: string; maps_link?: string; lat?: unknown; lng?: unknown };
  const locations = await sellerLocations(req, sellerId);
  const loc = locations.find((l) => l.id === body.location_id) ?? (locations.length === 1 ? locations[0] : undefined);
  if (!loc) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Choose one of your locations");

  const key = getDeliverySettings().googleMapsApiKey;
  let found: Partial<PlaceAddress> & { lat: number; lng: number };
  let source: string;

  if (body.place_id) {
    if (!key) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Address search isn't available. Paste a Google Maps link instead.");
    const p = await placeDetails(String(body.place_id), String(body.session ?? ""), key).catch(() => null);
    if (!p || p.lat === null || p.lng === null) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Couldn't get that place from Google. Try again or paste a Google Maps link.");
    found = { ...p, lat: p.lat, lng: p.lng };
    source = "search";
  } else {
    let point: { lat: number; lng: number } | null = null;
    if (body.maps_link) {
      const r = await resolveMapsLocation(String(body.maps_link).slice(0, 2000));
      if (!r.point) throw new MedusaError(MedusaError.Types.INVALID_DATA, r.error ?? "Couldn't read that location.");
      point = r.point;
      source = "maps_link";
    } else {
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Send a place, a Google Maps link or a location.");
      point = { lat, lng };
      source = "device";
    }
    // Street and town for the point (the point itself is kept exactly).
    const near = key ? await reverseGeocode(point.lat, point.lng, key).catch(() => null) : null;
    found = { ...(near ?? {}), lat: point.lat, lng: point.lng };
  }

  const old = loc.address ?? {};
  const address = {
    address_1: found.address_1 || old.address_1 || loc.name,
    address_2: old.address_2 ?? null,
    city: found.city || old.city || null,
    province: found.province || old.province || null,
    postal_code: found.postal_code || old.postal_code || null,
    country_code: old.country_code || "zw",
    phone: old.phone ?? null,
    metadata: {
      ...(old.metadata ?? {}),
      lat: found.lat,
      lng: found.lng,
      place_id: found.place_id || null,
      formatted: found.formatted || null,
      location_source: source,
      location_updated_at: new Date().toISOString(),
    },
  };

  if (loc.address_id) {
    const k = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION);
    await k("stock_location_address")
      .where({ id: loc.address_id })
      .update({ ...address, metadata: JSON.stringify(address.metadata), updated_at: k.fn.now() });
  } else {
    await req.scope.resolve(Modules.STOCK_LOCATION).updateStockLocations(loc.id, { address: address as never });
  }

  const [updated] = (await sellerLocations(req, sellerId)).filter((l) => l.id === loc.id);
  res.json({ location: view(updated ?? loc) });
}
