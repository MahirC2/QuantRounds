import answers from '../../../../../content/trading-answers.json'
import { checkTraderAnswer } from '@/lib/quant-trader'
import { privateHeaders, readJsonBody, reject } from '@/lib/submission-proxy'
import { problemSlug, submissionId } from '@/lib/submissions'
import { traderGrade } from '@/lib/trader-grade'

export async function POST(request: Request) {
  const owner = request.headers.get('X-Progress-Owner')
  if (!owner || (owner !== 'guest' && !submissionId.test(owner))) return reject(403)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reject(400)
  const payload = await readJsonBody(request, 1024)
  if (payload instanceof Response) return payload
  const { id, answer } = payload
  if (Object.keys(payload).length !== 2 || typeof id !== 'string' || id.length > 128 || !problemSlug.test(id)
    || typeof answer !== 'string' || answer.length > 32) return reject(400)

  const backend = process.env.BACKEND_URL
  const csrf = request.headers.get('X-CSRF-TOKEN')
  if (!backend && !csrf && owner === 'guest') {
    // The standalone app supports guest practice without an account service.
    if (!Object.hasOwn(answers, id)) return reject(404)
    const key = answers[id as keyof typeof answers]
    const verdict = checkTraderAnswer(answer, key.answer, key.unit)
    return Response.json({ verdict, firstCorrectAt: verdict === 'correct' ? new Date().toISOString() : null },
      { headers: privateHeaders })
  }
  if (!csrf) return reject(403)
  const headers = new Headers({ 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, 'X-Progress-Owner': owner })
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)(QRSESSION=[a-zA-Z0-9._-]+)(?=;|$)/)
  if (cookie) headers.set('Cookie', cookie[1])
  try {
    const response = await fetch(new URL('/api/trading/grade', backend || 'http://127.0.0.1:8080'), {
      method: 'POST', body: JSON.stringify({ id, answer }), headers, cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(10_000),
    })
    if ([400, 401, 402, 403, 404, 413, 429].includes(response.status)) return reject(response.status)
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return reject(503)
    const grade = traderGrade(await response.json())
    return grade ? Response.json(grade, { headers: privateHeaders }) : reject(503)
  } catch {
    return reject(503)
  }
}
