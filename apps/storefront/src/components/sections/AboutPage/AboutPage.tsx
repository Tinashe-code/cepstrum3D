/* eslint-disable @next/next/no-img-element */
import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import { aboutPage as c } from "@/data/aboutPage"
import { cn } from "@/lib/utils"

/** About page: full-width hero, alternating picture/text sections, steps and a closing call to action. */

const Eyebrow = ({ children, light }: { children: React.ReactNode; light?: boolean }) => (
  <p className={cn("mb-3 text-sm font-semibold uppercase tracking-[0.18em]", light ? "text-orange-300" : "text-accent")}>
    {children}
  </p>
)

const Title = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <h2 className={cn("text-[34px] leading-[1.1] font-semibold tracking-tight sm:text-[46px] text-primary", className)}>
    {children}
  </h2>
)

const Body = ({ children }: { children: React.ReactNode }) => (
  <p className="text-lg leading-relaxed text-secondary sm:text-xl">{children}</p>
)

const CtaLink = ({
  href,
  children,
  variant = "primary",
}: {
  href: string
  children: React.ReactNode
  variant?: "primary" | "light" | "outline"
}) => {
  const cls = cn(
    "inline-flex items-center justify-center rounded-full px-7 py-3.5 text-base font-semibold transition-colors",
    variant === "primary" && "bg-accent text-white hover:bg-accent-hover",
    variant === "light" && "border border-white/40 text-white hover:bg-white/10",
    variant === "outline" && "border border-primary text-primary hover:bg-secondary"
  )
  const external = /^(https?:|mailto:)/.test(href)
  return external ? (
    <a href={href} className={cls} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>
      {children}
    </a>
  ) : (
    <LocalizedClientLink href={href} className={cls}>
      {children}
    </LocalizedClientLink>
  )
}

const Picture = ({ image, className }: { image: { src: string; alt: string; width: number; height: number }; className?: string }) => (
  <img
    src={image.src}
    alt={image.alt}
    width={image.width}
    height={image.height}
    loading="lazy"
    className={cn("h-full w-full rounded-3xl object-cover shadow-[0_20px_60px_-25px_rgba(0,0,0,0.35)]", className)}
  />
)

/** Picture on one side, text on the other; flips with `reverse`. */
const Split = ({
  image,
  reverse,
  children,
  imageClassName,
}: {
  image: { src: string; alt: string; width: number; height: number }
  reverse?: boolean
  children: React.ReactNode
  imageClassName?: string
}) => (
  <section className="container py-14 sm:py-24">
    <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <div className={cn("aspect-[16/10]", reverse && "lg:order-2")}>
        <Picture image={image} className={imageClassName} />
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </div>
  </section>
)

