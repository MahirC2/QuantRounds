'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react'
import { formatPlanPrice, stripeRedirect } from '@/lib/billing'
import { useAccountProgress } from '@/lib/storage'
import { freeQuestionCounts } from '@/lib/question-access'
import { useBilling } from '@/lib/use-billing'
import { AccountMenu } from './account-menu'
import { Button } from './ui/button'

const free = [
  `${freeQuestionCounts.trading} Trading questions and ${freeQuestionCounts.development} C++ challenges`,
  'Trading and exchange simulators',
  'Public tests and server-side correctness grading',
  'Saved progress with a free account',
]

const pro = [
  'Everything in Free',
  'Full Trading and C++ question bank',
  'Native C++ benchmarks in the Performance Lab',
  'Paired throughput and p99 latency measurements',
  'Best results and individual trial comparisons',
]

export function PricingPlans({ returned, cancelled }: { returned: boolean; cancelled: boolean }) {
  const { user, csrfToken, providers } = useAccountProgress()
  const { state, loading, refresh } = useBilling(returned)
  const [pending, setPending] = useState<'checkout' | 'portal'>()
  const [error, setError] = useState('')
  const price = state?.price && formatPlanPrice(state.price)

  async function start(action: 'checkout' | 'portal') {
    if (!user || !state?.enabled || pending || (action === 'checkout' && !state.checkoutAvailable)) return
    setPending(action)
    setError('')
    try {
      const response = await fetch('/api/billing/' + action, {
        method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken, 'X-Progress-Owner': user.id },
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(40_000),
      })
      if (!response.ok) {
        if ([401, 403, 409].includes(response.status)) refresh()
        setError(response.status === 409
          ? 'Check your current plan before starting another checkout.'
          : 'Couldn’t open Stripe. Check your session and try again.')
        return
      }
      const url = stripeRedirect(await response.json(), action)
      if (!url) throw new Error('Unexpected billing redirect')
      window.location.assign(url)
    } catch {
      setError('Couldn’t open Stripe. Try again.')
    } finally {
      setPending(undefined)
    }
  }

  return <>
    {returned && <p className="pricing-note" role="status">{state?.pro
      ? 'Your Pro access is active.'
      : 'Stripe confirmation is pending. Your Pro access will appear here once Stripe confirms the subscription.'}</p>}
    {cancelled && <p className="pricing-note" role="status">Checkout was canceled.</p>}
    {error && <p className="pricing-note" role="alert">{error}</p>}
    <div className="pricing-plans">
      <section className="pricing-card" aria-labelledby="plan-free">
        <h2 id="plan-free">Free</h2>
        <p className="pricing-rate">$0</p>
        <p>Build your skills with the question bank, guided paths, and visual labs.</p>
        <ul>{free.map(item => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}</ul>
        <Button asChild variant="outline"><Link href="/problems?access=Free">Browse free questions <ArrowRight size={16} aria-hidden="true" /></Link></Button>
      </section>
      <section className="pricing-card" data-pro aria-labelledby="plan-pro">
        <div className="pricing-card-heading">
          <h2 id="plan-pro">Pro</h2>
          {state?.pro && <span>Current plan</span>}
        </div>
        <p className="pricing-rate">{price ? <>{price.amount} <span>/ {price.interval}</span></> : 'Subscription'}</p>
        <p>Practice with the full question bank and benchmark your C++ solutions. Stripe shows the price and billing interval before payment.</p>
        <ul>{pro.map(item => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}</ul>
        <div className="pricing-actions">
          {loading ? <p role="status">Checking plan availability…</p>
            : !state ? <Button variant="outline" onClick={refresh}>Retry billing status</Button>
            : !state.enabled ? <p>Paid plans aren’t enabled on this server.</p>
            : !state.checkoutAvailable && !state.canManage ? <p>Subscriptions are temporarily unavailable.</p>
            : !user ? (providers.length ? <><p>Sign in to subscribe.</p><AccountMenu /></> : <p>Sign-in is unavailable on this server.</p>)
            : <>
              {state.checkoutAvailable && !state.pro && !state.subscriptionExists && <Button disabled={!!pending} onClick={() => void start('checkout')}>
                {pending === 'checkout' ? 'Opening Stripe…' : 'Subscribe with Stripe'} <ArrowUpRight size={16} aria-hidden="true" />
              </Button>}
              {state.canManage && <Button variant="outline" disabled={!!pending} onClick={() => void start('portal')}>
                {pending === 'portal' ? 'Opening Stripe…' : 'Manage billing'} <ArrowUpRight size={16} aria-hidden="true" />
              </Button>}
              {state.subscriptionExists && !state.pro && <p>Check your subscription and payment details in the billing portal.</p>}
              {returned && !state.pro && <Button variant="ghost" onClick={refresh}>Refresh plan</Button>}
            </>}
        </div>
      </section>
    </div>
  </>
}
