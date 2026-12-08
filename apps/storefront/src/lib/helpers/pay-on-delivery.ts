/**
 * Pay on delivery helpers (storefront side).
 * The rules themselves live in the backend: packages/api/src/lib/pay-on-delivery.ts
 */

export const POD_PROVIDER_ID = "pp_pay-on-delivery_pay-on-delivery"
export const POD_ATTRIBUTE_HANDLE = "pay-on-delivery"

export const isPayOnDelivery = (providerId?: string | null) =>
  providerId === POD_PROVIDER_ID

type ProductWithAttributes = {
  attributes?: { handle?: string | null; values?: { name?: string | null }[] | null }[] | null
}

/**
 * Every product is pay-on-delivery while it's the only payment method
 * (same switch as the backend's POD_ALL_PRODUCTS; set NEXT_PUBLIC_POD_ALL_PRODUCTS=false
 * once online payments are added).
 */
export const podForAllProducts = () => (process.env.NEXT_PUBLIC_POD_ALL_PRODUCTS ?? "true").toLowerCase() !== "false"

/** True when the product can be paid on delivery. */
export const isProductPayOnDelivery = (product: unknown) =>
  podForAllProducts() ||
  ((product as ProductWithAttributes)?.attributes ?? []).some(
    (a) =>
      a?.handle === POD_ATTRIBUTE_HANDLE &&
      (a.values ?? []).some((v) => String(v?.name).toLowerCase() === "true")
  )

export type PayOnDeliveryEligibility = {
  eligible: boolean
  message: string | null
  ineligible_items: { id: string; title: string; product_id: string | null }[]
}
