const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {loadWindowState, saveWindowState} = require('../lib/windowState')

test('loadWindowState returns defaults when state file is missing or invalid', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytm-winstate-test-'))
  try {
    const missing = path.join(dir, 'missing.json')
    assert.deepEqual(loadWindowState(missing, {width: 1024, height: 768, maximize: false}), {
      width: 1024,
      height: 768,
      isMaximized: false
    })

    const corrupt = path.join(dir, 'corrupt.json')
    fs.writeFileSync(corrupt, '{bad json')
    assert.deepEqual(loadWindowState(corrupt), {
      width: 1280,
      height: 800,
      isMaximized: true
    })
  } finally {
    fs.rmSync(dir, {recursive: true, force: true})
  }
})

test('saveWindowState persists valid bounds and loadWindowState restores them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytm-winstate-save-'))
  try {
    const file = path.join(dir, 'nested', 'window-state.json')
    assert.equal(saveWindowState({x: 100.4, y: 50.6, width: 1440, height: 900, isMaximized: false}, file), true)
    assert.deepEqual(loadWindowState(file), {
      x: 100,
      y: 51,
      width: 1440,
      height: 900,
      isMaximized: false
    })

    assert.equal(saveWindowState({width: 50, height: 50, isMaximized: false}, file), false)
  } finally {
    fs.rmSync(dir, {recursive: true, force: true})
  }
})
