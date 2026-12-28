// Only forward the known public probe. Resolve the backend at runtime so one
// standalone frontend build works in Compose and on a developer machine.
export async function GET() {
  try {
    const url = new URL('/api/health', process.env.BACKEND_URL || 'http://127.0.0.1:8080')
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
    })
    if (response.ok) {
      const { status, service } = await response.json()
      if (status === 'UP' && service === 'quantrounds-api') {
        return Response.json({ status, service }, { headers: { 'Cache-Control': 'no-store' } })
      }
    }
  } catch {
    // Keep internal addresses and exception details out of the public response.
  }
  return Response.json({ status: 'UNAVAILABLE', service: 'quantrounds-api' }, {
    status: 503, headers: { 'Cache-Control': 'no-store' },
  })
}
