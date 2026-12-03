// The guided tour (components/GuidedTour.vue), without Vue: who is offered it, its steps, where
// its bubble goes, and how it moves from one step to the next, page included. Pure, so the tests
// play pages, targets and time with small fakes (tests/js/tour.test.mjs).

// Below this width the bubble becomes a sheet at the bottom of the screen (the threshold of the
// send page, styles/_uploader.scss)
export const NARROW_WIDTH = 600
// After a change of page, how long a step waits for its element before it is skipped: the page
// itself may still be on its way (its code is fetched the first time it opens)
export const TARGET_WAIT_MS = 2000
// On the same page, an element that is not there will not come: the step goes sooner (a header
// button hidden on a narrow screen)
export const SAME_PAGE_WAIT_MS = 300
// Right after a step arrives, a click is a double click on the button that brought it: ignored
export const SETTLE_MS = 300

// Offered by itself once, to a member who never saw it: not before the profile is known, not to an
// admin (who starts it from the profile), not to the guest of a file request, not over a password
// that must be changed first
export const shouldOfferTour = ({ profile, admin, guest, mustChangePassword }) =>
  profile !== null && typeof profile === 'object' && profile.tour_seen_at == null && !admin && !guest && !mustChangePassword

// Each step: the page it shows (null: wherever the tour is), the element it lights ([data-tour],
// named as the step) and the menu tab lit with it ([data-tour-tab]), on the first step of a page.
// The steps of the file requests go when they are off; those of the header stay on the page.
const step = (id, path, tab = null) => ({ id, path, target: id === 'welcome' || id === 'end' ? null : id, tab })

export const tourSteps = ({ fileRequests }) =>
  [
    step('welcome', null),
    step('files', '/'),
    step('expiry', '/'),
    step('downloads', '/'),
    step('password', '/'),
    step('recipients', '/'),
    step('create', '/'),
    ...(fileRequests
      ? [step('requests', '/requests', 'requests'), step('requests_waiting', '/requests'), step('requests_received', '/requests')]
      : []),
    step('shares_filters', '/my-shares', 'my-shares'),
    step('shares', '/my-shares'),
    step('new_share', null),
    step('search', null),
    step('account', null),
    step('end', null)
  ]

// "Step N of M": the welcome and the end are not counted
export const stepCounter = (steps, index) => {
  if (index <= 0 || index >= steps.length - 1) return null
  return { number: index, total: steps.length - 2 }
}

export const canGoBack = (steps, index) => index >= 2 && Boolean(steps[index]?.target)

const clamp = (value, min, max) => Math.max(min, Math.min(value, max))

// Where the bubble goes around its element (boxes in viewport coordinates): below, else above,
// else right, else left; with no room anywhere, over it ('over', no arrow: the component scrolls
// first to avoid it). Always kept within the window, the margin first when the window is narrower
// than the bubble. `arrow`: where its arrow points, along the side it faces.
export const placeBubble = ({ target, bubble, viewport, gap = 16, margin = 16 }) => {
  const bottom = target.top + target.height
  const right = target.left + target.width
  const centreX = target.left + target.width / 2
  const centreY = target.top + target.height / 2

  const across = (top, side) => {
    const left = clamp(centreX - bubble.width / 2, margin, viewport.width - margin - bubble.width)
    return { side, top, left, arrow: clamp(centreX - left, 20, bubble.width - 20) }
  }
  const beside = (left, side) => {
    const top = clamp(centreY - bubble.height / 2, margin, viewport.height - margin - bubble.height)
    return { side, top, left, arrow: clamp(centreY - top, 20, bubble.height - 20) }
  }

  if (bottom + gap + bubble.height <= viewport.height - margin) return across(bottom + gap, 'below')
  if (target.top - gap - bubble.height >= margin) return across(target.top - gap - bubble.height, 'above')
  if (right + gap + bubble.width <= viewport.width - margin) return beside(right + gap, 'right')
  if (target.left - gap - bubble.width >= margin) return beside(target.left - gap - bubble.width, 'left')
  return across(clamp(bottom + gap, margin, viewport.height - margin - bubble.height), 'over')
}

// One run of the tour. go(path) changes the page, waitForTarget(id) resolves with the element or
// null; a step whose element never comes is skipped in the direction of travel. A move started
// later (or the end) makes an older one stop where it is: a late page never reopens a tour that
// was closed, and a second click while a page loads, or just after a step arrived, does nothing.
// onEnd(how) once per run: 'skipped' or 'finished'.
export const createTourRun = ({ steps, go, waitForTarget, onEnd, wrap = (value) => value, now = () => Date.now() }) => {
  const state = wrap({ index: -1, element: null, active: false, moving: false })
  let move = 0
  let arrivedAt = -Infinity
  const settling = () => now() - arrivedAt < SETTLE_MS

  const end = (how) => {
    if (!state.active) return
    move++
    state.active = false
    state.moving = false
    state.index = -1
    state.element = null
    onEnd(how)
  }

  const moveTo = async (from, direction) => {
    const ticket = ++move
    state.moving = true
    try {
      for (let i = from; i >= 0 && i < steps.length; i += direction) {
        const step = steps[i]
        if (step.path) go(step.path)
        let element = null
        if (step.target) {
          element = await waitForTarget(step.target)
          if (ticket !== move) return
          if (!element) continue
        }
        state.index = i
        state.element = element
        arrivedAt = now()
        return
      }
      // Past the last step: the tour is over. Before the first: it stays where it was.
      if (direction > 0) end('finished')
    } finally {
      if (ticket === move) state.moving = false
    }
  }

  const start = (index = 0) => {
    state.active = true
    return moveTo(index, 1)
  }

  const next = async () => {
    if (!state.active || state.moving || settling()) return
    if (state.index >= steps.length - 1) {
      end('finished')
      return
    }
    await moveTo(state.index + 1, 1)
  }

  const previous = async () => {
    if (!state.active || state.moving || settling() || !canGoBack(steps, state.index)) return
    await moveTo(state.index - 1, -1)
  }

  // Escape: the tour is skipped, or finished when its last window is open
  const dismiss = () => end(state.index === steps.length - 1 ? 'finished' : 'skipped')

  return { state, start, next, previous, end, dismiss }
}
