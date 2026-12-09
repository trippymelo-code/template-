const glyphs = require("../assets/glyphs.json");
const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function decode(s) {
  let bits = 0,
    n = 0,
    out = [];
  for (const c of s) {
    if (c === "=") break;
    bits = (bits << 6) | alphabet.indexOf(c);
    n += 6;
    if (n >= 8) {
      n -= 8;
      out.push((bits >> n) & 255);
    }
  }
  return out;
}
function measure(text) {
  const letters = Array.from(text).map((c) => {
    const glyph = glyphs[c.codePointAt(0)];
    if (!glyph) throw Error("Zeichen im Titelfont fehlt: " + c);
    return glyph;
  });
  return { letters, advance: letters.reduce((v, g) => v + g[0], 0) + 6 };
}
function metrics(text, size, stroke, plate, maxWidth) {
  const { letters, advance } = measure(text),
    pad = Math.ceil(stroke + (plate ? size * 0.18 : 2));
  const scale = Math.min(size / 64, (maxWidth - 2 * pad) / advance);
  if (scale <= 0) throw Error("Textfläche ist zu klein.");
  return {
    letters,
    scale,
    pad,
    w: Math.ceil(advance * scale) + 2 * pad,
    h: Math.ceil(96 * scale) + 2 * pad,
  };
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function tga(w, h, pixel) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (w * h > 12000000) throw Error("Grafik zu groß.");
  const bytes = new Uint8Array(18 + 4 * w * h);
  bytes.set([0, 0, 2], 0);
  bytes.set([w & 255, w >> 8, h & 255, h >> 8, 32, 40], 12);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = pixel(x, y),
        i = 18 + (y * w + x) * 4;
      bytes[i] = b;
      bytes[i + 1] = g;
      bytes[i + 2] = r;
      bytes[i + 3] = a;
    }
  return { w, h, bytes };
}
function textArt(text, size, ink, outline, stroke, plate, maxWidth) {
  const { letters, scale, pad, w, h } = metrics(
    text,
    size,
    stroke,
    plate,
    maxWidth,
  );
  const mask = new Uint8Array(w * h);
  let pen = 0;
  for (const [advance, encoded] of letters) {
    const runs = decode(encoded);
    for (let i = 0; i < runs.length; i += 4) {
      const [y, x, len, a] = runs.slice(i, i + 4);
      const x0 = pad + Math.round((pen + x) * scale),
        x1 = pad + Math.round((pen + x + len) * scale);
      const y0 = pad + Math.round(y * scale),
        y1 = pad + Math.round((y + 1) * scale);
      for (let j = y0; j < Math.min(h, y1); j++)
        mask.fill(a, j * w + x0, j * w + Math.min(w, x1));
    }
    pen += advance;
  }
  const fill = rgb(ink),
    line = rgb(outline),
    base = plate ? rgb(plate) : [0, 0, 0];
  const radius = Math.round(stroke),
    tmp = new Uint8Array(w * h),
    edge = new Uint8Array(w * h);
  if (radius) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (mask[y * w + x] > 127)
          tmp.fill(
            255,
            y * w + Math.max(0, x - radius),
            y * w + Math.min(w, x + radius + 1),
          );
    for (let x = 0; x < w; x++) {
      let last = -radius * 2 - 1;
      for (let y = 0; y < h; y++) {
        if (tmp[y * w + x]) last = y;
        if (y - last <= radius) edge[y * w + x] = 255;
      }
      last = h + radius * 2 + 1;
      for (let y = h - 1; y >= 0; y--) {
        if (tmp[y * w + x]) last = y;
        if (last - y <= radius) edge[y * w + x] = 255;
      }
    }
  }
  return tga(w, h, (x, y) => {
    const i = y * w + x,
      a = mask[i] / 255,
      b = edge[i] ? line : base,
      opaque = plate || edge[i];
    return [
      ...fill.map((v, k) => (opaque ? Math.round(v * a + b[k] * (1 - a)) : v)),
      opaque ? 255 : mask[i],
    ];
  });
}
function frameArt(w, h, thickness, color) {
  const c = [...rgb(color), 255],
    clear = [0, 0, 0, 0];
  return tga(w, h, (x, y) =>
    Math.min(x, y, w - 1 - x, h - 1 - y) < thickness ? c : clear,
  );
}
module.exports = { metrics, textArt, frameArt, tga, rgb };
