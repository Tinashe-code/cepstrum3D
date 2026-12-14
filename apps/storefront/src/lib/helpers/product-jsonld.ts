import { HttpTypes } from "@medusajs/types"

import { siteConfig } from "@/config/site"

// No next/headers here: the product page section is also pulled into client components.

/** Cheapest variant price (shown to Google in the title, description and structured data). */
export const productLowestPrice = (product?: HttpTypes.StoreProduct | null) => {
  const prices = (product?.variants || [])
    .map((v: any) => v?.calculated_price)
    .filter((p: any) => p?.calculated_amount != null)
  if (!prices.length) return null
  const best = prices.reduce((a: any, b: any) => (b.calculated_amount < a.calculated_amount ? b : a))
  return { amount: Number(best.calculated_amount), currency: String(best.currency_code || "usd").toUpperCase() }
}

/** schema.org Product data: lets Google show price and stock in results. */
export const buildProductJsonLd = (
  product: HttpTypes.StoreProduct,
  url: string,
  /** The product's offers with inventory_quantity: stock lives on offers in this shop. */
  storeOffers?: { variant_id?: string | null; inventory_quantity?: number | null }[]
) => {
  const inStock = (v: any) =>
    storeOffers
      ? storeOffers.some((o) => o.variant_id === v.id && (o.inventory_quantity ?? 0) > 0)
      : v.manage_inventory === false || (v.inventory_quantity ?? 0) > 0 || v.allow_backorder
  const attr = (name: string) =>
    ((product as any)?.product_attribute_values || []).find((a: any) =>
      String(a?.attribute?.name || a?.attribute?.handle || "").toLowerCase() === name
    )?.name
  const brand = attr("brand") || (product as any)?.collection?.title
  const variants = product.variants || []
  const offers = variants
    .filter((v: any) => v?.calculated_price?.calculated_amount != null)
    .map((v: any) => ({
      "@type": "Offer",
      url,
      sku: v.sku || v.id,
      name: v.title && v.title !== "Default" ? `${product.title} – ${v.title}` : product.title,
      price: Number(v.calculated_price.calculated_amount).toFixed(2),
      priceCurrency: String(v.calculated_price.currency_code || "usd").toUpperCase(),
      availability: inStock(v)
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      areaServed: "ZW",
      seller: { "@type": "Organization", name: (product as any)?.seller?.name || siteConfig.name },
    }))
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description || product.subtitle || product.title,
    image: [product.thumbnail, ...(product.images || []).map((i) => i.url)].filter(Boolean).slice(0, 6),
    sku: variants[0]?.sku || product.id,
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(offers.length ? { offers } : {}),
  }
}

