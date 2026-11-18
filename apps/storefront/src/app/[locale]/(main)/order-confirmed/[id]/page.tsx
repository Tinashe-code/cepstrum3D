import { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import { retrieveCustomer } from "@/lib/data/customer"
import { convertToLocale } from "@/lib/helpers/money"

export const metadata: Metadata = {
  title: "Order placed",
  robots: { index: false, follow: false },
}
export const dynamic = "force-dynamic"

type Summary = {
  id: string
  display_id: number
  email_hint: string
  first_name: string
  orders: {
    display_id: number
    seller_name: string
    currency_code: string
    total: number
    item_total: number
    shipping_total: number
    city: string
    items: { title: string; variant: string; quantity: number; unit_price: number }[]
  }[]
}

async function getSummary(id: string): Promise<Summary | null> {
  const res = await fetch(`${process.env.MEDUSA_BACKEND_URL || "http://localhost:9000"}/store/guest-orders/${encodeURIComponent(id)}`, {
    headers: { "x-publishable-api-key": process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || "" },
    cache: "no-store",
  }).catch(() => null)
  if (!res?.ok) return null
  return ((await res.json()) as { order_group: Summary }).order_group
}

/**
 * Order confirmation for customers who checked out without an account.
 * Creating an account or logging in (same email, same browser) adds the order
 * to "My orders" automatically (lib/data/customer.ts → claimGuestOrder).
 */
export default async function OrderConfirmedGuestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const summary = await getSummary(id)
  if (!summary) {
    // Already in an account (e.g. claimed): show it there.
    const customer = await retrieveCustomer().catch(() => null)
    if (customer) redirect(`/user/orders/${id}`)
    return notFound()
  }
  const money = (n: number, c: string) => convertToLocale({ amount: n, currency_code: c })

  return (
    <main className="container py-8">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div className="rounded-sm border bg-white p-6 text-center" data-testid="guest-order-confirmed">
          <h1 className="heading-lg text-primary">Thank you{summary.first_name ? `, ${summary.first_name}` : ""}! Your order is placed.</h1>
          <p className="mt-3 text-secondary">
            {summary.orders.length > 1
              ? `Your order was split into ${summary.orders.length} orders, one per vendor. Each vendor will contact you to arrange delivery.`
              : "The vendor will contact you to arrange delivery."}{" "}
            There is no need to order again.
          </p>
        </div>

        <div className="rounded-sm border bg-component-secondary p-5">
          <p className="font-semibold">Want to track this order?</p>
          <p className="mt-1 text-sm text-secondary">
            Create an account or log in with the same email address{summary.email_hint ? ` (${summary.email_hint})` : ""}, on this
            device, and this order will be added to your account automatically.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <LocalizedClientLink href="/register" className="rounded-sm bg-accent px-4 py-2 text-sm font-bold uppercase text-white">
              Create an account
            </LocalizedClientLink>
            <LocalizedClientLink href="/login" className="rounded-sm border-2 border-accent px-4 py-2 text-sm font-bold uppercase text-accent">
              Log in
            </LocalizedClientLink>
          </div>
        </div>

        {summary.orders.map((o) => (
          <div key={o.display_id} className="rounded-sm border bg-white" data-testid="guest-order">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
              <span className="font-semibold uppercase text-secondary">Order #{o.display_id}</span>
              <span className="text-sm text-secondary">{o.seller_name}</span>
            </div>
            <ul className="divide-y">
              {o.items.map((i, n) => (
                <li key={n} className="flex justify-between gap-4 p-4 text-sm">
                  <span>
                    {i.quantity} × {i.title}
                    {i.variant ? <span className="text-secondary"> · {i.variant}</span> : null}
                  </span>
                  <span className="whitespace-nowrap">{money(i.unit_price * i.quantity, o.currency_code)}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-1 border-t p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-secondary">Delivery{o.city ? ` to ${o.city}` : ""}</span>
                <span>{o.shipping_total ? money(o.shipping_total, o.currency_code) : "Free"}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Total</span>
                <span>{money(o.total, o.currency_code)}</span>
              </div>
            </div>
          </div>
        ))}

        <LocalizedClientLink href="/categories" className="text-center text-sm underline underline-offset-4">
          Continue shopping
        </LocalizedClientLink>
      </div>
    </main>
  )
}
