'use client'

import { Button } from './ui/button'

export function BankNotice({ unavailable }: { unavailable: boolean }) {
  return <section className="wrap section-pad text-center" id="problems">
    <h2>{unavailable ? 'The problem bank is temporarily unavailable' : 'No problems published yet'}</h2>
    {unavailable && <>
      <p className="mt-3 text-muted-foreground">Your drafts are still in this browser. Try reconnecting to the practice service.</p>
      <Button variant="outline" className="mt-6" onClick={() => window.location.reload()}>Try again</Button>
    </>}
  </section>
}
