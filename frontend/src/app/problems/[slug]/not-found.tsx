import Link from 'next/link'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'

export default function MissingProblem() {
  return <main className="wrap py-8">
    <Brand />
    <h1 className="mt-20 text-3xl font-semibold tracking-tight">Problem unavailable</h1>
    <p className="mt-3 mb-7 text-muted-foreground">This link may be incorrect or the problem may no longer be published.</p>
    <Button asChild><Link href="/problems">Browse problems</Link></Button>
  </main>
}
