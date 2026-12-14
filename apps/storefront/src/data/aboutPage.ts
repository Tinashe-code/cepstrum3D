import { siteConfig } from "@/config/site"

/** Text for the About page (/info/about). Layout lives in components/sections/AboutPage. */
const name = siteConfig.name
const owner = siteConfig.owner
const sellerSignup = "https://api.cepstrum3d.cepstrumtechnologies.com/seller/register"
const partnerEmail = "commercial@cepstrumtechnologies.com"

export const aboutPage = {
  hero: {
    eyebrow: `By ${owner}`,
    title: `About ${name}.`,
    intro: `Zimbabwe's online marketplace for 3D printing, connecting makers with local suppliers.`,
    image: { src: "/images/about/how-it-works.webp", alt: `${owner} delivery motorbike`, width: 1280, height: 720 },
    primary: { label: "Start shopping", href: "/" },
    secondary: { label: `Sell on ${name}`, href: sellerSignup },
  },

  highlights: ["Local vendors nationwide", "Pay on delivery", "Every listing checked"],

  story: {
    label: "Who we are",
    title: "Built for Zimbabwe's makers.",
    paragraphs: [
      `${name} brings Zimbabwe's 3D printing suppliers together in one place, so makers can buy filament, spare parts and accessories from several local vendors in a single order. The platform was built by ${owner}, founded in 2026.`,
      `For vendors, ${name} opens up the national market and helps their businesses grow. Our goal is to turn Zimbabwe's fragmented 3D printing industry into a thriving one, starting with a simpler local supply chain.`,
    ],
    quote: "Every order supports local innovation, industry, education and research.",
  },

  markets: {
    label: "Markets served",
    title: "Every town. Every city.",
    text: `We welcome vendors from every town and city in Zimbabwe, from Harare and Bulawayo to Gweru, Mutare and Chinhoyi.`,
    image: { src: "/images/about/markets-served.webp", alt: `Map of Zimbabwe showing ${name} vendors in Harare, Bulawayo, Gweru, Mutare, Chinhoyi and other towns`, width: 1280, height: 853 },
  },

  howItWorks: {
    label: "How it works",
    title: "One cart. Many vendors.",
    steps: [
      { title: "Fill one cart", text: "Add products from any vendors to one cart and check out. Each vendor is notified and prepares your items." },
      { title: "Pay your way", text: "Pay on delivery, or pay online with EcoCash, Visa or Mastercard." },
      { title: "Collect or get it delivered", text: `Collect from a ${name} collection point, or have your order delivered for a fee.` },
    ],
    note: `Delivery is handled by ${name} or by each vendor, so items from different vendors may arrive as separate packages at different times. We coordinate the vendors to keep your deliveries on time.`,
  },

  partners: {
    label: "Commercial partners",
    title: "Partners who keep it reliable.",
    paragraphs: [
      `Our commercial partners help keep ${name} reliable. One example is inspecting pre-loved 3D printers that individuals sell when they upgrade.`,
      "Our first partner, Ezod Tech, inspects every pre-loved printer to confirm it matches the seller's description.",
    ],
    image: { src: "/images/about/commercial-partners.webp", alt: "A partner inspecting a 3D printer", width: 1280, height: 720 },
    logos: [{ name: "Ezod Tech", logo: "/images/about/ezod-tech-logo.png", url: "https://ezodtech.com/", width: 1300, height: 250 }],
    cta: { label: "Become a partner", href: `mailto:${partnerEmail}` },
  },

  trust: {
    label: "Trusted listings",
    title: "Shop with confidence.",
    paragraphs: [
      "Our team checks every new listing before customers can see it, and removes listings that break our rules. Only customers who received a product can review it.",
      "If a product is faulty or doesn't match its description, report it. Your reports help keep every listing reliable.",
    ],
    image: { src: "/images/about/trusted-listings.webp", alt: "3D printer with a verified shield, a five-star review and a report flag", width: 1280, height: 720 },
  },

  closing: {
    title: `Sell on ${name}.`,
    text: "Register, add your products, and reach 3D printing customers across Zimbabwe. We'll guide you through creating your listings.",
    primary: { label: "Register as a vendor", href: sellerSignup },
    secondary: { label: `Partner with us: ${partnerEmail}`, href: `mailto:${partnerEmail}` },
  },
}
