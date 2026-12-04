const ALLOWED_HOSTS = new Set([
  'music.youtube.com',
  'youtube.com',
  'www.youtube.com',
  'accounts.youtube.com',
  'consent.youtube.com',
  'accounts.google.com',
  'consent.google.com',
  'myaccount.google.com',
  'gds.google.com',
  'oauthaccountmanager.googleapis.com'
])

const ALLOWED_GOOGLE_AUTH_HOST_RE = /^(accounts|consent)\.google\.[a-z]{2,3}(\.[a-z]{2})?$/
const ALLOWED_PERMISSIONS = new Set(['fullscreen', 'mediaKeySystem', 'notifications'])

function isAllowedNavigationUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:') return false
    return ALLOWED_HOSTS.has(parsed.hostname) || ALLOWED_GOOGLE_AUTH_HOST_RE.test(parsed.hostname)
  } catch {
    return false
  }
}

function openSafeExternalUrl(rawUrl, openExternal) {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      Promise.resolve(openExternal(parsed.toString())).catch(() => {})
      return true
    }
  } catch {
    // Ignore malformed URLs
  }
  return false
}

function buildCleanUserAgent(defaultUserAgent, appName = 'ytmusic') {
  if (typeof defaultUserAgent !== 'string' || !defaultUserAgent.trim()) {
    return ''
  }
  const escapedApp = appName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return defaultUserAgent
    .replace(/\s+Electron\/[^\s]+/g, '')
    .replace(new RegExp(`\\s+${escapedApp}\\/[^\\s]+`, 'gi'), '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

module.exports = {
  ALLOWED_HOSTS,
  ALLOWED_GOOGLE_AUTH_HOST_RE,
  ALLOWED_PERMISSIONS,
  isAllowedNavigationUrl,
  openSafeExternalUrl,
  buildCleanUserAgent
}
