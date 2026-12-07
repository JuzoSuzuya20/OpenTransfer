// The page a recipient meets while the archive of a share is built (resources/views/shares): it
// reloads until the archive is ready, and the archive then comes as a download, which leaves the
// page as it was. Still there a few seconds after a try, it says the download started (onStarted)
// and plans no other try: a reload would download the file again.
export const ARCHIVE_RETRY_MS = 10_000
export const STARTED_AFTER_MS = 5_000

export const waitForArchive = ({ reload, onStarted, setTimer = setTimeout, clearTimer = clearTimeout }) => {
  let planned = null
  let watching = null

  const tryNow = () => {
    clearTimer(planned)
    clearTimer(watching)
    planned = null
    reload()
    // A page that the answer replaced never gets here
    watching = setTimer(onStarted, STARTED_AFTER_MS)
  }

  planned = setTimer(tryNow, ARCHIVE_RETRY_MS)
  return { tryNow }
}
