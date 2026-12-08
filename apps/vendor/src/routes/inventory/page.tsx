import { Fragment, useEffect, useMemo, useState } from "react"
import { Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom"
import { Badge, Button, Container, Heading, Input, Text, toast } from "@medusajs/ui"
import { ChevronDownMini, ChevronRightMini } from "@medusajs/icons"
import { getAuthHeaders } from "@mercurjs/vendor"
declare const __BACKEND_URL__: string

/**
 * Inventory, grouped by product (like Loyverse): one line per product with the
 * total stock of all its variants; the chevron opens the variants, each with
 * its own price and stock that can be changed in place.
 *
 * This page sits on top of the built-in /inventory route: item details,
 * "Create" and "Stock" still open the built-in screens, and "Item list" shows
 * the original flat list.
 */

type Level = { location_id: string; stocked: number; reserved: number }
type Variant = {
  offer_id: string
  title: string
  sku: string | null
  inventory_item_id: string | null
  price: number | null
  currency_code: string
  stocked: number
  reserved: number
  available: number
  levels: Level[]
}
type Product = {
  id: string
  title: string
  thumbnail: string | null
  variants: Variant[]
  stocked: number
  reserved: number
  available: number
  min_price: number | null
  max_price: number | null
  currency_code: string
}

const money = (n: number | null, c = "usd") =>
  n == null ? "—" : c.toLowerCase() === "usd" ? `$${n.toFixed(2)}` : `${n.toFixed(2)} ${c.toUpperCase()}`
const priceRange = (p: Product) =>
  p.min_price == null ? "—" : p.min_price === p.max_price ? money(p.min_price, p.currency_code) : `${money(p.min_price, p.currency_code)} – ${money(p.max_price, p.currency_code)}`

const api = (path: string, init?: RequestInit) =>
  fetch(`${__BACKEND_URL__}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...getAuthHeaders(), ...(init?.headers ?? {}) },
  }).then(async (r) => {
    const body = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(body?.message || `Request failed (${r.status})`)
    return body
  })

const LOW = 5

/** In-stock cell: editable when the item is kept in one location. */
function StockCell({ v, onSaved }: { v: Variant; onSaved: (stocked: number) => void }) {
  const [value, setValue] = useState(String(v.stocked))
  const [saving, setSaving] = useState(false)
  useEffect(() => setValue(String(v.stocked)), [v.stocked])
  const level = v.levels.length === 1 ? v.levels[0] : null
  if (!v.inventory_item_id || !level) return <Text size="small">{v.stocked}</Text>

  const save = async () => {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 0) {
      setValue(String(v.stocked))
      return toast.error("Stock must be a whole number, 0 or more")
    }
    if (n === v.stocked) return
    if (n < level.reserved) {
      setValue(String(v.stocked))
      return toast.error(`${level.reserved} are reserved for orders — stock can't go below that`)
    }
    setSaving(true)
    try {
      await api(`/vendor/inventory-items/${v.inventory_item_id}/location-levels/${level.location_id}`, {
        method: "POST",
        body: JSON.stringify({ stocked_quantity: n }),
      })
      onSaved(n)
      toast.success(`${v.title}: stock set to ${n}`)
    } catch (e: any) {
      setValue(String(v.stocked))
      toast.error(e?.message || "Could not save")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Input
      size="small"
      className="w-20 text-right"
      type="number"
      min={0}
      value={value}
      disabled={saving}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur()
        if (e.key === "Escape") setValue(String(v.stocked))
      }}
      onClick={(e) => e.stopPropagation()}
    />
  )
}

