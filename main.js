const path = require('path');
const fs = require('fs');
const {
  app,
  BrowserWindow,
  BrowserView,
  Menu,
  globalShortcut,
  ipcMain,
} = require('electron');

const START_URL = process.env.START_URL || 'https://web.whatsapp.com/';
const USER_AGENT =
  process.env.USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const INITIAL_SESSION_COUNT = Math.max(1, parseInt(process.env.SESSION_COUNT || '1', 10));
const GRID_COLUMNS = parseInt(process.env.GRID_COLUMNS || '', 10);
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;

let mainWindow = null;
let focusedView = null;
let statsView = null;
let statsTimer = null;
const zoomLevels = new WeakMap();
const sessions = [];
let nextSessionId = 1;
const SESSION_FILE = path.join(app.getPath('userData'), 'sessions.json');

function statsViewReady() {
  return statsView && statsView.webContents && !statsView.webContents.isDestroyed();
}

function saveSessions() {
  const sessionData = sessions.map(s => ({
    id: s.id,
    partition: s.partition,
    hidden: s.hidden,
    zoom: zoomLevels.get(s.view) || 1,
    frameColor: s.frameColor || '#0d6efd'
  }));
  try {
    fs.writeFileSync(SESSION_FILE, JSON.stringify(sessionData, null, 2));
  } catch (err) {
    console.error('Failed to save sessions:', err);
  }
}

function loadSessions() {
  try {
    if (fs.existsSync(SESSION_FILE)) {
      const data = fs.readFileSync(SESSION_FILE, 'utf8');
      const sessionData = JSON.parse(data);
      if (Array.isArray(sessionData) && sessionData.length > 0) {
        return sessionData;
      }
    }
  } catch (err) {
    console.error('Failed to load sessions:', err);
  }
  return null;
}

