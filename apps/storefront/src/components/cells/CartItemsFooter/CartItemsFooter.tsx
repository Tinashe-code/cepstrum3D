import { convertToLocale } from '@/lib/helpers/money';

export const CartItemsFooter = ({
  currency_code,
  price,
}: {
  currency_code: string;
  price: number;
}) => {
  return (
    <div className='mt-3 flex items-center justify-between rounded-md border bg-white p-4 label-md'>
      <p className='text-secondary'>Delivery</p>
      <p>
        {convertToLocale({
          amount: price / 1,
          currency_code,
        })}
      </p>
    </div>
  );
};
