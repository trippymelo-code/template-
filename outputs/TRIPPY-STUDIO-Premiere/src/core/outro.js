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

// 0.1.26: Note sauber gezeichnet (Stiel, geschwungene Fahne, Notenkopf als Ring) und im Quadrat mittig.
// 0.1.28: TikTok-Note aus dem Vektorpfad von Simple Icons (CC0, viewBox 24x24). Der Pfad wird einmal in
// ein 1024er-Raster gefüllt (Scanline, gerade/ungerade), das Zeichnen fragt dann nur noch das Raster ab.
const TIKTOK_PATH = "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z";
// SVG-Pfad (M L H V C S Z, absolut und relativ) in Polygone zerlegen; Kurven in 16 Stücke.
function pathPolygons(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g), polys = [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, poly = null;
  const num = () => Number(tokens[i++]);
  const cubic = (x1, y1, x2, y2, x3, y3) => {
    for (let k = 1; k <= 16; k++) {
      const t = k / 16, m = 1 - t;
      poly.push([m * m * m * x + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3, m * m * m * y + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3]);
    }
    cx = x2; cy = y2; x = x3; y = y3;
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case "M": x = ox + num(); y = oy + num(); sx = x; sy = y; poly = [[x, y]]; polys.push(poly); cmd = rel ? "l" : "L"; break;
      case "L": x = ox + num(); y = oy + num(); poly.push([x, y]); break;
      case "H": x = ox + num(); poly.push([x, y]); break;
      case "V": y = oy + num(); poly.push([x, y]); break;
      case "C": { const a = [num(), num(), num(), num(), num(), num()]; cubic(ox + a[0], oy + a[1], ox + a[2], oy + a[3], ox + a[4], oy + a[5]); break; }
      case "S": { const a = [num(), num(), num(), num()]; cubic(2 * x - cx, 2 * y - cy, ox + a[0], oy + a[1], ox + a[2], oy + a[3]); break; }
      case "Z": x = sx; y = sy; break;
      default: throw Error("SVG-Befehl nicht unterstützt: " + cmd);
    }
    if (!/[CScs]/.test(cmd)) { cx = x; cy = y; }
  }
  return polys;
}
function rasterShape(polys, box, N = 1024) {
  const [bx, by, bw] = box, grid = new Uint8Array(N * N);
  for (let r = 0; r < N; r++) {
    const v = by + ((r + 0.5) / N) * bw, xs = [];
    for (const poly of polys) for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
      const [x1, y1] = poly[j], [x2, y2] = poly[k];
      if ((y1 > v) !== (y2 > v)) xs.push(x1 + ((v - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil(((xs[k] - bx) / bw) * N - 0.5)), c1 = Math.min(N - 1, Math.floor(((xs[k + 1] - bx) / bw) * N - 0.5));
      if (c1 >= c0) grid.fill(1, r * N + c0, r * N + c1 + 1);
    }
  }
  return (u, v) => { if (u < 0 || v < 0 || u >= 1 || v >= 1) return false; return grid[Math.floor(v * N) * N + Math.floor(u * N)] === 1; };
}
// Note mittig, etwa 62 % der Kachel hoch: 24er-Pfad auf ein Quadrat von 38,7 Einheiten abbilden.
let tiktokNote = null;
const note = (u, v) => (tiktokNote || (tiktokNote = rasterShape(pathPolygons(TIKTOK_PATH), [12 - 19.35, 12 - 19.35, 38.7])))(u, v);
// Jeweils Liste aus [Farbe, Form] in Malreihenfolge, Koordinaten 0–1 im Logoquadrat.
// 0.1.26: Alle drei Logos als gleich große abgerundete Kacheln (vorher war YouTube ein flaches Rechteck).
const tile = roundRect(0, 0, 1, 1, 0.22);
const logos = {
  YouTube: [
    ["#FF0033", tile],
    ["#FFFFFF", roundRect(0.17, 0.27, 0.83, 0.73, 0.13)],
    ["#FF0033", polygon([[0.42, 0.36], [0.42, 0.64], [0.65, 0.5]])],
  ],
  TikTok: [
    ["#000000", tile],
    ["#25F4EE", shift(note, -0.025, -0.02)],
    ["#FE2C55", shift(note, 0.025, 0.02)],
    ["#FFFFFF", note],
  ],
  Twitch: [
    ["#9146FF", tile],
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
// 0.1.26: Optionaler Rand (Anteil der Kachelgröße) in Konturfarbe, damit dunkle Kacheln auf Schwarz sichtbar bleiben.
function paintLogo(px, W, H, name, x, y, size, border = 0, borderColor = "#8C8C8C") {
  const S = 4, b = border, layers = logos[name].map(([c, f]) => [rgb(c), f]);
  if (b > 0) layers.unshift([rgb(borderColor), roundRect(-b, -b, 1 + b, 1 + b, 0.22 + b)]);
  const pad = b * size;
  for (let py = Math.max(0, Math.floor(y - pad)); py < Math.min(H, Math.ceil(y + size + pad)); py++)
    for (let qx = Math.max(0, Math.floor(x - pad)); qx < Math.min(W, Math.ceil(x + size + pad)); qx++) {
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
  // 0.1.26: Einfarbiger Hintergrund (Standard Schwarz), Text und Logos mit grauer Kontur, kein lila Schein.
  // 0.1.27: Größen und Konturen je Element (Werte in px bezogen auf 1080 px Breite); ohne Angabe die Standards.
  const k = W / 1080 * (o.scale || 1), px = new Float32Array(W * H * 3), bg = rgb(o.bg), stroke = o.stroke || "#8C8C8C";
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  const lineSize = num(o.lineSize, 54), nameSize = num(o.nameSize, 128), logoSize = num(o.logoSize, 170);
  const lineStroke = o.lineStroke || stroke, logoStroke = o.logoStroke || stroke;
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) px[i * 3 + c] = bg[c];
  const font = { font: o.font, weight: o.weight, italic: false, upper: false, spacing: 0, radius: 0, shadow: null, maxWidth: W * 0.9 };
  const parts = [];
  if (o.line.trim()) parts.push(textArt({ ...font, text: o.line, size: lineSize * k, ink: o.lineInk || o.ink, outline: lineStroke,
    stroke: num(o.lineStrokeWidth, 3) * k, plate: null, spacing: (lineSize / 18) * k }));
  if (o.name.trim()) parts.push(textArt({ ...font, text: o.name, size: nameSize * k, ink: o.ink, outline: stroke, stroke: num(o.nameStrokeWidth, 6) * k, plate: null }));
  const names = o.logos.filter((n) => logos[n]), size = Math.round(logoSize * k), gap = Math.round(logoSize * 0.33 * k);
  const gapText = 44 * k, gapLogos = 90 * k, border = num(o.logoBorder, 6) / logoSize;
  let total = parts.reduce((a, p) => a + p.h, 0) + gapText * Math.max(0, parts.length - 1) + (names.length ? gapLogos + size : 0);
  let y = (H - total) / 2;
  parts.forEach((p, i) => { blit(px, W, H, p, W / 2, y); y += p.h + (i < parts.length - 1 ? gapText : 0); });
  if (names.length) {
    y += gapLogos;
    const row = names.length * size + (names.length - 1) * gap;
    names.forEach((n, i) => paintLogo(px, W, H, n, (W - row) / 2 + i * (size + gap), y, size, border, logoStroke));
  }
  return tga(W, H, (x, yy) => { const i = (yy * W + x) * 3; return [Math.round(px[i]), Math.round(px[i + 1]), Math.round(px[i + 2]), 255]; });
}
module.exports = { outroArt, logos };
