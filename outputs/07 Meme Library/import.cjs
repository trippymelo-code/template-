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

// Only process explicit panel exports or a JSON placed in the local inbox.
async function hydrate(messages, channel, data, dir, errors, known) {
  const dest = join(dir, 'attachments');
  fs.mkdirSync(dest, {recursive:true});
  if (!fs.lstatSync(dest).isDirectory()) throw Error('Ungültiger Anhangordner');
  const stateFile = join(dir, '.trippy-import.json');
  const done = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile,'utf8')) : {};
  let failures = 0, dirty = false, downloaded = 0, pending = false;
  for (const m of data.messages) {
    if (!messages.has(String(m.id)) || !/^\d{1,24}$/.test(m.id) || !Array.isArray(m.attachments)) continue;
    for (const [i,raw] of m.attachments.entries()) {
      if (fs.existsSync(stop)) return;
      let u;
      try { u = new URL(raw); } catch { continue; }
      if (u.origin !== 'https://cdn.discordapp.com' || u.username || u.password ||
          !u.pathname.startsWith('/attachments/' + channel + '/') ||
          !/^\/attachments\/\d+\/\d+\/[^/]+$/.test(u.pathname)) continue;
      const ext = path.extname(u.pathname).toLowerCase();
      if (!formats.has(ext)) continue;
      const key = m.id + '_' + i + '_' + u.pathname.split('/')[3];
      let name;
      try { name = decodeURIComponent(u.pathname.split('/').pop()); } catch { continue; }
      const stem = path.basename(name, path.extname(name)).replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40);
      const target = join(dest,m.id + '_' + i + '_' + stem + '_' + u.pathname.split('/')[3] + ext);
      if (known.has(key) || fs.existsSync(target) || done[key]?.tries >= 3 || done[key]?.next > Date.now()) continue;
      if (downloaded >= 15) { pending = true; break; }
      const tmp = target + '.part';
      try {
        const response = await fetch(u,{redirect:'error',signal:AbortSignal.timeout(30000)});
        if (!response.ok || !response.body || !/^(image\/|video\/|application\/octet-stream)/i.test(response.headers.get('content-type')||'')) {
          await response.body?.cancel();
          throw Error('HTTP ' + response.status);
        }
        let bytes = 0;
        const fd = fs.openSync(tmp,'wx');
        try {
          for await (const chunk of response.body) {
            bytes += chunk.length;
            if (bytes > 64*1024*1024 || fs.existsSync(stop)) throw Error('Limit');
            fs.writeFileSync(fd,chunk);
          }
          if (!bytes) throw Error('Leer');
        } catch (e) { fs.closeSync(fd); fs.unlinkSync(tmp); throw e; }
        fs.closeSync(fd);
        fs.renameSync(tmp,target);
        downloaded++;
        if (done[key]) { delete done[key]; dirty = true; }
      } catch {
        done[key] = {tries:(done[key]?.tries||0)+1,next:Date.now()+60000};
        dirty = true;
        if (++failures >= 5) break;
      }
    }
    if (pending || failures >= 5) break;
  }
  if (dirty) {
    fs.writeFileSync(stateFile+'.tmp',JSON.stringify(done));
    fs.renameSync(stateFile+'.tmp',stateFile);
  }
  // Never expose signed CDN URLs in status messages.
  if (Object.keys(done).length) errors.push(path.basename(dir)+': '+Object.keys(done).length+' Anhänge fehlen. Bei abgelaufenen Links neu exportieren.');
  return pending;
}

