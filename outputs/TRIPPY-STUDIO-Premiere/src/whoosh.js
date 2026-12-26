// Whoosh für den Übergang vom Intro ins Match: selbst erzeugt, daher ohne Lizenzfragen.
const { encode } = require("./wav");
const RATE = 48000;

// Länge und Höhepunkt passend zum Verlauf; der Höhepunkt liegt dort, wo das Bild am schnellsten klar wird.
function shape(fade) {
  const length = Math.min(6, Math.max(1.8, fade * 1.1 + 0.6)), peak = length * 0.58;
  return { length, peak };
}
function whoosh(fade) {
  const { length, peak } = shape(fade), n = Math.round(length * RATE), out = [new Float32Array(n), new Float32Array(n)];
  let seed = 20261226, top = 0;
  const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  for (let c = 0; c < 2; c++) {
    let low = 0, band = 0, low2 = 0, band2 = 0, phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, x = t < peak ? t / peak : Math.max(0, 1 - (t - peak) / (length - peak));
      const level = t < peak ? Math.pow(x, 2.6) : x * x, sweep = t < peak ? x * x : Math.sqrt(x);
      // Rauschen durch einen Bandpass, der mit dem Anschwellen von 180 Hz bis etwa 3,4 kHz wandert.
      const f = 2 * Math.sin(Math.PI * (180 + 3200 * sweep) / RATE), white = noise();
      low += f * band; band += f * (white - low - 0.9 * band);
      const f2 = f * 0.35; low2 += f2 * band2; band2 += f2 * (white - low2 - 0.8 * band2);
      phase += 2 * Math.PI * (38 + 34 * sweep) / RATE;
      const side = c ? 1 - 0.25 * Math.cos(Math.PI * t / length) : 1 + 0.25 * Math.cos(Math.PI * t / length); // wandert von links nach rechts
      const v = level * (side * (band + 1.1 * band2) + 0.35 * Math.sin(phase));
      out[c][i] = v; if (Math.abs(v) > top) top = Math.abs(v);
    }
  }
  for (const data of out) for (let i = 0; i < n; i++) data[i] *= 0.7 / top;
  return encode(out, RATE);
}
module.exports = { whoosh, shape };
