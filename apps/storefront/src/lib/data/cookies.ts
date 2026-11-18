import 'server-only';
import { cookies as nextCookies } from 'next/headers';

import { isTokenExpired, tokenExpiresAt } from '@/lib/helpers/token';

export const getAuthHeaders = async (): Promise<
  { authorization: string } | {}
> => {
  const cookies = await nextCookies();
  const token = cookies.get('_medusa_jwt')?.value;

  // An expired login counts as signed out, so the shop never looks signed in
  // when the backend would no longer accept the token.
  if (!token || isTokenExpired(token)) {
    return {};
  }

  return { authorization: `Bearer ${token}` };
};

export const getCacheTag = async (
  tag: string
): Promise<string> => {
  try {
    const cookies = await nextCookies();
    const cacheId = cookies.get('_medusa_cache_id')?.value;

    if (!cacheId) {
      return '';
    }

    return `${tag}-${cacheId}`;
  } catch (error) {
    return '';
  }
};

export const getCacheOptions = async (
  tag: string
): Promise<{ tags: string[] } | {}> => {
  if (typeof window !== 'undefined') {
    return {};
  }

  const cacheTag = await getCacheTag(tag);

  if (!cacheTag) {
    return {};
  }

  return { tags: [`${cacheTag}`] };
};

export const setAuthToken = async (token: string) => {
  const cookies = await nextCookies();
  // The cookie ends when the token does (fallback 7 days).
  const exp = tokenExpiresAt(token);
  const maxAge = exp ? Math.max(60, Math.floor((exp - Date.now()) / 1000)) : 60 * 60 * 24 * 7;
  cookies.set('_medusa_jwt', token, {
    maxAge,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
};

export const removeAuthToken = async () => {
  const cookies = await nextCookies();
  cookies.set('_medusa_jwt', '', {
    maxAge: -1,
  });
};

export const getCartId = async () => {
  const cookies = await nextCookies();
  return cookies.get('_medusa_cart_id')?.value;
};

export const setCartId = async (cartId: string) => {
  const cookies = await nextCookies();
  cookies.set('_medusa_cart_id', cartId, {
    maxAge: 60 * 60 * 24 * 7,
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
  });
};

/** A login cookie is present but the login has expired. */
export const hasExpiredLogin = async () => {
  const cookies = await nextCookies();
  const token = cookies.get('_medusa_jwt')?.value;
  return !!token && isTokenExpired(token);
};

/** Order placed without an account: remembered so it can be added to the account they create or log in to. */
export const setGuestOrderGroup = async (id: string) => {
  const cookies = await nextCookies();
  cookies.set('_guest_order_group', id, {
    maxAge: 60 * 60 * 24 * 30,
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production'
  });
};

export const getGuestOrderGroup = async () => (await nextCookies()).get('_guest_order_group')?.value ?? null;

export const removeGuestOrderGroup = async () => {
  const cookies = await nextCookies();
  cookies.set('_guest_order_group', '', { maxAge: -1 });
};

export const removeCartId = async () => {
  const cookies = await nextCookies();
  cookies.set('_medusa_cart_id', '', {
    maxAge: -1,
  });
};
