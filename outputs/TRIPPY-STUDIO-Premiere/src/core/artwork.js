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
// 0.1.16: Textstil. Schriftart, Fett, Kursiv, Großbuchstaben, Zeichenabstand, Schatten und
// abgerundete Hinterlegung. „TRIPPY Standard“ nutzt die eingebetteten Glyphen und funktioniert
// immer; die übrigen Schriften zeichnet das Panel mit Canvas, sofern sie unter Windows installiert sind.
const STANDARD = "TRIPPY Standard";
const fonts = [STANDARD, "Montserrat", "Bebas Neue", "Anton", "Impact", "Poppins", "Oswald", "Roboto",
  "Bangers", "Luckiest Guy", "Komika Axis", "The Bold Font", "Arial Black", "Futura", "Gotham", "Burbank Big Condensed"];
function canvas2d() {
  const doc = typeof document !== "undefined" ? document : null;
  if (!doc || typeof HTMLCanvasElement === "undefined" || !/\{\s*\[native code\]\s*\}/.test(String(HTMLCanvasElement.prototype.getContext))) return null;
  const c = doc.createElement("canvas");
  let ctx = null;
  try { ctx = c.getContext("2d"); } catch (e) { ctx = null; }
  return ctx && typeof ctx.measureText === "function" && typeof ctx.getImageData === "function" ? ctx : null;
}
function cssFont(o, px) {
  return (o.italic ? "italic " : "") + (o.bold ? "900 " : "400 ") + px.toFixed(2) + 'px "' + (o.font === "The Bold Font" ? 'THE BOLD FONT (FREE VERSION)", "The Bold Font' : o.font) + '", Arial, sans-serif';
}
function normalize(o) {
  const n = { font: STANDARD, bold: false, italic: false, upper: false, spacing: 0, radius: 0, shadow: null, ...o };
  n.text = n.upper ? String(n.text).toUpperCase() : String(n.text);
  if (!Array.from(n.text).length) throw Error("Titeltext fehlt.");
  n.stroke = Math.max(0, n.stroke || 0);
  n.pad = Math.ceil(n.stroke + (n.plate ? n.size * 0.18 : 2));
  n.sp = n.shadow ? Math.ceil(Math.max(Math.abs(n.shadow.x), Math.abs(n.shadow.y)) + 2 * n.shadow.blur) : 0;
  n.avail = n.maxWidth - 2 * (n.pad + n.sp);
  return n;
}
// Maße des reinen Schriftbilds (ohne Kontur, Hinterlegung, Schatten).
function core(o, ctx = o.font === STANDARD ? null : canvas2d()) {
  const chars = Array.from(o.text), gaps = Math.max(0, chars.length - 1);
  if (!ctx) {
    const { letters, advance } = measure(o.text),
      b = o.bold ? Math.max(1, Math.round(o.size * 0.035)) : 0,
      slant = o.italic ? 0.2 * 1.5 * o.size : 0;
    const scale = Math.min(o.size / 64, (o.avail - 2 * b - o.spacing * gaps - slant) / advance);
    if (!(scale > 0)) throw Error("Textfläche ist zu klein.");
    const skew = o.italic ? Math.ceil(0.2 * 96 * scale) : 0;
    return { kind: "glyph", letters, scale, b, skew, px: scale * 64,
      w: Math.ceil(advance * scale + o.spacing * gaps) + 2 * b + skew, h: Math.ceil(96 * scale) + 2 * b };
  }
  let px = o.size, widths, total;
  const measureAll = () => {
    ctx.font = cssFont(o, px);
    widths = chars.map((c) => ctx.measureText(c).width);
    total = widths.reduce((a, v) => a + v, 0) + o.spacing * gaps + (o.italic ? px * 0.25 : 0);
  };
  measureAll();
  for (let i = 0; i < 4 && total > o.avail; i++) { px *= o.avail / total; measureAll(); }
  if (!(px > 0) || total > o.avail + 1) throw Error("Textfläche ist zu klein.");
  const m = ctx.measureText(o.text),
    asc = Math.max(m.actualBoundingBoxAscent || 0, px * 0.8),
    desc = Math.max(m.actualBoundingBoxDescent || 0, px * 0.22);
  return { kind: "canvas", ctx, px, widths, asc, w: Math.ceil(total) + 4, h: Math.ceil(asc + desc) + 4 };
}
function textBox(opts) {
  const o = normalize(opts);
  let c;
  try { c=core(o); }
  catch(e) {
    if (!String(e.message).startsWith("Zeichen im Titelfont fehlt")) throw e;
    const ctx=canvas2d();
    c=ctx ? core(o,ctx) : {w:Math.min(o.avail,o.text.length*o.size),h:o.size,px:o.size};
  }
  return { w: c.w + 2 * (o.pad + o.sp), h: c.h + 2 * (o.pad + o.sp), px: c.px, canvas: c.kind === "canvas" };
}
// Kompatibel zu älteren Aufrufen (Branding, Vorschau).
function metrics(text, size, stroke, plate, maxWidth) {
  const b = textBox({ text, size, stroke, plate, maxWidth });
  return { w: b.w, h: b.h, scale: b.px / 64 };
}
function dilate(src, w, h, r) {
  if (!r) return src;
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) if (src[y * w + k] > m) m = src[y * w + k];
    tmp[y * w + x] = m;
  }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    let m = 0;
    for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) if (tmp[k * w + x] > m) m = tmp[k * w + x];
    out[y * w + x] = m;
  }
  return out;
}
function boxBlur(src, w, h, r) {
  let a = Float32Array.from(src), b = new Float32Array(w * h);
  if (r < 1) return a;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += a[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        b[y * w + x] = acc / (2 * r + 1);
        acc += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = acc / (2 * r + 1);
        acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a;
}
function textArt(text, size, ink, outline, stroke, plate, maxWidth) {
  const o = normalize(typeof text === "object" ? text : { text, size, ink, outline, stroke, plate, maxWidth });
  const c = core(o), off = o.pad + o.sp,
    w = c.w + 2 * off, h = c.h + 2 * off;
  let mask = new Uint8Array(w * h);
  if (c.kind === "glyph") {
    let pen = 0;
    c.letters.forEach(([advance, encoded], index) => {
      const runs = decode(encoded);
      for (let i = 0; i < runs.length; i += 4) {
        const [y, x, len, a] = runs.slice(i, i + 4);
        const shift = c.skew ? Math.round((96 - y - 0.5) * c.scale * 0.2) : 0,
          base = off + c.b + shift + index * o.spacing;
        const x0 = base + Math.round((pen + x) * c.scale),
          x1 = base + Math.round((pen + x + len) * c.scale);
        const y0 = off + c.b + Math.round(y * c.scale),
          y1 = off + c.b + Math.round((y + 1) * c.scale);
        for (let j = y0; j < Math.min(h, y1); j++)
          mask.fill(a, j * w + Math.max(0, x0), j * w + Math.min(w, x1));
      }
      pen += advance;
    });
    mask = dilate(mask, w, h, c.b);
  } else {
    const cv = c.ctx.canvas;
    cv.width = c.w; cv.height = c.h;
    c.ctx.font = cssFont(o, c.px);
    c.ctx.fillStyle = "#ffffff";
    c.ctx.textBaseline = "alphabetic";
    let x = 2;
    Array.from(o.text).forEach((ch, i) => { c.ctx.fillText(ch, x, 2 + c.asc); x += c.widths[i] + o.spacing; });
    const data = c.ctx.getImageData(0, 0, c.w, c.h).data;
    for (let y = 0; y < c.h; y++) for (let x2 = 0; x2 < c.w; x2++)
      mask[(y + off) * w + x2 + off] = data[(y * c.w + x2) * 4 + 3];
  }
  const radius = Math.round(o.stroke),
    tmp = new Uint8Array(w * h),
    edge = new Uint8Array(w * h);
  if (radius) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (mask[y * w + x] > 127)
          tmp.fill(255, y * w + Math.max(0, x - radius), y * w + Math.min(w, x + radius + 1));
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
  // Hinterlegung als (optional abgerundetes) Rechteck innerhalb des Schattenrands.
  let platemask = null;
  if (o.plate) {
    platemask = new Float32Array(w * h);
    const x0 = o.sp, y0 = o.sp, x1 = w - o.sp, y1 = h - o.sp,
      r = Math.max(0, Math.min(o.radius, (x1 - x0) / 2, (y1 - y0) / 2));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const px = x + 0.5, py = y + 0.5,
        dx = Math.max(x0 + r - px, 0, px - (x1 - r)), dy = Math.max(y0 + r - py, 0, py - (y1 - r));
      platemask[y * w + x] = r && dx && dy ? Math.min(1, Math.max(0, r - Math.hypot(dx, dy) + 0.5)) : 1;
    }
  }
  let shadow = null;
  if (o.shadow && o.shadow.opacity > 0) {
    const sx = Math.round(o.shadow.x), sy = Math.round(o.shadow.y), raw = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = x - sx, fy = y - sy;
      if (fx < 0 || fy < 0 || fx >= w || fy >= h) continue;
      const i = fy * w + fx;
      raw[y * w + x] = platemask ? platemask[i] : Math.max(mask[i], edge[i]) / 255;
    }
    shadow = boxBlur(raw, w, h, Math.round(o.shadow.blur / 2));
  }
  const fill = rgb(o.ink), line = rgb(o.outline || "#000000"),
    base = o.plate ? rgb(o.plate) : [0, 0, 0], dark = o.shadow ? rgb(o.shadow.color) : [0, 0, 0];
  return tga(w, h, (x, y) => {
    const i = y * w + x;
    let ca = 0, cc = [0, 0, 0];
    const over = (color, alpha) => {
      if (alpha <= 0) return;
      const out = alpha + ca * (1 - alpha);
      cc = cc.map((v, k) => (color[k] * alpha + v * ca * (1 - alpha)) / out);
      ca = out;
    };
    if (shadow) over(dark, Math.min(1, shadow[i]) * o.shadow.opacity);
    if (platemask) over(base, platemask[i]);
    if (edge[i]) over(line, 1);
    over(fill, mask[i] / 255);
    if (!ca) return [...fill, 0];
    return [...cc.map(Math.round), Math.round(ca * 255)];
  });
}
function frameArt(w, h, thickness, color) {
  const c = [...rgb(color), 255],
    clear = [0, 0, 0, 0];
  return tga(w, h, (x, y) =>
    Math.min(x, y, w - 1 - x, h - 1 - y) < thickness ? c : clear,
  );
}
module.exports = { metrics, textBox, textArt, frameArt, tga, rgb, fonts, STANDARD, canvas2d };
