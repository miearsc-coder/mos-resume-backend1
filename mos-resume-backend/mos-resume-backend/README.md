# 🪖 MOS → Civilian Resume Backend

Node.js/Express backend for the MOS Resume Writer. Handles Anthropic API calls server-side, Stripe payments, and access token gating.

---

## Architecture

```
Browser (frontend HTML)
    │
    ├─ POST /api/payments/checkout  →  Creates Stripe Checkout session
    │                                   User pays on Stripe's hosted page
    │
    ├─ GET  /api/payments/session/:id → Verifies payment, issues Bearer token
    │
    ├─ POST /api/resume/generate    →  [Requires Bearer token]
    │       │                           Validates input
    │       │                           Calls Anthropic API (key stays server-side)
    │       └─────────────────────────  Returns structured resume JSON
    │
    └─ POST /api/webhooks/stripe    →  Handles subscription renewals/cancellations
```

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
```

Edit `.env` with your keys:

| Variable | Where to get it |
|---|---|
| `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com) |
| `STRIPE_SECRET_KEY` | [dashboard.stripe.com/apikeys](https://dashboard.stripe.com/apikeys) |
| `STRIPE_WEBHOOK_SECRET` | See step 4 below |
| `STRIPE_PRICE_PAY_PER_USE` | See step 3 below |
| `STRIPE_PRICE_MONTHLY` | See step 3 below |
| `JWT_SECRET` | Run: `openssl rand -hex 32` |

### 3. Create Stripe products

In [Stripe Dashboard → Products](https://dashboard.stripe.com/products):

1. **Single Resume** — One-time price, $4.99
   - Copy the Price ID → set as `STRIPE_PRICE_PAY_PER_USE`

2. **Monthly Unlimited** — Recurring price, $9.99/month
   - Copy the Price ID → set as `STRIPE_PRICE_MONTHLY`

### 4. Set up Stripe webhooks

**For local development:**
```bash
# Install Stripe CLI: https://stripe.com/docs/stripe-cli
stripe login
stripe listen --forward-to localhost:3000/api/webhooks/stripe
# Copy the webhook signing secret → set as STRIPE_WEBHOOK_SECRET
```

**For production (Railway/Render/Vercel):**
- Go to Stripe Dashboard → Webhooks → Add endpoint
- URL: `https://your-domain.com/api/webhooks/stripe`
- Events to listen for:
  - `checkout.session.completed`
  - `invoice.payment_succeeded`
  - `invoice.payment_failed`
  - `customer.subscription.deleted`
- Copy the signing secret → set as `STRIPE_WEBHOOK_SECRET`

### 5. Run locally
```bash
npm run dev
```

Server starts at `http://localhost:3000`

---

## Connecting the Frontend

1. Open your `mos-resume-writer.html`
2. Remove the Step 5 (API key input) panel — users no longer need their own key
3. Remove the inline `<script>` block at the bottom
4. Add before `</body>`:
   ```html
   <script src="frontend/client.js"></script>
   ```
5. Make sure `API_BASE` in `client.js` points to your backend URL

---

## Deploy to Production (Railway — recommended, free tier available)

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login and deploy
railway login
railway init
railway up

# Set environment variables
railway variables set ANTHROPIC_API_KEY=sk-ant-...
railway variables set STRIPE_SECRET_KEY=sk_live_...
# ... etc
```

**Other options:** Render.com, Fly.io, Heroku, or a $5/mo DigitalOcean droplet.

---

## Scaling to a Real SaaS (next steps)

When you're ready to grow beyond the in-memory token store:

1. **Add a database** — Supabase (Postgres) is free to start
   - Store customers, tokens, and subscription state
   - Replace `usedSingleTokens` Set in `middleware/auth.js`
   - Replace `subscriptions` Map in `routes/webhooks.js`

2. **Add email** — Resend or Postmark
   - Send token on purchase (so users can resume after closing the tab)
   - Send renewal confirmations

3. **Add a user dashboard** — Let monthly subscribers view past resumes

4. **Analytics** — PostHog (free tier) for funnel tracking

---

## File Structure

```
mos-resume-backend/
├── server.js              # Express app entry point
├── package.json
├── .env.example           # Copy to .env and fill in keys
├── routes/
│   ├── resume.js          # POST /api/resume/generate
│   ├── payments.js        # POST /api/payments/checkout, GET /api/payments/session/:id
│   └── webhooks.js        # POST /api/webhooks/stripe
├── middleware/
│   ├── auth.js            # Token signing/verification, requireAccess middleware
│   └── rateLimit.js       # express-rate-limit config
├── lib/
│   └── generateResume.js  # Anthropic API call + prompt
└── frontend/
    └── client.js          # Drop-in replacement script for the HTML frontend
```
