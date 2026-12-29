// Run with Node 24 after npm ci in frontend/. Only repository reference solutions
// enter this offline WebAssembly check. No submission service is involved.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const frontend = new URL('../../../frontend/', import.meta.url)
const publicDir = new URL('content/problems/', frontend)
const gradingDir = new URL('../main/resources/grading/', import.meta.url)
const { createCompiler } = createRequire(new URL('package.json', frontend))('@live-codes/clang-wasm')

function filenames(dir) {
  return readdirSync(dir).filter(filename => filename.endsWith('.json')).sort()
}

function read(dir, filename) {
  return JSON.parse(readFileSync(new URL(filename, dir), 'utf8'))
}

test('grade the reference solutions against every public and private case', async t => {
  const entries = filenames(publicDir)
  assert.ok(entries.length > 0)
  assert.deepEqual(filenames(gradingDir), entries)
  const compiler = await createCompiler('cpp', { std: 'gnu++20', compileArgs: ['-O0'] })
  t.after(() => compiler.dispose())

  for (const filename of entries) {
    await t.test(filename, async () => {
      const problem = read(publicDir, filename)
      const grading = read(gradingDir, filename)
      assert.equal(grading.functionName, problem.functionName)
      assert.equal(grading.cases.length, 5)
      const cases = [...problem.cases, ...grading.cases]
      const seen = new Set()
      const calls = cases.map(({ input, expected }) => {
        assert.match(expected, /^-?\d+$/)
        const key = JSON.stringify(JSON.parse('[' + input + ']'))
        assert.ok(!seen.has(key), 'Each test must use distinct arguments')
        seen.add(key)
        const args = input.replaceAll('[', '{').replaceAll(']', '}')
        return `std::cout << ${problem.functionName}(${args}) << '\\n';`
      })
      const program = `#include <iostream>\n${problem.reference}\nint main() {\n${calls.join('\n')}\n}\n`
      const result = await compiler.run(program)
      assert.equal(result.exitCode, 0, 'Reference solution must compile and exit successfully')
      const lines = result.stdout.replace(/\r?\n$/, '').split(/\r?\n/)
      assert.equal(lines.length, cases.length)
      cases.forEach(({ expected }, i) => assert.equal(lines[i], expected, 'Case ' + (i + 1)))
    })
  }
})
