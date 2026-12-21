'use server';

import { HttpTypes } from '@medusajs/types';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';

import medusaError from '@/lib/helpers/medusa-error';
import { parseVariantIdsFromError } from '@/lib/helpers/parse-variant-error';

import { sdk } from '../client';
import {
  getAuthHeaders,
  getCacheOptions,
  getCacheTag,
  getCartId,
  hasExpiredLogin,
  setGuestOrderGroup,
  removeCartId,
  setCartId
} from './cookies';
import { getRegion } from './regions';

const FULL_CART_FIELDS =
  '*items,*region, *items.product, *items.variant, *items.variant.options, *items.variant.options.option,' +
  '*items.thumbnail, *items.metadata, +items.total, *promotions, +shipping_methods.name, *items.offer, *items.offer.seller';

/** Just enough to add an item (region + which offers are already in the cart). ~4 DB queries instead of ~16. */
const LIGHT_CART_FIELDS = 'id,region_id,items.id,items.quantity,items.metadata';

export async function retrieveCart(cartId?: string, fields: string = FULL_CART_FIELDS) {
  const id = cartId || (await getCartId());

  if (!id) {
    return null;
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return await sdk.store.carts.$id
    .query({
      $id: id,
      fields,
      fetchOptions: { headers, cache: 'no-cache' }
    })
    .then(({ cart }) => cart)
    .catch(error => {
      console.error('Failed to retrieve cart', error);
      return null;
    });
}

export async function getOrSetCart(countryCode: string, fields?: string) {
  const region = await getRegion(countryCode);

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`);
  }

  let cart = await retrieveCart(undefined, fields);

  const headers = {
    ...(await getAuthHeaders())
  };

  if (!cart) {
    const cartResp = await sdk.store.carts.mutate({
      region_id: region.id,
      fetchOptions: { headers }
    });
    cart = cartResp.cart;

    await setCartId(cart.id);

    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag);
  }

  if (cart && cart?.region_id !== region.id) {
    await sdk.store.carts.$id.mutate({
      $id: cart.id,
      region_id: region.id,
      fetchOptions: { headers }
    });
    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag);
  }

  return cart;
}

export async function updateCart(data: HttpTypes.StoreUpdateCart) {
  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('No existing cart found, please create one before updating');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return await sdk.store.carts.$id
    .mutate({ $id: cartId, ...data, fetchOptions: { headers } })
    .then(async ({ cart }) => {
      const cartCacheTag = await getCacheTag('carts');
      await revalidateTag(cartCacheTag);
      return cart;
    })
    .catch(medusaError);
}

export async function addToCart({
  offerId,
  quantity,
  countryCode
}: {
  offerId: string;
  quantity: number;
  countryCode: string;
}) {
  if (!offerId) {
    throw new Error('Missing offer ID when adding to cart');
  }

  const cart = await getOrSetCart(countryCode, LIGHT_CART_FIELDS);

  if (!cart) {
    throw new Error('Error retrieving or creating cart');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  // Line items are offer-scoped: the same variant sold by two sellers are two
  // distinct offers and two distinct lines. Dedup by the offer stamped on
  // `metadata.offer_id` (requested by `retrieveCart`).
  const currentItem = cart.items?.find(
    item => item.metadata?.offer_id === offerId
  );

  // No revalidateTag here: the cart is never cached (retrieveCart uses
  // no-cache) and CartProvider refetches it, while revalidating would make
  // Next re-render the whole page on the server after every click — slow
  // when the database is far away.
  if (currentItem) {
    await sdk.store.carts.$id.lineItems.$lineId
      .mutate({
        $id: cart.id,
        $lineId: currentItem.id,
        quantity: currentItem.quantity + quantity,
        fetchOptions: { headers }
      })
      .catch(medusaError);
  } else {
    await (sdk.store.carts.$id.lineItems
      .mutate({
        $id: cart.id,
        offer_id: offerId,
        quantity,
        fetchOptions: { headers }
      } as never) as unknown as Promise<{ cart: HttpTypes.StoreCart }>)
      .catch(medusaError);
  }
}

export async function updateLineItem({ lineId, quantity }: { lineId: string; quantity: number }) {
  if (!lineId) {
    throw new Error('Missing lineItem ID when updating line item');
  }

  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('Missing cart ID when updating line item');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  // See addToCart for why there is no revalidateTag.
  await sdk.store.carts.$id.lineItems.$lineId
    .mutate({
      $id: cartId,
      $lineId: lineId,
      quantity,
      fetchOptions: { headers }
    })
    .catch(medusaError);
}

export async function deleteLineItem(lineId: string) {
  if (!lineId) {
    throw new Error('Missing lineItem ID when deleting line item');
  }

  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('Missing cart ID when deleting line item');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  await sdk.store.carts.$id.lineItems.$lineId
    .delete({ $id: cartId, $lineId: lineId, fetchOptions: { headers } })
    .catch(medusaError);
}

export async function setShippingMethod({
  cartId,
  shippingMethodId
}: {
  cartId: string;
  shippingMethodId: string;
}) {
  const headers = {
    ...(await getAuthHeaders())
  };

  const res = await sdk.store.carts.$id.shippingMethods
    .mutate({ $id: cartId, option_id: shippingMethodId, fetchOptions: { headers } })
    .then(data => ({ ok: true, error: null, data }))
    .catch(error => ({ ok: false, error, data: null }));

  const cartCacheTag = await getCacheTag('carts');
  revalidateTag(cartCacheTag);

  return res;
}

export async function initiatePaymentSession(
  cart: HttpTypes.StoreCart,
  data: {
    provider_id: string;
    context?: Record<string, unknown>;
  }
) {
  const headers = {
    ...(await getAuthHeaders())
  };

  try {
    let paymentCollection = cart.payment_collection;

    if (!paymentCollection) {
      const { payment_collection } = await sdk.store.paymentCollections.mutate({
        cart_id: cart.id,
        fetchOptions: { headers }
      });
      paymentCollection = payment_collection;
    }

    const resp = await sdk.store.paymentCollections.$id.paymentSessions.mutate({
      $id: paymentCollection.id,
      provider_id: data.provider_id,
      ...(data.context ? { context: data.context } : {}),
      fetchOptions: { headers }
    });

    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag);

    return resp;
  } catch (error) {
    return medusaError(error);
  }
}

export async function applyPromotions(codes: string[]) {
  const cartId = await getCartId();

  if (!cartId) {
    return { success: false, error: "No existing cart found" }
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  try {
    const { cart } = await sdk.store.carts.$id.mutate({
      $id: cartId,
      promo_codes: codes,
      fetchOptions: { headers }
    })
    const cartCacheTag = await getCacheTag("carts")
    revalidateTag(cartCacheTag)
    // @ts-ignore
    const applied = cart.promotions?.some((promotion: any) =>
      codes.includes(promotion.code)
    )
    return { success: true, applied }
  } catch (error: any) {
    const errorMessage =
      error?.response?.data?.message ||
      error?.message ||
      "Failed to apply promotion code"
    return { success: false, error: errorMessage }
  }
}

export async function removeShippingMethod(shippingMethodId: string) {
  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('No existing cart found');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return ((sdk.store.carts.$id.shippingMethods as unknown as { delete: (i: never) => unknown })
    .delete({
      $id: cartId,
      shipping_method_ids: [shippingMethodId],
      fetchOptions: { headers }
    } as never) as unknown as Promise<{ cart: HttpTypes.StoreCart }>)
    .then(async () => {
      const cartCacheTag = await getCacheTag('carts');
      revalidateTag(cartCacheTag);
    })
    .catch(medusaError);
}

export async function deletePromotionCode(promoId: string) {
  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('No existing cart found');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return ((sdk.store.carts.$id.promotions as unknown as { delete: (i: never) => unknown })
    .delete({
      $id: cartId,
      promo_codes: [promoId],
      fetchOptions: { headers }
    } as never) as unknown as Promise<{ cart: HttpTypes.StoreCart }>)
    .then(async () => {
      const cartCacheTag = await getCacheTag('carts');
      revalidateTag(cartCacheTag);
    })
    .catch(medusaError);
}

export async function setAddresses(currentState: unknown, formData: FormData) {
  try {
    if (!formData) {
      throw new Error('No form data found when setting addresses');
    }
    const cartId = getCartId();
    if (!cartId) {
      throw new Error('No existing cart found when setting addresses');
    }

    // We call customers about delivery, so a phone number is required.
    const phone = String(formData.get('shipping_address.phone') ?? '').replace(/[\s()-]/g, '');
    if (!/^\+?\d{9,15}$/.test(phone)) {
      throw new Error('Please enter a phone number we can call about your delivery, e.g. 0771 234 567.');
    }

    const data = {
      shipping_address: {
        first_name: formData.get('shipping_address.first_name'),
        last_name: formData.get('shipping_address.last_name'),
        address_1: formData.get('shipping_address.address_1'),
        address_2: '',
        company: formData.get('shipping_address.company'),
        postal_code: formData.get('shipping_address.postal_code'),
        city: formData.get('shipping_address.city'),
        country_code: formData.get('shipping_address.country_code'),
        province: formData.get('shipping_address.province'),
        phone
      },
      email: formData.get('email')
    } as any;

    // Map point from the Google address picker — the delivery price uses it.
    const lat = Number(formData.get('shipping_address.lat'));
    const lng = Number(formData.get('shipping_address.lng'));
    data.shipping_address.metadata =
      formData.get('shipping_address.lat') && Number.isFinite(lat) && Number.isFinite(lng)
        ? {
            lat,
            lng,
            place_id: formData.get('shipping_address.place_id') || undefined,
            // "gps" = the customer's phone location, "place" = picked from Google search
            location_source: formData.get('shipping_address.location_source') || undefined
          }
        : { lat: null, lng: null, place_id: null, location_source: null };

    data.billing_address = data.shipping_address;

    await updateCart(data);
    await revalidatePath('/cart');
  } catch (e: any) {
    return e.message;
  }
}

export async function placeOrder(cartId?: string) {
  const id = cartId || (await getCartId());

  if (!id) {
    throw new Error('No existing cart found when placing an order');
  }

  // Signed-in customer whose login has expired: placing the order would work,
  // but the order page needs a login, so ask them to sign in first.
  if (await hasExpiredLogin()) {
    return {
      ok: false,
      error: { message: 'Your login has expired. Please log in again, then place your order. Your cart is saved.' },
      data: null as any
    };
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  // Logged in but the cart was started as a guest: put it on the account first,
  // otherwise the order is saved to the guest and missing from "My orders".
  if ((headers as Record<string, string>).authorization) {
    await sdk.store.carts.$id.customer.mutate({ $id: id, fetchOptions: { headers } } as never).catch(() => undefined);
  }

  const res = await sdk.store.carts.$id.complete
    .mutate({ $id: id, fetchOptions: { headers } })
    .then(data => ({ ok: true, error: null, data: data as any }))
    .catch(error => ({
      ok: false,
      // Plain text only: an Error object can't be sent back to the browser from
      // a server action, and the customer got "An error occurred in the Server
      // Components render" instead of the real message.
      error: { message: String(error?.message || 'We could not place your order. Please try again.') },
      data: null as any
    }));

  const cartCacheTag = await getCacheTag('carts');
  revalidateTag(cartCacheTag);

  if (res.data?.order_group) {
    // Redirect to a path that already has the country code (/zw/...). Without it
    // the shop's middleware answers Next's internal "render the next page"
    // request with a redirect to the public address, Node drops the login
    // cookie on that hop, and the customer was shown the login page right
    // after their order went through.
    const locale = (process.env.NEXT_PUBLIC_DEFAULT_REGION || 'zw').toLowerCase();
    revalidatePath('/user/reviews');
    revalidatePath('/user/orders');
    removeCartId();
    // No account: the account order page needs a login, which made guests
    // think the order failed and order again. Show a public confirmation
    // instead and remember the order so it joins the account they create.
    if (!(headers as Record<string, string>).authorization) {
      await setGuestOrderGroup(res.data.order_group.id);
      redirect(`/${locale}/order-confirmed/${res.data.order_group.id}`);
    }
    // The completed cart splits into one order group (many per-seller orders).
    // Send the shopper to the order-group detail page, which renders every
    // child order + aggregated totals. `order_group.id` is always present;
    // `orders[0].id` is not (the complete route omits `orders` from its fields).
    redirect(`/${locale}/user/orders/${res.data.order_group.id}`);
  }

  return res;
}

export async function updateRegion(countryCode: string, currentPath: string) {
  const cartId = await getCartId();
  const region = await getRegion(countryCode);

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`);
  }

  if (cartId) {
    await updateCart({ region_id: region.id });
    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag);
  }

  const regionCacheTag = await getCacheTag('regions');
  revalidateTag(regionCacheTag);

  const productsCacheTag = await getCacheTag('products');
  revalidateTag(productsCacheTag);

  redirect(`/${countryCode}${currentPath}`);
}

