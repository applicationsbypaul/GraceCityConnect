import type { SupabaseClient } from '@supabase/supabase-js'
import type { RecordEntry } from '../storage'
import { getClient } from '../storage'
import { loadRecords } from './records'

export type AdminAccess =
  | { stage: 'ready'; records: RecordEntry[] }
  | { stage: 'verify'; factorId: string }
  | { stage: 'setup'; factorId: string; qrCode: string; secret: string }

export async function restoreAdminAccess(): Promise<AdminAccess | undefined> {
  const client = await getClient()
  const { data, error } = await client.auth.getSession()
  if (error) {
    throw error
  }
  if (!data.session) {
    return undefined
  }
  return prepareAdminAccess(client)
}

export async function prepareAdminAccess(client: SupabaseClient): Promise<AdminAccess> {
  const user = await client.auth.getUser()
  if (user.error || !user.data.user) {
    throw new Error('Please sign in again.')
  }
  const allowed = await client.rpc('admin_is_listed')
  if (allowed.error || allowed.data !== true) {
    throw new Error('Administrator access denied.')
  }
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  if (assurance.error) {
    throw assurance.error
  }
  if (assurance.data.currentLevel === 'aal2') {
    return { stage: 'ready', records: await loadRecords() }
  }
  const factors = await client.auth.mfa.listFactors()
  if (factors.error) {
    throw factors.error
  }
  const verifiedFactor = factors.data.totp.find((factor) => factor.status === 'verified')
  if (verifiedFactor) {
    return { stage: 'verify', factorId: verifiedFactor.id }
  }
  for (const pending of factors.data.all.filter(
    (factor) => factor.factor_type === 'totp' && factor.status === 'unverified',
  )) {
    const removed = await client.auth.mfa.unenroll({ factorId: pending.id })
    if (removed.error) {
      throw removed.error
    }
  }
  const enrolled = await client.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'Grace City Connect',
  })
  if (enrolled.error) {
    throw enrolled.error
  }
  return {
    stage: 'setup',
    factorId: enrolled.data.id,
    qrCode: enrolled.data.totp.qr_code,
    secret: enrolled.data.totp.secret,
  }
}
