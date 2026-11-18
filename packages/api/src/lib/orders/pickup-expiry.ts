import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { cancelOrderFulfillmentWorkflow, cancelOrderWorkflow } from "@medusajs/medusa/core-flows";
import { notifyPickupReminder, pickupHours } from "../notifications/order-updates";
import { releaseSaleQuantities } from "../sales/sale-limits";

/**
 * "Collect from vendor" orders that aren't collected in time.
 *
 *   PICKUP_EXPIRE_HOURS=48         cancelled this many hours after the order was placed
 *   PICKUP_REMINDER_HOURS=24,42    reminder emails this many hours after the order (the last one says "last reminder")
 *   PICKUP_EXPIRY_FROM=2026-11-18  only orders placed from this date are cancelled automatically
 *                                  (older uncollected orders are left for the vendor to handle)
 *
 * Collected = the vendor marked the order delivered (or shipped). Orders already
 * paid online are left alone (they'd need a refund). Cancelling releases the
 * reserved stock (Medusa) and the sale quantities (subscribers/sale-limit-release.ts),
 * and the customer and vendor get the cancellation email.
 * Runs every hour (jobs/pickup-expiry.ts).
 */

const reminderHours = () =>
  String(process.env.PICKUP_REMINDER_HOURS || "24,42")
    .split(",")
    .map((h) => Number(h.trim()))
    .filter((h) => Number.isFinite(h) && h > 0 && h < pickupHours())
    .sort((a, b) => a - b);

type Row = {
  id: string;
  display_id: number;
  status: string;
  created_at: string | Date;
  metadata?: Record<string, unknown> | null;
  shipping_methods?: { name?: string | null }[];
  fulfillments?: { id: string; canceled_at?: string | null; shipped_at?: string | null; delivered_at?: string | null }[];
  payment_collections?: { captured_amount?: number | null }[];
};

const startsFrom = () => {
  const d = new Date(process.env.PICKUP_EXPIRY_FROM || "2026-11-18T00:00:00+02:00");
  return Number.isNaN(d.getTime()) ? new Date("2026-11-18T00:00:00+02:00") : d;
};

const isPickup = (o: Row) => (o.shipping_methods ?? []).some((m) => /collect/i.test(m.name ?? ""));
const collected = (o: Row) => (o.fulfillments ?? []).some((f) => !f.canceled_at && (f.delivered_at || f.shipped_at));
const paidOnline = (o: Row) => (o.payment_collections ?? []).some((p) => Number(p.captured_amount ?? 0) > 0);

async function mergeMetadata(container: MedusaContainer, id: string, patch: Record<string, unknown>) {
  const k = container.resolve(ContainerRegistrationKeys.PG_CONNECTION);
  await k.raw(`UPDATE "order" SET metadata = COALESCE(metadata, '{}'::jsonb) || ?::jsonb WHERE id = ?`, [JSON.stringify(patch), id]);
}

export async function processPickupOrders(container: MedusaContainer, now = new Date()) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const expireMs = pickupHours() * 3600_000;
  // Look a few days back so a missed run still catches up.
  const since = new Date(Math.max(now.getTime() - expireMs - 7 * 86_400_000, startsFrom().getTime()));

  const { data } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "display_id",
      "status",
      "created_at",
      "metadata",
      "shipping_methods.name",
      "fulfillments.id",
      "fulfillments.canceled_at",
      "fulfillments.shipped_at",
      "fulfillments.delivered_at",
      "payment_collections.captured_amount",
    ],
    filters: { status: ["pending", "requires_action"], created_at: { $gte: since } } as never,
    pagination: { take: 500, order: { created_at: "ASC" } },
  });

  const summary = { reminded: 0, expired: 0, skipped: 0 };
  const steps = reminderHours();
  for (const o of data as unknown as Row[]) {
    if (!isPickup(o) || collected(o)) continue;
    if (paidOnline(o)) {
      summary.skipped++;
      continue;
    }
    const placed = new Date(o.created_at).getTime();
    const age = now.getTime() - placed;
    const deadline = new Date(placed + expireMs);

    if (age >= expireMs) {
      try {
        // Packed but never collected: undo the packing first (Medusa requires it).
        for (const f of (o.fulfillments ?? []).filter((x) => !x.canceled_at)) {
          await cancelOrderFulfillmentWorkflow(container).run({ input: { order_id: o.id, fulfillment_id: f.id, no_notification: true } as never });
        }
        await mergeMetadata(container, o.id, { canceled_by: "not_collected", pickup_expired_at: now.toISOString() });
        await cancelOrderWorkflow(container).run({ input: { order_id: o.id } as never });
        // Also done by the order.canceled subscriber; runs once either way.
        await releaseSaleQuantities(container, o.id).catch(() => undefined);
        summary.expired++;
        logger.info(`[pickup] order ${o.display_id} not collected in ${pickupHours()}h: cancelled`);
      } catch (e) {
        logger.error(`[pickup] could not cancel order ${o.display_id}: ${(e as Error).message}`);
      }
      continue;
    }

    // Reminders: send the latest one that's due and not sent yet (a missed run doesn't send two at once).
    const sent = new Set(((o.metadata?.pickup_reminders as number[] | undefined) ?? []).map(Number));
    const due = steps.filter((h) => age >= h * 3600_000);
    const next = due[due.length - 1];
    if (next === undefined || sent.has(next)) continue;
    try {
      await notifyPickupReminder(container, o.id, deadline, next === steps[steps.length - 1]);
      await mergeMetadata(container, o.id, { pickup_reminders: [...new Set([...sent, ...due])].sort((a, b) => a - b) });
      summary.reminded++;
    } catch (e) {
      logger.error(`[pickup] reminder for order ${o.display_id} failed: ${(e as Error).message}`);
    }
  }
  if (summary.reminded || summary.expired) logger.info(`[pickup] ${summary.reminded} reminder(s), ${summary.expired} expired`);
  return summary;
}
