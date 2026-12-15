import { useMemo } from 'react';
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from '@stripe/react-stripe-js';
import { getStripe, getStripeEnvironment } from '@/lib/stripe';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  priceId: string;
  venueId: string;
  returnUrl: string;
}

export function StripeEmbeddedCheckout({ priceId, venueId, returnUrl }: Props) {
  // Stable options: a new object would remount the provider and break the form.
  const options = useMemo(
    () => ({
      fetchClientSecret: async (): Promise<string> => {
        const { data, error } = await supabase.functions.invoke('create-checkout', {
          body: { priceId, venueId, returnUrl, environment: getStripeEnvironment() },
        });
        if (error || !data?.clientSecret) {
          throw new Error(error?.message || 'Checkout konnte nicht gestartet werden');
        }
        return data.clientSecret as string;
      },
    }),
    [priceId, venueId, returnUrl],
  );

  return (
    <div id="checkout" className="overflow-hidden rounded-xl bg-white">
      <EmbeddedCheckoutProvider stripe={getStripe()} options={options}>
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
