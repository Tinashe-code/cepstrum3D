import { HttpTypes } from "@medusajs/types"
import { Metadata } from "next"
import { headers } from "next/headers"

import { listRegions } from "@/lib/data/regions"
import {
  buildHreflangAlternates,
  getStorefrontLocales,
} from "@/lib/helpers/hreflang"
import { siteConfig } from "@/config/site"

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
export const buildProductJsonLd = (product: HttpTypes.StoreProduct, url: string) => {
  const attr = (name: string) =>
    ((product as any)?.attribute_values || []).find((a: any) =>
      String(a?.attribute?.name || a?.attribute?.handle || "").toLowerCase() === name
    )?.value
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
      availability:
        v.manage_inventory === false || (v.inventory_quantity ?? 0) > 0 || v.allow_backorder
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

export const generateProductMetadata = async (
  product: HttpTypes.StoreProduct,
  locale: string
): Promise<Metadata> => {
  const headersList = await headers()
  const host = headersList.get("host")
  const protocol = headersList.get("x-forwarded-proto") || "https"
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `${protocol}://${host}`

  let locales: string[] = []
  try {
    locales = getStorefrontLocales(await listRegions())
  } catch {
    locales = [locale]
  }

  const { canonical, languages } = buildHreflangAlternates({
    baseUrl,
    path: `/products/${product?.handle}`,
    locale,
    locales,
  })

  // "eSUN PLA+ 1kg – Price in Harare, Zimbabwe" matches searches like "esun pla price harare".
  const price = productLowestPrice(product)
  const priceText = price ? ` from ${price.currency} ${price.amount.toFixed(2)}` : ""
  const seoTitle = `${product?.title} – Price in Harare, Zimbabwe`
  const seoDescription = `Buy ${product?.title}${priceText} in Zimbabwe. ${
    product?.subtitle || product?.description?.slice(0, 90) || "In stock with local vendors"
  }. Same-day delivery in Harare, nationwide courier, pay on delivery.`.replace(/\s+/g, " ").slice(0, 300)

  return {
    title: seoTitle,
    description: seoDescription,
    robots: "index, follow",
    metadataBase: new URL(baseUrl),
    alternates: {
      canonical,
      languages,
    },

    openGraph: {
      title: seoTitle,
      description: seoDescription,
      url: canonical,
      siteName: siteConfig.name,
      images: [
        {
          url:
            product?.thumbnail ||
            `${protocol}://${host}/images/placeholder.svg`,
          width: 1200,
          height: 630,
          alt: product?.title,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: seoTitle,
      description: seoDescription,
      images: [
        product?.thumbnail || `${protocol}://${host}/images/placeholder.svg`,
      ],
    },
  }
}

export const generateCategoryMetadata = async (
  category: HttpTypes.StoreProductCategory
) => {
  const headersList = await headers()
  const host = headersList.get("host")
  const protocol = headersList.get("x-forwarded-proto") || "https"

  return {
    robots: "index, follow",
    metadataBase: new URL(
      `${protocol}://${host}/categories/${category.handle}`
    ),
    title: `${category.name} Category`,
    description: `${category.name} Category - ${siteConfig.name}`,

    openGraph: {
      title: category.name,
      description: `${category.name} Category - ${siteConfig.name}`,
      url: `${protocol}://${host}/categories/${category.handle}`,
      siteName: siteConfig.name,
      images: [
        {
          url:
            `${protocol}://${host}/images/categories/${category.handle}.png` ||
            `${protocol}://${host}/images/placeholder.svg`,
          width: 1200,
          height: 630,
          alt: category.name,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: category.name,
      description: `${category.name} Category - ${siteConfig.name}`,
      images: [
        `${protocol}://${host}/images/categories/${category.handle}.png` ||
          `${protocol}://${host}/images/placeholder.svg`,
      ],
    },
  }
}
