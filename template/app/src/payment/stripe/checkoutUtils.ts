import type { StripeMode } from './paymentProcessor';

import Stripe from 'stripe';
import { stripe } from './stripeClient';
import { assertUnreachable } from '../../shared/utils';

/**
 * Returns a Stripe customer for the given User email, creating a customer if none exist.
 * Implements email uniqueness logic since Stripe doesn't enforce unique emails.
 */
export async function ensureStripeCustomer(
  userEmail: NonNullable<User["email"]>,
): Promise<Stripe.Customer> {
  const customers = await stripeClient.customers.list({
    email: userEmail,
  });

  if (customers.data.length === 0) {
    return stripeClient.customers.create({
      email: userEmail,
    });
  } else {
    return customers.data[0];
  }
}

interface CreateStripeCheckoutSessionParams {
  priceId: string;
  customerId: string;
  mode: StripeMode;
}

export async function createStripeCheckoutSession({
  priceId,
  customerId,
  mode,
}: CreateStripeCheckoutSessionParams) {
  try {
    const paymentIntentData = getPaymentIntentData({ mode, priceId });

    return await stripe.checkout.sessions.create({
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: mode,
      success_url: `${DOMAIN}/checkout?success=true`,
      cancel_url: `${DOMAIN}/checkout?canceled=true`,
      automatic_tax: { enabled: true },
      customer_update: {
        address: 'auto',
      },
      customer: customerId,
      // Stripe only allows us to pass payment intent metadata for one-time payments, not subscriptions.
      // We do this so that we can capture priceId in the payment_intent.succeeded webhook
      // and easily confirm the user's payment based on the price id. For subscriptions, we can get the price id
      // in the customer.subscription.updated webhook via the line_items field.
      payment_intent_data: paymentIntentData,
    });
  } catch (error) {
    console.error(error);
    throw error;
  }
}

function getPaymentIntentData({ mode, priceId }: { mode: StripeMode; priceId: string }):
  | {
      metadata: { priceId: string };
    }
  | undefined {
  switch (mode) {
    case 'subscription':
      return undefined;
    case 'payment':
      return { metadata: { priceId } };
    default:
      assertUnreachable(mode);
  }
}
