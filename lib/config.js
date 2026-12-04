const fs = require('fs')
const path = require('path')
const os = require('os')

const CONFIG_DIR = path.join(os.homedir(), '.config', 'ytmusic-desktop')
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json')
const BUNDLED_DEFAULT_CONFIG_FILE = path.join(__dirname, '..', 'config', 'config.json')

const FALLBACK_DEFAULT_CONFIG = {
  shortcuts: {
    enabled: true,
    previous: 'CommandOrControl+Shift+Left',
    playPause: 'CommandOrControl+Shift+Enter',
    next: 'CommandOrControl+Shift+Right',
    thumbsUp: 'CommandOrControl+Shift+Up',
    thumbsDown: 'CommandOrControl+Shift+Down'
  },
  mediaKeys: {
    enabled: true
  },
  window: {
    width: 1280,
    height: 800,
    maximize: true,
    rememberState: true
  },
  tray: {
    enabled: true,
    minimizeToTray: false
  },
  updates: {
    checkOnStartup: true
  }
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function deepMerge(target, source) {
  const result = {...target}
  for (const key of Object.keys(source)) {
    if (FORBIDDEN_KEYS.has(key)) continue
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key]) &&
        Object.prototype.hasOwnProperty.call(target, key) &&
        target[key] && typeof target[key] === 'object' && !Array.isArray(target[key])) {
      result[key] = deepMerge(target[key], source[key])
    } else {
      result[key] = source[key]
    }
  }
  return result
}

function loadDefaultConfig(defaultConfigPath = BUNDLED_DEFAULT_CONFIG_FILE) {
  try {
    const raw = fs.readFileSync(defaultConfigPath, 'utf-8')
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return deepMerge(FALLBACK_DEFAULT_CONFIG, parsed)
    }
  } catch (e) {
    console.error('Failed to load bundled default config:', e.message)
  }
  return structuredClone(FALLBACK_DEFAULT_CONFIG)
}

const DEFAULT_CONFIG = loadDefaultConfig()

function loadConfig(configFile = CONFIG_FILE, defaults = DEFAULT_CONFIG) {
  try {
    if (fs.existsSync(configFile)) {
      const raw = fs.readFileSync(configFile, 'utf-8')
      const user = JSON.parse(raw)
      if (user && typeof user === 'object' && !Array.isArray(user)) {
        return deepMerge(defaults, user)
      }
    }
  } catch (e) {
    console.error('Failed to load config:', e.message)
  }
  return structuredClone(defaults)
}

function createDefaultConfig(configDir = CONFIG_DIR, configFile = CONFIG_FILE, defaults = DEFAULT_CONFIG) {
  try {
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, {recursive: true})
    }
    if (!fs.existsSync(configFile)) {
      fs.writeFileSync(configFile, JSON.stringify(defaults, null, 2) + '\n')
      console.log('Created default config at', configFile)
    }
  } catch (e) {
    console.error('Failed to create config:', e.message)
  }
}

module.exports = {
  CONFIG_DIR,
  CONFIG_FILE,
  BUNDLED_DEFAULT_CONFIG_FILE,
  DEFAULT_CONFIG,
  deepMerge,
  loadDefaultConfig,
  loadConfig,
  createDefaultConfig
}
