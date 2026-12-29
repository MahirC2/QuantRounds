import { maxSourceBytes, pending, submissionId, submissionView, type Submission } from './submissions'

export class SubmissionFailure extends Error {
  constructor(readonly status: number) {
    super('Submission request failed')
  }
}

async function request(path: string, signal: AbortSignal, options: RequestInit = {}) {
  const response = await fetch(path, {
    ...options, cache: 'no-store', redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  })
  if (!response.ok) throw new SubmissionFailure(response.status)
  return response.json()
}

// Only an explicit Submit action may create a job. A failed POST could have
// reached the queue, so polling and network recovery never repeat it.
export async function enqueue(slug: string, source: string, signal: AbortSignal, owner = 'guest') {
  if (new TextEncoder().encode(source).length > maxSourceBytes) throw new SubmissionFailure(413)
  const { csrfToken, user } = await request('/api/session', signal)
  if (!csrfToken || typeof csrfToken !== 'string' || (user?.id ?? 'guest') !== owner) throw new SubmissionFailure(403)
  signal.throwIfAborted()
  const view = submissionView(await request('/api/submissions', signal, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'X-Progress-Owner': owner },
    body: JSON.stringify({ slug, source }),
  }))
  if (!view || view.slug !== slug) throw new SubmissionFailure(503)
  return view
}

function wait(milliseconds: number, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, milliseconds)
    function abort() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function pollSubmission(
  slug: string, id: string, signal: AbortSignal, update: (view: Submission) => void,
) {
  if (!submissionId.test(id)) throw new SubmissionFailure(404)
  const started = Date.now()
  let previous: Submission['status'] | undefined
  for (;;) {
    signal.throwIfAborted()
    const view = submissionView(await request('/api/submissions/' + id, signal))
    if (!view || view.slug !== slug || view.id !== id) throw new SubmissionFailure(503)
    signal.throwIfAborted()
    if (view.status !== previous) update(view)
    if (!pending(view)) return
    previous = view.status
    const elapsed = Date.now() - started
    if (elapsed > 270_000) throw new SubmissionFailure(408)
    await wait(elapsed < 10_000 ? 1000 : 3500, signal)
  }
}
