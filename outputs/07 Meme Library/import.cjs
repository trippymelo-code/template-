const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { join } = path;
const root = __dirname;
const inbox = join(root, 'Eingang');
const library = join(root, 'Medien');
const catalog = join(root, 'Katalog.json');
const exportsDir = join(os.homedir(), 'Downloads', 'DiscordExport');
const channels = new Map([
  ['1243977533133820045/1245526502901284935', 'Community - memes'],
  ['1243977533133820045/1244976268534091816', 'Community - general'],
  ['1231286446472691825/1231286447131328544', 'Deadlock - deadlock-chat']
]);
const watch = process.argv.includes('--watch');
const seen = new Map();
const lock = join(root, 'Import.pid');
const stop = join(root, 'Import.stop');
const formats = new Map([
  ['.png', 'Bild'], ['.jpg', 'Bild'], ['.jpeg', 'Bild'], ['.webp', 'Bild'],
  ['.gif', 'GIF'], ['.mp4', 'Video'], ['.mov', 'Video'], ['.webm', 'Video']
]);

function entries(dir) {
  if (!fs.existsSync(dir) || fs.lstatSync(dir).isSymbolicLink()) return [];
  return fs.readdirSync(dir, { withFileTypes: true });
}

function scan() {
  const items = fs.existsSync(catalog) ? JSON.parse(fs.readFileSync(catalog, 'utf8')) : [];
  const index = new Map(items.map(item => [item.sha256, item]));
  const cutoff = Date.now() - 72 * 3600000;
  let changed = !fs.existsSync(catalog);
  const errors = [];

  function add(file, source, messageId, timestamp) {
    const ext = path.extname(file).toLowerCase();
    if (!formats.has(ext)) return;
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || !stat.size) return;
    const signature = [stat.size, stat.mtimeMs, source, messageId, timestamp].join('|');
    const previous = seen.get(file);
    if (previous?.signature === signature && fs.existsSync(previous.target)) return;
    if (watch && Date.now() - stat.mtimeMs < 5000) return;
    const hash = crypto.createHash('sha256');
    const buffer = Buffer.alloc(1024 * 1024);
    const fd = fs.openSync(file, 'r');
    try {
      let bytes;
      while ((bytes = fs.readSync(fd, buffer)) > 0) hash.update(buffer.subarray(0, bytes));
    } finally {
      fs.closeSync(fd);
    }
    const sha256 = hash.digest('hex');
    const item = index.get(sha256) || {
      sha256, file: 'Medien/' + sha256 + ext, type: formats.get(ext),
      name: path.basename(file).replace(/^\d+_\d+_/, ''), sources: [], tags: [], favorite: false
    };
    if (!/^Medien\/[a-f0-9]{64}\.\w+$/.test(item.file)) throw Error('Ungültiger Katalogpfad');
    const target = join(root, item.file);
    if (!fs.existsSync(target)) {
      const tmp = target + '.part';
      fs.copyFileSync(file, tmp);
      const after = fs.statSync(file);
      if (after.size !== stat.size || after.mtimeMs !== stat.mtimeMs) {
        fs.unlinkSync(tmp);
        return;
      }
      fs.renameSync(tmp, target);
    }
    if (!index.has(sha256)) {
      items.push(item);
      index.set(sha256, item);
      changed = true;
    }
    if (!item.sources.some(s => s.channel === source && s.messageId === messageId)) {
      item.sources.push({ channel: source, messageId, timestamp });
      changed = true;
    }
    seen.set(file, { signature, target });
  }

  function processFolder(dir, source, messages) {
    for (const entry of entries(dir)) {
      if (!entry.isFile()) continue;
      const id = messages ? entry.name.match(/^(\d+)_\d+_/)?.[1] : null;
      if (messages && !messages.has(id)) continue;
      try {
        add(join(dir, entry.name), source, id, messages?.get(id) || null);
      } catch (error) {
        errors.push(error.message);
      }
    }
  }

  processFolder(inbox, 'Manuell');
  for (const name of channels.values()) processFolder(join(inbox, name), name);
  for (const folder of entries(exportsDir)) {
    if (!folder.isDirectory() || !/memes|general|deadlock-chat/i.test(folder.name)) continue;
    const dir = join(exportsDir, folder.name);
    const json = join(dir, 'chat.json');
    if (!fs.existsSync(json) || !fs.lstatSync(json).isFile()) continue;
    try {
      const data = JSON.parse(fs.readFileSync(json, 'utf8'));
      const url = new URL(data.url);
      const channel = channels.get(url.pathname.replace(/^\/channels\//, ''));
      if (url.origin !== 'https://discord.com' || !channel) continue;
      const messages = new Map();
      for (const m of data.messages) {
        const time = Date.parse(m.timestamp);
        if (time >= cutoff && time <= Date.now()) messages.set(String(m.id), m.timestamp);
      }
      processFolder(join(dir, 'attachments'), channel, messages);
    } catch (error) {
      errors.push(folder.name + ': ' + error.message);
    }
  }
  if (changed) {
    fs.writeFileSync(catalog + '.tmp', JSON.stringify(items, null, 2));
    fs.renameSync(catalog + '.tmp', catalog);
  }
  const status = { time: new Date(), unique: items.length, errors, watching: watch };
  fs.writeFileSync(join(root, 'Status.json'), JSON.stringify(status, null, 2));
  if (!watch) console.log(status);
}

for (const dir of [library, inbox, ...Array.from(channels.values(), name => join(inbox, name))]) {
  fs.mkdirSync(dir, { recursive: true });
}
if (fs.existsSync(lock)) {
  const pid = Number(fs.readFileSync(lock, 'utf8'));
  try {
    process.kill(pid, 0);
    console.log('Import läuft bereits.');
    process.exit(0);
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
    fs.unlinkSync(lock);
  }
}
fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
process.on('exit', () => fs.unlinkSync(lock));
fs.rmSync(stop, { force: true });
scan();
if (watch) {
  const timer = setInterval(() => {
    if (fs.existsSync(stop)) {
      clearInterval(timer);
      const status = join(root, 'Status.json');
      fs.writeFileSync(status, JSON.stringify({ ...JSON.parse(fs.readFileSync(status)), watching: false }, null, 2));
      return;
    }
    try {
      scan();
    } catch (error) {
      seen.clear();
      console.error(error.message);
    }
  }, 10000);
}
