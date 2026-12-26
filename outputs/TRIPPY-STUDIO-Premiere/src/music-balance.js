// Zielpegel für Stimme, Game-Sound und Musik. Reine Rechnung, ohne Premiere.
const VOICE = -16; // LUFS der Stimme; Game und Musik liegen um den gewählten Abstand darunter
const ROLES = { mic: "Mikrofon", game: "Game-Sound", music: "Musik", mix: "Stream Mix" };

// Gleiche Quelle auf A1 bis A3 = OBS-Aufnahme: Gameplay, Stream Mix, Mikrofon.
function guess(info) {
  const out = {}, at = (i) => info.tracks.find((t) => t.index === i && !t.music), a = at(0), b = at(1), c = at(2);
  for (const t of info.tracks) if (t.music) out[t.index] = "music";
  if (info.isShort) { if (a) out[0] = "game"; if (b) out[1] = "mic"; if (at(5)) out[5] = "mix"; }
  else if (a && b && c && a.file && a.file === b.file && a.file === c.file) { out[0] = "game"; out[1] = "mix"; out[2] = "mic"; }
  return out;
}
// Fünf Ausschnitte zu 20 s, über das Video verteilt; kurze Videos ganz.
function ranges(end) {
  if (end <= 100) return [[0, end]];
  return Array.from({ length: 5 }, (_, i) => { const mid = end * (i + 0.5) / 5; return [mid - 10, mid + 10]; });
}
// tracks: { index, role, lufs, peak, db }. Liefert die Änderung je Spur in dB.
function balance(tracks, quieter) {
  const target = { mic: VOICE, game: VOICE - quieter.game, music: VOICE - quieter.music };
  // Spitzen bleiben unter -1 dBFS, Premiere erlaubt höchstens +15 dB.
  const room = (t) => Math.min(-1 - t.peak, 15 - t.db), down = (v) => Math.floor(v * 10 + 1e-6) / 10;
  let shift = 0;
  for (const t of tracks) if (t.role === "mic") shift = Math.min(shift, room(t) - (VOICE - t.lufs));
  // Ist die Stimme begrenzt, rücken Game und Musik mit, damit die Abstände stimmen.
  return tracks.filter((t) => target[t.role] !== undefined).map((t) => ({ index: t.index, delta: down(Math.min(target[t.role] + shift - t.lufs, room(t))) }));
}
module.exports = { ROLES, VOICE, guess, ranges, balance };
