import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { progressPayload, type ProgressItem } from '../src/lib/progress-data'
import { ProgressStore } from '../src/lib/progress-store'

const id = '11111111-1111-1111-1111-111111111111'
const other = '22222222-2222-2222-2222-222222222222'
const slug = 'market-data-gap'
const at = '2026-12-29T13:45:00Z'
const remote: ProgressItem = {
  slug, draft: 'original', revision: 1, updatedAt: at, bookmarked: false, practiced: false,
}

function fakeAccount(t: TestContext, items: ProgressItem[] = [remote]) {
  const state = {
    userId: id as string | null,
    progressOwner: null as string | null,
    sessionStatus: 200,
    items: [...items],
    puts: [] as Record<string, unknown>[],
    status: 200,
    beforeRead: async () => {},
    beforeWrite: async () => {},
  }
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    if (path === '/api/session') return Response.json({
      user: state.userId ? { id: state.userId, displayName: 'Trader' } : null, providers: [], csrfToken: 'token',
    }, { status: state.sessionStatus })
    if (path === '/api/progress') {
      const response = Response.json({
        accountId: state.progressOwner ?? state.userId, items: state.items, counts: [], activity: [],
      })
      await state.beforeRead()
      return response
    }
    assert.equal(path, '/api/progress/' + slug)
    assert.equal(init.method, 'PUT')
    assert.equal(new Headers(init.headers).get('X-CSRF-TOKEN'), 'token')
    const body = JSON.parse(String(init.body))
    state.puts.push(body)
    const item = state.items[0]
    if (state.status !== 200) return new Response(null, { status: state.status })
    if (body.revision !== (item?.revision ?? 0)) return new Response(null, { status: 409 })
    const updated = { ...remote, ...item, ...body, revision: body.revision + 1 }
    state.items = [updated]
    await state.beforeWrite()
    return Response.json(updated)
  })
  return state
}

test('account projection rejects invalid counts and omits unknown response fields', () => {
  const daily = { date: '2026-12-29', count: 1 }
  const totals = { slug, accepted: 1, attempted: 1, lastSubmittedAt: at }
  const value = { accountId: id, items: [remote], activity: [daily], counts: [totals] }
  assert.deepEqual(progressPayload({
    ...value, extra: 'private', items: [{ ...remote, secret: 'x' }], counts: [{ ...totals, owner: 'x' }],
  }), value)
  assert.equal(progressPayload({ ...value, counts: [{ ...totals, accepted: 2 }] }), undefined)
  assert.equal(progressPayload({ ...value, items: [{ ...remote, draft: 'ü'.repeat(16385) }] }), undefined)
  assert.equal(progressPayload({ ...value, activity: [null] }), undefined)
})

test('loading, focus refresh and account switching preserve dirty edits only for the right user', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  assert.equal(store.snapshot().ready, false)
  await store.refresh()
  store.edit(id, slug, { draft: 'in progress' })
  await store.refresh()
  assert.equal(store.snapshot().items[0].draft, 'in progress')
  server.userId = other
  server.items = []
  await store.refresh()
  store.edit(id, slug, { draft: 'stale tab' })
  await store.flush()
  assert.deepEqual(server.puts, [])
  assert.deepEqual(store.snapshot().items, [])
  assert.equal(store.snapshot().user?.id, other)
  server.userId = null
  await store.refresh()
  assert.equal(store.snapshot().user, null)
})

test('an older progress request cannot replace a new account loaded by a later refresh', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  const started = Promise.withResolvers<void>()
  const finish = Promise.withResolvers<void>()
  server.beforeRead = () => {
    started.resolve()
    return finish.promise
  }
  const pending = store.refresh()
  await started.promise
  assert.equal(store.snapshot().ready, false)
  server.userId = other
  server.items = [{ ...remote, draft: 'other account' }]
  server.beforeRead = async () => {}
  await store.refresh()
  finish.resolve()
  await pending
  assert.equal(store.snapshot().user?.id, other)
  assert.equal(store.snapshot().items[0].draft, 'other account')
})

test('an identity change between session and progress reads prompts one recheck and never mixes drafts', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  await store.refresh()
  let reads = 0
  server.beforeRead = async () => { reads++ }
  server.progressOwner = other
  server.items = [{ ...remote, draft: 'other account' }]
  await store.refresh()
  assert.equal(reads, 2)
  assert.equal(store.snapshot().error, true)
  assert.deepEqual(store.snapshot().items, [])
  store.edit(id, slug, { draft: 'wrong user' })
  server.userId = other
  await store.refresh()
  assert.equal(store.snapshot().user?.id, other)
  assert.equal(store.snapshot().items[0].draft, 'other account')
  assert.deepEqual(server.puts, [])
})

test('a temporary session outage hides private progress and preserves unsaved edits for the same owner', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  await store.refresh()
  store.edit(id, slug, { draft: 'pending offline edit' })
  server.sessionStatus = 503
  await store.refresh()
  assert.equal(store.snapshot().sessionUnavailable, true)
  assert.equal(store.snapshot().error, true)
  assert.deepEqual(store.snapshot().items, [])
  assert.equal(await store.flush(), false)
  assert.deepEqual(server.puts, [])
  server.sessionStatus = 200
  await store.refresh()
  assert.equal(store.snapshot().items[0].draft, 'pending offline edit')
  assert.equal(await store.flush(), true)
  assert.equal(server.items[0].draft, 'pending offline edit')
})

