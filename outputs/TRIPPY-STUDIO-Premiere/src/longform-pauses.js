// Pausen im Match: Die Spieluhr steht, die Aufnahme läuft weiter. Alle Käufe danach liegen im Video entsprechend später.
// Ergebnis: [{ at, length }] nach Spielzeit; null, wenn Pausen bekannt sind, aber ohne Zeiten gespeichert wurden.
function pauses(info) {
  const raw = Array.isArray(info.match_pauses) ? info.match_pauses : [], out = [];
  for (const p of raw) {
    if (!p || !Number.isFinite(p.game_time_s)) return null;
    if (!(p.pause_duration_s > 0)) continue; // Beginn der Pause; die Länge steht im Eintrag zum Fortsetzen
    // Der Dienst liefert ganze Sekunden, im Mittel fehlt eine halbe.
    const same = out.find((x) => x.at === p.game_time_s), length = p.pause_duration_s + 0.5;
    if (same) { same.length += length; same.sure += p.pause_duration_s; } else out.push({ at: p.game_time_s, length, sure: p.pause_duration_s });
  }
  return out.sort((a, b) => a.at - b.at);
}
// Spielzeit → Zeit in der Aufnahme (ohne festen Versatz).
const real = (time, list) => list.reduce((sum, p) => (time > p.at ? sum + p.length : sum), time);
// Was sicher Pause ist, in Aufnahmezeit. Spieluhr und Pausenbeginn sind nur auf je 1 s genau, darum 2 s Abstand am Anfang.
const cuts = (list) => list.map((p) => [real(p.at, list) + 2, real(p.at, list) + p.sure]).filter(([a, b]) => b - a >= 1);
module.exports = { pauses, real, cuts };