function createStatsView(window) {
  statsView = new BrowserView({
    webPreferences: {
      preload: path.join(__dirname, 'overlay-preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const html = `
    <html>
      <head>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
        <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.2/font/bootstrap-icons.css" rel="stylesheet">
        <style>
          body {
            margin: 0;
            font-family: Arial, sans-serif;
            background: rgba(13, 110, 253, 0.95);
            backdrop-filter: blur(10px);
            border-radius: 12px;
            color: #fff;
            padding: 10px 14px;
            font-size: 12px;
            user-select: none;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
          }
          .label { color: rgba(255, 255, 255, 0.8); font-weight: 500; }
          .value { color: #fff; font-weight: 700; }
          .btn-add {
            margin-top: 8px;
            width: 100%;
            background: rgba(40, 167, 69, 0.95);
            border: none;
            color: white;
            padding: 6px 12px;
            border-radius: 8px;
            font-weight: 600;
            font-size: 12px;
            cursor: pointer;
            transition: all 0.2s;
            pointer-events: auto;
          }
          .btn-add:hover {
            background: rgba(40, 167, 69, 1);
            transform: translateY(-1px);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
          }
        </style>
      </head>
      <body>
        <div><span class="label">CPU:</span> <span id="cpu" class="value">--</span></div>
        <div><span class="label">RAM:</span> <span id="ram" class="value">--</span></div>
        <div><span class="label">Sessions:</span> <span id="sessions" class="value">0</span></div>
        <button class="btn-add" data-action="addSession">
          <i class="bi bi-plus-circle"></i> Add Session
        </button>
        <script>
          const btn = document.querySelector('button[data-action="addSession"]');
          if (btn) {
            btn.addEventListener('click', (ev) => {
              ev.preventDefault();
              if (window.overlayBridge) {
                window.overlayBridge.send('addSession', {});
              }
            });
          }
        </script>
      </body>
    </html>
  `;

  statsView.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  window.addBrowserView(statsView);
  positionStats(window);
}

function positionStats(window) {
  if (!statsViewReady()) return;
  const { width } = window.getContentBounds();
  const panelWidth = 180;
  statsView.setBounds({
    x: Math.max(8, width - panelWidth - 12),
    y: 8,
    width: panelWidth,
    height: 120,
  });
}

let guideView = null;

function guideViewReady() {
  return guideView && guideView.webContents && !guideView.webContents.isDestroyed();
}

function createGuideView(window) {
  guideView = new BrowserView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const isMac = process.platform === 'darwin';
  const mod = isMac ? 'Cmd' : 'Ctrl';
  
  const html = `
    <html>
      <head>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
        <style>
          body {
            margin: 0;
            font-family: Arial, sans-serif;
            background: rgba(0, 0, 0, 0.85);
            backdrop-filter: blur(10px);
            color: #fff;
            padding: 6px 16px;
            font-size: 11px;
            user-select: none;
            display: flex;
            gap: 20px;
            align-items: center;
            justify-content: center;
          }
          .shortcut {
            display: flex;
            align-items: center;
            gap: 6px;
          }
          .key {
            background: rgba(255, 255, 255, 0.15);
            padding: 2px 6px;
            border-radius: 4px;
            font-weight: 600;
            font-size: 10px;
            border: 1px solid rgba(255, 255, 255, 0.2);
          }
          .desc {
            color: rgba(255, 255, 255, 0.8);
          }
        </style>
      </head>
      <body>
        <div class="shortcut">
          <span class="key">${mod}+T</span>
          <span class="desc">New Session</span>
        </div>
        <div class="shortcut">
          <span class="key">${mod}+W</span>
          <span class="desc">Close</span>
        </div>
        <div class="shortcut">
          <span class="key">${mod}+H</span>
          <span class="desc">Hide/Show</span>
        </div>
        <div class="shortcut">
          <span class="key">${mod}++</span>
          <span class="desc">Zoom In</span>
        </div>
        <div class="shortcut">
          <span class="key">${mod}+-</span>
          <span class="desc">Zoom Out</span>
        </div>
        <div class="shortcut">
          <span class="key">${mod}+0</span>
          <span class="desc">Reset Zoom</span>
        </div>
      </body>
    </html>
  `;

  guideView.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  window.addBrowserView(guideView);
  positionGuide(window);
}

function positionGuide(window) {
  if (!guideViewReady()) return;
  const { width, height } = window.getContentBounds();
  guideView.setBounds({
    x: 0,
    y: height - 32,
    width: width,
    height: 32,
  });
}

async function updateStatsOverlay() {
  if (!statsViewReady()) return;

  const cpu = process.getCPUUsage();
  const memoryInfo = await process.getProcessMemoryInfo();

  const cpuPercent = cpu.percentCPUUsage.toFixed(1);
  const ramMb = (memoryInfo.private / 1024).toFixed(1); // KB -> MB
  const sessionCount = sessions.length;

  const js = `
    const cpuEl = document.getElementById('cpu');
    const ramEl = document.getElementById('ram');
    const sessionsEl = document.getElementById('sessions');
    if (cpuEl) cpuEl.textContent = '${cpuPercent}%';
    if (ramEl) ramEl.textContent = '${ramMb} MB';
    if (sessionsEl) sessionsEl.textContent = '${sessionCount}';
  `;

  statsView.webContents.executeJavaScript(js).catch(() => {});
}

function adjustZoom(view, delta) {
  const currentZoom = zoomLevels.get(view) || 1;
  const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currentZoom + delta));
  zoomLevels.set(view, nextZoom);
  view.webContents.setZoomFactor(nextZoom);
  saveSessions();
}

function createFrameOverlay(window, sessionId, frameColor) {
  const frameOverlay = new BrowserView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  frameOverlay.setBackgroundColor('#00000000');

  const html = `
    <html>
      <head>
        <style>
          body {
            margin: 0;
            padding: 0;
            background: transparent;
            overflow: hidden;
          }
          .frame {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            border: 2px solid ${frameColor || '#0d6efd'};
            pointer-events: none;
            box-sizing: border-box;
          }
        </style>
      </head>
      <body>
        <div class="frame" id="frame"></div>
      </body>
    </html>
  `;

  frameOverlay.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  window.addBrowserView(frameOverlay);
  return frameOverlay;
}

function updateFrameColor(session, color) {
  if (!session.frameOverlay || session.frameOverlay.webContents.isDestroyed()) return;
  
  session.frameColor = color;
  session.frameOverlay.webContents.executeJavaScript(`
    (() => {
      const frame = document.getElementById('frame');
      if (frame) {
        frame.style.border = '2px solid ${color}';
      }
    })();
  `).catch(() => {});
  
  // Update color picker in control overlay
  if (session.overlay && !session.overlay.webContents.isDestroyed()) {
    session.overlay.webContents.executeJavaScript(`
      (() => {
        const colorPicker = document.getElementById('frame-color');
        if (colorPicker) {
          colorPicker.value = '${color}';
        }
      })();
    `).catch(() => {});
  }
  
  saveSessions();
}

function createControlOverlay(window, sessionId) {
  const overlay = new BrowserView({
    webPreferences: {
      preload: path.join(__dirname, 'overlay-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  overlay.setBackgroundColor('#00000000');

  const html = `
    <html>
      <head>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
        <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.2/font/bootstrap-icons.css" rel="stylesheet">
        <style>
          body {
            margin: 0;
            padding: 8px;
            user-select: none;
            overflow: hidden;
            background: transparent;
          }
          .control-panel {
            background: rgba(13, 110, 253, 0.95);
            backdrop-filter: blur(10px);
            border-radius: 12px;
            padding: 8px 12px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
            display: flex;
            flex-direction: column;
            gap: 8px;
            transition: opacity 0.3s ease, transform 0.3s ease;
            min-width: 320px;
          }
          .control-panel.hidden {
            opacity: 0;
            transform: translateY(-10px);
            pointer-events: none;
          }
          .session-info {
            background: rgba(0, 0, 0, 0.2);
            padding: 6px 10px;
            border-radius: 8px;
            font-size: 12px;
            color: #fff;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .session-info i {
            font-size: 16px;
            color: #25D366;
          }
          .session-status {
            font-weight: 600;
            flex: 1;
          }
          .session-status.loading {
            color: #ffc107;
          }
          .session-status.logged-in {
            color: #25D366;
          }
          .session-status.logged-out {
            color: #ff6b6b;
          }
          .controls-row {
            display: flex;
            gap: 6px;
            align-items: center;
            flex-wrap: wrap;
          }
          .toggle-btn {
            position: absolute;
            top: 8px;
            left: 8px;
            background: rgba(13, 110, 253, 0.95);
            backdrop-filter: blur(10px);
            border: none;
            border-radius: 50%;
            width: 36px;
            height: 36px;
            color: white;
            cursor: pointer;
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
            transition: all 0.2s;
            display: none;
            align-items: center;
            justify-content: center;
            font-size: 16px;
          }
          .toggle-btn.visible {
            display: flex;
          }
          .toggle-btn:hover {
            transform: scale(1.1);
            box-shadow: 0 4px 15px rgba(0, 0, 0, 0.4);
          }
          .btn-custom {
            padding: 4px 10px;
            font-size: 12px;
            border-radius: 8px;
            transition: all 0.2s;
            border: none;
            white-space: nowrap;
          }
          .btn-custom:hover {
            transform: translateY(-1px);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
          }
          .btn-zoom {
            background: rgba(255, 255, 255, 0.2);
            color: white;
            font-weight: 600;
          }
          .btn-zoom:hover {
            background: rgba(255, 255, 255, 0.3);
          }
          .btn-hide {
            background: rgba(255, 193, 7, 0.9);
            color: #000;
            font-weight: 500;
          }
          .btn-hide:hover {
            background: rgba(255, 193, 7, 1);
          }
          .btn-close {
            background: rgba(220, 53, 69, 0.9);
            color: white;
            font-weight: 500;
          }
          .btn-close:hover {
            background: rgba(220, 53, 69, 1);
          }
          .btn-disconnect {
            background: rgba(255, 87, 34, 0.9);
            color: white;
            font-weight: 500;
          }
          .btn-disconnect:hover {
            background: rgba(255, 87, 34, 1);
          }
          .divider {
            width: 1px;
            height: 20px;
            background: rgba(255, 255, 255, 0.3);
          }
        </style>
      </head>
      <body>
        <button class="toggle-btn" id="toggle-toolbar">
          <i class="bi bi-chevron-down"></i>
        </button>
        <div class="control-panel" id="control-panel">
          <div class="session-info">
            <i class="bi bi-whatsapp"></i>
            <span class="session-status loading" id="session-status">Loading...</span>
          </div>
          <div class="controls-row">
            <button class="btn btn-custom btn-zoom" data-action="zoomOut" title="Zoom Out">
              <i class="bi bi-zoom-out"></i>
            </button>
            <button class="btn btn-custom btn-zoom" data-action="resetZoom" title="Reset Zoom">
              <i class="bi bi-aspect-ratio"></i>
            </button>
            <button class="btn btn-custom btn-zoom" data-action="zoomIn" title="Zoom In">
              <i class="bi bi-zoom-in"></i>
            </button>
            <div class="divider"></div>
            <button id="hide-btn" class="btn btn-custom btn-hide" data-action="toggleHide" title="Hide/Show">
              <i class="bi bi-eye-slash"></i> <span>Hide</span>
            </button>
          </div>
          <div class="controls-row">
            <label style="color: #fff; font-size: 11px; display: flex; align-items: center; gap: 6px;">
              <i class="bi bi-palette"></i> Frame:
              <input type="color" id="frame-color" value="#0d6efd" style="width: 40px; height: 24px; border: none; border-radius: 4px; cursor: pointer;">
            </label>
          </div>
          <div class="controls-row">
            <button class="btn btn-custom btn-disconnect" data-action="disconnect" title="Disconnect Session">
              <i class="bi bi-plug"></i> Disconnect
            </button>
            <button class="btn btn-custom btn-close" data-action="close" title="Close Session">
              <i class="bi bi-x-lg"></i> Close
            </button>
          </div>
        </div>
        <script>
          const sessionId = new URLSearchParams(location.search).get('id');
          const controlPanel = document.getElementById('control-panel');
          const toggleBtn = document.getElementById('toggle-toolbar');
          let hideTimeout;

          function resetHideTimer() {
            clearTimeout(hideTimeout);
            hideTimeout = setTimeout(() => {
              controlPanel.classList.add('hidden');
              toggleBtn.classList.add('visible');
            }, 4000);
          }

          function showToolbar() {
            controlPanel.classList.remove('hidden');
            toggleBtn.classList.remove('visible');
            resetHideTimer();
          }

          toggleBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            showToolbar();
          });

          controlPanel.addEventListener('mouseenter', () => {
            clearTimeout(hideTimeout);
          });

          controlPanel.addEventListener('mouseleave', () => {
            resetHideTimer();
          });

          const buttons = document.querySelectorAll('button[data-action]');
          buttons.forEach((btn) => {
            btn.addEventListener('click', (ev) => {
              ev.preventDefault();
              const action = btn.getAttribute('data-action');
              if (window.overlayBridge) {
                window.overlayBridge.send(action, { id: sessionId });
              }
              resetHideTimer();
            });
          });

          // Frame color picker
          const colorPicker = document.getElementById('frame-color');
          if (colorPicker) {
            colorPicker.addEventListener('change', (ev) => {
              if (window.overlayBridge) {
                window.overlayBridge.send('changeFrameColor', { id: sessionId, color: ev.target.value });
              }
              resetHideTimer();
            });
          }

          // Start the initial timer
          resetHideTimer();
        </script>
      </body>
    </html>
  `;

  const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}?id=${encodeURIComponent(
    sessionId,
  )}`;
  overlay.webContents.loadURL(dataUrl);
  window.addBrowserView(overlay);
  overlay.setBounds({ x: 0, y: 0, width: 360, height: 110 });
  
  return overlay;
}

function setOverlayHiddenState(session) {
  if (!session.overlay || session.overlay.webContents.isDestroyed()) return;
  const label = session.hidden ? 'Restore' : 'Hide';
  const icon = session.hidden ? 'bi-eye' : 'bi-eye-slash';
  session.overlay.webContents
    .executeJavaScript(
      `(() => { 
        const btn = document.getElementById('hide-btn'); 
        if (btn) {
          const iconEl = btn.querySelector('i');
          const spanEl = btn.querySelector('span');
          if (iconEl) iconEl.className = 'bi ${icon}';
          if (spanEl) spanEl.textContent = '${label}';
        }
      })();`,
    )
    .catch(() => {});
}

function updateSessionInfo(session) {
  if (!session.view || session.view.webContents.isDestroyed()) return;
  if (!session.overlay || session.overlay.webContents.isDestroyed()) return;
  
  // Get title from the WhatsApp view
  session.view.webContents.executeJavaScript(`
    (() => {
      try {
        // Check if logged in by looking for specific elements
        const sidePane = document.querySelector('[data-testid="chat-list"]');
        const qrCode = document.querySelector('canvas[aria-label*="QR"], canvas[aria-label*="code"]');
        
        if (qrCode) {
          return { status: 'logged-out', info: 'Scan QR Code' };
        } else if (sidePane) {
          // Try to get user info from various possible locations
          const userNameEl = document.querySelector('[data-testid="user-avatar"]');
          const headerEl = document.querySelector('header');
          
          // Try to find phone number or name in the page
          const title = document.title;
          if (title && title !== 'WhatsApp') {
            return { status: 'logged-in', info: title };
          }
          
          return { status: 'logged-in', info: 'Connected' };
        } else {
          return { status: 'loading', info: 'Loading...' };
        }
      } catch (e) {
        return { status: 'loading', info: 'Loading...' };
      }
    })();
  `).then(result => {
    if (result && session.overlay && !session.overlay.webContents.isDestroyed()) {
      const statusClass = `session-status ${result.status}`;
      const statusText = result.info.replace(/'/g, "\\'");
      
      session.overlay.webContents.executeJavaScript(`
        (() => {
          const statusEl = document.getElementById('session-status');
          if (statusEl) {
            statusEl.textContent = '${statusText}';
            statusEl.className = '${statusClass}';
          }
        })();
      `).catch(() => {});
    }
  }).catch(() => {});
}

function updateAllSessionInfo() {
  sessions.forEach(session => {
    updateSessionInfo(session);
  });
}

function layoutSessions(window) {
  if (!window || window.isDestroyed()) return;

  const visibleSessions = sessions.filter((s) => !s.hidden);
  const hiddenSessions = sessions.filter((s) => s.hidden);
  const { width, height } = window.getContentBounds();
  const guideHeight = 32;
  const availableHeight = height - guideHeight;
  const total = visibleSessions.length || 1;
  const columns = GRID_COLUMNS && GRID_COLUMNS > 0 ? GRID_COLUMNS : Math.ceil(Math.sqrt(total));
  const rows = Math.ceil(total / columns);
  const separatorWidth = 2;
  const cellWidth = Math.floor((width - (columns - 1) * separatorWidth) / columns);
  const cellHeight = Math.floor((availableHeight - (rows - 1) * separatorWidth) / rows);

  visibleSessions.forEach((session, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = col * (cellWidth + separatorWidth);
    const y = row * (cellHeight + separatorWidth);

    const w = col === columns - 1 ? width - x : cellWidth;
    const h = row === rows - 1 ? availableHeight - y : cellHeight;

    if (session.view && !session.view.webContents.isDestroyed()) {
      session.view.setBounds({ x, y, width: w, height: h });
    }
    if (session.frameOverlay && !session.frameOverlay.webContents.isDestroyed()) {
      session.frameOverlay.setBounds({ x, y, width: w, height: h });
    }
    if (session.overlay && !session.overlay.webContents.isDestroyed()) {
      session.overlay.setBounds({ x: x + 8, y: y + 8, width: 360, height: 110 });
    }
  });

  hiddenSessions.forEach((session, index) => {
    if (session.view && !session.view.webContents.isDestroyed()) {
      session.view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    }
    if (session.frameOverlay && !session.frameOverlay.webContents.isDestroyed()) {
      session.frameOverlay.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    }
    if (session.overlay && !session.overlay.webContents.isDestroyed()) {
      session.overlay.setBounds({ x: 8, y: 8 + index * 120, width: 360, height: 110 });
    }
  });

  positionStats(window);
}

function removeSession(session) {
  const index = sessions.indexOf(session);
  if (index >= 0) sessions.splice(index, 1);

  if (mainWindow) {
    if (session.view && !session.view.webContents.isDestroyed()) {
      mainWindow.removeBrowserView(session.view);
      session.view.webContents.destroy();
    }
    if (session.frameOverlay && !session.frameOverlay.webContents.isDestroyed()) {
      mainWindow.removeBrowserView(session.frameOverlay);
      session.frameOverlay.webContents.destroy();
    }
    if (session.overlay && !session.overlay.webContents.isDestroyed()) {
      mainWindow.removeBrowserView(session.overlay);
      session.overlay.webContents.destroy();
    }
  }

  if (focusedView === session.view) {
    focusedView = null;
  }
  
  saveSessions();
}

function addNewSession(window, sessionConfig = null) {
  if (!window || window.isDestroyed()) return;

  const partition = sessionConfig?.partition || `persist:session${nextSessionId}`;
  const id = sessionConfig?.id || `session-${nextSessionId}`;
  const hidden = sessionConfig?.hidden || false;
  const zoom = sessionConfig?.zoom || 1;
  
  const view = new BrowserView({
    webPreferences: {
      partition,
    },
  });

  view.webContents.setUserAgent(USER_AGENT);
  zoomLevels.set(view, zoom);
  view.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'mouseWheel' && input.control) {
      event.preventDefault();
      const delta = input.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      adjustZoom(view, delta);
    }
  });
  view.webContents.loadURL(START_URL);
  view.webContents.on('focus', () => {
    focusedView = view;
  });
  view.webContents.on('did-finish-load', () => {
    // Update session info after page loads
    const session = sessions.find(s => s.view === view);
    if (session) {
      setTimeout(() => updateSessionInfo(session), 1000);
    }
  });
  view.webContents.setZoomFactor(zoom);

  window.addBrowserView(view);
  
  // Extract session number from partition or id
  const sessionNum = parseInt(partition.match(/\d+/)?.[0] || nextSessionId);
  if (sessionNum >= nextSessionId) {
    nextSessionId = sessionNum + 1;
  }
  
  const frameColor = sessionConfig?.frameColor || '#0d6efd';
  const frameOverlay = createFrameOverlay(window, id, frameColor);
  const overlay = createControlOverlay(window, id);

  sessions.push({ id, view, overlay, frameOverlay, hidden, partition, frameColor });

  if (!focusedView) {
    focusedView = view;
  }
  
  if (hidden) {
    setOverlayHiddenState(sessions[sessions.length - 1]);
  }

  layoutSessions(window);
  updateStatsOverlay();
  saveSessions();
}

function createSessions(window) {
  const savedSessions = loadSessions();
  
  if (savedSessions && savedSessions.length > 0) {
    // Restore saved sessions
    savedSessions.forEach(sessionConfig => {
      addNewSession(window, sessionConfig);
    });
  } else {
    // Create initial sessions
    for (let i = 0; i < INITIAL_SESSION_COUNT; i++) {
      addNewSession(window);
    }
  }
}

function toggleFocusedDevTools() {
  if (focusedView?.webContents) {
    const wc = focusedView.webContents;
    if (wc.isDevToolsOpened()) {
      wc.closeDevTools();
    } else {
      wc.openDevTools({ mode: 'detach' });
    }
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    backgroundColor: '#1a1a1a',
    resizable: true,
    movable: true,
    show: true,
  });

  Menu.setApplicationMenu(null);

  createSessions(mainWindow);
  layoutSessions(mainWindow);

  createStatsView(mainWindow);
  createGuideView(mainWindow);
  updateStatsOverlay();

  mainWindow.on('resize', () => {
    layoutSessions(mainWindow);
    positionGuide(mainWindow);
  });
  mainWindow.on('closed', () => {
    focusedView = null;
    statsView = null;
    mainWindow = null;
  });

  // Register keyboard shortcuts
  const isMac = process.platform === 'darwin';
  const modifier = isMac ? 'Command' : 'Control';
  
  globalShortcut.register(`${modifier}+T`, () => {
    addNewSession(mainWindow);
  });
  
  globalShortcut.register(`${modifier}+W`, () => {
    if (focusedView) {
      const session = sessions.find(s => s.view === focusedView);
      if (session && sessions.length > 1) {
        removeSession(session);
        layoutSessions(mainWindow);
        updateStatsOverlay();
      }
    }
  });
  
  globalShortcut.register(`${modifier}+H`, () => {
    if (focusedView) {
      const session = sessions.find(s => s.view === focusedView);
      if (session) {
        session.hidden = !session.hidden;
        setOverlayHiddenState(session);
        layoutSessions(mainWindow);
        saveSessions();
      }
    }
  });
  
  globalShortcut.register(`${modifier}+Plus`, () => {
    if (focusedView) {
      adjustZoom(focusedView, ZOOM_STEP);
    }
  });
  
  globalShortcut.register(`${modifier}+=`, () => {
    if (focusedView) {
      adjustZoom(focusedView, ZOOM_STEP);
    }
  });
  
  globalShortcut.register(`${modifier}+-`, () => {
    if (focusedView) {
      adjustZoom(focusedView, -ZOOM_STEP);
    }
  });
  
  globalShortcut.register(`${modifier}+0`, () => {
    if (focusedView) {
      zoomLevels.set(focusedView, 1);
      focusedView.webContents.setZoomFactor(1);
      saveSessions();
    }
  });
  
  const devToolsShortcut = isMac ? 'Command+Shift+I' : 'Control+Shift+I';
  globalShortcut.register(devToolsShortcut, toggleFocusedDevTools);
}

