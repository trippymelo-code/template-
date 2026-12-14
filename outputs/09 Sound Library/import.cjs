// TRIPPY STUDIO Sound Library: laedt Sounds aus den Listen des Sound-Exporters (sounds_*.json)
// und eigene Dateien aus "Eingang" in "Medien", ohne Doppelte, und pflegt Katalog.json.
// Aufruf: node import.cjs [--watch] [--max N]   (--max = hoechstens N Sounds pro Kategorie, zum Testen;
// ohne --max gilt "maxPerCategory" aus Einstellungen.json, fehlt sie, werden alle Sounds der Listen geladen)
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { join } = path;

// Beide Importer werden auch einzeln als import.cjs ausgeliefert.
function windowsFolders() {
  const home = os.homedir();
  const defaults = { Downloads: join(home, 'Downloads'), Desktop: join(home, 'Desktop') };
  if (process.platform !== 'win32' || home !== os.userInfo().homedir) return defaults;
  const command = String.raw`
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    $downloads = [Microsoft.Win32.Registry]::GetValue('HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders','{374DE290-123F-4565-9164-39C4925E467B}',$null)
    @{ Downloads=$downloads; Desktop=[Environment]::GetFolderPath('DesktopDirectory','DoNotVerify') } | ConvertTo-Json -Compress
  `;
  try {
    const raw = require('node:child_process').execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command],
      { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    const dirs = JSON.parse(raw.trim());
    for (const key of Object.keys(defaults)) if (dirs[key] && path.isAbsolute(dirs[key])) defaults[key] = dirs[key];
  } catch (error) { console.warn('Windows-Ordner nicht lesbar, verwende Profilordner:', error.message); }
  return defaults;
}


const ORIGIN = 'https://www.myinstants.com';
const FORMATS = new Set(['.mp3', '.wav']);
const MAX_BYTES = 20 * 1024 * 1024;
const PER_TICK = 25;

// ---------- Audio lesen (ohne Fremdbibliotheken) ----------

function id3Size(buf) {
  if (buf.length < 10 || buf.toString('latin1', 0, 3) !== 'ID3') return 0;
  const size = (buf[6] & 0x7f) << 21 | (buf[7] & 0x7f) << 14 | (buf[8] & 0x7f) << 7 | (buf[9] & 0x7f);
  return 10 + size + (buf[5] & 0x10 ? 10 : 0);
}

