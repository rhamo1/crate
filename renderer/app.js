/* global api */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CAT_LABEL = {
  kick: 'Kick', snare: 'Snare', clap: 'Clap', hat: 'Hi-hat', cymbal: 'Prato', tom: 'Tom', perc: 'Percussão',
  808: '808', bass: 'Baixo', vocal: 'Vocal', fx: 'FX', pad: 'Pad', keys: 'Teclas', guitar: 'Guitarra',
  strings: 'Cordas', brass: 'Sopros', synth: 'Synth', drums: 'Bateria',
};
const KEY_ORDER = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const RH = 34;

let lib = { folders: [], samples: [], marks: {}, cols: [] };
let byPath = new Map();
let view = [];
let sel = -1;
const f = { q: '', type: 'all', cats: new Set(), key: '', bmin: null, bmax: null, src: { k: 'all' }, sort: 'name', dir: 1 };

const list = $('#list');
const inner = $('#inner');

const mark = (s) => lib.marks[s.path] || { fav: false, tags: [] };
const fmtDur = (d) => (d == null ? '—' : d < 60 ? d.toFixed(d < 10 ? 2 : 1) + 's' : Math.floor(d / 60) + ':' + String(Math.round(d % 60)).padStart(2, '0'));
const baseName = (p) => p.split(/[\\/]/).filter(Boolean).pop();

function hay(s) {
  s.h = (s.name + ' ' + s.pack + ' ' + (s.cat || '') + ' ' + (CAT_LABEL[s.cat] || '') + ' ' + mark(s).tags.join(' ')).toLowerCase();
}

/* ---------- biblioteca ---------- */
function setLib(l) {
  lib = l;
  lib.cols = lib.cols || [];
  byPath = new Map(lib.samples.map((s) => [s.path, s]));
  lib.samples.forEach(hay);
  $('#empty').hidden = lib.folders.length > 0;
  buildNav();
  buildCats();
  buildKeys();
  apply();
}

function buildNav() {
  const by = (fn) => {
    const m = new Map();
    for (const s of lib.samples) {
      const k = fn(s);
      if (Array.isArray(k)) k.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
      else m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };
  const roots = by((s) => s.root);
  const packs = [...by((s) => s.pack)].sort((a, b) => a[0].localeCompare(b[0]));
  const tags = [...by((s) => mark(s).tags)].sort((a, b) => a[0].localeCompare(b[0]));
  const favs = lib.samples.filter((s) => mark(s).fav).length;
  const it = (k, v, label, count, x) =>
    `<div class="it${f.src.k === k && (f.src.v || '') === (v || '') ? ' on' : ''}" data-k="${k}" draggable="${k === 'all' ? 'false' : 'true'}" data-v="${esc(v || '')}" title="${esc(v || label)}">` +
    `<span class="n">${esc(label)}</span>${x ? `<span class="x" title="${k === 'tag' ? 'Apagar coleção' : 'Remover da biblioteca'}">✕</span>` : ''}<span class="c">${count}</span></div>`;
  let h = '<h3>Biblioteca</h3>' + it('all', '', 'Todos os samples', lib.samples.length) + it('fav', '', 'Favoritos', favs);
  h += '<h3>Pastas</h3>' + lib.folders.map((r) => it('root', r, baseName(r), roots.get(r) || 0, true)).join('');
  const tagCount = new Map(tags);
  const cols = [...new Set([...lib.cols, ...tagCount.keys()])].sort((a, b) => a.localeCompare(b));
  if (cols.length) h += '<h3>Coleções</h3>' + cols.map((t) => it('tag', t, t, tagCount.get(t) || 0, true)).join('');
  if (packs.length) h += '<h3>Packs</h3>' + packs.map(([p, c]) => it('pack', p, p, c)).join('');
  $('#nav').innerHTML = h;
}

function buildCats() {
  const m = new Map();
  for (const s of lib.samples) if (s.cat) m.set(s.cat, (m.get(s.cat) || 0) + 1);
  $('#cats').innerHTML = Object.keys(CAT_LABEL)
    .filter((c) => m.has(c))
    .map((c) => `<button class="chip${f.cats.has(c) ? ' on' : ''}" data-c="${c}">${CAT_LABEL[c]}<i>${m.get(c)}</i></button>`)
    .join('');
}

function buildKeys() {
  const have = new Set(lib.samples.map((s) => s.key).filter(Boolean));
  const opts = [];
  for (const k of KEY_ORDER) for (const sfx of ['', 'm']) if (have.has(k + sfx)) opts.push(k + sfx);
  $('#key').innerHTML = '<option value="">Tom</option>' + opts.map((k) => `<option${f.key === k ? ' selected' : ''}>${k}</option>`).join('');
}

/* ---------- filtros ---------- */
function apply(keepSel) {
  const cur = view[sel];
  const toks = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  view = lib.samples.filter((s) => {
    if (f.type !== 'all' && s.type !== f.type) return false;
    if (f.cats.size && !f.cats.has(s.cat)) return false;
    if (f.key && s.key !== f.key) return false;
    if (f.bmin != null && !(s.bpm >= f.bmin)) return false;
    if (f.bmax != null && !(s.bpm <= f.bmax)) return false;
    const k = f.src.k;
    if (k === 'fav' && !mark(s).fav) return false;
    if (k === 'root' && s.root !== f.src.v) return false;
    if (k === 'pack' && s.pack !== f.src.v) return false;
    if (k === 'tag' && !mark(s).tags.includes(f.src.v)) return false;
    for (const t of toks) if (!s.h.includes(t)) return false;
    return true;
  });
  const key = f.sort;
  view.sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x == null && y == null) return a.name.localeCompare(b.name);
    if (x == null) return 1;
    if (y == null) return -1;
    const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return (c || a.name.localeCompare(b.name, undefined, { numeric: true })) * f.dir;
  });
  sel = keepSel && cur ? view.indexOf(cur) : -1;
  if (!keepSel) list.scrollTop = 0;
  inner.style.height = view.length * RH + 'px';
  drawRows();
  document.querySelectorAll('#cols button').forEach((b) => {
    b.classList.toggle('on', b.dataset.s === f.sort);
    b.textContent = b.textContent.replace(/ [▲▼]$/, '') + (b.dataset.s === f.sort ? (f.dir > 0 ? ' ▲' : ' ▼') : '');
  });
  if (!scanning) setStatus(`${view.length.toLocaleString('pt-BR')} de ${lib.samples.length.toLocaleString('pt-BR')} samples · arraste uma linha para o Ableton`);
}

