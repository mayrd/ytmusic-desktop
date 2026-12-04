const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {
  DEFAULT_CONFIG,
  deepMerge,
  loadDefaultConfig,
  loadConfig,
  createDefaultConfig
} = require('../lib/config')

test('DEFAULT_CONFIG loads values from config/config.json', () => {
  const raw = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'config', 'config.json'), 'utf-8')
  )
  assert.deepEqual(DEFAULT_CONFIG, raw)
  assert.equal(DEFAULT_CONFIG.window.width, 1280)
  assert.equal(DEFAULT_CONFIG.window.height, 800)
  assert.equal(DEFAULT_CONFIG.window.maximize, true)
})

test('deepMerge merges nested objects without mutating target', () => {
  const target = {shortcuts: {enabled: true, next: 'A'}, window: {width: 1280}}
  const merged = deepMerge(target, {shortcuts: {next: 'B'}})

  assert.equal(merged.shortcuts.enabled, true)
  assert.equal(merged.shortcuts.next, 'B')
  assert.equal(merged.window.width, 1280)
  assert.equal(target.shortcuts.next, 'A')
})

test('deepMerge blocks prototype pollution keys', () => {
  const malicious = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2},"window":{"width":900}}')
  const merged = deepMerge(DEFAULT_CONFIG, malicious)

  assert.equal(({}).polluted, undefined)
  assert.equal(merged.polluted, undefined)
  assert.equal(merged.window.width, 900)
})

test('loadDefaultConfig falls back when bundled file is missing', () => {
  const fallback = loadDefaultConfig(path.join(os.tmpdir(), 'nonexistent-ytm-default.json'))
  assert.equal(fallback.shortcuts.enabled, true)
  assert.equal(fallback.window.width, 1280)
})

test('loadConfig merges user overrides and falls back on missing or invalid JSON', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytm-config-test-'))
  try {
    const missingFile = path.join(dir, 'missing.json')
    const fromMissing = loadConfig(missingFile)
    assert.deepEqual(fromMissing, DEFAULT_CONFIG)
    fromMissing.window.width = 1
    assert.equal(DEFAULT_CONFIG.window.width, 1280)

    const validFile = path.join(dir, 'config.json')
    fs.writeFileSync(validFile, JSON.stringify({shortcuts: {enabled: false}, window: {maximize: false}}))
    const merged = loadConfig(validFile)
    assert.equal(merged.shortcuts.enabled, false)
    assert.equal(merged.shortcuts.playPause, DEFAULT_CONFIG.shortcuts.playPause)
    assert.equal(merged.window.maximize, false)
    assert.equal(merged.window.width, 1280)

    const brokenFile = path.join(dir, 'broken.json')
    fs.writeFileSync(brokenFile, '{not valid json')
    assert.deepEqual(loadConfig(brokenFile), DEFAULT_CONFIG)
  } finally {
    fs.rmSync(dir, {recursive: true, force: true})
  }
})

test('createDefaultConfig writes defaults once without overwriting existing file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytm-create-test-'))
  try {
    const nestedDir = path.join(dir, 'nested')
    const cfgFile = path.join(nestedDir, 'config.json')
    createDefaultConfig(nestedDir, cfgFile)

    assert.equal(fs.existsSync(cfgFile), true)
    assert.deepEqual(JSON.parse(fs.readFileSync(cfgFile, 'utf-8')), DEFAULT_CONFIG)

    fs.writeFileSync(cfgFile, JSON.stringify({custom: true}))
    createDefaultConfig(nestedDir, cfgFile)
    assert.deepEqual(JSON.parse(fs.readFileSync(cfgFile, 'utf-8')), {custom: true})
  } finally {
    fs.rmSync(dir, {recursive: true, force: true})
  }
})
