const test = require('node:test')
const assert = require('node:assert/strict')
const {compareVersions, checkForUpdates} = require('../lib/updater')

test('compareVersions compares semantic versions accurately', () => {
  assert.equal(compareVersions('0.3.0', '0.2.0'), 1)
  assert.equal(compareVersions('v1.0.0', '0.9.9'), 1)
  assert.equal(compareVersions('0.2.0', 'v0.2.0'), 0)
  assert.equal(compareVersions('0.2.0', '0.2.1'), -1)
  assert.equal(compareVersions('invalid', '0.2.0'), 0)
})

test('checkForUpdates detects newer GitHub releases', async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ({
      tag_name: 'v0.4.0',
      html_url: 'https://github.com/mayrd/ytmusic-desktop/releases/tag/v0.4.0'
    })
  })

  const result = await checkForUpdates({currentVersion: '0.3.0', fetchImpl: fakeFetch})
  assert.deepEqual(result, {
    hasUpdate: true,
    latestVersion: '0.4.0',
    releaseUrl: 'https://github.com/mayrd/ytmusic-desktop/releases/tag/v0.4.0'
  })
})

test('checkForUpdates reports no update when current is up to date and handles errors', async () => {
  const upToDateFetch = async () => ({
    ok: true,
    json: async () => ({tag_name: 'v0.3.0'})
  })
  const upToDate = await checkForUpdates({currentVersion: '0.3.0', fetchImpl: upToDateFetch})
  assert.equal(upToDate.hasUpdate, false)

  const failingFetch = async () => {
    throw new Error('network error')
  }
  assert.equal(await checkForUpdates({currentVersion: '0.3.0', fetchImpl: failingFetch}), null)
})
