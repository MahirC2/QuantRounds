'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { ChartNoAxesColumn, Github, LoaderCircle, LogOut, UserRound, X } from 'lucide-react'
import { useAccountProgress } from '@/lib/storage'
import { Button } from './ui/button'

const providerNames = { github: 'GitHub', google: 'Google' }

export function AccountMenu({ compact = false, invitation = false }: { compact?: boolean; invitation?: boolean }) {
  const { user, ready, providers, csrfToken, sessionUnavailable, refresh, flush } = useAccountProgress()
  const [signingOut, setSigningOut] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [message, setMessage] = useState('')
  const heading = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const label = user ? user.displayName : providers.length ? 'Sign in' : 'Guest'
  const title = user ? 'Your account' : providers.length ? 'Sign in to QuantRounds' : 'Guest mode'

  useEffect(() => {
    if (invitation || new URLSearchParams(window.location.search).get('auth') !== 'error') return
    dialog.current?.showModal()
    queueMicrotask(() => setMessage('Sign-in didn’t finish. Try again or continue as a guest.'))
  }, [invitation])

  async function signOut() {
    if (!user || signingOut) return
    setSigningOut(true)
    try {
      if (!discard && !await flush()) {
        setMessage('Some edits haven’t synced. Return to your draft to resolve them or sign out and discard those edits.')
        setDiscard(true)
        return
      }
      const response = await fetch('/api/logout', {
        method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken }, redirect: 'error',
      })
      if (response.status !== 204) throw new Error()
      // Discard all account-scoped state, including the editor and its undo stack.
      window.location.replace(window.location.pathname)
    } catch {
      setMessage('Sign-out could not be confirmed. Check your connection and try again.')
      await refresh()
    } finally {
      setSigningOut(false)
    }
  }

  return <>
    <Button variant={invitation ? 'outline' : 'ghost'} className={invitation ? '' : 'account-button'}
      aria-label={invitation ? 'Sign in to sync' : title} aria-haspopup="dialog" title={title}
      onClick={() => {
        dialog.current?.showModal()
        if (new URLSearchParams(window.location.search).get('auth') !== 'error') setMessage('')
        void refresh()
      }}>
      {user ? <span className="grid size-7 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
        {Array.from(user.displayName)[0]?.toUpperCase()}
      </span> : <UserRound size={17} />}
      {!compact && <span className="max-w-32 truncate">{invitation ? 'Sign in to sync' : label}</span>}
    </Button>
    <dialog ref={dialog} aria-labelledby={heading}
      className="m-auto w-[min(92%,420px)] rounded-2xl border border-[#303841] bg-[#10151b] p-7 text-foreground shadow-2xl backdrop:bg-black/70"
      onClose={() => {
        setMessage('')
        setDiscard(false)
        const url = new URL(window.location.href)
        if (url.searchParams.get('auth') === 'error') {
          url.searchParams.delete('auth')
          window.history.replaceState(null, '', url)
        }
      }}>
      <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="Close" onClick={() => dialog.current?.close()}>
        <X size={18}/>
      </Button>
      <span className="topic-icon"><UserRound size={22} /></span>
      <h2 id={heading} className="mt-5 text-2xl">{title}</h2>
      {message && <p role="alert" className="mt-4 text-sm text-[#ffb693]">{message}</p>}
      <div className="mt-3 space-y-4 text-[15px] leading-relaxed text-muted-foreground">
        {!ready ? <p role="status">Checking your session…</p> : user ? <>
          <p>Signed in as <strong className="break-words text-white">{user.displayName}</strong>.</p>
          <p>Drafts, bookmarks and submitted solutions are saved to this account.</p>
          <Button asChild variant="outline" className="w-full"><Link href="/dashboard" onClick={() => dialog.current?.close()}>
            <ChartNoAxesColumn size={16}/> View dashboard
          </Link></Button>
          <Button variant="ghost" className="w-full" disabled={signingOut} onClick={signOut}>
            {signingOut ? <LoaderCircle className="animate-spin" size={16} /> : <LogOut size={16} />}
            {discard ? 'Discard unsynced edits and sign out' : 'Sign out'}
          </Button>
        </> : <>
          {sessionUnavailable ? <p>Accounts are temporarily unavailable. You can still practice as a guest.</p>
            : !providers.length ? <p>Sign-in hasn’t been set up on this server. Your guest progress stays in this browser.</p>
            : <p>Sign in to sync drafts, bookmarks and submission history. You can choose which guest drafts to import from your dashboard.</p>}
          <div className="grid gap-3 pt-2">
            {providers.map(provider => <Button key={provider} asChild variant="outline" className="h-11 bg-[#181e26]">
              <a href={'/oauth2/authorization/' + provider}>
                {provider === 'github' ? <Github size={17}/> : <span aria-hidden="true" className="text-lg font-semibold">G</span>}
                Continue with {providerNames[provider]}
              </a>
            </Button>)}
            {sessionUnavailable && <Button variant="outline" onClick={() => void refresh()}>Retry connection</Button>}
            <Button variant={providers.length ? 'ghost' : 'default'} onClick={() => dialog.current?.close()}>Continue as guest</Button>
          </div>
        </>}
      </div>
    </dialog>
  </>
}
