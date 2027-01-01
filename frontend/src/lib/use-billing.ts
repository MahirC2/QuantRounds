'use client'

import { useEffect, useState } from 'react'
import { billingState, type BillingState } from './billing'
import { useAccountProgress } from './storage'

export function useBilling(waitForCheckout = false) {
  const { ready, user } = useAccountProgress()
  const owner = user?.id ?? 'guest'
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ owner: string; version: number; state?: BillingState }>()

  useEffect(() => {
    if (!ready) return
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let checks = 0
    async function read() {
      let state: BillingState | undefined
      try {
        const response = await fetch('/api/billing', { cache: 'no-store', redirect: 'error', signal: abort.signal })
        if (response.ok) state = billingState(await response.json())
      } catch {
        // An unavailable status can be retried without starting another checkout.
      }
      if (abort.signal.aborted) return
      setResult({ owner, version, state })
      if (waitForCheckout && owner !== 'guest' && state?.enabled && !state.pro && ++checks < 10) {
        timer = setTimeout(() => void read(), 2_500)
      }
    }
    void read()
    return () => { abort.abort(); clearTimeout(timer) }
  }, [owner, ready, version, waitForCheckout])

  const current = result?.owner === owner && result.version === version ? result : undefined
  return { state: current?.state, loading: !current, refresh: () => setVersion(value => value + 1) }
}
