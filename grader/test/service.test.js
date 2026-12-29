import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createGrader } from '../server.js'

test('isolated C++20 grader', async t => {
  const server = createGrader().listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const endpoint = base + '/submissions?base64_encoded=true&wait=false'
  function post(source, overrides = {}) {
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source_code: Buffer.from(source).toString('base64'),
        language_id: 54,
        compiler_options: '-std=c++20',
        enable_network: false,
        cpu_time_limit: 2, wall_time_limit: 3, memory_limit: 131072, max_file_size: 16,
        ...overrides,
      }),
    })
  }
  async function submit(source) {
    const response = await post(source)
    assert.equal(response.status, 201)
    const { token } = await response.json()
    assert.match(token, /^[a-f0-9-]{36}$/)
    return base + '/submissions/' + token + '?base64_encoded=true&fields=status,stdout'
  }
  async function result(url) {
    const deadline = Date.now() + 70_000
    while (Date.now() < deadline) {
      const response = await fetch(url)
      assert.equal(response.status, 200)
      const data = await response.json()
      if (data.status.id !== 2) return data
      await delay(100)
    }
    assert.fail('Job timed out')
  }

  await t.test('rejects unsupported jobs and limits request size', async () => {
    assert.equal((await fetch(base + '/health')).status, 200)
    assert.equal((await fetch(base + '/submissions/missing?base64_encoded=true')).status, 404)
    assert.equal((await fetch(endpoint, { method: 'POST', body: 'x' })).status, 400)
    assert.equal((await post('x', { source_code: '???' })).status, 422)
    assert.equal((await post('x', { language_id: 50 })).status, 422)
    assert.equal((await post('x', { compiler_options: 'unexpected' })).status, 422)
    assert.equal((await post('x', { enable_network: true })).status, 422)
    assert.equal((await post('x'.repeat(150_000))).status, 413)
  })

  await t.test('runs one guest with an empty filesystem and returns only base64 stdout', async () => {
    const url = await submit(`#include <cstdio>
#include <cstdlib>
#include <vector>
int main() {
    static_assert(__cplusplus >= 202002L);
    if (std::getenv("PATH") || std::fopen("/app/package.json", "r")) return 7;
    std::vector<int> values{42, -1};
    for (int n : values) std::printf("%d\\n", n);
    std::fprintf(stderr, "private error");
}`)
    assert.equal((await post('int main(){}')).status, 429)
    assert.deepEqual(await result(url), {
      status: { id: 3 }, stdout: Buffer.from('42\n-1\n').toString('base64'),
    })
  })

  for (const [label, source, id] of [
    ['compiler errors omit diagnostics', '#error private harness', 6],
    ['nonzero exit codes omit partial output', '#include <cstdio>\nint main(){ puts("private"); return 1; }', 11],
    ['output limit covers stdout and stderr together',
      '#include <cstdio>\nint main(){ for(int i=0;i<9000;++i){ putchar(65); fputc(65, stderr); } }', 11],
    ['infinite loop is terminated out of thread', 'int main(){volatile int n=0; for (;;) n=1;}', 5],
  ]) {
    await t.test(label, async () => {
      assert.deepEqual(await result(await submit(source)), { status: { id }, stdout: null })
    })
  }
})
