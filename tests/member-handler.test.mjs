import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const env = {
  SUPABASE_URL: 'https://database.example.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'server-key',
  REGISTRATION_ORIGIN: 'https://church.example.invalid',
  TURNSTILE_SECRET_KEY: 'captcha-secret',
  REGISTRATION_DEDUPE_SECRET: 'a-secret-long-enough-for-hmac-testing',
}
let handler
globalThis.Deno = {
  env: { get: (name) => env[name] },
  serve: (fn) => {
    handler = fn
  },
}
let source = await readFile(
  new URL('../supabase/functions/submit-registration/index.ts', import.meta.url),
  'utf8',
)
source = source.replace(
  '../_shared/validate.ts',
  new URL('../supabase/functions/_shared/validate.ts', import.meta.url).href,
)
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))
delete globalThis.Deno

const registration = {
  type: 'individual',
  label: '',
  consent: true,
  guardian: false,
  address: { line1: '', line2: '', city: '', state: '', zip: '' },
  interests: [],
  members: [],
  primary: {
    first: 'Casey',
    last: 'Example',
    age: 'adult',
    email: 'casey@example.invalid',
    phone: '',
    preference: 'email',
    relationship: '',
    interests: [],
  },
}
const id = '00000000-0000-4000-8000-000000000010'
function request(extra = {}, auth) {
  return new Request(env.REGISTRATION_ORIGIN, {
    method: 'POST',
    headers: {
      origin: env.REGISTRATION_ORIGIN,
      'content-type': 'application/json',
      ...(auth ? { authorization: auth } : {}),
    },
    body: JSON.stringify({ requestId: id, registration, token: 'captcha', ...extra }),
  })
}
function mock(t, options = {}) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const name = new URL(url).pathname.split('/').at(-1)
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ name, body })
    if (name === 'siteverify') {
      return Response.json({
        success: options.captcha !== false,
        hostname: 'church.example.invalid',
        action: 'registration',
      })
    }
    if (name === 'user') {
      return options.authFailed
        ? new Response('', { status: 401 })
        : Response.json({
            id: 'verified-owner',
            email: 'casey@example.invalid',
            email_confirmed_at: '2026-12-08',
          })
    }
    if (name === 'consume_registration_budget') {
      return Response.json(true)
    }
    if (name === 'issue_registration_claim') {
      return Response.json(options.issued !== false)
    }
    if (name === 'update_member_registration') {
      return Response.json(options.owned !== false)
    }
    if (name === 'create_member_registration') {
      return Response.json(options.creation ?? 'saved')
    }
    if (name === 'store_registration') {
      return new Response(null, { status: 204 })
    }
    throw new Error('Unexpected fetch: ' + url)
  })
  return calls
}

test('new submissions return a stable secret receipt; database receives only its hash', async (t) => {
  const calls = mock(t)
  const first = await handler(request())
  assert.equal(first.status, 202)
  const receipt = await first.json()
  assert.match(receipt.claimToken, /^[a-f0-9]{64}$/)
  const second = await (await handler(request())).json()
  assert.equal(second.claimToken, receipt.claimToken)
  const issued = calls.find((c) => c.name === 'issue_registration_claim').body
  const hash = Buffer.from(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(receipt.claimToken)),
  ).toString('hex')
  assert.equal(issued.p_hash, hash)
  assert.notEqual(issued.p_hash, receipt.claimToken)
})
test('duplicate-suppressed or unavailable receipts do not expose a claim token', async (t) => {
  mock(t, { issued: false })
  assert.deepEqual(await (await handler(request())).json(), { accepted: true })
})
test('updates use the Auth-verified user ID, ignoring a supplied owner', async (t) => {
  const calls = mock(t)
  const result = await handler(
    request({ updateId: id, userId: 'attacker-selected' }, 'Bearer real-session'),
  )
  assert.equal(result.status, 200)
  assert.equal(
    calls.find((c) => c.name === 'update_member_registration').body.p_user,
    'verified-owner',
  )
  assert.equal(
    calls.some((c) => c.name === 'store_registration' || c.name === 'issue_registration_claim'),
    false,
  )
})
test('missing or invalid sessions and non-owner updates are denied', async (t) => {
  const calls = mock(t, { owned: false })
  assert.equal((await handler(request({ updateId: id }))).status, 401)
  assert.equal(calls.length, 0)
  assert.equal((await handler(request({ updateId: id }, 'Bearer session'))).status, 403)
})
test('invalid CAPTCHA prevents writes and receipt generation', async (t) => {
  const calls = mock(t, { captcha: false })
  assert.equal((await handler(request())).status, 400)
  assert.equal(
    calls.some((c) => c.name === 'store_registration' || c.name === 'issue_registration_claim'),
    false,
  )
})

for (const updateId of [undefined, id]) {
  test(`signed-in ${updateId ? 'updates' : 'registrations'} reject a different primary email`, async (t) => {
    const calls = mock(t)
    const changed = structuredClone(registration)
    changed.primary.email = 'typo@example.invalid'
    const result = await handler(
      request({ registration: changed, ...(updateId ? { updateId } : {}) }, 'Bearer session'),
    )
    assert.equal(result.status, 400)
    assert.match((await result.json()).error, /primary contact.*sign-in email/i)
    assert.equal(
      calls.some(
        (call) => call.name === 'store_registration' || call.name === 'update_member_registration',
      ),
      false,
    )
  })
}

test('signed-in households allow other adults to have different or blank emails', async (t) => {
  mock(t)
  const household = structuredClone(registration)
  household.type = 'household'
  household.primary.relationship = 'Primary'
  household.primary.email = 'CASEY@example.invalid'
  household.members = ['another@example.invalid', ''].map((email) => ({
    ...registration.primary,
    first: 'Other',
    email,
    preference: '',
    relationship: 'Other',
  }))
  assert.equal((await handler(request({ registration: household }, 'Bearer session'))).status, 202)
})

test('an invalid session cannot create an anonymous registration instead', async (t) => {
  const calls = mock(t, { authFailed: true })
  assert.equal((await handler(request({}, 'Bearer expired'))).status, 401)
  assert.equal(
    calls.some((call) => call.name === 'store_registration'),
    false,
  )
})

test('anonymous registrations can still use a phone without an email', async (t) => {
  mock(t)
  const anonymous = structuredClone(registration)
  anonymous.primary.email = ''
  anonymous.primary.phone = '5635550100'
  anonymous.primary.preference = 'phone'
  assert.equal((await handler(request({ registration: anonymous }))).status, 202)
})

test('signed-in creation uses the verified account and returns a linked registration without a receipt', async (t) => {
  const calls = mock(t)
  const response = await handler(request({ userId: 'spoofed-owner' }, 'Bearer session'))
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { accepted: true, linked: true })
  assert.equal(
    calls.find((call) => call.name === 'create_member_registration').body.p_user,
    'verified-owner',
  )
  assert.equal(
    calls.some(
      (call) => call.name === 'store_registration' || call.name === 'issue_registration_claim',
    ),
    false,
  )
})

test('signed-in second submissions are rejected with an update instruction', async (t) => {
  mock(t, { creation: 'account_exists' })
  const response = await handler(request({}, 'Bearer session'))
  assert.equal(response.status, 409)
  assert.match((await response.json()).error, /Update all/)
})

test('a suppressed signed-in creation does not report a link to an older submission', async (t) => {
  mock(t, { creation: 'not_created' })
  const response = await handler(request({}, 'Bearer session'))
  assert.equal(response.status, 409)
  assert.equal((await response.json()).linked, undefined)
})
