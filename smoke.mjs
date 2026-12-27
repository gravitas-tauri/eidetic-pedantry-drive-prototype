import assert from 'node:assert/strict'
import test from 'node:test'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem() {}, setItem() {}, removeItem() {},
} })

test('connect, verify, read from a second page and forget', async () => {
  let sample
  async function openPage(page) {
    const nodes = {}
    const node = id => nodes[id] ??= { replaceChildren() {}, append() {} }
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
    await nodes.connect.onclick()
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

test('opt-in continuity, expiry, blocked popup, manual recovery and relaunch', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 100000 })
  globalThis.location = { origin: 'http://localhost:8787' }
  globalThis.matchMedia = () => ({ matches: true })
  globalThis.window = { google: { accounts: { oauth2: {} } } }
  const stored = new Map()
  const events = {}
  const prompts = []
  let blocked = false
  let reads = 0
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => stored.get(key),
    setItem: (key, value) => stored.set(key, value),
    removeItem: key => stored.delete(key),
  } })
  const tick = async ms => {
    t.mock.timers.tick(ms)
    await new Promise(resolve => setImmediate(resolve))
  }
  async function launch(id) {
    const nodes = {}
    const listen = (name, handler) => { events[name] = handler }
    globalThis.addEventListener = listen
    globalThis.document = {
      addEventListener: listen,
      getElementById: key => nodes[key] ??= { replaceChildren() {}, append() {} },
      createElement: () => ({}),
      head: { append(script) { script.onload() } },
    }
    window.google.accounts.oauth2.initTokenClient = ({ callback, error_callback, scope }) => ({
      requestAccessToken({ prompt }) {
        prompts.push(prompt)
        if (blocked) return error_callback({ type: 'popup_failed_to_open' })
        return callback({ access_token: 'test-only-value', scope, expires_in: 60 })
      },
    })
    globalThis.fetch = async (url, options) => {
      if (url === './config.json') return Response.json('test')
      assert.equal(options.cache, 'no-store')
      assert.equal(options.method, undefined)
      reads++
      return Response.json({ files: [] })
    }
    await import('./docs/app.js?' + id)
    await tick(400)
    return nodes
  }
  const first = await launch('initial')
  assert.deepEqual(prompts, [])
  await first.connect.onclick()
  first.auto.checked = true
  first.auto.onchange()
  await tick(400)
  navigator.onLine = false
  events.offline()
  events.visibilitychange()
  await tick(400)
  assert.equal(reads, 2)
  navigator.onLine = true
  events.online()
  await tick(400)
  assert.match(first.status.textContent, /Back online · retained access · Drive confirmed/)
  blocked = true
  first.expire.onclick()
  await tick(6100)
  assert.match(first.status.textContent, /popup blocked/)
  blocked = false
  await first.retry.onclick()
  await tick(60100)
  await tick(400)
  assert.match(first.status.textContent, /Expiry · automatic · Drive confirmed/)
  const next = await launch('restart')
  assert.match(next.status.textContent, /Launch · automatic · Drive confirmed/)
  assert.deepEqual(prompts, ['select_account', 'none', '', 'none', 'none'])
  assert.doesNotMatch(JSON.stringify([...stored]), /test-only-value/)
  next.forget.onclick()
  await launch('forgotten')
  assert.equal(prompts.length, 5)
})
