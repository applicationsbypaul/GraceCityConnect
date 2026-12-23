import type { Registration } from '../supabase/functions/_shared/model'
import { memberStorage } from './memberStorage'
export type RecordEntry = { id: string; created_at: string; registration: Registration }
const env = import.meta.env
const supabaseUrl = env.VITE_SUPABASE_URL as string | undefined
const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const siteKey = env.VITE_TURNSTILE_SITE_KEY as string | undefined
export const privacyEmail = env.VITE_PRIVACY_EMAIL as string | undefined
export const retentionDays = env.VITE_RETENTION_DAYS as string | undefined
export const demo =
  env.VITE_DEMO_MODE === 'true' || (env.DEV && env.VITE_DEMO_MODE !== 'false' && !supabaseUrl)
export const configured = Boolean(
  supabaseUrl &&
  publishableKey &&
  siteKey &&
  privacyEmail &&
  /^\d+$/.test(retentionDays ?? '') &&
  Number(retentionDays) > 0,
)
export const memberAccounts = demo || env.VITE_MEMBER_ACCOUNTS === 'true'
export type ClaimReceipt = { id: string; token: string; email: string }
let pendingClaim: ClaimReceipt | undefined
export function rememberClaim(receipt: ClaimReceipt) {
  pendingClaim = receipt
  try {
    sessionStorage.setItem('grace-claim', JSON.stringify(receipt))
  } catch {
    /* memory fallback */
  }
}
export function readClaim(): ClaimReceipt | undefined {
  try {
    return pendingClaim ?? JSON.parse(sessionStorage.getItem('grace-claim') || 'null') ?? undefined
  } catch {
    return pendingClaim
  }
}
export function clearClaim() {
  pendingClaim = undefined
  try {
    sessionStorage.removeItem('grace-claim')
  } catch {
    /* unavailable storage */
  }
}
let memberClient: Promise<import('@supabase/supabase-js').SupabaseClient> | undefined
export async function getMemberClient() {
  if (!supabaseUrl || !publishableKey) {
    throw new Error('Member accounts are currently offline.')
  }
  return (memberClient ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(supabaseUrl, publishableKey, {
      auth: {
        persistSession: true,
        storage: memberStorage,
        storageKey: 'grace-member',
        detectSessionInUrl: false,
      },
    }),
  ))
}
export async function getClient() {
  if (!supabaseUrl || !publishableKey) {
    throw new Error('Supabase has not been configured.')
  }
  return (client ??= (await import('@supabase/supabase-js')).createClient(
    supabaseUrl,
    publishableKey,
    {
      auth: {
        persistSession: true,
        storage: window.sessionStorage,
        storageKey: 'grace-admin',
        detectSessionInUrl: false,
      },
    },
  ))
}
let client: import('@supabase/supabase-js').SupabaseClient | undefined
export const sample: RecordEntry[] = [
  {
    id: 'fictional-1',
    created_at: '2026-11-13T16:24:00Z',
    registration: {
      type: 'household',
      label: 'Avery Household',
      consent: true,
      guardian: false,
      primary: {
        first: 'Jordan',
        last: 'Avery',
        age: 'adult',
        email: 'jordan@example.com',
        phone: '',
        relationship: 'Primary',
        preference: 'email',
        interests: [{ slug: 'outreach', text: '' }],
      },
      members: [
        {
          first: 'Taylor',
          last: 'Avery',
          age: 'adult',
          email: '',
          phone: '',
          preference: '',
          relationship: 'Spouse / partner',
          interests: [{ slug: 'worship', text: '' }],
        },
      ],
      address: { line1: '', line2: '', city: '', state: '', zip: '' },
      interests: [{ slug: 'hospitality', text: '' }],
    },
  },
]
export async function submit(
  registration: Registration,
  requestId: string,
  token: string,
  updateId?: string,
) {
  if (demo) {
    const { demoAccount, demoOwners } = await import('./demoAccount')
    if (
      demoAccount.email &&
      registration.primary.email.trim().toLowerCase() !== demoAccount.email.trim().toLowerCase()
    ) {
      throw new Error('The primary contact email must match your verified sign-in email.')
    }
    if (updateId) {
      if (!demoAccount.email || demoOwners.get(updateId) !== demoAccount.email) {
        throw new Error('You cannot update this registration.')
      }
      const row = sample.find((row) => row.id === updateId)
      if (!row) {
        throw new Error('This registration is no longer available.')
      }
      row.registration = structuredClone(registration)
      return { linked: true }
    }
    if (demoAccount.email) {
      const existing = sample.find((row) => demoOwners.get(row.id) === demoAccount.email)
      if (existing) {
        if (
          existing.id === requestId &&
          JSON.stringify(existing.registration) === JSON.stringify(registration)
        ) {
          return { linked: true }
        }
        throw new Error('You already have a registration. Open My household and use Update all.')
      }
      if (sample.some((row) => row.id === requestId)) {
        throw new Error('This registration could not be created. Contact the church office.')
      }
    }
    if (!sample.some((row) => row.id === requestId)) {
      sample.unshift({
        id: requestId,
        created_at: new Date().toISOString(),
        registration: structuredClone(registration),
      })
    }
    clearClaim()
    if (demoAccount.email) {
      demoOwners.set(requestId, demoAccount.email)
      demoAccount.save()
      return { linked: true }
    }
    if (memberAccounts && registration.primary.email) {
      rememberClaim({ id: requestId, token: 'demo-receipt', email: registration.primary.email })
    }
    return { linked: false }
  }
  if (!configured) {
    throw new Error('Registration is currently offline.')
  }
  let session: import('@supabase/supabase-js').Session | null = null
  if (memberAccounts || updateId) {
    const client = await getMemberClient()
    const { data, error } = await client.auth.getSession()
    if (error) {
      throw new Error('Please sign in again before saving.')
    }
    session = data.session
  }
  if (updateId && !session) {
    throw new Error('Please sign in again before saving.')
  }
  const response = await fetch(supabaseUrl + '/functions/v1/submit-registration', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: publishableKey!,
      ...(session ? { Authorization: 'Bearer ' + session.access_token } : {}),
    },
    body: JSON.stringify({ registration, requestId, token, ...(updateId ? { updateId } : {}) }),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Submission failed. Please try again.',
    )
  }
  const result = await response.json()
  if (!updateId) {
    clearClaim()
  }
  if (
    !updateId &&
    memberAccounts &&
    typeof result.claimToken === 'string' &&
    registration.primary.email
  ) {
    rememberClaim({ id: requestId, token: result.claimToken, email: registration.primary.email })
  }
  return { linked: result.linked === true || Boolean(updateId) }
}
