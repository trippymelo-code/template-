const { validate, pack, unpack, preset, styleKeys, migrate } = require("./model");
const key = "trippy.library.v1";
const empty = () => ({ version: 1, last: preset(), entries: [], profiles: [] });
// 0.1.29: Ein ungültiger Wert (z. B. nach geänderten Reglergrenzen in einer neuen Version)
// darf den Panelstart nicht blockieren. Gültige Werte bleiben, ungültige fallen auf den Standard.
// Gibt null zurück, wenn die Einstellungen gar nicht zu retten sind (kein Objekt).
function repair(s, changed) {
  try { return validate(s); } catch (e) {}
  if (!s || typeof s !== "object") return null;
  changed.n++;
  try { s = migrate(s); } catch (e) {}
  let clean;
  try { clean = preset(s.layout); } catch (e) { clean = preset(); }
  for (const k of Object.keys(s)) {
    if (!(k in clean) || k === "layout") continue;
    try { clean = validate({ ...clean, [k]: s[k] }); } catch (e) {}
  }
  try { return validate(clean); } catch (e) { return validate(preset()); }
}
function read() {
  const raw = localStorage.getItem(key);
  if (!raw) return styles(empty());
  let data;
  try { data = JSON.parse(raw); } catch (e) { data = null; }
  if (
    !data || typeof data !== "object" ||
    data.version !== 1 ||
    !Array.isArray(data.entries) ||
    !Array.isArray(data.profiles)
  ) {
    try { localStorage.setItem(key + ".defekt", raw); } catch (e) {}
    const fresh = styles(empty());
    fresh.notice = "Preset-Bibliothek war beschädigt und wurde neu angelegt. Die alte Fassung ist unter „" + key + ".defekt“ gesichert.";
    return fresh;
  }
  const changed = { n: 0 };
  data.last = repair(data.last, changed) || preset();
  data.entries = data.entries.filter((entry) => {
    const settings = entry && typeof entry.name === "string" && repair(entry.settings, changed);
    if (!settings) { changed.n++; return false; }
    entry.settings = settings;
    return true;
  });
  styles(data, changed);
  if (changed.n) data.notice = "Gespeicherte Presets enthielten ungültige Werte und wurden angepasst (" + changed.n + ").";
  return data;
}
// 0.1.16: Stil-Presets je Gruppe (Textstil, Farbkorrektur) und das jeweilige Standard-Preset.
function pickStyle(kind, settings, changed) {
  const clean = changed ? repair({ ...preset(), ...migrate(settings) }, changed) : validate({ ...preset(), ...migrate(settings) });
  return Object.fromEntries(styleKeys[kind].map((k) => [k, clean[k]]));
}
function styles(data, changed) {
  if (!data.styles || typeof data.styles !== "object") data.styles = {};
  if (!data.defaults || typeof data.defaults !== "object") data.defaults = {};
  for (const kind of Object.keys(styleKeys)) {
    if (!Array.isArray(data.styles[kind])) data.styles[kind] = [];
    if (changed) {
      const before = data.styles[kind].length;
      data.styles[kind] = data.styles[kind].filter((e) => e && typeof e.name === "string" && e.values && typeof e.values === "object");
      changed.n += before - data.styles[kind].length;
    }
    for (const entry of data.styles[kind]) entry.values = pickStyle(kind, entry.values, changed);
    if (data.defaults[kind] && !find(data.styles[kind], data.defaults[kind])) delete data.defaults[kind];
  }
  return data;
}
// Werte der Standard-Presets auf Einstellungen anwenden.
function withDefaults(data, settings) {
  for (const kind of Object.keys(styleKeys)) {
    const entry = data.defaults[kind] && find(data.styles[kind], data.defaults[kind]);
    if (entry) Object.assign(settings, entry.values);
  }
  return settings;
}
function persist(data) {
  localStorage.setItem(key, JSON.stringify(data));
}
function nameOf(name) {
  name = String(name).trim();
  if (!name || name.length > 60)
    throw Error("Namen mit 1–60 Zeichen eingeben.");
  return name;
}
function find(entries, name) {
  return entries.find((e) => e.name.toLowerCase() === name.toLowerCase());
}
function add(entries, name, settings) {
  name = nameOf(name);
  if (find(entries, name)) throw Error("Name bereits vergeben.");
  entries.push({ name, settings: validate(settings) });
  return name;
}
function rename(entries, old, name) {
  name = nameOf(name);
  const entry = find(entries, old);
  if (!entry) throw Error("Gespeichertes Preset auswählen.");
  const taken = find(entries, name);
  if (taken && taken !== entry) throw Error("Name bereits vergeben.");
  entry.name = name;
  return name;
}
module.exports = { read, persist, nameOf, find, add, rename, pack, unpack, pickStyle, withDefaults };
