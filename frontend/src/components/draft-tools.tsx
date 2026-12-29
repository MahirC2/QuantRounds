'use client'

import { useEffect, useRef, useState } from 'react'
import { fetchHistoryDetail, HistoryError } from '@/lib/history'
import { useAccountProgress, type SaveStatus, type useDraft } from '@/lib/storage'
import { Button } from './ui/button'

export const saveLabels: Record<SaveStatus, string> = {
  loading: 'Loading…', local: 'This browser', saving: 'Saving…', saved: 'Synced',
  error: 'Unsaved', conflict: 'Two versions', 'too-large': 'Unsaved',
}

export function DraftAlert({ draft }: { draft: ReturnType<typeof useDraft> }) {
  if (!['error', 'conflict', 'too-large'].includes(draft.status)) return null
  return <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-border bg-amber-300/10 px-4 py-3 text-sm text-amber-200">
    {draft.status === 'conflict' ? <>
      <span className="flex-1 basis-52">This draft changed on another device. Choose which version to keep.</span>
      <Button size="sm" variant="outline" onClick={draft.useRemote}>Load account version</Button>
      <Button size="sm" variant="outline" onClick={draft.keepMine}>Keep my edits</Button>
    </> : draft.status === 'too-large' ? 'Reduce this draft to 32 KiB or less to save it to your account.' : <>
      <span className="flex-1">Draft couldn’t sync. Keep this tab open until it saves.</span>
      <Button size="sm" variant="outline" onClick={draft.retry}>Retry</Button>
    </>}
  </div>
}

type RestoreProps = { id: string; signedIn: boolean; slug: string; saveCode: (source: string) => void }

// Opening a link should never replace code without an explicit decision.
export function RestoreSubmission({ id, signedIn, slug, saveCode }: RestoreProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [code, setCode] = useState<string>()
  const [error, setError] = useState(false)
  const { refresh } = useAccountProgress()
  useEffect(() => {
    dialog.current?.showModal()
    if (!signedIn) return
    const controller = new AbortController()
    fetchHistoryDetail(id, controller.signal).then(item => {
      if (controller.signal.aborted) return
      if (item.slug === slug && item.source) setCode(item.source)
      else setError(true)
    }).catch(reason => {
      if (controller.signal.aborted) return
      setError(true)
      if (reason instanceof HistoryError && [401, 403].includes(reason.status)) void refresh()
    })
    return () => controller.abort()
  }, [id, slug, signedIn, refresh])

  return <dialog ref={dialog} aria-labelledby="restore-heading" onClose={() => {
    const url = new URL(window.location.href)
    url.searchParams.delete('submission')
    window.history.replaceState(null, '', url)
  }} className="m-auto w-[min(92%,560px)] rounded-xl border border-border bg-[#13191e] p-6 text-white backdrop:bg-black/70">
    <h2 id="restore-heading" className="text-xl">Restore submitted code?</h2>
    <p className="mt-3 mb-4 text-sm text-muted-foreground" role="status">
      {!signedIn ? 'Sign in to the account that made this submission to restore it.'
        : error ? 'This submission is unavailable for this problem or account.'
        : code ? 'Restoring this solution replaces your current draft and saves the change to your account.'
        : 'Loading submitted code…'}
    </p>
    {code && <pre className="mb-5 max-h-[45dvh] overflow-auto rounded-lg bg-background p-4 text-xs leading-5"><code>{code}</code></pre>}
    <form method="dialog" className="flex flex-wrap justify-end gap-2">
      <Button variant="outline">Keep draft</Button>
      {code && <Button onClick={() => saveCode(code)}>Restore code</Button>}
    </form>
  </dialog>
}
