'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Github, LoaderCircle, LogOut, UserRound, X } from 'lucide-react'
import { Button } from './ui/button'

type Session = {
  user: { id: string; displayName: string } | null
  providers: ('github' | 'google')[]
  csrfToken: string
}

const providerNames = { github: 'GitHub', google: 'Google' }

export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const [session, setSession] = useState<Session | null>()
  const [signingOut, setSigningOut] = useState(false)
  const [message, setMessage] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)

  const refresh = useCallback(() => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    return fetch('/api/session', { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then((data: Session | null) => {
        if (!controller.signal.aborted) setSession(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setSession(null)
      })
  }, [])

  useEffect(() => {
    const failed = new URLSearchParams(window.location.search).get('auth') === 'error'
    if (failed) dialog.current?.showModal()
    void refresh().then(() => {
      if (failed && dialog.current?.open) setMessage('Sign-in didn’t finish. Try again or continue as a guest.')
    })
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      request.current?.abort()
    }
  }, [refresh])

  async function signOut() {
    if (!session?.user) return
    setSigningOut(true)
    request.current?.abort()
    try {
      const response = await fetch('/api/logout', {
        method: 'POST', headers: { 'X-CSRF-TOKEN': session.csrfToken },
      })
      if (response.status !== 204) throw new Error()
      dialog.current?.close()
      setSession(undefined)
    } catch {
      setMessage('Sign-out could not be confirmed. Check your connection and try again.')
    } finally {
      await refresh()
      setSigningOut(false)
    }
  }

  const user = session?.user
  const enabled = Boolean(session?.providers.length)
  const label = user ? user.displayName : enabled ? 'Sign in' : 'Guest'
  const title = user ? 'Your account' : enabled ? 'Sign in to QuantRounds' : 'Guest mode'

  return <>
    <Button variant="ghost" className="account-button" aria-label={user ? 'Your account' : title}
      aria-haspopup="dialog" title={title}
      onClick={() => { dialog.current?.showModal(); void refresh() }}>
      {user ? <span className="grid size-7 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
        {Array.from(user.displayName)[0]?.toUpperCase()}
      </span> : <UserRound size={17} />}
      {!compact && <span className="max-w-28 truncate">{label}</span>}
    </Button>

    <dialog ref={dialog} aria-labelledby="account-title"
      className="m-auto w-[min(92%,420px)] rounded-2xl border border-[#303841] bg-[#10151b] p-7 text-foreground shadow-2xl backdrop:bg-black/70"
      onClose={() => {
        setMessage('')
        const url = new URL(window.location.href)
        if (url.searchParams.get('auth') === 'error') {
          url.searchParams.delete('auth')
          window.history.replaceState(window.history.state, '', url)
        }
      }}>
      <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="Close" onClick={() => dialog.current?.close()}>
        <X size={18}/>
      </Button>
      <span className="topic-icon"><UserRound size={22} /></span>
      <h2 id="account-title" className="mt-5 text-2xl">{title}</h2>
      {message && <p role="alert" className="mt-4 text-sm text-[#ffb693]">{message}</p>}
      <div className="mt-3 space-y-4 text-[15px] leading-relaxed text-muted-foreground">
        {session === undefined ? <p role="status">Checking your session…</p> : <>
          {user ? <p>Signed in as <strong className="break-words text-white">{user.displayName}</strong>.</p>
            : session === null ? <p>Accounts are temporarily unavailable. You can still practice as a guest.</p>
            : !enabled && <p>Sign-in hasn’t been set up on this server. You can practice all five challenges without an account.</p>}
          <p>Drafts, bookmarks, and solved problems stay in this browser, even when you sign in.</p>
          {user ? <Button variant="outline" className="mt-2 w-full" disabled={signingOut} onClick={signOut}>
            {signingOut ? <LoaderCircle className="animate-spin" size={16} /> : <LogOut size={16} />} Sign out
          </Button> : <div className="grid gap-3 pt-2">
            {session?.providers.map(provider => <Button key={provider} asChild variant="outline" className="h-11 bg-[#181e26]">
              <a href={'/oauth2/authorization/' + provider}>
                {provider === 'github' ? <Github size={17}/> : <span aria-hidden="true" className="text-lg font-semibold">G</span>}
                Continue with {providerNames[provider]}
              </a>
            </Button>)}
            {session === null && <Button variant="outline" onClick={() => { setSession(undefined); void refresh() }}>Retry connection</Button>}
            <Button variant={enabled ? 'ghost' : 'default'} onClick={() => dialog.current?.close()}>Continue as guest</Button>
          </div>}
        </>}
      </div>
    </dialog>
  </>
}
