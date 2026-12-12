"use client"

import { useEffect, useState } from "react"
import { getOfferStockByIds } from "@/lib/data/offers"

/**
 * Live stock for offers, for product cards. Every card on the page asks at
 * once, so requests made within a few milliseconds are sent as one call.
 * Results are kept for a minute.
 */
const cache = new Map<string, { units: number; at: number }>()
const TTL = 60_000
let queue = new Set<string>()
let timer: ReturnType<typeof setTimeout> | null = null
let locale: string | undefined
const listeners = new Set<() => void>()

const flush = async () => {
  const ids = [...queue]
  queue = new Set()
  timer = null
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100)
    const stock = await getOfferStockByIds(batch, locale).catch(() => null)
    if (!stock) continue
    const now = Date.now()
    // An offer missing from the answer has no stock to sell.
    for (const id of batch) cache.set(id, { units: Number(stock[id] ?? 0), at: now })
  }
  listeners.forEach((l) => l())
}

const fresh = (id: string) => {
  const c = cache.get(id)
  return c && Date.now() - c.at < TTL ? c : null
}

/** null while loading; otherwise { [offerId]: units }. */
export const useOfferStock = (offerIds: string[], countryCode?: string) => {
  const key = [...new Set(offerIds.filter(Boolean))].sort().join(",")
  const read = () => {
    const ids = key ? key.split(",") : []
    if (!ids.length) return {}
    const out: Record<string, number> = {}
    for (const id of ids) {
      const c = fresh(id)
      if (!c) return null
      out[id] = c.units
    }
    return out
  }
  const [stock, setStock] = useState<Record<string, number> | null>(read)

  useEffect(() => {
    const update = () => setStock(read())
    listeners.add(update)
    const missing = (key ? key.split(",") : []).filter((id) => !fresh(id))
    if (missing.length) {
      locale = countryCode ?? locale
      missing.forEach((id) => queue.add(id))
      if (!timer) timer = setTimeout(flush, 30)
    } else update()
    return () => {
      listeners.delete(update)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, countryCode])

  return stock
}