function drawRows() {
  const top = list.scrollTop;
  const a = Math.max(0, Math.floor(top / RH) - 6);
  const b = Math.min(view.length, Math.ceil((top + list.clientHeight) / RH) + 6);
  let h = '';
  for (let i = a; i < b; i++) {
    const s = view[i];
    const m = mark(s);
    h +=
      `<div class="row${i === sel ? ' on' : ''}" data-i="${i}" draggable="true" style="top:${i * RH}px">` +
      `<span class="acts"><button class="fav${m.fav ? ' on' : ''}" title="Favoritar">♥</button><button class="lay" title="Adicionar às camadas">+</button></span>` +
      `<span class="nm" title="${esc(s.path)}">${esc(s.name)}<em>.${s.ext}</em>${m.tags.map((t) => `<b>${esc(t)}</b>`).join('')}</span>` +
      `<span class="d">${esc(s.pack)}</span>` +
      `<span class="ct">${CAT_LABEL[s.cat] || '—'}</span>` +
      `<span class="d">${s.type === 'loop' ? 'Loop' : 'One-shot'}</span>` +
      `<span class="d">${s.key || '—'}</span>` +
      `<span class="d">${s.bpm || '—'}</span>` +
      `<span class="d">${fmtDur(s.dur)}</span></div>`;
  }
  inner.innerHTML = h;
}

let scanning = false;
function setStatus(t) {
  $('#status').textContent = t;
}

/* ---------- player ---------- */
let ctx = null;
let gain = null;
let node = null;
let cur = null; // { s, buf, peaks, w }
let startedAt = 0;
let offset = 0;
let playing = false;
let loopOn = false;
let token = 0;
const cache = new Map();
const wave = $('#wave');
const g = wave.getContext('2d');

function ensureCtx() {
  if (ctx) return;
  ctx = new AudioContext();
  gain = ctx.createGain();
  gain.gain.value = +$('#vol').value;
  gain.connect(ctx.destination);
}

