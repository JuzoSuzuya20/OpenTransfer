// The guided tour (components/GuidedTour.vue): who is offered it, its steps, where its bubble goes,
// and how it moves from one step (and one page) to the next. No browser here: pages, targets and
// time are played by small fakes.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shouldOfferTour, tourSteps, stepCounter, canGoBack, placeBubble, createTourRun, SETTLE_MS } from '../../resources/js/lib/tour.js'

test('a member who never saw it is offered the tour', () => {
  assert.equal(shouldOfferTour({ profile: { tour_seen_at: null }, admin: false, guest: false, mustChangePassword: false }), true)
})

test('nobody else is offered it', () => {
  const base = { profile: { tour_seen_at: null }, admin: false, guest: false, mustChangePassword: false }
  assert.equal(shouldOfferTour({ ...base, profile: null }), false)
  assert.equal(shouldOfferTour({ ...base, profile: { tour_seen_at: '2026-12-03T09:00:00Z' } }), false)
  assert.equal(shouldOfferTour({ ...base, guest: true }), false)
  assert.equal(shouldOfferTour({ ...base, mustChangePassword: true }), false)
})

const ALL = ['welcome', 'files', 'expiry', 'downloads', 'password', 'recipients', 'create', 'requests', 'requests_waiting', 'requests_received', 'shares_filters', 'shares', 'new_share', 'search', 'account', 'end']

test('an admin who has not seen it is offered it too: the box of their account says so', () => {
  assert.equal(shouldOfferTour({ profile: { tour_seen_at: null }, admin: true, guest: false, mustChangePassword: false }), true)
  assert.equal(shouldOfferTour({ profile: { tour_seen_at: '2026-12-03T09:00:00Z' }, admin: true, guest: false, mustChangePassword: false }), false)
})

test('the steps, with and without file requests', () => {
  assert.deepEqual(tourSteps({ fileRequests: true }).map((s) => s.id), ALL)
  assert.deepEqual(tourSteps({ fileRequests: false }).map((s) => s.id), ALL.filter((id) => !id.startsWith('requests')))
  const byId = Object.fromEntries(tourSteps({ fileRequests: true }).map((s) => [s.id, s]))
  assert.deepEqual(byId.welcome, { id: 'welcome', path: null, target: null })
  assert.deepEqual(byId.files, { id: 'files', path: '/', target: 'files' })
  assert.deepEqual(byId.recipients, { id: 'recipients', path: '/', target: 'recipients' })
  assert.deepEqual(byId.requests, { id: 'requests', path: '/requests', target: 'requests' })
  assert.deepEqual(byId.requests_waiting, { id: 'requests_waiting', path: '/requests', target: 'requests_waiting' })
  assert.deepEqual(byId.shares_filters, { id: 'shares_filters', path: '/my-shares', target: 'shares_filters' })
  assert.deepEqual(byId.shares, { id: 'shares', path: '/my-shares', target: 'shares' })
  // The header is on every page: its steps stay where the tour is
  assert.deepEqual(byId.new_share, { id: 'new_share', path: null, target: 'new_share' })
  assert.deepEqual(byId.end, { id: 'end', path: null, target: null })
})

test('the counter leaves out the welcome and the end', () => {
  const steps = tourSteps({ fileRequests: true })
  assert.equal(stepCounter(steps, 0), null)
  assert.deepEqual(stepCounter(steps, 1), { number: 1, total: 14 })
  assert.deepEqual(stepCounter(steps, 14), { number: 14, total: 14 })
  assert.equal(stepCounter(steps, 15), null)
  assert.deepEqual(stepCounter(tourSteps({ fileRequests: false }), 11), { number: 11, total: 11 })
})

test('back only from the second step on', () => {
  const steps = tourSteps({ fileRequests: true })
  assert.equal(canGoBack(steps, 1), false)
  assert.equal(canGoBack(steps, 2), true)
  assert.equal(canGoBack(steps, 15), false)
})

const viewport = { width: 1280, height: 800 }
const bubble = { width: 380, height: 220 }

test('the bubble goes below when it fits, centred on the target', () => {
  assert.deepEqual(
    placeBubble({ target: { top: 100, left: 260, width: 760, height: 300 }, bubble, viewport }),
    { side: 'below', top: 416, left: 450, arrow: 190 })
})

test('above when below is too short, right when neither fits', () => {
  assert.equal(placeBubble({ target: { top: 550, left: 260, width: 760, height: 52 }, bubble, viewport }).side, 'above')
  assert.equal(placeBubble({ target: { top: 180, left: 48, width: 560, height: 470 }, bubble, viewport }).side, 'right')
})

