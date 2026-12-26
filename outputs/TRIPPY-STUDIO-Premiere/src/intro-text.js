// Introtext zeichnen: zwei Zeilen, Twitch-Logo, Kontur und Schatten. Ohne Premiere- oder Dateizugriff.
const W = 2560, H = 720, EDGE = 130;
const TWITCH = "M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z";
const DEFAULTS = {
  title: "TRIPPYMELO", link: "twitch.tv/trippymelo", logo: true, font: "Segoe UI", weight: 600, italic: false, size: 100, spacing: 6,
  color: "#ffffff", linkColor: "#ffffff", stroke: 0, strokeColor: "#000000", shadow: 45, shadowBlur: 20, shadowDistance: 6, shadowColor: "#000000",
};
// Voreinstellungen ändern nur die Optik, nie Text oder Schrift.
const LOOKS = {
  "Schlicht": { color: "#ffffff", linkColor: "#ffffff", stroke: 0, shadow: 45, shadowBlur: 20, shadowDistance: 6, shadowColor: "#000000" },
  "Kontur": { color: "#ffffff", linkColor: "#ffffff", stroke: 12, strokeColor: "#000000", shadow: 0 },
  "Schatten": { color: "#ffffff", linkColor: "#ffffff", stroke: 0, shadow: 90, shadowBlur: 10, shadowDistance: 14, shadowColor: "#000000" },
  "Leuchten": { color: "#ffffff", linkColor: "#ffffff", stroke: 0, shadow: 100, shadowBlur: 60, shadowDistance: 0, shadowColor: "#a855f7" },
};
const number = (v, min, max, or) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : or);
const colour = (v, or) => (/^#[0-9a-f]{6}$/i.test(v) ? v : or);
function clean(raw) {
  const s = { ...DEFAULTS, ...raw }, d = DEFAULTS;
  return {
    title: String(s.title).slice(0, 60), link: String(s.link).slice(0, 80), logo: !!s.logo, font: String(s.font || d.font), italic: !!s.italic,
    weight: number(s.weight, 100, 900, d.weight), size: number(s.size, 30, 200, d.size), spacing: number(s.spacing, 0, 40, d.spacing),
    color: colour(s.color, d.color), linkColor: colour(s.linkColor, d.linkColor), stroke: number(s.stroke, 0, 40, 0), strokeColor: colour(s.strokeColor, d.strokeColor),
    shadow: number(s.shadow, 0, 100, 0), shadowBlur: number(s.shadowBlur, 0, 100, 0), shadowDistance: number(s.shadowDistance, 0, 60, 0), shadowColor: colour(s.shadowColor, d.shadowColor),
  };
}
function draw(canvas, raw) {
  const s = clean(raw), layer = document.createElement("canvas"), g = layer.getContext("2d");
  layer.width = canvas.width = W; layer.height = canvas.height = H;
  const setFont = (px) => { g.font = (s.italic ? "italic " : "") + s.weight + " " + px + "px '" + s.font.replace(/['\\]/g, "") + "', 'Segoe UI', sans-serif"; };
  const lines = [];
  if (s.title.trim()) lines.push({ text: s.title.trim(), px: 250, color: s.color });
  if (s.link.trim()) lines.push({ text: s.link.trim(), px: 96, color: s.linkColor, logo: s.logo });
  const measure = (l, k) => {
    const px = l.px * k, gap = px * s.spacing / 100;
    setFont(px);
    const chars = gap ? [...l.text] : [l.text], widths = chars.map((c) => g.measureText(c).width), icon = l.logo ? px * 1.25 : 0;
    return { px, gap, chars, widths, icon, width: icon + widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1) };
  };
  let k = s.size / 100;
  // Zu breite oder zu hohe Texte verkleinern, damit nichts abgeschnitten wird.
  const widest = Math.max(1, ...lines.map((l) => measure(l, k).width)), tall = lines.reduce((a, l) => a + l.px * 1.3, 0) * k || 1;
  k *= Math.min(1, (W - EDGE * 2) / widest, (H - EDGE) / tall);
  let y = (H - lines.reduce((a, l) => a + l.px * 1.3, 0) * k) / 2;
  g.textBaseline = "alphabetic"; g.lineJoin = "round";
  for (const l of lines) {
    const m = measure(l, k), base = y + m.px * 1.02, left = (W - m.width) / 2, stroke = s.stroke * k * 2 * (l.px === 250 ? 1 : 0.55);
    const each = (paint) => { let x = left + m.icon; m.chars.forEach((c, i) => { g[paint](c, x, base); x += m.widths[i] + m.gap; }); };
    const icon = l.logo && typeof Path2D === "function" ? new Path2D(TWITCH) : null, scale = m.px * 0.92 / 24;
    const logo = (paint) => { if (!icon) return; g.save(); g.translate(left, base - m.px * 0.8); g.scale(scale, scale); if (paint === "stroke") g.lineWidth = stroke / scale; g[paint](icon); g.restore(); };
    if (stroke) { g.strokeStyle = s.strokeColor; g.lineWidth = stroke; logo("stroke"); each("strokeText"); }
    g.fillStyle = l.color; logo("fill"); each("fillText");
    y += l.px * 1.3 * k;
  }
  // Schatten erst auf die fertige Ebene, sonst fiele er auf benachbarte Buchstaben.
  const out = canvas.getContext("2d");
  out.clearRect(0, 0, W, H);
  if (s.shadow) {
    out.save();
    out.shadowColor = s.shadowColor + Math.round(s.shadow * 2.55).toString(16).padStart(2, "0");
    out.shadowBlur = s.shadowBlur; out.shadowOffsetX = out.shadowOffsetY = s.shadowDistance;
    out.drawImage(layer, 0, 0); out.restore();
  }
  out.drawImage(layer, 0, 0);
}
module.exports = { draw, clean, DEFAULTS, LOOKS };
