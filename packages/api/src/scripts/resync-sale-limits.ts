import type { ExecArgs } from "@medusajs/framework/types";
import { resyncAllSaleLimits } from "../lib/sales/sale-limits";

/** Make sold-out sale prices show the normal price: npx medusa exec ./src/scripts/resync-sale-limits.ts */
export default async function run({ container }: ExecArgs) {
  console.log(`Sale limits re-applied on ${await resyncAllSaleLimits(container)} sale(s).`);
}