const BITRATES = {
  // [Version 1][Layer 1..3], [Version 2/2.5][Layer 1..3]  (kbit/s)
  '1-1': [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  '1-2': [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  '1-3': [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  '2-1': [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  '2-2': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  '2-3': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

function frameAt(buf, i) {
  if (i + 4 > buf.length || buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) return null;
  const version = (buf[i + 1] >> 3) & 3, layerBits = (buf[i + 1] >> 1) & 3;
  const bitIndex = buf[i + 2] >> 4, rateIndex = (buf[i + 2] >> 2) & 3, pad = (buf[i + 2] >> 1) & 1;
  if (version === 1 || layerBits === 0 || bitIndex === 0 || bitIndex === 15 || rateIndex === 3) return null;
  const layer = 4 - layerBits;
  const kbps = BITRATES[(version === 3 ? '1-' : '2-') + layer][bitIndex];
  const rate = RATES[version][rateIndex];
  let length, samples;
  if (layer === 1) { length = (Math.floor(12000 * kbps / rate) + pad) * 4; samples = 384; }
  else if (layer === 2 || version === 3) { length = Math.floor(144000 * kbps / rate) + pad; samples = 1152; }
  else { length = Math.floor(72000 * kbps / rate) + pad; samples = 576; }
  return length > 4 ? { length, samples, rate } : null;
}

// Liefert Dauer und einen Hash nur ueber die Audiodaten (ohne ID3-Tags): erkennt dieselbe
// Aufnahme auch dann, wenn sie mit anderem Namen oder anderen Tags erneut hochgeladen wurde.
function readMp3(buf) {
  let i = id3Size(buf), end = buf.length, first = -1, last = -1, seconds = 0, frames = 0;
  if (end >= 128 && buf.toString('latin1', end - 128, end - 125) === 'TAG') end -= 128;
  let skipped = 0;
  while (i < end - 4) {
    const f = frameAt(buf, i);
    const next = f ? frameAt(buf, i + f.length) : null;
    if (f && (next || i + f.length >= end - 4 || frames > 2)) {
      if (first < 0) first = i;
      seconds += f.samples / f.rate;
      frames++;
      i += f.length;
      last = Math.min(i, end);
    } else {
      if (++skipped > 1024 * 1024) break;
      i++;
    }
  }
  if (frames < 2) return null;
  return {
    duration: Math.round(seconds * 1000) / 1000,
    audioHash: crypto.createHash('sha256').update(buf.subarray(first, last)).digest('hex')
  };
}

function readWav(buf) {
  if (buf.length < 44 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') return null;
  let byteRate = 0;
  for (let i = 12; i + 8 <= buf.length;) {
    const id = buf.toString('latin1', i, i + 4), size = buf.readUInt32LE(i + 4);
    if (id === 'fmt ' && size >= 16) byteRate = buf.readUInt32LE(i + 16);
    if (id === 'data' && byteRate) {
      const data = buf.subarray(i + 8, Math.min(buf.length, i + 8 + size));
      return { duration: Math.round(data.length / byteRate * 1000) / 1000, audioHash: crypto.createHash('sha256').update(data).digest('hex') };
    }
    i += 8 + size + (size & 1);
  }
  return null;
}

function readAudio(buf, ext) {
  return ext === '.wav' ? readWav(buf) : readMp3(buf);
}

// ---------- Exportlisten pruefen ----------

function safeSound(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '');
  if (!/^\d{1,12}$/.test(id) || typeof raw.mp3 !== 'string' || typeof raw.name !== 'string') return null;
  let u;
  try { u = new URL(raw.mp3); } catch { return null; }
  if (u.origin !== ORIGIN || u.search || u.hash || u.username || u.password ||
      !/^\/media\/sounds\/[A-Za-z0-9._%()\-]{1,200}\.mp3$/i.test(u.pathname) || u.pathname.includes('..')) return null;
  let page = null;
  try {
    const p = new URL(raw.page);
    if (p.origin === ORIGIN && /^\/[a-z]{2}(-[a-z]{2})?\/instant\/[A-Za-z0-9_-]+\/$/.test(p.pathname)) page = p.href;
  } catch { /* Seite ist optional */ }
  const categories = Array.isArray(raw.categories) ? raw.categories.filter(c => typeof c === 'string').map(c => c.slice(0, 40)).slice(0, 5) : [];
  return { id, name: raw.name.replace(/\s+/g, ' ').trim().slice(0, 120) || id, mp3: u.href, page, categories, rank: Number(raw.rank) || 0 };
}

function readList(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || data.format !== 'trippy-sounds' || data.source !== 'myinstants' || !Array.isArray(data.sounds)) return [];
  return data.sounds.map(safeSound).filter(Boolean);
}

// Hoechstens max Sounds pro Kategorie (nach Rang), z. B. fuer einen ersten Test mit 10.
function limitPerCategory(sounds, max) {
  if (!(max > 0)) return sounds;
  const counts = new Map();
  return sounds.slice().sort((a, b) => a.rank - b.rank).filter(s => {
    const cat = s.categories[0] || '';
    const n = counts.get(cat) || 0;
    if (n >= max) return false;
    counts.set(cat, n + 1);
    return true;
  });
}

// ---------- Katalog ----------

const normal = name => String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');

// Doppelt ist ein Sound, wenn die Datei gleich ist, die Audiodaten gleich sind, oder
// Name (vereinfacht) und Laenge (+-0,05 s) uebereinstimmen.
function findDuplicate(items, sha256, info, name) {
  const key = normal(name);
  return items.find(i => i.sha256 === sha256) ||
    items.find(i => info && i.audioHash === info.audioHash) ||
    items.find(i => info && key && normal(i.name) === key && Math.abs((i.duration || 0) - info.duration) <= 0.05) || null;
}

function addSource(item, source) {
  if (source.site === 'myinstants') {
    if (!item.sources.some(s => s.site === 'myinstants' && s.id === source.id)) item.sources.push(source);
  } else if (!item.sources.some(s => s.site === source.site && s.file === source.file)) {
    item.sources.push(source);
  }
  item.categories = Array.from(new Set([...(item.categories || []), ...(source.categories || [])]));
}

function createLibrary(root, options) {
  const opts = options || {};
  const media = join(root, 'Medien');
  const inbox = join(root, 'Eingang');
  const catalogFile = join(root, 'Katalog.json');
  const stateFile = join(root, '.downloads.json');
  const dirs = opts.lists ? null : windowsFolders();
  const lists = opts.lists || [
    join(dirs.Downloads, 'TrippySounds'),
    join(dirs.Desktop, 'TrippySounds'),
    inbox
  ];
  const fetcher = opts.fetch || fetch;
  for (const dir of [media, inbox]) fs.mkdirSync(dir, { recursive: true });

  const load = (file, fallback) => {
    try { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback; } catch { return fallback; }
  };
  const write = (file, data) => {
    fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
    fs.renameSync(file + '.tmp', file);
  };

  function store(items, buf, ext, name, source) {
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const info = readAudio(buf, ext);
    if (!info) throw Error(name + ': keine lesbare ' + ext.slice(1).toUpperCase() + '-Datei');
    const dup = findDuplicate(items, sha256, info, name);
    if (dup) { addSource(dup, source); return { item: dup, duplicate: true }; }
    const item = {
      sha256, audioHash: info.audioHash, file: 'Medien/' + sha256 + ext, name, duration: info.duration,
      categories: [], sources: [], tags: [], favorite: false, added: new Date().toISOString()
    };
    const target = join(root, item.file);
    if (!fs.existsSync(target)) {
      fs.writeFileSync(target + '.part', buf);
      fs.renameSync(target + '.part', target);
    }
    addSource(item, source);
    items.push(item);
    return { item, duplicate: false };
  }

  async function download(url) {
    const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0 TRIPPY-STUDIO' } });
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !/^(audio\/|application\/octet-stream)/i.test(type)) {
      try { await response.body?.cancel(); } catch { /* egal */ }
      throw Error('HTTP ' + response.status);
    }
    const buf = Buffer.from(await response.arrayBuffer());
    if (!buf.length || buf.length > MAX_BYTES) throw Error('Größe ' + buf.length);
    return buf;
  }

  const loadCatalog = () => {
    if (!fs.existsSync(catalogFile)) return [];
    let parsed;
    try { parsed = JSON.parse(fs.readFileSync(catalogFile, 'utf8')); } catch {
      throw Error('Sound-Katalog (Katalog.json) ist beschädigt. Import abgebrochen, bestehende Einträge bleiben unverändert.');
    }
    if (!Array.isArray(parsed)) {
      throw Error('Sound-Katalog (Katalog.json) hat ein ungültiges Format. Import abgebrochen, bestehende Einträge bleiben unverändert.');
    }
    return parsed;
  };
  async function scan() {
    const items = loadCatalog();
    const done = load(stateFile, {});
    const errors = [];
    let changed = false, added = 0, duplicates = 0, pending = false, downloads = 0;

    // 1) Eigene Dateien aus "Eingang"
    for (const entry of fs.readdirSync(inbox, { withFileTypes: true })) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!entry.isFile() || !FORMATS.has(ext)) continue;
      const file = join(inbox, entry.name);
      const stat = fs.statSync(file);
      if (!stat.size || stat.size > MAX_BYTES || Date.now() - stat.mtimeMs < 3000) continue;
      const key = 'datei:' + entry.name + ':' + stat.size + ':' + Math.round(stat.mtimeMs);
      if (done[key]) continue;
      try {
        const r = store(items, fs.readFileSync(file), ext, path.basename(entry.name, ext).slice(0, 120),
          { site: 'Eigene', file: entry.name, categories: ['Eigene'] });
        r.duplicate ? duplicates++ : added++;
        changed = true;
        done[key] = { ok: r.item.sha256 };
      } catch (e) { errors.push(e.message); done[key] = { error: e.message }; }
    }

    // 2) myinstants-Listen des Sound-Exporters
    const wanted = new Map();
    for (const dir of lists) {
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir).filter(n => /^sounds_.*\.json$/i.test(n)).sort()) {
        try { for (const s of readList(join(dir, name))) if (!wanted.has(s.id)) wanted.set(s.id, s); }
        catch (e) { errors.push(name + ': ' + e.message); }
      }
    }
    const known = new Map();
    for (const item of items) for (const s of item.sources) if (s.site === 'myinstants') known.set(s.id, item);
    for (const sound of limitPerCategory(Array.from(wanted.values()), opts.max)) {
      const source = { site: 'myinstants', id: sound.id, page: sound.page, mp3: sound.mp3, categories: sound.categories };
      const have = known.get(sound.id);
      if (have) {
        const before = JSON.stringify(have.categories);
        addSource(have, source);
        if (JSON.stringify(have.categories) !== before) changed = true;
        continue;
      }
      const key = 'myinstants:' + sound.id;
      const state = done[key];
      if (state && (state.tries >= 3 || state.next > Date.now())) continue;
      if (downloads >= PER_TICK) { pending = true; break; }
      downloads++;
      try {
        const buf = await download(sound.mp3);
        const r = store(items, buf, '.mp3', sound.name, source);
        r.duplicate ? duplicates++ : added++;
        known.set(sound.id, r.item);
        changed = true;
        delete done[key];
        if (opts.delay !== 0) await new Promise(res => setTimeout(res, opts.delay || 250));
      } catch (e) {
        done[key] = { tries: ((state && state.tries) || 0) + 1, next: Date.now() + 60000 };
        if (Object.keys(done).filter(k => done[k].tries).length <= 5) errors.push(sound.name + ': ' + e.message);
      }
    }

    if (changed) write(catalogFile, items);
    write(stateFile, done);
    const missing = Object.keys(done).filter(k => k.startsWith('myinstants:') && done[k].tries >= 3).length;
    if (missing) errors.push(missing + ' Sounds ließen sich nicht laden.');
    const status = { time: new Date(), unique: items.length, added, duplicates, pending, errors, watching: !!opts.watch };
    write(join(root, 'Status.json'), status);
    return status;
  }

  return { scan };
}

