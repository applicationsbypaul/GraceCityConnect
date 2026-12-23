import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import pg from 'pg'
import { loadLocalConfiguration } from './integration/configuration.mjs'
import { startRegistrationServer } from './integration/registration-server.mjs'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
let database
let frontend
let stopRegistrationServer

try {
  const configuration = await loadLocalConfiguration()
  database = new pg.Client({
    connectionString: configuration.databaseUrl,
    connectionTimeoutMillis: 5000,
  })
  await database.connect()
  const { rows } = await database.query('select count(*)::integer as count from public.submissions')
  if (rows[0].count !== 0) {
    throw new Error(
      'SQL access fixtures require an empty local submissions table. No records were changed.',
    )
  }
  for (const name of ['access.sql', 'member_access.sql']) {
    try {
      await database.query(
        await readFile(new URL('../supabase/tests/' + name, import.meta.url), 'utf8'),
      )
    } finally {
      await database.query('rollback')
    }
    console.log('Local database access checks passed:', name)
  }
  stopRegistrationServer = await startRegistrationServer(configuration)
  Object.assign(process.env, {
    VITE_DEMO_MODE: 'false',
    VITE_MEMBER_ACCOUNTS: 'true',
    VITE_SUPABASE_URL: 'http://127.0.0.1:54325',
    VITE_SUPABASE_PUBLISHABLE_KEY: configuration.publicKey,
    VITE_TURNSTILE_SITE_KEY: 'local-integration-widget',
    VITE_GEOAPIFY_API_KEY: '',
    VITE_PRIVACY_EMAIL: 'privacy@example.invalid',
    VITE_RETENTION_DAYS: '90',
  })
  frontend = await createServer({
    root: projectRoot,
    mode: 'integration',
    server: { host: '127.0.0.1', port: 5186, strictPort: true, open: false },
  })
  await frontend.listen()
  process.exitCode = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        fileURLToPath(new URL('../node_modules/@playwright/test/cli.js', import.meta.url)),
        'test',
        '--config=playwright.integration.config.ts',
        ...process.argv.slice(2),
      ],
      {
        cwd: projectRoot,
        stdio: 'inherit',
        env: {
          ...process.env,
          PLAYWRIGHT_BROWSERS_PATH:
            process.env.PLAYWRIGHT_BROWSERS_PATH ||
            fileURLToPath(new URL('../node_modules/.cache/ms-playwright', import.meta.url)),
        },
      },
    )
    child.once('error', reject)
    child.once('exit', (code) => resolve(code ?? 1))
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Local integration setup failed.')
  process.exitCode = 1
} finally {
  await frontend?.close()
  await stopRegistrationServer?.()
  await database?.end()
}
