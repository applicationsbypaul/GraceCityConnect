import { demo, getClient, sample } from '../storage'
import type { RecordEntry } from '../storage'

export async function loadRecords() {
  if (demo) {
    return [...sample]
  }
  const client = await getClient()
  const { data, error } = await client.rpc('admin_registrations')
  if (error) {
    throw error
  }
  return (data ?? []) as RecordEntry[]
}

export async function deleteRecord(id: string) {
  if (demo) {
    const i = sample.findIndex((row) => row.id === id)
    if (i >= 0) {
      sample.splice(i, 1)
    }
    return
  }
  const result = await (await getClient()).rpc('admin_delete_registration', { p_id: id })
  if (result.error || result.data !== true) {
    throw new Error('Delete failed')
  }
}
