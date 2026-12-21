'use server';

import { HttpTypes } from '@medusajs/types';

import { sortProducts } from '@/lib/helpers/sort-products';
import { SortOptions } from '@/types/product';

import { sdk } from '../client';
import { getAuthHeaders } from './cookies';
import { CACHE_TAGS, getGlobalCacheOptions } from './cache-tags';
import { getRegion, retrieveRegion } from './regions';
import { withRatings } from './reviews';

const PRODUCT_LIST_FIELDS =
  '*variants.calculated_price,+variants.inventory_quantity,*variants.options,+variants.thumbnail,*variants.images,*categories,*categories.parent_category';

export type SearchFacetBucket = { value: string; count: number };

/**
 * Storefront filter facets. `attributes` is keyed by the global product
 * attribute handle (e.g. `size`, `color`, `condition`); each entry is the list
 * of selectable values. Backed by `GET /store/product-attributes`.
 */
export type SearchFacets = {
  attributes: Record<string, SearchFacetBucket[]>;
};

type StoreProductAttribute = {
  handle: string;
  name: string;
  is_variant_axis: boolean;
  values?: { name: string; rank?: number }[];
};

export const getSearchFacets = async (): Promise<SearchFacets> => {
  const { product_attributes } = await (
    sdk.store.productAttributes.query({
      is_filterable: true,
      limit: 100,
      fields: 'handle,name,is_variant_axis,values.name,values.rank',
      fetchOptions: { next: { revalidate: 300 } },
    } as never) as unknown as Promise<{
      product_attributes: StoreProductAttribute[];
    }>
  ).catch(() => ({ product_attributes: [] as StoreProductAttribute[] }));

  const attributes: Record<string, SearchFacetBucket[]> = {};
  for (const attribute of product_attributes) {
    attributes[attribute.handle] = (attribute.values ?? [])
      .slice()
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
      .map((value) => ({
        value: value.name,
        count: 1,
      }));
  }

  return { attributes };
};

/**
 * Products in Mercur are master products from a single shared catalog — they are
 * not owned by a seller. Seller-scoped listings and per-seller price/inventory
 * come from offers, not from a product→seller relation; use `lib/data/offers.ts`.
 */
export const listProducts = async ({
  pageParam = 1,
  queryParams,
  countryCode,
  regionId,
  category_id,
  collection_id,
}: {
  pageParam?: number;
  queryParams?: HttpTypes.FindParams &
    HttpTypes.StoreProductParams & { handle?: string[] };
  category_id?: string | string[];
  collection_id?: string;
  countryCode?: string;
  regionId?: string;
}): Promise<{
  response: { products: HttpTypes.StoreProduct[]; count: number };
  nextPage: number | null;
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductParams;
}> => {
  if (!countryCode && !regionId) {
    throw new Error('Country code or region ID is required');
  }

  const limit = queryParams?.limit || 12;
  const _pageParam = Math.max(pageParam, 1);
  const offset = (_pageParam - 1) * limit;

  const region = countryCode
    ? await getRegion(countryCode)
    : await retrieveRegion(regionId!);

  if (!region) {
    return { response: { products: [], count: 0 }, nextPage: null };
  }

  return (
    sdk.store.products.query({
      category_id,
      collection_id,
      limit,
      offset,
      region_id: region.id,
      fields: PRODUCT_LIST_FIELDS,
      ...queryParams,
      fetchOptions: {
        headers: { ...(await getAuthHeaders()) },
        cache: 'force-cache',
        next: getGlobalCacheOptions(CACHE_TAGS.products),
      },
    } as never) as unknown as Promise<{ products: HttpTypes.StoreProduct[]; count: number }>
  )
    .then(async ({ products, count }) => {
      const nextPage = count > offset + limit ? pageParam + 1 : null;

      return {
        // Star ratings for product cards
        response: { products: await withRatings(products), count },
        nextPage,
        queryParams,
      };
    })
    .catch(() => ({
      response: { products: [], count: 0 },
      nextPage: null,
      queryParams,
    }));
};

