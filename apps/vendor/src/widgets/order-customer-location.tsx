import { useEffect, useState } from "react"
import { defineWidgetConfig } from "@mercurjs/dashboard-sdk"
import { getAuthHeaders } from "@mercurjs/vendor"
import { Button, Container, Heading, Text, toast } from "@medusajs/ui"
declare const __BACKEND_URL__: string

export const config = defineWidgetConfig({
  zone: "orders.detail.side.before",
})

type Point = { lat: number; lng: number; source?: string }
type OrderLike = { id: string; shipping_address?: { metadata?: Record<string, unknown> | null } | null }

const readPoint = (metadata?: Record<string, unknown> | null): Point | null => {
  const lat = Number(metadata?.lat)
  const lng = Number(metadata?.lng)
  if (!metadata || metadata.lat == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng, source: metadata.location_source ? String(metadata.location_source) : undefined }
}

/**
 * Order page → the customer's map location from checkout ("Use my location"
 * or a Google address), with links to open it or get directions.
 */
const OrderCustomerLocation = ({ data: order }: { data?: OrderLike }) => {
  const [point, setPoint] = useState<Point | null | undefined>(undefined)

  useEffect(() => {
    if (!order) return
    const meta = order.shipping_address?.metadata
    if (meta !== undefined) {
      setPoint(readPoint(meta))
      return
    }
    // The page didn't load the address metadata: ask for it.
    fetch(`${__BACKEND_URL__}/vendor/orders/${order.id}?fields=id,shipping_address.metadata`, { headers: { ...getAuthHeaders() } })
      .then((r) => r.json())
      .then((r) => setPoint(readPoint(r?.order?.shipping_address?.metadata)))
      .catch(() => setPoint(null))
  }, [order?.id])

  if (!order || point === undefined) return null
  const coords = point ? `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}` : ""
  return (
    <Container className="flex flex-col gap-2 px-6 py-4">
      <Heading level="h2">Customer location</Heading>
      {point ? (
        <>
          <Text size="small" className="text-ui-fg-subtle">
            {point.source === "gps" ? "Shared from the customer's phone at checkout." : "Picked on the map at checkout."} {coords}
          </Text>
          <div className="flex flex-wrap gap-2">
            <a href={`https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`} target="_blank" rel="noreferrer">
              <Button size="small" variant="secondary">Open in Google Maps</Button>
            </a>
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`} target="_blank" rel="noreferrer">
              <Button size="small" variant="secondary">Directions</Button>
            </a>
            <Button
              size="small"
              variant="transparent"
              onClick={() => navigator.clipboard.writeText(`https://maps.google.com/?q=${point.lat},${point.lng}`).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy"))}
            >
              Copy link
            </Button>
          </div>
        </>
      ) : (
        <Text size="small" className="text-ui-fg-subtle">
          The customer didn't share a map location. Use the delivery address and phone number.
        </Text>
      )}
    </Container>
  )
}

export default OrderCustomerLocation
