// What keeps the published image free of the known holes that already have a fix: its packages
// upgraded past the base image, a tusd without the path traversal of its filestore, and a CI that
// refuses a high or critical vulnerability with a fix (they went through in 1.6.2).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'

const dockerfile = readFileSync(new URL('../../docker/alpine/Dockerfile', import.meta.url), 'utf8')
const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')
const finalStage = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '))

test('the final image upgrades the packages of its base before adding its own', () => {
  // The commands themselves, not the words in a comment
  const upgrade = finalStage.search(/^RUN apk upgrade --no-cache/m)
  const add = finalStage.search(/^RUN apk add /m)
  assert.ok(upgrade > 0, 'apk upgrade in the final stage')
  assert.ok(add > 0 && upgrade < add, 'before apk add')
})

test('tusd is at least 2.10.3 (path traversal through upload IDs in filestore)', () => {
  const version = dockerfile.match(/(?:ENV|ARG) TUSD_VERSION=(\d+)\.(\d+)\.(\d+)/)
  assert.ok(version, 'TUSD_VERSION')
  const [major, minor, patch] = version.slice(1).map(Number)
  assert.ok(major > 2 || (major === 2 && (minor > 10 || (minor === 10 && patch >= 3))), `tusd ${version.slice(1).join('.')}`)
})

test('tusd is built from its pinned source with the Go fixes of December 2026 (net/http, mime)', () => {
  // The release binaries keep the Go of their day: 2.10.4 came with Go 1.27.4 and x/net 0.62.0
  assert.doesNotMatch(dockerfile, /releases\/download\/v\$\{TUSD_VERSION\}/, 'not the release binary')
  const go = dockerfile.match(/^FROM --platform=\$BUILDPLATFORM golang:1\.(\d+)(?:\.(\d+))?-alpine AS tusd$/m)
  assert.ok(go, 'a Go stage that builds tusd on the build platform')
  // Without a patch number, the tag follows the latest release of that Go version
  const minor = Number(go[1])
  const patch = go[2] === undefined ? Infinity : Number(go[2])
  assert.ok(minor > 27 || (minor === 27 && patch >= 5), `Go 1.${go[1]}${go[2] === undefined ? '' : '.' + go[2]}`)
  const net = dockerfile.match(/go get golang\.org\/x\/net@v0\.(\d+)\.(\d+)/)
  assert.ok(net && Number(net[1]) >= 64, 'golang.org/x/net at least 0.64.0')
  // The clone is checked against the commit of the tag, as the archive was against its digest
  assert.match(dockerfile, /ARG TUSD_COMMIT=[0-9a-f]{40}/)
  assert.match(dockerfile, /test "\$\(git rev-parse HEAD\)" = "\$TUSD_COMMIT"/)
  assert.match(finalStage, /^COPY --from=tusd \/out\/tusd \/usr\/local\/bin\/tusd$/m)
})

test('the CI refuses a high or critical vulnerability that has a fix', () => {
  const scan = ci.slice(ci.indexOf('aquasecurity/trivy-action'))
  assert.match(scan, /severity: CRITICAL,HIGH/)
  assert.match(scan, /ignore-unfixed: true/)
  assert.match(scan, /exit-code: '1'/)
})
