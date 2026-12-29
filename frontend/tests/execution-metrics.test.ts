import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ExecutionMetrics } from '../src/components/execution-metrics'
import type { Submission } from '../src/lib/submissions'

const base: Submission = {
  id: '12345678-abcd-4321-9def-0123456789ab',
  slug: 'market-data-gap', status: 'ACCEPTED', passed: 12, total: 12,
}

function render(view: Submission, compact = false) {
  return renderToStaticMarkup(createElement(ExecutionMetrics, { view, compact }))
}

test('the result panel and compact history cells label native execution units and scope', () => {
  for (const compact of [true, false]) {
    const html = render({ ...base, timeMs: 1.125, memoryKiB: 1024 }, compact)
    assert.match(html, /CPU time/)
    assert.match(html, /1\.125 ms/)
    assert.match(html, /Peak memory/)
    assert.match(html, /1,024 KiB/)
    assert.match(html, /entire test run/)
  }
})

test('the UI omits missing measurements and preserves a reported zero', () => {
  assert.equal(render(base), '')
  assert.equal(render(base, true), '')
  const cpu = render({ ...base, timeMs: 0 })
  assert.match(cpu, /0 ms/)
  assert.doesNotMatch(cpu, /KiB/)
  const memory = render({ ...base, memoryKiB: 7 }, true)
  assert.match(memory, /7 KiB/)
  assert.doesNotMatch(memory, /\d ms/)
})
