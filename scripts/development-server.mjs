import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { developmentEnvironment } from './development-environment.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const mode = process.argv[2]
try {
  const values = mode === 'production' ? loadEnv('production', root, 'VITE_') : {}
  const environment = developmentEnvironment(mode, values)
  console.log(
    mode === 'production'
      ? 'Production preview: requests use the hosted Supabase project.'
      : 'Fictional demo: no Supabase database is used. Docker integration tests: npm run test:integration.',
  )
  const child = spawn(
    process.execPath,
    [
      fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)),
      '--mode',
      mode === 'production' ? 'production' : 'demo',
      ...process.argv.slice(3),
    ],
    { cwd: root, stdio: 'inherit', env: { ...process.env, ...environment } },
  )
  child.once('error', (error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  child.once('exit', (status) => {
    process.exitCode = status ?? 1
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Development server setup failed.')
  process.exitCode = 1
}
