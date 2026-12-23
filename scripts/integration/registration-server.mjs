import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

export async function startRegistrationServer(configuration) {
  const originalFetch = globalThis.fetch
  const environment = {
    SUPABASE_URL: configuration.apiUrl,
    REGISTRATION_ORIGIN: 'http://127.0.0.1:5186',
    TURNSTILE_SECRET_KEY: 'local-integration-only',
    REGISTRATION_DEDUPE_SECRET: 'local-integration-only-dedupe-secret-123456789',
    ...(configuration.serverKey.startsWith('sb_')
      ? { SUPABASE_SECRET_KEYS: JSON.stringify({ default: configuration.serverKey }) }
      : { SUPABASE_SERVICE_ROLE_KEY: configuration.serverKey }),
  }
  let handler
  globalThis.Deno = {
    env: { get: (name) => environment[name] },
    serve: (callback) => {
      handler = callback
    },
  }
  try {
    const source = (
      await readFile(
        new URL('../../supabase/functions/submit-registration/index.ts', import.meta.url),
        'utf8',
      )
    ).replace(
      '../_shared/validate.ts',
      new URL('../../supabase/functions/_shared/validate.ts', import.meta.url).href,
    )
    const compiled = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText
    await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))
  } finally {
    delete globalThis.Deno
  }

  // Replace only Cloudflare verification in this test process; Auth and database calls stay real.
  globalThis.fetch = async (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.href === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      const token = new URLSearchParams(options?.body).get('response')
      return Response.json({
        success: token === 'local-captcha-token',
        hostname: '127.0.0.1',
        action: 'registration',
      })
    }
    if (url.origin !== configuration.apiUrl) {
      throw new Error('Integration server refused a nonlocal upstream request.')
    }
    return originalFetch(input, options)
  }

  const server = createServer(async (incoming, outgoing) => {
    try {
      const chunks = []
      let size = 0
      for await (const chunk of incoming) {
        size += chunk.length
        if (size > 1048576) {
          outgoing.writeHead(413).end()
          return
        }
        chunks.push(chunk)
      }
      const target = new URL(incoming.url, configuration.apiUrl)
      if (target.origin !== configuration.apiUrl) {
        outgoing.writeHead(400).end()
        return
      }
      const headers = new Headers()
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (value && !['host', 'connection', 'content-length'].includes(name)) {
          headers.set(name, Array.isArray(value) ? value.join(', ') : value)
        }
      }
      const method = incoming.method || 'GET'
      const request = new Request(target, {
        method,
        headers,
        ...(!['GET', 'HEAD'].includes(method) ? { body: Buffer.concat(chunks) } : {}),
      })
      const response =
        target.pathname === '/functions/v1/submit-registration'
          ? await handler(request)
          : await originalFetch(request, { redirect: 'manual' })
      outgoing.statusCode = response.status
      response.headers.forEach((value, name) => {
        if (!['content-encoding', 'content-length', 'transfer-encoding'].includes(name)) {
          outgoing.setHeader(name, value)
        }
      })
      outgoing.end(Buffer.from(await response.arrayBuffer()))
    } catch {
      outgoing
        .writeHead(502, { 'content-type': 'application/json' })
        .end(JSON.stringify({ error: 'Local integration dependency failed.' }))
    }
  })
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(54325, '127.0.0.1', resolve)
    })
  } catch (error) {
    globalThis.fetch = originalFetch
    throw error
  }
  return async () => {
    globalThis.fetch = originalFetch
    await new Promise((resolve) => {
      server.close(resolve)
      server.closeAllConnections()
    })
  }
}
