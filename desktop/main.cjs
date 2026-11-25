const path = require('node:path');
const { app, BrowserWindow, dialog, shell } = require('electron');

const port = 18180;
const origin = `http://127.0.0.1:${port}`;
let server;
let window;

async function startGame() {
  const directory = app.isPackaged ? path.join(process.resourcesPath, 'city-viewer') : path.join(__dirname, '.game');
  console.info('Starting the Strand City Viewer server.');
  const { createGameServer } = require(path.join(directory, 'serve.js'));
  server = createGameServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      server.off('error', reject);
      resolve();
    });
  });
  console.info(`Strand City Viewer: ${origin}`);

  window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 520,
    show: false,
    backgroundColor: '#171b20',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  const contents = window.webContents;
  window.removeMenu();
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.key !== 'F11' || input.alt || input.control || input.meta || input.shift) return;
    event.preventDefault();
    if (!input.isAutoRepeat) window.setFullScreen(!window.isFullScreen());
  });
  const canUse = (requester, permission) =>
    requester === contents && ['pointerLock', 'fullscreen'].includes(permission);
  contents.session.setPermissionCheckHandler((requester, permission, requestingOrigin) =>
    canUse(requester, permission) && requestingOrigin === origin);
  contents.session.setPermissionRequestHandler((requester, permission, callback, details) => {
    callback(canUse(requester, permission) && details.isMainFrame &&
      new URL(details.requestingUrl || origin).origin === origin);
  });
  contents.on('will-navigate', event => {
    const url = new URL(event.url);
    if (url.origin !== origin) {
      event.preventDefault();
      if (url.protocol === 'https:') void shell.openExternal(url.href);
    } else if (url.searchParams.get('exit') === '1') {
      event.preventDefault();
      app.quit();
    }
  });
  contents.setWindowOpenHandler(({ url }) => {
    const link = new URL(url);
    if (link.protocol === 'https:') void shell.openExternal(link.href);
    return { action: 'deny' };
  });
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => { window = null; });
  await window.loadURL(origin);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    server?.close();
    server?.closeAllConnections();
  });
  app.whenReady().then(startGame).catch(error => {
    console.error(error);
    dialog.showErrorBox('Strand City Viewer', `Could not start the game.\n\n${error.message}`);
    app.exit(1);
  });
}
