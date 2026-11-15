import { Carousel } from "@/components/cells"
import { ProductCard } from "../ProductCard/ProductCard"
import { listProducts } from "@/lib/data/products"
import { Product } from "@/types/product"

export const HomeProductsCarousel = async ({
  locale,
  sellerProducts,
  home,
}: {
  locale: string
  sellerProducts: Product[]
  home: boolean
}) => {
  // The home page fetches the newest products; product pages pass their own list (similar items).
  const products = !home
    ? []
    : await listProducts({
        countryCode: locale,
        // "-created_at" = newest first (plain "created_at" is oldest first).
        queryParams: { limit: home ? 4 : undefined, order: "-created_at" },
      }).then(({ response }) => response.products)

  if (!products.length && !sellerProducts.length) return null

  return (
    <div className="flex justify-center w-full">
      <Carousel
        align="start"
        items={(sellerProducts.length ? sellerProducts : products).map(
          (product) => (
            <ProductCard
              key={product.id}
              product={product}
              actions={!home}
            />
          )
        )}
      />
    </div>
  )
}
