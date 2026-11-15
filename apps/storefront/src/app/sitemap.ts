import type { MetadataRoute } from 'next';

import { infoPages } from '@/data/infoPages';

/**
 * /sitemap.xml for Google Search Console: home, info pages, categories, brand
 * pages (collections), vendor stores and every published product. Rebuilt at
 * most once an hour.
 */
export const revalidate = 3600;

const BACKEND = process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000';
const KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || '';
const BASE = (process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const LOCALE = process.env.NEXT_PUBLIC_DEFAULT_REGION || 'zw';
const PAGE = 200;

type Row = { handle?: string | null; updated_at?: string | null };

/** Every row of a store list endpoint, page by page (stops at 20,000). */
async function all(path: string, key: string, fields: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let offset = 0; offset < 20000; offset += PAGE) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`${BACKEND}${path}${sep}limit=${PAGE}&offset=${offset}&fields=${fields}`, {
      headers: { 'x-publishable-api-key': KEY },
      next: { revalidate: 3600 }
    }).catch(() => null);
    if (!res?.ok) break;
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const rows = (json[key] as Row[] | undefined) ?? [];
    out.push(...rows);
    const count = Number(json.count ?? 0);
    if (rows.length < PAGE || (count && offset + PAGE >= count)) break;
  }
  return out;
}

const url = (path: string) => `${BASE}/${LOCALE}${path}`;
const when = (d?: string | null) => (d ? new Date(d) : undefined);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, collections, sellers] = await Promise.all([
    all('/store/products', 'products', 'handle,updated_at'),
    all('/store/product-categories', 'product_categories', 'handle,updated_at'),
    all('/store/collections', 'collections', 'handle,updated_at'),
    all('/store/sellers', 'sellers', 'handle,updated_at')
  ]);

  const entries: MetadataRoute.Sitemap = [
    { url: url(''), changeFrequency: 'daily', priority: 1 },
    { url: url('/categories'), changeFrequency: 'daily', priority: 0.9 },
    { url: url('/sellers'), changeFrequency: 'weekly', priority: 0.5 },
    ...Object.keys(infoPages).map((slug) => ({ url: url(`/info/${slug}`), changeFrequency: 'monthly' as const, priority: 0.3 }))
  ];

  const add = (rows: Row[], prefix: string, priority: number, changeFrequency: 'daily' | 'weekly') => {
    const seen = new Set<string>();
    for (const r of rows) {
      if (!r.handle || seen.has(r.handle)) continue;
      seen.add(r.handle);
      entries.push({ url: url(`${prefix}/${encodeURIComponent(r.handle)}`), lastModified: when(r.updated_at), changeFrequency, priority });
    }
  };
  add(categories, '/categories', 0.8, 'daily');
  add(collections, '/collections', 0.7, 'weekly');
  add(products, '/products', 0.8, 'daily');
  add(sellers, '/sellers', 0.5, 'weekly');

  return entries;
}
