// Indexador: percorre pastas, lê metadados e deduz BPM, tom, tipo e categoria.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const EXTS = new Set(['.wav', '.aif', '.aiff', '.mp3', '.flac', '.ogg', '.m4a']);

// Ordem = prioridade. Cada palavra casa como "token" (sem letras grudadas), com plural opcional.
const CATS = [
  ['kick', ['kick', 'kik', 'bd', 'bassdrum']],
  ['snare', ['snare', 'snr', 'sd', 'rim', 'rimshot']],
  ['clap', ['clap', 'snap']],
  ['hat', ['hat', 'hh', 'hihat', 'openhat', 'closedhat', 'ohh', 'chh']],
  ['cymbal', ['crash', 'ride', 'cymbal', 'cym']],
  ['tom', ['tom']],
  ['perc', ['perc', 'percussion', 'shaker', 'conga', 'bongo', 'tamb', 'tambourine', 'clave', 'cowbell', 'triangle']],
  ['808', ['808']],
  ['bass', ['bass', 'sub', 'reese']],
  ['vocal', ['vocal', 'vox', 'acapella', 'chant', 'adlib', 'voice']],
  ['fx', ['fx', 'sfx', 'riser', 'sweep', 'impact', 'downlifter', 'uplifter', 'noise', 'foley', 'atmos', 'atmosphere', 'texture', 'ambience', 'ambient', 'whoosh']],
  ['pad', ['pad']],
  ['keys', ['piano', 'keys', 'rhodes', 'organ', 'epiano']],
  ['guitar', ['guitar', 'gtr']],
  ['strings', ['string', 'violin', 'cello', 'orchestra', 'orchestral']],
  ['brass', ['brass', 'horn', 'trumpet', 'sax', 'trombone', 'flute']],
  ['synth', ['synth', 'lead', 'pluck', 'arp', 'stab', 'chord', 'melody', 'melodic']],
  ['drums', ['drum', 'break', 'breakbeat', 'top', 'beat', 'groove']],
].map(([cat, words]) => [
  cat,
  new RegExp('(?<![a-z0-9])(?:' + words.join('|') + ')s?(?![a-z])', 'i'),
]);

const FLAT = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E' };

const unCamel = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

function parseBpm(s) {
  const m = s.match(/(?<![0-9])(\d{2,3})\s*bpm/i) || s.match(/bpm\s*[_-]?(\d{2,3})(?![0-9])/i);
  if (m) {
    const v = +m[1];
    if (v >= 40 && v <= 260) return v;
  }
  for (const t of s.split(/[\s_\-.()[\]]+/)) {
    if (/^\d{2,3}$/.test(t)) {
      const v = +t;
      if (v >= 70 && v <= 190) return v;
    }
  }
  return null;
}

