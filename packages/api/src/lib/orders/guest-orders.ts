import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils";

/**
 * Orders placed without an account ("guest" checkout).
 *
 * After checkout a guest lands on a public confirmation page (summary below)
 * instead of the account's order page, which needs a login. If they then
 * create an account or log in IN THE SAME BROWSER, the order is moved into
 * that account (claim below), so it shows under "My orders" and they don't
 * order a second time.
 *
 * A claim needs both: the order group id (kept in a cookie by the browser that
 * placed the order) and the same email address as the order. Only guest orders
 * from the last CLAIM_DAYS days can be claimed.
 */

const CLAIM_DAYS = 30;

type GroupRow = {
  id: string;
  display_id: number;
  customer_id?: string | null;
  created_at: string | Date;
  orders?: {
    id: string;
    display_id: number;
    email?: string | null;
    customer_id?: string | null;
    currency_code: string;
    total?: number;
    item_total?: number;
    shipping_total?: number;
    seller?: { name?: string | null } | null;
    items?: { title?: string | null; product_title?: string | null; variant_title?: string | null; quantity?: number; unit_price?: number; thumbnail?: string | null }[];
    shipping_address?: { first_name?: string | null; city?: string | null } | null;
  }[];
};

async function loadGroup(container: MedusaContainer, id: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({
    entity: "order_group",
    fields: [
      "id",
      "display_id",
      "customer_id",
      "created_at",
      "orders.id",
      "orders.display_id",
      "orders.email",
      "orders.customer_id",
      "orders.currency_code",
      "orders.total",
      "orders.item_total",
      "orders.shipping_total",
      "orders.seller.name",
      "orders.items.title",
      "orders.items.product_title",
      "orders.items.variant_title",
      "orders.items.quantity",
      "orders.items.unit_price",
      "orders.items.thumbnail",
      "orders.shipping_address.first_name",
      "orders.shipping_address.city",
    ],
    filters: { id },
  });
  return data[0] as unknown as GroupRow | undefined;
}

/** True when nobody with an account owns the group's orders yet. */
async function isGuestGroup(container: MedusaContainer, g: GroupRow) {
  const ids = [...new Set([g.customer_id, ...(g.orders ?? []).map((o) => o.customer_id)].filter(Boolean))] as string[];
  if (!ids.length) return true;
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({ entity: "customer", fields: ["id", "has_account"], filters: { id: ids } });
  return !(data as { has_account?: boolean }[]).some((c) => c.has_account);
}

const recent = (g: GroupRow) => Date.now() - new Date(g.created_at).getTime() < CLAIM_DAYS * 86_400_000;

/** What the public confirmation page shows (no address details beyond first name and town). */
export async function guestOrderSummary(container: MedusaContainer, groupId: string) {
  const g = await loadGroup(container, groupId);
  if (!g || !recent(g) || !(await isGuestGroup(container, g))) return null;
  const email = g.orders?.[0]?.email ?? "";
  const [name, domain] = email.split("@");
  return {
    id: g.id,
    display_id: g.display_id,
    created_at: g.created_at,
    // "ti***@gmail.com": enough for the customer to recognise, not to read off
    email_hint: name && domain ? `${name.slice(0, 2)}***@${domain}` : "",
    first_name: g.orders?.[0]?.shipping_address?.first_name ?? "",
    orders: (g.orders ?? []).map((o) => ({
      display_id: o.display_id,
      seller_name: o.seller?.name ?? "",
      currency_code: o.currency_code,
      total: Number(o.total ?? 0),
      item_total: Number(o.item_total ?? 0),
      shipping_total: Number(o.shipping_total ?? 0),
      city: o.shipping_address?.city ?? "",
      items: (o.items ?? []).map((i) => ({
        title: i.product_title || i.title || "Item",
        variant: i.variant_title && i.variant_title !== "Default variant" ? i.variant_title : "",
        quantity: Number(i.quantity ?? 0),
        unit_price: Number(i.unit_price ?? 0),
        thumbnail: i.thumbnail ?? null,
      })),
    })),
  };
}

/** Move a guest order group into the logged-in customer's account. */
export async function claimGuestOrderGroup(container: MedusaContainer, groupId: string, customerId: string) {
  const g = await loadGroup(container, groupId);
  if (!g) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found");
  if (g.customer_id === customerId && (g.orders ?? []).every((o) => o.customer_id === customerId)) {
    return { claimed: false, already: true, order_group_id: g.id };
  }
  if (!recent(g)) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This order is too old to add to your account.");
  if (!(await isGuestGroup(container, g))) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This order already belongs to an account.");

  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({ entity: "customer", fields: ["id", "email"], filters: { id: customerId } });
  const email = String((data[0] as { email?: string } | undefined)?.email ?? "").trim().toLowerCase();
  const orders = g.orders ?? [];
  if (!email || !orders.length || orders.some((o) => String(o.email ?? "").trim().toLowerCase() !== email)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Log in with the email address you used for the order to see it in your account.");
  }

  await container.resolve(Modules.ORDER).updateOrders(orders.map((o) => ({ id: o.id, customer_id: customerId })) as never);
  const k = container.resolve(ContainerRegistrationKeys.PG_CONNECTION);
  await k("order_group").where({ id: g.id }).update({ customer_id: customerId, updated_at: k.fn.now() });
  return { claimed: true, already: false, order_group_id: g.id };
}
