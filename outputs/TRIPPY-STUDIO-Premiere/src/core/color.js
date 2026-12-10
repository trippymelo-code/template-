// 0.1.16: Auto-Farbkorrektur. Wertet Einzelbilder des Quellclips aus (Helligkeitsverteilung,
// Farbstich, Sättigung) und leitet daraus Lumetri-Werte ab. Regelbasiert und offline;
// die Werte sind ein Startpunkt, den man unter „Manuell anpassen“ nachjustiert.
const keys = ["lcExposure", "lcContrast", "lcHighlights", "lcShadows", "lcTemperature", "lcTint", "lcSaturation", "lcVibrance", "lcSharpen"];
const neutral = { lcExposure: 0, lcContrast: 0, lcHighlights: 0, lcShadows: 0, lcTemperature: 0, lcTint: 0, lcSaturation: 100, lcVibrance: 0, lcSharpen: 0 };
const looks = {
  Neutral: { ...neutral },
  "Gaming kräftig": { ...neutral, lcContrast: 15, lcHighlights: -10, lcShadows: 10, lcSaturation: 110, lcVibrance: 25, lcSharpen: 15 },
  "Kino warm": { ...neutral, lcContrast: 10, lcHighlights: -15, lcShadows: 5, lcTemperature: 12, lcSaturation: 95 },
  "Kühl & klar": { ...neutral, lcContrast: 8, lcTemperature: -12, lcVibrance: 10, lcSharpen: 10 },
};
// frames: RGBA-Pixeldaten (z. B. aus getImageData), beliebig viele.
function analyze(frames) {
  const hist = new Float64Array(256);
  let n = 0, r = 0, g = 0, b = 0, sat = 0;
  for (const d of frames)
    for (let i = 0; i + 3 < d.length; i += 4) {
      const R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255;
      hist[Math.min(255, Math.round((0.2126 * R + 0.7152 * G + 0.0722 * B) * 255))]++;
      r += R; g += G; b += B;
      const max = Math.max(R, G, B), min = Math.min(R, G, B);
      sat += max ? (max - min) / max : 0;
      n++;
    }
  if (!n) throw Error("Keine Bilddaten für die Auto-Korrektur.");
  const pct = (p) => {
    let acc = 0;
    for (let i = 0; i < 256; i++) if ((acc += hist[i]) >= p * n) return i / 255;
    return 1;
  };
  return { p02: pct(0.02), p10: pct(0.1), p50: pct(0.5), p98: pct(0.98), r: r / n, g: g / n, b: b / n, sat: sat / n };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function autoLook(st) {
  const gray = Math.max(0.05, (st.r + st.g + st.b) / 3);
  return {
    // Mittlere Helligkeit Richtung 42 %, Kontrast auf eine Spreizung von ~88 %.
    lcExposure: Math.round(clamp(Math.log2(0.42 / Math.max(0.02, st.p50)) * 0.5, -1.5, 1.5) * 100) / 100,
    lcContrast: Math.round(clamp((0.88 - (st.p98 - st.p02)) * 80, -20, 40)),
    // Ausgefressene Lichter zurückholen, zugelaufene Tiefen öffnen.
    lcHighlights: st.p98 > 0.95 ? Math.round(clamp(-(st.p98 - 0.9) * 300, -50, 0)) : 0,
    lcShadows: st.p10 < 0.06 ? Math.round(clamp((0.06 - st.p10) * 400, 0, 40)) : 0,
    // Farbstich nur teilweise ausgleichen; Spiele haben oft gewollte Farbstimmungen.
    lcTemperature: Math.round(clamp(((st.b - st.r) / gray) * 40, -25, 25)),
    lcTint: Math.round(clamp(((st.g - (st.r + st.b) / 2) / gray) * 40, -20, 20)),
    lcSaturation: Math.round(clamp(100 + (0.32 - st.sat) * 100, 90, 130)),
    lcVibrance: Math.round(clamp((0.35 - st.sat) * 80, 0, 25)),
    lcSharpen: 10,
  };
}
function describe(v) {
  const sign = (x) => (x > 0 ? "+" : "") + x;
  return "Belichtung " + sign(v.lcExposure) + ", Kontrast " + sign(v.lcContrast) + ", Temperatur " + sign(v.lcTemperature) + ", Sättigung " + v.lcSaturation;
}
module.exports = { keys, neutral, looks, analyze, autoLook, describe };
