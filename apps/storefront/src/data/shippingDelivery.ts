import { siteConfig } from "@/config/site"

/**
 * Text for the Shipping and Delivery page (/info/delivery).
 * Layout: components/sections/ShippingDeliveryPage. {CUTOFF} and the free-delivery
 * amount are filled in from the live delivery settings.
 */
const name = siteConfig.name
const owner = siteConfig.owner

export const shippingDelivery = {
  intro: `How delivery, collection and tracking work on ${name}: when your order arrives, what it costs, and what to do if something goes wrong.`,

  track: {
    title: "1. Track your order",
    text: "After you place your order, we notify you when it is prepared, when it ships and when it is delivered, so you can follow it all the way to your door.",
    steps: ["Prepared", "Shipped", "Delivered"],
  },

  pickup: {
    title: "2. Pickup orders",
    figure: "48 hours",
    text: `Collect your order from the vendor's location or a ${owner} collection point within 48 hours of the notification that it is ready.`,
    paragraphs: [
      "After 48 hours an unpaid order may expire, and its products may be made available to other customers. Orders that are already paid for do not expire: we will contact you with a reminder to collect them.",
    ],
    warning: "Several cancelled or uncollected orders can get your account flagged, and you may no longer be able to place Pay on Delivery orders.",
  },

  address: {
    title: "3. Changing the delivery address",
    before: { label: "Before your order ships", text: "You can change the delivery address." },
    after: { label: "After you're told it has shipped", text: "The delivery address can no longer be changed." },
    note: "Orders cancelled after they have shipped are treated as returns and handled under our Return Policy. This does not affect your statutory cancellation rights under Zimbabwean law.",
  },

  times: {
    title: "4. Delivery times",
    local: { place: "In Harare", figure: "Same day", text: "Order before {CUTOFF} for same-day delivery of local stock, subject to availability and order confirmation. Orders after the cutoff arrive the next day." },
    other: { place: "Other towns", figure: "1–4 days", text: "Depending on the delivery method you choose or your vendor uses." },
    note: "These are estimates and may vary with your location and the delivery arrangements.",
  },

  separate: {
    title: "5. Receiving your order in parts",
    text: "If your order has products from different vendors or different cities, they may arrive separately, because each vendor ships their own products.",
  },

  missed: {
    title: "6. Missed deliveries",
    text: "Please make sure you, or someone you trust, is available to receive your order when it arrives.",
    points: [
      "If a delivery is missed because of the customer, another delivery attempt will cost extra.",
      "If you miss a free delivery, the next delivery is not free, even if your cart qualified for free delivery.",
    ],
    note: "You won't pay extra where the failed delivery was caused by the vendor or the delivery provider.",
  },

  fees: {
    title: "7. Delivery fees",
    paragraphs: [
      `${name} offers free standard delivery on qualifying products and orders. Some lower-priced products also deliver free because the vendor covers the delivery cost.`,
      "Any delivery fee is shown before you complete your order.",
    ],
  },

  extra: {
    title: "8. Extra items in your order",
    text: "If you receive items you did not order, contact us and we will arrange their collection or return. You will not be asked to pay for items you did not order.",
  },

  wrong: {
    title: "9. Wrong items in your order",
    figure: "7 days",
    text: "Contact us as soon as possible, ideally within seven days of receiving your order, and we will arrange a return or replacement.",
    note: "Reporting within seven days does not limit any other rights you have under Zimbabwe's Consumer Protection Act.",
  },
}
