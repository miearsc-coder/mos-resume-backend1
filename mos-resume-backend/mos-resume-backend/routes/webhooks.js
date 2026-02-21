/**
 * routes/webhooks.js
 *
 * POST /api/webhooks/stripe
 *   Handles Stripe events for subscription lifecycle:
 *   - invoice.payment_succeeded  → subscription renewed, token stays valid
 *   - customer.subscription.deleted → subscription cancelled
 *
 * In production, persist subscription state in a DB (Postgres/Supabase).
 * This example logs events and shows you where to add that logic.
 */

const express = require('express');
const router  = express.Router();
const stripe  = require('stripe')(process.env.STRIPE_SECRET_KEY);

// In-memory subscription store (replace with DB in production)
const subscriptions = new Map();

router.post('/stripe', async (req, res) => {
  const sig     = req.headers['stripe-signature'];
  const secret  = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, secret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).json({ error: `Webhook error: ${err.message}` });
  }

  console.log(`Stripe webhook: ${event.type}`);

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      if (session.mode === 'subscription') {
        subscriptions.set(session.subscription, {
          customerId: session.customer,
          email:      session.customer_email,
          status:     'active',
          currentPeriodEnd: null, // will be set by invoice event
        });
        console.log(`New subscription: ${session.subscription}`);
      }
      break;
    }

    case 'invoice.payment_succeeded': {
      const invoice = event.data.object;
      if (invoice.subscription) {
        // TODO: update token expiry in your DB here
        const sub = subscriptions.get(invoice.subscription) || {};
        sub.status = 'active';
        sub.currentPeriodEnd = invoice.lines.data[0]?.period?.end
          ? new Date(invoice.lines.data[0].period.end * 1000)
          : null;
        subscriptions.set(invoice.subscription, sub);
        console.log(`Subscription renewed: ${invoice.subscription}`);
      }
      break;
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      console.warn(`Payment failed for subscription: ${invoice.subscription}`);
      // TODO: send dunning email, flag account as past_due in DB
      break;
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object;
      subscriptions.set(sub.id, { status: 'cancelled' });
      console.log(`Subscription cancelled: ${sub.id}`);
      // TODO: revoke active tokens for this customer in DB
      break;
    }

    default:
      // Ignore unhandled event types
      break;
  }

  res.json({ received: true });
});

// Expose subscription status (useful for dashboard features later)
router.get('/subscription/:subId', (req, res) => {
  const sub = subscriptions.get(req.params.subId);
  if (!sub) return res.status(404).json({ error: 'Subscription not found' });
  res.json(sub);
});

module.exports = router;
