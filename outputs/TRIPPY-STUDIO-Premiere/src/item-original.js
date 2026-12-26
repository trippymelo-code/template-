// Item-Karte aus den Originalteilen des Spiels. Maße und Farben stammen aus citadel_tooltip_mod_details.css.
const S = 2, W = 450, M = 15; // Zeichenmaßstab, Kartenbreite und Rand für den Schatten in Spielpixeln
const COURAGE = "#EC9719", SPIRIT = "#CE90FF", ARMOR = "#00FF99", SHARD = "#99FFD6", WHITE = "#FFEFD7";
const LIGHT = { weapon: COURAGE, vitality: "#7BBA1D", spirit: SPIRIT };
// Klasse eines Werts → [Symbol, Einfärbung]; ohne Einfärbung bleibt das Symbol farbig.
const ICONS = {
  souls: ["soul.svg", SHARD], cast: ["cast.png"], distance: ["distance.svg", WHITE], range: ["range.svg", WHITE], radius: ["range.svg", WHITE], health: ["health.svg", ARMOR],
  healing: ["heal.svg", ARMOR], bullet_armor_up: ["armor_bullet_color.svg"], bullet_armor_down: ["armor_bullet_color.svg"], combat_barrier: ["armor_alt.svg", ARMOR],
  bullet_damage: ["damage_bullet_color.svg"], melee_damage: ["melee.svg", COURAGE], tech_damage: ["damage_magic_color.svg"], tech_power: ["spirit.svg", SPIRIT], spirit: ["spirit.svg", SPIRIT],
  damage: ["damage_crit.svg", "#FF6A6A"], fire_rate: ["fire_rate.svg", COURAGE], tech_armor_up: ["armor_spirit_color.svg"], tech_armor_down: ["armor_spirit_color.svg"],
  duration: ["duration.svg", WHITE], slow: ["condition_slow.svg", SPIRIT], move_speed: ["move_speed.svg", ARMOR], movement_speed: ["move_speed.svg", ARMOR],
  clipsize: ["ammo_clip_size.svg", COURAGE], reload_speed: ["ammo_reload.svg", COURAGE], silenced: ["condition_silence.svg", SPIRIT], disarmed: ["condition_disarm.svg", COURAGE],
  stun: ["condition_stun.svg", WHITE], immobilize: ["condition_immobilize.svg", WHITE], invisible: ["invisible.svg", WHITE],
};
const LABEL_COLOR = { bullet_damage: COURAGE, tech_damage: SPIRIT, silenced: SPIRIT, healing: ARMOR, health: ARMOR, souls_penalty: "#ff8888" };
const FONTS = { "TS Oracle": ["valveoracle-semibold.ttf", "700"], "TS Pulp": ["valvepulp-bold.ttf", "700"], "TS Radiance": ["radiance-regular.otf", "400"],
  "TS Radiance#600": ["radiance-semibold.otf", "600"], "TS Radiance#700": ["radiance-bold.otf", "700"], "TS Radiance#i": ["radiance-semibolditalic.otf", "600", "italic"] };
const WORDS = { english: { passive: "Passive", active: "Active" }, german: { passive: "Passiv", active: "Aktiv" } };

