type PlanPrice = { amount: number; currency: string; interval: string; intervalCount: number }

export type BillingState = {
  enabled: boolean
  checkoutAvailable: boolean
  benchmarksAvailable: boolean
  pro: boolean
  canManage: boolean
  subscriptionExists: boolean
  price?: PlanPrice
}

function planPrice(value: unknown): PlanPrice | undefined {
  if (!value || typeof value !== 'object') return
  const { amount, currency, interval, intervalCount } = value as Partial<PlanPrice>
  if (typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0
    && typeof currency === 'string' && /^[a-z]{3}$/.test(currency)
    && typeof interval === 'string' && ['day', 'week', 'month', 'year'].includes(interval)
    && typeof intervalCount === 'number' && Number.isSafeInteger(intervalCount) && intervalCount > 0) {
    return { amount, currency, interval, intervalCount }
  }
}

const zeroDecimalCurrencies = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga',
  'pyg', 'rwf', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'])

export function formatPlanPrice(price: PlanPrice) {
  const digits = zeroDecimalCurrencies.has(price.currency) ? 0 : 2
  const amount = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: price.currency.toUpperCase(), currencyDisplay: 'code', maximumFractionDigits: digits,
  }).format(price.amount / 10 ** digits)
  const interval = price.intervalCount === 1 ? price.interval : price.intervalCount + ' ' + price.interval + 's'
  return { amount, interval }
}

export function billingState(value: unknown): BillingState | undefined {
  if (!value || typeof value !== 'object') return
  const { enabled, checkoutAvailable, pro, canManage, subscriptionExists, benchmarksAvailable, price } = value as Partial<BillingState>
  if (typeof enabled === 'boolean' && typeof checkoutAvailable === 'boolean' && typeof pro === 'boolean'
    && typeof canManage === 'boolean' && typeof subscriptionExists === 'boolean') {
    return {
      enabled, checkoutAvailable, pro, canManage, subscriptionExists, price: planPrice(price),
      benchmarksAvailable: typeof benchmarksAvailable === 'boolean' ? benchmarksAvailable : checkoutAvailable,
    }
  }
}

export function stripeRedirect(value: unknown, action: 'checkout' | 'portal') {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') return
  try {
    const url = new URL(value.url)
    const host = action === 'checkout' ? 'checkout.stripe.com' : 'billing.stripe.com'
    if (url.origin === 'https://' + host && !url.username && !url.password) return url.href
  } catch {
    // Accept only Stripe-hosted flows.
  }
}
