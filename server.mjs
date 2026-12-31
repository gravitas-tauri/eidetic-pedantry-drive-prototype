import http from 'node:http'
import https from 'node:https'
import { readFileSync } from 'node:fs'

const { ORIGIN = 'http://localhost:8787', CLIENT_ID = '', CERT, KEY, LAN_IP } = process.env
const origin = new URL(ORIGIN)
const secure = origin.protocol === 'https:'
if (origin.origin !== ORIGIN || (!secure && origin.hostname !== 'localhost')) {
  throw Error('Use an HTTPS origin or http://localhost:8787')
}
const files = new Map([
  ['/', ['text/html', 'index.html']],
  ['/concurrency.js', ['text/javascript', 'concurrency.js']],
  ['/app.js', ['text/javascript', 'app.js']],
  ['/manifest.webmanifest', ['application/manifest+json', 'manifest.webmanifest']],
])
const server = secure
  ? https.createServer({ cert: readFileSync(CERT), key: readFileSync(KEY) })
  : http.createServer()

server.on('request', (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  if (request.headers.host !== origin.host || request.method !== 'GET') {
    return response.writeHead(403).end()
  }
  if (request.url === '/config.json') {
    return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(CLIENT_ID))
  }
  const file = files.get(request.url)
  if (!file) return response.writeHead(404).end()
  response.writeHead(200, { 'Content-Type': file[0] + '; charset=utf-8' })
  response.end(readFileSync(new URL('./docs/' + file[1], import.meta.url)))
})
server.listen(Number(origin.port || (secure ? 443 : 80)), secure ? LAN_IP || '127.0.0.1' : '127.0.0.1',
  () => console.log('Drive test listening at', ORIGIN))
