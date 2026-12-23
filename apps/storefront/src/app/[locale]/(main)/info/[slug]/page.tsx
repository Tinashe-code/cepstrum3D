import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { AboutPage } from "@/components/sections/AboutPage/AboutPage"
import { ReturnPolicyPage } from "@/components/sections/ReturnPolicyPage/ReturnPolicyPage"
import { ShippingDeliveryPage } from "@/components/sections/ShippingDeliveryPage/ShippingDeliveryPage"
import { siteConfig } from "@/config/site"
import { infoPages } from "@/data/infoPages"
import { getDeliverySettings } from "@/lib/data/delivery"

/** Footer pages: /info/help, /info/delivery, /info/returns … (text in data/infoPages.ts) */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; locale?: string }>
}): Promise<Metadata> {
  const { slug, locale } = await params
  const page = infoPages[slug]
  if (!page) return {}
  // One address per page (/zw/info/…), so Google doesn't see /info/… and /zw/info/… as duplicates.
  const base = (process.env.NEXT_PUBLIC_BASE_URL || "").replace(/\/$/, "")
  const region = (locale || process.env.NEXT_PUBLIC_DEFAULT_REGION || "zw").toLowerCase()
  return {
    title: { absolute: `${page.title} | ${siteConfig.name}` },
    description: page.intro.replace("{FREE_DELIVERY}", "").trim(),
    ...(base ? { alternates: { canonical: `${base}/${region}/info/${slug}` } } : {}),
  }
}

/** Groups "- " lines into lists and "### " lines into sub-headings. */
type Block = { kind: "p" | "sub"; text: string } | { kind: "list"; items: string[] }
const blocks = (lines: string[]): Block[] => {
  const out: Block[] = []
  for (const line of lines) {
    if (line.startsWith("- ")) {
      const last = out[out.length - 1]
      if (last?.kind === "list") last.items.push(line.slice(2))
      else out.push({ kind: "list", items: [line.slice(2)] })
    } else if (line.startsWith("### ")) out.push({ kind: "sub", text: line.slice(4) })
    else out.push({ kind: "p", text: line })
  }
  return out
}

/** **bold** plus clickable links and emails. */
const rich = (text: string) =>
  text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold">
        {linkify(part.slice(2, -2))}
      </strong>
    ) : (
      <span key={i}>{linkify(part)}</span>
    )
  )

/** Turns web addresses and email addresses in page text into links. */
const linkify = (text: string) =>
  text.split(/(https?:\/\/[^\s]+|[\w.+-]+@[\w-]+\.[\w.]+)/g).map((part, i) => {
    const clean = part.replace(/[.,;:)]+$/, "")
    const rest = part.slice(clean.length)
    if (/^https?:\/\//.test(clean))
      return (
        <span key={i}>
          <a href={clean} target="_blank" rel="noopener" className="text-blue-600 underline break-all">
            {clean}
          </a>
          {rest}
        </span>
      )
    if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(clean))
      return (
        <span key={i}>
          <a href={`mailto:${clean}`} className="text-blue-600 underline">
            {clean}
          </a>
          {rest}
        </span>
      )
    return part
  })

export default async function InfoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const page = infoPages[slug]
  if (!page) notFound()
  if (slug === "about") return <AboutPage />
  if (slug === "returns") return <ReturnPolicyPage />

  // "{FREE_DELIVERY}" → the live rule set in admin → Delivery
  const settings = await getDeliverySettings()
  if (slug === "delivery") return <ShippingDeliveryPage settings={settings} />
  const free = settings?.free_order_label ? `${settings.free_order_label}.` : ""
  const fill = (t: string) => t.replace("{FREE_DELIVERY}", free).trim()

  return (
    <main className="container max-w-3xl py-10" data-testid={`info-page-${slug}`}>
      <h1 className="heading-lg text-primary mb-3">{page.title}</h1>
      <p className="text-lg text-secondary mb-8">{fill(page.intro)}</p>
      {page.sections.map((s) => (
        <section key={s.heading} className="mb-8">
          <h2 className="heading-sm text-primary mb-2 uppercase">{s.heading}</h2>
          {s.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={s.image.src}
              alt={s.image.alt}
              loading="lazy"
              className="w-full h-auto rounded-sm border mb-4"
            />
          )}
          {blocks(s.paragraphs.map(fill).filter(Boolean)).map((b, i) =>
            b.kind === "list" ? (
              <ul key={i} className="mb-4 list-disc space-y-1.5 pl-6 text-md text-primary leading-relaxed">
                {b.items.map((it, j) => (
                  <li key={j}>{rich(it)}</li>
                ))}
              </ul>
            ) : b.kind === "sub" ? (
              <h3 key={i} className="mt-5 mb-2 text-lg font-semibold text-primary">
                {b.text}
              </h3>
            ) : (
              <p key={i} className="text-md text-primary mb-3 leading-relaxed">
                {rich(b.text)}
              </p>
            )
          )}
          {!!s.partners?.length && (
            <div className="flex flex-wrap items-center gap-4 mt-4">
              {s.partners.map((partner) => (
                <a
                  key={partner.name}
                  href={partner.url}
                  target="_blank"
                  rel="noopener"
                  title={partner.name}
                  className="block border rounded-sm px-5 py-4 hover:border-primary transition-colors"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={partner.logo} alt={partner.name} className="h-10 w-auto" />
                </a>
              ))}
            </div>
          )}
        </section>
      ))}
    </main>
  )
}
