// Item-Karte: Werte und Beschreibung aus den Spieldaten als Bild. Ohne Premiere- oder Dateizugriff.
const W = 760, PAD = 30;
const SLOT = { weapon: ["#c8792b", "#4a2c12", "#2b1b0e"], vitality: ["#6f9a35", "#2c3d17", "#1a2410"], spirit: ["#8a5cc0", "#38245a", "#211636"] };
const EFFECT = { StatusEffectEMP: "silenced", StatusEffectDisarmed: "disarmed", StatusEffectStun: "stun", StatusEffectImmobilize: "immobilize", StatusEffectInvisible: "invisible" };
const WORDS = {
  english: { passive: "Passive", active: "Active", souls: "Souls" },
  german: { passive: "Passiv", active: "Aktiv", souls: "Seelen" },
};

function stat(p) {
  if (!p || p.value === undefined || p.value === null || !p.label) return null;
  const raw = String(p.value).trim(), n = parseFloat(raw);
  if (!raw || n === 0) return null;
  const unit = p.postfix && !raw.endsWith(p.postfix.trim()) ? p.postfix : "";
  const sign = /sign/.test(p.prefix || "") ? (n > 0 && !/^[+-]/.test(raw) ? "+" : "") : (p.prefix || "").replace(/\{[^}]*\}/g, "");
  return { value: sign + raw + unit, label: p.label, css: p.css_class || "" };
}
// HTML der Spieldaten in Textstücke zerlegen: [{t, hi}]
function runs(html) {
  const out = [];
  let hi = 0;
  const clean = String(html || "").replace(/\s+/g, " ").replace(/<svg[\s\S]*?<\/svg>/gi, "").replace(/<br\s*\/?>/gi, " \n ");
  const open = [];
  for (const part of clean.split(/(<[^>]*>)/)) {
    if (/^<span/i.test(part)) { const on = /highlight/i.test(part); open.push(on); if (on) hi++; }
    else if (/^<\/span/i.test(part)) { if (open.pop()) hi--; }
    else if (part && part[0] !== "<") out.push({ t: part.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"), hi: hi > 0 });
  }
  return out;
}
// Rohdaten eines Items auf das kürzen, was die Karte zeigt.
function parse(item) {
  const props = item.properties || {}, stats = (names, seen) => (names || []).filter((n) => !seen.has(n) && seen.add(n)).map((n) => stat(props[n])).filter(Boolean);
  // Zustände wie „Silenced“ stehen nicht bei den Werten, sondern nur mit Name und Symbol da.
  const effects = (list) => (list || []).filter((x) => x && x.localized_name && !props[x.name]).map((x) => ({ value: "", label: x.localized_name, css: EFFECT[x.name] || "" }));
  const sections = (item.tooltip_sections || []).map((s) => {
    const seen = new Set(), cooldown = (s.section_attributes || []).some((a) => [...(a.properties || []), ...(a.elevated_properties || [])].includes("AbilityCooldown")) && stat(props.AbilityCooldown);
    if (cooldown) seen.add("AbilityCooldown");
    return { type: s.section_type || "innate", cooldown: cooldown ? cooldown.value : "", blocks: (s.section_attributes || []).map((a) => ({
      text: runs(a.loc_string),
      main: [...stats([...(a.important_properties || []), ...(a.important_properties_with_icon || []).map((x) => x && x.name || x)], seen), ...effects(a.important_properties_with_icon)],
      more: stats([...(a.elevated_properties || []), ...(a.properties || [])], seen),
    })).filter((b) => b.text.length || b.main.length || b.more.length) };
  }).filter((s) => s.blocks.length);
  if (!sections.some((s) => s.blocks.some((b) => b.text.length)) && item.description && item.description.desc)
    sections.push({ type: "passive", blocks: [{ text: runs(item.description.desc), main: [], more: [] }] });
  return { name: item.name, cost: item.cost || 0, slot: item.item_slot_type || "weapon", sections };
}
function wrap(g, parts, width, size) {
  const lines = [[]];
  let x = 0;
  for (const p of parts) for (const word of p.t.split(/( +|\n)/)) {
    if (!word) continue;
    if (word === "\n") { if (lines[lines.length - 1].length) lines.push([]); x = 0; continue; }
    g.font = (p.hi ? "700 " : "400 ") + size + "px 'Segoe UI', sans-serif";
    const w = g.measureText(word).width;
    if (x + w > width && x > 0) { lines.push([]); x = 0; }
    if (!x && !word.trim()) continue;
    lines[lines.length - 1].push({ t: word, x, hi: p.hi }); x += w;
  }
  return lines.filter((l) => l.length);
}
// Zeichnet auf canvas und passt dessen Höhe an. icon ist ein geladenes Bild.
function draw(canvas, model, icon, language) {
  const g = canvas.getContext("2d"), words = WORDS[language] || WORDS.english, [accent, mid, dark] = SLOT[model.slot] || SLOT.weapon;
  const font = (size, weight) => { g.font = (weight || 400) + " " + size + "px 'Segoe UI', sans-serif"; };
  const text = (parts, x, y, size, paint) => {
    const lines = wrap(g, parts, W - PAD - x, size), step = Math.round(size * 1.32);
    if (paint) lines.forEach((l, i) => l.forEach((p) => { font(size, p.hi ? 700 : 400); g.fillStyle = p.hi ? "#ffffff" : "#e6dccb"; g.fillText(p.t, x + p.x, y + i * step + size); }));
    return lines.length * step;
  };
  const row = (s, x, y, paint, big) => text([{ t: s.value, hi: true }, { t: " " + s.label, hi: false }], x, y, big ? 32 : 28, paint);
  const pass = (paint) => {
    let y = 166;
    if (paint) {
      g.fillStyle = mid; g.fillRect(0, 0, W, y);
      g.fillStyle = accent; g.fillRect(0, y - 5, W, 5);
      g.fillStyle = "#f1e4cc"; g.fillRect(PAD, 24, 112, 112);
      if (icon) g.drawImage(icon, PAD + 6, 30, 100, 100);
      let size = 46; font(size, 700);
      while (size > 26 && g.measureText(model.name).width > W - PAD * 2 - 136) font(--size, 700);
      g.fillStyle = "#fff4dc"; g.fillText(model.name, PAD + 136, 72);
      font(34, 700); g.fillStyle = "#8df5cf";
      if (model.cost) g.fillText(model.cost.toLocaleString(language === "german" ? "de-DE" : "en-US") + " " + words.souls, PAD + 136, 122);
    }
    y += 18;
    for (const s of model.sections) {
      if (words[s.type]) {
        if (paint) { g.fillStyle = "rgba(0,0,0,.38)"; g.fillRect(0, y, W, 46); font(26, 700); g.fillStyle = accent; g.fillText(words[s.type] + (s.cooldown ? " · " + s.cooldown : ""), PAD, y + 33); }
        y += 60;
      }
      for (const b of s.blocks) {
        if (b.text.length) y += text(b.text, PAD, y, 30, paint) + 12;
        for (const m of b.main) {
          const h = row(m, PAD + 20, y + 10, false, true) + 24;
          if (paint) { g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(PAD, y, W - PAD * 2, h); g.fillStyle = accent; g.fillRect(PAD, y, 6, h); row(m, PAD + 20, y + 10, true, true); }
          y += h + 8;
        }
        for (const m of b.more) y += row(m, PAD, y, paint, false) + 2;
        y += 10;
      }
    }
    return y + 12;
  };
  canvas.width = W; canvas.height = 10;
  const H = Math.ceil(pass(false));
  canvas.height = H; // setzt den Zeichenzustand zurück
  g.beginPath();
  const r = 18; g.moveTo(r, 0); g.arcTo(W, 0, W, H, r); g.arcTo(W, H, 0, H, r); g.arcTo(0, H, 0, 0, r); g.arcTo(0, 0, W, 0, r); g.closePath(); g.clip();
  g.fillStyle = dark; g.fillRect(0, 0, W, H);
  pass(true);
  return { width: W, height: H };
}
module.exports = { parse, draw };
