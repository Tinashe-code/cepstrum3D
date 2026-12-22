/**
 * Storefront branding — the single place to rename the marketplace.
 *
 * Change `name` here and it updates the logo, page titles, SEO tags, footer,
 * hero, "Sell on …" section and cart labels across every page.
 */
export const siteConfig = {
  /** Marketplace name shown everywhere on the storefront. */
  name: "Cepstrum3D",

  /** One-line description used in page titles/SEO and social previews. */
  description:
    "Zimbabwe's 3D printing marketplace — filament, resin, printers and parts from trusted local vendors.",

  /** Short tagline shown above the first hero slide. */
  tagline: "Zimbabwe's 3D printing marketplace",

  /** Company that owns and runs the platform (footer credit). */
  owner: "Cepstrum Technologies",

  /** Commercial partner (footer credit). Set to "" to hide. */
  partner: "Ezod Tech",

  /** Small square brand mark (no text) — used where an image URL is needed. */
  logoMark: "/logo-mark.svg",

  /** Returns policy shown on every product page (Delivery & Returns). */
  returnsPolicy:
    "To request a return, refund or exchange, email returns.cepstrum3d@cepstrumtechnologies.com. See our Return Policy for details.",

  /**
   * Return window in days, told to Google in the product data
   * (hasMerchantReturnPolicy). Keep it in line with the Return Policy page.
   */
  returnWindowDays: 7,

  /** Returns team (Return Policy page, footer). */
  returnsEmail: "returns.cepstrum3d@cepstrumtechnologies.com",

  /** Where customers can reach you (Help & FAQs, policy pages). Leave "" to hide. */
  supportEmail: "",
  /** WhatsApp number in international format without + or spaces, e.g. "263771234567". */
  supportWhatsApp: "",

  /** Footer social icons: full page links. Leave "" to hide one. */
  social: {
    facebook: "",
    x: "",
    linkedin: "",
    instagram: "",
  },

  /** In the cart, show "Only N left" when a vendor has fewer than this many in stock. */
  lowStockThreshold: 10,
} as const

export type SiteConfig = typeof siteConfig
