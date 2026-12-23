import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const cliPath = fileURLToPath(new URL('../node_modules/@playwright/test/cli.js', import.meta.url))
const browserCache = fileURLToPath(new URL('../node_modules/.cache/ms-playwright', import.meta.url))
const argumentsToForward = process.argv.slice(2)
const isTestRun = argumentsToForward[0] === 'test'
let server

try {
  if (isTestRun) {
    Object.assign(process.env, {
      VITE_DEMO_MODE: 'true',
      VITE_MEMBER_ACCOUNTS: 'true',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_GEOAPIFY_API_KEY: '',
      VITE_PRIVACY_EMAIL: 'privacy@example.invalid',
      VITE_RETENTION_DAYS: '90',
    })
    const { createServer } = await import('vite')
    server = await createServer({
      root: projectRoot,
      mode: 'e2e',
      server: { host: '127.0.0.1', port: 5185, strictPort: true, open: false },
    })
    await server.listen()
  }
  process.exitCode = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, ...argumentsToForward], {
      cwd: projectRoot,
      stdio: 'inherit',
      env: {
        ...process.env,
        PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || browserCache,
      },
    })
    child.once('error', reject)
    child.once('exit', (status) => resolve(status ?? 1))
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await server?.close()
}
