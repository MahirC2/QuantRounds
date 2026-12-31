import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { createContext, runInContext } from 'node:vm'
import { incidentInput, marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug, regressionCase } from '../src/lib/market-data-debugging'
import { readBundledProblems } from '../src/lib/problem-source'
import { toProblem } from '../src/lib/problems'
import { createRunner } from '../src/lib/runner'

const bundle = createRequire(import.meta.url).resolve('@live-codes/clang-wasm/iife/toolchain')
const assets = join(dirname(bundle), '../assets')
const script = readFileSync(new URL('../public/runner.js', import.meta.url), 'utf8')

// Run the same worker and pinned browser bundle, serving its fetches from npm.
// Only the trusted JS files enter the context. C++ runs in WASI as in the browser.
class LocalWorker {
  onmessage?: (event: { data: unknown }) => void
  private scope = createContext(Object.create(globalThis))

  constructor() {
    Object.assign(this.scope, {
      self: this.scope,
      location: { href: 'https://example.test/runner.js' },
      postMessage: (data: unknown) => this.onmessage?.({ data: structuredClone(data) }),
      importScripts: () => runInContext(readFileSync(bundle, 'utf8'), this.scope),
      fetch: async (url: string) => {
        const { pathname } = new URL(url)
        assert.ok(pathname.startsWith('/clang/'))
        return new Response(Uint8Array.from(readFileSync(join(assets, pathname.slice(7)))))
      },
    })
    runInContext(script, this.scope)
  }

  postMessage(data: unknown) {
    void this.scope.onmessage({ data })
  }

  terminate() {
    this.onmessage = undefined
  }
}

test('C++ practice runner', async (t) => {
  const problems = (await readBundledProblems()).map(toProblem)
  const runner = createRunner()
  Object.assign(globalThis, { Worker: LocalWorker })
  t.after(() => {
    runner.dispose()
    Reflect.deleteProperty(globalThis, 'Worker')
  })
  // Generated references use distinct function names and can share a compilation.
  const generatedPrefixes = ['stream-', 'systems-']
  const isGenerated = ({ slug }: { slug: string }) => generatedPrefixes.some(prefix => slug.startsWith(prefix))
  const authored = problems.filter(problem => !isGenerated(problem))
  const generated = problems.filter(isGenerated)
  for (const problem of authored) {
    await t.test(problem.title, async () => {
      const results = await runner.run(problem.reference, problem.cases, () => {})
      assert.deepEqual(results, problem.cases.map(({ expected }) => expected))
    })
  }
  for (let offset = 0; offset < generated.length; offset += 32) {
    const group = generated.slice(offset, offset + 32)
    await t.test('generated coding references ' + (offset + 1) + '–' + (offset + group.length), async () => {
      const source = group.map(problem => problem.reference).join('\n')
      const cases = group.flatMap(({ slug, cases }) => cases.map(testCase => ({ ...testCase, slug })))
      const outputs = await runner.run(source, cases, () => {})
      assert.equal(outputs.length, cases.length)
      cases.forEach(({ expected, slug, expression }, index) => assert.equal(outputs[index], expected, slug + ' ' + expression))
    })
  }

  for (const [slug, faulty, corrected] of [
    [marketDataDebuggingSlug, '5', '0'],
    [marketDataRecoveryDebuggingSlug, '-1', '12'],
  ] as const) {
    await t.test(slug + ' starter passes routine cases and fails the incident regression', async () => {
      const problem = problems.find(item => item.slug === slug)
      assert.ok(problem)
      const regression = regressionCase(incidentInput(slug), corrected)
      const outputs = await runner.run(problem.starter, [...problem.cases, regression], () => {})
      assert.deepEqual(outputs, [...problem.cases.map(({ expected }) => expected), faulty])
      assert.deepEqual(await runner.run(problem.reference, [regression], () => {}), [corrected])
    })
  }

  await t.test('reports compilation errors with the user\'s line number', async () => {
    const run = runner.run('#error missing solution', problems[0].cases, () => {})
    await assert.rejects(run, error => {
      assert.ok(error instanceof Error)
      assert.match(error.message, /solution\.cpp:1:.*missing solution/)
      assert.doesNotMatch(error.message, /tests\.cpp/)
      return true
    })
  })

  await t.test('limits combined program output', async () => {
    const source = `#include <string>
int loud() { std::cout << std::string(17000, 'x'); return 1; }`
    const run = runner.run(source, [{ expression: 'loud()', input: '', expected: '1' }], () => {})
    await assert.rejects(run, /Case 1: Output exceeded/)
  })
})

test('cancels a busy worker and keeps expected answers out of it', async (t) => {
  let terminated = false
  class BusyWorker {
    postMessage(data: unknown) {
      assert.doesNotMatch(JSON.stringify(data), /private-answer/)
    }
    terminate() {
      terminated = true
    }
  }
  Object.assign(globalThis, { Worker: BusyWorker })
  t.after(() => { Reflect.deleteProperty(globalThis, 'Worker') })

  const runner = createRunner()
  const cases = [{ expression: 'answer()', input: '', expected: 'private-answer' }]
  const run = () => runner.run('int answer() { return 0; }', cases, () => {})
  const pending = run()
  await assert.rejects(run(), /already in progress/)
  runner.dispose()
  await assert.rejects(pending, /cancelled/)
  assert.ok(terminated)
})
