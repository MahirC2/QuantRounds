import { cookies } from 'next/headers'
import { getProblem } from './problem-source'

async function sessionCookie() {
  const value = (await cookies()).get('QRSESSION')?.value
  return value && /^[a-zA-Z0-9._-]+$/.test(value) ? 'QRSESSION=' + value : undefined
}

export async function getRequestProblem(slug: string) {
  return getProblem(slug, process.env.BACKEND_URL ? await sessionCookie() : undefined)
}

export async function proQuestionAccess(): Promise<boolean | null> {
  const backend = process.env.BACKEND_URL
  if (!backend) return true
  const session = await sessionCookie()
  try {
    const response = await fetch(new URL('/api/billing/access', backend), {
      headers: session ? { Cookie: session } : undefined,
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) return null
    const { proQuestions } = await response.json()
    return typeof proQuestions === 'boolean' ? proQuestions : null
  } catch {
    return null
  }
}
