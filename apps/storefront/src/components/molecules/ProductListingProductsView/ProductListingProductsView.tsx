import { HttpTypes } from "@medusajs/types"
import { ProductCard } from "@/components/organisms"

interface Props {
  products: HttpTypes.StoreProduct[]
}

const ProductListingProductsView = ({ products }: Props) => (
  <div className="w-full">
    {/* 2 per row on phones (like Takealot), 3 on tablets, 4 on desktop */}
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {products.map(
        (product) =>
           (
            <li key={product.id} className="min-w-0">
              <ProductCard
                product={product}
                className="w-full h-full lg:w-full min-w-0"
                actions
              />
            </li>
          )
      )}
    </ul>
  </div>
)

export default ProductListingProductsView
