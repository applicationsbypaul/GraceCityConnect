import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/admin/session.ts', import.meta.url), 'utf8')
let moduleNumber = 0

async function sessionOperations(options = {}) {
  const calls = []
  const client = {
    auth: {
      getSession: async () => ({ data: { session: options.noSession ? null : {} }, error: null }),
      getUser: async () => ({
        data: { user: options.invalidUser ? null : { id: 'admin' } },
        error: null,
      }),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: options.level ?? 'aal2' },
          error: null,
        }),
        listFactors: async () => ({
          data: { totp: [{ id: 'factor', status: 'verified' }], all: [] },
          error: null,
        }),
      },
    },
    rpc: async (name) => {
      calls.push(name)
      return { data: !options.notListed, error: null }
    },
  }
  globalThis.adminSessionTestDependencies = {
    getClient: async () => client,
    loadRecords: async () => {
      calls.push('loadRecords')
      if (options.deniedRecords) {
        throw new Error('Dashboard RPC denied')
      }
      return [{ id: 'registration' }]
    },
  }
  const compiled = ts.transpileModule(
    `const {getClient,loadRecords}=globalThis.adminSessionTestDependencies;\n${source.replace(/^import .*\n/gm, '')}\n// isolate ${moduleNumber++}`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } },
  ).outputText
  try {
    return {
      operations: await import(
        'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
      ),
      calls,
    }
  } finally {
    delete globalThis.adminSessionTestDependencies
  }
}

test('a missing admin session restores no dashboard or member account', async () => {
  const { operations, calls } = await sessionOperations({ noSession: true })
  assert.equal(await operations.restoreAdminAccess(), undefined)
  assert.deepEqual(calls, [])
})

test('a verified admin session restores records only after fresh allowlist and server record checks', async () => {
  const { operations, calls } = await sessionOperations()
  assert.deepEqual(await operations.restoreAdminAccess(), {
    stage: 'ready',
    records: [{ id: 'registration' }],
  })
  assert.deepEqual(calls, ['admin_is_listed', 'loadRecords'])
})

test('password-only admin sessions must complete MFA again before records load', async () => {
  const { operations, calls } = await sessionOperations({ level: 'aal1' })
  assert.deepEqual(await operations.restoreAdminAccess(), { stage: 'verify', factorId: 'factor' })
  assert.deepEqual(calls, ['admin_is_listed'])
})

test('invalid users and removed admin permissions cannot restore records', async () => {
  for (const options of [{ invalidUser: true }, { notListed: true }]) {
    const { operations, calls } = await sessionOperations(options)
    await assert.rejects(operations.restoreAdminAccess())
    assert.equal(calls.includes('loadRecords'), false)
  }
})

test('the server record RPC can reject restoration even when local MFA state says aal2', async () => {
  const { operations } = await sessionOperations({ deniedRecords: true })
  await assert.rejects(operations.restoreAdminAccess(), /Dashboard RPC denied/)
})
