import { runConcurrency } from './concurrency.js'
const element = id => document.getElementById(id)
const scope = 'https://www.googleapis.com/auth/drive.appdata'
const api = 'https://www.googleapis.com'
const name = 'eidetic-drive-test-v1.txt'
let token = ''
let expiry = 0
let busy = false
let createClient
let timer

const toggle = element('auto')
const historyKey = 'drive-test:checks'
const enabledKey = 'drive-test:enabled'
let checks = []
let pending
let generation = 0
let returningFromGoogle = false
let persistent = false
try {
  toggle.checked = localStorage.getItem(enabledKey) === 'yes'
  const saved = JSON.parse(localStorage.getItem(historyKey) || '[]')
  if (Array.isArray(saved)) checks = saved.slice(0, 40)
  persistent = true
} catch { /* A private window may deny storage. */ }

function logCheck(message) {
  checks.unshift(new Date().toLocaleString() + ' · ' + message)
  checks.length = Math.min(40, checks.length)
  if (persistent) {
    try { localStorage.setItem(historyKey, JSON.stringify(checks)) }
    catch { persistent = false }
  }
  showChecks()
  report(message)
}

function showChecks() {
  const list = element('activity')
  list.replaceChildren()
  for (const text of checks) {
    const item = document.createElement('li')
    item.textContent = text
    list.append(item)
  }
}

function enable(value) {
  toggle.checked = value
  try { localStorage.setItem(enabledKey, value ? 'yes' : 'no') }
  catch { persistent = false }
  clearTimeout(pending)
  render()
}

function render() {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches
  element('environment').textContent = [location.origin, standalone ? 'Standalone' : 'Browser',
    navigator.onLine ? 'Online' : 'Offline'].join(' · ')
  element('connect').disabled = element('retry').disabled = busy || !createClient || !!token
  toggle.disabled = busy || (!toggle.checked && !token)
  element('expire').disabled = busy || !toggle.checked || !token
  element('access').textContent = (token ? 'Access until ' + new Date(expiry).toLocaleTimeString() : 'No access') +
    (persistent ? '' : ' · Storage unavailable. Changes may not persist.')
  element('read').disabled = element('write').disabled = busy || !token
  element('race').disabled = busy || !token || !navigator.onLine || toggle.checked
  element('forget').disabled = busy || !token
}

function report(message) {
  element('status').textContent = message
  render()
}

function forget(message) {
  clearTimeout(timer)
  token = ''
  report(message)
}

function checkExpiry() {
  if (token && Date.now() >= expiry) {
    forget('Access expired.')
    schedule('Expiry')
  }
  render()
}

function schedule(reason, delay = 350) {
  clearTimeout(pending)
  if (!toggle.checked || busy || document.hidden || !navigator.onLine) return
  pending = setTimeout(() => {
    if (!toggle.checked || busy || document.hidden || !navigator.onLine) return
    if (token) verify(reason + ' · retained access')
    else request(reason + ' · automatic', 'none')
  }, delay)
}

async function verify(label) {
  busy = true
  report(label + ' · checking Drive…')
  try {
    const response = await drive('/drive/v3/files?spaces=appDataFolder&pageSize=1&fields=files(id)')
    const { files } = await response.json()
    logCheck(label + (Array.isArray(files) ? ' · Drive confirmed' : ' · Drive unavailable'))
  } catch {
    logCheck(label + (token ? ' · Drive unavailable' : ' · access lost, reconnect'))
  } finally {
    busy = false
    render()
  }
}

function request(label, prompt) {
  if (busy || !createClient || token) return
  clearTimeout(pending)
  busy = true
  const attempt = ++generation
  returningFromGoogle = true
  logCheck(label + ' · requesting access')
  const timeout = setTimeout(() => finish('no response, try reconnecting'), 60000)
  function finish(error, result) {
    if (generation !== attempt) return
    generation++
    returningFromGoogle = document.hidden
    clearTimeout(timeout)
    busy = false
    if (error || !result?.access_token || !result.scope?.split(' ').includes(scope) ||
        !(Number(result.expires_in) > 0)) {
      logCheck(label + ' · ' + (error || 'access unavailable, try reconnecting'))
      return
    }
    token = result.access_token
    expiry = Date.now() + Number(result.expires_in) * 1000
    timer = setTimeout(checkExpiry, expiry - Date.now() + 50)
    return verify(label)
  }
  try {
    return createClient({
      callback: result => finish(result.error === 'interaction_required' ? 'interaction required' : '', result),
      error_callback: error => finish(error.type === 'popup_failed_to_open' ? 'popup blocked' : 'window closed or failed'),
    }).requestAccessToken({ prompt })
  } catch {
    finish('request failed')
  }
}

