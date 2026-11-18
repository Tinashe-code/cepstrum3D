/** A "next" page from the URL, only if it's a page on this shop (no other sites). */
export const safeNext = (v: unknown, fallback = '/user') => {
  const s = typeof v === 'string' ? v : Array.isArray(v) ? String(v[0] ?? '') : '';
  return s.startsWith('/') && !s.startsWith('//') && !s.includes('\\') ? s : fallback;
};
