const { validate, pack, unpack, preset } = require("./model");
const key = "trippy.library.v1";
function read() {
  const raw = localStorage.getItem(key);
  if (!raw) return { version: 1, last: preset(), entries: [], profiles: [] };
  const data = JSON.parse(raw);
  if (
    data.version !== 1 ||
    !Array.isArray(data.entries) ||
    !Array.isArray(data.profiles)
  )
    throw Error("Lokale Preset-Bibliothek ist beschädigt.");
  data.last = validate(data.last);
  for (const entry of data.entries) entry.settings = validate(entry.settings);
  return data;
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
module.exports = { read, persist, nameOf, find, add, rename, pack, unpack };