test('left when only the left has room', () => {
  assert.deepEqual(
    placeBubble({ target: { top: 180, left: 900, width: 364, height: 470 }, bubble, viewport }),
    { side: 'left', top: 305, left: 504, arrow: 110 })
})

test('over the element when nothing has room, still within the window', () => {
  const place = placeBubble({ target: { top: 72, left: 16, width: 1248, height: 700 }, bubble, viewport })
  assert.equal(place.side, 'over')
  assert.ok(place.top >= 16 && place.top + bubble.height <= viewport.height - 16)
  assert.ok(place.left >= 16 && place.left + bubble.width <= viewport.width - 16)
})

test('a window narrower than the bubble keeps it on screen', () => {
  const place = placeBubble({ target: { top: 100, left: 0, width: 300, height: 100 }, bubble, viewport: { width: 320, height: 800 } })
  assert.equal(place.left, 16)
  assert.ok(place.top >= 16)
})

// The pages and the targets: every target is there unless listed as missing, after `delay` ms. The
// clock moves on a second at each look, so the pause after each step never holds a click back.
const fakes = ({ missing = [], delay = 0 } = {}) => {
  const paths = []
  const ends = []
  let time = 0
  return {
    paths,
    ends,
    now: () => (time += 1000),
    go: (path) => paths.push(path),
    waitForTarget: (id) => new Promise((resolve) => setTimeout(() => resolve(missing.includes(id) ? null : { id }), delay)),
    onEnd: (how) => ends.push(how)
  }
}

test('goes through every step and ends finished', async () => {
  const f = fakes()
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(0)
  assert.equal(run.state.index, 0)
  for (let i = 0; i < 15; i++) await run.next()
  assert.equal(run.state.index, 15)
  assert.deepEqual(f.paths, ['/', '/', '/', '/', '/', '/', '/requests', '/requests', '/requests', '/my-shares', '/my-shares'])
  await run.next()
  assert.deepEqual(f.ends, ['finished'])
  assert.equal(run.state.active, false)
})

test('a step whose target never comes is skipped, in the direction of travel', async () => {
  const f = fakes({ missing: ['requests', 'requests_waiting', 'requests_received'] })
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(6)
  await run.next()
  assert.equal(run.state.index, 10)
  await run.previous()
  assert.equal(run.state.index, 6)
  assert.deepEqual(f.ends, [])
})

test('a second next while moving is ignored', async () => {
  const f = fakes({ delay: 20 })
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(1)
  await Promise.all([run.next(), run.next()])
  assert.equal(run.state.index, 2)
})

test('ending while a page loads keeps the tour closed', async () => {
  const f = fakes({ delay: 20 })
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(1)
  const moving = run.next()
  run.end('skipped')
  await moving
  assert.equal(run.state.active, false)
  assert.equal(run.state.index, -1)
  assert.deepEqual(f.ends, ['skipped'])
})

test('ending twice calls onEnd once', async () => {
  const f = fakes()
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(0)
  run.end('skipped')
  run.end('finished')
  assert.deepEqual(f.ends, ['skipped'])
})

test('start(1) skips the welcome', async () => {
  const f = fakes()
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(1)
  assert.equal(run.state.index, 1)
  assert.equal(run.state.active, true)
  assert.deepEqual(f.paths, ['/'])
  assert.deepEqual(run.state.element, { id: 'files' })
})

test('a click right after a step arrives is ignored (a double click on the same page)', async () => {
  let time = 0
  const f = fakes()
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f, now: () => time })
  await run.start(1)
  time = SETTLE_MS - 100
  await run.next()
  assert.equal(run.state.index, 1, 'too soon')
  time = SETTLE_MS + 100
  await run.next()
  assert.equal(run.state.index, 2)
})

test('previous does nothing on the first step', async () => {
  const f = fakes()
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(1)
  await run.previous()
  assert.equal(run.state.index, 1)
})

test('Escape skips the tour, or finishes it on its last window', async () => {
  const first = fakes()
  const skipped = createTourRun({ steps: tourSteps({ fileRequests: true }), ...first })
  await skipped.start(3)
  skipped.dismiss()
  assert.deepEqual(first.ends, ['skipped'])

  const last = fakes()
  const finished = createTourRun({ steps: tourSteps({ fileRequests: true }), ...last })
  await finished.start(15)
  finished.dismiss()
  assert.deepEqual(last.ends, ['finished'])
})

test('starting again while it runs moves to the step asked', async () => {
  const f = fakes()
  const run = createTourRun({ steps: tourSteps({ fileRequests: true }), ...f })
  await run.start(5)
  await run.start(1)
  assert.equal(run.state.index, 1)
  assert.equal(run.state.active, true)
  assert.deepEqual(f.ends, [])
})
