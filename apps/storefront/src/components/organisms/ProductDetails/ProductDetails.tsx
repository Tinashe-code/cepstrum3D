import {
  ProductDetailsFooter,
  ProductDetailsHeader,
  ProductDetailsSeller,
  ProductDetailsShipping,
  ProductPageDetails,
  ProductAdditionalAttributes,
} from "@/components/cells"

import { retrieveCustomer } from "@/lib/data/customer"
import { getDeliverySettings } from "@/lib/data/delivery"
import {
  getBuyboxWinner,
  rankOffers,
  StoreOffer,
} from "@/lib/helpers/buybox"
import { AdditionalAttributeProps } from "@/types/product"
import { HttpTypes } from "@medusajs/types"

/**
 * part="top": title, price, options and buy button (beside the pictures).
 * part="more": description, product information, delivery and seller,
 * laid out full width under the pictures (Takealot style).
 */
export const ProductDetails = async ({
  product,
  locale,
  offers = [],
  part = "top",
}: {
  part?: "top" | "more"
  product: HttpTypes.StoreProduct & {
    attribute_values?: AdditionalAttributeProps[]
  }
  locale: string
  offers?: StoreOffer[]
}) => {
  const [user, deliverySettings] = await Promise.all([retrieveCustomer(), getDeliverySettings()])

  // Master products have no seller; the seller shown comes from the buybox
  // winning offer.
  const seller = getBuyboxWinner(rankOffers(offers))?.seller

  if (part === "top") {
    return (
      <div>
        <ProductDetailsHeader
          product={product}
          locale={locale}
          user={user}
          offers={offers}
          seller={seller}
        />
      </div>
    )
  }

  return (
    <div className="grid gap-x-6 lg:grid-cols-[3fr_2fr]" data-testid="product-details-more">
      <div>
        <ProductPageDetails details={product?.description || ""} />
        <ProductDetailsShipping metadata={product.metadata} settings={deliverySettings} />
      </div>
      <div>
        <ProductAdditionalAttributes
          product={product}
          attributes={product?.attribute_values || []}
        />
        <ProductDetailsSeller seller={seller} />
        <ProductDetailsFooter
          tags={product?.tags || []}
          posted={product?.created_at}
        />
      </div>
    </div>
  )
}
