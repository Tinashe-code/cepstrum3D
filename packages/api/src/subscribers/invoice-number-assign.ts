import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { ensureInvoiceNumber } from "../lib/invoices/numbering";

/** Each new order gets the vendor's next invoice number straight away (lib/invoices/numbering.ts). */
export default async function invoiceNumberAssign({ event, container }: SubscriberArgs<{ id: string }>) {
  if (!event.data?.id) return;
  await ensureInvoiceNumber(container, event.data.id).catch((e) =>
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`[invoice number] ${event.data.id}: ${(e as Error).message}`)
  );
}

export const config: SubscriberConfig = { event: "order.placed" };
