// The two pages a recipient may meet on a download before the archive is ready
// (resources/views/shares): the typeface and the styles of the application, without Vue.
import '@fontsource-variable/plus-jakarta-sans'
import './style.scss'
import { waitForArchive } from './lib/archiveWait'

document.addEventListener('DOMContentLoaded', () => {
  const reload = () => window.location.reload()
  // A share without a password: the page tries again by itself, then says the download started
  const waiting = document.querySelector('[data-auto-download]')
  let tryNow = reload
  if (waiting) {
    const started = document.querySelector('[data-started]')
    const wait = waitForArchive({
      reload,
      onStarted: () => {
        if (!started || !started.hidden) return
        waiting.hidden = true
        started.hidden = false
        started.querySelector('[data-reload]')?.focus({ preventScroll: true })
      }
    })
    tryNow = wait.tryNow
  }
  for (const button of document.querySelectorAll('[data-reload]')) {
    button.addEventListener('click', () => tryNow())
  }
})
