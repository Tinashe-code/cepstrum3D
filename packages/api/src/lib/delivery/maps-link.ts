import type { LatLng } from "./geo";

/**
 * A shop's exact map point from what a vendor can copy out of Google Maps:
 *   - a share link:   https://maps.app.goo.gl/AbC123      (followed to the full link)
 *   - a full link:    https://www.google.com/maps/place/…/@-17.79,31.04,17z/data=…!3d-17.7912!4d31.0456
 *   - coordinates:    -17.7912, 31.0456
 * The pin (!3d…!4d…) wins over the map centre (@…).
 */

// Zimbabwe, with a margin.
const IN_ZIMBABWE = (p: LatLng) => p.lat >= -23 && p.lat <= -15 && p.lng >= 25 && p.lng <= 34;

const num = "(-?\\d{1,3}\\.\\d+)";
const PATTERNS = [
  new RegExp(`!3d${num}!4d${num}`),
  new RegExp(`[?&](?:q|query|ll|destination|center|daddr)=(?:loc:)?${num},\\s*\\+?${num}`),
  new RegExp(`/maps/(?:search|place|dir)/(?:[^/]*/)?${num},\\s*\\+?${num}`),
  new RegExp(`@${num},${num}`),
  new RegExp(`^\\s*${num}\\s*,\\s*${num}\\s*$`),
];

export function coordsFromMapsText(text: string): LatLng | null {
  let s = text.trim();
  try {
    s = decodeURIComponent(s);
  } catch {
    // keep as is
  }
  for (const re of PATTERNS) {
    const m = re.exec(s);
    if (m) {
      const p = { lat: Number(m[1]), lng: Number(m[2]) };
      if (Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180) return p;
    }
  }
  return null;
}

const GOOGLE_HOST = /(^|\.)(google\.[a-z.]+|goo\.gl|app\.goo\.gl)$/i;

/** Point from a Google Maps link or coordinates; short links are followed (Google hosts only). */
export async function resolveMapsLocation(input: string): Promise<{ point: LatLng | null; error?: string }> {
  const direct = coordsFromMapsText(input);
  if (direct) return IN_ZIMBABWE(direct) ? { point: direct } : { point: null, error: "That location isn't in Zimbabwe." };

  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { point: null, error: "Paste a Google Maps link or coordinates like -17.79, 31.04." };
  }
  if (!GOOGLE_HOST.test(url.hostname)) return { point: null, error: "Only Google Maps links work here." };

  let next = url.toString();
  for (let i = 0; i < 4; i++) {
    let res: Response;
    try {
      res = await fetch(next, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "user-agent": "Mozilla/5.0" } });
    } catch {
      return { point: null, error: "Couldn't open that link. Copy the link again from Google Maps." };
    }
    const location = res.headers.get("location");
    if (location) {
      const target = new URL(location, next);
      const p = coordsFromMapsText(target.toString());
      if (p) return IN_ZIMBABWE(p) ? { point: p } : { point: null, error: "That location isn't in Zimbabwe." };
      if (!GOOGLE_HOST.test(target.hostname)) break;
      next = target.toString();
      continue;
    }
    // No redirect: the page itself may carry the point.
    const body = await res.text().catch(() => "");
    const p = coordsFromMapsText(next) ?? coordsFromMapsText(body.match(/https:\/\/www\.google\.[^"'\s]*\/maps\/[^"'\s]+/)?.[0] ?? "");
    if (p) return IN_ZIMBABWE(p) ? { point: p } : { point: null, error: "That location isn't in Zimbabwe." };
    break;
  }
  return {
    point: null,
    error: "That link doesn't contain a map point. In Google Maps, drop a pin on your shop, tap Share, copy the link and paste it here.",
  };
}
