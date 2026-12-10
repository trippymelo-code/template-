const { validate, pack, unpack, preset, styleKeys, migrate } = require("./model");
const key = "trippy.library.v1";
function read() {
  const raw = localStorage.getItem(key);
  if (!raw) return styles({ version: 1, last: preset(), entries: [], profiles: [] });
  const data = JSON.parse(raw);
  if (
    data.version !== 1 ||
    !Array.isArray(data.entries) ||
    !Array.isArray(data.profiles)
  )
    throw Error("Lokale Preset-Bibliothek ist beschädigt.");
  data.last = validate(data.last);
  for (const entry of data.entries) entry.settings = validate(entry.settings);
  return styles(data);
}
// 0.1.16: Stil-Presets je Gruppe (Textstil, Farbkorrektur) und das jeweilige Standard-Preset.
function pickStyle(kind, settings) {
  const clean = validate({ ...preset(), ...migrate(settings) });
  return Object.fromEntries(styleKeys[kind].map((k) => [k, clean[k]]));
}
function styles(data) {
  if (!data.styles || typeof data.styles !== "object") data.styles = {};
  if (!data.defaults || typeof data.defaults !== "object") data.defaults = {};
  for (const kind of Object.keys(styleKeys)) {
    if (!Array.isArray(data.styles[kind])) data.styles[kind] = [];
    for (const entry of data.styles[kind]) entry.values = pickStyle(kind, entry.values);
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
