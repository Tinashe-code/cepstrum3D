import { HomeProductsCarousel } from "@/components/organisms"
import { Product } from "@/types/product"

export const HomeProductSection = async ({
  heading,
  locale = process.env.NEXT_PUBLIC_DEFAULT_REGION || "pl",
  products = [],
  home = false,
}: {
  heading: string
  locale?: string
  products?: Product[]
  home?: boolean
}) => {
  if (!home && !products.length) return null

  return (
    <section className="py-0 w-full">
      <h2 className="mb-6 heading-md font-semibold tracking-tight">
        {heading}
      </h2>
      <HomeProductsCarousel
        locale={locale}
        sellerProducts={home ? products.slice(0, 4) : products}
        home={home}
      />
    </section>
  )
}
