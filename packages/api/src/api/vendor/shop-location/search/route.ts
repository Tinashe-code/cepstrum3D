import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { placesAutocomplete } from "../../../../lib/delivery/places";
import { getDeliverySettings } from "../../../../lib/delivery/settings";

/** GET /vendor/shop-location/search?input=…&session=… → Google place suggestions (Zimbabwe). */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const key = getDeliverySettings().googleMapsApiKey;
  if (!key) return res.json({ enabled: false, suggestions: [] });
  const q = req.query as { input?: string; session?: string };
  const input = String(q.input ?? "").trim().slice(0, 200);
  if (input.length < 3) return res.json({ enabled: true, suggestions: [] });
  const suggestions = await placesAutocomplete(input, String(q.session ?? "").slice(0, 100), key).catch(() => []);
  res.json({ enabled: true, suggestions });
}
