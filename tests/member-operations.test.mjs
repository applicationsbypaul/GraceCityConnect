import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/memberOperations.ts', import.meta.url), 'utf8')
let moduleNumber = 0

async function loadOperations(dependencies) {
  globalThis.graceMemberOperationsTestDependencies = dependencies
  const isolatedSource = source.replace(/^import .*\n/gm, '')
  const compiled = ts.transpileModule(
    `const { demoAccount, demoOwners, memberStorage, updateMemberIdentity, demo, getMemberClient, sample } = globalThis.graceMemberOperationsTestDependencies;
     ${isolatedSource}
     // Isolate each test's module state: ${moduleNumber++}`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } },
  ).outputText
  try {
    return await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))
  } finally {
    delete globalThis.graceMemberOperationsTestDependencies
  }
}

test('demo sign-in rejects invalid codes and linking requires the matching mailbox', async () => {
  let email = ''
  const preferences = []
  const demoOwners = new Map()
  const operations = await loadOperations({
    demo: true,
    demoOwners,
    memberStorage: { choose: (remember) => preferences.push(remember) },
    demoAccount: {
      get email() {
        return email
      },
      signIn: (value) => {
        email = value
      },
    },
  })

  await assert.rejects(operations.verifyMemberSignIn('Owner@example.invalid', 'wrong', false))
  assert.equal(email, '')
  await operations.verifyMemberSignIn(' Owner@example.invalid ', '123456', true)
  assert.equal(email, 'owner@example.invalid')
  assert.deepEqual(preferences, [false, true])

  await assert.rejects(
    operations.claimMemberRegistration({
      id: 'household',
      email: 'other@example.invalid',
      token: 'receipt',
    }),
  )
  assert.equal(demoOwners.size, 0)
  await operations.claimMemberRegistration({
    id: 'household',
    email: 'owner@example.invalid',
    token: 'receipt',
  })
  assert.equal(demoOwners.get('household'), email)
  await operations.claimMemberRegistration({ id: 'household', email, token: 'receipt' })
  await assert.rejects(
    operations.claimMemberRegistration({ id: 'second', email, token: 'receipt' }),
    /Update all/,
  )
  assert.equal(demoOwners.size, 1)
})

test('a demo account loads only registrations linked to its own email', async () => {
  const own = { id: 'own' }
  const operations = await loadOperations({
    demo: true,
    sample: [own, { id: 'another-household' }],
    demoAccount: { email: 'owner@example.invalid' },
    demoOwners: new Map([
      ['own', 'owner@example.invalid'],
      ['another-household', 'another@example.invalid'],
    ]),
  })

  assert.deepEqual(await operations.loadMemberRegistrations(), [own])
})

test('live sign-in forwards normalized credentials and the selected persistence preference', async () => {
  const calls = []
  const operations = await loadOperations({
    demo: false,
    memberStorage: { choose: (remember) => calls.push({ remember }) },
    getMemberClient: async () => ({
      auth: {
        signInWithOtp: async (request) => {
          calls.push(request)
          return { error: null }
        },
        verifyOtp: async (request) => {
          calls.push(request)
          return { error: null }
        },
      },
    }),
  })

  assert.equal(await operations.requestSignInCode(' owner@example.invalid ', 'captcha'), null)
  await operations.verifyMemberSignIn(' owner@example.invalid ', ' 123456 ', true)
  assert.deepEqual(calls, [
    {
      email: 'owner@example.invalid',
      options: { shouldCreateUser: true, captchaToken: 'captcha' },
    },
    { remember: true },
    { email: 'owner@example.invalid', token: '123456', type: 'email' },
  ])
})

test('live load and link failures retain the existing user-facing errors', async () => {
  const calls = []
  const operations = await loadOperations({
    demo: false,
    getMemberClient: async () => ({
      rpc: async (name, body) => {
        calls.push({ name, body })
        return { data: null, error: new Error('Database unavailable') }
      },
    }),
  })

  await assert.rejects(operations.loadMemberRegistrations(), /Could not load your information/)
  await assert.rejects(
    operations.claimMemberRegistration(undefined),
    /no longer has the registration receipt/,
  )
  await assert.rejects(
    operations.claimMemberRegistration({
      id: 'household',
      email: 'owner@example.invalid',
      token: 'receipt',
    }),
    /Could not link this registration/,
  )
  assert.deepEqual(calls[1], {
    name: 'claim_registration',
    body: { p_id: 'household', p_token: 'receipt' },
  })
})
