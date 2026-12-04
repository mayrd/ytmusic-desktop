const DEFAULT_REPO = 'mayrd/ytmusic-desktop'

function parseSemver(version) {
  if (typeof version !== 'string') return null
  const match = version.trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/)
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function compareVersions(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return 0
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1
  }
  return 0
}

async function checkForUpdates({
  currentVersion,
  repo = DEFAULT_REPO,
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000
} = {}) {
  if (typeof fetchImpl !== 'function' || !parseSemver(currentVersion)) {
    return null
  }

  try {
    const url = `https://api.github.com/repos/${repo}/releases/latest`
    const response = await fetchImpl(url, {
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': `ytmusic-desktop/${currentVersion}`
      },
      signal: AbortSignal.timeout(timeoutMs)
    })

    if (!response || !response.ok) return null

    const data = await response.json()
    const tag = typeof data.tag_name === 'string' ? data.tag_name.trim() : ''
    const latestVersion = tag.replace(/^v/i, '')
    if (!parseSemver(latestVersion)) return null

    const releaseUrl = typeof data.html_url === 'string' && data.html_url.startsWith('https://')
      ? data.html_url
      : `https://github.com/${repo}/releases/latest`

    return {
      hasUpdate: compareVersions(latestVersion, currentVersion) > 0,
      latestVersion,
      releaseUrl
    }
  } catch {
    return null
  }
}

module.exports = {
  DEFAULT_REPO,
  parseSemver,
  compareVersions,
  checkForUpdates
}