function GroupedInventory() {
  const navigate = useNavigate()
  const [, setParams] = useSearchParams()
  const [products, setProducts] = useState<Product[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [lowOnly, setLowOnly] = useState(false)
  const [open, setOpen] = useState<Record<string, boolean>>({})

  const load = () =>
    api("/vendor/inventory-overview")
      .then((b) => setProducts(b.products ?? []))
      .catch((e) => setError(e?.message || "Could not load inventory"))
  useEffect(() => {
    load()
  }, [])

  // Search matches the product name or any variant (colour, SKU…); a match on a
  // variant opens its product so the variant is visible straight away.
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (products ?? [])
      .map((p) => {
        let variants = p.variants
        if (lowOnly) variants = variants.filter((v) => v.available <= LOW)
        if (term && !p.title.toLowerCase().includes(term))
          variants = variants.filter((v) => `${v.title} ${v.sku ?? ""}`.toLowerCase().includes(term))
        return { p, variants, autoOpen: !!term && !p.title.toLowerCase().includes(term) }
      })
      .filter((r) => r.variants.length)
  }, [products, q, lowOnly])

  const setStock = (productId: string, offerId: string, stocked: number) =>
    setProducts((prev) =>
      (prev ?? []).map((p) => {
        if (p.id !== productId) return p
        const variants = p.variants.map((v) =>
          v.offer_id === offerId
            ? { ...v, stocked, available: stocked - v.reserved, levels: v.levels.map((l) => ({ ...l, stocked })) }
            : v
        )
        return {
          ...p,
          variants,
          stocked: variants.reduce((s, v) => s + v.stocked, 0),
          available: variants.reduce((s, v) => s + v.available, 0),
        }
      })
    )

  const allOpen = rows.length > 0 && rows.every((r) => open[r.p.id])
  const toggleAll = () => setOpen(allOpen ? {} : Object.fromEntries(rows.map((r) => [r.p.id, true])))

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading>Inventory</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Products with their variants. Click a product to open its variants; type a new number in “In stock” and press Enter to save.
          </Text>
        </div>
        <div className="flex items-center gap-2">
          <Button size="small" variant="secondary" onClick={() => setParams({ view: "items" })}>
            Item list
          </Button>
          <Button size="small" variant="secondary" onClick={() => navigate("/inventory/create?view=items")}>
            Create
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-6 py-3">
        <Input
          size="small"
          type="search"
          placeholder="Search product, colour or SKU"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-72"
        />
        <Button size="small" variant={lowOnly ? "primary" : "secondary"} onClick={() => setLowOnly((x) => !x)}>
          Low stock (≤ {LOW})
        </Button>
        <Button size="small" variant="transparent" onClick={toggleAll}>
          {allOpen ? "Collapse all" : "Expand all"}
        </Button>
        <Text size="small" className="text-ui-fg-subtle ml-auto">
          {rows.length} products · {rows.reduce((s, r) => s + r.variants.length, 0)} variants
        </Text>
      </div>

      {error ? (
        <Text className="px-6 py-6 text-ui-fg-error">{error}</Text>
      ) : !products ? (
        <Text className="px-6 py-6 text-ui-fg-subtle">Loading…</Text>
      ) : !rows.length ? (
        <Text className="px-6 py-6 text-ui-fg-subtle">Nothing matches.</Text>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-ui-fg-subtle text-left border-b">
                <th className="w-10 px-3 py-2" />
                <th className="px-3 py-2 font-medium">Item name</th>
                <th className="px-3 py-2 font-medium">SKU</th>
                <th className="px-3 py-2 font-medium text-right">Price</th>
                <th className="px-3 py-2 font-medium text-right">In stock</th>
                <th className="px-3 py-2 font-medium text-right">Reserved</th>
                <th className="px-3 py-2 font-medium text-right">Available</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, variants, autoOpen }) => {
                const isOpen = autoOpen || !!open[p.id]
                const single = p.variants.length === 1
                return (
                  <Fragment key={p.id}>
                    <tr
                      className="border-b cursor-pointer hover:bg-ui-bg-base-hover"
                      onClick={() => setOpen((o) => ({ ...o, [p.id]: !isOpen }))}
                    >
                      <td className="px-3 py-3 text-ui-fg-subtle">{isOpen ? <ChevronDownMini /> : <ChevronRightMini />}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          {p.thumbnail ? (
                            <img src={p.thumbnail} alt="" className="h-8 w-8 rounded object-cover" />
                          ) : (
                            <div className="h-8 w-8 rounded bg-ui-bg-subtle" />
                          )}
                          <span className="font-medium text-ui-fg-base">{p.title}</span>
                          <Badge size="2xsmall">{p.variants.length} {single ? "variant" : "variants"}</Badge>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-ui-fg-subtle">{single ? p.variants[0].sku || "—" : ""}</td>
                      <td className="px-3 py-3 text-right">{priceRange(p)}</td>
                      <td className="px-3 py-3 text-right font-medium">{p.stocked}</td>
                      <td className="px-3 py-3 text-right">{p.reserved}</td>
                      <td className={`px-3 py-3 text-right font-medium ${p.available <= 0 ? "text-ui-fg-error" : ""}`}>
                        {p.available}
                      </td>
                    </tr>
                    {isOpen &&
                      variants.map((v) => (
                        <tr key={v.offer_id} className="border-b bg-ui-bg-subtle/40 hover:bg-ui-bg-base-hover">
                          <td />
                          <td className="px-3 py-2 pl-14">
                            {v.inventory_item_id ? (
                              <button
                                className="text-ui-fg-interactive hover:underline text-left"
                                onClick={() => navigate(`/inventory/${v.inventory_item_id}`)}
                              >
                                {v.title}
                              </button>
                            ) : (
                              v.title
                            )}
                          </td>
                          <td className="px-3 py-2 text-ui-fg-subtle">{v.sku || "—"}</td>
                          <td className="px-3 py-2 text-right">{money(v.price, v.currency_code)}</td>
                          <td className="px-3 py-2">
                            <div className="flex justify-end">
                              <StockCell v={v} onSaved={(n) => setStock(p.id, v.offer_id, n)} />
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right">{v.reserved}</td>
                          <td
                            className={`px-3 py-2 text-right ${
                              v.available <= 0 ? "text-ui-fg-error" : v.available <= LOW ? "text-ui-fg-warning" : ""
                            }`}
                          >
                            {v.available}
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Container>
  )
}

/**
 * Replaces the built-in inventory list. Every other inventory screen (item
 * details, adjust stock, create) is the built-in one, shown through <Outlet />.
 */
export default function InventoryPage() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const atList = /\/inventory\/?$/.test(pathname)
  if (!atList || params.get("view") === "items") return <Outlet />
  return <GroupedInventory />
}
