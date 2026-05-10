process.env.TZ = 'America/Guatemala';

const { app, BrowserWindow, ipcMain, Menu, dialog } = require('electron');
const net = require('net');
const path = require('path');
const fs = require('fs');
const fsPromises = require('fs/promises');
const { pathToFileURL } = require('url');

let mainWindow = null;
let splashWindow = null;
let backendStarted = false;
let backendReady = false;
let mainWindowReady = false;
const devServerUrl = process.env.POS_SHELL_URL || 'http://127.0.0.1:5173';

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) app.quit();

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

app.setPath('userData', path.join(app.getPath('appData'), 'pos-tablet'));

function restoreMainWindowFocus() {
  const win = mainWindow || BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  win.webContents.focus();
  win.webContents.send('window-activated');
  setTimeout(() => {
    if (!win.isDestroyed()) {
      win.focus();
      win.webContents.focus();
      win.webContents.send('window-activated');
    }
  }, 150);
}


function createSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) return splashWindow;

  const win = new BrowserWindow({
    width: 420,
    height: 260,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    movable: true,
    show: false,
    backgroundColor: '#0f4c5c',
    alwaysOnTop: true,
    center: true,
    webPreferences: { sandbox: true },
  });

  splashWindow = win;

  const splashHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>POS Tablet</title>
  <style>html,body{margin:0;width:100%;height:100%;overflow:hidden;font-family:"Segoe UI",sans-serif;
  background:linear-gradient(160deg,#0f4c5c 0%,#1d6f89 100%);color:#fff}
  body{display:flex;align-items:center;justify-content:center}
  .shell{width:100%;height:100%;box-sizing:border-box;padding:28px;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:16px;text-align:center}
  .brand{font-size:32px;font-weight:800;letter-spacing:1px}
  .subtitle{font-size:15px;color:rgba(255,255,255,.88)}
  .loader{width:220px;height:10px;border-radius:999px;background:rgba(255,255,255,.18);overflow:hidden}
  .loader::before{content:"";display:block;width:40%;height:100%;border-radius:inherit;
  background:linear-gradient(90deg,#fbbf24 0%,#fff 100%);animation:travel 1.2s ease-in-out infinite}
  .hint{font-size:13px;color:rgba(255,255,255,.72)}
  @keyframes travel{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}</style>
  </head><body><div class="shell"><div class="brand">POS Tablet</div>
  <div class="subtitle">Iniciando sistema...</div><div class="loader"></div>
  <div class="hint">Cargando base de datos y servicios</div></div></body></html>`;

  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`);
  win.once('ready-to-show', () => { if (!win.isDestroyed()) win.show(); });
  win.on('closed', () => { if (splashWindow === win) splashWindow = null; });
  return win;
}

function showMainWindowWhenReady() {
  if (!backendReady || !mainWindowReady || !mainWindow || mainWindow.isDestroyed()) return;
  if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
  mainWindow.show();
  mainWindow.focus();
}

function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;

  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    useContentSize: true,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false,
      zoomFactor: 1,
    },
  });

  mainWindow = win;

  if (app.isPackaged) {
    win.loadFile(path.join(process.resourcesPath, 'frontend', 'index.html'));
  } else {
    win.loadURL(devServerUrl);
  }

  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.maximize();
      mainWindowReady = true;
      showMainWindowWhenReady();
    }
  });
  win.on('closed', () => { if (mainWindow === win) { mainWindow = null; mainWindowReady = false; } });

  const notifyActive = () => {
    if (win.isDestroyed()) return;
    win.webContents.focus();
    win.webContents.send('window-activated');
    setTimeout(() => { if (!win.isDestroyed()) { win.webContents.focus(); win.webContents.send('window-activated'); } }, 120);
  };

  win.on('focus', notifyActive);
  win.on('show', notifyActive);
  win.webContents.on('did-finish-load', notifyActive);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('render-process-gone', (_e, details) => {
    console.error('Renderer gone:', details);
    if (!win.isDestroyed()) setTimeout(() => { if (!win.isDestroyed()) win.reload(); }, 800);
  });
  win.on('unresponsive', () => { if (!win.isDestroyed()) win.webContents.reloadIgnoringCache(); });

  return win;
}

async function startBackend() {
  if (backendStarted) return;
  backendStarted = true;

  process.env.NODE_PATH = app.isPackaged
    ? path.join(process.resourcesPath, 'backend', 'node_modules')
    : path.join(__dirname, '..', 'backend', 'node_modules');

  process.env.ELECTRON_USER_DATA   = app.getPath('userData');
  process.env.ELECTRON_IS_PACKAGED = String(app.isPackaged);

  require('module').Module._initPaths();

  const backendPath = app.isPackaged
    ? path.join(process.resourcesPath, 'backend', 'src', 'server.js')
    : path.join(__dirname, '..', 'backend', 'src', 'server.js');

  await import(pathToFileURL(backendPath).href);
  backendReady = true;
  showMainWindowWhenReady();
}

