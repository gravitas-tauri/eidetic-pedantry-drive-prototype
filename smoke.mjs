import assert from 'node:assert/strict'
import test from 'node:test'

test('connect, verify, read from a second page and forget', async () => {
  let sample
  async function openPage(page) {
    const nodes = {}
    const node = id => nodes[id] ??= { prepend() {} }
    Object.assign(globalThis, {
      location: { origin: 'http://localhost:8787' },
      matchMedia: () => ({ matches: true }),
      addEventListener() {},
      document: {
        getElementById: node, createElement: () => ({}), addEventListener() {},
        head: { append(script) { script.onload() } },
      },
      window: { google: { accounts: { oauth2: {
        initTokenClient: ({ callback, scope }) => ({
          requestAccessToken: () => callback({ access_token: 'synthetic', scope, expires_in: 3600 }),
        }),
      } } } },
      async fetch(url, options) {
        if (url === './config.json') return Response.json('test')
        assert.equal(options.headers.Authorization, 'Bearer synthetic')
        if (url.includes('uploadType')) {
          assert.match(options.body, /appDataFolder/)
          sample = options.body.split('\r\n').at(-3)
          return Response.json({ id: 'sample' })
        }
        if (url.includes('alt=media')) return new Response(sample)
        return Response.json({ files: sample ? [{ id: 'sample' }] : [] })
      },
    })
    await import('./docs/app.js?' + page)
    nodes.connect.onclick()
    return nodes
  }
  const phone = await openPage('phone')
  await phone.read.onclick()
  assert.match(phone.status.textContent, /No sample/)
  await phone.write.onclick()
  phone.forget.onclick()
  assert.equal(phone.read.disabled, true)
  assert.match(sample, /^[a-f0-9-]{36}$/)
  const tablet = await openPage('tablet')
  await tablet.read.onclick()
  const result = tablet.status.textContent
  tablet.forget.onclick()
  assert.equal(result, 'Latest sample ' + sample)
})
