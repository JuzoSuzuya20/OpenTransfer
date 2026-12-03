<script setup>
// The guided tour: over the real pages, a veil with a hole around the element a step explains and
// a bubble beside it (a sheet at the bottom of a phone). The logic lives in lib/tour.js; this
// component draws, measures and takes the keyboard. The application underneath is inert meanwhile:
// the tour shows, nobody creates anything by mistake. Started by App.vue (start), it says how it
// ended (ended: 'skipped' or 'finished').
import { ref, reactive, shallowRef, computed, watch, nextTick, inject, onBeforeUnmount } from 'vue'
import { useTranslate } from '@tolgee/vue'
import { X, Compass, Send, Inbox, List, Check } from 'lucide-vue-next'
import {
  tourSteps,
  stepCounter,
  canGoBack,
  placeBubble,
  createTourRun,
  NARROW_WIDTH,
  TARGET_WAIT_MS,
  SAME_PAGE_WAIT_MS
} from '../lib/tour'

const props = defineProps({
  fileRequests: { type: Boolean, default: false },
  appName: { type: String, default: '' }
})
const emit = defineEmits(['ended'])
const { t } = useTranslate()
const navigate = inject('navigate')

const run = shallowRef(null)
const steps = shallowRef([])
const root = ref(null)
const bubble = ref(null)
const primary = ref(null)
const announcement = ref('')
const viewport = reactive({ width: window.innerWidth, height: window.innerHeight })
const hole = ref(null)
const tabHole = ref(null)
const bubbleSize = reactive({ width: 380, height: 240 })
let returnFocus = null
let navigatedAt = -Infinity
let frame = 0

const state = computed(() => run.value?.state ?? null)
const active = computed(() => Boolean(state.value?.active))
// Nothing is drawn around an element while the tour moves to the next one (the page may change)
const step = computed(() => (active.value && !state.value.moving ? steps.value[state.value.index] ?? null : null))
const stepId = computed(() => step.value?.id ?? null)
const counter = computed(() => (step.value ? stepCounter(steps.value, state.value.index) : null))
const canBack = computed(() => (step.value ? canGoBack(steps.value, state.value.index) : false))
const narrow = computed(() => viewport.width < NARROW_WIDTH)
const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

const stepText = computed(() => {
  if (stepId.value === 'files' && (narrow.value || touch)) return t.value('tour.files.text_touch')
  return t.value(`tour.${stepId.value}.text`)
})

const placement = computed(() =>
  hole.value && !narrow.value ? placeBubble({ target: hole.value, bubble: bubbleSize, viewport }) : null
)
const bubbleStyle = computed(() =>
  placement.value ? { top: `${Math.round(placement.value.top)}px`, left: `${Math.round(placement.value.left)}px` } : {}
)
const arrowStyle = computed(() => {
  if (!placement.value) return {}
  const along = `${Math.round(placement.value.arrow)}px`
  return placement.value.side === 'below' || placement.value.side === 'above' ? { left: along } : { top: along }
})

// --- Finding and following the elements -------------------------------------------------------

const go = (path) => {
  if (window.location.pathname === path) return
  navigatedAt = performance.now()
  navigate(path)
}

const findTarget = (id) => {
  const element = document.querySelector(`[data-tour="${id}"]`)
  if (!element) return null
  const box = element.getBoundingClientRect()
  return box.width > 0 && box.height > 0 ? element : null
}

// A page opens with its blocks rising into place (styles/_motion.scss): an element is measured
// once the animations of its own and of its parents are over, or after a second at most
const settled = (element) => {
  const running = []
  for (let node = element; node && node !== document.body; node = node.parentElement) {
    for (const animation of node.getAnimations?.() ?? []) {
      if (animation.playState === 'running' || animation.playState === 'pending') running.push(animation)
    }
  }
  if (running.length === 0) return Promise.resolve()
  return Promise.race([
    Promise.all(running.map((animation) => animation.finished.catch(() => {}))),
    new Promise((resolve) => setTimeout(resolve, 1000))
  ])
}

const waitForTarget = (id) =>
  new Promise((resolve) => {
    const started = performance.now()
    // After a change of page the page may still be on its way; on the same page, it is there or not
    const limit = started - navigatedAt < TARGET_WAIT_MS ? TARGET_WAIT_MS : SAME_PAGE_WAIT_MS
    const look = () => {
      const element = findTarget(id)
      if (element) {
        settled(element).then(() => resolve(element.isConnected ? element : null))
        return
      }
      if (performance.now() - started >= limit) return resolve(null)
      requestAnimationFrame(look)
    }
    look()
  })

