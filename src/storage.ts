import type { Registration } from '../supabase/functions/_shared/model'
export type RecordEntry = { id: string; created_at: string; registration: Registration }
const env = import.meta.env
const project = env.VITE_SUPABASE_URL as string | undefined
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const siteKey = env.VITE_TURNSTILE_SITE_KEY as string | undefined
export const privacyEmail = env.VITE_PRIVACY_EMAIL as string | undefined
export const retentionDays = env.VITE_RETENTION_DAYS as string | undefined
export const demo =
  env.VITE_DEMO_MODE === 'true' || (env.DEV && env.VITE_DEMO_MODE !== 'false' && !project)
export const configured = Boolean(
  project &&
  key &&
  siteKey &&
  privacyEmail &&
  /^\d+$/.test(retentionDays ?? '') &&
  Number(retentionDays) > 0,
)
export async function getClient() {
  if (!project || !key) throw new Error('Supabase has not been configured.')
  return (client ??= (await import('@supabase/supabase-js')).createClient(project, key, {
    auth: { persistSession: false, detectSessionInUrl: false },
  }))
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
export async function submit(registration: Registration, requestId: string, token: string) {
  if (demo) {
    if (!sample.some((row) => row.id === requestId))
      sample.unshift({
        id: requestId,
        created_at: new Date().toISOString(),
        registration: structuredClone(registration),
      })
    return
  }
  if (!configured) throw new Error('Registration is currently offline.')
  const response = await fetch(project + '/functions/v1/submit-registration', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key! },
    body: JSON.stringify({ registration, requestId, token }),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Submission failed. Please try again.',
    )
  }
}
