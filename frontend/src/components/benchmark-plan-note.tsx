'use client'

import Link from 'next/link'
import { useBilling } from '@/lib/use-billing'

export function BenchmarkPlanNote() {
  const { state } = useBilling()
  if (!state?.enabled) return null
  if (!state.benchmarksAvailable) return <p className="my-3 text-sm text-muted-foreground">
    Native benchmarks are disabled on this server. Correctness grading remains available.
  </p>
  if (state.pro) return null
  return <p className="my-3 text-sm text-muted-foreground">
    Native benchmark runs are included with Pro.{' '}
    <Link href="/pricing" className="text-primary underline underline-offset-4">View plans</Link>
  </p>
}