export const listProductsWithSort = async ({
  page = 1,
  queryParams,
  sortBy = 'created_at',
  countryCode,
  category_id,
  collection_id,
}: {
  page?: number;
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductParams;
  sortBy?: SortOptions;
  countryCode: string;
  category_id?: string | string[];
  collection_id?: string;
}): Promise<{
  response: { products: HttpTypes.StoreProduct[]; count: number };
  nextPage: number | null;
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductParams;
}> => {
  const limit = queryParams?.limit || 12;

  const {
    response: { products, count },
  } = await listProducts({
    pageParam: 0,
    queryParams: { ...queryParams, limit: 100 },
    category_id,
    collection_id,
    countryCode,
  });

  const pricedProducts = products.filter(prod =>
    prod.variants?.some(variant => variant.calculated_price !== null)
  );

  const sortedProducts = sortProducts(pricedProducts, sortBy);

  const pageParam = (page - 1) * limit;
  const nextPage = count > pageParam + limit ? pageParam + limit : null;
  const paginatedProducts = sortedProducts.slice(pageParam, pageParam + limit);

  return {
    response: { products: paginatedProducts, count },
    nextPage,
    queryParams,
  };
};

export const getProductByHandle = async (handle: string, regionId: string) => {
  const next = getGlobalCacheOptions(
    CACHE_TAGS.products,
    CACHE_TAGS.product(handle)
  );

  return (
    sdk.store.products.query({
      handle,
      region_id: regionId,
      fields: PRODUCT_LIST_FIELDS,
      fetchOptions: {
        headers: { ...(await getAuthHeaders()) },
        cache: 'force-cache',
        next,
      },
    } as never) as unknown as Promise<{ products: HttpTypes.StoreProduct[] }>
  ).then(({ products }) => products[0]);
};

/**
 * Price sorts are applied client-side because `/store/products` can only order
 * by product columns.
 */
type CategoryNode = { id: string; handle: string; name: string; rank?: number | null; parent_category_id: string | null };

/** Every category, flat (cached 5 minutes). */
const allCategoriesFlat = async (): Promise<CategoryNode[]> =>
  (sdk.store.productCategories.query({
    fields: 'id,handle,name,rank,parent_category_id',
    limit: 500,
    fetchOptions: { next: { revalidate: 300 } },
  } as never) as unknown as Promise<{ product_categories: CategoryNode[] }>)
    .then((r) => r.product_categories)
    .catch(() => []);

const subtreeIds = (all: CategoryNode[], id: string): string[] => {
  const out = [id];
  for (const c of all) if (c.parent_category_id === id) out.push(...subtreeIds(all, c.id));
  return out;
};

/** A category handle → its id plus every sub-category id (products are filed in the deepest one). */
export const categoryIdsForHandle = async (handle: string): Promise<string[] | undefined> => {
  const all = await allCategoriesFlat();
  const cat = all.find((c) => c.handle === handle);
  return cat ? subtreeIds(all, cat.id) : undefined;
};

export type CategoryRefinement = {
  current: { handle: string; name: string } | null;
  options: { handle: string; name: string; count: number }[];
};

/**
 * "Refine by Category" list: the sub-categories of `scopeHandle` (or the main
 * categories when there is none), each with how many products match the other
 * filters on the page. Categories with no matching products are left out.
 */
