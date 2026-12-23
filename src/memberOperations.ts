import { demoAccount, demoOwners } from './demoAccount'
import { memberStorage } from './memberStorage'
import { updateMemberIdentity } from './memberSession'
import { demo, getMemberClient, sample } from './storage'
import type { ClaimReceipt, RecordEntry } from './storage'

export async function loadMemberRegistrations(): Promise<RecordEntry[]> {
  if (demo) {
    return sample.filter((record) => demoOwners.get(record.id) === demoAccount.email)
  }

  const client = await getMemberClient()
  const { data, error } = await client.rpc('member_registrations')
  if (error) {
    throw new Error(
      'Could not load your information. Please sign in again or contact the church office.',
    )
  }
  return data ?? []
}

export async function refreshMemberIdentity(records: RecordEntry[]) {
  if (demo) {
    demoAccount.save()
    if (demoAccount.email) {
      updateMemberIdentity(demoAccount.email, records)
    }
    return
  }

  const client = await getMemberClient()
  const { data } = await client.auth.getSession()
  if (data.session) {
    updateMemberIdentity(data.session.user.email ?? '', records)
  }
}

export async function requestSignInCode(email: string, captchaToken: string) {
  const client = await getMemberClient()
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, captchaToken },
  })
  return error
}

export async function verifyMemberSignIn(email: string, code: string, rememberDevice: boolean) {
  memberStorage.choose(rememberDevice)

  if (demo) {
    if (code !== '123456') {
      throw new Error('For this demo, enter 123456.')
    }
    demoAccount.signIn(email.trim().toLowerCase())
    return
  }

  const client = await getMemberClient()
  const { error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: code.trim(),
    type: 'email',
  })
  if (error) {
    throw new Error('That code is invalid or expired. Try again or request a new code.')
  }
}

export async function claimMemberRegistration(receipt: ClaimReceipt | undefined) {
  if (!receipt) {
    throw new Error(
      'This browser no longer has the registration receipt. Contact the church office for help.',
    )
  }

  if (demo) {
    claimDemoRegistration(receipt)
    return
  }

  const client = await getMemberClient()
  const { error } = await client.rpc('claim_registration', {
    p_id: receipt.id,
    p_token: receipt.token,
  })
  if (error) {
    if (error.code === '23505') {
      throw new Error('You already have a registration. Open My household and use Update all.')
    }
    throw new Error(
      'Could not link this registration. Use the primary contact’s email within 24 hours of submitting, or contact the church office.',
    )
  }
}

function claimDemoRegistration(receipt: ClaimReceipt) {
  if (demoAccount.email !== receipt.email.toLowerCase()) {
    throw new Error('Sign in with the primary contact’s email address.')
  }
  const owner = demoOwners.get(receipt.id)
  if (owner && owner !== demoAccount.email) {
    throw new Error('This registration is already linked.')
  }
  if ([...demoOwners].some(([id, email]) => email === demoAccount.email && id !== receipt.id)) {
    throw new Error('You already have a registration. Open My household and use Update all.')
  }
  demoOwners.set(receipt.id, demoAccount.email)
}
