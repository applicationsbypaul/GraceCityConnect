import { InvalidRegistration, validate } from '../_shared/validate.ts'

const project = Deno.env.get('SUPABASE_URL')
const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const serverKey = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || legacy
const origin = Deno.env.get('REGISTRATION_ORIGIN')
const hostname = origin ? new URL(origin).hostname : ''
const secret = Deno.env.get('TURNSTILE_SECRET_KEY')
const dedupeSecret = Deno.env.get('REGISTRATION_DEDUPE_SECRET')
const maxBytes = 65536
const encoder = new TextEncoder()
class IntakeError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

async function rpc(name: string, body: unknown) {
  const response = await fetch(project + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: {
      apikey: serverKey,
      'Content-Type': 'application/json',
      ...(serverKey === legacy ? { Authorization: 'Bearer ' + legacy } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) {
    throw new Error('Database request failed')
  }
  return response
}

async function readBody(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    throw new IntakeError(415, 'Send a JSON registration.')
  }
  if (!request.body) {
    throw new IntakeError(400, 'Invalid registration.')
  }
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let body = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) {
        break
      }
      size += value.length
      if (size > maxBytes) {
        await reader.cancel()
        throw new IntakeError(413, 'The registration is too large.')
      }
      body += decoder.decode(value, { stream: true })
    }
    return JSON.parse(body + decoder.decode())
  } catch (error) {
    if (error instanceof IntakeError) {
      throw error
    }
    throw new IntakeError(400, 'Invalid registration.')
  } finally {
    reader.releaseLock()
  }
}

async function verifyMember(request: Request, updateId: unknown) {
  if (
    updateId !== undefined &&
    (typeof updateId !== 'string' || !/^[0-9a-f-]{36}$/i.test(updateId))
  ) {
    throw new IntakeError(400, 'Invalid registration.')
  }
  const authorization = request.headers.get('authorization')
  if (!authorization && updateId === undefined) {
    return undefined
  }
  if (!authorization?.startsWith('Bearer ')) {
    throw new IntakeError(401, 'Please sign in again.')
  }
  // Verify with Auth on every write; never trust a decoded browser JWT or body user ID.
  const userResponse = await fetch(project + '/auth/v1/user', {
    headers: { apikey: serverKey, Authorization: authorization },
    signal: AbortSignal.timeout(8000),
  })
  if (!userResponse.ok) {
    throw new IntakeError(401, 'Please sign in again.')
  }
  const user = await userResponse.json()
  if (
    typeof user.id !== 'string' ||
    typeof user.email !== 'string' ||
    !user.email ||
    !user.email_confirmed_at
  ) {
    throw new IntakeError(401, 'Verify your email before saving.')
  }
  return { id: user.id as string, email: user.email.trim().toLowerCase() as string }
}

async function verifySubmissionChallenge(token: string) {
  const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.timeout(8000),
  })
  if (!verification.ok) {
    throw new Error('Verification provider failed')
  }
  const result = await verification.json()
  if (result.success !== true || result.hostname !== hostname || result.action !== 'registration') {
    throw new IntakeError(400, 'Verification expired or failed. Please try again.')
  }
}

async function handleRegistration(request: Request) {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  })
  if (origin && request.headers.get('origin') === origin) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'content-type, apikey, authorization')
  }
  const respond = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers })
  if (!headers.has('Access-Control-Allow-Origin')) {
    return respond(403, { error: 'Origin not allowed.' })
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers })
  }
  if (request.method !== 'POST') {
    return respond(405, { error: 'Method not allowed.' })
  }
  if (!project || !serverKey || !secret || !dedupeSecret || dedupeSecret.length < 32) {
    return respond(503, { error: 'Registration is currently offline.' })
  }
  try {
    const body = await readBody(request)
    const member = await verifyMember(request, body?.updateId)
    if (
      !body ||
      typeof body.requestId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)
    ) {
      throw new IntakeError(400, 'Invalid request.')
    }
    if (typeof body.token !== 'string' || !body.token || body.token.length > 2048) {
      throw new IntakeError(400, 'Complete the verification and try again.')
    }
    const registration = validate(body.registration)
    if (member && registration.primary.email.trim().toLowerCase() !== member.email) {
      throw new IntakeError(
        400,
        'The primary contact email must match your verified sign-in email.',
      )
    }
    await verifySubmissionChallenge(body.token)
    const budget = await rpc('consume_registration_budget', {})
    if ((await budget.json()) !== true) {
      headers.set('Retry-After', '60')
      return respond(429, { error: 'Too many requests. Wait a minute and try again.' })
    }
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(dedupeSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    )
    const normalized = JSON.stringify(registration, (key, value) =>
      key === 'interests'
        ? value.toSorted((a: { slug: string }, b: { slug: string }) => a.slug.localeCompare(b.slug))
        : value,
    )
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(normalized))
    const fingerprint = Array.from(new Uint8Array(signature), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    if (member && body.updateId) {
      const updated = await rpc('update_member_registration', {
        p_id: body.updateId,
        p_user: member.id,
        p_data: registration,
        p_dedupe: fingerprint,
      })
      if ((await updated.json()) !== true) {
        throw new IntakeError(
          403,
          'You cannot update this registration. Contact the church office.',
        )
      }
      return respond(200, { accepted: true })
    }
    if (member) {
      const created = await rpc('create_member_registration', {
        p_id: body.requestId,
        p_user: member.id,
        p_data: registration,
        p_dedupe: fingerprint,
      })
      const outcome = await created.json()
      if (outcome === 'account_exists') {
        return respond(409, {
          error: 'You already have a registration. Open My household and use Update all.',
        })
      }
      if (outcome !== 'saved') {
        return respond(409, {
          error:
            'This registration could not be created. Check My household or contact the church office to connect an earlier submission.',
        })
      }
      return respond(202, { accepted: true, linked: true })
    }
    await rpc('store_registration', {
      p_id: body.requestId,
      p_data: registration,
      p_dedupe: fingerprint,
    })
    // Deterministic per-request receipt makes safe retries possible without rotating a receipt.
    // A request UUID alone never grants access; claim also requires the verified primary email.
    const claimSignature = await crypto.subtle.sign(
      'HMAC',
      key,
      encoder.encode('claim:' + body.requestId + ':' + fingerprint),
    )
    const claimToken = Array.from(new Uint8Array(claimSignature), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(claimToken))
    const claimHash = Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    // Account migration can be rolled out before enabling the frontend account feature.
    // Receipt provisioning must not turn a successful registration into a failed submission.
    let issued = false
    try {
      const receipt = await rpc('issue_registration_claim', {
        p_id: body.requestId,
        p_dedupe: fingerprint,
        p_hash: claimHash,
      })
      issued = (await receipt.json()) === true
    } catch {
      console.error('Registration receipt unavailable')
    }
    return respond(202, { accepted: true, ...(issued ? { claimToken } : {}) })
  } catch (error) {
    if (error instanceof IntakeError) {
      return respond(error.status, { error: error.message })
    }
    if (error instanceof InvalidRegistration) {
      return respond(400, { error: error.message })
    }
    console.error('Registration handler dependency or storage error')
    return respond(503, { error: 'Registration is temporarily unavailable. Please try again.' })
  }
}

Deno.serve(handleRegistration)
