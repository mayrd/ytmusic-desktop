const {app, BrowserWindow, Menu, globalShortcut, shell} = require('electron')
const path = require('path')
const {CONFIG_FILE, loadConfig, createDefaultConfig} = require('./lib/config')
const {
  ALLOWED_PERMISSIONS,
  isAllowedNavigationUrl,
  openSafeExternalUrl,
  buildCleanUserAgent
} = require('./lib/security')

let win = null
let activeConfig = null

const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) {
  app.quit()
}

function setupApplicationMenu() {
  if (process.platform === 'darwin') {
    const template = [
      {role: 'appMenu'},
      {role: 'editMenu'},
      {role: 'windowMenu'}
    ]
    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
  } else {
    Menu.setApplicationMenu(null)
  }
}

function createWindow(config) {
  const winConfig = config.window || {}
  win = new BrowserWindow({
    width: winConfig.width || 1280,
    height: winConfig.height || 800,
    icon: path.join(__dirname, 'media', 'logo.png'),
    fullscreenable: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  })

  win.webContents.session.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestingUrl = details.requestingUrl || webContents.getURL()
    const allowedOrigin = isAllowedNavigationUrl(requestingUrl)
    callback(allowedOrigin && ALLOWED_PERMISSIONS.has(permission))
  })

  const guardNavigation = (event, url) => {
    if (!isAllowedNavigationUrl(url)) {
      event.preventDefault()
      openSafeExternalUrl(url, (safeUrl) => shell.openExternal(safeUrl))
    }
  }

  win.webContents.on('will-navigate', guardNavigation)
  win.webContents.on('will-redirect', guardNavigation)

  win.webContents.setWindowOpenHandler(({url}) => {
    openSafeExternalUrl(url, (safeUrl) => shell.openExternal(safeUrl))
    return {action: 'deny'}
  })

  const cleanUserAgent = buildCleanUserAgent(win.webContents.getUserAgent(), app.getName())
  if (cleanUserAgent) {
    win.webContents.setUserAgent(cleanUserAgent)
  }

  if (winConfig.maximize !== false) {
    win.maximize()
  }

  win.loadURL('https://music.youtube.com')

  win.on('closed', () => {
    win = null
  })
}

function ready() {
  activeConfig = loadConfig()
  createDefaultConfig()
  setupApplicationMenu()
  createWindow(activeConfig)
  registerShortcuts(activeConfig)

  console.log('Config loaded from:', CONFIG_FILE)
  console.log('Shortcuts enabled:', activeConfig.shortcuts.enabled)
  console.log('Media keys enabled:', activeConfig.mediaKeys.enabled)
}

function registerShortcuts(config) {
  globalShortcut.unregisterAll()

  const sc = config.shortcuts || {}
  const mk = config.mediaKeys || {}

  function regIf(accelerator, fn) {
    if (!accelerator) return
    try {
      const ok = globalShortcut.register(accelerator, fn)
      if (!ok) {
        console.error('Failed to register shortcut:', accelerator)
      }
    } catch (e) {
      console.error('Error registering shortcut:', accelerator, e.message)
    }
  }

  if (sc.enabled !== false) {
    regIf(sc.previous, () => triggerPlayback(win, 'MediaTrackPrevious', 'previous-button'))
    regIf(sc.playPause, () => triggerPlayback(win, 'MediaPlayPause', 'play-pause-button'))
    regIf(sc.next, () => triggerPlayback(win, 'MediaTrackNext', 'next-button'))
    regIf(sc.thumbsUp, () => {
      if (!win || win.isDestroyed()) return
      win.webContents.sendInputEvent({type: 'keyDown', keyCode: 'b', modifiers: ['shift', 'alt']})
      win.webContents.sendInputEvent({type: 'keyUp', keyCode: 'b', modifiers: ['shift', 'alt']})
    })
    regIf(sc.thumbsDown, () => {
      if (!win || win.isDestroyed()) return
      win.webContents.sendInputEvent({type: 'keyDown', keyCode: 'b', modifiers: ['shift', 'alt', 'ctrl']})
      win.webContents.sendInputEvent({type: 'keyUp', keyCode: 'b', modifiers: ['shift', 'alt', 'ctrl']})
    })
  }

  if (mk.enabled !== false) {
    regIf('MediaPreviousTrack', () => triggerPlayback(win, 'MediaTrackPrevious', 'previous-button'))
    regIf('MediaPlayPause', () => triggerPlayback(win, 'MediaPlayPause', 'play-pause-button'))
    regIf('MediaNextTrack', () => triggerPlayback(win, 'MediaTrackNext', 'next-button'))
  }
}

function triggerPlayback(window, keyCode, buttonName) {
  if (!window || window.isDestroyed()) return
  const keyLiteral = JSON.stringify(String(keyCode))
  const nameLiteral = JSON.stringify(String(buttonName))
  window.webContents.executeJavaScript(
    `(function(k,n){` +
      `const esc=CSS.escape(n);` +
      `const sel='.'+esc+', #'+esc+', [aria-label="'+esc+'"], [title="'+esc+'"]';` +
      `const p=document.querySelector('ytmusic-player-bar');` +
      `const b=(p&&p.shadowRoot&&p.shadowRoot.querySelector(sel))||document.querySelector(sel);` +
      `if(b){b.click();return;}` +
      `const e=new KeyboardEvent('keydown',{key:k,code:k,bubbles:true,cancelable:true});` +
      `(document.activeElement||document).dispatchEvent(e);` +
    `})(${keyLiteral},${nameLiteral});`
  ).catch(() => {})
}

if (hasSingleInstanceLock) {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.focus()
    } else if (activeConfig) {
      createWindow(activeConfig)
    }
  })

  app.whenReady().then(ready)

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  app.on('activate', () => {
    if (win === null && activeConfig) {
      createWindow(activeConfig)
    }
  })
}
