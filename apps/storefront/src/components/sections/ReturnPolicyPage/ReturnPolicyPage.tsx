import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import { returnPolicy as r } from "@/data/returnPolicy"
import { cn } from "@/lib/utils"

/** Return Policy: hero, on-page menu, steps, responsibility cards, refund and cost cards, contact card. */

const toc = [
  { id: "how-to-return", label: "How to request a return" },
  { id: "who-does-what", label: "Who does what" },
  { id: "refunds", label: "Refunds" },
  { id: "return-costs", label: "Return delivery costs" },
  { id: "contact", label: "Contact us" },
]

const Check = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className={cn("shrink-0", className)}>
    <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.15" />
    <path d="M6 10.5l2.5 2.5L14 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const MailIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 7l9 6 9-6" />
  </svg>
)

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-[28px] leading-tight font-semibold tracking-tight text-primary sm:text-[32px]">{children}</h2>
)

const P = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <p className={cn("text-[17px] leading-relaxed text-secondary", className)}>{children}</p>
)

const EmailButton = ({ light }: { light?: boolean }) => (
  <a
    href={`mailto:${r.email}`}
    className={cn(
      "inline-flex items-center gap-2 rounded-full px-6 py-3 text-base font-semibold transition-colors",
      light ? "bg-white text-primary hover:bg-white/90" : "bg-accent text-white hover:bg-accent-hover"
    )}
  >
    <MailIcon />
    Email the returns team
  </a>
)

