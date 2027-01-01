import Link from 'next/link'
import { LockKeyhole } from 'lucide-react'
import { Button } from './ui/button'

export function QuestionPaywall({ title }: { title: string }) {
  return <section className="wrap section-pad">
    <p className="mb-3 flex items-center gap-2 text-sm text-primary">
      <LockKeyhole size={16} aria-hidden="true" /> Pro question
    </p>
    <h1>{title}</h1>
    <p className="mt-3 text-muted-foreground">Get Pro to open this question and practice with the full question bank.</p>
    <div className="mt-6 flex flex-wrap gap-3">
      <Button asChild><Link href="/pricing">View plans</Link></Button>
      <Button asChild variant="outline"><Link href="/problems?access=Free">Browse free questions</Link></Button>
    </div>
  </section>
}