export async function updateRegionWithValidation(
  countryCode: string,
  currentPath: string
): Promise<{ removedItems: string[]; newPath: string }> {
  const cartId = await getCartId();
  const region = await getRegion(countryCode);

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`);
  }

  let removedItems: string[] = [];

  if (cartId) {
    const headers = {
      ...(await getAuthHeaders())
    };

    try {
      await updateCart({ region_id: region.id });
    } catch (error: any) {
      if (!error?.message?.includes('do not have a price')) {
        throw error;
      }

      const problematicVariantIds = parseVariantIdsFromError(error.message);

      if (!problematicVariantIds.length) {
        throw new Error('Failed to parse variant IDs from error');
      }

      try {
        const { cart } = await sdk.store.carts.$id.query({
          $id: cartId,
          fields: '*items',
          fetchOptions: { headers, cache: 'no-cache' }
        });

        for (const variantId of problematicVariantIds) {
          const item = cart?.items?.find(item => item.variant_id === variantId);
          if (item) {
            try {
              await sdk.store.carts.$id.lineItems.$lineId.delete({
                $id: cart.id,
                $lineId: item.id,
                fetchOptions: { headers }
              });
              removedItems.push(item.product_title || 'Unknown product');
            } catch (deleteError) {
              // ignore individual delete failures and continue removing the rest
            }
          }
        }

        if (removedItems.length > 0) {
          await updateCart({ region_id: region.id });
        }
      } catch (fetchError) {
        throw new Error('Failed to handle incompatible cart items');
      }
    }

    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag);
  }

  const regionCacheTag = await getCacheTag('regions');
  revalidateTag(regionCacheTag);

  const productsCacheTag = await getCacheTag('products');
  revalidateTag(productsCacheTag);

  return {
    removedItems,
    newPath: `/${countryCode}${currentPath}`
  };
}

export async function listCartOptions() {
  const cartId = await getCartId();
  const headers = {
    ...(await getAuthHeaders())
  };
  const next = {
    ...(await getCacheOptions('shippingOptions'))
  };

  return await (sdk.store.shippingOptions.query({
    cart_id: cartId,
    fetchOptions: { headers, next, cache: 'force-cache' }
  } as never) as unknown as Promise<{
    shipping_options: HttpTypes.StoreCartShippingOption[];
  }>);
}

/**
 * Whether the whole cart can use pay on delivery. One ineligible item makes the
 * whole cart ineligible; the backend enforces the same rule at payment and checkout.
 */
export async function getPayOnDeliveryEligibility(
  cartId: string
): Promise<import('@/lib/helpers/pay-on-delivery').PayOnDeliveryEligibility> {
  const fallback = { eligible: false, message: null, ineligible_items: [] };
  try {
    const res = await fetch(
      `${process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000'}/store/carts/${cartId}/pay-on-delivery`,
      {
        headers: {
          'x-publishable-api-key': process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY as string,
          ...(await getAuthHeaders())
        },
        cache: 'no-store'
      }
    );
    if (!res.ok) return fallback;
    const { pay_on_delivery } = await res.json();
    return pay_on_delivery ?? fallback;
  } catch {
    return fallback;
  }
}
