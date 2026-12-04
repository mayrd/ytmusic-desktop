const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  Notification,
  nativeImage,
  globalShortcut,
  screen,
  shell
} = require('electron')
const path = require('path')
const {CONFIG_FILE, loadConfig, createDefaultConfig} = require('./lib/config')
const {
  ALLOWED_PERMISSIONS,
  isAllowedNavigationUrl,
  openSafeExternalUrl,
  buildCleanUserAgent
} = require('./lib/security')
const {WINDOW_STATE_FILE, loadWindowState, saveWindowState} = require('./lib/windowState')
const {checkForUpdates} = require('./lib/updater')

const ICON_PATH = path.join(__dirname, 'media', 'logo.png')

let win = null
let tray = null
let activeConfig = null
let isQuitting = false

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

function isPositionVisibleOnDisplays(bounds) {
  if (typeof bounds.x !== 'number' || typeof bounds.y !== 'number') return false
  return screen.getAllDisplays().some(({workArea}) => (
    bounds.x + bounds.width > workArea.x + 50 &&
    bounds.x < workArea.x + workArea.width - 50 &&
    bounds.y + bounds.height > workArea.y + 50 &&
    bounds.y < workArea.y + workArea.height - 50
  ))
}

function persistWindowState(window, config) {
  if (!window || window.isDestroyed()) return
  if (config.window && config.window.rememberState === false) return
  const isMaximized = window.isMaximized()
  const bounds = isMaximized ? window.getNormalBounds() : window.getBounds()
  saveWindowState({...bounds, isMaximized}, WINDOW_STATE_FILE)
}

function showAndFocusWindow() {
  if (!win || win.isDestroyed()) {
    if (activeConfig) createWindow(activeConfig)
    return
  }
  if (!win.isVisible()) win.show()
  if (win.isMinimized()) win.restore()
  win.focus()
}

function toggleWindowVisibility() {
  if (!win || win.isDestroyed()) {
    if (activeConfig) createWindow(activeConfig)
    return
  }
  if (win.isVisible() && win.isFocused()) {
    win.hide()
  } else {
    showAndFocusWindow()
  }
}

function setupTray(config) {
  const trayConfig = config.tray || {}
  if (trayConfig.enabled === false) return
  if (tray && !tray.isDestroyed()) return

  try {
    const size = process.platform === 'darwin' ? 16 : 22
    const trayIcon = nativeImage.createFromPath(ICON_PATH).resize({width: size, height: size})
    tray = new Tray(trayIcon)
    tray.setToolTip('YouTube Music')

    const contextMenu = Menu.buildFromTemplate([
      {label: 'Show / Hide', click: toggleWindowVisibility},
      {type: 'separator'},
      {label: 'Play / Pause', click: () => triggerPlayback(win, 'MediaPlayPause', 'play-pause-button')},
      {label: 'Previous', click: () => triggerPlayback(win, 'MediaTrackPrevious', 'previous-button')},
      {label: 'Next', click: () => triggerPlayback(win, 'MediaTrackNext', 'next-button')},
      {type: 'separator'},
      {
        label: 'Quit',
        click: () => {
          isQuitting = true
          app.quit()
        }
      }
    ])

    tray.setContextMenu(contextMenu)
    tray.on('click', toggleWindowVisibility)
  } catch (e) {
    console.error('Failed to initialize tray:', e.message)
  }
}

function createWindow(config) {
  const winConfig = config.window || {}
  const rememberState = winConfig.rememberState !== false
  const initialState = rememberState
    ? loadWindowState(WINDOW_STATE_FILE, winConfig)
    : {
      width: winConfig.width || 1280,
      height: winConfig.height || 800,
      isMaximized: winConfig.maximize !== false
    }

  const windowOptions = {
    width: initialState.width,
    height: initialState.height,
    icon: ICON_PATH,
    fullscreenable: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  }

  if (isPositionVisibleOnDisplays(initialState)) {
    windowOptions.x = initialState.x
    windowOptions.y = initialState.y
  }

  win = new BrowserWindow(windowOptions)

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

  if (initialState.isMaximized) {
    win.maximize()
  }

  let saveTimer = null
  const schedulePersist = () => {
    if (!rememberState) return
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => persistWindowState(win, config), 300)
  }

  win.on('resize', schedulePersist)
  win.on('move', schedulePersist)

  win.on('close', (event) => {
    clearTimeout(saveTimer)
    persistWindowState(win, config)
    const minimizeToTray = config.tray && config.tray.enabled !== false && config.tray.minimizeToTray === true
    if (minimizeToTray && !isQuitting) {
      event.preventDefault()
      win.hide()
    }
  })

  win.on('closed', () => {
    win = null
  })

  win.loadURL('https://music.youtube.com')
}

async function runUpdateCheck(config) {
  if (config.updates && config.updates.checkOnStartup === false) return
  const result = await checkForUpdates({currentVersion: app.getVersion()})
  if (!result || !result.hasUpdate) return

  console.log(`Update available: v${result.latestVersion} (${result.releaseUrl})`)
  if (Notification.isSupported()) {
    const notification = new Notification({
      title: 'YouTube Music Desktop Update Available',
      body: `Version ${result.latestVersion} is available. Click to open the release page.`,
      icon: ICON_PATH
    })
    notification.on('click', () => {
      openSafeExternalUrl(result.releaseUrl, (safeUrl) => shell.openExternal(safeUrl))
    })
    notification.show()
  }
}

function ready() {
  activeConfig = loadConfig()
  createDefaultConfig()
  setupApplicationMenu()
  createWindow(activeConfig)
  setupTray(activeConfig)
  registerShortcuts(activeConfig)
  runUpdateCheck(activeConfig).catch(() => {})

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
    regIf(sc.thumbsUp, () => triggerRating(win, 'like', {keyCode: 'b', modifiers: ['shift', 'alt']}))
    regIf(sc.thumbsDown, () => triggerRating(win, 'dislike', {keyCode: 'b', modifiers: ['shift', 'alt', 'ctrl']}))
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

function triggerRating(window, rating, fallbackKey) {
  if (!window || window.isDestroyed()) return
  const isLike = rating === 'like'
  const selectors = isLike
    ? [
      'ytmusic-player-bar ytmusic-like-button-renderer #button-shape-like button',
      'ytmusic-player-bar ytmusic-like-button-renderer .like button',
      'ytmusic-player-bar [aria-label="Like"]'
    ]
    : [
      'ytmusic-player-bar ytmusic-like-button-renderer #button-shape-dislike button',
      'ytmusic-player-bar ytmusic-like-button-renderer .dislike button',
      'ytmusic-player-bar [aria-label="Dislike"]'
    ]

  window.webContents.executeJavaScript(
    `(function(sels){` +
      `for(const s of sels){const b=document.querySelector(s);if(b){b.click();return true;}}` +
      `return false;` +
    `})(${JSON.stringify(selectors)});`
  ).then((clicked) => {
    if (!clicked && fallbackKey && !window.isDestroyed()) {
      window.webContents.sendInputEvent({type: 'keyDown', ...fallbackKey})
      window.webContents.sendInputEvent({type: 'keyUp', ...fallbackKey})
    }
  }).catch(() => {})
}

if (hasSingleInstanceLock) {
  app.on('second-instance', () => {
    showAndFocusWindow()
  })

  app.whenReady().then(ready)

  app.on('before-quit', () => {
    isQuitting = true
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    if (tray && !tray.isDestroyed()) {
      tray.destroy()
      tray = null
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  app.on('activate', () => {
    showAndFocusWindow()
  })
}
