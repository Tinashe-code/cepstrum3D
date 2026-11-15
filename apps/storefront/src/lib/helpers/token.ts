const decodeJwt = (token: string) => {
  try {
    // JWTs use base64url; atob works in Node and in the Edge middleware.
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload + '='.repeat((4 - (payload.length % 4)) % 4);
    const decoded = JSON.parse(decodeURIComponent(escape(atob(padded))));
    return decoded;
  } catch {
    return null;
  }
};

export const isTokenExpired = (token: string | null) => {
  if (!token) return true;

  const payload = decodeJwt(token);
  if (!payload?.exp) return true;

  return payload.exp * 1000 < Date.now();
};

/** When the token expires (ms since epoch), or null if unknown. */
export const tokenExpiresAt = (token: string | null) => {
  const payload = token ? decodeJwt(token) : null;
  return payload?.exp ? payload.exp * 1000 : null;
};