module.exports = { readMp3, readWav, readAudio, safeSound, readList, limitPerCategory, findDuplicate, createLibrary, normal };

// ---------- Programmstart ----------

if (require.main === module) {
  const root = __dirname;
  const watch = process.argv.includes('--watch');
  const durIdx = process.argv.indexOf('--duration');
  const durationSec = durIdx > 0 ? Math.max(1, Math.min(600, parseInt(process.argv[durIdx + 1], 10) || 0)) : 0;
  const deadline = durationSec ? Date.now() + durationSec * 1000 : 0;
  const maxIdx = process.argv.indexOf('--max');
  // Ohne --max gilt Einstellungen.json, z. B. {"maxPerCategory": 10} fuer einen ersten Test.
  let max = maxIdx > 0 ? parseInt(process.argv[maxIdx + 1], 10) : 0;
  if (!max) {
    try { max = parseInt(JSON.parse(fs.readFileSync(join(root, 'Einstellungen.json'), 'utf8')).maxPerCategory, 10) || 0; } catch { max = 0; }
  }
  const lock = join(root, 'Import.pid');
  const stop = join(root, 'Import.stop');
  const LOCK_STALE_MS = 2 * 60 * 60 * 1000;
  if (fs.existsSync(lock)) {
    const pid = Number(fs.readFileSync(lock, 'utf8'));
    let alive = false;
    if (Number.isInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); alive = true; } catch (e) { if (e.code !== 'ESRCH') alive = true; }
    }
    if (alive) {
      try {
        let lastActivity = fs.statSync(lock).mtimeMs;
        const statusFile = join(root, 'Status.json');
        if (fs.existsSync(statusFile)) {
          lastActivity = Math.max(lastActivity, fs.statSync(statusFile).mtimeMs);
        }
        if (Date.now() - lastActivity > LOCK_STALE_MS) alive = false;
      } catch { /* Sperre vorsichtshalber behalten */ }
    }
    if (alive) { console.log('Import läuft bereits.'); process.exit(0); }
    try { fs.unlinkSync(lock); } catch { /* schon weg */ }
  }
  try {
    fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
  } catch (e) {
    if (e && e.code === 'EEXIST') { console.log('Import läuft bereits.'); process.exit(0); }
    throw e;
  }
  process.on('exit', () => {
    try {
      if (fs.existsSync(lock) && fs.readFileSync(lock, 'utf8').trim() === String(process.pid)) fs.unlinkSync(lock);
    } catch { /* schon weg */ }
  });
  fs.rmSync(stop, { force: true });
  const library = createLibrary(root, { watch, max });
  const tick = async () => {
    if (fs.existsSync(stop)) {
      const file = join(root, 'Status.json');
      try { fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), watching: false }, null, 2)); } catch { /* egal */ }
      return;
    }
    let status;
    try { status = await library.scan(); }
    catch (error) {
      status = { time: new Date(), watching: watch, errors: [error.message] };
      fs.writeFileSync(join(root, 'Status.json'), JSON.stringify(status, null, 2));
      if (!watch) process.exitCode = 1;
    }
    if (!watch) console.log(JSON.stringify(status, null, 2));
    if (deadline && ((Date.now() >= deadline && !status.pending) || Date.now() >= deadline + 30000)) {
      const file = join(root, 'Status.json');
      try { fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), watching: false }, null, 2)); } catch { /* egal */ }
      return;
    }
    if ((watch && (!deadline || Date.now() < deadline)) || status.pending) {
      setTimeout(tick, status.pending ? 300 : (deadline ? 2500 : 10000));
    }
  };
  tick();
}
