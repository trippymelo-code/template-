// Whoosh für den Übergang vom Intro ins Match: selbst erzeugt, daher ohne Lizenzfragen.
const { encode } = require("./wav");
const RATE = 48000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// low/high: Bereich der Filterfahrt in Hz. narrow: kleiner = schmaler, pfeifender. rise/fall: Steilheit vor und nach dem Höhepunkt.
// body/air: Anteil tiefer und mittlerer Töne. size: Länge und Höhepunkt in s, passend zum Verlauf. sub: tiefer Schlag am Höhepunkt. room: Anteil und Dauer des Raumklangs.
const KINDS = {
  soft: { name: "Weich", low: 240, high: 1500, narrow: 1.3, rise: 2, fall: 1.8, sub: 0, room: [0.3, 0.9], size: (f) => { const l = clamp(f * 1.1 + 0.8, 1.8, 6); return [l, l * 0.5]; } },
  swish: { name: "Schnell", low: 500, high: 5200, narrow: 0.75, rise: 3, fall: 2.6, sub: 0, room: [0.18, 0.4], size: () => [1.2, 0.42] },
  deep: { name: "Tief", low: 70, high: 480, narrow: 1.4, body: 0.6, air: 0.6, rise: 2.4, fall: 1.6, sub: 0.4, room: [0.35, 1.4], size: (f) => { const l = clamp(f + 1.4, 2.4, 6); return [l, l * 0.42]; } },
  riser: { name: "Aufbauend", low: 300, high: 6500, narrow: 0.9, rise: 3.2, fall: 5, sub: 0.3, room: [0.4, 1.2], size: (f) => { const l = clamp(f * 1.1 + 1, 2.2, 6); return [l, l * 0.68]; } },
};
const pick = (kind) => KINDS[kind] || KINDS.soft;
// Der Höhepunkt liegt dort, wo das Bild am schnellsten klar wird.
function shape(fade, kind) { const [length, peak] = pick(kind).size(fade); return { length, peak }; }

// Rosa Rauschen (Paul Kellet) klingt nach Luft, weißes nach Zischen.
function pink(seed) {
  let s = seed, a = 0, b = 0, c = 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const w = s / 2147483648 - 1;
    a = 0.99765 * a + 0.099046 * w; b = 0.963 * b + 0.2965164 * w; c = 0.57 * c + 1.0526913 * w;
    return (a + b + c + 0.1848 * w) * 0.25;
  };
}
// Kleiner Raum: vier gedämpfte Echos je Kanal, links und rechts verschieden lang.
function room(data, side, seconds) {
  const wet = new Float32Array(data.length);
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const d = Math.round((ms + side * 1.3) * RATE / 1000), back = Math.pow(0.001, d / RATE / seconds), line = new Float32Array(d); let damp = 0;
    for (let i = 0, p = 0; i < data.length; i++) { const y = line[p]; damp = y * 0.7 + damp * 0.3; line[p] = data[i] + damp * back; wet[i] += y * 0.25; if (++p === d) p = 0; }
  }
  return wet;
}
function whoosh(fade, kind) {
  const k = pick(kind), { length, peak } = shape(fade, kind), n = Math.round(length * RATE), out = [];
  const swell = (t) => (t < peak ? Math.pow(Math.sin(Math.PI / 2 * t / peak), k.rise) : Math.pow(Math.cos(Math.PI / 2 * (t - peak) / (length - peak)), k.fall));
  for (let c = 0; c < 2; c++) {
    const noise = pink(20261227 + c * 7919), data = new Float32Array(n); let z1 = 0, z2 = 0, phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, level = swell(t), move = (t - peak) / length;
      // Filter fährt gleichmäßig in Tonhöhen, nicht in Hertz; nach dem Höhepunkt fällt er etwas tiefer als am Anfang.
      const f = k.low * Math.pow(k.high / k.low, Math.sqrt(level)) * (move > 0 ? 1 - 0.3 * move : 1);
      const g = Math.tan(Math.PI * f / RATE), a = 1 / (1 + g * (g + k.narrow)), x = noise(), v3 = x - z2, band = a * z1 + g * a * v3, low = z2 + g * band;
      z1 = 2 * band - z1; z2 = 2 * low - z2;
      const pan = clamp(move * 2.2, -1, 1), side = Math.sqrt((1 + (c ? pan : -pan) * 0.6) / 1.6); // zieht von links nach rechts vorbei
      let v = level * side * ((k.air || 1) * k.narrow * band + (k.body || 0.25) * low);
      if (k.sub) { const at = t - peak + 0.04; if (at > 0) { phase += 2 * Math.PI * (42 + 50 * Math.exp(-at * 7)) / RATE; v += 0.3 * k.sub * Math.sin(phase) * Math.min(1, at / 0.04) * Math.exp(-at * 4.5); } }
      data[i] = v;
    }
    const wet = room(data, c, k.room[1]); for (let i = 0; i < n; i++) data[i] = (data[i] + k.room[0] * wet[i]) * Math.min(1, (n - 1 - i) / (0.2 * n));
    out.push(data);
  }
  // Alle Varianten gleich laut: lauteste 100 ms auf denselben Pegel, Spitzen höchstens 0,7.
  let top = 0, loud = 0;
  for (const data of out) for (let i = 0, e = 0; i < n; i++) { const v = Math.abs(data[i]); if (v > top) top = v; e += v * v; if (i % 4800 === 4799) { loud = Math.max(loud, Math.sqrt(e / 4800)); e = 0; } }
  const gain = Math.min(0.7 / top, 0.17 / loud);
  for (const data of out) for (let i = 0; i < n; i++) data[i] *= gain;
  return encode(out, RATE);
}
module.exports = { whoosh, shape, KINDS };
