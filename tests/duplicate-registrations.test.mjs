import test from 'node:test'
import assert from 'node:assert/strict'
import { findDuplicateRegistrations } from '../src/admin/duplicateRegistrations.ts'

test('admin duplicate flags ignore case and whitespace without grouping blank emails or aliases', () => {
  const rows = [
    'Casey@example.invalid',
    ' casey@example.invalid ',
    '',
    '',
    'casey+family@example.invalid',
  ].map((email, index) => ({ id: String(index), registration: { primary: { email } } }))
  assert.deepEqual([...findDuplicateRegistrations(rows)], ['0', '1'])
  assert.equal(findDuplicateRegistrations(rows.slice(1)).size, 0)
})
