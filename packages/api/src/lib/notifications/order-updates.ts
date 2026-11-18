import type { CreateNotificationDTO, MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { money, renderEmail, siteName, storefrontUrl, vendorPortalUrl } from "./layout";
import { emailTo, inboxCustomerId, inboxFor, sendNotifications } from "./send";
import { getDeliverySettings } from "../delivery/settings";
import { orderDeliveryEstimate, sellerDeliveryInfo } from "../delivery/timeline";

/**
 * Order emails + in-store messages.
 *
 * Customer (email + Account → Notifications):
 *   received   – once per checkout (order group), listing every vendor's part
 *   packed / shipped / delivered – per vendor order (vendor fulfils it)
 *   canceled   – per vendor order
 * Vendor (email to the store's email address):
 *   new order  – their part of a checkout
 *   canceled   – when an order of theirs is cancelled (by the customer or the platform)
 *
 * Wording lives in the build… functions below.
 */

export type OrderStage = "packed" | "shipped" | "delivered";

type Item = { title: string; metadata?: Record<string, unknown> | null; quantity?: number; detail?: { quantity?: number }; variant_title?: string | null; unit_price?: number };
type OrderRow = {
  id: string;
  display_id: number;
  created_at?: string | Date;
  email?: string | null;
  customer_id?: string | null;
  currency_code?: string;
  total?: number;
  item_total?: number;
  shipping_total?: number;
  discount_total?: number;
  metadata?: Record<string, unknown> | null;
  seller?: { id?: string; name?: string; email?: string | null } | null;
  order_group?: { id: string; display_id?: number } | null;
  items?: Item[];
  shipping_methods?: { name?: string | null; amount?: number }[];
  shipping_address?: {
    first_name?: string | null;
    last_name?: string | null;
    address_1?: string | null;
    city?: string | null;
    phone?: string | null;
    metadata?: Record<string, unknown> | null;
  } | null;
  fulfillments?: { id: string; labels?: { tracking_number?: string; tracking_url?: string }[] }[];
};

const ORDER_FIELDS = [
  "id",
  "display_id",
  "created_at",
  "email",
  "customer_id",
  "currency_code",
  "total",
  "item_total",
  "shipping_total",
  "discount_total",
  "metadata",
  "seller.id",
  "seller.name",
  "seller.email",
  "order_group.id",
  "order_group.display_id",
  "items.title",
  "items.quantity",
  "items.detail.quantity",
  "items.variant_title",
  "items.unit_price",
  "items.metadata",
  "shipping_methods.name",
  "shipping_methods.amount",
  "shipping_address.first_name",
  "shipping_address.last_name",
  "shipping_address.address_1",
  "shipping_address.city",
  "shipping_address.metadata",
  "shipping_address.phone",
  "fulfillments.id",
  "fulfillments.labels.tracking_number",
  "fulfillments.labels.tracking_url",
];

async function loadOrder(container: MedusaContainer, id: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({ entity: "order", fields: ORDER_FIELDS, filters: { id } });
  return data[0] as unknown as OrderRow | undefined;
}

const qty = (i: Item) => Number(i.quantity ?? i.detail?.quantity ?? 0);
const itemRows = (o: OrderRow) =>
  (o.items ?? []).map((i) => ({
    label: `${qty(i)} × ${i.title}${i.variant_title ? ` (${i.variant_title})` : ""}`,
    value: money(Number(i.unit_price ?? 0) * qty(i), o.currency_code),
  }));
const isPickup = (o: OrderRow) => (o.shipping_methods ?? []).some((m) => /collect/i.test(m.name ?? ""));
const deliveryLabel = (o: OrderRow) =>
  isPickup(o) ? "Collect from vendor" : (o.shipping_methods ?? []).map((m) => m.name).filter(Boolean).join(", ") || "Delivery";
const customerOrderLink = (o: OrderRow) =>
  o.order_group?.id ? `${storefrontUrl()}/user/orders/${o.order_group.id}` : `${storefrontUrl()}/user/orders`;
/** Google Maps link to the customer's map point from checkout, if they shared one. */
const customerMapUrl = (o: OrderRow) => {
  const m = o.shipping_address?.metadata ?? {};
  const lat = Number(m.lat);
  const lng = Number(m.lng);
  return m.lat != null && Number.isFinite(lat) && Number.isFinite(lng) ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null;
};
const customerName = (o: OrderRow) =>
  [o.shipping_address?.first_name, o.shipping_address?.last_name].filter(Boolean).join(" ") || o.email || "A customer";

/** "Estimated delivery: Wed 18 Nov (3 working days, by bus to Gweru)", or "" for collection / unknown. */
async function etaText(container: MedusaContainer, o: OrderRow) {
  if (isPickup(o)) return "";
  try {
    const e = await orderDeliveryEstimate(container, o as never, getDeliverySettings());
    if (!e) return "";
    const how = e.same_city ? "" : `, by bus${o.shipping_address?.city ? ` to ${o.shipping_address.city}` : ""}; bus fare paid to the bus company`;
    return `Estimated delivery: ${e.label} (${e.days_label.toLowerCase()}${how})`;
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------- customer: packed / shipped / delivered

export function buildOrderMessage(order: OrderRow, stage: OrderStage, fulfillmentId?: string) {
  const seller = order.seller?.name || "The vendor";
  const no = `#${order.display_id}`;
  const pickup = isPickup(order);
  const labels = (order.fulfillments ?? []).find((f) => f.id === fulfillmentId)?.labels ?? [];
  const tracking = labels.filter((l) => l.tracking_number);

  const copy = {
    packed: {
      title: pickup ? `Order ${no} is ready for collection` : `Order ${no} is being prepared`,
      body: pickup
        ? `${seller} has packed your order. You can collect it from them.`
        : `${seller} has packed your order and will send it soon.`,
    },
    shipped: {
      title: `Order ${no} is on its way`,
      body: `${seller} has sent your order.${tracking.length ? ` Tracking: ${tracking.map((t) => t.tracking_number).join(", ")}.` : ""}`,
    },
    delivered: {
      title: `Order ${no} has been delivered`,
      body: `${seller} marked your order as delivered. Thanks for shopping with ${siteName()}!`,
    },
  }[stage];

  const link = customerOrderLink(order);
  const email = renderEmail({
    heading: copy.title,
    intro: copy.body,
    rows: itemRows(order),
    extraHtml: tracking
      .filter((t) => t.tracking_url)
      .map((t) => `<p style="margin:12px 0 0"><a href="${t.tracking_url}" style="color:#ea580c">Track parcel ${t.tracking_number}</a></p>`)
      .join(""),
    button: { text: "View your order", url: link },
    footer: `You're receiving this because you placed order ${no} on ${siteName()}.`,
  });
  return { ...copy, link, subject: copy.title, ...email };
}

export async function notifyOrderUpdate(
  container: MedusaContainer,
  { orderId, stage, fulfillmentId }: { orderId: string; stage: OrderStage; fulfillmentId?: string }
) {
  const order = await loadOrder(container, orderId);
  if (!order) return [];
  const msg = buildOrderMessage(order, stage, fulfillmentId);
  const template = `order-${stage}`;
  const resource = { id: order.id, type: "order" };
  const list: CreateNotificationDTO[] = [];
  if (order.email) list.push(emailTo(order.email, template, msg, resource, order.customer_id));
  const inbox = await inboxCustomerId(container, order.email, order.customer_id);
  if (inbox) list.push(inboxFor(inbox, template, { title: msg.title, body: msg.body, link: msg.link, stage, order_display_id: order.display_id }, resource));
  return sendNotifications(container, list, `Order ${order.display_id} ${stage}`);
}

// ---------------------------------------------------------------- customer: order received (whole checkout)

export async function notifyOrderGroupReceived(container: MedusaContainer, groupId: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({
    entity: "order_group",
    fields: ["id", "display_id", "total", "orders.id"],
    filters: { id: groupId },
  });
  const group = data[0] as unknown as { id: string; display_id: number; total?: number; orders?: { id: string }[] } | undefined;
  if (!group?.orders?.length) return [];
  const orders = (await Promise.all(group.orders.map((o) => loadOrder(container, o.id)))).filter(Boolean) as OrderRow[];
  const first = orders[0];
  if (!first) return [];

  const currency = first.currency_code ?? "usd";
  const no = `#${group.display_id}`;
  const title = `We've received your order ${no}`;
  const vendors = orders.map((o) => o.seller?.name).filter(Boolean);
  const intro =
    orders.length > 1
      ? `Thank you! Your order goes to ${orders.length} vendors (${vendors.join(", ")}). Each one packs and sends their part, and we'll email you at every step.`
      : `Thank you! ${vendors[0] ?? "The vendor"} will prepare your order, and we'll email you when it's packed and on its way.`;

  const etas = await Promise.all(orders.map((o) => etaText(container, o)));
  const rows = orders.flatMap((o, i) => [
    { label: `${o.seller?.name ?? "Vendor"} — order #${o.display_id} · ${deliveryLabel(o)}`, value: "", strong: true },
    ...(etas[i] ? [{ label: etas[i], value: "" }] : []),
    ...itemRows(o),
  ]);
  const delivery = orders.reduce((s, o) => s + Number(o.shipping_total ?? 0), 0);
  const discount = orders.reduce((s, o) => s + Number(o.discount_total ?? 0), 0);
  const total = Number(group.total ?? orders.reduce((s, o) => s + Number(o.total ?? 0), 0));
  const totals = [
    ...(discount ? [{ label: "Discount", value: `−${money(discount, currency)}` }] : []),
    { label: "Delivery", value: delivery ? money(delivery, currency) : "Free" },
    { label: "Total", value: money(total, currency), strong: true },
  ];
  const link = `${storefrontUrl()}/user/orders/${group.id}`;
  const email = renderEmail({
    heading: title,
    intro,
    rows,
    totals,
    paragraphs: etas.some(Boolean) ? ["Delivery dates are estimates in working days (weekends don't count)."] : [],
    button: { text: "View your order", url: link },
    footer: `You're receiving this because you placed order ${no} on ${siteName()}.`,
  });

  const resource = { id: group.id, type: "order_group" };
  const list: CreateNotificationDTO[] = [];
  if (first.email) list.push(emailTo(first.email, "order-received", { subject: title, ...email }, resource, first.customer_id));
  const inbox = await inboxCustomerId(container, first.email, first.customer_id);
  if (inbox) {
    list.push(
      inboxFor(inbox, "order-received", { title, body: intro, link, stage: "received", order_display_id: group.display_id }, resource)
    );
  }
  return sendNotifications(container, list, `Order group ${group.display_id} received`);
}

// ---------------------------------------------------------------- vendor: new order

export async function notifyVendorNewOrder(container: MedusaContainer, orderId: string) {
  const o = await loadOrder(container, orderId);
  if (!o?.seller?.email) return [];
  const no = `#${o.display_id}`;
  const title = `New order ${no} — ${money(o.total, o.currency_code)}`;
  const a = o.shipping_address;
  const eta = await etaText(container, o);
  const email = renderEmail({
    heading: `New order ${no}`,
    intro: `${customerName(o)} ordered from ${o.seller.name}. Please pack it and mark it as fulfilled in the vendor portal.`,
    paragraphs: [
      `Delivery: ${deliveryLabel(o)}${isPickup(o) ? "" : a ? ` to ${[a.address_1, a.city].filter(Boolean).join(", ")}` : ""}.`,
      `Customer: ${customerName(o)}${a?.phone ? ` · ${a.phone}` : ""}${o.email ? ` · ${o.email}` : ""}`,
      ...(eta ? [`${eta.replace("Estimated delivery", "The customer was told to expect it")}.`] : []),
    ],
    rows: itemRows(o),
    extraHtml:
      !isPickup(o) && customerMapUrl(o)
        ? `<p style="margin:12px 0 0"><a href="${customerMapUrl(o)}" style="color:#ea580c">Customer's location on Google Maps</a>${
            o.shipping_address?.metadata?.location_source === "gps" ? " (shared from their phone)" : ""
          }</p>`
        : "",
    totals: [
      { label: "Delivery", value: Number(o.shipping_total ?? 0) ? money(o.shipping_total, o.currency_code) : "Free" },
      ...(Number(o.discount_total ?? 0) ? [{ label: "Discount", value: `−${money(o.discount_total, o.currency_code)}` }] : []),
      { label: "Order total", value: money(o.total, o.currency_code), strong: true },
    ],
    button: { text: "Open the order", url: `${vendorPortalUrl()}/orders/${o.id}` },
    footer: `${siteName()} — you're receiving this as the store contact for ${o.seller.name}.`,
  });
  return sendNotifications(
    container,
    [emailTo(o.seller.email, "vendor-new-order", { subject: title, ...email }, { id: o.id, type: "order" })],
    `Vendor email for order ${o.display_id}`
  );
}

// ---------------------------------------------------------------- cancelled (customer + vendor)

export async function notifyOrderCanceled(container: MedusaContainer, orderId: string) {
  const o = await loadOrder(container, orderId);
  if (!o) return [];
  const no = `#${o.display_id}`;
  const byCustomer = (o.metadata ?? {}).canceled_by === "customer";
  const notCollected = (o.metadata ?? {}).canceled_by === "not_collected";
  const resource = { id: o.id, type: "order" };
  const list: CreateNotificationDTO[] = [];

  // customer
  const cTitle = `Order ${no} has been cancelled`;
  const cBody = byCustomer
    ? `As you asked, your order from ${o.seller?.name ?? "the vendor"} has been cancelled.`
    : notCollected
    ? `Your order from ${o.seller?.name ?? "the vendor"} wasn't collected within ${pickupHours()} hours, so it has been cancelled and the items released for other customers. You're welcome to order again.`
    : `Your order from ${o.seller?.name ?? "the vendor"} has been cancelled. If you didn't expect this, reply to this email or contact us.`;
  const cEmail = renderEmail({
    heading: cTitle,
    intro: cBody,
    rows: itemRows(o),
    button: { text: "View your orders", url: `${storefrontUrl()}/user/orders` },
    footer: `You're receiving this because you placed order ${no} on ${siteName()}.`,
  });
  if (o.email) list.push(emailTo(o.email, "order-canceled", { subject: cTitle, ...cEmail }, resource, o.customer_id));
  const inbox = await inboxCustomerId(container, o.email, o.customer_id);
  if (inbox) list.push(inboxFor(inbox, "order-canceled", { title: cTitle, body: cBody, link: customerOrderLink(o), stage: "canceled" }, resource));

  // vendor
  if (o.seller?.email) {
    const vTitle = `Order ${no} was cancelled${byCustomer ? " by the customer" : notCollected ? ": not collected" : ""}`;
    const vEmail = renderEmail({
      heading: vTitle,
      intro: byCustomer
        ? `${customerName(o)} cancelled order ${no}. Please don't send it. Reserved stock has been released.`
        : notCollected
        ? `${customerName(o)} didn't collect order ${no} within ${pickupHours()} hours, so it was cancelled automatically. The stock (and any sale quantity) is available to other customers again.`
        : `Order ${no} was cancelled. Please don't send it. Reserved stock has been released.`,
      rows: itemRows(o),
      button: { text: "Open the order", url: `${vendorPortalUrl()}/orders/${o.id}` },
      footer: `${siteName()} — you're receiving this as the store contact for ${o.seller.name}.`,
    });
    list.push(emailTo(o.seller.email, "vendor-order-canceled", { subject: vTitle, ...vEmail }, resource));
  }
  return sendNotifications(container, list, `Order ${o.display_id} cancelled`);
}

// ---------------------------------------------------------------- collection orders: reminders

/** Hours a "collect from vendor" order is kept before it's cancelled (PICKUP_EXPIRE_HOURS, default 48). */
export const pickupHours = () => Math.max(1, Number(process.env.PICKUP_EXPIRE_HOURS || 48));

/** "Collect by Thu 19 Nov, 14:30" (Harare time). */
export const harareDeadline = (d: Date) => {
  const h = new Date(d.getTime() + 2 * 3600_000);
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][h.getUTCDay()];
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][h.getUTCMonth()];
  return `${day} ${h.getUTCDate()} ${mon}, ${String(h.getUTCHours()).padStart(2, "0")}:${String(h.getUTCMinutes()).padStart(2, "0")}`;
};

/** Email + in-store message: "please collect your order by …, or it will be cancelled". */
export async function notifyPickupReminder(container: MedusaContainer, orderId: string, deadline: Date, final: boolean) {
  const o = await loadOrder(container, orderId);
  if (!o?.email) return [];
  const no = `#${o.display_id}`;
  const by = harareDeadline(deadline);
  const sellerName = o.seller?.name ?? "the vendor";
  const info = o.seller?.id ? (await sellerDeliveryInfo(container, [o.seller.id]).catch(() => ({}) as never))[o.seller.id] : undefined;
  const where = [info?.address?.address_1, info?.address?.city].filter(Boolean).join(", ");
  const lat = Number((info?.address?.metadata as Record<string, unknown> | undefined)?.lat);
  const lng = Number((info?.address?.metadata as Record<string, unknown> | undefined)?.lng);
  const map = Number.isFinite(lat) && Number.isFinite(lng) && (info?.address?.metadata as any)?.lat != null
    ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
    : null;

  const title = final ? `Last reminder: collect order ${no} by ${by}` : `Please collect order ${no} by ${by}`;
  const body = final
    ? `Your order from ${sellerName} is still waiting for you. If it isn't collected by ${by}, it will be cancelled and the items released to other customers.`
    : `Your order from ${sellerName} is waiting for collection. Please collect it by ${by}. Orders not collected within ${pickupHours()} hours are cancelled automatically.`;
  const email = renderEmail({
    heading: title,
    intro: body,
    paragraphs: [
      where ? `Collect from: ${sellerName}, ${where}.` : `Collect from: ${sellerName}.`,
      "Can't make it? Reply to this email or contact the vendor so they know.",
    ],
    rows: itemRows(o),
    extraHtml: map ? `<p style="margin:12px 0 0"><a href="${map}" style="color:#ea580c">Directions on Google Maps</a></p>` : "",
    button: { text: "View your order", url: customerOrderLink(o) },
    footer: `You're receiving this because you placed order ${no} on ${siteName()} for collection.`,
  });
  const resource = { id: o.id, type: "order" };
  const list: CreateNotificationDTO[] = [emailTo(o.email, "order-pickup-reminder", { subject: title, ...email }, resource, o.customer_id)];
  const inbox = await inboxCustomerId(container, o.email, o.customer_id);
  if (inbox) list.push(inboxFor(inbox, "order-pickup-reminder", { title, body, link: customerOrderLink(o), stage: "reminder" }, resource));
  return sendNotifications(container, list, `Order ${o.display_id} collection reminder`);
}
