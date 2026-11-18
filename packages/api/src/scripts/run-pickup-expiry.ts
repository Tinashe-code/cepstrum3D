import type { ExecArgs } from "@medusajs/framework/types";
import { processPickupOrders } from "../lib/orders/pickup-expiry";

/** Run the collection check now: npx medusa exec ./src/scripts/run-pickup-expiry.ts */
export default async function run({ container }: ExecArgs) {
  console.log(await processPickupOrders(container));
}
