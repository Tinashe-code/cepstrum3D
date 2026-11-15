import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import { Badge, Button, Container, Heading, Input, Text } from "@medusajs/ui"
import { Clock } from "@medusajs/icons"
import type { RouteConfig } from "@mercurjs/dashboard-sdk"
import { getAuthHeaders } from "@mercurjs/vendor"
declare const __BACKEND_URL__: string

export const config: RouteConfig = {
  label: "Delivery times",
  icon: Clock,
}

type Time = { local_days: number | null; other_days: number | null }
type Listing = { id: string; sku: string; product_title: string; variant_title: string; delivery_time: Time | null }
type Data = {
  city: string
  store: Time
  defaults: { local_days: number; other_days: number; cutoff: string; out_of_city_fee: number }
  listings: Listing[]
}

const api = (path: string, init?: RequestInit) =>
  fetch(`${__BACKEND_URL__}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...getAuthHeaders(), ...(init?.headers ?? {}) },
  }).then(async (r) => {
    const body = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(body?.message || `Request failed (${r.status})`)
    return body
  })

const daysText = (n: number) => (n === 0 ? "Same day" : `${n} working day${n === 1 ? "" : "s"}`)
const LOCAL = [0, 1, 2, 3, 4, 5, 7, 10, 14]
const OTHER = [1, 2, 3, 4, 5, 7, 10, 14]
const selectStyle: CSSProperties = {
  height: 32,
  minWidth: 190,
  padding: "0 8px",
  borderRadius: 6,
  border: "1px solid var(--border-base, #e4e4e7)",
  background: "var(--bg-field, #fafafa)",
  fontSize: 13,
}

/** A days dropdown; empty = use the level above (store or platform default). */
function DaysSelect({ value, options, inherit, onChange }: { value: number | null; options: number[]; inherit: string; onChange: (v: number | null) => void }) {
  const list = value !== null && !options.includes(value) ? [...options, value].sort((a, b) => a - b) : options
  return (
    <select style={selectStyle} value={value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">{inherit}</option>
      {list.map((n) => (
        <option key={n} value={n}>{daysText(n)}</option>
      ))}
    </select>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div style={{ width: 200 }}><Text size="small">{label}</Text></div>
      {children}
    </div>
  )
}

/** One listing's own delivery time (empty = the store's times). */
function ListingEditor({ listing, store, onSaved }: { listing: Listing; store: { local: number; other: number }; onSaved: (t: Time | null) => void }) {
  const [time, setTime] = useState<Time>(listing.delivery_time ?? { local_days: null, other_days: null })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const save = async (t: Time) => {
    setSaving(true)
    setMsg(null)
    try {
      const r = await api(`/vendor/delivery-times/${listing.id}`, { method: "POST", body: JSON.stringify(t) })
      onSaved(r.delivery_time)
      setTime(r.delivery_time ?? { local_days: null, other_days: null })
      setMsg({ ok: true, text: r.delivery_time ? "Saved." : "This listing uses your store's delivery times." })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setSaving(false)
    }
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
      <Row label="In your city">
        <DaysSelect value={time.local_days} options={LOCAL} inherit={`Store: ${daysText(store.local)}`} onChange={(v) => setTime({ ...time, local_days: v })} />
      </Row>
      <Row label="Other towns (by bus)">
        <DaysSelect value={time.other_days} options={OTHER} inherit={`Store: ${daysText(store.other)}`} onChange={(v) => setTime({ ...time, other_days: v })} />
      </Row>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="small" isLoading={saving} onClick={() => save(time)}>Save</Button>
        {listing.delivery_time && (
          <Button size="small" variant="secondary" disabled={saving} onClick={() => save({ local_days: null, other_days: null })}>
            Use store times
          </Button>
        )}
      </div>
      {msg && <Text size="small" className={msg.ok ? "text-ui-fg-subtle" : "text-ui-fg-error"}>{msg.text}</Text>}
    </div>
  )
}

/**
 * Vendor portal → Delivery times: how long delivery takes from this store, in
 * working days, inside the vendor's city (same day possible) and to other
 * towns by bus. Store times apply to every listing unless a listing has its own.
 * Customers see the estimate on the product page, at checkout and in their
 * order email.
 */
const DeliveryTimesPage = () => {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [store, setStore] = useState<Time>({ local_days: null, other_days: null })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [search, setSearch] = useState("")
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    api("/vendor/delivery-times")
      .then((r: Data) => {
        setData(r)
        setStore(r.store)
      })
      .catch((e) => setError(e.message))
  }, [])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data?.listings ?? []).filter((l) => !q || `${l.product_title} ${l.variant_title} ${l.sku}`.toLowerCase().includes(q))
  }, [data, search])

  if (error) return <Container><Text size="small" className="text-ui-fg-error">{error}</Text></Container>
  if (!data) return <Container><Text size="small" className="text-ui-fg-subtle">Loading…</Text></Container>

  const d = data.defaults
  const city = data.city || "your city"
  const effective = { local: data.store.local_days ?? d.local_days, other: data.store.other_days ?? d.other_days }

  const saveStore = async () => {
    setSaving(true)
    setMsg(null)
    try {
      const r = await api("/vendor/delivery-times", { method: "POST", body: JSON.stringify(store) })
      setData({ ...data, store: r.store })
      setStore(r.store)
      setMsg({ ok: true, text: "Saved. Customers see the new times now." })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading>Delivery times</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          How long your deliveries take, in working days (Monday to Friday; weekends don't count). Customers see an
          estimated delivery date on the product page, at checkout and in their order email.
        </Text>
      </div>
      <div className="px-6 py-4" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <Text size="small" className="text-ui-fg-subtle">
          <strong>In {city}:</strong> same day is possible for orders placed on a weekday before {d.cutoff}. Later orders
          count from the next working day. <strong>Other towns:</strong> orders go by bus and the customer pays a flat $
          {d.out_of_city_fee} delivery fee. Your city is the one in your stock location's address.
        </Text>
      </div>
      <div className="px-6 py-4" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Text size="small" weight="plus">Your store (all listings)</Text>
        <Row label={`In ${city}`}>
          <DaysSelect value={store.local_days} options={LOCAL} inherit={`Default: ${daysText(d.local_days)}`} onChange={(v) => setStore({ ...store, local_days: v })} />
        </Row>
        <Row label="Other towns (by bus)">
          <DaysSelect value={store.other_days} options={OTHER} inherit={`Default: ${daysText(d.other_days)}`} onChange={(v) => setStore({ ...store, other_days: v })} />
        </Row>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="small" isLoading={saving} onClick={saveStore}>Save store times</Button>
          {msg && <Text size="small" className={msg.ok ? "text-ui-fg-subtle" : "text-ui-fg-error"}>{msg.text}</Text>}
        </div>
      </div>
      <div className="px-6 py-4">
        <Text size="small" weight="plus">Listings with a different time</Text>
        <Text size="xsmall" className="text-ui-fg-subtle">
          For example, printed-to-order items that take longer. An order from you arrives when its slowest item would.
        </Text>
        <div style={{ maxWidth: 360, marginTop: 8 }}>
          <Input size="small" type="search" placeholder="Search your listings" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      {!shown.length && <div className="px-6 py-4"><Text size="small" className="text-ui-fg-subtle">No listings found.</Text></div>}
      {shown.map((l) => {
        const t = l.delivery_time
        return (
          <div key={l.id} className="px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1" style={{ minWidth: 220 }}>
                <Text size="small" weight="plus">{l.product_title}</Text>
                <Text size="xsmall" className="text-ui-fg-subtle">{l.variant_title}{l.sku ? ` · ${l.sku}` : ""}</Text>
              </div>
              {t ? (
                <div className="flex flex-wrap gap-2">
                  <Badge size="2xsmall" color="blue">{city}: {daysText(t.local_days ?? effective.local)}</Badge>
                  <Badge size="2xsmall" color="blue">Other towns: {daysText(t.other_days ?? effective.other)}</Badge>
                </div>
              ) : (
                <Text size="xsmall" className="text-ui-fg-muted">Store times</Text>
              )}
              <Button size="small" variant="secondary" onClick={() => setOpen(open === l.id ? null : l.id)}>
                {open === l.id ? "Close" : "Change"}
              </Button>
            </div>
            {open === l.id && (
              <ListingEditor
                listing={l}
                store={effective}
                onSaved={(time) => setData({ ...data, listings: data.listings.map((x) => (x.id === l.id ? { ...x, delivery_time: time } : x)) })}
              />
            )}
          </div>
        )
      })}
    </Container>
  )
}

export default DeliveryTimesPage