ipcMain.on('overlay-action', (event, { action, payload }) => {
  if (action === 'addSession') {
    addNewSession(mainWindow);
    return;
  }

  if (action === 'changeFrameColor') {
    const session = sessions.find((s) => s.id === payload?.id);
    if (session && payload?.color) {
      updateFrameColor(session, payload.color);
    }
    return;
  }

  const sessionId = payload?.id;
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return;

  switch (action) {
    case 'zoomIn':
      adjustZoom(session.view, ZOOM_STEP);
      break;
    case 'zoomOut':
      adjustZoom(session.view, -ZOOM_STEP);
      break;
    case 'resetZoom':
      zoomLevels.set(session.view, 1);
      session.view.webContents.setZoomFactor(1);
      saveSessions();
      break;
    case 'toggleHide':
      session.hidden = !session.hidden;
      setOverlayHiddenState(session);
      layoutSessions(mainWindow);
      saveSessions();
      break;
    case 'disconnect':
      // Clear session data and reload
      if (session.view && !session.view.webContents.isDestroyed()) {
        session.view.webContents.session.clearStorageData().then(() => {
          session.view.webContents.reload();
        });
      }
      break;
    case 'close':
      removeSession(session);
      layoutSessions(mainWindow);
      updateStatsOverlay();
      break;
    default:
      break;
  }
});

app.whenReady().then(() => {
  createWindow();
  statsTimer = setInterval(updateStatsOverlay, 2000);
  
  // Update session info every 3 seconds
  setInterval(updateAllSessionInfo, 3000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (statsTimer) clearInterval(statsTimer);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