export const getCategoryRefinements = async ({
  countryCode,
  scopeHandle,
  collection_id,
  seller_id,
  query,
  attributes,
}: {
  countryCode: string;
  scopeHandle?: string;
  collection_id?: string | string[];
  seller_id?: string | string[];
  query?: string;
  attributes?: Record<string, string | string[]>;
}): Promise<CategoryRefinement> => {
  const all = await allCategoriesFlat();
  const region = await getRegion(countryCode);
  if (!all.length || !region?.id) return { current: null, options: [] };

  const byRank = (a: CategoryNode, b: CategoryNode) => (a.rank ?? 0) - (b.rank ?? 0);
  const childrenOf = (id: string | null) => all.filter((c) => c.parent_category_id === id).sort(byRank);

  const current = scopeHandle ? all.find((c) => c.handle === scopeHandle) ?? null : null;
  let candidates: CategoryNode[];
  if (current) {
    candidates = childrenOf(current.id);
  } else {
    // Main categories: children of the top level, or the top level itself if it is flat.
    const roots = childrenOf(null);
    const mains = roots.flatMap((r) => childrenOf(r.id));
    candidates = mains.length ? mains : roots;
  }

  const hasAttributeFilters = attributes && Object.keys(attributes).length > 0;
  const counted = await Promise.all(
    candidates.map(async (c) => {
      const { count } = await (sdk.store.products.query({
        q: query || undefined,
        region_id: region.id,
        category_id: subtreeIds(all, c.id),
        collection_id,
        seller_id,
        attributes: hasAttributeFilters ? attributes : undefined,
        limit: 1,
        fields: 'id',
        fetchOptions: { next: { revalidate: 120 } },
      } as never) as unknown as Promise<{ count: number }>).catch(() => ({ count: 0 }));
      return { handle: c.handle, name: c.name, count };
    })
  );

  return {
    current: current ? { handle: current.handle, name: current.name } : null,
    options: counted.filter((o) => o.count > 0).sort((a, b) => b.count - a.count),
  };
};

export const searchProducts = async ({
  query,
  countryCode,
  regionId,
  category_id,
  collection_id,
  seller_id,
  attributes,
  page = 1,
  limit = 12,
  sortBy,
  shuffleSeed,
}: {
  query?: string;
  countryCode?: string;
  regionId?: string;
  category_id?: string | string[];
  collection_id?: string | string[];
  seller_id?: string | string[];
  attributes?: Record<string, string | string[]>;
  page?: number;
  limit?: number;
  sortBy?: SortOptions;
  /** Random order (same seed = same order, so pages don't repeat products). Ignored with a sort or a search text. */
  shuffleSeed?: number;
}): Promise<{
  products: HttpTypes.StoreProduct[];
  count: number;
  nextPage: number | null;
}> => {
  const region = countryCode ? await getRegion(countryCode) : { id: regionId };

  if (!region?.id) {
    return { products: [], count: 0, nextPage: null };
  }

  const offset = Math.max(page - 1, 0) * limit;

  if (shuffleSeed !== undefined && !sortBy && !query) {
    return shuffledProducts({ regionId: region.id, category_id, collection_id, seller_id, attributes, offset, limit, page, seed: shuffleSeed });
  }
  const order = !sortBy || sortBy === 'created_at' ? '-created_at' : undefined;

  const hasAttributeFilters =
    attributes && Object.keys(attributes).length > 0;

  const { products, count } = await (sdk.store.products.query({
    q: query || undefined,
    region_id: region.id,
    category_id,
    collection_id,
    seller_id,
    attributes: hasAttributeFilters ? attributes : undefined,
    order,
    limit,
    offset,
    fields: PRODUCT_LIST_FIELDS,
    fetchOptions: { headers: { ...(await getAuthHeaders()) }, cache: 'no-cache' },
  } as never) as unknown as Promise<{
    products: HttpTypes.StoreProduct[];
    count: number;
  }>).catch(() => ({
    products: [] as HttpTypes.StoreProduct[],
    count: 0,
  }));

  const ordered =
    sortBy === 'price_asc' || sortBy === 'price_desc'
      ? sortProducts(products, sortBy)
      : products;

  const nextPage = count > offset + limit ? page + 1 : null;

  return { products: await withRatings(ordered), count, nextPage };
};