async function rawDrive(path, options = {}) {
  checkExpiry()
  if (!token) throw Error()
  const response = await fetch(api + path, {
    cache: 'no-store',
    ...options,
    headers: { ...options.headers, Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(20000),
  })
  if (response.status === 401) forget('Access rejected. Connect again.')
  return response
}

async function drive(path, options) {
  const response = await rawDrive(path, options)
  if (!response.ok) throw Error(String(response.status))
  return response
}

async function sample(write) {
  busy = true
  report(write ? 'Writing sample…' : 'Looking for samples…')
  try {
    let id
    let expected
    if (write) {
      expected = crypto.randomUUID()
      const boundary = crypto.randomUUID()
      const body = [
        '--' + boundary, 'Content-Type: application/json; charset=UTF-8', '',
        JSON.stringify({ name, parents: ['appDataFolder'] }),
        '--' + boundary, 'Content-Type: text/plain', '', expected, '--' + boundary + '--', '',
      ].join('\r\n')
      const response = await drive('/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST', body, headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
      })
      id = (await response.json()).id
    } else {
      const query = new URLSearchParams({ spaces: 'appDataFolder', q: "trashed=false and name='" + name + "'",
        orderBy: 'createdTime desc', pageSize: '1', fields: 'files(id)' })
      const response = await drive('/drive/v3/files?' + query)
      id = (await response.json()).files[0]?.id
      if (!id) return report('No sample found. Try writing one.')
    }
    const value = await (await drive('/drive/v3/files/' + encodeURIComponent(id) + '?alt=media')).text()
    if (!/^[0-9a-f-]{36}$/.test(value) || (expected && value !== expected)) {
      return report('Unexpected sample. Verification failed.')
    }
    report((write ? 'Verified ' : 'Latest sample ') + value)
  } catch (error) {
    const code = /^\d{3}$/.test(error.message) ? ' HTTP ' + error.message + '.' : ''
    report('Read unconfirmed.' + code + (write ? ' Write may have succeeded.' : '') +
      (token ? ' Check connectivity and retry reading.' : ' Connect again.'))
  } finally {
    busy = false
    render()
  }
}

element('race').onclick = async () => {
  if (busy || toggle.checked || !token) return
  busy = true
  const output = element('results')
  const summary = element('summary')
  output.value = element('environment').textContent + '\n'
  const log = line => { output.value += line + '\n' }
  summary.textContent = 'Running synthetic writes…'
  summary.focus()
  render()
  try {
    summary.textContent = await runConcurrency(rawDrive, line => {
      log(line)
      if (/^[1-7][.–]/.test(line)) summary.textContent = 'Running ' + line
    })
  } catch (error) {
    const reason = !token ? 'Reconnect and run again.' :
      error instanceof TypeError ? 'Network or browser restriction. Check CORS in DevTools.' :
      error.name === 'TimeoutError' ? 'Timed out. A write may have succeeded.' :
      error instanceof SyntaxError ? 'Unexpected Drive response.' : error.message
    summary.textContent = 'Stopped. ' + reason
  } finally {
    log(summary.textContent)
    busy = false
    render()
  }
}
element('connect').onclick = () => request('Connect', 'select_account')
element('retry').onclick = () => request('Reconnect', '')
element('forget').onclick = () => {
  enable(false)
  forget('Access forgotten. Google permission remains.')
}
element('expire').onclick = () => {
  forget('Access discarded. Checking in six seconds…')
  schedule('Simulated expiry', 6000)
}
toggle.onchange = () => {
  enable(toggle.checked)
  if (toggle.checked) schedule('Enabled')
}
element('clear').onclick = () => {
  checks = []
  try { localStorage.removeItem(historyKey) } catch { persistent = false }
  showChecks()
  report(persistent ? 'History cleared.' : 'Cannot confirm removal from storage.')
}
element('read').onclick = () => sample(false)
element('write').onclick = () => sample(true)
addEventListener('online', () => { checkExpiry(); schedule('Back online') })
addEventListener('offline', () => { clearTimeout(pending); render() })
document.addEventListener('visibilitychange', () => {
  checkExpiry()
  if (!document.hidden && !returningFromGoogle) schedule('Resume')
  if (!document.hidden) returningFromGoogle = false
})
showChecks()
render()

try {
  const id = await (await fetch('./config.json')).json()
  if (!id) {
    report('Configure the public client ID as described in the README, then reload.')
  } else {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    await new Promise((resolve, reject) => {
      script.onload = resolve
      script.onerror = reject
      document.head.append(script)
    })
    createClient = callbacks => window.google.accounts.oauth2.initTokenClient({
      client_id: id, scope, include_granted_scopes: false, ...callbacks,
    })
    logCheck('Launch · ready')
    schedule('Launch')
  }
} catch {
  report('Could not initialise. Check the network and configuration, then reload.')
}
