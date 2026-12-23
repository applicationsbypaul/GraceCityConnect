import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'

export function validateLocalConfiguration(values) {
  const apiUrl = new URL(values.API_URL || '')
  const databaseUrl = new URL(values.DB_URL || '')
  for (const [url, port] of [
    [apiUrl, '54321'],
    [databaseUrl, '54322'],
  ]) {
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.port !== port) {
      throw new Error('Integration tests require the local Supabase ports 54321 and 54322.')
    }
  }
  if (
    apiUrl.protocol !== 'http:' ||
    apiUrl.pathname !== '/' ||
    apiUrl.username ||
    apiUrl.password ||
    apiUrl.search ||
    apiUrl.hash
  ) {
    throw new Error('Integration API URL must be the local HTTP origin.')
  }
  if (
    !['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
    databaseUrl.pathname !== '/postgres' ||
    databaseUrl.search ||
    databaseUrl.hash
  ) {
    throw new Error('Integration database must be the local postgres database.')
  }
  const publicKey = values.ANON_KEY || values.PUBLISHABLE_KEY
  const serverKey = values.SERVICE_ROLE_KEY || values.SECRET_KEY
  if (!publicKey || !serverKey) {
    throw new Error('Local Supabase public and server credentials are missing.')
  }
  return { apiUrl: apiUrl.origin, databaseUrl: databaseUrl.href, publicKey, serverKey }
}

export async function loadLocalConfiguration() {
  let bytes
  try {
    bytes = await readFile(new URL('../../supabase/.env.integration.local', import.meta.url))
  } catch {
    throw new Error(
      'Save local credentials first: npx supabase status -o env > supabase/.env.integration.local',
    )
  }
  const text =
    bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.toString('utf16le') : bytes.toString('utf8')
  return validateLocalConfiguration(parseEnv(text.replace(/^\uFEFF/, '')))
}
