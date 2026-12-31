import test from 'node:test'
import assert from 'node:assert/strict'
import { runConcurrency } from './docs/concurrency.js'

function simulate(mode) {
  const files = []
  const lines = []
  async function request(path, options = {}) {
    const url = new URL(path, 'https://example.test')
    if (options.method === 'POST') {
      const parts = options.body.split('\r\n')
      const { name, parents } = JSON.parse(parts[3])
      assert.deepEqual(parents, ['appDataFolder'])
      const id = String(files.length + 1)
      files.push({ id, name, body: parts.at(-3), version: 1 })
      return Response.json({ id })
    }
    if (url.searchParams.has('q')) {
      const matches = files.filter(f => url.searchParams.get('q').includes("'" + f.name + "'"))
      const offset = Number(url.searchParams.get('pageToken'))
      return Response.json({ files: matches.slice(offset, offset + 1),
        nextPageToken: matches.length > offset + 1 ? String(offset + 1) : undefined })
    }
    const file = files.find(f => f.id === url.pathname.split('/').pop())
    const tag = '"' + file.version + '"'
    if (options.method === 'PATCH') {
      const match = options.headers['If-Match']
      if (match && mode === 'blocked') throw new TypeError()
      if (match && match !== tag && mode !== 'ignored' && !(mode === 'stale' && file.version > 1)) {
        return new Response(null, { status: 412 })
      }
      file.version++
      file.body = options.body
      return Response.json({})
    }
    if (url.searchParams.has('alt')) return new Response(file.body, { headers: mode === 'hidden' ? {} : { etag: tag } })
    return Response.json({ version: file.version })
  }
  return { files, lines, result: runConcurrency(request, line => lines.push(line)) }
}

test('guarded writes converge, including retries, races and lost acknowledgements', async () => {
  const { files, lines, result } = simulate('guarded')
  assert.match(await result, /Guarded trials passed/)
  assert.equal(files.length, 19)
  assert.equal(lines.filter(line => line.includes('passed including retry')).length, 12)
  for (const file of files.slice(6)) {
    assert.equal(file.body, '["A","B","C","D","E"]')
    assert.equal(file.version, 3)
  }
})
for (const [mode, expected] of [['ignored', /Wrong If-Match/], ['hidden', /No strong/]]) {
  test(mode + ' guard skips dependent writes', async () => {
    const { files, result } = simulate(mode)
    assert.match(await result, expected)
    assert.equal(files.length, 6)
  })
}
test('detects an accepted stale write even if wrong validator probe passed', async () => {
  await assert.rejects(simulate('stale').result, /exactly one/)
})
test('browser rejection leaves first creation evidence intact', async () => {
  const { lines, result } = simulate('blocked')
  await assert.rejects(result, TypeError)
  assert.equal(lines.filter(line => line.includes('Both contributions verified')).length, 2)
})
