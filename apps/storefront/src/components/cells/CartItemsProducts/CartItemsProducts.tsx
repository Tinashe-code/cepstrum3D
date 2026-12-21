'use client';

import { useEffect, useState } from 'react';
import { HttpTypes } from '@medusajs/types';
import Image from 'next/image';
import { useParams } from 'next/navigation';

import { DeleteCartItemButton } from '@/components/molecules';
import LocalizedClientLink from '@/components/molecules/LocalizedLink/LocalizedLink';
import { UpdateCartItemButton } from '@/components/molecules/UpdateCartItemButton/UpdateCartItemButton';
import { filterValidCartItems } from '@/lib/helpers/filter-valid-cart-items';
import { convertToLocale } from '@/lib/helpers/money';
import { getOfferStockByIds } from '@/lib/data/offers';

const offerIdOf = (item: HttpTypes.StoreCartLineItem) =>
  ((item.metadata as { offer_id?: string } | null)?.offer_id ??
    (item as { offer?: { id?: string } }).offer?.id ??
    '') as string;

/** Live stock per offer in the cart, so the quantity box can warn and cap. */
const useCartStock = (items: HttpTypes.StoreCartLineItem[], enabled: boolean) => {
  const { locale } = useParams<{ locale: string }>();
  const [stock, setStock] = useState<Record<string, number>>({});
  const key = items.map(offerIdOf).filter(Boolean).sort().join(',');

  useEffect(() => {
    if (!enabled || !key) return;
    let cancelled = false;
    getOfferStockByIds(key.split(','), locale).then(s => {
      if (!cancelled) setStock(s);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, key, locale]);

  return stock;
};

/** "Colour: Light Blue" etc. from the chosen variant (option names come with the cart). */
const variantDetails = (item: HttpTypes.StoreCartLineItem) => {
  const opts = ((item.variant as { options?: { value?: string; option?: { title?: string } | null }[] } | null)?.options ?? [])
    .filter((o) => o?.value && o.option?.title)
    .map((o) => ({ label: String(o.option!.title), value: String(o.value) }));
  if (opts.length) return opts;
  const fromLine = Object.entries((item as { variant_option_values?: Record<string, unknown> }).variant_option_values ?? {}).map(
    ([label, value]) => ({ label, value: String(value) })
  );
  if (fromLine.length) return fromLine;
  const t = item.variant_title;
  return t && !/^default/i.test(t) ? [{ label: 'Variant', value: t }] : [];
};

export const CartItemsProducts = ({
  products,
  currency_code,
  delete_item = true,
  change_quantity = true
}: {
  products: HttpTypes.StoreCartLineItem[];
  currency_code: string;
  delete_item?: boolean;
  change_quantity?: boolean;
}) => {
  const validProducts = filterValidCartItems(products);
  const stock = useCartStock(validProducts, change_quantity);

  return (
    <div className="flex flex-col gap-3">
      {validProducts.map((product, index) => {
        // Items added optimistically (before the server responds) have no id yet.
        const itemKey =
          product.id ??
          `${product.variant_id ?? 'item'}-${(product.metadata as { offer_id?: string } | null)?.offer_id ?? ''}-${index}`;
        const money = (n: number) => convertToLocale({ amount: n, currency_code });
        const total = money(product.subtotal ?? 0);
        const href = `/products/${product.product_handle}`;
        const details = variantDetails(product);
        const left = change_quantity ? stock[offerIdOf(product)] : undefined;

        // Price worked out by the server: quantity ranges ("4+: $9 each") and/or a limited sale.
        const m = (product.metadata ?? {}) as { quantity_price?: number; regular_unit_price?: number; sale_units?: number; sale_price?: number };
        const each = Number(m.quantity_price) || 0;
        const saleUnits = Number(m.sale_units) || 0;
        const rest = product.quantity - saleUnits;
        const saved = ((Number(m.regular_unit_price) || 0) - (saleUnits ? Number(m.sale_price) : each)) * product.quantity;
        const unitPrice = product.quantity > 0 ? (product.subtotal ?? 0) / product.quantity : 0;

        return (
          <article
            key={itemKey}
            data-testid={`cart-item-${itemKey}`}
            className="rounded-md border bg-white"
          >
            <div className="flex gap-4 p-4">
              <LocalizedClientLink href={href} className="shrink-0">
                <div
                  className="flex h-20 w-20 items-center justify-center sm:h-28 sm:w-28"
                  data-testid="cart-item-image"
                >
                  {product.thumbnail ? (
                    <Image
                      src={decodeURIComponent(product.thumbnail)}
                      alt={`${product.product_title}${details.length ? ` – ${details.map((d) => d.value).join(', ')}` : ''}`}
                      width={112}
                      height={112}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Image
                      src={'/images/placeholder.svg'}
                      alt=""
                      width={48}
                      height={48}
                      className="h-12 w-12 object-contain opacity-30"
                    />
                  )}
                </div>
              </LocalizedClientLink>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-4">
                  <LocalizedClientLink href={href} className="min-w-0">
                    <h3
                      className="line-clamp-2 text-[15px] leading-snug text-neutral-900 hover:underline sm:text-base"
                      data-testid="cart-item-title"
                    >
                      {product.product_title}
                    </h3>
                  </LocalizedClientLink>
                  <div className="shrink-0 text-right">
                    <p className="text-[18px] font-bold leading-tight text-neutral-900" data-testid="cart-item-price">
                      {total}
                    </p>
                    {product.quantity > 1 && (
                      <p className="text-[13px] text-neutral-500">{money(unitPrice)} each</p>
                    )}
                  </div>
                </div>

                <dl className="mt-1.5 flex flex-col gap-0.5 text-sm" data-testid="cart-item-details">
                  {details.map((d) => (
                    <div key={d.label} className="flex gap-1">
                      <dt className="font-semibold text-neutral-800">{d.label}:</dt>
                      <dd className="text-neutral-700">{d.value}</dd>
                    </div>
                  ))}
                </dl>

                {left !== undefined && (
                  <p
                    className={`mt-2 text-sm font-semibold ${
                      left <= 0 ? 'text-red-600' : left <= 5 ? 'text-amber-700' : 'text-[#15803d]'
                    }`}
                    data-testid="cart-item-stock"
                  >
                    {left <= 0 ? 'Out of stock' : left <= 5 ? `Only ${left} left in stock` : 'In stock'}
                  </p>
                )}

                {saleUnits > 0 && rest > 0 ? (
                  <p className="mt-2 inline-flex rounded-sm bg-[#eef6fc] px-2 py-1 text-[13px] font-medium text-[#0b79bf]" data-testid="cart-item-quantity-price">
                    {saleUnits} at the sale price {money(Number(m.sale_price))} · {rest} at {money(each)}
                    {saleUnits === 1 ? ' (only 1 left on sale)' : ` (only ${saleUnits} left on sale)`}
                  </p>
                ) : each && saved > 0.004 ? (
                  <p className="mt-2 inline-flex rounded-sm bg-[#eef6fc] px-2 py-1 text-[13px] font-medium text-[#0b79bf]" data-testid="cart-item-quantity-price">
                    {money(saleUnits ? Number(m.sale_price) : each)} each · you save {money(saved)}
                  </p>
                ) : null}

                {!change_quantity && (
                  <p className="mt-2 text-sm text-neutral-700">
                    Quantity: <span className="font-semibold text-neutral-900">{product.quantity}</span>
                  </p>
                )}
              </div>
            </div>

            {(change_quantity || delete_item) && (
              <div className="flex items-center justify-end gap-3 border-t border-dashed px-4 py-3">
                {delete_item && (
                  <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border">
                    <DeleteCartItemButton id={product.id} />
                  </div>
                )}
                {change_quantity && (
                  <UpdateCartItemButton
                    quantity={product.quantity}
                    lineItemId={product.id}
                    stock={left}
                  />
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};
