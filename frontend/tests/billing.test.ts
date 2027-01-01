import assert from 'node:assert/strict'
import test from 'node:test'
import { billingState, formatPlanPrice, stripeRedirect } from '../src/lib/billing'
import { proxyBilling } from '../src/lib/billing-proxy'

const base = 'https://practice.example/api/billing'
const account = '688bcf0f-b065-48f0-ac57-8d76ba735e0a'

test('billing actions require an account session, owner and CSRF', async () => {
  assert.equal((await proxyBilling(new Request(base + '/checkout', { method: 'POST' }))).status, 401)
  assert.equal((await proxyBilling(new Request(base + '/checkout', {
    method: 'POST', headers: { Cookie: 'QRSESSION=abc' },
  }))).status, 403)
  assert.equal((await proxyBilling(new Request(base + '/unexpected', { method: 'POST' }))).status, 404)
})

test('webhooks relay exact bytes without forwarding browser credentials', async t => {
  const raw = '{ "id": "evt_test",\n "description": "€" }\n'
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL, init?: RequestInit) => {
    assert.equal(url.pathname, '/api/billing/webhook')
    assert.deepEqual(new Uint8Array(init?.body as Uint8Array), new TextEncoder().encode(raw))
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('stripe-signature'), 't=1,v1=sample')
    assert.equal(headers.get('cookie'), null)
    return new Response(null, { status: 204 })
  })
  const response = await proxyBilling(new Request(base + '/webhook', {
    method: 'POST', body: raw, headers: {
      'Content-Type': 'application/json; charset=UTF-8', 'Stripe-Signature': 't=1,v1=sample', Cookie: 'QRSESSION=abc',
    },
  }))
  assert.equal(response.status, 204)
  const oversized = await proxyBilling(new Request(base + '/webhook', {
    method: 'POST', body: 'x'.repeat(256 * 1024 + 1),
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=1,v1=sample' },
  }))
  assert.equal(oversized.status, 413)
  assert.equal(fetch.mock.callCount(), 1)
})

test('checkout ignores client overrides and accepts only Stripe-hosted redirects', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    assert.equal(url.pathname, '/api/billing/checkout')
    assert.equal(url.search, '')
    assert.equal(headers.get('cookie'), 'QRSESSION=abc')
    assert.equal(headers.get('x-progress-owner'), account)
    assert.equal(headers.get('x-csrf-token'), 'csrf-token')
    assert.equal(init?.body, undefined)
    return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_test_123' })
  })
  const request = () => new Request(base + '/checkout?price=forged', {
    method: 'POST', headers: { Cookie: 'other=abc; QRSESSION=abc', 'X-Progress-Owner': account, 'X-CSRF-TOKEN': 'csrf-token' },
    body: JSON.stringify({ url: 'https://invalid.example', price: 'price_wrong' }),
  })
  const response = await proxyBilling(request())
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await response.json(), { url: 'https://checkout.stripe.com/c/pay/cs_test_123' })
  fetch.mock.mockImplementation(async () => Response.json({ url: 'https://checkout.stripe.com.invalid.example/escape' }))
  assert.equal((await proxyBilling(request())).status, 503)
  assert.equal(stripeRedirect({ url: 'https://someone@billing.stripe.com/' }, 'portal'), undefined)
})

test('displayed pricing preserves Stripe currency units and recurring interval', () => {
  const plan = billingState({
    enabled: true, checkoutAvailable: true, pro: false, canManage: false, subscriptionExists: false,
    price: { amount: 1200, currency: 'usd', interval: 'month', intervalCount: 1 },
  })
  assert.ok(plan?.price)
  assert.equal(formatPlanPrice(plan.price).amount.replace(/\s/g, ' '), 'USD 12.00')
  assert.equal(formatPlanPrice(plan.price).interval, 'month')
  assert.equal(formatPlanPrice({ amount: 1250, currency: 'jpy', interval: 'month', intervalCount: 3 }).amount.replace(/\s/g, ' '), 'JPY 1,250')
})