async function createReceiptWindow(payload) {
  const paperWidthMm = Number(payload?.paperWidthMm || 58);
  const receiptHeightMm = Number(payload?.receiptHeightMm || 180);
  const paperWidthPx = Math.max(320, Math.ceil(paperWidthMm * 3.78) + 40);
  const receiptHeightPx = Math.max(480, Math.ceil(receiptHeightMm * 3.78) + 40);

  const win = new BrowserWindow({
    show: false,
    width: paperWidthPx,
    height: receiptHeightPx,
    autoHideMenuBar: true,
    webPreferences: { sandbox: true },
  });

  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(payload.html || '')}`);
  return win;
}

ipcMain.handle('print-receipt', async (_, payload) => {
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  if (!win) throw new Error('No hay una ventana activa para imprimir');
  return new Promise((resolve, reject) => {
    win.webContents.print(
      { silent: true, printBackground: true, deviceName: payload?.printerName || undefined },
      (success, reason) => { success ? resolve(true) : reject(new Error(reason || 'Error al imprimir')); }
    );
  });
});

ipcMain.handle('print-receipt-document', async (_, payload) => {
  const receiptWin = await createReceiptWindow(payload);
  return new Promise((resolve, reject) => {
    receiptWin.webContents.print(
      {
        silent: true,
        printBackground: true,
        deviceName: payload?.printerName || undefined,
        margins: { marginType: 'none' },
        pageSize: {
          width: Math.round(Number(payload?.paperWidthMm || 58) * 1000),
          height: Math.round(Number(payload?.receiptHeightMm || 180) * 1000),
        },
      },
      (success, reason) => {
        receiptWin.close();
        restoreMainWindowFocus();
        success ? resolve(true) : reject(new Error(reason || 'Error al imprimir recibo'));
      }
    );
  });
});

ipcMain.handle('print-escpos', async (_, payload) => {
  const host = String(payload?.host || '').trim();
  const port = Number(payload?.port || 9100);
  const bytes = Array.isArray(payload?.bytes) ? payload.bytes : [];

  if (!host) throw new Error('Configura la IP de la impresora ESC/POS');
  if (!Number.isFinite(port) || port <= 0) throw new Error('Puerto ESC/POS no válido');
  if (!bytes.length) throw new Error('No hay contenido para imprimir');

  await new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      err ? reject(err) : resolve(true);
    };
    socket.setTimeout(5000);
    socket.once('error', finish);
    socket.once('timeout', () => finish(new Error('Tiempo de espera agotado con impresora ESC/POS')));
    socket.connect(port, host, () => {
      socket.write(Buffer.from(bytes), (err) => { err ? finish(err) : socket.end(() => finish()); });
    });
  });

  restoreMainWindowFocus();
  return true;
});

ipcMain.handle('save-receipt-pdf', async (_, payload) => {
  const receiptWin = await createReceiptWindow(payload);
  try {
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Guardar recibo PDF',
      defaultPath: path.join(app.getPath('downloads'), payload?.fileName || 'recibo.pdf'),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) { receiptWin.close(); restoreMainWindowFocus(); return { canceled: true }; }
    const pdfBuffer = await receiptWin.webContents.printToPDF({
      printBackground: true, preferCSSPageSize: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    await fsPromises.writeFile(filePath, pdfBuffer);
    receiptWin.close();
    restoreMainWindowFocus();
    return { canceled: false, filePath };
  } catch (err) {
    receiptWin.close();
    restoreMainWindowFocus();
    throw err;
  }
});

ipcMain.handle('list-printers', async () => {
  const win = mainWindow || BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  if (!win || win.isDestroyed()) return [];
  const printers = await win.webContents.getPrintersAsync();
  return printers.map((p) => ({
    name: p.name,
    displayName: p.displayName || p.name,
    description: p.description || '',
    isDefault: Boolean(p.isDefault),
    status: Number(p.status || 0),
  }));
});

ipcMain.on('focus-main-window', () => restoreMainWindowFocus());

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  createSplashWindow();
  createWindow();
  try {
    await startBackend();
  } catch (err) {
    console.error('Error al iniciar POS Tablet:', err);
    if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
    dialog.showErrorBox('POS Tablet', `No se pudo iniciar la aplicación.\n\n${err.message || err}`);
    app.quit();
  }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('second-instance', () => {
  const win = mainWindow || BrowserWindow.getAllWindows()[0];
  if (!win) { createWindow(); return; }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
