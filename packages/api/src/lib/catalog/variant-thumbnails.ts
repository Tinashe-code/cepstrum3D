import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";

/**
 * Cart lines show the picture of the variant that was chosen (the black spool
 * for "Black"), not the product's main picture. Medusa copies the product
 * thumbnail onto every line; this puts the variant's own image there instead,
 * so the cart, checkout, order page, emails and invoices all show the right one.
 *
 * A variant's own image = the first image assigned to it that the other
 * variants don't share; else its own thumbnail; else a product image whose
 * file name mentions the colour ("…-red.jpg"). Same rules as the shop's colour
 * swatches (storefront lib/helpers/product-image.ts).
 */

type Img = { id?: string | null; url?: string | null } | null;
type Variant = {
  id: string;
  title?: string | null;
  thumbnail?: string | null;
  images?: Img[] | null;
  options?: { value?: string | null; option?: { title?: string | null } | null }[] | null;
};
type Product = { id: string; thumbnail?: string | null; images?: Img[] | null; variants?: Variant[] | null };

const key = (i: Img) => i?.id || i?.url || "";

function ownImage(v: Variant, p: Product) {
  const others = p.variants ?? [];
  if (others.length > 1) {
    const own = v.images?.find((i) => i?.url && !others.every((o) => (o.images ?? []).some((j) => key(j) === key(i))))?.url;
    if (own) return own;
  }
  if (v.thumbnail && v.thumbnail !== p.thumbnail) return v.thumbnail;
  return null;
}

function imageNamedFor(images: Img[] | null | undefined, colour?: string | null) {
  const c = (colour ?? "").trim().toLowerCase();
  if (!c) return null;
  const words = c.split(/[\s/-]+/).filter((w) => w.length > 2);
  const file = (u: string) => {
    try {
      return decodeURIComponent(u.split("?")[0].split("/").pop() ?? "").toLowerCase();
    } catch {
      return (u.split("?")[0].split("/").pop() ?? "").toLowerCase();
    }
  };
  // Several files can contain the name ("blue" is in "light-blue.jpg" too): take
  // the shortest file name, which is the plain colour, not "Light Blue" or "Sky Blue".
  const hits = (images ?? []).filter((i) => {
    if (!i?.url) return false;
    const f = file(i.url);
    return f.includes(c.replace(/\s+/g, "-")) || f.includes(c.replace(/\s+/g, "_")) || (words.length > 0 && words.every((w) => f.includes(w)));
  });
  hits.sort((a, b) => file(a!.url!).length - file(b!.url!).length);
  return hits[0]?.url ?? null;
}

export function variantPicture(v: Variant, p: Product) {
  const colour =
    v.options?.find((o) => /colou?r/i.test(o.option?.title ?? ""))?.value ?? (v.options?.length === 1 ? v.options[0]?.value : null) ?? v.title;
  return ownImage(v, p) || imageNamedFor(p.images, colour);
}

/** Point each cart line's thumbnail at its variant's picture. Returns how many changed. */
export async function applyVariantThumbnails(container: MedusaContainer, cartId: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data: carts } = await query.graph({
    entity: "cart",
    fields: ["id", "completed_at", "items.id", "items.thumbnail", "items.variant_id", "items.product_id"],
    filters: { id: cartId },
  });
  const cart = carts[0] as { completed_at?: string | null; items?: { id: string; thumbnail?: string | null; variant_id?: string | null; product_id?: string | null }[] } | undefined;
  const items = (cart?.items ?? []).filter((i) => i.variant_id && i.product_id);
  if (!cart || cart.completed_at || !items.length) return 0;

  const { data: products } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "thumbnail",
      "images.id",
      "images.url",
      "variants.id",
      "variants.title",
      "variants.thumbnail",
      "variants.images.id",
      "variants.images.url",
      "variants.options.value",
      "variants.options.option.title",
    ],
    filters: { id: [...new Set(items.map((i) => i.product_id as string))] },
  });
  const byId = new Map((products as unknown as Product[]).map((p) => [p.id, p]));

  const updates: { id: string; thumbnail: string }[] = [];
  for (const i of items) {
    const p = byId.get(i.product_id as string);
    const v = p?.variants?.find((x) => x.id === i.variant_id);
    if (!p || !v) continue;
    const pic = variantPicture(v, p);
    if (pic && pic !== i.thumbnail) updates.push({ id: i.id, thumbnail: pic });
  }
  if (updates.length) await container.resolve(Modules.CART).updateLineItems(updates as never);
  return updates.length;
}
