import { Fragment } from "react"
import { HttpTypes } from "@medusajs/types"
import { Card } from "@/components/atoms"
import { ShowMore } from "@/components/molecules"
import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import { AdditionalAttributeProps } from "@/types/product"

type Row = { label: string; value: React.ReactNode; key: string }

const cleanValue = (v: unknown) => {
  const s = String(v ?? "").trim()
  if (s === "true") return "Yes"
  if (s === "false") return "No"
  return s
}

/**
 * "Product Information" table (Takealot style): categories, brand, and every
 * specification set on the product — its attributes (added in the admin or
 * vendor panel under the product's Attributes) plus weight, size, material and
 * country of origin. Long tables show the first rows with "Show More".
 */
export const ProductAdditionalAttributes = ({
  product,
  attributes,
}: {
  product?: HttpTypes.StoreProduct
  attributes: AdditionalAttributeProps[]
}) => {
  const rows: Row[] = []

  // Categories as a clickable trail: "Filament / PLA".
  const categories = ((product as any)?.categories ?? []) as HttpTypes.StoreProductCategory[]
  if (categories.length) {
    rows.push({
      key: "categories",
      label: "Categories",
      value: (
        <div className="flex flex-col gap-1">
          {categories.map((c) => {
            const trail = [c.parent_category, c].filter(Boolean) as HttpTypes.StoreProductCategory[]
            return (
              <div key={c.id}>
                {trail.map((t, i) => (
                  <Fragment key={t.id}>
                    {i > 0 && <span className="text-secondary"> / </span>}
                    <LocalizedClientLink href={`/categories/${t.handle}`} className="text-blue-600 hover:underline">
                      {t.name}
                    </LocalizedClientLink>
                  </Fragment>
                ))}
              </div>
            )
          })}
        </div>
      ),
    })
  }

  // Brands are collections in this shop.
  if (product?.collection?.title) {
    rows.push({
      key: "brand",
      label: "Brand",
      value: (
        <LocalizedClientLink href={`/collections/${product.collection.handle}`} className="text-blue-600 hover:underline">
          {product.collection.title}
        </LocalizedClientLink>
      ),
    })
  }
  if (product?.type?.value) rows.push({ key: "type", label: "Type", value: product.type.value })

  // Attributes: several values of one attribute (e.g. colours) share one row.
  // The store API sends global and product attributes as
  // product_attribute_values (value in `name`), and product-only ("inline")
  // attributes again under scoped_attributes.
  const grouped = new Map<string, { label: string; rank: number; values: string[] }>()
  const add = (attr: any, raw: unknown) => {
    if (!attr?.name) return
    const value = cleanValue(raw)
    if (!value) return
    const key = attr.id || attr.name
    const g = grouped.get(key) ?? { label: attr.name, rank: Number(attr.rank ?? 0), values: [] }
    if (!g.values.includes(value)) g.values.push(value)
    grouped.set(key, g)
  }
  const pav = ((product as any)?.product_attribute_values ?? []) as any[]
  for (const v of pav) add(v.attribute, v.name ?? v.value)
  for (const attr of ((product as any)?.scoped_attributes ?? []) as any[]) {
    if (grouped.has(attr.id)) continue
    for (const v of attr.values ?? []) add(attr, v.name ?? v.value)
  }
  for (const a of attributes ?? []) add(a?.attribute, (a as any)?.value ?? (a as any)?.name)
  const hasAttr = (name: string) =>
    [...grouped.values()].some((g) => g.label.toLowerCase() === name.toLowerCase())
  ;[...grouped.entries()]
    .sort((a, b) => a[1].rank - b[1].rank)
    .forEach(([key, g]) => {
      if (g.label.toLowerCase() === "brand" && rows.some((r) => r.key === "brand")) return
      rows.push({ key, label: g.label, value: g.values.join(", ") })
    })

  // Standard product fields, when filled in and not already an attribute.
  const p = product as any
  if (p?.material && !hasAttr("material")) rows.push({ key: "material", label: "Material", value: p.material })
  if (p?.weight && !hasAttr("weight")) rows.push({ key: "weight", label: "Weight", value: `${p.weight} g` })
  const dims = [p?.length, p?.width, p?.height].filter((d) => d)
  if (dims.length === 3 && !hasAttr("dimensions"))
    rows.push({ key: "dimensions", label: "Dimensions (L × W × H)", value: `${dims.join(" × ")} mm` })
  if (p?.origin_country && !hasAttr("country of origin"))
    rows.push({ key: "origin", label: "Country of origin", value: String(p.origin_country).toUpperCase() })

  if (!rows.length) return null

  return (
    <Card className="px-4" data-testid="product-additional-attributes-section">
      <h4 className="label-lg uppercase mb-3">Product Information</h4>
      <ShowMore collapsedHeight={330} data-testid="product-information-show-more">
        <table className="w-full border-collapse label-md">
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.key}
                className="border"
                data-testid={`product-attribute-${r.label.toLowerCase().replace(/\s+/g, "-")}`}
              >
                <th
                  scope="row"
                  className="w-2/5 sm:w-1/3 border-r bg-component-secondary text-left align-top font-semibold px-4 py-3"
                >
                  {r.label}
                </th>
                <td className="px-4 py-3 align-top break-words">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ShowMore>
    </Card>
  )
}
