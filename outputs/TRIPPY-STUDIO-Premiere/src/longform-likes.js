// Like/Abo automatisch verteilen: immer am Anfang und am Ende, die Mitte erst bei längeren Videos.
const AUTO = [[60, 1], [15 * 60, 2], [Infinity, 3]];
const NEAR = 30;

// Liefert die Startzeiten in Sekunden. end: Videolänge, length: Dauer einer Einblendung, wanted: 0 = automatisch.
function spread(end, length, wanted) {
  const count = wanted || AUTO.find(([limit]) => end < limit)[1];
  // Nicht in den Einstieg und nicht in die letzten Sekunden: je 6 % der Länge, mindestens 8 und höchstens 45 s.
  const edge = Math.min(45, Math.max(8, end * 0.06)), first = edge, last = end - edge - length;
  if (last < 0 || (count > 1 && last - first < (count - 1) * (length + 10)))
    throw Error("Das Video ist für " + count + " Einblendung" + (count > 1 ? "en" : "") + " zu kurz.");
  if (count === 1) return [Math.min(first, last)];
  return Array.from({ length: count }, (_, i) => first + (last - first) * i / (count - 1));
}
// Zeiten weglassen, an denen schon eine Einblendung liegt.
const missing = (times, present) => times.filter((t) => !present.some((p) => Math.abs(p - t) < NEAR));
const clock = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
module.exports = { spread, missing, clock };