const padded = (box, by) => ({ top: box.top - by, left: box.left - by, width: box.width + 2 * by, height: box.height + 2 * by })
const sameBox = (a, b) =>
  a === b || (a && b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

const measure = () => {
  if (viewport.width !== window.innerWidth) viewport.width = window.innerWidth
  if (viewport.height !== window.innerHeight) viewport.height = window.innerHeight
  const element = step.value?.target ? state.value.element : null
  const nextHole = element?.isConnected ? padded(element.getBoundingClientRect(), 6) : null
  if (!sameBox(hole.value, nextHole)) hole.value = nextHole
  const tab = step.value?.tab && !narrow.value ? document.querySelector(`[data-tour-tab="${step.value.tab}"]`) : null
  const nextTab = tab ? padded(tab.getBoundingClientRect(), 2) : null
  if (!sameBox(tabHole.value, nextTab)) tabHole.value = nextTab
  if (bubble.value) {
    if (bubbleSize.width !== bubble.value.offsetWidth) bubbleSize.width = bubble.value.offsetWidth
    if (bubbleSize.height !== bubble.value.offsetHeight) bubbleSize.height = bubble.value.offsetHeight
  }
}

// The hole and the bubble follow their element at every frame while the tour runs: the page may
// scroll, a block may still move or grow
const track = () => {
  measure()
  frame = requestAnimationFrame(track)
}
const stopTracking = () => {
  cancelAnimationFrame(frame)
  frame = 0
}

// The element in view, with room for its bubble: on a computer the element goes up under the
// header when the bubble has no room beside it (or the element is not fully visible); on a phone
// it goes above the sheet
const bringIntoView = (element) => {
  const box = element.getBoundingClientRect()
  const top = 72
  const sheet = narrow.value ? (bubble.value?.offsetHeight ?? 280) + 16 : 0
  const bottom = window.innerHeight - 16 - sheet
  const visible = box.top >= top && box.bottom <= bottom
  const crowded = !narrow.value && placeBubble({ target: padded(box, 6), bubble: bubbleSize, viewport }).side === 'over'
  if (visible && !crowded) return
  window.scrollTo({ top: window.scrollY + box.top - top, behavior: reducedMotion() ? 'auto' : 'smooth' })
}

const setInert = (on) => {
  const app = document.getElementById('app')
  if (app) app.inert = on
}

// --- The keyboard: Escape leaves, Tab stays within the tour, the shortcuts of the application wait

const onKeydown = (event) => {
  if (!active.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    run.value?.dismiss()
    return
  }
  if (event.key === 'Tab') {
    event.preventDefault()
    const buttons = [...(root.value?.querySelectorAll('button:not([disabled])') ?? [])]
    if (buttons.length === 0) return
    const index = buttons.indexOf(document.activeElement)
    if (index === -1) {
      ;(primary.value ?? buttons[0]).focus()
      return
    }
    buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus()
    return
  }
  // Ctrl+K and the menus of the application listen on the document: not under the tour
  if (!root.value?.contains(event.target)) event.stopPropagation()
}

// --- The run ----------------------------------------------------------------------------------

const onEnd = (how) => {
  stopTracking()
  document.removeEventListener('keydown', onKeydown, true)
  setInert(false)
  announcement.value = ''
  hole.value = null
  tabHole.value = null
  emit('ended', how)
  // Back where the person was, or on the page when that element went with the page
  const back = returnFocus?.isConnected ? returnFocus : document.getElementById('main')
  back?.focus?.({ preventScroll: true })
  returnFocus = null
}

const start = async (index = 0) => {
  if (active.value) {
    await run.value.start(index)
    return
  }
  returnFocus = document.activeElement
  hole.value = null
  tabHole.value = null
  steps.value = tourSteps({ fileRequests: props.fileRequests })
  run.value = createTourRun({ steps: steps.value, go, waitForTarget, onEnd, wrap: reactive })
  setInert(true)
  document.addEventListener('keydown', onKeydown, true)
  track()
  await run.value.start(index)
}

const next = () => run.value?.next()
const previous = () => run.value?.previous()
const skip = () => run.value?.end('skipped')
const again = () => run.value?.start(1)

// Each new step: the bubble measured, the element brought into view with room for it, the focus on
// its main button, the step read out
watch([stepId, () => state.value?.index], async () => {
  if (!step.value) return
  const element = step.value.target ? state.value.element : null
  await nextTick()
  measure()
  if (element) bringIntoView(element)
  primary.value?.focus({ preventScroll: true })
  announcement.value = counter.value
    ? t.value('tour.announce', { ...counter.value, title: t.value(`tour.${stepId.value}.title`) })
    : ''
})

onBeforeUnmount(() => {
  stopTracking()
  document.removeEventListener('keydown', onKeydown, true)
  setInert(false)
})

defineExpose({ start })
</script>

<template>
  <Teleport to="body">
    <div v-if="active" ref="root" class="ot-tour" :class="{ 'is-narrow': narrow }">
      <svg class="ot-tour-veil" :width="viewport.width" :height="viewport.height" aria-hidden="true">
        <defs>
          <mask id="ot-tour-mask">
            <rect width="100%" height="100%" fill="white" />
            <rect v-if="hole" :x="hole.left" :y="hole.top" :width="hole.width" :height="hole.height" rx="10" fill="black" />
            <rect v-if="tabHole" :x="tabHole.left" :y="tabHole.top" :width="tabHole.width" :height="tabHole.height" rx="6" fill="black" />
          </mask>
        </defs>
        <rect class="ot-tour-shade" width="100%" height="100%" mask="url(#ot-tour-mask)" />
        <rect v-if="hole" class="ot-tour-ring" :x="hole.left" :y="hole.top" :width="hole.width" :height="hole.height" rx="10" />
        <rect v-if="tabHole" class="ot-tour-ring" :x="tabHole.left" :y="tabHole.top" :width="tabHole.width" :height="tabHole.height" rx="6" />
      </svg>

      <div v-if="stepId === 'welcome'" class="ot-tour-center">
        <section class="ot-tour-dialog" role="dialog" aria-modal="true" aria-labelledby="ot-tour-title" aria-describedby="ot-tour-text">
          <span class="ot-tour-badge" aria-hidden="true"><Compass /></span>
          <div class="ot-tour-copy">
            <h2 id="ot-tour-title">{{ t('tour.welcome.title', { name: appName }) }}</h2>
            <p id="ot-tour-text">{{ t('tour.welcome.text') }}</p>
          </div>
          <ul class="ot-tour-list">
            <li>
              <span class="ot-tour-list-icon" aria-hidden="true"><Send /></span>
              <span><strong>{{ t('tour.welcome.send_title') }}</strong>{{ t('tour.welcome.send_text') }}</span>
            </li>
            <li v-if="fileRequests">
              <span class="ot-tour-list-icon" aria-hidden="true"><Inbox /></span>
              <span><strong>{{ t('tour.welcome.ask_title') }}</strong>{{ t('tour.welcome.ask_text') }}</span>
            </li>
            <li>
              <span class="ot-tour-list-icon" aria-hidden="true"><List /></span>
              <span><strong>{{ t('tour.welcome.find_title') }}</strong>{{ t('tour.welcome.find_text') }}</span>
            </li>
          </ul>
          <div class="ot-tour-actions is-wide">
            <button type="button" class="secondary" @click="skip">{{ t('tour.skip') }}</button>
            <button ref="primary" type="button" @click="next">{{ t('tour.welcome.start') }}</button>
          </div>
          <p class="ot-tour-hint">{{ t('tour.welcome.later') }}</p>
        </section>
      </div>

      <div v-else-if="stepId === 'end'" class="ot-tour-center">
        <section class="ot-tour-dialog" role="dialog" aria-modal="true" aria-labelledby="ot-tour-title" aria-describedby="ot-tour-text">
          <span class="ot-tour-badge is-done" aria-hidden="true"><Check /></span>
          <div class="ot-tour-copy">
            <h2 id="ot-tour-title">{{ t('tour.end.title') }}</h2>
            <p id="ot-tour-text">{{ fileRequests ? t('tour.end.text') : t('tour.end.text_no_requests') }}</p>
            <p class="ot-tour-hint">{{ t('tour.end.hint') }}</p>
          </div>
          <div class="ot-tour-actions is-wide">
            <button type="button" class="secondary" @click="again">{{ t('tour.end.restart') }}</button>
            <button ref="primary" type="button" @click="next">{{ t('tour.end.finish') }}</button>
          </div>
        </section>
      </div>

      <section
        v-else-if="stepId"
        ref="bubble"
        class="ot-tour-bubble"
        :class="[placement ? `is-${placement.side}` : '', { 'is-placing': !narrow && !placement }]"
        :style="bubbleStyle"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ot-tour-title"
        aria-describedby="ot-tour-text"
      >
        <span v-if="placement && placement.side !== 'over'" class="ot-tour-arrow" :style="arrowStyle" aria-hidden="true"></span>
        <span v-if="narrow" class="ot-tour-handle" aria-hidden="true"></span>
        <div class="ot-tour-head">
          <span class="ot-tour-counter">{{ t('tour.counter', counter) }}</span>
          <span class="ot-tour-dots" aria-hidden="true">
            <span
              v-for="n in counter.total"
              :key="n"
              :class="{ 'is-current': n === counter.number, 'is-done': n < counter.number }"
            ></span>
          </span>
          <button type="button" class="ot-tour-close" :aria-label="t('tour.close')" :title="t('tour.close')" @click="skip">
            <X aria-hidden="true" />
          </button>
        </div>
        <h2 id="ot-tour-title">{{ t(`tour.${stepId}.title`) }}</h2>
        <p id="ot-tour-text">{{ stepText }}</p>
        <div class="ot-tour-actions">
          <button type="button" class="ghost ot-tour-skip" @click="skip">{{ t('tour.skip') }}</button>
          <button v-if="canBack" type="button" class="secondary" @click="previous">{{ t('tour.previous') }}</button>
          <button ref="primary" type="button" @click="next">{{ t('tour.next') }}</button>
        </div>
      </section>

      <p class="visually-hidden-label" aria-live="polite">{{ announcement }}</p>
    </div>
  </Teleport>
</template>
