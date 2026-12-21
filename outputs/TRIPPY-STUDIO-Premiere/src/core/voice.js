// 0.2.31: Stimmeffekte – Regler, Grenzen und gespeicherte Werte.
const KEY = "trippy.voice.v1";
const DURATION = { key: "duration", label: "Dauer", unit: "s", min: 0.2, max: 20, step: 0.1, value: 2 };
const EFFECTS = [
  { id: "reverb", name: "Reverb", color: "#60a5fa", description: "Legt Hall auf die Stimme.", fields: [DURATION,
    { key: "hall", label: "Hall", unit: "%", min: 1, max: 100, step: 1, value: 40 },
    { key: "decay", label: "Nachhall", unit: "s", min: 0.2, max: 10, step: 0.1, value: 2.5 }] },
  { id: "demon", name: "Demon Voice", color: "#f87171", description: "Macht die Stimme tiefer.", fields: [DURATION,
    { key: "depth", label: "Halbtöne", unit: "", min: 3, max: 12, step: 1, value: 6 },
    { key: "hall", label: "Hall", unit: "%", min: 0, max: 100, step: 1, value: 0 }] },
  { id: "slow", name: "Slow Pitch", color: "#c084fc", description: "Lässt die Stimme langsam tiefer werden.", fields: [DURATION,
    { key: "depth", label: "Halbtöne", unit: "", min: 1, max: 12, step: 1, value: 5 }], curve: true },
];
const effect = (id) => {
  const e = EFFECTS.find((x) => x.id === id);
  if (!e) throw Error("Unbekannter Stimmeffekt.");
  return e;
};
function clean(id, raw = {}) {
  const e = effect(id), out = {};
  for (const f of e.fields) {
    const text = String(raw[f.key] ?? f.value).trim().replace(",", "."), n = Number(text);
    if (!text || !Number.isFinite(n) || n < f.min || n > f.max)
      throw Error(`${e.name}: ${f.label} nur von ${f.min} bis ${f.max}${f.unit && " " + f.unit}.`);
    out[f.key] = n;
  }
  if (e.curve) out.curve = raw.curve === "late" ? "late" : "even";
  return out;
}
function read(storage = localStorage) {
  let saved = null;
  try { saved = JSON.parse(storage.getItem(KEY) || "null"); } catch (_) {}
  return Object.fromEntries(EFFECTS.map(({ id }) => {
    try { return [id, clean(id, saved?.[id] || {})]; } catch (_) { return [id, clean(id)]; }
  }));
}
const save = (prefs, storage = localStorage) => storage.setItem(KEY, JSON.stringify(prefs));
// Auftrag für den Host. Ohne getrennte Stimme ist eine bewusste Spurwahl nötig.
function plan(id, values, playhead, tracks, chosen) {
  const voice = tracks.find((t) => t.role === "Stimme");
  const track = voice ? voice.index : chosen === "" || chosen == null ? null : Number(chosen);
  if (track === null)
    throw Error("Dieser Short hat keine getrennte Stimme. Unter „Stimme“ eine Tonspur wählen; der Effekt wirkt dann auf deren gesamten Ton.");
  if (!tracks.some((t) => t.index === track)) throw Error("Die gewählte Tonspur ist im Short leer.");
  const v = clean(id, values);
  return { effect: id, at: playhead, track, whole: !voice, duration: v.duration, depth: v.depth || 0,
    hall: v.hall || 0, decay: v.decay || 2.5, curve: v.curve || "even" };
}
module.exports = { EFFECTS, KEY, clean, read, save, plan };
