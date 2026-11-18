import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { releaseSaleQuantities } from "../lib/sales/sale-limits";

/** Cancelled order → its sale-price units go back on sale for other customers. */
export default async function saleLimitRelease({ event, container }: SubscriberArgs<{ id: string }>) {
  if (!event.data?.id) return;
  try {
    await releaseSaleQuantities(container, event.data.id);
  } catch (e) {
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`sale-limit release failed for ${event.data.id}: ${(e as Error).message}`);
  }
}

export const config: SubscriberConfig = { event: "order.canceled" };
