import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Request, Response } from 'express';
import type { Archiver } from 'archiver';

const require = createRequire(import.meta.url);
const archiverPkg = require('archiver') as {
  ZipArchive?: new (opts?: { zlib?: { level?: number } }) => Archiver;
  default?: (format: 'zip', opts?: { zlib?: { level?: number } }) => Archiver;
};

function createZipArchive(): Archiver {
  if (typeof archiverPkg.ZipArchive === 'function') {
    return new archiverPkg.ZipArchive({ zlib: { level: 6 } });
  }
  if (typeof archiverPkg.default === 'function') {
    return archiverPkg.default('zip', { zlib: { level: 6 } });
  }
  if (typeof archiverPkg === 'function') {
    return (archiverPkg as unknown as (f: 'zip', o?: unknown) => Archiver)('zip', {
      zlib: { level: 6 },
    });
  }
  throw new Error('ZipArchive constructor not available in archiver package');
}

export function sanitizeDesktopOrigin(rawUrl: string): string {
  const fallback = 'https://mtpgame.com';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(parsed.host)) {
      return fallback;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return fallback;
  }
}

function getRequestOrigin(req: Request): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : req.protocol;
  const host = forwardedHost || req.get('host') || '';
  if (!host) {
    return sanitizeDesktopOrigin(process.env['APP_URL'] || 'http://localhost:3000');
  }
  return sanitizeDesktopOrigin(`${proto}://${host}`);
}