async function loadBuf(s) {
  if (cache.has(s.path)) return cache.get(s.path);
  const u8 = await api.read(s.path);
  if (!u8) throw new Error('read');
  const buf = await ctx.decodeAudioData(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
  cache.set(s.path, buf);
  if (cache.size > 24) cache.delete(cache.keys().next().value);
  return buf;
}

function stopNode() {
  if (!node) return;
  const n = node;
  node = null;
  n.onended = null;
  try { n.stop(); } catch { /* já parado */ }
}

function pos() {
  if (!cur) return 0;
  if (!playing) return offset;
  const p = ctx.currentTime - startedAt;
  const d = cur.buf.duration;
  return loopOn ? p % d : Math.min(p, d);
}

function play() {
  if (!cur) return;
  stopNode();
  if (offset >= cur.buf.duration - 0.005) offset = 0;
  const n = (node = ctx.createBufferSource());
  n.buffer = cur.buf;
  n.loop = loopOn;
  n.connect(gain);
  n.onended = () => {
    if (node !== n) return;
    node = null;
    playing = false;
    offset = 0;
    updPlay();
    drawWave();
  };
  n.start(0, offset);
  startedAt = ctx.currentTime - offset;
  playing = true;
  updPlay();
  tick();
}

function pause() {
  if (!playing) return;
  offset = pos();
  stopNode();
  playing = false;
  updPlay();
}

function updPlay() {
  $('#play').textContent = playing ? '❚❚' : '▶';
}

function tick() {
  drawWave();
  if (playing) requestAnimationFrame(tick);
}

function peaksFor(buf, w) {
  const ch = buf.getChannelData(0);
  const out = new Float32Array(w * 2);
  const step = ch.length / w;
  for (let x = 0; x < w; x++) {
    let lo = 0;
    let hi = 0;
    const a = Math.floor(x * step);
    const b = Math.min(ch.length, Math.floor((x + 1) * step) + 1);
    const inc = Math.max(1, Math.floor((b - a) / 256));
    for (let i = a; i < b; i += inc) {
      const v = ch[i];
      if (v < lo) lo = v;
      else if (v > hi) hi = v;
    }
    out[x * 2] = lo;
    out[x * 2 + 1] = hi;
  }
  return out;
}

function drawWave() {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(10, Math.floor(wave.clientWidth * dpr));
  const h = Math.max(10, Math.floor(wave.clientHeight * dpr));
  if (wave.width !== w || wave.height !== h) {
    wave.width = w;
    wave.height = h;
  }
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#2b2825';
  g.fillRect(0, h / 2, w, 1);
  if (!cur) return;
  if (!cur.peaks || cur.w !== w) {
    cur.peaks = peaksFor(cur.buf, w);
    cur.w = w;
  }
  const px = (pos() / cur.buf.duration) * w;
  const mid = h / 2;
  for (let x = 0; x < w; x++) {
    const lo = cur.peaks[x * 2];
    const hi = cur.peaks[x * 2 + 1];
    g.fillStyle = x < px ? '#c6f24e' : '#6d665c';
    g.fillRect(x, mid - hi * mid * 0.95, 1, Math.max(1, (hi - lo) * mid * 0.95));
  }
  g.fillStyle = '#ffffff';
  g.fillRect(Math.min(w - 1, px), 0, Math.max(1, dpr), h);
}

function showInfo(s) {
  const m = s ? mark(s) : null;
  $('#pname').textContent = s ? s.name : 'Nenhum sample selecionado';
  $('#pmeta').textContent = s
    ? [s.pack, CAT_LABEL[s.cat], s.key, s.bpm ? s.bpm + ' BPM' : null, fmtDur(s.dur)].filter(Boolean).join(' · ')
    : '';
  $('#favb').classList.toggle('on', !!(m && m.fav));
  $('#tags').innerHTML = m ? m.tags.map((t) => `<span class="tag" data-t="${esc(t)}" title="Clique para remover">${esc(t)} ×</span>`).join('') : '';
}

async function select(i, autoplay = true) {
  if (i < 0 || i >= view.length) return;
  sel = i;
  const s = view[i];
  ensureCtx();
  if (ctx.state === 'suspended') ctx.resume();
  const t = ++token;
  stopNode();
  playing = false;
  offset = 0;
  updPlay();
  showInfo(s);
  const y = i * RH;
  if (y < list.scrollTop) list.scrollTop = y;
  else if (y + RH > list.scrollTop + list.clientHeight) list.scrollTop = y + RH - list.clientHeight;
  drawRows();
  try {
    const buf = await loadBuf(s);
    if (t !== token) return;
    cur = { s, buf, peaks: null, w: 0 };
    if (s.dur == null) {
      s.dur = buf.duration;
      api.setDur(s.path, buf.duration);
      showInfo(s);
      drawRows();
    }
    if (autoplay) play();
    drawWave();
  } catch {
    if (t !== token) return;
    cur = null;
    drawWave();
    $('#pmeta').textContent = 'Não consegui abrir este arquivo (formato não suportado ou arquivo ausente).';
  }
}

function setMark(s, m) {
  if (m.fav || m.tags.length) lib.marks[s.path] = m;
  else delete lib.marks[s.path];
  api.setMark(s.path, m);
  hay(s);
  buildNav();
  if (view[sel] === s) showInfo(s);
  drawRows();
}

function toggleFav(s) {
  const m = mark(s);
  setMark(s, { fav: !m.fav, tags: m.tags });
}

/* ---------- camadas: empilhar samples e exportar a mistura ---------- */
const layers = []; // { s, buf, gain }
const MAX_LAYERS = 8;

async function addLayer(s) {
  if (layers.some((l) => l.s.path === s.path)) return;
  if (layers.length >= MAX_LAYERS) { setStatus(`Máximo de ${MAX_LAYERS} camadas.`); return; }
  ensureCtx();
  try {
    const buf = await loadBuf(s);
    layers.push({ s, buf, gain: 1 });
    drawStack();
  } catch {
    setStatus(`Não consegui abrir "${s.name}" para usar como camada.`);
  }
}

function drawStack() {
  $('#stack').hidden = !layers.length;
  $('#stackItems').innerHTML = layers
    .map((l, i) =>
      `<div class="ly" data-i="${i}"><span class="n" title="${esc(l.s.path)}">${esc(l.s.name)}</span>` +
      `<input type="range" min="0" max="1.5" step="0.01" value="${l.gain}" title="Volume desta camada">` +
      `<button class="x" title="Remover camada">✕</button></div>`)
    .join('');
  drawRows();
}

// Soma as camadas (todas já estão na taxa de amostragem do contexto) e evita clipping.
function mixLayers() {
  const len = Math.max(...layers.map((l) => l.buf.length));
  const out = ctx.createBuffer(2, len, ctx.sampleRate);
  let peak = 0;
  for (let c = 0; c < 2; c++) {
    const o = out.getChannelData(c);
    for (const l of layers) {
      const d = l.buf.getChannelData(Math.min(c, l.buf.numberOfChannels - 1));
      const gn = l.gain;
      for (let i = 0; i < d.length; i++) o[i] += d[i] * gn;
    }
    for (let i = 0; i < len; i++) {
      const a = o[i] < 0 ? -o[i] : o[i];
      if (a > peak) peak = a;
    }
  }
  if (peak > 0.98) {
    const k = 0.98 / peak;
    for (let c = 0; c < 2; c++) {
      const o = out.getChannelData(c);
      for (let i = 0; i < len; i++) o[i] *= k;
    }
  }
  return out;
}

function wav24(buf) {
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const bytes = new Uint8Array(44 + n * ch * 3);
  const v = new DataView(bytes.buffer);
  const str = (p, t) => { for (let i = 0; i < t.length; i++) bytes[p + i] = t.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 3, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 3, true);
  v.setUint16(32, ch * 3, true); v.setUint16(34, 24, true);
  str(36, 'data'); v.setUint32(40, n * ch * 3, true);
  const data = [];
  for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
  let p = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = data[c][i];
      let q = Math.round((x > 1 ? 1 : x < -1 ? -1 : x) * 8388607);
      if (q < 0) q += 16777216;
      bytes[p++] = q & 255; bytes[p++] = (q >> 8) & 255; bytes[p++] = (q >> 16) & 255;
    }
  }
  return bytes;
}

