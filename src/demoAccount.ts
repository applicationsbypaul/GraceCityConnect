import { demo, sample } from './storage'
import type { RecordEntry } from './storage'
import { memberStorage } from './memberStorage'

export const demoOwners = new Map<string, string>()
let email = ''
const key = 'grace-member-demo'
if (demo) {
  try {
    const saved = JSON.parse(memberStorage.getItem(key) || 'null')
    if (saved && typeof saved.email === 'string' && Array.isArray(saved.records)) {
      email = saved.email
      for (const record of saved.records as RecordEntry[]) {
        if (!record?.id || !record.registration?.primary) {
          continue
        }
        demoOwners.set(record.id, email)
        const i = sample.findIndex((row) => row.id === record.id)
        if (i >= 0) {
          sample[i] = record
        } else {
          sample.push(record)
        }
      }
    }
  } catch {
    /* Missing or invalid fictional demo state starts a fresh demo. */
  }
}
export const demoAccount = {
  get email() {
    return email
  },
  signIn(value: string) {
    email = value
  },
  save() {
    if (!demo || !email) {
      return
    }
    memberStorage.setItem(
      key,
      JSON.stringify({ email, records: sample.filter((row) => demoOwners.get(row.id) === email) }),
    )
  },
  signOut() {
    email = ''
  },
}
