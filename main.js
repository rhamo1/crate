const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage, Menu } = require('electron');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { scanFolder } = require('./scanner');
const { setupUpdates } = require('./updater');
const VERSION = require('./package.json').version;

// Empacotado: pasta de dados do usuário. Rodando do código: pasta "data" ao lado do app.
const DATA_DIR = process.env.CRATE_DATA || (app.isPackaged ? app.getPath('userData') : path.join(__dirname, 'data'));
const LIB_FILE = path.join(DATA_DIR, 'library.json');
const MAX_READ = 200 * 1024 * 1024;

let win = null;
let state = { folders: [], samples: [], marks: {}, cols: [], seen: null };
let known = new Set();
let saveTimer = null;
let busy = false;

function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(LIB_FILE, 'utf8'));
    state = { folders: s.folders || [], samples: s.samples || [], marks: s.marks || {}, cols: s.cols || [], seen: s.seen || null };
  } catch {
    /* primeira execução */
  }
  known = new Set(state.samples.map((s) => s.path));
}

async function saveNow() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  const tmp = LIB_FILE + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(state));
  await fsp.rename(tmp, LIB_FILE);
}

function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveNow().catch(() => {}), 800);
}

function progress(p) {
  if (win && !win.isDestroyed()) win.webContents.send('scan:progress', p);
}

async function scanRoots(roots) {
  const prev = new Map(state.samples.map((s) => [s.path, s]));
  for (const root of roots) {
    const name = path.basename(root);
    if (!fs.existsSync(root)) continue; // pasta offline: mantém o que já estava indexado
    const found = await scanFolder(root, prev, (p) => progress({ ...p, name }));
    const seen = new Set();
    const others = state.samples.filter((s) => s.root !== root);
    for (const s of others) seen.add(s.path);
    state.samples = others.concat(found.filter((s) => !seen.has(s.path)));
  }
  known = new Set(state.samples.map((s) => s.path));
  await saveNow();
  progress(null);
}

async function guarded(fn) {
  if (busy) return state;
  busy = true;
  try {
    await fn();
  } finally {
    busy = false;
  }
  return state;
}

