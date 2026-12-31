// Zielpegel für Stimme, Game-Sound und Musik. Reine Rechnung, ohne Premiere.
const VOICE = -16; // LUFS der Stimme; Game und Musik liegen um den gewählten Abstand darunter
const STEMS = { Gameplay: "game", Stimme: "mic", "Stream Mix": "mix" };
const ROLES = { mic: "Mikrofon", game: "Game-Sound", music: "Musik", mix: "Stream Mix", vod: "Twitch-VOD", sfx: "Soundeffekt" };
const VIDEO = /\.(mp4|mkv|mov|ts|m2ts|flv|webm|avi)$/i;

// Gleiche Quelle auf A1 bis A3 = OBS-Aufnahme: Gameplay, Stream Mix, Mikrofon.
// Liegt der Ton des Videos nur auf der ersten Spur, ist es ein VOD: Stimme und Game sind schon gemischt.
function guess(info) {
  const out = {}, at = (i) => info.tracks.find((t) => t.index === i && !t.music), a = at(0), b = at(1), c = at(2);
  for (const t of info.tracks) if (t.music) out[t.index] = "music"; else if (/(^|[\\/])Like-Abo-Glocke\.wav$/i.test(t.file)) out[t.index] = "sfx";
  // Im Short nur nach dem Trennen: dann heißen die Clips „TON_… · Gameplay/Stimme/Stream Mix“.
  if (info.isShort) { for (const t of info.tracks) if (STEMS[t.stem]) out[t.index] = STEMS[t.stem]; }
  else if (a && b && c && a.file && a.file === b.file && a.file === c.file) { out[0] = "game"; out[1] = "mix"; out[2] = "mic"; }
  else {
    const first = info.tracks.find((t) => !t.music);
    if (first && VIDEO.test(first.file) && !info.tracks.some((t) => t !== first && t.file === first.file)) out[first.index] = "vod";
  }
  return out;
}
// Fünf Ausschnitte zu 20 s, verteilt über den Bereich, in dem die Spur Clips hat; kurze Bereiche ganz.
function ranges(from, to) {
  if (to - from <= 100) return [[from, to]];
  return Array.from({ length: 5 }, (_, i) => { const mid = from + (to - from) * (i + 0.5) / 5; return [mid - 10, mid + 10]; });
}
// tracks: { index, role, lufs, peak, db }. Liefert die Änderung je Spur in dB.
function balance(tracks, quieter) {
  // Beim VOD bleibt das Video unverändert, nur Musik und Soundeffekte richten sich danach.
  const vod = tracks.find((t) => t.role === "vod");
  const target = vod ? { music: vod.lufs - quieter.music, sfx: vod.lufs - quieter.sfx } : { mic: VOICE, game: VOICE - quieter.game, music: VOICE - quieter.music, sfx: VOICE - quieter.sfx };
  // Spitzen bleiben unter -3 dBFS: gemessen sind nur Ausschnitte, und die Spuren addieren sich. Premiere erlaubt höchstens +15 dB.
  const room = (t) => Math.min(-3 - t.peak, 15 - t.db), down = (v) => Math.floor(v * 10 + 1e-6) / 10;
  let shift = 0;
  if (!vod) for (const t of tracks) if (t.role === "mic") shift = Math.min(shift, room(t) - (VOICE - t.lufs));
  // Ist die Stimme begrenzt, rücken Game und Musik mit, damit die Abstände stimmen.
  return tracks.filter((t) => target[t.role] !== undefined).map((t) => ({ index: t.index, delta: Math.max(-79, down(Math.min(target[t.role] + shift - t.lufs, room(t)))) }));
}
module.exports = { ROLES, VOICE, guess, ranges, balance };
