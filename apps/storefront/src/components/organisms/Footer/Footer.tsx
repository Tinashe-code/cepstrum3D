import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import footerLinks from "@/data/footerLinks"
import { siteConfig } from "@/config/site"
import { SocialIcon } from "./SocialIcon"
import { SiteLogo } from "@/components/atoms/SiteLogo/SiteLogo"

/** Internal pages use the locale-aware link; web/email links open directly. */
const FooterLink = ({ label, path }: { label: string; path: string }) => {
  const cls = "text-[15px] text-white/70 transition-colors hover:text-white"
  const testId = `footer-link-${label.toLowerCase().replace(/\s+/g, "-")}`
  if (/^(https?:|mailto:)/.test(path))
    return (
      <a href={path} className={cls} data-testid={testId} {...(path.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>
        {label}
      </a>
    )
  return (
    <LocalizedClientLink href={path} className={cls} data-testid={testId}>
      {label}
    </LocalizedClientLink>
  )
}

const Column = ({ title, links, testId }: { title: string; links: { label: string; path: string }[]; testId: string }) => (
  <div data-testid={testId}>
    <h2 className="mb-4 text-sm font-semibold uppercase tracking-[0.14em] text-white">{title}</h2>
    <nav aria-label={title} className="flex flex-col gap-3">
      {links.map((l) => (
        <FooterLink key={l.label} {...l} />
      ))}
    </nav>
  </div>
)

const Perk = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80">
    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
    {children}
  </span>
)

export function Footer() {
  const year = new Date().getFullYear()
  return (
    <footer className="mt-10 bg-ink text-white" data-testid="footer">
      <div className="container py-12 lg:py-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div className="col-span-2 max-w-sm lg:col-span-1">
            <LocalizedClientLink href="/" aria-label={`${siteConfig.name} home`}>
              <SiteLogo className="text-white" />
            </LocalizedClientLink>
            <p className="mt-4 text-[15px] leading-relaxed text-white/70">{siteConfig.description}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Perk>Pay on delivery</Perk>
              <Perk>Delivery across Zimbabwe</Perk>
            </div>
            {footerLinks.connect.length > 0 && (
              <div className="mt-6 flex gap-2" data-testid="footer-connect">
                {footerLinks.connect.map(({ label, network, path }) => (
                  <a
                    key={label}
                    href={path}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${siteConfig.name} on ${label}`}
                    title={label}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-accent"
                    data-testid={`footer-link-${label.toLowerCase()}`}
                  >
                    <SocialIcon network={network} />
                  </a>
                ))}
              </div>
            )}
          </div>

          <Column title="Customer service" links={footerLinks.customerServices} testId="footer-customer-services" />
          <Column title="About" links={footerLinks.about} testId="footer-about" />
          <div className="flex flex-col gap-10">
            <Column title="Sell & partner" links={footerLinks.sell} testId="footer-sell" />
            <div>
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-[0.14em] text-white">Returns</h2>
              <a
                href={`mailto:${siteConfig.returnsEmail}`}
                className="break-words text-[15px] text-white/70 transition-colors hover:text-white"
              >
                {siteConfig.returnsEmail.split("@")[0]}@<wbr />
                {siteConfig.returnsEmail.split("@")[1]}
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div
          className="container flex flex-col gap-2 py-5 text-sm text-white/60 sm:flex-row sm:items-center sm:justify-between"
          data-testid="footer-copyright"
        >
          <p>
            © {year} {siteConfig.name} · A {siteConfig.owner} platform
          </p>
          {siteConfig.partner && <p>Commercial partner: {siteConfig.partner}</p>}
        </div>
      </div>
    </footer>
  )
}
