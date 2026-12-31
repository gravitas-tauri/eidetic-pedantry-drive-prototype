// Only IDs returned by this run's creates are ever used for updates.
export async function runConcurrency(request, log) {
  const run = crypto.randomUUID()
  const start = performance.now()
  const labels = new Map()
  const label = key => {
    if (!labels.has(key)) labels.set(key, labels.size + 1)
    return labels.get(key)
  }
  const elapsed = () => Math.round(performance.now() - start)
  const encode = history => JSON.stringify([...history])
  const union = (history, event) => [...new Set(history + event)].sort().join('')
  function check(condition, message) {
    if (!condition) throw new Error(message)
  }
  async function send(action, path, options, allow412 = false) {
    const time = elapsed()
    const response = await request(path, options)
    log(time + '–' + elapsed() + ' ms ' + action + ' HTTP ' + response.status)
    check(response.ok || (allow412 && response.status === 412), 'Unexpected HTTP ' + response.status)
    return response
  }
  async function create(name, history) {
    const boundary = crypto.randomUUID()
    const body = [
      '--' + boundary, 'Content-Type: application/json', '',
      JSON.stringify({ name, parents: ['appDataFolder'] }),
      '--' + boundary, 'Content-Type: application/json', '', encode(history), '--' + boundary + '--', '',
    ].join('\r\n')
    const response = await send('create ' + history, '/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST', body, headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
    })
    const { id } = await response.json()
    check(typeof id === 'string' && id.length, 'Missing file ID')
    log('Created F' + label(id) + ' ' + history)
    return id
  }
  async function read(id, expected) {
    const path = '/drive/v3/files/' + encodeURIComponent(id)
    const file = 'F' + label(id)
    const response = await send(file + ' read', path + '?alt=media')
    const tag = response.headers.get('etag')
    const body = await response.text()
    const meta = await send(file + ' metadata', path + '?fields=version')
    const { version } = await meta.json()
    log(file + ' v' + version + ' ' + (tag ? 'tag ' + label(tag) : 'no visible tag') +
      (body === encode(expected) ? ' ' + expected : ' unexpected contents'))
    check(body === encode(expected), 'Readback differs from ' + expected)
    return { id, tag, history: expected }
  }
  async function write(writer, guarded = true) {
    const headers = { 'Content-Type': 'application/json' }
    if (guarded) headers['If-Match'] = writer.tag
    const response = await send('F' + label(writer.id) + ' publish ' + writer.history +
      (guarded ? ' tag ' + label(writer.tag) : ' unguarded'),
      '/upload/drive/v3/files/' + encodeURIComponent(writer.id) + '?uploadType=media',
      { method: 'PATCH', headers, body: encode(writer.history) }, guarded)
    return response.ok
  }
  async function pair(promises) {
    const results = await Promise.allSettled(promises)
    return results.map(result => {
      if (result.status === 'rejected') throw result.reason
      return result.value
    })
  }
  async function prepare(name, guarded = true) {
    log(name)
    const id = await create(run + '-' + name, 'ABC')
    const snapshots = await pair([read(id, 'ABC'), read(id, 'ABC')])
    if (guarded) {
      const tag = snapshots[0].tag
      check(/^"[^"]*"$/.test(tag ?? '') && tag === snapshots[1].tag, 'No matching strong media ETags visible')
    }
    return snapshots.map((snapshot, i) => ({ ...snapshot, history: union(snapshot.history, i ? 'E' : 'D') }))
  }
  async function reconcile(writer, expected) {
    const fresh = await read(writer.id, expected)
    const history = union(fresh.history, writer.history)
    check(history === 'ABCDE', 'Missing contribution')
    if (history === fresh.history) return
    check(/^"[^"]*"$/.test(fresh.tag ?? ''), 'Missing retry validator')
    check(await write({ ...fresh, history }), 'Retry rejected')
  }
  async function trial(name, reverse, overlap) {
    const writers = await prepare(name)
    if (reverse) writers.reverse()
    const [a, b] = writers
    let accepted
    if (overlap) {
      accepted = await pair([write(a), write(b)])
    } else {
      check(await write(a), 'First write rejected')
      await read(a.id, a.history)
      accepted = [true, await write(b)]
    }
    check(accepted[0] !== accepted[1], 'Expected exactly one accepted update')
    const winner = writers[accepted.indexOf(true)]
    const loser = writers[accepted.indexOf(false)]
    await reconcile(loser, winner.history)
    await pair(writers.map(writer => reconcile(writer, 'ABCDE')))
    log(name + ' passed including retry and repeat read')
  }
  async function list(name) {
    const ids = []
    let page
    do {
      const query = new URLSearchParams({ spaces: 'appDataFolder', q: "trashed=false and name='" + name + "'",
        fields: 'nextPageToken,incompleteSearch,files(id)' })
      if (page) query.set('pageToken', page)
      const response = await send('list', '/drive/v3/files?' + query)
      const result = await response.json()
      check(!result.incompleteSearch, 'Incomplete listing')
      ids.push(...result.files.map(file => file.id))
      page = result.nextPageToken
    } while (page)
    return ids
  }
  async function bootstrap(overlap) {
    const mode = overlap ? 'parallel' : 'delayed'
    const name = run + '-' + mode
    log('7. First creation ' + mode)
    const lists = await pair([list(name), list(name)])
    check(lists.every(ids => !ids.length), 'Namespace already occupied')
    const bodies = ['ABCD', 'ABCE']
    const ids = overlap ? await pair(bodies.map(body => create(name, body)))
      : [await create(name, bodies[0]), await create(name, bodies[1])]
    const found = await list(name)
    log(mode + ' discovered ' + found.map(id => 'F' + label(id)).join(', '))
    check(new Set(ids).size === 2 && found.length === 2 && ids.every(id => found.includes(id)),
      'Could not discover both distinct files')
    for (const id of found) await read(id, bodies[ids.indexOf(id)])
    log(mode + ' created two same-name files. Both contributions verified.')
  }

  log('Run ' + run)
  const [first, second] = await prepare('1. Unguarded control', false)
  await write(first, false)
  await read(first.id, first.history)
  await write(second, false)
  await read(second.id, second.history)
  log('Control reproduced lost D')
  await bootstrap(true)
  await bootstrap(false)
  const [probe] = await prepare('2. Validator probe', false)
  const ignored = await write({ ...probe, tag: '"' + crypto.randomUUID() + '"' })
  await read(probe.id, ignored ? 'ABCD' : 'ABC')
  let result
  if (ignored) result = 'Wrong If-Match accepted'
  else if (!/^"[^"]*"$/.test(probe.tag ?? '')) result = 'No strong media ETag visible'
  else {
    check(await write(probe), 'Correct validator rejected')
    await read(probe.id, 'ABCD')
    await trial('3. D first', false, false)
    await trial('3. E first', true, false)
    for (let i = 1; i <= 10; i++) await trial('4–5. Race ' + i, i % 2 === 0, true)
    const [a, b] = await prepare('6. Lost acknowledgement')
    check(await write(a), 'Harness did not observe a commit')
    await reconcile(b, a.history)
    await reconcile(a, 'ABCDE')
    log('Lost acknowledgement recovered')
    result = 'Guarded trials passed'
  }
  if (ignored || !/^"[^"]*"$/.test(probe.tag ?? '')) log(result + '. Skipping cases 3–6.')
  return result + '. Both creation trials produced duplicate names.'
}