function playMix() {
  if (!layers.length) return;
  ensureCtx();
  if (ctx.state === 'suspended') ctx.resume();
  token++;
  stopNode();
  playing = false;
  offset = 0;
  cur = { s: null, buf: mixLayers(), peaks: null, w: 0 };
  $('#pname').textContent = `Mistura de ${layers.length} camada${layers.length > 1 ? 's' : ''}`;
  $('#pmeta').textContent = layers.map((l) => l.s.name).join(' + ');
  play();
}

async function saveMix() {
  if (!layers.length) return;
  const mix = mixLayers();
  const name = layers.map((l) => l.s.name).join(' + ').slice(0, 90);
  setStatus('Salvando a mistura…');
  const res = await api.saveLayer(name, wav24(mix), layers[0].s.path);
  if (!res) { apply(true); return; }
  setLib(res.state);
  setStatus(`Mistura salva em ${res.path}`);
}

$('#stackItems').addEventListener('input', (e) => {
  const el = e.target.closest('.ly');
  if (el) layers[+el.dataset.i].gain = +e.target.value;
});
$('#stackItems').addEventListener('click', (e) => {
  const el = e.target.closest('.ly');
  if (el && e.target.closest('.x')) { layers.splice(+el.dataset.i, 1); drawStack(); }
});
$('#mixPlay').addEventListener('click', playMix);
$('#mixSave').addEventListener('click', saveMix);
$('#mixClear').addEventListener('click', () => { layers.length = 0; drawStack(); });
$('#layb').addEventListener('click', () => { if (view[sel]) addLayer(view[sel]); });

