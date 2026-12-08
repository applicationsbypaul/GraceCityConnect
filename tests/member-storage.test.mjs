import test from 'node:test'
import assert from 'node:assert/strict'
import { createMemberStorage } from '../src/memberStorage.ts'

function memory() {
  const data = new Map()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}
test('temporary sign-in survives refresh but not a new browser tab', () => {
  const tab = memory(),
    device = memory()
  const storage = createMemberStorage(
    () => tab,
    () => device,
  )
  storage.choose(false)
  storage.setItem('grace-member', 'temporary-session')
  assert.equal(device.getItem('grace-member'), null)
  assert.equal(
    createMemberStorage(
      () => tab,
      () => device,
    ).getItem('grace-member'),
    'temporary-session',
  )
  assert.equal(createMemberStorage(memory, () => device).getItem('grace-member'), null)
})
test('remembered sign-in survives browser restart and refreshed tokens stay persistent', () => {
  const device = memory(),
    tab = memory()
  const storage = createMemberStorage(
    () => tab,
    () => device,
  )
  storage.choose(true)
  storage.setItem('grace-member', 'initial-session')
  const returning = createMemberStorage(memory, () => device)
  assert.equal(returning.remembered(), true)
  assert.equal(returning.getItem('grace-member'), 'initial-session')
  returning.setItem('grace-member', 'rotated-session')
  assert.equal(device.getItem('grace-member'), 'rotated-session')
  assert.equal(tab.getItem('grace-member'), null)
})
test('sign-out clears member sessions and preferences while preserving unrelated data', () => {
  const device = memory(),
    tab = memory()
  const storage = createMemberStorage(
    () => tab,
    () => device,
  )
  storage.choose(true)
  for (const store of [device, tab]) {
    store.setItem('grace-member', 'session')
    store.setItem('grace-member-user', 'user')
    store.setItem('grace-member-demo', 'demo-session')
    store.setItem('admin-session', 'untouched')
    store.setItem('grace-claim', 'unclaimed-receipt')
  }
  storage.clear()
  assert.equal(storage.remembered(), false)
  for (const store of [device, tab]) {
    assert.equal(store.getItem('grace-member'), null)
    assert.equal(store.getItem('grace-member-user'), null)
    assert.equal(store.getItem('grace-member-demo'), null)
    assert.equal(store.getItem('admin-session'), 'untouched')
    assert.equal(store.getItem('grace-claim'), 'unclaimed-receipt')
  }
  assert.equal(createMemberStorage(memory, () => device).getItem('grace-member'), null)
})
test('switching back to temporary sign-in removes a previously remembered session', () => {
  const device = memory(),
    tab = memory()
  const storage = createMemberStorage(
    () => tab,
    () => device,
  )
  storage.choose(true)
  storage.setItem('grace-member', 'remembered')
  storage.choose(false)
  storage.setItem('grace-member', 'temporary')
  assert.equal(device.getItem('grace-member'), null)
  assert.equal(storage.remembered(), false)
  assert.equal(tab.getItem('grace-member'), 'temporary')
})
test('Auth session removal clears both copies and the remember preference', () => {
  const device = memory(),
    tab = memory()
  const storage = createMemberStorage(
    () => tab,
    () => device,
  )
  storage.choose(true)
  storage.setItem('grace-member', 'session')
  tab.setItem('grace-member', 'stale')
  storage.removeItem('grace-member')
  assert.equal(storage.getItem('grace-member'), null)
  assert.equal(storage.remembered(), false)
})
test('blocked persistent storage cannot silently create a remembered sign-in', () => {
  const tab = memory()
  const blocked = () => {
    throw new Error('Storage disabled')
  }
  const storage = createMemberStorage(() => tab, blocked)
  assert.equal(storage.remembered(), false)
  assert.throws(() => storage.choose(true))
  storage.choose(false)
  storage.setItem('grace-member', 'temporary')
  assert.equal(tab.getItem('grace-member'), 'temporary')
})
