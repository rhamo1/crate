// Atualizações. Versão instalada: baixa e instala sozinha (electron-updater).
// Versão portátil: só avisa que existe versão nova e abre a página de download.
const { app, ipcMain, shell, net } = require('electron');

const REPO = 'rhamo1/crate';
const RELEASES = `https://github.com/${REPO}/releases/latest`;

function newer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

function setupUpdates(getWin) {
  let last = null;
  const send = (s) => {
    last = s;
    const w = getWin();
    if (w && !w.isDestroyed()) w.webContents.send('update:state', s);
  };
  ipcMain.handle('update:get', () => last);

  if (!app.isPackaged) return;

  // Fora do Windows (e no portátil) não há instalação automática: só o aviso.
  if (process.env.PORTABLE_EXECUTABLE_FILE || process.platform !== 'win32') {
    ipcMain.handle('update:act', () => shell.openExternal(RELEASES));
    net
      .fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && j.tag_name && newer(j.tag_name, app.getVersion())) {
          send({ status: 'manual', version: String(j.tag_name).replace(/^v/, '') });
        }
      })
      .catch(() => {});
    return;
  }

  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (i) => send({ status: 'downloading', version: i.version }));
  autoUpdater.on('update-downloaded', (i) => send({ status: 'ready', version: i.version }));
  autoUpdater.on('error', () => {});
  ipcMain.handle('update:act', () => {
    if (last && last.status === 'ready') autoUpdater.quitAndInstall(true, true);
  });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 4 * 60 * 60 * 1000);
}

module.exports = { setupUpdates, newer };
