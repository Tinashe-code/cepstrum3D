import type { MedusaContainer } from "@medusajs/framework/types";
import { processPickupOrders } from "../lib/orders/pickup-expiry";

/** Every hour: collection reminders, and cancel "collect from vendor" orders not collected within 48 hours. */
export default async function pickupExpiry(container: MedusaContainer) {
  await processPickupOrders(container);
}

export const config = { name: "pickup-order-expiry", schedule: "15 * * * *" };