function parseKey(s, allowBare) {
  const re = /(?:^|[\s_\-([.])([A-G])([#b]?)(maj(?:or)?|min(?:or)?|m)?(?=$|[\s_\-)\].])/gi;
  let best = null;
  for (const m of s.matchAll(re)) {
    if (m[1] !== m[1].toUpperCase()) continue; // a nota precisa estar em maiúscula
    if (m[2] === 'B') continue;
    let mode = null;
    if (m[3]) mode = m[3] === 'M' || /^maj/i.test(m[3]) ? 'maj' : 'min';
    if (!mode && !m[2] && !allowBare) continue;
    let root = m[1] + m[2];
    root = FLAT[root] || root;
    const key = root + (mode === 'min' ? 'm' : '');
    if (mode) return key;
    if (!best) best = key;
  }
  return best;
}

function parseCat(name, relDir) {
  const n = unCamel(name);
  for (const [cat, re] of CATS) if (re.test(n)) return cat;
  const segs = relDir ? relDir.split(/[\\/]+/).reverse() : [];
  for (const seg of segs) {
    const sg = unCamel(seg);
    for (const [cat, re] of CATS) if (re.test(sg)) return cat;
  }
  return null;
}

async function wavDuration(fh, size) {
  const b = Buffer.alloc(12);
  await fh.read(b, 0, 12, 0);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') return null;
  let pos = 12;
  let byteRate = 0;
  const h = Buffer.alloc(8);
  for (let i = 0; i < 64 && pos + 8 <= size; i++) {
    const { bytesRead } = await fh.read(h, 0, 8, pos);
    if (bytesRead < 8) break;
    const id = h.toString('ascii', 0, 4);
    const len = h.readUInt32LE(4);
    if (id === 'fmt ') {
      const f = Buffer.alloc(16);
      await fh.read(f, 0, 16, pos + 8);
      byteRate = f.readUInt32LE(8);
    } else if (id === 'data') {
      if (!byteRate) return null;
      return Math.min(len, size - pos - 8) / byteRate;
    }
    pos += 8 + len + (len % 2);
  }
  return null;
}

async function aiffDuration(fh, size) {
  const b = Buffer.alloc(12);
  await fh.read(b, 0, 12, 0);
  if (b.toString('ascii', 0, 4) !== 'FORM') return null;
  let pos = 12;
  const h = Buffer.alloc(8);
  for (let i = 0; i < 64 && pos + 8 <= size; i++) {
    const { bytesRead } = await fh.read(h, 0, 8, pos);
    if (bytesRead < 8) break;
    const id = h.toString('ascii', 0, 4);
    const len = h.readUInt32BE(4);
    if (id === 'COMM') {
      const c = Buffer.alloc(18);
      await fh.read(c, 0, 18, pos + 8);
      const frames = c.readUInt32BE(2);
      const exp = (((c[8] & 0x7f) << 8) | c[9]) - 16383;
      const mant = c.readUInt32BE(10) * 4294967296 + c.readUInt32BE(14);
      const rate = mant * Math.pow(2, exp - 63);
      return rate > 0 ? frames / rate : null;
    }
    pos += 8 + len + (len % 2);
  }
  return null;
}

async function readDuration(file, ext, size) {
  if (ext !== '.wav' && ext !== '.aif' && ext !== '.aiff') return null;
  let fh;
  try {
    fh = await fsp.open(file, 'r');
    const d = ext === '.wav' ? await wavDuration(fh, size) : await aiffDuration(fh, size);
    return d != null && isFinite(d) && d > 0 ? Math.round(d * 1000) / 1000 : null;
  } catch {
    return null;
  } finally {
    if (fh) await fh.close().catch(() => {});
  }
}

function describe(root, file, size, mtime, dur) {
  const ext = path.extname(file).toLowerCase();
  const name = path.basename(file, path.extname(file));
  const rel = path.relative(root, file);
  const relDir = path.dirname(rel) === '.' ? '' : path.dirname(rel);
  const segs = relDir ? relDir.split(/[\\/]+/) : [];
  const bpm = parseBpm(name);
  const hasLoopWord = /(?<![a-z])loops?(?![a-z])/i.test(unCamel(name)) || segs.some((s) => /(?<![a-z])loops?(?![a-z])/i.test(unCamel(s)));
  const hasShotWord = /one[\s_-]?shots?/i.test(name) || segs.some((s) => /one[\s_-]?shots?/i.test(s));
  let type;
  if (hasShotWord) type = 'oneshot';
  else if (hasLoopWord || bpm) type = 'loop';
  else type = dur != null && dur > 6 ? 'loop' : 'oneshot';
  return {
    path: file,
    name,
    ext: ext.slice(1),
    size,
    mtime,
    dur,
    bpm: type === 'loop' ? bpm : null,
    key: parseKey(name, !!bpm),
    type,
    cat: parseCat(name, relDir),
    pack: segs.length ? segs[0] : path.basename(root),
    root,
  };
}

async function walk(dir, out) {
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!e.name.startsWith('.') && e.name !== '$RECYCLE.BIN') await walk(p, out);
    } else if (e.isFile() && EXTS.has(path.extname(e.name).toLowerCase()) && !e.name.startsWith('._')) {
      out.push(p);
    }
  }
}

// prev: Map(path -> sample) para reaproveitar o que não mudou.
async function scanFolder(root, prev, onProgress) {
  const files = [];
  onProgress && onProgress({ phase: 'list', done: 0, total: 0 });
  await walk(root, files);
  const out = new Array(files.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const file = files[i];
      try {
        const st = await fsp.stat(file);
        const old = prev && prev.get(file);
        if (old && old.size === st.size && old.mtime === st.mtimeMs && old.root === root) {
          out[i] = old;
        } else {
          const ext = path.extname(file).toLowerCase();
          const dur = await readDuration(file, ext, st.size);
          out[i] = describe(root, file, st.size, st.mtimeMs, dur);
        }
      } catch {
        out[i] = null;
      }
      done++;
      if (onProgress && done % 200 === 0) onProgress({ phase: 'read', done, total: files.length });
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  onProgress && onProgress({ phase: 'read', done, total: files.length });
  return out.filter(Boolean);
}

module.exports = { scanFolder, describe, parseBpm, parseKey, parseCat };