export const ReturnPolicyPage = () => (
  <main data-testid="info-page-returns">
    {/* Hero */}
    <section className="border-b bg-accent-soft">
      <div className="container py-10 sm:py-14">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-secondary">
          <LocalizedClientLink href="/info/help" className="hover:underline">
            Help centre
          </LocalizedClientLink>
          <span className="mx-2">/</span>
          <span className="text-primary">Return Policy</span>
        </nav>
        <h1 className="text-[40px] leading-[1.05] font-semibold tracking-tight text-primary sm:text-[56px]">Return Policy</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-secondary sm:text-xl">{r.intro}</p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <EmailButton />
          <LocalizedClientLink
            href="/user/orders"
            className="inline-flex items-center rounded-full border-2 border-neutral-900 px-6 py-2.5 text-base font-semibold text-neutral-900 hover:bg-white"
          >
            Find my order number
          </LocalizedClientLink>
        </div>
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
          {r.facts.map((f) => (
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
                <a href={`#${t.id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[15px] text-secondary hover:border-accent hover:text-primary">
                  {t.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-8 rounded-2xl border p-4">
            <p className="text-sm font-semibold text-primary">Need help with a return?</p>
            <a href={`mailto:${r.email}`} className="mt-1 block break-words text-sm text-accent hover:underline">
              {r.email.split("@")[0]}@<wbr />
              {r.email.split("@")[1]}
            </a>
          </div>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col gap-16">
        {/* How to request a return */}
        <section id="how-to-return" className="scroll-mt-6">
          <SectionTitle>{r.howTo.title}</SectionTitle>
          <P className="mt-3">{r.howTo.intro}</P>

          <ol className="relative mt-8 flex flex-col gap-6">
            {r.howTo.steps.map((s, i) => (
              <li key={s.title} className="relative grid grid-cols-[44px_1fr] gap-4">
                {i < r.howTo.steps.length - 1 && (
                  <span className="absolute left-[21px] top-12 bottom-[-24px] w-0.5 bg-neutral-200" aria-hidden="true" />
                )}
                <span className="relative z-10 flex h-11 w-11 items-center justify-center rounded-full bg-ink text-lg font-semibold text-white">
                  {i + 1}
                </span>
                <div className="min-w-0 rounded-2xl border bg-primary p-5 sm:p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Step {i + 1}</p>
                  <h3 className="mt-1 text-xl font-semibold text-primary">{s.title}</h3>
                  {s.text.map((t) => (
                    <P key={t} className="mt-2 text-base">
                      {t}
                    </P>
                  ))}
                  {i === 0 && (
                    <>
                      <div className="mt-4 rounded-xl bg-component-secondary p-4">
                        <p className="mb-3 text-sm font-semibold text-primary">Include in your email</p>
                        <ul className="grid gap-2 sm:grid-cols-2">
                          {r.howTo.checklist.map((c) => (
                            <li key={c} className="flex items-start gap-2 text-[15px] text-primary">
                              <Check className="mt-0.5 text-accent" />
                              {c}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="mt-4">
                        <a href={`mailto:${r.email}`} className="break-all text-[15px] font-semibold text-accent hover:underline">
                          {r.email}
                        </a>
                      </div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Who does what */}
        <section id="who-does-what" className="scroll-mt-6">
          <SectionTitle>{r.responsibilities.title}</SectionTitle>
          <div className="mt-3 flex flex-col gap-3">
            {r.responsibilities.paragraphs.map((p) => (
              <P key={p}>{p}</P>
            ))}
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {r.responsibilities.parties.map((party, i) => (
              <div key={party.name} className={cn("rounded-2xl p-6", i === 0 ? "bg-ink text-white" : "border bg-primary")}>
                <p className={cn("text-xs font-semibold uppercase tracking-[0.14em]", i === 0 ? "text-orange-300" : "text-accent")}>
                  {party.role}
                </p>
                <h3 className={cn("mt-1 text-xl font-semibold", i === 0 ? "text-white" : "text-primary")}>{party.name}</h3>
                <ul className="mt-4 flex flex-col gap-2.5">
                  {party.items.map((it) => (
                    <li key={it} className={cn("flex items-start gap-2.5 text-[15px] leading-relaxed", i === 0 ? "text-white/85" : "text-primary")}>
                      <Check className={cn("mt-0.5", i === 0 ? "text-orange-300" : "text-accent")} />
                      {it}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-5 rounded-xl border-l-4 border-accent bg-component-secondary px-5 py-4 text-[15px] leading-relaxed text-secondary">
            {r.responsibilities.note}
          </p>
        </section>

        {/* Refunds */}
        <section id="refunds" className="scroll-mt-6">
          <SectionTitle>{r.refunds.title}</SectionTitle>
          <div className="mt-3 flex flex-col gap-3">
            {r.refunds.paragraphs.map((p) => (
              <P key={p}>{p}</P>
            ))}
          </div>
          <div className="mt-8 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
            <div className="rounded-2xl border p-6">
              <h3 className="text-lg font-semibold text-primary">Refund methods</h3>
              <P className="mt-1 text-base">{r.refunds.methodsIntro}</P>
              <ul className="mt-4 flex flex-wrap gap-2">
                {r.refunds.methods.map((m) => (
                  <li key={m} className="rounded-full border bg-component-secondary px-4 py-2 text-[15px] font-medium text-primary">
                    {m}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-accent p-6 text-white">
              <p className="text-5xl font-semibold tracking-tight">{r.refunds.statutory.figure}</p>
              <p className="mt-3 text-[15px] leading-relaxed text-white/90">{r.refunds.statutory.text}</p>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-3">
            {r.refunds.notes.map((n) => (
              <P key={n} className="text-base">
                {n}
              </P>
            ))}
          </div>
        </section>

        {/* Return delivery costs */}
        <section id="return-costs" className="scroll-mt-6">
          <SectionTitle>{r.costs.title}</SectionTitle>
          <P className="mt-3">{r.costs.intro}</P>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {r.costs.cases.map((c) => (
              <div key={c.when} className="flex flex-col rounded-2xl border p-6">
                <span
                  className={cn(
                    "w-fit rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide",
                    c.supplier ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"
                  )}
                >
                  {c.who}
                </span>
                <h3 className="mt-4 text-lg font-semibold leading-snug text-primary">{c.when}</h3>
                <P className="mt-2 text-base">{c.text}</P>
              </div>
            ))}
          </div>
          <P className="mt-5 text-base">{r.costs.outro}</P>
        </section>

        {/* Contact */}
        <section id="contact" className="scroll-mt-6">
          <div className="rounded-[2rem] bg-ink px-6 py-10 text-white sm:px-10 sm:py-12">
            <h2 className="text-[28px] leading-tight font-semibold tracking-tight sm:text-[36px]">{r.contact.title}</h2>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-white/80">{r.contact.text}</p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <EmailButton light />
              <span className="break-all text-white/80">{r.email}</span>
            </div>
            <dl className="mt-8 grid gap-4 border-t border-white/15 pt-6 text-[15px] sm:grid-cols-2">
              <div>
                <dt className="text-white/50">Marketplace</dt>
                <dd className="mt-1 text-white">{r.contact.marketplace}</dd>
              </div>
              <div>
                <dt className="text-white/50">Website</dt>
                <dd className="mt-1">
                  <a href={r.website} className="text-white underline underline-offset-4">
                    {r.website.replace("https://", "")}
                  </a>
                </dd>
              </div>
            </dl>
            <p className="mt-6 text-[15px] leading-relaxed text-white/60">{r.contact.outro}</p>
          </div>
        </section>
      </div>
    </div>
  </main>
)
