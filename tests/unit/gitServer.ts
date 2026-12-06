import { spawn } from 'node:child_process'
import { createServer, type Server } from 'node:http'

export interface TestGitServer {
  url: string
  close: () => Promise<void>
}

function headerEnd(buffer: Buffer): number {
  const crlf = buffer.indexOf('\r\n\r\n')
  if (crlf >= 0) return crlf
  return buffer.indexOf('\n\n')
}

/**
 * Minimal smart-HTTP Git server backed by `git http-backend`.
 * Used only by tests so the real engine can push and pull without GitHub.
 */
export async function startGitServer(projectRoot: string): Promise<TestGitServer> {
  const server: Server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      const body = Buffer.concat(chunks)
      const child = spawn('git', ['http-backend'], {
        env: {
          ...process.env,
          GIT_PROJECT_ROOT: projectRoot,
          GIT_HTTP_EXPORT_ALL: '1',
          PATH_INFO: url.pathname,
          QUERY_STRING: url.searchParams.toString(),
          REQUEST_METHOD: request.method ?? 'GET',
          CONTENT_TYPE: String(request.headers['content-type'] ?? ''),
          CONTENT_LENGTH: String(body.length),
          REMOTE_USER: 'tester',
          REMOTE_ADDR: '127.0.0.1'
        }
      })

      const output: Buffer[] = []
      child.stdout.on('data', (chunk: Buffer) => output.push(chunk))
      child.stderr.on('data', () => undefined)
      child.on('error', () => {
        if (!response.headersSent) response.writeHead(500)
        response.end('git http-backend failed')
      })
      child.on('close', (code) => {
        const raw = Buffer.concat(output)
        const split = headerEnd(raw)
        const head = split >= 0 ? raw.subarray(0, split).toString('utf8') : ''
        const payload = split >= 0 ? raw.subarray(split + (raw[split] === 13 ? 4 : 2)) : raw
        let status = code === 0 ? 200 : 500
        const headers: Record<string, string> = {}
        for (const line of head.split(/\r?\n/)) {
          const index = line.indexOf(':')
          if (index < 0) continue
          const key = line.slice(0, index).trim().toLowerCase()
          const value = line.slice(index + 1).trim()
          if (key === 'status') status = Number.parseInt(value, 10) || status
          else headers[key] = value
        }
        if (!response.headersSent) response.writeHead(status, headers)
        response.end(payload)
      })
      child.stdin.end(body)
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve())
      })
  }
}
