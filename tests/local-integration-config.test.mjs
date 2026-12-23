import test from 'node:test'
import assert from 'node:assert/strict'
import { validateLocalConfiguration } from '../scripts/integration/configuration.mjs'

const local = {
  API_URL: 'http://127.0.0.1:54321',
  DB_URL: 'postgresql://postgres:local-test-only@127.0.0.1:54322/postgres',
  ANON_KEY: 'local-public',
  SERVICE_ROLE_KEY: 'local-server',
}

test('integration configuration accepts only the dedicated local endpoints', () => {
  assert.equal(validateLocalConfiguration(local).apiUrl, local.API_URL)
  for (const changes of [
    { API_URL: 'https://hosted.supabase.co' },
    { DB_URL: 'postgresql://postgres:password@hosted.example:54322/postgres' },
    { API_URL: 'http://127.0.0.1:5173' },
    { DB_URL: 'postgresql://postgres:password@127.0.0.1:54322/other' },
    { API_URL: 'http://127.0.0.1:54321/path' },
    { API_URL: 'http://127.0.0.1:54321/?target=remote' },
    { SERVICE_ROLE_KEY: '' },
  ]) {
    assert.throws(() => validateLocalConfiguration({ ...local, ...changes }))
  }
})
