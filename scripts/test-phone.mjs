import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'vite'

process.env.VITE_DEMO_MODE = 'true'

let server
let tunnel
let stopping = false

function stop() {
  stopping = true
  tunnel?.kill()
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)

try {
  server = await createServer({
    server: { host: '127.0.0.1', port: 5180, strictPort: false },
  })

  if (!stopping) {
    await server.listen()
  }
  if (!stopping) {
    const { port } = server.httpServer.address()
    const executable = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared'

    console.log('Phone preview is in demo mode. Use fictional information only.')
    console.log('Open the HTTPS link printed by Cloudflare. Press Ctrl+C to stop the preview.')

    tunnel = spawn(
      executable,
      ['tunnel', '--url', `http://127.0.0.1:${port}`, '--http-host-header', `localhost:${port}`],
      { stdio: 'inherit' },
    )

    const [code, signal] = await once(tunnel, 'exit')
    if (!stopping && (code !== 0 || signal)) {
      throw new Error(`Cloudflare Tunnel exited (${signal ?? code}).`)
    }
  }
} catch (error) {
  if (!stopping) {
    console.error(
      error.code === 'ENOENT'
        ? 'cloudflared was not found. Install it and reopen your terminal, then try again.'
        : error.message,
    )
    process.exitCode = 1
  }
} finally {
  try {
    await server?.close()
  } finally {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
}
