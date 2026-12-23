import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import { siteConfig } from "@/config/site"
import { shippingDelivery as d } from "@/data/shippingDelivery"
import type { DeliverySettings } from "@/lib/data/delivery"
import { cn } from "@/lib/utils"

/** Shipping and Delivery: hero, on-page menu, delivery-time cards, steps and help cards. */

const toc = [
  { id: "track", label: "Track your order" },
  { id: "pickup", label: "Pickup orders" },
  { id: "address", label: "Changing the address" },
  { id: "times", label: "Delivery times" },
  { id: "separate", label: "Orders in parts" },
  { id: "missed", label: "Missed deliveries" },
  { id: "fees", label: "Delivery fees" },
  { id: "extra", label: "Extra items" },
  { id: "wrong", label: "Wrong items" },
]

/** "12:30" → "12:30 PM" */
const formatCutoff = (hhmm?: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? "").trim())
  if (!m) return "12:30 PM"
  const h = Number(m[1])
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`
}

const Check = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className={cn("shrink-0", className)}>
    <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.15" />
    <path d="M6 10.5l2.5 2.5L14 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
const Cross = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className={cn("shrink-0", className)}>
    <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.15" />
    <path d="M7 7l6 6M13 7l-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
)

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-[28px] leading-tight font-semibold tracking-tight text-primary sm:text-[32px]">{children}</h2>
)
const P = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <p className={cn("text-[17px] leading-relaxed text-secondary", className)}>{children}</p>
)
const Callout = ({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "warning" }) => (
  <p
    className={cn(
      "rounded-xl border-l-4 px-5 py-4 text-[15px] leading-relaxed",
      tone === "warning" ? "border-amber-500 bg-amber-50 text-amber-900" : "border-accent bg-component-secondary text-secondary"
    )}
  >
    {children}
  </p>
)

const ReturnsLink = () => (
  <LocalizedClientLink href="/info/returns" className="font-semibold text-accent hover:underline">
    Return Policy
  </LocalizedClientLink>
)
const EmailLink = () => (
  <a href={`mailto:${siteConfig.returnsEmail}`} className="break-all font-semibold text-accent hover:underline">
    {siteConfig.returnsEmail}
  </a>
)

export const ShippingDeliveryPage = ({ settings }: { settings: DeliverySettings | null }) => {
  const cutoff = formatCutoff(settings?.cutoff)
  const freeMin = settings?.free_min_order ?? 0
  const freeCities = (settings?.free_order_cities ?? []).join(", ")
  const freeLine = freeMin > 0 ? `Free delivery on orders from $${freeMin}${freeCities ? ` in ${freeCities}` : ""}` : null
  const facts = [`Same-day delivery in Harare before ${cutoff}`, "1–4 days to other towns", ...(freeLine ? [freeLine] : [])]

  return (
    <main data-testid="info-page-delivery">
      {/* Hero */}
      <section className="border-b bg-accent-soft">
        <div className="container py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-4 text-sm text-secondary">
            <LocalizedClientLink href="/info/help" className="hover:underline">
              Help centre
            </LocalizedClientLink>
            <span className="mx-2">/</span>
            <span className="text-primary">Shipping and Delivery</span>
          </nav>
          <h1 className="text-[40px] leading-[1.05] font-semibold tracking-tight text-primary sm:text-[56px]">
            Shipping and Delivery
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-secondary sm:text-xl">{d.intro}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <LocalizedClientLink
              href="/user/orders"
              className="inline-flex items-center rounded-full bg-accent px-6 py-3 text-base font-semibold text-white hover:bg-accent-hover"
            >
              Track my orders
            </LocalizedClientLink>
            <LocalizedClientLink
              href="/info/returns"
              className="inline-flex items-center rounded-full border-2 border-neutral-900 px-6 py-2.5 text-base font-semibold text-neutral-900 hover:bg-white"
            >
              Return Policy
            </LocalizedClientLink>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            {facts.map((f) => (
              <li key={f} className="flex items-center gap-2 text-[15px] font-medium text-primary">
                <Check className="text-accent" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="container grid gap-10 py-10 lg:grid-cols-[230px_1fr] lg:gap-14 lg:py-14">
        {/* On this page */}
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-6">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-secondary">On this page</p>
            <ul className="flex flex-col gap-1 border-l">
              {toc.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#${t.id}`}
                    className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[15px] text-secondary hover:border-accent hover:text-primary"
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-8 rounded-2xl border p-4">
              <p className="text-sm font-semibold text-primary">Problem with a delivery?</p>
              <a href={`mailto:${siteConfig.returnsEmail}`} className="mt-1 block break-words text-sm text-accent hover:underline">
                {siteConfig.returnsEmail.split("@")[0]}@<wbr />
                {siteConfig.returnsEmail.split("@")[1]}
              </a>
            </div>
          </nav>
        </aside>

        <div className="flex min-w-0 flex-col gap-16">
          {/* 1. Track */}
          <section id="track" className="scroll-mt-6">
            <SectionTitle>{d.track.title}</SectionTitle>
            <P className="mt-3">{d.track.text}</P>
            <ol className="mt-8 grid grid-cols-3 gap-2">
              {d.track.steps.map((s, i) => (
                <li key={s} className="relative flex flex-col items-center text-center">
                  {i < d.track.steps.length - 1 && (
                    <span className="absolute left-1/2 top-5 h-0.5 w-full bg-neutral-200" aria-hidden="true" />
                  )}
                  <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-ink text-white">
                    <Check className="text-white" />
                  </span>
                  <span className="mt-3 text-[15px] font-semibold text-primary">{s}</span>
                  <span className="text-sm text-secondary">You're notified</span>
                </li>
              ))}
            </ol>
          </section>

          {/* 2. Pickup */}
          <section id="pickup" className="scroll-mt-6">
            <SectionTitle>{d.pickup.title}</SectionTitle>
            <div className="mt-6 grid gap-5 md:grid-cols-[1fr_1.4fr]">
              <div className="rounded-2xl bg-accent p-6 text-white">
                <p className="text-5xl font-semibold tracking-tight">{d.pickup.figure}</p>
                <p className="mt-3 text-[15px] leading-relaxed text-white/90">to collect your order</p>
              </div>
              <div className="flex flex-col gap-3 rounded-2xl border p-6">
                <P className="text-base">{d.pickup.text}</P>
                {d.pickup.paragraphs.map((p) => (
                  <P key={p} className="text-base">
                    {p}
                  </P>
                ))}
              </div>
            </div>
            <div className="mt-5">
              <Callout tone="warning">{d.pickup.warning}</Callout>
            </div>
          </section>

          {/* 3. Address */}
          <section id="address" className="scroll-mt-6">
            <SectionTitle>{d.address.title}</SectionTitle>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border p-6">
                <span className="inline-flex items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-green-800">
                  <Check className="text-green-700" /> You can
                </span>
                <h3 className="mt-4 text-lg font-semibold text-primary">{d.address.before.label}</h3>
                <P className="mt-1 text-base">{d.address.before.text}</P>
              </div>
              <div className="rounded-2xl border p-6">
                <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-800">
                  <Cross className="text-amber-700" /> You can't
                </span>
                <h3 className="mt-4 text-lg font-semibold text-primary">{d.address.after.label}</h3>
                <P className="mt-1 text-base">{d.address.after.text}</P>
              </div>
            </div>
            <div className="mt-5">
              <Callout>
                Orders cancelled after they have shipped are treated as returns and handled under our <ReturnsLink />. This does
                not affect your statutory cancellation rights under Zimbabwean law.
              </Callout>
            </div>
          </section>

          {/* 4. Times */}
          <section id="times" className="scroll-mt-6">
            <SectionTitle>{d.times.title}</SectionTitle>
            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {[d.times.local, d.times.other].map((t, i) => (
                <div key={t.place} className={cn("rounded-2xl p-6", i === 0 ? "bg-ink text-white" : "border bg-primary")}>
                  <p className={cn("text-xs font-semibold uppercase tracking-[0.14em]", i === 0 ? "text-orange-300" : "text-accent")}>
                    {t.place}
                  </p>
                  <p className={cn("mt-2 text-5xl font-semibold tracking-tight", i === 0 ? "text-white" : "text-primary")}>
                    {t.figure}
                  </p>
                  <p className={cn("mt-3 text-[15px] leading-relaxed", i === 0 ? "text-white/85" : "text-secondary")}>
                    {t.text.replace("{CUTOFF}", cutoff)}
                  </p>
                </div>
              ))}
            </div>
            <P className="mt-5 text-base">{d.times.note}</P>
          </section>

          {/* 5. Separate */}
          <section id="separate" className="scroll-mt-6">
            <SectionTitle>{d.separate.title}</SectionTitle>
            <div className="mt-6 flex items-start gap-4 rounded-2xl border p-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-component-secondary text-xl" aria-hidden="true">
                📦
              </span>
              <P className="text-base">{d.separate.text}</P>
            </div>
          </section>

          {/* 6. Missed */}
          <section id="missed" className="scroll-mt-6">
            <SectionTitle>{d.missed.title}</SectionTitle>
            <P className="mt-3">{d.missed.text}</P>
            <ul className="mt-5 flex flex-col gap-3">
              {d.missed.points.map((p) => (
                <li key={p} className="flex items-start gap-3 rounded-xl border p-4 text-[15px] leading-relaxed text-primary">
                  <Cross className="mt-0.5 text-amber-600" />
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <Callout>{d.missed.note}</Callout>
            </div>
          </section>

          {/* 7. Fees */}
          <section id="fees" className="scroll-mt-6">
            <SectionTitle>{d.fees.title}</SectionTitle>
            <div className="mt-3 flex flex-col gap-3">
              {d.fees.paragraphs.map((p) => (
                <P key={p}>{p}</P>
              ))}
            </div>
            {freeLine && (
              <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-green-100 px-4 py-2 text-[15px] font-semibold text-green-800">
                <Check className="text-green-700" />
                {freeLine}
              </p>
            )}
          </section>

          {/* 8. Extra items */}
          <section id="extra" className="scroll-mt-6">
            <SectionTitle>{d.extra.title}</SectionTitle>
            <div className="mt-6 rounded-2xl border p-6">
              <P className="text-base">{d.extra.text}</P>
              <p className="mt-3 text-[15px]">
                Email: <EmailLink />
              </p>
            </div>
          </section>

          {/* 9. Wrong items */}
          <section id="wrong" className="scroll-mt-6">
            <SectionTitle>{d.wrong.title}</SectionTitle>
            <div className="mt-6 grid gap-5 md:grid-cols-[1fr_1.4fr]">
              <div className="rounded-2xl bg-accent p-6 text-white">
                <p className="text-5xl font-semibold tracking-tight">{d.wrong.figure}</p>
                <p className="mt-3 text-[15px] leading-relaxed text-white/90">best time to report it</p>
              </div>
              <div className="flex flex-col gap-3 rounded-2xl border p-6">
                <P className="text-base">{d.wrong.text}</P>
                <p className="text-[15px]">
                  Email: <EmailLink /> · Read our <ReturnsLink />
                </p>
              </div>
            </div>
            <div className="mt-5">
              <Callout>{d.wrong.note}</Callout>
            </div>
          </section>

          {/* Contact */}
          <section className="rounded-[2rem] bg-ink px-6 py-10 text-white sm:px-10 sm:py-12">
            <h2 className="text-[28px] leading-tight font-semibold tracking-tight sm:text-[36px]">Questions about a delivery?</h2>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-white/80">
              Email our team with your order number and we'll coordinate with your vendor.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href={`mailto:${siteConfig.returnsEmail}`}
                className="inline-flex items-center rounded-full bg-white px-6 py-3 text-base font-semibold text-primary hover:bg-white/90"
              >
                Email us
              </a>
              <span className="break-all text-white/80">{siteConfig.returnsEmail}</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
