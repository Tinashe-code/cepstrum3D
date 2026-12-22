import { ProductDetails, ProductGallery } from "@/components/organisms"
import { listProducts, listSimilarProducts } from "@/lib/data/products"
import { listOffers } from "@/lib/data/offers"
import { StoreOffer } from "@/lib/helpers/buybox"
import { HomeProductSection } from "../HomeProductSection/HomeProductSection"
import { ProductReviews } from "../ProductReviews/ProductReviews"
import NotFound from "@/app/not-found"
import { buildProductJsonLd } from "@/lib/helpers/product-jsonld"
import { getProductReviews } from "@/lib/data/reviews"

export const ProductDetailsPage = async ({
  handle,
  locale,
}: {
  handle: string
  locale: string
}) => {
  const prod = await listProducts({
    countryCode: locale,
    queryParams: { handle: [handle], limit: 1 },
  }).then(({ response }) => response.products[0])

  if (!prod) return null

  if (prod.seller?.store_status === "SUSPENDED") {
    return NotFound()
  }

  const [{ offers }, similar] = await Promise.all([
    listOffers({ productId: prod.id, countryCode: locale }),
    listSimilarProducts({ productId: prod.id, countryCode: locale }),
  ])

  const base = (process.env.NEXT_PUBLIC_BASE_URL || "").replace(/\/$/, "")
  const productReviews = await getProductReviews(prod.id, { limit: 5 }).catch(() => null)
  const jsonLd = buildProductJsonLd(
    prod,
    `${base}/${locale}/products/${prod.handle}`,
    offers as StoreOffer[],
    productReviews
  )

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      {/* Pictures (smaller, stay in view while scrolling) beside the buy area */}
      <div className="flex flex-col md:flex-row md:items-start gap-4 lg:gap-8" data-testid="product-details-page">
        <div
          className="md:w-5/12 lg:w-[40%] md:px-2 md:sticky md:top-4"
          data-testid="product-gallery-container"
        >
          <ProductGallery images={prod?.images || []} variants={prod?.variants || []} />
        </div>
        <div className="md:w-7/12 lg:w-[60%] md:px-2" data-testid="product-details-container">
          <ProductDetails product={prod} locale={locale} offers={offers as StoreOffer[]} part="top" />
        </div>
      </div>
      {/* Description, product information, delivery: full width below */}
      <div className="mt-6 md:px-2" data-testid="product-details-more-container">
        <ProductDetails product={prod} locale={locale} offers={offers as StoreOffer[]} part="more" />
      </div>
      <ProductReviews productId={prod.id} productTitle={prod.title} />
      <div className="my-8">
        <HomeProductSection
          heading="Similar items"
          products={similar as never}
          locale={locale}
        />
      </div>
    </>
  )
}