/** Seeded shuffle (mulberry32 + Fisher–Yates): the same seed always gives the same order. */
const seededShuffle = <T,>(list: T[], seed: number) => {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/**
 * All products in random order: fetch every matching product id (cheap), shuffle
 * them with the visitor's seed, then load the full details for this page only.
 */
async function shuffledProducts({
  regionId,
  category_id,
  collection_id,
  seller_id,
  attributes,
  offset,
  limit,
  page,
  seed,
}: {
  regionId: string;
  category_id?: string | string[];
  collection_id?: string | string[];
  seller_id?: string | string[];
  attributes?: Record<string, string | string[]>;
  offset: number;
  limit: number;
  page: number;
  seed: number;
}) {
  const filters = {
    region_id: regionId,
    category_id,
    collection_id,
    seller_id,
    attributes: attributes && Object.keys(attributes).length ? attributes : undefined,
  };
  const headers = { ...(await getAuthHeaders()) };
  const ids = await (sdk.store.products.query({
    ...filters,
    fields: 'id',
    limit: 2000,
    fetchOptions: { headers, cache: 'no-cache' },
  } as never) as unknown as Promise<{ products: { id: string }[]; count: number }>)
    .then(({ products }) => products.map((p) => p.id))
    .catch(() => [] as string[]);

  const pageIds = seededShuffle(ids, seed).slice(offset, offset + limit);
  if (!pageIds.length) return { products: [] as HttpTypes.StoreProduct[], count: ids.length, nextPage: null };

  const { products } = await (sdk.store.products.query({
    id: pageIds,
    region_id: regionId,
    limit: pageIds.length,
    fields: PRODUCT_LIST_FIELDS,
    fetchOptions: { headers, cache: 'no-cache' },
  } as never) as unknown as Promise<{ products: HttpTypes.StoreProduct[] }>).catch(() => ({
    products: [] as HttpTypes.StoreProduct[],
  }));
  const byId = new Map(products.map((p) => [p.id, p]));
  const ordered = pageIds.map((id) => byId.get(id)).filter(Boolean) as HttpTypes.StoreProduct[];

  return {
    products: await withRatings(ordered),
    count: ids.length,
    nextPage: ids.length > offset + limit ? page + 1 : null,
  };
}

/**
 * "Similar items" for a product page: other products in the same category
 * (newest first), excluding the product itself. When the category is small
 * (fewer than 4 others) it widens to the parent category, e.g. "Resin printers"
 * → "3D printers".
 */
export const listSimilarProducts = async ({
  productId,
  countryCode,
  limit = 12,
}: {
  productId: string;
  countryCode: string;
  limit?: number;
}): Promise<HttpTypes.StoreProduct[]> => {
  const categories = await (
    sdk.store.products.query({
      id: [productId],
      limit: 1,
      fields: 'id,categories.id,categories.parent_category_id',
      fetchOptions: {
        headers: { ...(await getAuthHeaders()) },
        cache: 'force-cache',
        next: getGlobalCacheOptions(CACHE_TAGS.products),
      },
    } as never) as unknown as Promise<{
      products: { categories?: { id: string; parent_category_id?: string | null }[] }[];
    }>
  )
    .then(({ products }) => products[0]?.categories ?? [])
    .catch(() => []);

  const inCategories = async (ids: string[]) =>
    ids.length
      ? (
          await listProducts({
            countryCode,
            category_id: ids,
            queryParams: { limit: limit + 1, order: '-created_at' },
          })
        ).response.products.filter((p) => p.id !== productId)
      : [];

  const similar = await inCategories(categories.map((c) => c.id));
  if (similar.length < 4) {
    // Products sit in leaf categories, so widen to the parent's other children.
    const parentIds = categories.map((c) => c.parent_category_id).filter(Boolean) as string[];
    const parents = parentIds.length
      ? await (
          sdk.store.productCategories.query({
            parent_category_id: parentIds,
            fields: 'id',
            limit: 100,
            fetchOptions: {
              headers: { ...(await getAuthHeaders()) },
              cache: 'force-cache',
              next: getGlobalCacheOptions(CACHE_TAGS.products),
            },
          } as never) as unknown as Promise<{ product_categories: { id: string }[] }>
        )
          .then(({ product_categories }) => [...parentIds, ...product_categories.map((c) => c.id)])
          .catch(() => parentIds)
      : [];
    const seen = new Set(similar.map((p) => p.id));
    for (const p of await inCategories(parents)) {
      if (!seen.has(p.id)) similar.push(p);
    }
  }

  return withRatings(similar.slice(0, limit));
};
