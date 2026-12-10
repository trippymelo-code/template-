// 0.1.25: Installierte Windows-Schriften auslesen (Familienname, Schriftschnitt, kursiv, PostScript-Name).
// Gelesen werden nur die Tabellenköpfe „name“ und „OS/2“, nicht die ganzen Dateien.
const { disk, path, nativeRequire } = require("./bridge");

function reader(fd) {
  return (offset, length) => {
    const b = new Uint8Array(length);
    const n = disk.readSync(fd, b, 0, length, offset);
    if (n < length) throw Error("Schriftdatei zu kurz.");
    return new DataView(b.buffer);
  };
}
function utf16(view, off, len) {
  let s = "";
  for (let i = 0; i + 1 < len; i += 2) s += String.fromCharCode(view.getUint16(off + i));
  return s;
}
function latin(view, off, len) {
  let s = "";
  for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(off + i));
  return s;
}
function face(read, base) {
  const head = read(base, 12), count = head.getUint16(4), dir = read(base + 12, 16 * count), tables = {};
  for (let i = 0; i < count; i++) {
    const tag = latin(dir, 16 * i, 4);
    tables[tag] = { offset: dir.getUint32(16 * i + 8), length: dir.getUint32(16 * i + 12) };
  }
  if (!tables.name) return null;
  const t = tables.name, view = read(t.offset, Math.min(t.length, 65535));
  const n = view.getUint16(2), store = view.getUint16(4), names = {}, rank = {};
  for (let i = 0; i < n; i++) {
    const r = 6 + 12 * i;
    if (r + 12 > view.byteLength) break;
    const platform = view.getUint16(r), lang = view.getUint16(r + 4), id = view.getUint16(r + 6),
      len = view.getUint16(r + 8), off = store + view.getUint16(r + 10);
    if (![1, 2, 4, 6, 16, 17].includes(id) || off + len > view.byteLength) continue;
    const score = platform === 3 ? (lang === 0x409 ? 3 : 2) : platform === 1 && lang === 0 ? 1 : 0;
    if (!score || (rank[id] || 0) >= score) continue;
    rank[id] = score;
    names[id] = platform === 3 ? utf16(view, off, len) : latin(view, off, len);
  }
  let weight = 400, italic = /italic|oblique|kursiv/i.test(names[17] || names[2] || "");
  if (tables["OS/2"] && tables["OS/2"].length >= 64) {
    const os2 = read(tables["OS/2"].offset, 64);
    weight = os2.getUint16(4) || 400;
    italic = italic || (os2.getUint16(62) & 1) === 1;
  }
  const family = (names[16] || names[1] || "").trim();
  return family && !family.startsWith(".") ? { family, weight: Math.min(900, Math.max(100, weight)), italic, ps: names[6] || "" } : null;
}
function scan(file) {
  const fd = disk.openSync(file, "r");
  try {
    const read = reader(fd), head = read(0, 12), out = [];
    if (latin(head, 0, 4) === "ttcf") {
      const fonts = Math.min(head.getUint32(8), 64), offsets = read(12, 4 * fonts);
      for (let i = 0; i < fonts; i++) { const f = face(read, offsets.getUint32(4 * i)); if (f) out.push(f); }
    } else {
      const f = face(read, 0);
      if (f) out.push(f);
    }
    return out;
  } finally { disk.closeSync(fd); }
}
let cache = null;
// Map Familie → Liste der Schnitte. Fehlerhafte Dateien werden übersprungen.
function installedFonts() {
  if (cache) return cache;
  cache = new Map();
  let env = {};
  try { env = nativeRequire("process").env || {}; } catch (e) { env = (typeof process !== "undefined" && process.env) || {}; }
  const dirs = [path.join(env.WINDIR || "C:\\Windows", "Fonts")];
  if (env.LOCALAPPDATA) dirs.push(path.join(env.LOCALAPPDATA, "Microsoft", "Windows", "Fonts"));
  for (const dir of dirs) {
    let files = [];
    try { files = disk.readdirSync(dir); } catch (e) { continue; }
    for (const name of files) {
      if (!/\.(ttf|otf|ttc)$/i.test(name)) continue;
      let faces = [];
      try { faces = scan(path.join(dir, name)); } catch (e) { continue; }
      for (const f of faces) {
        if (!cache.has(f.family)) cache.set(f.family, []);
        cache.get(f.family).push(f);
      }
    }
  }
  return cache;
}
function families() {
  return [...installedFonts().keys()].sort((a, b) => a.localeCompare(b, "de"));
}
// Nächstliegender Schnitt einer Familie, z. B. für den PostScript-Namen der Premiere-Textebene.
function closestFace(family, weight, italic) {
  const list = installedFonts().get(family);
  if (!list || !list.length) return null;
  return list.slice().sort((a, b) =>
    (a.italic !== !!italic) - (b.italic !== !!italic) || Math.abs(a.weight - weight) - Math.abs(b.weight - weight))[0];
}
module.exports = { installedFonts, families, closestFace, scan };
