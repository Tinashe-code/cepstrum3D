import { siteConfig } from "@/config/site"
import { cn } from "@/lib/utils"

/**
 * Cepstrum echo-arc mark (three arcs fading inward over a dot) + the
 * marketplace name. Drawn in currentColor, so it is dark on the white header
 * and white in the dark footer. The name is live text from src/config/site.ts.
 */
export const ArcMark = ({ className, size = 36 }: { className?: string; size?: number }) => (
  <svg
    width={size}
    height={Math.round((size * 41) / 56)}
    viewBox="2 16.5 56 41"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path d="M 6 46 Q 30 6 54 46" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    <path d="M 14 49 Q 30 18 46 49" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" opacity="0.55" />
    <path d="M 22 52 Q 30 28 38 52" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.3" />
    <circle cx="30" cy="52.5" r="4.2" fill="currentColor" />
  </svg>
)

export const SiteLogo = ({ className }: { className?: string }) => (
  <span
    className={cn("inline-flex items-center gap-2.5 text-primary", className)}
    aria-label={siteConfig.name}
  >
    <ArcMark />
    {/* text-[20px], not text-xl: globals.css forces text-xl to a light weight */}
    <span className="text-[20px] font-bold uppercase tracking-[0.14em] leading-none">
      {siteConfig.name}
    </span>
  </span>
)
