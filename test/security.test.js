const test = require('node:test')
const assert = require('node:assert/strict')
const {
  isAllowedNavigationUrl,
  openSafeExternalUrl,
  buildCleanUserAgent
} = require('../lib/security')

test('isAllowedNavigationUrl allows YouTube Music and Google auth HTTPS URLs', () => {
  assert.equal(isAllowedNavigationUrl('https://music.youtube.com/watch?v=abc'), true)
  assert.equal(isAllowedNavigationUrl('https://accounts.google.com/ServiceLogin'), true)
  assert.equal(isAllowedNavigationUrl('https://consent.google.de/m'), true)
  assert.equal(isAllowedNavigationUrl('https://accounts.google.co.uk/signin'), true)
})

test('isAllowedNavigationUrl rejects HTTP, other hosts, and malformed URLs', () => {
  assert.equal(isAllowedNavigationUrl('http://music.youtube.com'), false)
  assert.equal(isAllowedNavigationUrl('https://evil.example.com'), false)
  assert.equal(isAllowedNavigationUrl('https://music.youtube.com.evil.com'), false)
  assert.equal(isAllowedNavigationUrl('javascript:alert(1)'), false)
  assert.equal(isAllowedNavigationUrl('file:///etc/passwd'), false)
  assert.equal(isAllowedNavigationUrl('not-a-url'), false)
})

test('openSafeExternalUrl only opens http and https URLs', () => {
  const opened = []
  const fakeOpen = (url) => {
    opened.push(url)
    return Promise.resolve()
  }

  assert.equal(openSafeExternalUrl('https://example.com/path', fakeOpen), true)
  assert.equal(openSafeExternalUrl('http://example.com', fakeOpen), true)
  assert.equal(openSafeExternalUrl('file:///etc/passwd', fakeOpen), false)
  assert.equal(openSafeExternalUrl('javascript:alert(1)', fakeOpen), false)
  assert.equal(openSafeExternalUrl('bad url', fakeOpen), false)

  assert.deepEqual(opened, ['https://example.com/path', 'http://example.com/'])
})

test('buildCleanUserAgent strips Electron and app tokens while preserving Chromium UA', () => {
  const raw = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) ytmusic/0.2.0 Chrome/142.0.0.0 Electron/45.6.1 Safari/537.36'
  assert.equal(
    buildCleanUserAgent(raw, 'ytmusic'),
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
  )
  assert.equal(buildCleanUserAgent(''), '')
})
