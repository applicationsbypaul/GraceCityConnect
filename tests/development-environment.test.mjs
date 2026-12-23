import test from 'node:test'
import assert from 'node:assert/strict'
import { developmentEnvironment } from '../scripts/development-environment.mjs'

test('default demo development discards hosted credentials without changing the source settings', () => {
  const source = {
    VITE_SUPABASE_URL: 'https://production.example.invalid',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'public-key',
  }
  const environment = developmentEnvironment('demo', source)
  assert.equal(environment.VITE_DEMO_MODE, 'true')
  assert.equal(environment.VITE_SUPABASE_URL, '')
  assert.equal(environment.VITE_SUPABASE_PUBLISHABLE_KEY, '')
  assert.equal(source.VITE_SUPABASE_URL, 'https://production.example.invalid')
})

test('production preview is explicit and requires hosted public settings', () => {
  const source = {
    VITE_SUPABASE_URL: 'https://production.example.invalid',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'public-key',
  }
  assert.equal(developmentEnvironment('production', source).VITE_DEMO_MODE, 'false')
  assert.throws(() => developmentEnvironment('unexpected', source))
  assert.throws(() =>
    developmentEnvironment('production', {
      ...source,
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
    }),
  )
  assert.throws(() =>
    developmentEnvironment('production', { VITE_SUPABASE_URL: source.VITE_SUPABASE_URL }),
  )
})
