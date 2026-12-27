const element = id => document.getElementById(id)
const scope = 'https://www.googleapis.com/auth/drive.appdata'
const api = 'https://www.googleapis.com'
const name = 'eidetic-drive-test-v1.txt'
let token = ''
let expiry = 0
let busy = false
let client
let timer

function render() {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches
  element('environment').textContent = [location.origin, standalone ? 'Standalone' : 'Browser',
    navigator.onLine ? 'Online' : 'Offline'].join(' · ')
  element('connect').disabled = busy || !client || !!token
  element('read').disabled = element('write').disabled = busy || !token
  element('forget').disabled = busy || !token
}

function report(message) {
  element('status').textContent = message
  const entry = document.createElement('li')
  entry.textContent = new Date().toLocaleTimeString() + ' · ' + message
  element('activity').prepend(entry)
  render()
}

function forget(message) {
  clearTimeout(timer)
  token = ''
  report(message)
}

function checkExpiry() {
  if (token && Date.now() >= expiry) forget('Access expired. Connect again.')
  render()
}

function authorise(result) {
  if (!result.access_token || !result.scope?.split(' ').includes(scope)) {
    return report('Access unavailable. Check consent and try again.')
  }
  token = result.access_token
  expiry = Date.now() + result.expires_in * 1000
  timer = setTimeout(checkExpiry, result.expires_in * 1000)
  report('Connected until ' + new Date(expiry).toLocaleTimeString())
}

async function drive(path, options = {}) {
  checkExpiry()
  if (!token) throw Error()
  const response = await fetch(api + path, {
    ...options,
    headers: { ...options.headers, Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(20000),
  })
  if (response.status === 401) forget('Access rejected. Connect again.')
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

element('connect').onclick = () => {
  report('Waiting for Google. Retry if the window closes without a result.')
  client.requestAccessToken()
}
element('forget').onclick = () => forget('Access forgotten. Google permission remains.')
element('read').onclick = () => sample(false)
element('write').onclick = () => sample(true)
for (const event of ['online', 'offline', 'pageshow']) addEventListener(event, checkExpiry)
document.addEventListener('visibilitychange', checkExpiry)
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
    client = window.google.accounts.oauth2.initTokenClient({
      client_id: id, scope, include_granted_scopes: false, callback: authorise,
      error_callback: () => report('Google window closed or blocked. Try connecting again.'),
    })
    report('Ready to connect.')
  }
} catch {
  report('Could not initialise. Check the network and configuration, then reload.')
}
