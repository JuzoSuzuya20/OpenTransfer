// The page a recipient meets while the archive of a share is built (resources/views/shares): it
// reloads until the archive comes, and the archive comes as a download, which leaves the page as it
// was. Still there a few seconds after a try: the download started, the page says so and stops
// reloading (else it would download the file again and again).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { waitForArchive, ARCHIVE_RETRY_MS, STARTED_AFTER_MS } from '../../resources/js/lib/archiveWait.js'

const fakeClock = () => {
  let time = 0
  let next = 1
  const timers = new Map()
  return {
    setTimer: (callback, delay) => {
      const id = next++
      timers.set(id, { at: time + delay, callback })
      return id
    },
    clearTimer: (id) => timers.delete(id),
    advance(ms) {
      const until = time + ms
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        timers.delete(due[0])
        time = due[1].at
        due[1].callback()
      }
      time = until
    }
  }
}

const setup = () => {
  const clock = fakeClock()
  const calls = { reload: 0, started: 0 }
  const wait = waitForArchive({ reload: () => calls.reload++, onStarted: () => calls.started++, ...clock })
  return { clock, calls, wait }
}

test('it tries again after a while', () => {
  const { clock, calls } = setup()
  clock.advance(ARCHIVE_RETRY_MS - 1)
  assert.equal(calls.reload, 0)
  clock.advance(1)
  assert.equal(calls.reload, 1)
})

test('still there a few seconds after a try: the download started, and it reloads no more', () => {
  const { clock, calls } = setup()
  clock.advance(ARCHIVE_RETRY_MS + STARTED_AFTER_MS)
  assert.equal(calls.started, 1)
  clock.advance(10 * 60_000)
  assert.equal(calls.reload, 1, 'the file is not downloaded again by itself')
})

test('"try now" reloads at once instead of waiting', () => {
  const { clock, calls, wait } = setup()
  wait.tryNow()
  assert.equal(calls.reload, 1)
  clock.advance(ARCHIVE_RETRY_MS)
  assert.equal(calls.reload, 1, 'the planned try is cancelled')
  assert.equal(calls.started, 1)
})

test('"download again" after it started downloads once more, and only once', () => {
  const { clock, calls, wait } = setup()
  clock.advance(ARCHIVE_RETRY_MS + STARTED_AFTER_MS)
  wait.tryNow()
  clock.advance(10 * 60_000)
  assert.equal(calls.reload, 2)
})