// Compare decoded stills, never Discord filenames. Keep the exact hash as file identity.
const previews = new Map();
const still = file => /\.(png|jpe?g)$/i.test(file);
const decoder = String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
while ($null -ne ($line=[Console]::ReadLine())) {
  $im=$b=$null
  try {
    $file=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line))
    $im=[Drawing.Bitmap]::new($file)
    if ([long]$im.Width*$im.Height -gt 40000000) { throw 'size' }
    $b=[Drawing.Bitmap]::new($im,64,64)
    $rect=[Drawing.Rectangle]::new(0,0,64,64)
    $bits=$b.LockBits($rect,'ReadOnly','Format32bppArgb')
    try {
      $buf=New-Object byte[] 16384
      [Runtime.InteropServices.Marshal]::Copy($bits.Scan0,$buf,0,$buf.Length)
    } finally { $b.UnlockBits($bits) }
    [Console]::WriteLine("$($im.Width) $($im.Height) "+[Convert]::ToBase64String($buf))
  } catch { [Console]::WriteLine('-') }
  finally { if ($b) {$b.Dispose()}; if ($im) {$im.Dispose()} }
}
`;
function animated(file) {
  if (!/\.png$/i.test(file)) return false;
  const fd = fs.openSync(file,'r');
  try {
    const header = Buffer.alloc(8);
    for (let pos=8; fs.readSync(fd,header,0,8,pos)===8; pos+=12+header.readUInt32BE()) {
      const type = header.toString('ascii',4);
      if (type==='acTL') return true;
      if (type==='IDAT') return false;
    }
    return true;
  } finally { fs.closeSync(fd); }
}
function prepare(files, errors) {
  const todo = [...files].filter(([key,file]) => !previews.has(key) && still(file));
  while (todo.length) {
    const batch = todo.splice(0,48).filter(([key,file]) => {
      try { if (!animated(file)) return true; } catch {}
      previews.set(key,null);
      return false;
    });
    if (!batch.length) continue;
    const run = require('node:child_process').spawnSync('powershell.exe',
      ['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(decoder,'utf16le').toString('base64')],
      {windowsHide:true,encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024,
       input:batch.map(([,file])=>Buffer.from(file).toString('base64')+'\n').join('')});
    const rows = run.stdout?.trim().split(/\r?\n/);
    if (run.status!==0 || rows?.length!==batch.length) {
      errors.push('Bildvergleich nicht verfügbar. Nur identische Dateien werden erkannt.');
      return;
    }
    batch.forEach(([key],i)=>{
      const [w,h,data]=rows[i].split(' ');
      const pixels=Buffer.from(data||'','base64');
      previews.set(key,pixels.length===16384 ? {ratio:w/h,pixels} : null);
    });
  }
}
function similar(a,b) {
  if (!a || !b || Math.abs(a.ratio/b.ratio-1)>.005) return false;
  let sum=0, min=255, max=0;
  for (let i=0;i<a.pixels.length;i++) {
    const d=Math.abs(a.pixels[i]-b.pixels[i]);
    if (d>40 || (i%4===3 && d>3)) return false;
    if (i%4===3) continue;
    sum+=d;
    if (sum>2*64*64*3) return false;
    if (i%4===1) { min=Math.min(min,a.pixels[i]); max=Math.max(max,a.pixels[i]); }
  }
  return max-min>=32;
}
function available(items) {
  return items.filter(i=>/^Medien\/[a-f0-9]{64}\.(png|jpe?g)$/i.test(i.file) &&
    fs.existsSync(join(root,i.file)) && !fs.existsSync(join(root,'Papierkorb',i.file)));
}
if (process.argv.includes('--check-images')) {
  const images=available(JSON.parse(fs.readFileSync(catalog,'utf8')));
  const errors=[], matches=[];
  prepare(new Map(images.map(i=>[i.sha256,join(root,i.file)])),errors);
  for (const [n,item] of images.entries()) {
    const other=images.slice(0,n).find(i=>similar(previews.get(item.sha256),previews.get(i.sha256)));
    if (other) matches.push([other.name,item.name]);
  }
  console.log(JSON.stringify({checked:images.filter(i=>previews.get(i.sha256)).length,errors,matches},null,2));
  process.exitCode=errors.length?1:0;
  return;
}

async function scan() {
  const items = fs.existsSync(catalog) ? JSON.parse(fs.readFileSync(catalog, 'utf8')) : [];
  const index = new Map(items.map(item => [item.sha256, item]));
  let pending = false;
  const known = new Set(items.flatMap(item => item.sources.filter(s=>s.attachmentKey &&
    (fs.existsSync(join(root,item.file)) || fs.existsSync(join(root,'Papierkorb',item.file)))).map(s=>s.attachmentKey)));
  const cutoff = Date.now() - 72 * 3600000;
  let changed = !fs.existsSync(catalog);
  const errors = [];

  const queued=[];
  function add(file, source, messageId, timestamp) {
    const ext = path.extname(file).toLowerCase();
    if (!formats.has(ext)) return;
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || !stat.size) return;
    const signature = [stat.size, stat.mtimeMs, source, messageId, timestamp].join('|');
    const previous = seen.get(file);
    if (previous?.signature === signature && fs.existsSync(previous.target)) return;
    if (watch && !messageId && Date.now() - stat.mtimeMs < 5000) return;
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
    queued.push({file,source,messageId,timestamp,signature,stat,ext,sha256});
  }

  function storeFile({file,source,messageId,timestamp,signature,stat,ext,sha256}) {
    const current=fs.statSync(file);
    if (current.size!==stat.size || current.mtimeMs!==stat.mtimeMs) return;
    const match = path.basename(file).match(/^(\d+_\d+)_.*_(\d+)\.\w+$/);
    const attachmentKey = match && messageId ? match[1]+'_'+match[2] : undefined;
    const duplicate = !index.has(sha256) && previews.get(sha256) && candidates.find(i =>
      similar(previews.get(sha256),previews.get(i.sha256)) && fs.existsSync(join(root,i.file)));
    const item = index.get(sha256) || duplicate || {
      sha256, file: 'Medien/' + sha256 + ext, type: formats.get(ext),
      name: path.basename(file).replace(/^\d+_\d+_/, '') || sha256, sources: [], tags: [], favorite: false
    };
    if (!/^Medien\/[a-f0-9]{64}\.\w+$/.test(item.file)) throw Error('Ungültiger Katalogpfad');
    const target = join(root, item.file);
    if (fs.existsSync(join(root,'Papierkorb',item.file))) return;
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
    if (!duplicate && !index.has(sha256)) {
      if (still(file)) candidates.push(item);
      items.push(item);
      index.set(sha256, item);
      changed = true;
    }
    if (!item.sources.some(s => s.channel === source && s.messageId === messageId && s.attachmentKey === attachmentKey)) {
      if (attachmentKey) known.add(attachmentKey);
      item.sources.push({ channel: source, messageId, timestamp, attachmentKey });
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
  for (const folder of entries(exportsDir).filter(f => f.isDirectory() && /memes|general|deadlock-chat/i.test(f.name)).concat([{name:'Eingang',manual:true}])) {
    const dir = folder.manual ? inbox : join(exportsDir, folder.name);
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
      if (messages.size && (folder.manual || data.trippyImport === 1))
        pending = await hydrate(messages,url.pathname.split('/')[3],data,dir,errors,known) || pending;
      processFolder(join(dir, 'attachments'), channel, messages);
    } catch (error) {
      errors.push(folder.name + ': ' + error.message);
    }
  }
  const candidates=available(items);
  const incoming=queued.filter(q=>still(q.file) && !index.has(q.sha256));
  if (incoming.length) {
    const files=new Map(candidates.map(i=>[i.sha256,join(root,i.file)]));
    for (const q of incoming) files.set(q.sha256,q.file);
    prepare(files,errors);
  }
  for (const q of queued) {
    try { storeFile(q); } catch (error) { errors.push(error.message); }
  }
  if (changed) {
    fs.writeFileSync(catalog + '.tmp', JSON.stringify(items, null, 2));
    fs.renameSync(catalog + '.tmp', catalog);
  }
  const status = { time: new Date(), unique: items.length, errors, pending, watching: watch };
  fs.writeFileSync(join(root, 'Status.json'), JSON.stringify(status, null, 2));
  if (!watch) console.log(status);
  return pending;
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
async function tick() {
  if (fs.existsSync(stop)) {
    const file = join(root,'Status.json');
    if (fs.existsSync(file)) fs.writeFileSync(file,JSON.stringify({...JSON.parse(fs.readFileSync(file)),watching:false}));
    return;
  }
  let pending;
  try { pending = await scan(); }
  catch (error) {
    seen.clear();
    fs.writeFileSync(join(root,'Status.json'),JSON.stringify({time:new Date(),watching:watch,errors:[error.message]}));
    if (!watch) process.exitCode = 1;
  }
  if (watch || pending) setTimeout(tick, pending ? 300 : 10000);
}
tick();
