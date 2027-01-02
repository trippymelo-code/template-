// Eigene Tode im Match: Was davon aus dem Video kann. Alle Zeiten in Sekunden.
const BEFORE = 3, AFTER = 2; // Der Tod selbst und der Wiedereinstieg bleiben sichtbar. before/after am Tod gehen vor; negativ = außerhalb des berechneten Todes, denn Matchzeiten sind auf Sekunden gerundet.
const own = (d) => ({ ...(Number.isFinite(d.before) ? { before: d.before } : {}), ...(Number.isFinite(d.after) ? { after: d.after } : {}) });
const keep = (d) => ({ before: Number.isFinite(d.before) ? d.before : BEFORE, after: Number.isFinite(d.after) ? d.after : AFTER });
// Tode mit Beginn und Respawn nach Spieluhr. Endet das Match vor dem Respawn, bleibt die Stelle im Video: dort liegt das Spielende.
function deaths(player, end) {
  return ((player && player.death_details) || [])
    .filter((d) => d && Number.isFinite(d.game_time_s) && d.death_duration_s > 0)
    .map((d) => ({ at: d.game_time_s, until: d.game_time_s + d.death_duration_s, ...own(d) }))
    .filter((d) => !(end > 0) || d.until < end).sort((a, b) => a.at - b.at);
}
// Schnittbereich in Aufnahmezeit; inVideo rechnet Spielpausen ein. null, wenn nichts übrig bleibt.
function span(death, inVideo) {
  const k = keep(death), from = inVideo(death.at) + k.before, to = inVideo(death.until) - k.after;
  return to - from >= 1 ? [from, to] : null;
}
// Käufe während des Todes erscheinen nach dem Schnitt, sonst fielen sie weg.
function rescue(time, list, inVideo) {
  const at = inVideo(time);
  for (const d of list) { const s = span(d, inVideo); if (s && at >= s[0] - 0.05 && at < s[1]) return s[1] + 0.02; }
  return undefined;
}
// Ältere gespeicherte Matches kennen die Todeszeiten noch nicht.
const complete = (info) => info.players.every((p) => !p.deaths || Array.isArray(p.death_details));
module.exports = { deaths, own, keep, span, rescue, complete };