/* ---------- eventos ---------- */
list.addEventListener('scroll', drawRows);
window.addEventListener('resize', () => { drawRows(); drawWave(); });

inner.addEventListener('click', (e) => {
  const r = e.target.closest('.row');
  if (!r) return;
  const i = +r.dataset.i;
  if (e.target.closest('.fav')) toggleFav(view[i]);
  else if (e.target.closest('.lay')) addLayer(view[i]);
  else select(i);
});
inner.addEventListener('contextmenu', (e) => {
  const r = e.target.closest('.row');
  if (r) api.reveal(view[+r.dataset.i].path);
});
/* soltar pastas na janela para adicionar à biblioteca */
let selfDrag = false; // arraste que saiu do próprio Crate (linha indo para a DAW)
let dragDepth = 0;
const hasFiles = (e) => !selfDrag && e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('mousemove', (e) => { if (!e.buttons) selfDrag = false; });
window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; $('#drop').hidden = false; } });
window.addEventListener('dragleave', () => { if (dragDepth > 0 && --dragDepth === 0) $('#drop').hidden = true; });
const colAt = (e) => (e.target && e.target.closest ? e.target.closest('#nav .it[data-k="tag"]') : null);
const clearHot = (keep) => document.querySelectorAll('#nav .it.hot').forEach((x) => x !== keep && x.classList.remove('hot'));
window.addEventListener('dragover', (e) => {
  const it = colAt(e);
  clearHot(it);
  if (it) { it.classList.add('hot'); e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
  else if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
});

function addToCol(name, paths) {
  let n = 0;
  for (const p of paths) {
    const s = byPath.get(p);
    if (!s) continue;
    const m = mark(s);
    if (m.tags.includes(name)) continue;
    const nm = { fav: m.fav, tags: [...m.tags, name] };
    lib.marks[s.path] = nm;
    api.setMark(s.path, nm);
    hay(s);
    n++;
  }
  buildNav();
  if (view[sel]) showInfo(view[sel]);
  drawRows();
  setStatus(n ? `${n} sample${n > 1 ? 's' : ''} adicionado${n > 1 ? 's' : ''} à coleção "${name}".` : `Nada novo para adicionar à coleção "${name}".`);
}
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#drop').hidden = true;
  const col = colAt(e);
  clearHot();
  const paths = [...e.dataTransfer.files].map((x) => api.pathFor(x)).filter(Boolean);
  if (col) { selfDrag = false; addToCol(col.dataset.v, paths); return; }
  if (selfDrag) { selfDrag = false; return; }
  if (!paths.length) return;
  const before = lib.folders.length;
  setLib(await api.addPaths(paths));
  const added = lib.folders.length - before;
  setStatus(added ? `${added} pasta${added > 1 ? 's' : ''} adicionada${added > 1 ? 's' : ''} à biblioteca.` : 'Nada adicionado: solte uma pasta (não arquivos soltos) que ainda não esteja na biblioteca.');
});

inner.addEventListener('dragstart', (e) => {
  const r = e.target.closest('.row');
  e.preventDefault();
  selfDrag = true;
  if (r) api.drag(view[+r.dataset.i].path);
});