export const AboutPage = () => (
  <main data-testid="info-page-about" className="overflow-hidden">
    {/* Hero */}
    <section className="bg-ink text-white">
      <div className="container grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div>
          <Eyebrow light>{c.hero.eyebrow}</Eyebrow>
          <h1 className="text-[44px] leading-[1.02] font-semibold tracking-tight sm:text-[68px]">
            {c.hero.title}
          </h1>
          <p className="mt-6 max-w-xl text-xl leading-relaxed text-white/80 sm:text-2xl">{c.hero.intro}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <CtaLink href={c.hero.primary.href}>{c.hero.primary.label}</CtaLink>
            <CtaLink href={c.hero.secondary.href} variant="light">
              {c.hero.secondary.label}
            </CtaLink>
          </div>
        </div>
        <div className="aspect-[16/10]">
          <img
            src={c.hero.image.src}
            alt={c.hero.image.alt}
            width={c.hero.image.width}
            height={c.hero.image.height}
            className="h-full w-full rounded-3xl object-cover"
          />
        </div>
      </div>
    </section>

    {/* Highlights */}
    <section className="border-b bg-accent-soft">
      <ul className="container grid gap-3 py-6 sm:grid-cols-3">
        {c.highlights.map((h) => (
          <li key={h} className="flex items-center justify-center gap-3 text-lg font-semibold text-primary">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-sm text-white">✓</span>
            {h}
          </li>
        ))}
      </ul>
    </section>

    {/* Who we are */}
    <section className="container py-16 sm:py-24">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-16">
        <div>
          <Eyebrow>{c.story.label}</Eyebrow>
          <Title>{c.story.title}</Title>
        </div>
        <div className="flex flex-col gap-5">
          {c.story.paragraphs.map((p) => (
            <Body key={p}>{p}</Body>
          ))}
          <p className="mt-2 border-l-4 border-accent pl-5 text-2xl leading-snug font-semibold text-primary sm:text-3xl">
            {c.story.quote}
          </p>
        </div>
      </div>
    </section>

    {/* Markets served */}
    <div className="bg-component-secondary">
      <Split image={c.markets.image} reverse imageClassName="object-contain bg-white">
        <Eyebrow>{c.markets.label}</Eyebrow>
        <Title>{c.markets.title}</Title>
        <Body>{c.markets.text}</Body>
      </Split>
    </div>

    {/* How it works */}
    <section className="container py-16 sm:py-24">
      <div className="max-w-2xl">
        <Eyebrow>{c.howItWorks.label}</Eyebrow>
        <Title>{c.howItWorks.title}</Title>
      </div>
      <ol className="mt-10 grid gap-5 md:grid-cols-3">
        {c.howItWorks.steps.map((s, i) => (
          <li key={s.title} className="rounded-3xl border bg-primary p-7 transition-shadow hover:shadow-lg">
            <span className="text-5xl font-semibold text-accent">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="mt-4 text-2xl font-semibold text-primary">{s.title}</h3>
            <p className="mt-2 text-lg leading-relaxed text-secondary">{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-8 max-w-3xl text-lg leading-relaxed text-secondary">{c.howItWorks.note}</p>
    </section>

    {/* Commercial partners */}
    <div className="bg-component-secondary">
      <Split image={c.partners.image}>
        <Eyebrow>{c.partners.label}</Eyebrow>
        <Title>{c.partners.title}</Title>
        {c.partners.paragraphs.map((p) => (
          <Body key={p}>{p}</Body>
        ))}
        <div className="flex flex-wrap items-center gap-4 pt-2">
          {c.partners.logos.map((l) => (
            <a
              key={l.name}
              href={l.url}
              target="_blank"
              rel="noopener"
              title={`${l.name} website`}
              className="rounded-2xl border bg-white px-6 py-4 transition-shadow hover:shadow-md"
            >
              <img src={l.logo} alt={l.name} width={l.width} height={l.height} className="h-10 w-auto sm:h-12" />
            </a>
          ))}
        </div>
        <div className="pt-2">
          <CtaLink href={c.partners.cta.href} variant="outline">
            {c.partners.cta.label}
          </CtaLink>
        </div>
      </Split>
    </div>

    {/* Trusted listings */}
    <Split image={c.trust.image} reverse>
      <Eyebrow>{c.trust.label}</Eyebrow>
      <Title>{c.trust.title}</Title>
      {c.trust.paragraphs.map((p) => (
        <Body key={p}>{p}</Body>
      ))}
    </Split>

    {/* Closing call to action */}
    <section className="container pb-16 sm:pb-24">
      <div className="rounded-[2rem] bg-accent px-7 py-12 text-white sm:px-14 sm:py-16">
        <h2 className="text-[34px] leading-[1.1] font-semibold tracking-tight sm:text-[52px]">
          {c.closing.title}
        </h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/90 sm:text-xl">{c.closing.text}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={c.closing.primary.href}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center justify-center rounded-full bg-white px-7 py-3.5 text-base font-semibold text-accent hover:bg-white/90"
          >
            {c.closing.primary.label}
          </a>
          <CtaLink href={c.closing.secondary.href} variant="light">
            {c.closing.secondary.label}
          </CtaLink>
        </div>
      </div>
    </section>
  </main>
)
