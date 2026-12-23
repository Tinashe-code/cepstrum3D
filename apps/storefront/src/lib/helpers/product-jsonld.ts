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

/**
 * Plain-text description for Google: no HTML, tidy spacing, about 1,000
 * characters ending on a full sentence. Google rejects descriptions over
 * 5,000 characters ("Invalid string length in field description").
 */
export const plainDescription = (html?: string | null, max = 1000) => {
  const text = String(html ?? "")
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/div)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "))
  return end > max * 0.5 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`
}

/**
 * Delivery in Zimbabwe for Google (shippingDetails). Mirrors the backend
 * delivery settings (packages/api/src/lib/delivery/settings.ts): in the
 * vendor's town $2 + $0.50/km with a $3 minimum, up to 30 km ($17); other
 * towns a flat $3 to the bus station. Change these if those settings change.
 */
const SHIPPING = { minFee: 3, maxFee: 17, handlingDays: [0, 1], transitDays: [0, 3] } as const

/** Return policy for Google (hasMerchantReturnPolicy). Keep in line with the Return Policy page. */
const RETURNS = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "ZW",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: siteConfig.returnWindowDays,
  // Returns start by email; the vendor arranges collection or drop-off by courier.
  returnMethod: "https://schema.org/ReturnByMail",
  // Change-of-mind returns (Section 53 cancellations): customer may pay the return cost.
  // Faulty goods are still returned at the supplier's expense (Return Policy, section 4).
  returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
  ...(process.env.NEXT_PUBLIC_BASE_URL
    ? { url: `${process.env.NEXT_PUBLIC_BASE_URL.replace(/\/$/, "")}/zw/info/returns` }
    : {}),
} as const

export type JsonLdReviews = {
  summary: { average: number | null; count: number }
  reviews: { rating: number; text: string | null; author: string; created_at: string }[]
}

/** schema.org Product data: lets Google show price, stock, delivery, returns and stars in results. */
export const buildProductJsonLd = (
  product: HttpTypes.StoreProduct,
  url: string,
  /** The product's offers with inventory_quantity: stock lives on offers in this shop. */
  storeOffers?: { variant_id?: string | null; inventory_quantity?: number | null }[],
  reviews?: JsonLdReviews | null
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
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "ZW" },
        shippingRate: {
          "@type": "MonetaryAmount",
          minValue: SHIPPING.minFee,
          maxValue: SHIPPING.maxFee,
          currency: "USD",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: { "@type": "QuantitativeValue", minValue: SHIPPING.handlingDays[0], maxValue: SHIPPING.handlingDays[1], unitCode: "DAY" },
          transitTime: { "@type": "QuantitativeValue", minValue: SHIPPING.transitDays[0], maxValue: SHIPPING.transitDays[1], unitCode: "DAY" },
        },
      },
      hasMerchantReturnPolicy: RETURNS,
    }))
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: plainDescription(product.description) || plainDescription(product.subtitle) || product.title,
    image: [product.thumbnail, ...(product.images || []).map((i) => i.url)].filter(Boolean).slice(0, 6),
    sku: variants[0]?.sku || product.id,
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(offers.length ? { offers } : {}),
    // Stars and reviews: only real reviews from customers who received the product.
    ...(reviews && reviews.summary.count > 0 && reviews.summary.average
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(reviews.summary.average.toFixed(1)),
            reviewCount: reviews.summary.count,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.reviews.slice(0, 5).map((r) => ({
            "@type": "Review",
            reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
            author: { "@type": "Person", name: r.author || "Verified buyer" },
            datePublished: String(r.created_at).slice(0, 10),
            ...(r.text ? { reviewBody: plainDescription(r.text, 2000) } : {}),
          })),
        }
      : {}),
  }
}

