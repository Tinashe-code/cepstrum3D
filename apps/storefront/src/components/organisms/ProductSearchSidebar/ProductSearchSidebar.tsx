"use client"

import { Button, Input } from "@/components/atoms"
import { Accordion, Modal } from "@/components/molecules"
import useFilters from "@/hooks/useFilters"
import useUpdateSearchParams from "@/hooks/useUpdateSearchParams"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { useParams, usePathname, useSearchParams } from "next/navigation"
import React, { useEffect, useState } from "react"
import { ProductListingActiveFilters } from "../ProductListingActiveFilters/ProductListingActiveFilters"
import useGetAllSearchParams from "@/hooks/useGetAllSearchParams"
import type { CategoryRefinement, SearchFacets } from "@/lib/data/products"

export type FacetModel = {
  value: string
  count: number
}

const LINK = "text-[#0b79bf]"

/** White panel with a title bar, like Takealot's sidebar boxes. */
const Panel = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mb-3 overflow-hidden rounded-md bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
    <h2 className="border-b px-4 py-4 text-[17px] font-semibold text-neutral-900">{title}</h2>
    {children}
  </section>
)

export const ProductSearchSidebar = ({
  facets,
  refinement,
  onCategoryPage = false,
}: {
  facets: SearchFacets
  refinement?: CategoryRefinement | null
  /** On a category page, sub-categories open their own page instead of filtering in place. */
  onCategoryPage?: boolean
}) => {
  const [isMobile, setIsMobile] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  const { allSearchParams } = useGetAllSearchParams()

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768)
    }
    handleResize()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  const attributeEntries = Object.entries(facets.attributes || {})

  const content = (
    <>
      {refinement && (refinement.options.length > 0 || refinement.current) && (
        <CategoryRefine refinement={refinement} onCategoryPage={onCategoryPage} />
      )}
      {attributeEntries.length > 0 && (
        <Panel title="Filters">
          {attributeEntries.map(([key, items], i) => (
            <AttributeFilter
              key={key}
              attributeKey={key}
              items={items}
              first={i === 0}
              defaultOpen={i < 3 || Boolean(allSearchParams[key])}
            />
          ))}
        </Panel>
      )}
    </>
  )

  return isMobile ? (
    <>
      <Button onClick={() => setIsOpen(true)} className="w-full uppercase mb-4">
        Filters
      </Button>
      {isOpen && (
        <Modal heading="Filters" onClose={() => setIsOpen(false)}>
          <div className="bg-neutral-100 px-3 py-3">
            <ProductListingActiveFilters />
            {content}
          </div>
        </Modal>
      )}
    </>
  ) : (
    <div>{content}</div>
  )
}

/** "Refine by Category": All Categories, the current category, and its sub-categories with product counts. */
function CategoryRefine({
  refinement,
  onCategoryPage,
}: {
  refinement: CategoryRefinement
  onCategoryPage: boolean
}) {
  const [showAll, setShowAll] = useState(false)
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const { locale } = useParams<{ locale: string }>()
  const FIRST = 5

  // Keep the other filters and search text; always go back to page 1.
  const withParams = (base: string, category?: string) => {
    const p = new URLSearchParams(searchParams.toString())
    p.delete("page")
    if (category) p.set("category", category)
    else p.delete("category")
    const qs = p.toString()
    return qs ? `${base}?${qs}` : base
  }
  const hrefFor = (handle?: string) =>
    onCategoryPage
      ? withParams(handle ? `/${locale}/categories/${handle}` : `/${locale}/categories`)
      : withParams(pathname, handle)

  const { current, options } = refinement
  const shown = showAll ? options : options.slice(0, FIRST)

  const row = "flex items-center justify-between gap-3 px-4 py-3 text-[15px] transition-colors hover:bg-[#f3f9fd]"

  return (
    <Panel title="Refine by Category">
      <nav aria-label="Refine by category" className="pb-1">
        <Link
          href={hrefFor(undefined)}
          className={cn(row, !current ? `bg-[#eef6fc] ${LINK}` : "text-neutral-700")}
          aria-current={!current ? "page" : undefined}
        >
          All Categories
        </Link>
        {current && (
          <span className={cn(row, "bg-[#eef6fc] pl-7 font-medium", LINK)} aria-current="page">
            {current.name}
          </span>
        )}
        {shown.map((o) => (
          <Link
            key={o.handle}
            href={hrefFor(o.handle)}
            className={cn(row, current ? "pl-11" : "pl-7", "text-neutral-700")}
          >
            <span>{o.name}</span>
            <span className="text-[13px] text-neutral-500">{o.count}</span>
          </Link>
        ))}
        {options.length > FIRST && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className={cn("block w-full px-4 py-3 text-right text-[15px] hover:underline", LINK)}
          >
            {showAll ? "See Less" : "See More"}
          </button>
        )}
      </nav>
    </Panel>
  )
}

