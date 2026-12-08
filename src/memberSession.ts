import { useEffect, useSyncExternalStore } from 'react'
import { demo, getMemberClient, memberAccounts, sample } from './storage'
import type { RecordEntry } from './storage'
import { memberStorage } from './memberStorage'
import { demoAccount, demoOwners } from './demoAccount'

type MemberIdentity = { email: string; firstName: string } | null
let identity: MemberIdentity = null
let isInitialized = false
let revision = 0
const listeners = new Set<() => void>()
function publish(value: MemberIdentity) {
  identity = value
  listeners.forEach((listener) => listener())
}
export function updateMemberIdentity(email: string, rows: RecordEntry[]) {
  publish({ email, firstName: rows[0]?.registration.primary.first.trim() || '' })
}
export function clearMemberIdentity() {
  revision++
  publish(null)
  window.dispatchEvent(new Event('grace-member-signed-out'))
}
export async function signOutMember() {
  if (!demo) {
    const client = await getMemberClient()
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) {
      throw new Error('Sign-out failed. Please try again.')
    }
  }
  memberStorage.clear()
  clearMemberIdentity()
}
async function initializeMemberSession() {
  if (isInitialized || !memberAccounts) {
    return
  }
  isInitialized = true
  if (demo) {
    if (demoAccount.email) {
      updateMemberIdentity(
        demoAccount.email,
        sample.filter((row) => demoOwners.get(row.id) === demoAccount.email),
      )
    }
    return
  }
  try {
    const client = await getMemberClient()
    client.auth.onAuthStateChange((_event, session) => {
      const current = ++revision
      if (!session) {
        clearMemberIdentity()
        return
      }
      publish({ email: session.user.email ?? '', firstName: '' })
      // Keep asynchronous Auth-dependent work outside the auth callback.
      setTimeout(() => {
        void client.rpc('member_registrations').then(({ data, error }) => {
          if (current === revision && !error) {
            updateMemberIdentity(session.user.email ?? '', data ?? [])
          }
        })
      }, 0)
    })
  } catch {
    isInitialized = false
  }
}
export function useMemberIdentity() {
  useEffect(() => {
    void initializeMemberSession()
  }, [])
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => identity,
  )
}
