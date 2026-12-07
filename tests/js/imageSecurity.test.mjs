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
  const version = dockerfile.match(/ENV TUSD_VERSION=(\d+)\.(\d+)\.(\d+)/)
  assert.ok(version, 'TUSD_VERSION')
  const [major, minor, patch] = version.slice(1).map(Number)
  assert.ok(major > 2 || (major === 2 && (minor > 10 || (minor === 10 && patch >= 3))), `tusd ${version.slice(1).join('.')}`)
  assert.match(dockerfile, /TUSD_SHA256_AMD64=[0-9a-f]{64}/)
  assert.match(dockerfile, /TUSD_SHA256_ARM64=[0-9a-f]{64}/)
})

test('the CI refuses a high or critical vulnerability that has a fix', () => {
  const scan = ci.slice(ci.indexOf('aquasecurity/trivy-action'))
  assert.match(scan, /severity: CRITICAL,HIGH/)
  assert.match(scan, /ignore-unfixed: true/)
  assert.match(scan, /exit-code: '1'/)
})