$('#q').addEventListener('input', (e) => { f.q = e.target.value; apply(); });
$('#type').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  f.type = b.dataset.v;
  document.querySelectorAll('#type button').forEach((x) => x.classList.toggle('on', x === b));
  apply();
});
$('#key').addEventListener('change', (e) => { f.key = e.target.value; apply(); });
const num = (v) => (v === '' || isNaN(+v) ? null : +v);
$('#bmin').addEventListener('input', (e) => { f.bmin = num(e.target.value); apply(); });
$('#bmax').addEventListener('input', (e) => { f.bmax = num(e.target.value); apply(); });
$('#cats').addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  const c = b.dataset.c;
  if (f.cats.has(c)) f.cats.delete(c);
  else f.cats.add(c);
  b.classList.toggle('on');
  apply();
});
$('#clear').addEventListener('click', () => {
  Object.assign(f, { q: '', type: 'all', key: '', bmin: null, bmax: null, src: { k: 'all' } });
  f.cats.clear();
  $('#q').value = $('#bmin').value = $('#bmax').value = '';
  document.querySelectorAll('#type button').forEach((x) => x.classList.toggle('on', x.dataset.v === 'all'));
  buildNav(); buildCats(); buildKeys(); apply();
});
$('#cols').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (f.sort === b.dataset.s) f.dir = -f.dir;
  else { f.sort = b.dataset.s; f.dir = 1; }
  apply(true);
});

$('#nav').addEventListener('click', async (e) => {
  const it = e.target.closest('.it');
  if (!it) return;
  if (e.target.closest('.x') && it.dataset.k === 'tag') {
    const name = it.dataset.v;
    if (confirm(`Apagar a coleção "${name}"?\nOs samples continuam na biblioteca e no disco.`)) {
      if (f.src.k === 'tag' && f.src.v === name) f.src = { k: 'all' };
      setLib(await api.removeCol(name));
    }
    return;
  }
  if (e.target.closest('.x')) {
    if (confirm(`Remover "${baseName(it.dataset.v)}" da biblioteca?\nOs arquivos continuam no disco; só saem do índice.`)) {
      if (f.src.k === 'root' && f.src.v === it.dataset.v) f.src = { k: 'all' };
      setLib(await api.removeFolder(it.dataset.v));
    }
    return;
  }
  f.src = { k: it.dataset.k, v: it.dataset.v };
  buildNav();
  apply();
});

// Arrastar uma pasta, um pack ou uma coleção inteira para a DAW.
function dragTargets(k, v) {
  if (k === 'root') return [v];
  if (k === 'pack') {
    const out = new Set();
    for (const s of lib.samples) {
      if (s.pack !== v) continue;
      const sep = s.path.includes('\\') ? '\\' : '/';
      const dir = s.root.replace(/[\\/]+$/, '') + sep + v;
      out.add(s.path.startsWith(dir + sep) ? dir : s.path);
    }
    return [...out];
  }
  if (k === 'fav') return lib.samples.filter((s) => mark(s).fav).map((s) => s.path);
  if (k === 'tag') return lib.samples.filter((s) => mark(s).tags.includes(v)).map((s) => s.path);
  return [];
}
$('#nav').addEventListener('dragstart', (e) => {
  const it = e.target.closest('.it');
  e.preventDefault();
  if (!it) return;
  const list = dragTargets(it.dataset.k, it.dataset.v);
  if (!list.length) return;
  selfDrag = true;
  if (list.length > 500) setStatus('Só os 500 primeiros itens foram arrastados.');
  api.dragMany(list);
});

$('#newcol').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  const t = e.target.value.trim().toLowerCase();
  if (!t) return;
  lib.cols = await api.addCol(t);
  e.target.value = '';
  e.target.blur();
  buildNav();
  setStatus(`Coleção "${t}" criada. Arraste samples para ela na barra lateral.`);
});

async function addFolder() {
  setLib(await api.addFolder());
}
$('#add').addEventListener('click', addFolder);
$('#add2').addEventListener('click', addFolder);
$('#rescan').addEventListener('click', async () => setLib(await api.rescan()));