function files(model) {
  const out = new Set(["backer", "mask", "header"].map((n) => n + "_" + model.slot + ".png").concat("soul.svg", "cooldown.png"));
  for (const s of model.sections) for (const b of s.blocks) for (const m of b.main) if (ICONS[m.css]) out.add(ICONS[m.css][0]);
  return [...out];
}
// parts: Name → geladenes Bild. Fehlende Symbole werden weggelassen.
function draw(canvas, model, icon, language, parts) {
  const g = canvas.getContext("2d"), words = WORDS[language] || WORDS.english;
  const font = (size, weight, family, style) => { g.font = (style ? style + " " : "") + weight + " " + size + "px '" + (family || "TS Radiance") + "', 'Segoe UI', sans-serif"; };
  function wash(img, color, x, y, w, h) {
    if (!img) return;
    const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1), dw = Math.min(w, h * ratio), dh = dw / ratio;
    const c = document.createElement("canvas"), k = c.getContext("2d"); c.width = Math.ceil(dw * S * 2); c.height = Math.ceil(dh * S * 2);
    k.drawImage(img, 0, 0, c.width, c.height);
    if (color) { k.globalCompositeOperation = "source-in"; k.fillStyle = color; k.fillRect(0, 0, c.width, c.height); }
    g.drawImage(c, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  function lines(parts, width, size) {
    const out = [[]]; let x = 0;
    for (const p of parts) for (const word of p.t.split(/( +|\n)/)) {
      if (!word) continue;
      if (word === "\n") { if (out[out.length - 1].length) out.push([]); x = 0; continue; }
      font(size, p.w); const w = g.measureText(word).width;
      if (x + w > width && x > 0) { out.push([]); x = 0; }
      if (!x && !word.trim()) continue;
      out[out.length - 1].push({ ...p, t: word, x }); x += w; out[out.length - 1].width = word.trim() ? x : out[out.length - 1].width;
    }
    return out.filter((l) => l.length);
  }
  function text(parts, x, y, width, size, step, paint, centre) {
    const all = lines(parts, width, size);
    if (paint) all.forEach((l, i) => l.forEach((p) => { font(size, p.w); g.fillStyle = p.c; g.fillText(p.t, x + p.x + (centre ? (width - l.width) / 2 : 0), y + i * step + step * 0.74); }));
    return all.length * step;
  }
  const row = (s) => [{ t: s.value + " ", w: 700, c: WHITE }, { t: s.label, w: 400, c: "#CDCDCD" }];
  const box = (x, y, w, h, alpha) => { g.fillStyle = "rgba(0,0,0," + alpha + ")"; g.fillRect(x, y, w, h); };
  // Hervorgehobener Wert: Symbol und Zahl, darunter die Bezeichnung.
  function important(s, x, y, w, h, paint) {
    const label = [{ t: s.label, w: 600, c: LABEL_COLOR[s.css] || WHITE }];
    // Lange Einzelwörter verkleinern statt in das Nachbarfeld ragen zu lassen.
    let size = 16; const wide = () => { font(size, 600); return Math.max(...s.label.split(/\s+/).map((x) => g.measureText(x).width)); };
    while (size > 9 && wide() > w - 12) size--;
    const tall = text(label, 0, 0, w - 12, size, 17, false), total = (s.value ? 27 : 24) + tall;
    if (!paint) return total + 20;
    box(x, y, w, h, 0.38);
    const top = y + (h - total) / 2, symbol = ICONS[s.css], image = symbol && parts[symbol[0]];
    font(22, 700); const number = g.measureText(s.value).width, all = number + (image ? 20 + (s.value ? 4 : 0) : 0), left = x + (w - all) / 2;
    if (image) wash(image, symbol[1], left, top + 2, 20, 20);
    g.fillStyle = "#ffffff"; g.fillText(s.value, left + all - number, top + 20);
    text(label, x + 6, top + (s.value ? 27 : 24), w - 12, size, 17, true, true);
    return total + 20;
  }
  function stats(b, x, y, w, innate, paint) {
    const main = b.main, more = b.more, list = (lx, ly, lw, p) => more.reduce((a, s) => a + text(row(s), lx, ly + a, lw, 18, 24, p), 0);
    if (innate) return [...main, ...more].reduce((a, s) => a + text(row(s), x, y + a, w, 19, 26, paint), 0);
    if (!main.length) { if (!more.length) return 0; const h = Math.max(40, list(0, 0, w - 30, false) + 20); if (paint) { box(x, y, w, h, 0.38); list(x + 15, y + 10, w - 30, true); } return h; }
    if (main.length === 1 && more.length) {
      const h = Math.max(80, important(main[0], 0, 0, 130, 0, false), list(0, 0, w - 162, false) + 20);
      if (paint) { important(main[0], x, y, 130, h, true); box(x + 132, y, w - 132, h, 0.4); list(x + 147, y + (h - list(0, 0, w - 162, false)) / 2, w - 162, true); }
      return h;
    }
    let used = 0;
    const columns = main.length === 4 ? 2 : Math.min(3, main.length), cell = (w - 3 * (columns - 1)) / columns;
    for (let i = 0; i < main.length; i += columns) {
      const part = main.slice(i, i + columns), h = Math.max(main.length === 4 ? 70 : 80, ...part.map((s) => important(s, 0, 0, cell, 0, false)));
      if (paint) part.forEach((s, k) => important(s, x + k * (cell + 3), y + used, cell, h, true));
      used += h + 3;
    }
    if (!more.length) return used - 3;
    const half = (w - 40) / 2; let h = 20; const cells = [];
    for (let i = 0; i < more.length; i += 2) {
      const pair = more.slice(i, i + 2), wide = pair.length === 1 ? w - 30 : half; cells.push([pair, h - 10, wide]);
      h += Math.max(...pair.map((s) => text(row(s), 0, 0, wide, 18, 24, false)));
    }
    if (paint) { box(x, y + used, w, h, 0.4); for (const [pair, dy, wide] of cells) pair.forEach((s, k) => text(row(s), x + 15 + k * (half + 10), y + used + dy, wide, 18, 24, true)); }
    return used + h;
  }
  function pass(paint) {
    const head = 96; let y = head + 11;
    if (paint) {
      const top = parts["header_" + model.slot + ".png"];
      if (top) { g.save(); g.beginPath(); g.rect(0, 0, W, head); g.clip(); g.drawImage(top, 0, 0, W, W * (top.naturalHeight || 200) / (top.naturalWidth || 781)); g.restore(); }
      g.fillStyle = WHITE; g.fillRect(25, 20, 56, 56);
      if (icon) g.drawImage(icon, 27, 22, 52, 52);
      let size = 36; font(size, 700, "TS Oracle");
      while (size > 18 && g.measureText(model.name).width > W - 95 - 22) font(--size, 700, "TS Oracle");
      const line = model.cost ? 48 : 60;
      g.fillStyle = "rgba(0,0,0,.56)"; g.fillText(model.name, 97, line + 2); g.fillStyle = WHITE; g.fillText(model.name, 95, line);
      if (model.cost) {
        wash(parts["soul.svg"], SHARD, 95, 56, 16, 20); font(20, 700, "TS Pulp"); g.fillStyle = SHARD;
        g.fillText(model.cost.toLocaleString(language === "german" ? "de-DE" : "en-US"), 115, 73);
      }
    }
    for (const s of model.sections) {
      const word = words[s.type];
      if (word) {
        if (paint) {
          g.fillStyle = s.type === "active" ? "rgba(16,19,13,.67)" : "rgba(16,19,13,.56)"; g.fillRect(20, y, W - 40, 32);
          g.globalAlpha = s.type === "active" ? 1 : 0.5; font(18, s.type === "active" ? 700 : 600, "", s.type === "active" ? "" : "italic"); g.fillStyle = WHITE; g.fillText(word, 30, y + 22); g.globalAlpha = 1;
          if (s.cooldown) {
            font(18, 700); const w = g.measureText(s.cooldown).width + 67; g.fillStyle = "#10130D"; g.fillRect(W - 20 - w, y, w, 32);
            wash(parts["cooldown.png"], "", W - w, y + 5, 22, 22); g.fillStyle = WHITE; g.fillText(s.cooldown, W - w + 27, y + 22);
          }
        }
        y += 32;
      }
      s.blocks.forEach((b, i) => {
        if (i) y += 10;
        if (b.text.length) y += (word ? 8 : 0) + text(b.text.map((p) => ({ t: p.t, w: p.hi ? 600 : 400, c: p.hi ? "#F8F8F8" : "#CDCDCD" })), 21, y + (word ? 8 : 0), W - 42, 18, 24, paint);
        if (b.main.length || b.more.length) { if (word || b.text.length) y += 10; y += stats(b, 20, y, W - 40, !word, paint); }
      });
      y += 12;
    }
    return y + 18;
  }
  const H = Math.ceil(pass(false));
  canvas.width = W * S; canvas.height = H * S; g.scale(S, S);
  g.fillStyle = "#10130D"; g.fillRect(0, 0, W, H);
  const back = parts["backer_" + model.slot + ".png"], mask = parts["mask_" + model.slot + ".png"];
  if (back) g.drawImage(back, 0, 0, W, H);
  pass(true);
  if (mask) { g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0, W, H); g.globalCompositeOperation = "source-over"; }
  // Schlagschatten wie im Spiel; dafür die fertige Karte auf eine größere Fläche setzen.
  const card = document.createElement("canvas"), k = card.getContext("2d"); card.width = canvas.width; card.height = canvas.height; k.drawImage(canvas, 0, 0);
  canvas.width = (W + M * 2) * S; canvas.height = (H + M * 2) * S;
  g.save(); g.shadowColor = "#000"; g.shadowBlur = 10 * S; g.drawImage(card, M * S, M * S); g.restore();
  g.drawImage(card, M * S, M * S);
}
module.exports = { draw, files, FONTS };
