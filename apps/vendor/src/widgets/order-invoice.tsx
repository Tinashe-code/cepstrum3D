import { useState } from "react"
import { defineWidgetConfig } from "@mercurjs/dashboard-sdk"
import { getAuthHeaders } from "@mercurjs/vendor"
import { Button, Container, Heading, Text, toast } from "@medusajs/ui"
declare const __BACKEND_URL__: string

export const config = defineWidgetConfig({
  zone: "orders.detail.side.before",
})

/** Order page → download the PDF invoice for this order. */
const OrderInvoice = ({ data: order }: { data?: { id: string; display_id?: number } }) => {
  const [busy, setBusy] = useState(false)
  if (!order) return null

  const download = async () => {
    setBusy(true)
    try {
      const res = await fetch(`${__BACKEND_URL__}/vendor/orders/${order.id}/invoice`, { headers: { ...getAuthHeaders() } })
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.message || `Download failed (${res.status})`)
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `invoice-${order.display_id ?? order.id}.pdf`
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement("a")
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Container className="flex flex-col gap-2 px-6 py-4">
      <Heading level="h2">Invoice</Heading>
      <Text size="small" className="text-ui-fg-subtle">PDF invoice for this order, with your store details. The customer can download the same invoice from their account.</Text>
      <div>
        <Button size="small" variant="secondary" isLoading={busy} onClick={download}>Download invoice</Button>
      </div>
    </Container>
  )
}

export default OrderInvoice
