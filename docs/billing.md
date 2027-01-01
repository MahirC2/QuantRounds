# QuantRounds subscriptions

## Plans

**Free** includes 200 Trading questions, 12 C++ challenges, the simulators, and correctness grading for the included questions. **Pro** opens the rest of the question bank and adds paired native throughput and p99 latency trials for Optimize Order Book Updates. The bank lists both tiers and offers an **Access** filter. The API checks the account’s entitlement for Pro questions and each benchmark request. Previous results remain visible in submission history. With billing disabled, the full bank stays open for local practice.

The amount, currency, and billing interval come from the Stripe Price. Use a fixed, recurring Price with a positive amount. Leave the Stripe settings empty to run a local or self-hosted installation without subscriptions. Native benchmark availability in that mode still depends on the grader setup.

## Try the full flow in Stripe test mode

1. Set up at least one [sign-in provider](accounts.md). Use the same local origin as `APP_PUBLIC_URL` for the entire test.
2. In a Stripe sandbox, create a product and recurring Price for QuantRounds Pro. Enable the sandbox customer portal with payment-method updates and cancellation. Keep portal plan switching off while the app offers one paid tier.
3. Start the Stripe CLI webhook listener with the events below. Use the signing secret from this listener for local testing.

   ```sh
   stripe listen --events checkout.session.completed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed --forward-to http://127.0.0.1:3000/api/billing/webhook
   ```

4. Fill in `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STRIPE_PRO_PRICE_ID` in the repository's private `.env`. The API needs access to Stripe's Customers, Checkout Sessions, Prices, Subscriptions, and Customer Portal Sessions. Keep the keys on the API server. Use test keys locally.
5. Rebuild and start the app with the [native Judge0 setup](judge0.md), which enables native benchmarks. Open [Pricing](http://127.0.0.1:3000/pricing), sign in, and choose **Subscribe with Stripe**. Use a [Stripe test card](https://docs.stripe.com/testing).
6. After Checkout returns, confirm **Current plan** appears on Pro. Submit a correct solution in the [Performance Lab](http://127.0.0.1:3000/learn/performance-lab) and check for the paired trial results. Open **Manage billing** to test cancellation. Canceling at period end leaves access active through the paid period. An immediate cancellation removes access after reconciliation.

## Deploying with live billing

Create the live Price, configure the live customer portal, and register a Stripe webhook at `https://<your-app-host>/api/billing/webhook` with the same events. Set the live webhook signing secret from that endpoint. Use an HTTPS `APP_PUBLIC_URL` and secure session cookies. Treat pricing, taxes, refunds, and customer terms as launch decisions. The repository does not create products, change Stripe account settings, or take payments during setup.

Stripe confirms access through signed webhooks. Each event refreshes the current Stripe subscription for the associated customer, so delayed or repeated deliveries do not restore old access. Access requires an active or trialing subscription for the configured Price and ends when the recorded period expires. Plan changes require migrating any existing subscribers before replacing the configured Price ID. Keep different Stripe workspaces in separate databases. The app separates test and live customer records.
