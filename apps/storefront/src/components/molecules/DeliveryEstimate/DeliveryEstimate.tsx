"use client"

import { useEffect, useState } from "react"

import { TruckIcon } from "@/components/atoms"
import { getDeliveryTimes, type ListingDeliveryTimes } from "@/lib/data/delivery"

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`
const when = (e: ListingDeliveryTimes["local"]) =>
  e.days === 0 ? `same day, ${e.label}` : `${e.label} (${e.days_label.toLowerCase()})`

/**
 * Product page: estimated delivery for the listing in the basket box.
 * In the vendor's city (same day possible) and to other towns by bus.
 * Backend: GET /store/delivery/times (packages/api/src/lib/delivery/timeline.ts).
 */
export const DeliveryEstimate = ({ offerId }: { offerId?: string | null }) => {
  const [t, setT] = useState<ListingDeliveryTimes | null>(null)

  useEffect(() => {
    let cancelled = false
    setT(null)
    if (!offerId) return
    getDeliveryTimes([offerId]).then((r) => {
      if (!cancelled) setT(r[offerId] ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [offerId])

  if (!t) return null
  const city = t.vendor_city || "the vendor's city"
  return (
    <div className="mb-4 rounded-sm border px-3 py-2 text-sm" data-testid="product-delivery-estimate">
      <p className="flex items-center gap-2 font-semibold">
        <TruckIcon />
        In {city}: {when(t.local)}
      </p>
      <p className="mt-1 text-secondary">
        Other towns: {t.other.label} ({t.other.days_label.toLowerCase()}) by bus. {money(t.out_of_city_fee)} to the bus station
        {t.vendor_city ? ` in ${t.vendor_city}` : ""}; you pay the bus fare to the bus company.
      </p>
      <p className="mt-1 text-xs text-secondary">
        Estimates in working days. Orders after {t.cutoff} or at the weekend count from the next working day.
      </p>
    </div>
  )
}
