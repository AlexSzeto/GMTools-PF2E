/**
 * A stand-in Ollama server for tests. Each request to `/api/generate` takes
 * the next scripted answer: a string becomes `{ response }`, an object is
 * sent as-is with its `status` (default 200).
 */
import http from 'http'

/**
 * @param {(string | { status?: number, body: object })[]} answers
 * @returns {Promise<{ url: string, requests: object[], close: () => Promise<void> }>}
 */
export async function startMockOllama(answers = []) {
  const queue = [...answers]
  const requests = []
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      if (req.method !== 'POST' || req.url !== '/api/generate') {
        res.writeHead(404, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ error: 'not found' }))
      }
      requests.push(JSON.parse(raw || '{}'))
      const next = queue.length ? queue.shift() : ''
      const { status = 200, body } =
        typeof next === 'string'
          ? { body: { response: next, done: true } }
          : next
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
