const { app, BrowserWindow, Menu, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ONLINE_URL =
  process.env.BLOXPARTY_URL ||
  'https://ais-pre-tde4d54hswvcjzui4wryl6-1025417044354.europe-west2.run.app/';

function findLocalHtml() {
  const candidates = [
    path.join(process.resourcesPath, 'BloxParty.html'),
    path.join(__dirname, 'BloxParty.html'),
    path.join(__dirname, '..', 'public', 'BloxParty.html'),
  ];
  return candidates.find((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

function findIconPath() {
  const candidates = [
    path.join(__dirname, 'icon.png'),
    path.join(__dirname, 'icon.ico'),
  ];
  return candidates.find((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

function createWindow() {
  const iconPath = findIconPath();
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 800,
    minHeight: 500,
    title: 'BloxParty',
    backgroundColor: '#0f172a',
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.maximize();

  const loadOnline = () => {
    win.webContents.loadURL(ONLINE_URL);
  };

  const loadLocal = () => {
    const localHtml = findLocalHtml();
    if (localHtml) {
      win.loadFile(localHtml);
    } else {
      loadOnline();
    }
  };

  const menu = Menu.buildFromTemplate([
    {
      label: 'Modalità',
      submenu: [
        { label: 'Online Multiplayer (link web)', click: loadOnline },
        { label: 'Locale (BloxParty.html incluso)', click: loadLocal },
        { type: 'separator' },
        {
          label: 'Ricarica senza cache',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => win.webContents.reloadIgnoringCache(),
        },
        { type: 'separator' },
        { label: 'Esci', role: 'quit' },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(url);
      }
    } catch {
      // ignore invalid URLs
    }
    return { action: 'deny' };
  });

  let loadedFallback = false;

  win.webContents.on('did-fail-load', (_event, errorCode, _desc, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || loadedFallback) return;
    const localHtml = findLocalHtml();
    if (localHtml) {
      loadedFallback = true;
      win.loadFile(localHtml);
    }
  });

  win.webContents.on('did-finish-load', () => {
    const currentUrl = win.webContents.getURL();
    if (!currentUrl.startsWith('http')) {
      win.setTitle('BloxParty — Locale');
      return;
    }
    win.setTitle('BloxParty — Online Multiplayer');
    setTimeout(() => {
      if (win.isDestroyed()) return;
      win.webContents
        .executeJavaScript("Boolean(document.body && document.body.innerText.includes('EXE'))")
        .then((isLatest) => {
          if (!isLatest && !win.isDestroyed()) {
            win.setTitle('BloxParty — Online (pubblica l’app per aggiornare)');
          }
        })
        .catch(() => {});
    }, 1800);
  });

  // Load the live HTTPS URL so Electron passes the AI Studio cookie check and connects same-origin to wss://.../ws
  loadOnline();
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
