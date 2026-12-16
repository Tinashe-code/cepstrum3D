import { siteConfig } from "@/config/site"

/**
 * Footer links. /info/… pages come from data/infoPages.ts (edit the text there).
 * Social icons come from siteConfig.social and are hidden while empty.
 */
export type SocialNetwork = "facebook" | "x" | "linkedin" | "instagram" | "whatsapp"
const social: { label: string; network: SocialNetwork; path: string }[] = [
  { label: "Facebook", network: "facebook" as const, path: siteConfig.social.facebook },
  { label: "X", network: "x" as const, path: siteConfig.social.x },
  { label: "LinkedIn", network: "linkedin" as const, path: siteConfig.social.linkedin },
  { label: "Instagram", network: "instagram" as const, path: siteConfig.social.instagram },
  {
    label: "WhatsApp",
    network: "whatsapp" as const,
    path: siteConfig.supportWhatsApp ? `https://wa.me/${siteConfig.supportWhatsApp}` : "",
  },
].filter((l) => l.path)

const links = {
  customerServices: [
    { label: "Help & FAQs", path: "/info/help" },
    { label: "Track Order", path: "/user/orders" },
    { label: "Return Policy", path: "/info/returns" },
    { label: "Shipping and Delivery", path: "/info/delivery" },
    { label: "Payment options", path: "/info/payment" },
  ],
  about: [
    { label: `About ${siteConfig.name}`, path: "/info/about" },
    { label: "Privacy Policy", path: "/info/privacy" },
    { label: "Terms & Conditions", path: "/info/terms" },
  ],
  sell: [
    { label: `Sell on ${siteConfig.name}`, path: process.env.NEXT_PUBLIC_VENDOR_URL || "/info/sell" },
    { label: "Become a partner", path: "mailto:commercial@cepstrumtechnologies.com" },
  ],
  connect: social,
}

export default links
