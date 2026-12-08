import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const calls = []
let signOutError = null
const originalWindow = globalThis.window
globalThis.window = new EventTarget()
globalThis.window.addEventListener('grace-member-signed-out', () => calls.push('signed-out-event'))

// Exercise the real session operation without contacting Auth or clearing browser storage.
globalThis.graceSessionTestDependencies = {
  demo: false,
  memberAccounts: false,
  sample: [],
  getMemberClient: async () => ({
    auth: {
      signOut: async (options) => {
        calls.push({ signOut: options })
        return { error: signOutError }
      },
    },
  }),
  memberStorage: { clear: () => calls.push('clear-member-storage') },
  demoAccount: { email: '' },
  demoOwners: new Map(),
}

let source = await readFile(new URL('../src/memberSession.ts', import.meta.url), 'utf8')
source = source
  .replace("from 'react'", 'from ' + JSON.stringify(import.meta.resolve('react')))
  .replace(
    "import { demo, getMemberClient, memberAccounts, sample } from './storage'",
    'const { demo, getMemberClient, memberAccounts, sample } = globalThis.graceSessionTestDependencies',
  )
  .replace(
    "import { memberStorage } from './memberStorage'",
    'const { memberStorage } = globalThis.graceSessionTestDependencies',
  )
  .replace(
    "import { demoAccount, demoOwners } from './demoAccount'",
    'const { demoAccount, demoOwners } = globalThis.graceSessionTestDependencies',
  )

const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { signOutMember } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
)

after(() => {
  delete globalThis.graceSessionTestDependencies
  if (originalWindow === undefined) {
    delete globalThis.window
  } else {
    globalThis.window = originalWindow
  }
})

test('successful member sign-out clears storage and notifies the account UI', async () => {
  calls.length = 0
  signOutError = null

  await signOutMember()

  assert.deepEqual(calls, [
    { signOut: { scope: 'local' } },
    'clear-member-storage',
    'signed-out-event',
  ])
})

test('failed member sign-out reports the failure and preserves the current session', async () => {
  calls.length = 0
  signOutError = new Error('Auth unavailable')

  await assert.rejects(signOutMember(), /Sign-out failed\. Please try again\./)

  assert.deepEqual(calls, [{ signOut: { scope: 'local' } }])
})
