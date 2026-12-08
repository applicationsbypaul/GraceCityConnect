import { categoryName, nameOf } from '../../supabase/functions/_shared/model'
import type { Interest } from '../../supabase/functions/_shared/model'
import type { RecordEntry } from '../storage'

export const formatInterests = (items: Interest[]) =>
  items.map((i) => categoryName(i.slug) + (i.text ? ' — ' + i.text : '')).join('; ')
function csv(value: string) {
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}
export function exportRows(rows: RecordEntry[], filter: string) {
  const lines = [
    [
      'Submission ID',
      'Submitted at',
      'Type',
      'Household',
      'First name',
      'Last name',
      'Relationship',
      'Age group',
      'Email',
      'Phone',
      'Contact preference',
      'Mailing address',
      'Person interests',
      'Household interests',
      'Emergency contact name',
      'Emergency contact phone',
      'Emergency contact email',
    ],
  ]
  for (const { id, created_at, registration: r } of rows) {
    for (const p of [r.primary, ...r.members]) {
      if (filter && !p.interests.some((i) => i.slug === filter)) {
        continue
      }
      lines.push([
        id,
        created_at,
        r.type,
        r.label || (r.type === 'household' ? nameOf(r.primary) : ''),
        p.first,
        p.last,
        p.relationship,
        p.age,
        p.email,
        p.phone,
        p.preference,
        Object.values(r.address).filter(Boolean).join(', '),
        formatInterests(p.interests),
        formatInterests(r.interests),
        p.emergencyContact?.name ?? '',
        p.emergencyContact?.phone ?? '',
        p.emergencyContact?.email ?? '',
      ])
    }
  }
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + lines.map((line) => line.map(csv).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'grace-city-registrations.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
