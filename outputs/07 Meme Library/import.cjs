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

const root = __dirname;
const inbox = join(root, 'Eingang');
const library = join(root, 'Medien');
const catalog = join(root, 'Katalog.json');
const exportsDir = join(windowsFolders().Downloads, 'DiscordExport');
const channels = new Map([
  ['1243977533133820045/1245526502901284935', 'Community - memes'],
  ['1243977533133820045/1244976268534091816', 'Community - general'],
  ['1231286446472691825/1231286447131328544', 'Deadlock - deadlock-chat']
]);
const watch = process.argv.includes('--watch');
const durIdx = process.argv.indexOf('--duration');
const durationSec = durIdx > 0 ? Math.max(1, Math.min(600, parseInt(process.argv[durIdx + 1], 10) || 0)) : 0;
const deadline = durationSec ? Date.now() + durationSec * 1000 : 0;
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
  let done = {};
  if (fs.existsSync(stateFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) done = parsed;
    } catch { done = {}; }
  }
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
const previewCacheFile = join(root, '.previews.json');
const previewCacheVersion = 2;
const previews = new Map();
const still = file => /\.(png|jpe?g|webp)$/i.test(file);
const decoder = String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$hasWic=$false
try { Add-Type -AssemblyName PresentationCore; $hasWic=$true } catch {}
while ($null -ne ($line=[Console]::ReadLine())) {
  $im=$b=$g=$ia=$fs=$null
  try {
    $file=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line))
    if ($file -match '\.webp$') {
      if (-not $hasWic) { throw 'nowic' }
      $fs=[IO.File]::OpenRead($file)
      $dec=[Windows.Media.Imaging.BitmapDecoder]::Create($fs,[Windows.Media.Imaging.BitmapCreateOptions]::None,[Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
      if ($dec.Frames.Count -ne 1) { throw 'anim' }
      $frame=$dec.Frames[0]
      if ([long]$frame.PixelWidth*$frame.PixelHeight -gt 40000000) { throw 'size' }
      $conv=[Windows.Media.Imaging.FormatConvertedBitmap]::new($frame,[Windows.Media.PixelFormats]::Bgra32,$null,0)
      $w=$conv.PixelWidth; $h=$conv.PixelHeight; $stride=$w*4
      $raw=New-Object byte[] ($stride*$h)
      $conv.CopyPixels($raw,$stride,0)
      $im=[Drawing.Bitmap]::new($w,$h,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $ib=$im.LockBits([Drawing.Rectangle]::new(0,0,$w,$h),'WriteOnly','Format32bppArgb')
      try { [Runtime.InteropServices.Marshal]::Copy($raw,0,$ib.Scan0,$raw.Length) } finally { $im.UnlockBits($ib) }
    } else {
      $im=[Drawing.Bitmap]::new($file)
      if ([long]$im.Width*$im.Height -gt 40000000) { throw 'size' }
      if ($im.PropertyIdList -contains 274) {
        $o=[BitConverter]::ToUInt16($im.GetPropertyItem(274).Value,0)
        $rot=switch ($o) {
          2 {'RotateNoneFlipX'} 3 {'Rotate180FlipNone'} 4 {'Rotate180FlipX'}
          5 {'Rotate90FlipX'} 6 {'Rotate90FlipNone'} 7 {'Rotate270FlipX'} 8 {'Rotate270FlipNone'}
          default {$null}
        }
        if ($rot) { $im.RotateFlip([Drawing.RotateFlipType]::$rot) }
      }
    }
    $b=[Drawing.Bitmap]::new(64,64,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g=[Drawing.Graphics]::FromImage($b)
    $g.CompositingMode=[Drawing.Drawing2D.CompositingMode]::SourceCopy
    $g.CompositingQuality=[Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode=[Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $ia=[Drawing.Imaging.ImageAttributes]::new()
    $ia.SetWrapMode([Drawing.Drawing2D.WrapMode]::TileFlipXY)
    $g.DrawImage($im,[Drawing.Rectangle]::new(0,0,64,64),0,0,$im.Width,$im.Height,[Drawing.GraphicsUnit]::Pixel,$ia)
    $rect=[Drawing.Rectangle]::new(0,0,64,64)
    $bits=$b.LockBits($rect,'ReadOnly','Format32bppArgb')
    try {
      $buf=New-Object byte[] 16384
      [Runtime.InteropServices.Marshal]::Copy($bits.Scan0,$buf,0,$buf.Length)
    } finally { $b.UnlockBits($bits) }
    [Console]::WriteLine("$($im.Width) $($im.Height) "+[Convert]::ToBase64String($buf))
  } catch { [Console]::WriteLine('-') }
  finally {
    if ($ia) {$ia.Dispose()}; if ($g) {$g.Dispose()}; if ($b) {$b.Dispose()};
    if ($im) {$im.Dispose()}; if ($fs) {$fs.Dispose()}
  }
}
`;
function loadPreviewCache() {
  if (!fs.existsSync(previewCacheFile)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(previewCacheFile, 'utf8'));
    if (raw?.version !== previewCacheVersion || !raw.entries || typeof raw.entries !== 'object') return;
    for (const [key, val] of Object.entries(raw.entries)) {
      if (val === null) { previews.set(key, null); continue; }
      if (val && typeof val.ratio === 'number' && typeof val.data === 'string') {
        const pixels = Buffer.from(val.data, 'base64');
        if (pixels.length === 16384) previews.set(key, { ratio: val.ratio, pixels });
      }
    }
  } catch {}
}
function savePreviewCache(keepKeys) {
  try {
    const out = {};
    for (const [key, val] of previews.entries()) {
      if (keepKeys && !keepKeys.has(key)) { previews.delete(key); continue; }
      out[key] = val ? { ratio: val.ratio, data: val.pixels.toString('base64') } : null;
    }
    const tmp = previewCacheFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ version: previewCacheVersion, entries: out }));
    fs.renameSync(tmp, previewCacheFile);
  } catch {}
}
function animated(file) {
  if (/\.webp$/i.test(file)) {
    const fd = fs.openSync(file, 'r');
    try {
      const head = Buffer.alloc(24);
      if (fs.readSync(fd, head, 0, 24, 0) < 21) return true;
      if (head.toString('ascii', 0, 4) !== 'RIFF' || head.toString('ascii', 8, 12) !== 'WEBP') return true;
      return head.toString('ascii', 12, 16) === 'VP8X' && (head[20] & 0x02) !== 0;
    } finally { fs.closeSync(fd); }
  }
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
function prepare(files, errors, keepKeys) {
  const todo = [...files].filter(([key,file]) => !previews.has(key) && still(file));
  let updated = false;
  while (todo.length) {
    const batch = todo.splice(0,48).filter(([key,file]) => {
      try { if (!animated(file)) return true; } catch {}
      previews.set(key,null);
      updated = true;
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
      if (updated) savePreviewCache(keepKeys);
      return;
    }
    batch.forEach(([key],i)=>{
      const [w,h,data]=rows[i].split(' ');
      const pixels=Buffer.from(data||'','base64');
      previews.set(key,pixels.length===16384 ? {ratio:w/h,pixels} : null);
      updated = true;
    });
  }
  if (updated) savePreviewCache(keepKeys);
}
function similar(a,b) {
  if (!a || !b || Math.abs(a.ratio/b.ratio-1)>.005) return false;
  let sum=0;
  let minB=255, maxB=0, minG=255, maxG=0, minR=255, maxR=0;
  const ap=a.pixels, bp=b.pixels;
  for (let i=0;i<ap.length;i+=4) {
    const dB=Math.abs(ap[i]-bp[i]);
    const dG=Math.abs(ap[i+1]-bp[i+1]);
    const dR=Math.abs(ap[i+2]-bp[i+2]);
    const dA=Math.abs(ap[i+3]-bp[i+3]);
    if (dB>45 || dG>45 || dR>45 || dA>3) return false;
    sum+=dB+dG+dR;
    if (sum>4.5*64*64*3) return false;
    if (ap[i]<minB) minB=ap[i]; if (ap[i]>maxB) maxB=ap[i];
    if (ap[i+1]<minG) minG=ap[i+1]; if (ap[i+1]>maxG) maxG=ap[i+1];
    if (ap[i+2]<minR) minR=ap[i+2]; if (ap[i+2]>maxR) maxR=ap[i+2];
  }
  return Math.max(maxB-minB, maxG-minG, maxR-minR)>=32;
}
function stillCatalogPath(item) {
  return /^Medien\/[a-f0-9]{64}\.(png|jpe?g|webp)$/i.test(item.file);
}
function available(items) {
  return items.filter(i=>stillCatalogPath(i) &&
    fs.existsSync(join(root,i.file)) && !fs.existsSync(join(root,'Papierkorb',i.file)));
}
function diskPath(item) {
  if (!stillCatalogPath(item)) return null;
  const trash = join(root, 'Papierkorb', item.file);
  if (fs.existsSync(trash)) return trash;
  const live = join(root, item.file);
  if (fs.existsSync(live)) return live;
  return null;
}
const LOCK_STALE_MS = 2 * 60 * 60 * 1000;
function checkLock() {
  if (!fs.existsSync(lock)) return;
  const pid = Number(fs.readFileSync(lock, 'utf8'));
  if (!Number.isInteger(pid) || pid <= 0) {
    try { fs.unlinkSync(lock); } catch {}
    return;
  }
  let alive = false;
  try {
    process.kill(pid, 0);
    alive = true;
  } catch (error) {
    if (error.code !== 'ESRCH') alive = true;
  }
  if (!alive) {
    try { fs.unlinkSync(lock); } catch {}
    return;
  }
  // A-22: Verwaiste PID-Sperre (z. B. nach Absturz + Windows-PID-Recycling) anhand Alter + Status.json erkennen.
  try {
    let lastActivity = fs.statSync(lock).mtimeMs;
    const statusFile = join(root, 'Status.json');
    if (fs.existsSync(statusFile)) {
      lastActivity = Math.max(lastActivity, fs.statSync(statusFile).mtimeMs);
    }
    if (Date.now() - lastActivity > LOCK_STALE_MS) {
      fs.unlinkSync(lock);
      return;
    }
  } catch {}
  return pid;
}
function mergeMetadata(target, dup) {
  for (const s of dup.sources || []) {
    if (!target.sources.some(t => t.channel === s.channel && t.messageId === s.messageId && t.attachmentKey === s.attachmentKey)) {
      target.sources.push(s);
    }
  }
  target.tags = Array.from(new Set([...(target.tags || []), ...(dup.tags || [])]));
  target.favorite = Boolean(target.favorite || dup.favorite);
}
function moveToWindowsRecycleBin(filePaths) {
  if (!filePaths.length) return { ok: true, moved: new Set(), error: null };
  const script = String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName Microsoft.VisualBasic
while ($null -ne ($line=[Console]::ReadLine())) {
  try {
    $file=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line))
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile(
      $file,
      [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs,
      [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin
    )
    [Console]::WriteLine('OK')
  } catch { [Console]::WriteLine('ERR ' + $_.Exception.Message) }
}
`;
  const run = require('node:child_process').spawnSync('powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
      input: filePaths.map(f => Buffer.from(f).toString('base64') + '\n').join('') });
  const rows = run.stdout?.trim().split(/\r?\n/) || [];
  if (run.status !== 0 || rows.length !== filePaths.length) {
    return { ok: false, moved: new Set(), error: 'Windows-Papierkorb nicht verfügbar.' };
  }
  const moved = new Set();
  const errs = [];
  filePaths.forEach((f, i) => {
    if (rows[i] === 'OK') moved.add(f);
    else errs.push(path.basename(f) + ': ' + rows[i]);
  });
  return { ok: errs.length === 0, moved, error: errs.length ? errs.join('; ') : null };
}
function normalizeMediaPath(p) {
  return path.resolve(String(p)).replace(/\//g, '\\').toLowerCase();
}
function canonicalMediaPath(p) {
  const full = path.resolve(String(p));
  try {
    const real = fs.realpathSync.native ? fs.realpathSync.native(full) : fs.realpathSync(full);
    return real.replace(/\//g, '\\').toLowerCase();
  } catch {
    return full.replace(/\//g, '\\').toLowerCase();
  }
}
function loadProtectionFile(protectPath) {
  if (!protectPath || protectPath.startsWith('--')) {
    throw Error('Duplikatbereinigung abgebrochen: Schutzdatei (--protect-file) fehlt. Ohne geprüfte Projektmedien werden keine Dateien verschoben oder gelöscht.');
  }
  let stat;
  try { stat = fs.lstatSync(protectPath); } catch {
    throw Error('Duplikatbereinigung abgebrochen: Schutzdatei fehlt oder ist nicht lesbar.');
  }
  if (!stat.isFile()) {
    throw Error('Duplikatbereinigung abgebrochen: Schutzdatei ist keine reguläre Datei.');
  }
  let data;
  try { data = JSON.parse(fs.readFileSync(protectPath, 'utf8')); } catch {
    throw Error('Duplikatbereinigung abgebrochen: Schutzdatei ist beschädigt (ungültiges JSON).');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1 || data.verified !== true || !Array.isArray(data.paths)) {
    throw Error('Duplikatbereinigung abgebrochen: Schutzinformationen sind unvollständig oder nicht bestätigt.');
  }
  const protectedIds = new Set();
  const protectedPaths = new Set();
  for (const entry of data.paths) {
    if (typeof entry !== 'string' || !entry.trim() || entry.includes('\0')) {
      throw Error('Duplikatbereinigung abgebrochen: Schutzdatei enthält ungültige Einträge.');
    }
    const base = path.basename(entry).split('.')[0].toLowerCase();
    if (/^[a-f0-9]{64}$/.test(base)) protectedIds.add(base);
    protectedPaths.add(normalizeMediaPath(entry));
    protectedPaths.add(canonicalMediaPath(entry));
  }
  return {
    isProtected(item) {
      if (protectedIds.has(item.sha256.toLowerCase())) return true;
      const full = join(root, item.file);
      return protectedPaths.has(normalizeMediaPath(full)) || protectedPaths.has(canonicalMediaPath(full));
    }
  };
}
function readCatalogSafe() {
  if (!fs.existsSync(catalog)) return [];
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(catalog, 'utf8')); } catch {
    throw Error('Meme-Katalog (Katalog.json) ist beschädigt (ungültiges JSON). Keine Dateien verändert.');
  }
  if (!Array.isArray(parsed)) {
    throw Error('Meme-Katalog (Katalog.json) hat ein ungültiges Format. Keine Dateien verändert.');
  }
  return parsed;
}
if (process.argv.includes('--check-images') || process.argv.includes('--dedupe-images')) {
  const dedupe = process.argv.includes('--dedupe-images');
  const localTrash = process.argv.includes('--local-trash');
  const allowRunning = process.argv.includes('--allow-running');
  if (dedupe && !allowRunning && checkLock()) {
    console.error('Import läuft bereits. Bitte zuerst Stopp.cmd ausführen.');
    process.exitCode = 1;
    return;
  }
  const protectIdx = process.argv.indexOf('--protect-file');
  let protection = { isProtected: () => false };
  if (dedupe || protectIdx !== -1) {
    try {
      const protectPath = protectIdx !== -1 ? process.argv[protectIdx + 1] : null;
      protection = loadProtectionFile(protectPath);
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
      return;
    }
  }
  let items;
  try {
    items = readCatalogSafe();
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
    return;
  }
  loadPreviewCache();
  const images = available(items);
  const errors = [], matches = [];
  const keepKeys = new Set(items.filter(i => diskPath(i)).map(i => i.sha256));
  prepare(new Map(images.map(i => [i.sha256, join(root, i.file)])), errors, keepKeys);
  const kept = [];
  const buckets = new Map();
  const bucketKey = (p) => (p && p.ratio > 0 ? Math.round(Math.log(p.ratio) / 0.005) : null);
  const toDelete = [];
  for (const item of images) {
    const prev = previews.get(item.sha256);
    const bKey = bucketKey(prev);
    let otherIdx = -1;
    if (bKey !== null) {
      for (const delta of [-1, 0, 1]) {
        const list = buckets.get(bKey + delta);
        if (!list) continue;
        for (const idx of list) {
          if (similar(prev, previews.get(kept[idx].sha256))) { otherIdx = idx; break; }
        }
        if (otherIdx !== -1) break;
      }
    }
    if (otherIdx !== -1) {
      let keep = kept[otherIdx], dup = item;
      const keepProt = protection.isProtected(keep);
      const dupProt = protection.isProtected(dup);
      if (keepProt && dupProt) continue;
      if (dupProt && !keepProt) {
        kept[otherIdx] = item;
        dup = keep;
        keep = item;
      }
      matches.push([keep.name, dup.name]);
      if (dedupe && !errors.length) toDelete.push({ keep, dup, src: join(root, dup.file) });
    } else {
      const idx = kept.length;
      kept.push(item);
      if (bKey !== null) {
        let list = buckets.get(bKey);
        if (!list) { list = []; buckets.set(bKey, list); }
        list.push(idx);
      }
    }
  }
  let moved = 0;
  const removedShas = new Set();
  if (dedupe && toDelete.length) {
    if (localTrash) {
      for (const { keep, dup, src } of toDelete) {
        const dest = join(root, 'Papierkorb', dup.file);
        if (fs.existsSync(src) && !fs.existsSync(dest)) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.renameSync(src, dest);
          mergeMetadata(keep, dup);
          moved++;
        }
      }
    } else {
      const existing = toDelete.filter(e => fs.existsSync(e.src));
      const res = moveToWindowsRecycleBin(existing.map(e => e.src));
      if (res.error) errors.push(res.error);
      for (const { keep, dup, src } of existing) {
        if (res.moved.has(src)) {
          mergeMetadata(keep, dup);
          removedShas.add(dup.sha256);
          previews.delete(dup.sha256);
          moved++;
        }
      }
    }
  }
  if (dedupe && moved > 0) {
    const nextItems = removedShas.size ? items.filter(i => !removedShas.has(i.sha256)) : items;
    fs.writeFileSync(catalog + '.tmp', JSON.stringify(nextItems, null, 2));
    fs.renameSync(catalog + '.tmp', catalog);
    if (removedShas.size) savePreviewCache(new Set(nextItems.filter(i => diskPath(i)).map(i => i.sha256)));
  }
  const result = dedupe
    ? { checked: images.filter(i => previews.get(i.sha256)).length, moved, trash: localTrash ? 'Papierkorb' : 'Windows-Papierkorb', errors, matches }
    : { checked: images.filter(i => previews.get(i.sha256)).length, errors, matches };
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = errors.length ? 1 : 0;
  return;
}

async function scan() {
  const items = readCatalogSafe();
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
      similar(previews.get(sha256),previews.get(i.sha256)) && diskPath(i));
    const item = index.get(sha256) || duplicate || {
      sha256, file: 'Medien/' + sha256 + ext, type: formats.get(ext),
      name: path.basename(file).replace(/^\d+_\d+_/, '') || sha256, sources: [], tags: [], favorite: false
    };
    if (!/^Medien\/[a-f0-9]{64}\.\w+$/.test(item.file)) throw Error('Ungültiger Katalogpfad');
    const target = join(root, item.file);
    const trashedTarget = join(root, 'Papierkorb', item.file);
    if (fs.existsSync(trashedTarget)) {
      if (attachmentKey) known.add(attachmentKey);
      seen.set(file, { signature, target: trashedTarget });
      return;
    }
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
  const manualExports = entries(inbox).filter(f=>f.isDirectory() && /^Export-[a-f0-9]{64}$/.test(f.name))
    .map(f=>({name:f.name,manual:true,dir:join(inbox,f.name)}));
  for (const folder of entries(exportsDir).filter(f => f.isDirectory() && /memes|general|deadlock-chat/i.test(f.name)).concat([{name:'Eingang',manual:true,dir:inbox}],manualExports)) {
    const dir = folder.manual ? folder.dir : join(exportsDir, folder.name);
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
  const active = available(items);
  const trashed = items.filter(i => stillCatalogPath(i) && fs.existsSync(join(root, 'Papierkorb', i.file)));
  const candidates = [...active, ...trashed];
  const incoming = queued.filter(q => still(q.file) && !index.has(q.sha256));
  if (incoming.length) {
    const files = new Map(candidates.map(i => [i.sha256, diskPath(i)]));
    for (const q of incoming) files.set(q.sha256, q.file);
    const keepKeys = new Set(files.keys());
    prepare(files, errors, keepKeys);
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

loadPreviewCache();
for (const dir of [library, inbox, ...Array.from(channels.values(), name => join(inbox, name))]) {
  fs.mkdirSync(dir, { recursive: true });
}
if (checkLock()) {
  console.log('Import läuft bereits.');
  process.exit(0);
}
try {
  fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
} catch (error) {
  if (error && error.code === 'EEXIST') {
    console.log('Import läuft bereits.');
    process.exit(0);
  }
  throw error;
}
process.on('exit', () => {
  try {
    if (fs.existsSync(lock) && fs.readFileSync(lock, 'utf8').trim() === String(process.pid)) fs.unlinkSync(lock);
  } catch {}
});
fs.rmSync(stop, { force: true });
async function tick() {
  const expired = deadline && Date.now() >= deadline;
  if (fs.existsSync(stop)) {
    const file = join(root,'Status.json');
    try {
      if (fs.existsSync(file)) fs.writeFileSync(file,JSON.stringify({...JSON.parse(fs.readFileSync(file,'utf8')),watching:false}));
    } catch {}
    return;
  }
  let pending;
  try { pending = await scan(); }
  catch (error) {
    seen.clear();
    fs.writeFileSync(join(root,'Status.json'),JSON.stringify({time:new Date(),watching:watch,errors:[error.message]}));
    if (!watch) process.exitCode = 1;
  }
  if (deadline && ((Date.now() >= deadline && !pending) || Date.now() >= deadline + 30000)) {
    const file = join(root, 'Status.json');
    try {
      if (fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), watching: false }));
    } catch {}
    return;
  }
  if ((watch && !expired) || pending) setTimeout(tick, pending ? 300 : (deadline ? 2500 : 10000));
}
tick();
