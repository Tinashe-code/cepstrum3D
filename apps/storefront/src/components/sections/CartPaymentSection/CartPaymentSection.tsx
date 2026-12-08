'use client';

import { useCallback, useEffect, useState } from 'react';

import { RadioGroup } from '@headlessui/react';
import { CheckCircleSolid, CreditCard } from '@medusajs/icons';
import { Container, Heading, Text } from '@medusajs/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Button } from '@/components/atoms';
import ErrorMessage from '@/components/molecules/ErrorMessage/ErrorMessage';
import { getPayOnDeliveryEligibility, initiatePaymentSession } from '@/lib/data/cart';
import { isPayOnDelivery, type PayOnDeliveryEligibility } from '@/lib/helpers/pay-on-delivery';

import { isStripe as isStripeFunc, paymentInfoMap } from '../../../lib/constants';
import PaymentContainer, {
  StripeCardContainer
} from '../../organisms/PaymentContainer/PaymentContainer';

type StoreCardPaymentMethod = any & {
  service_zone?: {
    fulfillment_set: {
      type: string;
    };
  };
};

const CartPaymentSection = ({
  cart,
  availablePaymentMethods
}: {
  cart: any;
  availablePaymentMethods: StoreCardPaymentMethod[] | null;
}) => {
  const activeSession = cart.payment_collection?.payment_sessions?.find(
    (paymentSession: any) => paymentSession.status === 'pending'
  );

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cardBrand, setCardBrand] = useState<string | null>(null);
  const [cardComplete, setCardComplete] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(
    activeSession?.provider_id ?? ''
  );

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const isOpen = searchParams.get('step') === 'payment';

  // Pay on delivery is only offered when EVERY item in the cart allows it.
  const [pod, setPod] = useState<PayOnDeliveryEligibility | null>(null);
  const cartItemsKey = (cart?.items ?? [])
    .map((i: any) => `${i.id}:${i.product_id}`)
    .join(',');
  useEffect(() => {
    if (!cart?.id) return;
    let cancelled = false;
    getPayOnDeliveryEligibility(cart.id).then(result => {
      if (!cancelled) setPod(result);
    });
    return () => {
      cancelled = true;
    };
  }, [cart?.id, cartItemsKey]);

  // If the cart stopped being eligible after POD was picked, drop the selection.
  useEffect(() => {
    if (pod && !pod.eligible && isPayOnDelivery(selectedPaymentMethod)) {
      setSelectedPaymentMethod('');
    }
  }, [pod, selectedPaymentMethod]);

  // "Manual Payment" is Medusa's built-in test option, not a way customers pay:
  // hide it whenever a real method (pay on delivery) is offered.
  const paymentMethods = (() => {
    const all = availablePaymentMethods ?? [];
    const real = all.filter((m: any) => m.id !== 'pp_system_default');
    return real.length ? real : all;
  })();

  // One click less: pay on delivery is ticked for the customer when the cart
  // allows it (it's the only payment method for now). They just continue.
  useEffect(() => {
    if (selectedPaymentMethod || !pod?.eligible) return;
    const podMethod = paymentMethods.find((m: any) => isPayOnDelivery(m.id));
    const onlyMethod = paymentMethods.length === 1 && !isStripeFunc(paymentMethods[0].id) ? paymentMethods[0] : null;
    const pick = podMethod ?? onlyMethod;
    if (pick) setSelectedPaymentMethod(pick.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pod?.eligible, paymentMethods.length, selectedPaymentMethod]);

  const isStripe = isStripeFunc(selectedPaymentMethod);

  const setPaymentMethod = async (method: string) => {
    setError(null);
    if (isPayOnDelivery(method) && !pod?.eligible) {
      setError(pod?.message ?? 'Pay on delivery is not available for this cart.');
      return;
    }
    setSelectedPaymentMethod(method);
    if (isStripeFunc(method)) {
      await initiatePaymentSession(cart, {
        provider_id: method
      });
    }
  };

  const paidByGiftcard = cart?.gift_cards && cart?.gift_cards?.length > 0 && cart?.total === 0;

  const paymentReady = (activeSession && cart?.shipping_methods.length !== 0) || paidByGiftcard;

  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams);
      params.set(name, value);

      return params.toString();
    },
    [searchParams]
  );

  const handleEdit = () => {
    router.push(pathname + '?' + createQueryString('step', 'payment'), {
      scroll: false
    });
  };

  const handleSubmit = async () => {
    setIsLoading(true);
    try {
      const shouldInputCard = isStripeFunc(selectedPaymentMethod) && !activeSession;

      const checkActiveSession = activeSession?.provider_id === selectedPaymentMethod;

      if (!checkActiveSession) {
        await initiatePaymentSession(cart, {
          provider_id: selectedPaymentMethod
        });
      }

      if (!shouldInputCard) {
        return router.push(pathname + '?' + createQueryString('step', 'review'), {
          scroll: false
        });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setError(null);
  }, [isOpen]);

  const isEditEnabled = !isOpen && !!cart?.payment_collection?.payment_sessions?.length;

  return (
    <div className="bg-ui-bg-interactive rounded-sm border p-4" data-testid="checkout-step-payment">
      <div className="mb-6 flex flex-row items-center justify-between">
        <Heading
          level="h2"
          className="text-3xl-regular flex flex-row items-center items-baseline gap-x-2"
        >
          {!isOpen && paymentReady && <CheckCircleSolid />}
          Payment
        </Heading>
        {isEditEnabled && (
          <Text>
            <Button
              data-testid="checkout-payment-edit-button"
              onClick={handleEdit}
              variant="tonal"
            >
              Edit
            </Button>
          </Text>
        )}
      </div>
      <div>
        <div className={isOpen ? 'block' : 'hidden'}>
          {!paidByGiftcard && paymentMethods.length > 0 && (
            <>
              <RadioGroup
                value={selectedPaymentMethod}
                onChange={(value: string) => setPaymentMethod(value)}
              >
                {paymentMethods.map((paymentMethod: any) => (
                  <div key={paymentMethod.id}>
                    {isStripeFunc(paymentMethod.id) ? (
                      <StripeCardContainer
                        paymentProviderId={paymentMethod.id}
                        selectedPaymentOptionId={selectedPaymentMethod}
                        paymentInfoMap={paymentInfoMap}
                        setCardBrand={setCardBrand}
                        setError={setError}
                        setCardComplete={setCardComplete}
                      />
                    ) : isPayOnDelivery(paymentMethod.id) ? (
                      <PaymentContainer
                        paymentInfoMap={paymentInfoMap}
                        paymentProviderId={paymentMethod.id}
                        selectedPaymentOptionId={selectedPaymentMethod}
                        disabled={!pod?.eligible}
                      >
                        <Text
                          className={pod?.eligible ? 'txt-small text-ui-fg-subtle' : 'txt-small text-ui-fg-muted'}
                          data-testid="pay-on-delivery-note"
                        >
                          {pod === null
                            ? 'Checking whether your items can be paid on delivery…'
                            : pod.eligible
                              ? 'No payment now. Pay the seller in cash or EcoCash when your order arrives.'
                              : pod.message}
                        </Text>
                      </PaymentContainer>
                    ) : (
                      <PaymentContainer
                        paymentInfoMap={paymentInfoMap}
                        paymentProviderId={paymentMethod.id}
                        selectedPaymentOptionId={selectedPaymentMethod}
                      />
                    )}
                  </div>
                ))}
              </RadioGroup>
            </>
          )}

          {paidByGiftcard && (
            <div className="flex w-1/3 flex-col">
              <Text className="txt-medium-plus text-ui-fg-base mb-1">Payment method</Text>
              <Text
                className="txt-medium text-ui-fg-subtle"
                data-testid="payment-method-summary"
              >
                Gift card
              </Text>
            </div>
          )}

          <ErrorMessage
            error={error}
            data-testid="payment-method-error-message"
          />

          <Button
            onClick={handleSubmit}
            variant="tonal"
            loading={isLoading}
            disabled={(isStripe && !cardComplete) || (!selectedPaymentMethod && !paidByGiftcard)}
          >
            {!activeSession && isStripeFunc(selectedPaymentMethod)
              ? ' Enter card details'
              : 'Continue to review'}
          </Button>
        </div>

        <div className={isOpen ? 'hidden' : 'block'}>
          {cart && paymentReady && activeSession ? (
            <div className="flex w-full items-start gap-x-1">
              <div className="flex w-1/3 flex-col">
                <Text className="txt-medium-plus text-ui-fg-base mb-1">Payment method</Text>
                <Text
                  className="txt-medium text-ui-fg-subtle"
                  data-testid="payment-method-summary"
                >
                  {paymentInfoMap[activeSession?.provider_id]?.title || activeSession?.provider_id}
                </Text>
              </div>
              <div className="flex w-1/3 flex-col">
                <Text className="txt-medium-plus text-ui-fg-base mb-1">Payment details</Text>
                <div
                  className="txt-medium text-ui-fg-subtle flex items-center gap-2"
                  data-testid="payment-details-summary"
                >
                  <Container className="bg-ui-button-neutral-hover flex h-7 w-fit items-center p-2"     data-testid="payment-details-summary">
                    {paymentInfoMap[selectedPaymentMethod]?.icon || <CreditCard />}
                  </Container>
                  <Text>
                    {isStripeFunc(selectedPaymentMethod) && cardBrand
                      ? cardBrand
                      : isPayOnDelivery(activeSession?.provider_id)
                        ? 'Pay when your order arrives'
                        : 'Another step will appear'}
                  </Text>
                </div>
              </div>
            </div>
          ) : paidByGiftcard ? (
            <div className="flex w-1/3 flex-col">
              <Text className="txt-medium-plus text-ui-fg-base mb-1">Payment method</Text>
              <Text
                className="txt-medium text-ui-fg-subtle"
                data-testid="payment-method-summary"
              >
                Gift card
              </Text>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default CartPaymentSection;
