import type { Problem } from './problems'

type Reply =
  | { type: 'compiling' }
  | { type: 'running'; index: number }
  | { type: 'done'; outputs: string[] }
  | { type: 'error'; message: string }

// Only the trusted calls go into the harness. Expected answers stay in the UI.
function program(source: string, cases: Problem['cases']) {
  const calls = cases.map(({ expression }, index) =>
    `case ${index}: std::cout << (${expression}) << '\\n'; break;`,
  )
  return `#include <iostream>
#line 1 "solution.cpp"
${source}
#line 1 "tests.cpp"
int main() {
  int index;
  if (!(std::cin >> index)) return 1;
  switch (index) {
    ${calls.join('\n    ')}
    default: return 1;
  }
}`
}

export function createRunner() {
  let worker: Worker | undefined
  let cancel: ((reason: string) => void) | undefined

  function dispose() {
    worker?.terminate()
    worker = undefined
    cancel?.('Run cancelled.')
  }

  function run(
    source: string,
    cases: Problem['cases'],
    onStatus: (message: string) => void,
  ): Promise<string[]> {
    if (cancel) return Promise.reject(new Error('A run is already in progress.'))
    return new Promise((resolve, reject) => {
      const cold = !worker
      const current = (worker ??= new Worker('/runner.js'))
      let timer: ReturnType<typeof setTimeout>
      function finish() {
        clearTimeout(timer)
        current.onmessage = current.onerror = current.onmessageerror = null
        cancel = undefined
      }
      function fail(message: string) {
        finish()
        reject(new Error(message))
      }
      function stop(message: string) {
        fail(message)
        dispose()
      }
      // Timeouts have to live off the worker thread, which user code may block.
      function stage(status: string, limit: number, timeout: string) {
        clearTimeout(timer)
        timer = setTimeout(() => stop(timeout), limit)
        onStatus(status)
      }

      cancel = fail
      current.onerror = (event) => stop(event.message || 'Could not load the C++ worker.')
      current.onmessageerror = () => stop('Could not read the test results.')
      current.onmessage = ({ data }: MessageEvent<Reply>) => {
        switch (data.type) {
          case 'compiling':
            stage('Compiling C++…', 30_000, 'Compilation timed out.')
            break
          case 'running': {
            const n = data.index + 1
            stage(`Running case ${n} of ${cases.length}…`, 3_000, `Case ${n} exceeded 3 seconds.`)
            break
          }
          case 'error':
            fail(data.message)
            break
          case 'done':
            finish()
            resolve(data.outputs)
            break
        }
      }
      if (cold) stage('Loading C++ compiler…', 90_000, 'The compiler download timed out.')
      else stage('Compiling C++…', 30_000, 'Compilation timed out.')
      current.postMessage({ source: program(source, cases), count: cases.length })
    })
  }

  return { run, dispose }
}
