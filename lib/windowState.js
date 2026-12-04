const fs = require('fs')
const path = require('path')
const {CONFIG_DIR} = require('./config')

const WINDOW_STATE_FILE = path.join(CONFIG_DIR, 'window-state.json')

function isValidNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function loadWindowState(stateFile = WINDOW_STATE_FILE, defaults = {}) {
  const fallback = {
    width: isValidNumber(defaults.width) && defaults.width >= 200 ? defaults.width : 1280,
    height: isValidNumber(defaults.height) && defaults.height >= 200 ? defaults.height : 800,
    isMaximized: defaults.maximize !== false
  }

  try {
    if (!fs.existsSync(stateFile)) return fallback
    const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf-8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback
    }

    const result = {
      width: isValidNumber(parsed.width) && parsed.width >= 200 ? Math.round(parsed.width) : fallback.width,
      height: isValidNumber(parsed.height) && parsed.height >= 200 ? Math.round(parsed.height) : fallback.height,
      isMaximized: typeof parsed.isMaximized === 'boolean' ? parsed.isMaximized : fallback.isMaximized
    }

    if (isValidNumber(parsed.x) && isValidNumber(parsed.y)) {
      result.x = Math.round(parsed.x)
      result.y = Math.round(parsed.y)
    }

    return result
  } catch (e) {
    console.error('Failed to load window state:', e.message)
    return fallback
  }
}

function saveWindowState(state, stateFile = WINDOW_STATE_FILE) {
  if (!state || typeof state !== 'object') return false
  if (!isValidNumber(state.width) || state.width < 200 || !isValidNumber(state.height) || state.height < 200) {
    return false
  }

  const payload = {
    width: Math.round(state.width),
    height: Math.round(state.height),
    isMaximized: Boolean(state.isMaximized)
  }
  if (isValidNumber(state.x) && isValidNumber(state.y)) {
    payload.x = Math.round(state.x)
    payload.y = Math.round(state.y)
  }

  try {
    const dir = path.dirname(stateFile)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, {recursive: true})
    }
    fs.writeFileSync(stateFile, JSON.stringify(payload, null, 2) + '\n')
    return true
  } catch (e) {
    console.error('Failed to save window state:', e.message)
    return false
  }
}

module.exports = {
  WINDOW_STATE_FILE,
  loadWindowState,
  saveWindowState
}
