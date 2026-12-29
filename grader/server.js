import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { Worker } from 'node:worker_threads'

const maxBody = 192 * 1024
const maxResults = 32
const resultTTL = 120_000

// Implement only the local C++20 operations needed by the API. Never forward
// user-provided flags, files, callbacks, environment variables or credentials.
function parseSource(buffer) {
  const job = JSON.parse(buffer.toString('utf8'))
  if (job?.language_id !== 54 || job.enable_network !== false ||
      job.compiler_options !== '-std=c++20' || typeof job.source_code !== 'string') return
  const bytes = Buffer.from(job.source_code, 'base64')
  if (!bytes.length || bytes.toString('base64') !== job.source_code) return
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

// Worker execution may block synchronously in WebAssembly, so both timers
// belong to the HTTP thread. All guest state dies with this worker.
function launch(source, done) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), {
    workerData: source,
    env: {},
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: 192, maxYoungGenerationSizeMb: 32 },
  })
  worker.stdout.resume()
  worker.stderr.resume()

  let finished = false
  // A cold compiler can take much longer than the program itself. A stalled
  // toolchain is a grader failure, unrelated to the learner's runtime.
  let timer = setTimeout(() => finish(13), 60_000)
  function finish(id, stdout = null) {
    if (finished) return
    finished = true
    clearTimeout(timer)
    worker.terminate().then(() => done({ status: { id }, stdout }))
  }
  worker.on('message', message => {
    if (finished) return
    if (message.running) {
      clearTimeout(timer)
      timer = setTimeout(() => finish(5), 3_000)
    } else {
      finish(message.id, message.stdout)
    }
  })
  worker.once('error', () => finish(13))
  worker.once('exit', () => finish(13))
  return () => finish(13)
}

export function createGrader() {
  const results = new Map()
  let active
  const server = createServer({
    headersTimeout: 5000, requestTimeout: 10_000, connectionsCheckingInterval: 1000,
  }, async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    function send(status, json) {
      response.writeHead(status, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify(json))
    }
    const [path, query] = request.url.split('?', 2)
    if (request.method === 'GET' && path === '/health') {
      response.writeHead(200, { 'Content-Type': 'text/plain' })
      return response.end('OK')
    }
    if (new URLSearchParams(query).get('base64_encoded') !== 'true') return send(400)
    if (request.method === 'GET' && path.startsWith('/submissions/')) {
      const token = path.slice('/submissions/'.length)
      if (active?.token === token) return send(200, { status: { id: 2 }, stdout: null })
      const result = results.get(token)
      return result ? send(200, result) : send(404)
    }
    if (request.method !== 'POST' || path !== '/submissions') return send(404)
    if (active) return send(429)
    if (Number(request.headers['content-length']) > maxBody) return send(413)

    let size = 0
    const chunks = []
    let source
    try {
      for await (const chunk of request) {
        size += chunk.length
        if (size > maxBody) return send(413)
        chunks.push(chunk)
      }
      source = parseSource(Buffer.concat(chunks))
    } catch {
      return send(400)
    }
    if (!source) return send(422)
    // A second request can finish uploading while the first is starting.
    if (active) return send(429)

    const token = randomUUID()
    try {
      const cancel = launch(source, result => {
        active = undefined
        if (results.size >= maxResults) results.delete(results.keys().next().value)
        results.set(token, result)
        setTimeout(() => results.delete(token), resultTTL).unref()
      })
      active = { token, cancel }
      send(201, { token })
    } catch {
      send(503)
    }
  })
  server.maxConnections = 32
  server.on('close', () => active?.cancel())
  return server
}

if (import.meta.main) createGrader().listen(2358, '0.0.0.0')
