/**
 * routes/payments.js
 *
 * POST /api/payments/checkout
 *   Creates a Stripe Checkout session and returns the URL.
 *   The frontend redirects the user to Stripe's hosted checkout.
 *
 * GET  /api/payments/session/:sessionId
 *   Called on success redirect — verifies payment and issues an access token.
 */

const express = require('express');
const router  = express.Router();
const stripe  = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { sign } = require('../middleware/auth');
const crypto  = require('crypto');

const PLANS = {
  single: {
    priceId: process.env.STRIPE_PRICE_PAY_PER_USE,
    mode: 'payment',
    label: 'Single Resume ($4.99)',
  },
  monthly: {
    priceId: process.env.STRIPE_PRICE_MONTHLY,
    mode: 'subscription',
    label: 'Monthly Unlimited ($9.99/mo)',
  },
};

// POST /api/payments/checkout
router.post('/checkout', async (req, res, next) => {
  try {
    const { plan = 'single' } = req.body;

    if (!PLANS[plan]) {
      return res.status(400).json({ error: 'Invalid plan. Choose "single" or "monthly".' });
    }

    const { priceId, mode } = PLANS[plan];

    if (!priceId) {
      return res.status(500).json({
        error: `Price ID for "${plan}" plan not configured. Set STRIPE_PRICE_${plan.toUpperCase()} in .env`,
      });
    }

    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:5500';

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode,
      success_url: `${baseUrl}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${baseUrl}/index.html?cancelled=1`,
      metadata: { plan },
    });

    res.json({ url: session.url, sessionId: session.id });

  } catch (err) {
    next(err);
  }
});

// GET /api/payments/session/:sessionId
// Called from success.html to exchange a completed session for an access token
router.get('/session/:sessionId', async (req, res, next) => {
  try {
    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);

    if (session.payment_status !== 'paid' && session.status !== 'complete') {
      return res.status(402).json({ error: 'Payment not completed.' });
    }

    const plan = session.metadata?.plan || 'single';
    const now  = Date.now();

    const payload = {
      jti:  crypto.randomUUID(),        // unique token ID (for single-use tracking)
      type: plan === 'monthly' ? 'monthly' : 'single',
      sub:  session.customer_email || session.id,
      iat:  now,
      exp:  plan === 'monthly'
              ? now + 30 * 24 * 60 * 60 * 1000   // 30 days
              : now +  7 * 24 * 60 * 60 * 1000,  //  7 days
    };

    const token = sign(payload);

    res.json({
      token,
      plan,
      expiresAt: new Date(payload.exp).toISOString(),
    });

  } catch (err) {
    next(err);
  }
});

module.exports = router;
