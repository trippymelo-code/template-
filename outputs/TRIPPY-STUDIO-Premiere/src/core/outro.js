// 0.1.25: Outro-Bild (volle Leinwand): Spruch, Kanalname und Plattform-Logos.
// Logos werden als einfache Vektorformen gerastert, damit das Outro ohne Bilddateien entsteht.
const { textArt, tga, rgb } = require("./artwork");

function roundRect(x0, y0, x1, y1, r) {
  return (u, v) => {
    if (u < x0 || u > x1 || v < y0 || v > y1) return false;
    const dx = Math.max(x0 + r - u, 0, u - (x1 - r)), dy = Math.max(y0 + r - v, 0, v - (y1 - r));
    return dx * dx + dy * dy <= r * r;
  };
}
function polygon(points) {
  return (u, v) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if ((yi > v) !== (yj > v) && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}
const circle = (cx, cy, r) => (u, v) => (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
const union = (...fs) => (u, v) => fs.some((f) => f(u, v));
const minus = (a, b) => (u, v) => a(u, v) && !b(u, v);
const shift = (f, dx, dy) => (u, v) => f(u - dx, v - dy);

const note = union(
  polygon([[0.50, 0.18], [0.60, 0.18], [0.60, 0.66], [0.50, 0.66]]),
  polygon([[0.60, 0.18], [0.63, 0.25], [0.69, 0.30], [0.78, 0.32], [0.78, 0.42], [0.69, 0.40], [0.60, 0.35]]),
  minus(circle(0.41, 0.65, 0.145), circle(0.41, 0.65, 0.055)),
);
// Jeweils Liste aus [Farbe, Form] in Malreihenfolge, Koordinaten 0–1 im Logoquadrat.
const logos = {
  YouTube: [
    ["#FF0033", roundRect(0, 0.16, 1, 0.84, 0.2)],
    ["#FFFFFF", polygon([[0.40, 0.33], [0.40, 0.67], [0.69, 0.5]])],
  ],
  TikTok: [
    ["#000000", roundRect(0, 0, 1, 1, 0.22)],
    ["#25F4EE", shift(note, -0.03, -0.025)],
    ["#FE2C55", shift(note, 0.03, 0.025)],
    ["#FFFFFF", note],
  ],
  Twitch: [
    ["#9146FF", roundRect(0, 0, 1, 1, 0.22)],
    ["#FFFFFF", polygon([[0.24, 0.16], [0.80, 0.16], [0.80, 0.57], [0.63, 0.74], [0.50, 0.74], [0.38, 0.86], [0.38, 0.74], [0.24, 0.74]])],
    ["#9146FF", polygon([[0.31, 0.23], [0.73, 0.23], [0.73, 0.54], [0.60, 0.67], [0.31, 0.67]])],
    ["#FFFFFF", roundRect(0.44, 0.33, 0.50, 0.51, 0)],
    ["#FFFFFF", roundRect(0.59, 0.33, 0.65, 0.51, 0)],
  ],
};
// Alpha-Überblendung auf ein deckendes RGB-Bild.
function over(px, i, color, a) {
  if (a <= 0) return;
  for (let k = 0; k < 3; k++) px[i + k] = px[i + k] * (1 - a) + color[k] * a;
}
function paintLogo(px, W, H, name, x, y, size) {
  const S = 4, layers = logos[name].map(([c, f]) => [rgb(c), f]);
  for (let py = Math.max(0, Math.floor(y)); py < Math.min(H, Math.ceil(y + size)); py++)
    for (let qx = Math.max(0, Math.floor(x)); qx < Math.min(W, Math.ceil(x + size)); qx++) {
      const i = (py * W + qx) * 3;
      for (const [color, inside] of layers) {
        let hits = 0;
        for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++)
          if (inside((qx + (sx + 0.5) / S - x) / size, (py + (sy + 0.5) / S - y) / size)) hits++;
        over(px, i, color, hits / (S * S));
      }
    }
}
// Textgrafik (TGA aus textArt) mittig bei (cx, top) einsetzen.
function blit(px, W, H, art, cx, top) {
  const x0 = Math.round(cx - art.w / 2), y0 = Math.round(top);
  for (let y = 0; y < art.h; y++) for (let x = 0; x < art.w; x++) {
    const X = x0 + x, Y = y0 + y;
    if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const j = 18 + (y * art.w + x) * 4;
    over(px, (Y * W + X) * 3, [art.bytes[j + 2], art.bytes[j + 1], art.bytes[j]], art.bytes[j + 3] / 255);
  }
}
function outroArt(W, H, o) {
  const k = W / 1080, px = new Float32Array(W * H * 3), bg = rgb(o.bg), accent = rgb(o.accent);
  for (let i = 0; i < W * H; i++) { const y = Math.floor(i / W) / H, glow = 0.22 * Math.max(0, 1 - Math.abs(y - 0.5) * 2.2);
    for (let c = 0; c < 3; c++) px[i * 3 + c] = bg[c] * (1 - glow) + accent[c] * glow; }
  const font = { font: o.font, weight: o.weight, italic: false, upper: false, spacing: 0, radius: 0, shadow: null, maxWidth: W * 0.9 };
  const parts = [];
  if (o.line.trim()) parts.push(textArt({ ...font, text: o.line, size: 54 * k, ink: o.ink, outline: o.accent, stroke: 0, plate: o.accent, radius: 18 * k, spacing: 3 * k }));
  if (o.name.trim()) parts.push(textArt({ ...font, text: o.name, size: 128 * k, ink: o.ink, outline: o.accent, stroke: 6 * k, plate: null,
    shadow: { color: "#000000", x: 0, y: 6 * k, blur: 14 * k, opacity: 0.6 } }));
  const names = o.logos.filter((n) => logos[n]), size = Math.round(170 * k), gap = Math.round(56 * k);
  const gapText = 44 * k, gapLogos = 90 * k;
  let total = parts.reduce((a, p) => a + p.h, 0) + gapText * Math.max(0, parts.length - 1) + (names.length ? gapLogos + size : 0);
  let y = (H - total) / 2;
  parts.forEach((p, i) => { blit(px, W, H, p, W / 2, y); y += p.h + (i < parts.length - 1 ? gapText : 0); });
  if (names.length) {
    y += gapLogos;
    const row = names.length * size + (names.length - 1) * gap;
    names.forEach((n, i) => paintLogo(px, W, H, n, (W - row) / 2 + i * (size + gap), y, size));
  }
  return tga(W, H, (x, yy) => { const i = (yy * W + x) * 3; return [Math.round(px[i]), Math.round(px[i + 1]), Math.round(px[i + 2]), 255]; });
}
module.exports = { outroArt, logos };