test('a delayed focus refresh cannot roll back a draft that saved after its read', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  await store.refresh()
  const started = Promise.withResolvers<void>()
  const finish = Promise.withResolvers<void>()
  server.beforeRead = () => {
    started.resolve()
    return finish.promise
  }
  const pending = store.refresh()
  await started.promise
  store.edit(id, slug, { draft: 'newer' })
  assert.equal(await store.flush(), true)
  finish.resolve()
  await pending
  assert.equal(store.snapshot().items[0].revision, 2)
  assert.equal(store.snapshot().items[0].draft, 'newer')
})

test('writes serialize latest draft, bookmark and practice changes with the latest revision', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  await store.refresh()
  const gate = Promise.withResolvers<void>()
  server.beforeWrite = () => gate.promise
  store.edit(id, slug, { draft: 'first' })
  store.edit(id, slug, { draft: 'second' })
  const saving = store.flush()
  store.edit(id, slug, { draft: 'original', bookmarked: true, practiced: true })
  assert.equal(store.snapshot().items[0].bookmarked, true)
  gate.resolve()
  assert.equal(await saving, true)
  assert.deepEqual(server.puts, [
    { accountId: id, revision: 1, draft: 'second' },
    { accountId: id, revision: 2, draft: 'original', bookmarked: true, practiced: true },
  ])
  assert.equal(store.snapshot().items[0].revision, 3)
  assert.equal(store.snapshot().status.get(slug), 'saved')
})

test('a late save cannot repopulate an account after sign-out', async t => {
  const server = fakeAccount(t)
  const gate = Promise.withResolvers<void>()
  server.beforeWrite = () => gate.promise
  const store = new ProgressStore()
  await store.refresh()
  store.edit(id, slug, { draft: 'private code' })
  const saving = store.flush()
  server.userId = null
  await store.refresh()
  gate.resolve()
  await saving
  assert.deepEqual(store.snapshot().items, [])
  assert.equal(store.snapshot().user, null)
})

test('a draft conflict requires a decision and never overwrites other fields', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  await store.refresh()
  server.items = [{ ...remote, draft: 'other device', revision: 2, bookmarked: true }]
  store.edit(id, slug, { draft: 'mine' })
  assert.equal(await store.flush(), false)
  assert.equal(store.snapshot().status.get(slug), 'conflict')
  assert.equal(store.snapshot().items[0].draft, 'mine')
  assert.equal(await store.retrySync(), false)
  assert.equal(server.puts.length, 1)
  store.resolve(id, slug, 'local')
  assert.equal(await store.flush(), true)
  assert.deepEqual(server.puts[1], { accountId: id, revision: 2, draft: 'mine' })
  assert.equal(store.snapshot().items[0].bookmarked, true)
  server.items = [{ ...remote, draft: 'newer', revision: 4 }]
  store.edit(id, slug, { draft: 'mine again' })
  await store.flush()
  store.resolve(id, slug, 'remote')
  assert.equal(await store.flush(), true)
  assert.equal(store.snapshot().items[0].draft, 'newer')
})

test('non-overlapping saves rebase, temporary failures retry, oversized drafts stay local', async t => {
  const server = fakeAccount(t)
  const store = new ProgressStore()
  await store.refresh()
  server.items = [{ ...remote, revision: 2, bookmarked: true }]
  store.edit(id, slug, { draft: 'mine' })
  assert.equal(await store.flush(), true)
  assert.equal(store.snapshot().items[0].bookmarked, true)
  assert.equal(store.snapshot().items[0].draft, 'mine')
  server.status = 503
  store.edit(id, slug, { bookmarked: false })
  assert.equal(await store.flush(), false)
  assert.ok(store.snapshot().syncFailed)
  server.status = 200
  assert.equal(await store.retrySync(), true)
  assert.equal(store.snapshot().items[0].bookmarked, false)
  store.edit(id, slug, { draft: 'ü'.repeat(16_385) })
  assert.equal(await store.flush(), false)
  assert.equal(store.snapshot().status.get(slug), 'too-large')
  assert.equal(server.items[0].draft, 'mine')
})

test('explicit guest import rejects existing account drafts, empty or oversized entries and foreign owners', async t => {
  const server = fakeAccount(t, [])
  const store = new ProgressStore()
  await store.refresh()
  assert.equal(await store.importDraft(other, slug, 'guest'), false)
  assert.equal(await store.importDraft(id, slug, '  '), false)
  assert.equal(await store.importDraft(id, slug, 'x'.repeat(32769)), false)
  assert.equal(await store.importDraft(id, slug, 'guest'), true)
  assert.equal(await store.importDraft(id, slug, 'replacement'), false)
  assert.deepEqual(server.puts, [{ accountId: id, revision: 0, draft: 'guest' }])
})

test('a new account draft arriving during guest import wins without prompting an overwrite', async t => {
  const server = fakeAccount(t, [])
  const store = new ProgressStore()
  await store.refresh()
  server.items = [remote]
  assert.equal(await store.importDraft(id, slug, 'guest'), false)
  assert.equal(store.snapshot().items[0].draft, remote.draft)
  assert.equal(store.snapshot().status.get(slug), 'saved')
  assert.equal(server.puts.length, 1)
})
