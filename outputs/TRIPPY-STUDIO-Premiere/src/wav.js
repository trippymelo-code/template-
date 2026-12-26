// WAV lesen und schreiben (PCM) sowie Lautheit nach ITU-R BS.1770 messen.
function encode(channels, rate) {
  const n = channels[0].length, c = channels.length, out = new ArrayBuffer(44 + n * c * 2), v = new DataView(out);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF"); v.setUint32(4, 36 + n * c * 2, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, n * c * 2, true);
  for (let i = 0, at = 44; i < n; i++) for (let k = 0; k < c; k++, at += 2) v.setInt16(at, Math.round(Math.max(-1, Math.min(1, channels[k][i])) * 32767), true);
  return new Uint8Array(out);
}
function decode(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = (at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
  if (v.byteLength < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw Error("Messdatei ist keine WAV-Datei.");
  let at = 12, format = null;
  while (at + 8 <= v.byteLength) {
    const name = tag(at), size = v.getUint32(at + 4, true), body = at + 8;
    if (name === "fmt ") format = { count: v.getUint16(body + 2, true), rate: v.getUint32(body + 4, true), bits: v.getUint16(body + 14, true) };
    if (name === "data") {
      if (!format || ![16, 24].includes(format.bits)) throw Error("WAV-Format der Messdatei nicht unterstützt.");
      const step = format.bits / 8, n = Math.floor(Math.min(size, v.byteLength - body) / (step * format.count));
      const channels = Array.from({ length: format.count }, () => new Float32Array(n));
      for (let i = 0, p = body; i < n; i++) for (let c = 0; c < format.count; c++, p += step)
        channels[c][i] = step === 2 ? v.getInt16(p, true) / 32768 : ((v.getInt8(p + 2) << 16) | v.getUint16(p, true)) / 8388608;
      return { rate: format.rate, channels };
    }
    at = body + size + (size & 1);
  }
  throw Error("Messdatei enthält keinen Ton.");
}
// K-Bewertung für 48 kHz: Höhenanhebung, danach Hochpass.
const STAGES = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]];
// Energie je 400-ms-Block mit 75 % Überlappung.
function blocks({ rate, channels }) {
  if (rate !== 48000) throw Error("Messdatei muss 48 kHz haben.");
  const hop = 4800, steps = Math.floor(channels[0].length / hop), energy = new Float64Array(steps); let peak = 0;
  for (const data of channels.slice(0, 2)) {
    const z = STAGES.map(() => [0, 0]);
    for (let i = 0; i < steps * hop; i++) {
      let x = data[i]; const a = Math.abs(x); if (a > peak) peak = a;
      for (let k = 0; k < 2; k++) { const [b0, b1, b2, a1, a2] = STAGES[k], y = b0 * x + z[k][0]; z[k][0] = b1 * x - a1 * y + z[k][1]; z[k][1] = b2 * x - a2 * y; x = y; }
      energy[(i / hop) | 0] += x * x;
    }
  }
  const out = [];
  for (let i = 0; i + 4 <= steps; i++) out.push((energy[i] + energy[i + 1] + energy[i + 2] + energy[i + 3]) / (hop * 4));
  return { out, peak };
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length, lufs = (e) => -0.691 + 10 * Math.log10(e);
// Mehrere Ausschnitte gemeinsam messen; stille Stellen zählen nicht mit. null = kein Ton.
function loudness(parts) {
  let all = [], peak = 0;
  for (const p of parts) { const b = blocks(p); all = all.concat(b.out); peak = Math.max(peak, b.peak); }
  all = all.filter((e) => e > 0 && lufs(e) > -70);
  if (!all.length) return null;
  const gate = lufs(mean(all)) - 10, loud = all.filter((e) => lufs(e) > gate);
  return { lufs: lufs(mean(loud)), peak: 20 * Math.log10(peak) };
}
module.exports = { encode, decode, loudness };