// Attribute handles → shopper-facing labels.
const FACET_LABELS: Record<string, string> = {
  color: "Colour",
  diameter: "Diameter",
  "net-weight": "Net weight",
  material: "Material",
  brand: "Brand",
  compatibility: "Compatibility system",
  "printer-technology": "Printer technology",
}

const SWATCH: Record<string, string> = { transparent: "#e6f2f7", clear: "#e6f2f7", natural: "#efe6cf" }

/** One collapsible filter section (heading with — / +, tick boxes underneath). */
function AttributeFilter({
  attributeKey,
  items,
  defaultOpen = true,
  first = false,
}: {
  attributeKey: string
  items: FacetModel[]
  defaultOpen?: boolean
  first?: boolean
}) {
  const { updateFilters, isFilterActive } = useFilters(attributeKey)
  const [open, setOpen] = useState(defaultOpen)
  const [showAll, setShowAll] = useState(false)
  const FIRST = 8

  const heading =
    FACET_LABELS[attributeKey] ??
    attributeKey.charAt(0).toUpperCase() + attributeKey.slice(1).replace(/-/g, " ")

  const list = items || []
  // Keep ticked options visible even when the list is shortened.
  const shown = showAll ? list : list.filter((it, i) => i < FIRST || isFilterActive(it.value))

  return (
    <div className={cn(!first && "border-t")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-4 text-left"
      >
        <span className="text-[16px] font-semibold text-neutral-800">{heading}</span>
        <span aria-hidden="true" className="text-xl leading-none text-neutral-700">
          {open ? "—" : "+"}
        </span>
      </button>
      {open && (
        <ul className="pb-3">
          {shown.map(({ value }) => {
            const checked = isFilterActive(value)
            return (
              <li key={value}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-[15px] text-neutral-700 hover:bg-[#f3f9fd]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => updateFilters(value)}
                    className="h-[18px] w-[18px] shrink-0 cursor-pointer rounded-sm border-neutral-400 accent-[#0b79bf]"
                  />
                  <span className={cn("flex-1", checked && "font-medium text-neutral-900")}>{value}</span>
                  {attributeKey === "color" && (
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 rounded-full border border-neutral-300"
                      style={{ backgroundColor: SWATCH[value.toLowerCase()] ?? value.toLowerCase() }}
                    />
                  )}
                </label>
              </li>
            )
          })}
          {list.length > FIRST && (
            <li>
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className={cn("w-full px-4 py-2 text-right text-[15px] hover:underline", LINK)}
              >
                {showAll ? "See Less" : `See More (${list.length - FIRST})`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function PriceFilter({ defaultOpen = true }: { defaultOpen?: boolean }) {
  const [min, setMin] = useState("")
  const [max, setMax] = useState("")

  const updateSearchParams = useUpdateSearchParams()
  const searchParams = useSearchParams()

  useEffect(() => {
    setMin(searchParams.get("min_price") || "")
    setMax(searchParams.get("max_price") || "")
  }, [searchParams])

  const updateMinPriceHandler = (
    e: React.FormEvent<HTMLFormElement> | React.FocusEvent<HTMLInputElement>
  ) => {
    e.preventDefault()
    updateSearchParams("min_price", min)
  }

  const updateMaxPriceHandler = (
    e: React.FormEvent<HTMLFormElement> | React.FocusEvent<HTMLInputElement>
  ) => {
    e.preventDefault()
    updateSearchParams("max_price", max)
  }
  return (
    <Accordion heading="Price" defaultOpen={defaultOpen}>
      <div className="flex gap-2 mb-4">
        <form method="POST" onSubmit={updateMinPriceHandler}>
          <Input
            placeholder="Min"
            onChange={(e) => setMin(e.target.value)}
            value={min}
            onBlur={(e) => {
              setTimeout(() => {
                updateMinPriceHandler(e)
              }, 500)
            }}
            type="number"
            className="no-arrows-number-input"
          />
          <input type="submit" className="hidden" />
        </form>
        <form method="POST" onSubmit={updateMaxPriceHandler}>
          <Input
            placeholder="Max"
            onChange={(e) => setMax(e.target.value)}
            onBlur={(e) => {
              setTimeout(() => {
                updateMaxPriceHandler(e)
              }, 500)
            }}
            value={max}
            type="number"
            className="no-arrows-number-input"
          />
          <input type="submit" className="hidden" />
        </form>
      </div>
    </Accordion>
  )
}
