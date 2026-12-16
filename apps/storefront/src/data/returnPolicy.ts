import { siteConfig } from "@/config/site"

/** Text for the Return Policy page (/info/returns). Layout: components/sections/ReturnPolicyPage. */
const name = siteConfig.name
const owner = siteConfig.owner

export const returnPolicy = {
  email: siteConfig.returnsEmail,
  website: "https://cepstrum3d.cepstrumtechnologies.com/zw",
  intro: `How returns, refunds and exchanges work on ${name}. All requests start with one email to our returns team, and we coordinate with the vendor for you.`,
  facts: ["One central returns email", "Vendor handles your refund or replacement", "Protected by Zimbabwean consumer law"],

  responsibilities: {
    title: "2. Who does what",
    paragraphs: [
      `${name} is an online marketplace operated by ${owner}, connecting customers with independent vendors and suppliers of 3D printing products throughout Zimbabwe.`,
      `Products displayed on ${name} may be listed and supplied by independent vendors. Unless otherwise indicated, the vendor identified on the relevant product listing is responsible for supplying the product and fulfilling the order.`,
      `${owner} operates the marketplace infrastructure and provides customer support, facilitates communication between customers and vendors, and coordinates the handling of complaints and return requests.`,
    ],
    parties: [
      {
        name: owner,
        role: "Marketplace operator",
        items: [
          "Provides the online marketplace through which customers discover and purchase products.",
          "Provides a central customer support channel for return and refund requests.",
          "Coordinates communication between customers and the relevant vendors.",
          "Monitors vendor compliance with marketplace policies.",
          "Assists in resolving disputes arising from marketplace transactions.",
        ],
      },
      {
        name: "Marketplace vendors",
        role: "Sellers of the products",
        items: [
          "Are responsible for the products they list and supply.",
          "Handle the assessment and processing of returns relating to their orders.",
          "Arrange repairs, replacements or refunds where applicable.",
          "Bear the costs and responsibilities imposed on them by applicable consumer protection legislation.",
          "Provide customers with updates regarding the progress and outcome of their return requests.",
        ],
      },
    ],
    note: `This arrangement does not limit any consumer rights or statutory obligations applicable to ${owner}, the vendor or any other responsible supplier under Zimbabwean law.`,
  },

  howTo: {
    title: "1. How to request a return",
    intro: `All return and refund requests should initially be submitted through ${name}'s central customer support channel.`,
    checklist: [
      "Your full name.",
      "Order number.",
      "Product name and vendor.",
      "Reason for requesting a return.",
      "Description of the issue.",
      "Supporting photographs or videos, where applicable.",
    ],
    steps: [
      { title: "Submit your return request", text: ["Email our returns team with the information listed here."] },
      {
        title: `Review by ${name}`,
        text: [
          `${owner} will acknowledge your request and coordinate with the vendor responsible for supplying your product.`,
          "The vendor will be notified and asked to assess the complaint and determine the appropriate resolution in accordance with applicable law.",
        ],
      },
      {
        title: "Vendor assessment",
        text: [
          "The responsible vendor will review the return request and may request additional information or arrange an inspection where necessary.",
          "Customers will be informed of the outcome and the proposed resolution.",
        ],
      },
      {
        title: "Return arrangements",
        text: [
          "Where a return is approved or required by law, the vendor will coordinate the return or collection arrangements.",
          "Responsibility for return transportation costs will depend on the reason for the return and the applicable statutory requirements.",
        ],
      },
      {
        title: "Refund or replacement",
        text: [
          "The responsible vendor will process the applicable refund, repair or replacement.",
          `${owner} will remain available to facilitate communication and assist with unresolved complaints.`,
        ],
      },
    ],
  },

  refunds: {
    title: "3. Refund processing and payment",
    paragraphs: [
      "Refunds for marketplace purchases are processed by the individual vendor responsible for supplying the product.",
      "Once a refund has been approved or is otherwise required by law, the vendor is responsible for arranging payment to the customer through the appropriate payment channel.",
    ],
    methodsIntro: "Depending on the original payment method and arrangements with the customer, refunds may be processed through:",
    methods: ["EcoCash", "Bank transfer", "Other supported payment methods", "Another mutually agreed payment method where legally permissible"],
    statutory: {
      figure: "14 days",
      text: "For cancellations under Section 53 of Zimbabwe's Consumer Protection Act, where payment has already been made, the statutory refund must be issued within fourteen days of cancellation. The vendor is responsible for observing the applicable statutory refund timeframe.",
    },
    notes: [
      `${owner} may assist customers in following up on outstanding refunds and communicating with vendors but does not ordinarily process individual vendor refunds on their behalf.`,
      `The marketplace's internal arrangements do not override any statutory obligations that may apply to ${owner} or the responsible supplier.`,
    ],
  },

  costs: {
    title: "4. Return delivery costs",
    intro: "The party responsible for return delivery costs will depend on the reason for the return and the relevant provisions of Zimbabwean law.",
    cases: [
      { when: "Defective goods returned under Section 11", who: "Supplier pays", text: "The supplier bears the return risk and expense.", supplier: true },
      { when: "Qualifying returns under Section 34(1)(b)–(d)", who: "Supplier pays", text: "The supplier also bears the return risk and expense.", supplier: true },
      { when: "Eligible electronic transaction cancellations under Section 53", who: "You may pay", text: "The customer may be charged the direct cost of returning the goods.", supplier: false },
    ],
    outro: "The responsible vendor will communicate the applicable return arrangements to the customer.",
  },

  contact: {
    title: `5. Contact ${name}`,
    text: "For assistance with returns, refunds, exchanges, damaged products or defective 3D printing supplies, contact our dedicated returns team.",
    outro: "Our support team will coordinate with the relevant vendor to help resolve your complaint and ensure that your request is handled in accordance with our marketplace policies and applicable Zimbabwean consumer protection legislation.",
    marketplace: `${name}, operated by ${owner}`,
  },
}