export async function streamDesktopAppZip(req: Request, res: Response): Promise<void> {
  const appUrl = getRequestOrigin(req);
  const safeBatUrl = appUrl.replace(/[^A-Za-z0-9:/._-]/g, '');

  const desktopPackageJson = JSON.stringify(
    {
      name: 'mtp-games-desktop',
      productName: 'MTP Games',
      version: '1.0.0',
      description: 'MTP Games Desktop Launcher & Storefront (Windows / macOS / Linux)',
      main: 'main.cjs',
      author: 'MTP Games',
      scripts: {
        start: 'electron .',
        'dist:win': 'electron-builder --win nsis',
        'dist:mac': 'electron-builder --mac dmg',
        'dist:linux': 'electron-builder --linux AppImage',
      },
      build: {
        appId: 'com.mtpgames.desktop',
        productName: 'MTP Games',
        files: ['main.cjs', 'preload.cjs', 'assets/**/*'],
        directories: {
          output: 'release',
        },
        win: {
          icon: 'assets/icon.ico',
          target: [{ target: 'nsis', arch: ['x64'] }],
          artifactName: 'MTP-Games-Setup-${version}.exe',
        },
        nsis: {
          oneClick: false,
          allowToChangeInstallationDirectory: true,
          createDesktopShortcut: true,
          createStartMenuShortcut: true,
          shortcutName: 'MTP Games',
        },
        mac: {
          icon: 'assets/icon.png',
          category: 'public.app-category.games',
          target: ['dmg'],
        },
        linux: {
          icon: 'assets/icon.png',
          category: 'Game',
          target: ['AppImage'],
        },
      },
      devDependencies: {
        electron: '^33.2.0',
        'electron-builder': '^25.1.8',
      },
    },
    null,
    2,
  );

  const mainCjs = `const { app, BrowserWindow, Menu, Tray, nativeImage, shell, session } = require('electron');
const path = require('node:path');

const DEFAULT_APP_URL = ${JSON.stringify(appUrl)};
const APP_URL = process.env.MTP_APP_URL || DEFAULT_APP_URL;

let mainWindow = null;
let tray = null;
let isQuitting = false;

function isInternalUrl(targetUrl) {
  try {
    const a = new URL(targetUrl);
    const b = new URL(APP_URL);
    return a.origin === b.origin;
  } catch {
    return false;
  }
}

function createWindow() {
  const iconPath = path.join(
    __dirname,
    'assets',
    process.platform === 'win32' ? 'icon.ico' : 'icon.png',
  );

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: 'MTP Games',
    backgroundColor: '#050507',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternalUrl(url)) {
      return { action: 'allow' };
    }
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isInternalUrl(url) && (url.startsWith('https://') || url.startsWith('http://'))) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  const menu = Menu.buildFromTemplate([
    {
      label: 'MTP Games',
      submenu: [
        { label: 'Home', click: () => mainWindow?.loadURL(APP_URL) },
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => mainWindow?.reload() },
        { type: 'separator' },
        {
          label: 'Open in Browser',
          click: () => shell.openExternal(APP_URL),
        },
        {
          label: 'Toggle Fullscreen',
          accelerator: 'F11',
          click: () => mainWindow?.setFullScreen(!mainWindow.isFullScreen()),
        },
        { type: 'separator' },
        {
          label: 'Quit MTP Games',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}

function createTray() {
  const iconPath = path.join(
    __dirname,
    'assets',
    process.platform === 'win32' ? 'icon.ico' : 'icon.png',
  );
  const img = nativeImage.createFromPath(iconPath);
  if (img.isEmpty()) return;
  tray = new Tray(img.resize({ width: 16, height: 16 }));
  tray.setToolTip('MTP Games');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Show MTP Games',
        click: () => {
          mainWindow?.show();
          mainWindow?.focus();
        },
      },
      {
        label: 'Quit',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

app.whenReady().then(() => {
  // Allow camera, microphone, and screen sharing for WebRTC Voice & Video Comms
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = ['media', 'display-capture', 'fullscreen', 'notifications'];
    callback(allowed.includes(permission));
  });

  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
`;

  const preloadCjs = `const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('mtpDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: '1.0.0',
});
`;

  const launcherBat = `@echo off
setlocal
set "APP_URL=${safeBatUrl}"
echo Launching MTP Games desktop window...

if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%APP_URL%
  exit /b 0
)
if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%APP_URL%
  exit /b 0
)
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=%APP_URL%
  exit /b 0
)
if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" --app=%APP_URL%
  exit /b 0
)

start "" %APP_URL%
`;

  const buildWinBat = `@echo off
setlocal
echo ============================================
echo   MTP Games - Windows .exe Installer Builder
echo ============================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install LTS from https://nodejs.org and run this again.
  pause
  exit /b 1
)
echo [1/2] Installing Electron and electron-builder...
call npm install
if errorlevel 1 (
  echo Failed to install dependencies.
  pause
  exit /b 1
)
echo.
echo [2/2] Building Windows installer (MTP-Games-Setup-1.0.0.exe)...
call npm run dist:win
if errorlevel 1 (
  echo Build failed. Check the output above.
  pause
  exit /b 1
)
echo.
echo DONE! Your Windows installer is in the "release" folder.
explorer release
pause
`;

  const readme = `# MTP Games — Desktop Software Kit

This kit gives you **two ways** to run MTP Games as desktop software on Windows, macOS, and Linux.
Default server URL: \`${appUrl}\`

## Option 1 — Instant Windows Desktop Window (No Install Needed)
Double-click **\`MTP-Games-Launcher.bat\`**. It opens MTP Games immediately in its own standalone desktop app window (no browser tabs or address bar).

## Option 2 — Build a Native Windows \`.exe\` Installer (Electron)
Requires **Node.js 18+** installed on your computer.

1. Double-click **\`build-windows-exe.bat\`** (Windows) — OR run in terminal:
   \`\`\`bash
   npm install
   npm run dist:win    # Builds release/MTP-Games-Setup-1.0.0.exe
   npm run dist:mac    # Builds macOS .dmg (run on a Mac)
   npm run dist:linux  # Builds Linux .AppImage
   \`\`\`
2. Find your installer inside the **\`release/\`** folder!

### Custom Domain / Local Server
To point the desktop app to your own domain (e.g. \`https://mtpgame.com\`) or local server, edit \`DEFAULT_APP_URL\` in \`main.cjs\` (or set \`MTP_APP_URL\`).
`;

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="MTP-Games-Desktop-App.zip"');
  res.setHeader('Cache-Control', 'no-store');

  const archive = createZipArchive();
  archive.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Unable to generate desktop app package.' });
    } else {
      res.end();
    }
  });
  archive.pipe(res);

  const root = 'MTP-Games-Desktop';
  archive.append(desktopPackageJson, { name: `${root}/package.json` });
  archive.append(mainCjs, { name: `${root}/main.cjs` });
  archive.append(preloadCjs, { name: `${root}/preload.cjs` });
  archive.append(launcherBat, { name: `${root}/MTP-Games-Launcher.bat` });
  archive.append(buildWinBat, { name: `${root}/build-windows-exe.bat` });
  archive.append(readme, { name: `${root}/README.md` });

  const icoPath = path.resolve(process.cwd(), 'public/favicon.ico');
  if (fs.existsSync(icoPath)) {
    archive.file(icoPath, { name: `${root}/assets/icon.ico` });
  }
  const pngPath = path.resolve(process.cwd(), 'public/pwa-512x512.png');
  if (fs.existsSync(pngPath)) {
    archive.file(pngPath, { name: `${root}/assets/icon.png` });
  }

  await archive.finalize();
}