$('#play').addEventListener('click', () => {
  if (!cur) { if (view.length) select(Math.max(0, sel)); return; }
  if (playing) pause(); else play();
});
$('#loop').addEventListener('click', toggleLoop);
function toggleLoop() {
  loopOn = !loopOn;
  $('#loop').classList.toggle('on', loopOn);
  if (playing) { offset = pos(); play(); }
}
$('#vol').addEventListener('input', (e) => { if (gain) gain.gain.value = +e.target.value; });
$('#favb').addEventListener('click', () => { if (view[sel]) toggleFav(view[sel]); });
$('#reveal').addEventListener('click', () => { if (view[sel]) api.reveal(view[sel].path); });
wave.addEventListener('click', (e) => {
  if (!cur) return;
  const r = wave.getBoundingClientRect();
  offset = Math.max(0, Math.min(0.999, (e.clientX - r.left) / r.width)) * cur.buf.duration;
  play();
});
$('#tagin').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const s = view[sel];
  const t = e.target.value.trim().toLowerCase();
  if (!s || !t) return;
  const m = mark(s);
  if (!m.tags.includes(t)) setMark(s, { fav: m.fav, tags: [...m.tags, t] });
  e.target.value = '';
});
$('#tags').addEventListener('click', (e) => {
  const el = e.target.closest('.tag');
  const s = view[sel];
  if (!el || !s) return;
  const m = mark(s);
  setMark(s, { fav: m.fav, tags: m.tags.filter((t) => t !== el.dataset.t) });
});

window.addEventListener('keydown', (e) => {
  if (!$('#news').hidden) { if (e.key === 'Escape' || e.key === 'Enter') closeNews(); return; }
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range';
  if (typing) {
    if (e.key === 'Escape') document.activeElement.blur();
    return;
  }
  if (e.key === 'ArrowDown') { e.preventDefault(); select(Math.min(view.length - 1, sel + 1)); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); select(Math.max(0, sel - 1)); }
  else if (e.key === ' ') { e.preventDefault(); $('#play').click(); }
  else if (e.key === 'f' || e.key === 'F') { if (view[sel]) toggleFav(view[sel]); }
  else if (e.key === 'l' || e.key === 'L') toggleLoop();
  else if (e.key === 'm' || e.key === 'M') { if (view[sel]) addLayer(view[sel]); }
  else if (e.key === '/') { e.preventDefault(); $('#q').focus(); }
});

api.onProgress((p) => {
  scanning = !!p;
  if (!p) return;
  setStatus(p.phase === 'list' ? `Procurando arquivos em ${p.name}…` : `Indexando ${p.name}: ${p.done.toLocaleString('pt-BR')} de ${p.total.toLocaleString('pt-BR')}`);
});
api.onChanged(async () => setLib(await api.getLib()));

function showUpdate(s) {
  if (!s) return;
  const txt = { downloading: `Baixando a versão ${s.version}…`, ready: `Versão ${s.version} pronta para instalar.`, manual: `Saiu a versão ${s.version} do Crate.` }[s.status];
  const btn = { ready: 'Reiniciar e atualizar', manual: 'Baixar' }[s.status];
  if (!txt) return;
  $('#upd').hidden = false;
  $('#updText').textContent = txt;
  $('#updBtn').hidden = !btn;
  $('#updBtn').textContent = btn || '';
}
$('#updBtn').addEventListener('click', () => api.updateAct());
api.onUpdate(showUpdate);
api.getUpdate().then(showUpdate);

/* ---------- novidades (changelog) ---------- */
let appInfo = null;
const verNum = (v) => String(v).replace(/^v/, '').split('.').map(Number);
const verGt = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
function openNews(entries) {
  $('#newsBody').innerHTML = entries
    .map((v) =>
      `<h3>Versão ${esc(v.version)}<span>${esc(v.date.split('-').reverse().join('/'))}</span></h3><ul>` +
      v.items.map(([k, t]) => `<li><i class="${k === 'corrigido' ? 'fix' : ''}">${esc(k)}</i><span>${esc(t)}</span></li>`).join('') + '</ul>')
    .join('');
  $('#news').hidden = false;
}
function closeNews() {
  $('#news').hidden = true;
  if (appInfo && appInfo.seen !== appInfo.version) { appInfo.seen = appInfo.version; api.markSeen(); }
}
$('#newsX').addEventListener('click', closeNews);
$('#newsOk').addEventListener('click', closeNews);
$('#news').addEventListener('click', (e) => { if (e.target.id === 'news') closeNews(); });
$('#ver').addEventListener('click', () => { if (appInfo) openNews(appInfo.changelog); });
api.appInfo().then((info) => {
  appInfo = info;
  $('#ver').textContent = `v${info.version} · novidades`;
  if (info.seen === info.version) return;
  // Depois de atualizar: tudo o que é mais novo que a última versão vista. Na primeira abertura: só a versão atual.
  const fresh = info.changelog.filter((v) => (info.seen ? verGt(v.version, info.seen) : v.version === info.version));
  if (fresh.length) openNews(fresh);
  else api.markSeen();
});

api.getLib().then(setLib);
drawWave();
