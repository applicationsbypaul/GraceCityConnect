import type { RecordEntry } from '../storage'

export function findDuplicateRegistrations(rows: RecordEntry[]): Set<string> {
  const counts = new Map<string, number>()
  for (const { registration } of rows) {
    const email = registration.primary.email.trim().toLowerCase()
    if (email) {
      counts.set(email, (counts.get(email) ?? 0) + 1)
    }
  }
  return new Set(
    rows
      .filter(
        ({ registration }) =>
          (counts.get(registration.primary.email.trim().toLowerCase()) ?? 0) > 1,
      )
      .map(({ id }) => id),
  )
}