function dragIcon() {
  const n = 32;
  const buf = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const bar = [10, 20, 14, 26, 8, 18][Math.floor(x / 5.4)] || 0;
      const on = x % 5 < 3 && Math.abs(y - n / 2) < bar / 2;
      buf[i] = on ? 0x4e : 0x1c; // B
      buf[i + 1] = on ? 0xf2 : 0x1a; // G
      buf[i + 2] = on ? 0xc6 : 0x18; // R
      buf[i + 3] = 0xff;
    }
  }
  return nativeImage.createFromBitmap(buf, { width: n, height: n });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 560,
    backgroundColor: '#141312',
    title: 'Samples',
    icon: path.join(__dirname, 'renderer', 'logo.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  loadState();
  const icon = dragIcon();

  ipcMain.handle('lib:get', () => state);

  // Novidades: o pop-up aparece quando a versão aberta é diferente da última vista.
  ipcMain.handle('app:info', () => {
    let changelog = [];
    try { changelog = JSON.parse(fs.readFileSync(path.join(__dirname, 'changelog.json'), 'utf8')); } catch { /* sem changelog */ }
    return { version: VERSION, seen: state.seen, changelog };
  });
  ipcMain.handle('app:seen', () => {
    state.seen = VERSION;
    saveSoon();
  });

  ipcMain.handle('lib:addFolder', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Escolha as pastas de samples',
      properties: ['openDirectory', 'multiSelections'],
    });
    if (r.canceled || !r.filePaths.length) return state;
    return guarded(async () => {
      const fresh = r.filePaths.filter((p) => !state.folders.includes(p));
      state.folders.push(...fresh);
      await scanRoots(fresh);
    });
  });

  // Pastas soltas na janela. Ignora arquivos soltos e pastas que já estão dentro da biblioteca.
  ipcMain.handle('lib:addPaths', (e, paths) =>
    guarded(async () => {
      const fresh = [];
      for (const raw of Array.isArray(paths) ? paths : []) {
        const p = path.resolve(String(raw));
        try {
          if (!(await fsp.stat(p)).isDirectory()) continue;
        } catch {
          continue;
        }
        const inside = state.folders.concat(fresh).some((f) => p === path.resolve(f) || p.startsWith(path.resolve(f) + path.sep));
        if (!inside) fresh.push(p);
      }
      if (!fresh.length) return;
      state.folders.push(...fresh);
      await scanRoots(fresh);
    })
  );

  ipcMain.handle('lib:removeFolder', (e, root) =>
    guarded(async () => {
      state.folders = state.folders.filter((f) => f !== root);
      state.samples = state.samples.filter((s) => s.root !== root);
      known = new Set(state.samples.map((s) => s.path));
      await saveNow();
    })
  );

  ipcMain.handle('lib:rescan', () => guarded(() => scanRoots(state.folders)));

  ipcMain.handle('mark:set', (e, p, mark) => {
    if (!known.has(p)) return;
    if (mark && (mark.fav || (mark.tags && mark.tags.length))) {
      state.marks[p] = { fav: !!mark.fav, tags: (mark.tags || []).map(String).slice(0, 30) };
    } else delete state.marks[p];
    saveSoon();
  });

  ipcMain.handle('dur:set', (e, p, dur) => {
    if (!known.has(p) || !(dur > 0)) return;
    const s = state.samples.find((x) => x.path === p);
    if (s && s.dur == null) {
      s.dur = Math.round(dur * 1000) / 1000;
      saveSoon();
    }
  });

  ipcMain.handle('file:read', async (e, p) => {
    if (!known.has(p)) return null;
    try {
      const st = await fsp.stat(p);
      if (st.size > MAX_READ) return null;
      return await fsp.readFile(p);
    } catch {
      return null;
    }
  });

  ipcMain.handle('file:reveal', (e, p) => {
    if (known.has(p)) shell.showItemInFolder(p);
  });

  // Salva a mistura de camadas como um WAV novo. É o único ponto em que o app grava áudio.
  ipcMain.handle('layer:save', async (e, name, bytes, firstPath) => {
    const src = state.samples.find((s) => s.path === firstPath);
    if (!src || !bytes || !bytes.length) return null;
    const dir = path.join(src.root, 'Crate Layers');
    let made = false;
    if (!fs.existsSync(dir)) {
      try { await fsp.mkdir(dir); made = true; } catch { /* sem permissão: usa a raiz */ }
    }
    const safe = String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().slice(0, 100) || 'layer';
    const r = await dialog.showSaveDialog(win, {
      title: 'Salvar sample mesclado',
      defaultPath: path.join(fs.existsSync(dir) ? dir : src.root, safe + '.wav'),
      filters: [{ name: 'WAV', extensions: ['wav'] }],
    });
    if (r.canceled || !r.filePath) {
      if (made) await fsp.rmdir(dir).catch(() => {});
      return null;
    }
    await fsp.writeFile(r.filePath, Buffer.from(bytes));
    if (made && path.dirname(r.filePath) !== dir) await fsp.rmdir(dir).catch(() => {});
    const saved = path.resolve(r.filePath);
    const root = state.folders.find((f) => saved.startsWith(path.resolve(f) + path.sep));
    if (root && !busy) {
      busy = true;
      try { await scanRoots([root]); } finally { busy = false; }
    }
    return { path: r.filePath, state };
  });

  // Coleções: "pastas" virtuais. Não mexem nos arquivos; a participação fica nas tags de cada sample.
  ipcMain.handle('cols:add', (e, name) => {
    const n = String(name || '').trim().toLowerCase().slice(0, 24);
    if (n && !state.cols.includes(n)) {
      state.cols.push(n);
      saveSoon();
    }
    return state.cols;
  });

  ipcMain.handle('cols:remove', (e, name) => {
    state.cols = state.cols.filter((c) => c !== name);
    for (const p of Object.keys(state.marks)) {
      const m = state.marks[p];
      m.tags = (m.tags || []).filter((t) => t !== name);
      if (!m.fav && !m.tags.length) delete state.marks[p];
    }
    saveSoon();
    return state;
  });

  // Arrasta vários itens de uma vez (pack, pasta, coleção) para fora do app.
  ipcMain.on('drag:many', (e, paths) => {
    const roots = state.folders.map((f) => path.resolve(f));
    const ok = [];
    for (const raw of Array.isArray(paths) ? paths.slice(0, 500) : []) {
      const p = String(raw);
      if (known.has(p)) {
        if (fs.existsSync(p)) ok.push(p);
        continue;
      }
      const r = path.resolve(p);
      const inLib = roots.some((f) => r === f || r.startsWith(f + path.sep));
      try {
        if (inLib && fs.statSync(r).isDirectory()) ok.push(r);
      } catch { /* não existe */ }
    }
    if (ok.length) e.sender.startDrag({ file: ok[0], files: ok, icon });
  });

  ipcMain.on('drag', (e, p) => {
    if (known.has(p) && fs.existsSync(p)) e.sender.startDrag({ file: p, icon });
  });

  createWindow();
  setupUpdates(() => win);

  // Uso em testes: CRATE_ADD="C:\pasta" adiciona a pasta ao abrir.
  const extra = process.env.CRATE_ADD && path.resolve(process.env.CRATE_ADD);
  if (extra && !state.folders.includes(extra)) {
    state.folders.push(extra);
    await scanRoots([extra]);
    win.webContents.send('lib:changed');
  }
});

app.on('window-all-closed', async () => {
  clearTimeout(saveTimer);
  await saveNow().catch(() => {});
  app.quit();
});
