const layouts = require("../presets/layouts.json");
const animations = ["Aus", "Mini-Pop", "Plop", "Einblenden", "Von unten", "Zoom"];
const weights = { "Dünn": 100, "Leicht": 300, "Normal": 400, "Mittel": 500, "Halbfett": 600, "Fett": 700, "Extrafett": 800, "Black": 900 };
// [key, label, default, minimum/options, maximum]. All positions are canvas percentages.
// 0.1.10: Standardwerte = Preset „Test“ (Classic, 9:16), mit dem der erste funktionierende Short entstand.
const groups = {
  Ausgabe: [
    ["width", "Kurze Kante (Richtwert in px)", 1080, [1080, 1440, 2160]],
    ["aspect", "Bildformat", "9:16", ["9:16","19:8","19:16","8:19","16:19","16:9","1:1"]],
    ["shortForm", "Short mit Template erstellen", true],
    ["fps", "Bilder/s", "60", ["Auto", "30", "60"]],
    ["audio", "Hauptaudio", "Quelle", ["Quelle", "Stumm"]],
  ],
  Gameplay: [
    ["zoom", "Zoom (%)", 170, 10, 500],
    ["gameX", "Mitte X (%)", 50, -100, 200],
    ["gameY", "Mitte Y (%)", 50, -100, 200],
    ["lockAspect", "Seitenverhältnis beibehalten", true],
    ["stretch", "Höhe bei freiem Verhältnis (%)", 100, 10, 300],
    ["left", "Crop links (%)", 0, 0, 99],
    ["right", "Crop rechts (%)", 0, 0, 99],
    ["top", "Crop oben (%)", 0, 0, 99],
    ["bottom", "Crop unten (%)", 0, 0, 99],
  ],
  Facecam: [
    ["cam", "Facecam aktiv", true],
    [
      "camSource",
      "Quelle",
      "OBS-Ausschnitt",
      ["OBS-Ausschnitt", "Separater Clip"],
    ],
    ["cx", "Quelle links (0–1)", 0, 0, 0.999],
    ["cy", "Quelle oben (0–1)", 0.33, 0, 0.999],
    ["cw", "Quellbreite (0–1)", 0.15, 0.001, 1],
    ["ch", "Quellhöhe (0–1)", 0.145, 0.001, 1],
    [
      "camRatio",
      "Bildformat",
      "Quelle",
      ["Quelle", "16:9", "4:3", "1:1", "9:16"],
    ],
    ["camSize", "Facecam-Skalierung (% der Short-Breite)", 83, 2, 200],
    ["camX", "Facecam-Position X (% im Short)", 49, -100, 200],
    ["camY", "Facecam-Position Y (% im Short)", 10, -100, 200],
    ["border", "Rahmen (px bei 1080)", 0, 0, 40],
    ["borderColor", "Rahmenfarbe", "#8B5CF6"],
  ],
  "Item-Box": [
    ["itemOn","Item-Box anzeigen",false],
    ["itemLeft","Items links (%)",60,0,99.9],
    ["itemTop","Items oben (%)",72,0,99.9],
    ["itemRight","Items rechts (%)",5,0,99.9],
    ["itemBottom","Items unten (%)",6,0,99.9],
    ["itemSize","Item-Box-Breite (%)",45,2,150],
    ["itemScale","Item-Skalierung (%)",100,10,300],
    ["itemX","Item-Box Mitte X (%)",50,-100,200],
    ["itemY","Item-Box Mitte Y (%)",80,-100,200],
    ["itemBorder","Rahmenstärke (px im Short)",4,1,40],
    ["itemColor","Item-Rahmenfarbe","#FFFFFF"],
  ],
  Hintergrund: [
    [
      "bg",
      "Hintergrund",
      "Gameplay Blur",
      ["Aus", "Gameplay Blur", "Schwarz", "Violett", "Farbe"],
    ],
    ["bgTint", "Gameplay-Tönung (RGB)", "#8950DC"],
    ["bgTintAmount", "Deckkraft der Tönung (%)", 0, 0, 100],
    ["bgColor", "Eigene Farbe", "#19191F"],
    ["bgZoom", "Füllzoom (%)", 180, 100, 300],
    ["blur", "Unschärfe (%)", 15, 0, 100],
    ["brightness", "Helligkeit (%)", 78, 0, 100],
    ["opacity", "Deckkraft (%)", 100, 0, 100],
  ],
  Titel: [
    ["title", "Hook aktiv", true],
    ["text", "Titeltext", "#1 VIN LARPER"],
    ["titleX", "Mitte X (%)", 50, -100, 200],
    ["titleY", "Mitte Y (%)", 25, -100, 200],
    ["full", "Gesamter Clip", false],
    ["seconds", "Einstieg (s)", 3.5, 0.05, 120],
    // 0.1.25: Einblend-Effekt per Keyframes auf Bewegung/Deckkraft.
    ["anim", "Einblend-Effekt", "Plop", animations],
    ["animTime", "Effektdauer (s)", 0.35, 0.05, 2],
  ],
  // 0.1.16: Textstil als eigene Gruppe. Gespeichert bleibt alles flach in den Einstellungen.
  Textstil: [
    // 0.1.23: Premiere 26 gibt Textebenen nicht ans Panel frei (keine Live-Änderung, keine Kontur).
    // Standard ist deshalb wieder der Bild-Titel; die Textebene ist optional.
    ["textLayers", "Als Premiere-Textebene einfügen", false],
    // 0.1.25: Alle installierten Windows-Schriften und frei wählbarer Schriftschnitt statt nur „Fett“.
    ["font", "Schriftart", "TRIPPY Standard"],
    ["size", "Schriftgröße (px bei 1080)", 80, 8, 240],
    ["weight", "Schriftschnitt", "Normal", Object.keys(weights)],
    ["italic", "Kursiv", false],
    ["upper", "Großbuchstaben", false],
    ["spacing", "Zeichenabstand (px bei 1080)", 0, -10, 60],
    ["ink", "Schriftfarbe", "#FFFFFF"],
    ["strokeOn", "Kontur aktivieren", true],
    ["strokeColor", "Konturfarbe", "#000000"],
    ["stroke", "Kontur (px bei 1080)", 4, 0, 20],
    ["plate", "Hinterlegung", true],
    ["plateColor", "Hintergrundfarbe", "#6D28D9"],
    ["plateRadius", "Ecken abrunden (px bei 1080)", 0, 0, 80],
    ["shadow", "Schatten", false],
    ["shadowColor", "Schattenfarbe", "#000000"],
    ["shadowX", "Schatten X (px bei 1080)", 4, -40, 40],
    ["shadowY", "Schatten Y (px bei 1080)", 6, -40, 40],
    ["shadowBlur", "Schatten-Weichheit (px bei 1080)", 8, 0, 40],
    ["shadowOpacity", "Schatten-Deckkraft (%)", 70, 0, 100],
  ],
  // 0.1.16: Lumetri-Farbe in Premiere. Nur die wichtigsten Regler der Grundkorrektur und „Kreativ“.
  Farbkorrektur: [
    ["lcOn", "Farbkorrektur aktiv", false],
    ["lcTarget", "Anwenden auf", "Gameplay + Hintergrund", ["Gameplay + Hintergrund", "Nur Gameplay", "Alles inkl. Facecam"]],
    ["lcExposure", "Belichtung", 0, -3, 3],
    ["lcContrast", "Kontrast", 0, -100, 100],
    ["lcHighlights", "Lichter", 0, -100, 100],
    ["lcShadows", "Tiefen", 0, -100, 100],
    ["lcTemperature", "Temperatur (kalt ↔ warm)", 0, -100, 100],
    ["lcTint", "Farbton (grün ↔ magenta)", 0, -100, 100],
    ["lcSaturation", "Sättigung", 100, 0, 200],
    ["lcVibrance", "Dynamik", 0, -100, 100],
    ["lcSharpen", "Schärfe", 0, 0, 100],
  ],
  Branding: [
    ["brand", "Branding aktiv", true],
    ["brandType", "Element", "Benutzername", ["Benutzername", "PNG-Logo"]],
    ["handle", "Benutzername", "@TRIPPYMELO"],
    ["brandSize", "Größe (% der Breite)", 50, 2, 100],
    ["brandX", "Mitte X (%)", 50, -100, 200],
    ["brandY", "Mitte Y (%)", 82, -100, 200],
    ["brandOpacity", "Deckkraft (%)", 80, 0, 100],
    ["logo", "PNG-Dateipfad", ""],
    ["logoW", "Logo-Breite (px)", 512, 1, 32768],
    ["logoH", "Logo-Höhe (px)", 512, 1, 32768],
    ["brandAnim", "Einblend-Effekt", "Aus", animations],
  ],
  // 0.1.25: Kurzes Outro am Ende mit Spruch, Kanalname und Plattform-Logos.
  Outro: [
    ["outro", "Outro anhängen", true],
    ["outroSeconds", "Outro-Dauer (s)", 1, 0.5, 5],
    ["outroLine", "Spruch", "LIVE ALMOST EVERY DAY"],
    ["outroName", "Kanalname", "TRIPPYMELO"],
    // 0.1.26: Schwarzer Hintergrund, graue Kontur statt lila Akzent, optionaler Pop-Effekt.
    ["outroBg", "Hintergrundfarbe", "#000000"],
    ["outroAnim", "Pop-Effekt", "Mini-Pop", animations],
    // 0.1.28: Eigene Schrift fürs Outro (vorher immer die Titelschrift).
    ["outroFont", "Schriftart", "TRIPPY Standard"],
    ["outroWeight", "Schriftschnitt", "Black", Object.keys(weights)],
    // 0.1.27: Spruch, Kanalname und Logos getrennt: Größe per Schieberegler, Farbe und Kontur je Element.
    ["outroLineSize", "Spruch: Größe (px)", 54, 16, 200],
    ["outroLineInk", "Spruch: Farbe", "#FFFFFF"],
    ["outroLineStroke", "Spruch: Konturfarbe", "#8C8C8C"],
    ["outroLineStrokeWidth", "Spruch: Konturstärke (px)", 3, 0, 20],
    ["outroNameSize", "Kanalname: Größe (px)", 128, 30, 320],
    ["outroInk", "Kanalname: Farbe", "#FFFFFF"],
    ["outroStroke", "Kanalname: Konturfarbe", "#8C8C8C"],
    ["outroNameStrokeWidth", "Kanalname: Konturstärke (px)", 6, 0, 30],
    ["outroLogoSize", "Logos: Größe (px)", 170, 60, 320],
    ["outroLogoStroke", "Logos: Randfarbe", "#8C8C8C"],
    ["outroLogoBorder", "Logos: Randstärke (px)", 6, 0, 30],
    ["outroYouTube", "YouTube-Logo", true],
    ["outroTikTok", "TikTok-Logo", true],
    ["outroTwitch", "Twitch-Logo", true],
  ],
};
const brandKey = key => "brandText" + key[0].toUpperCase() + key.slice(1);
const brandDefaults = { size: 64, stroke: 2, plate: false };
for (const [key,label,base,...range] of groups.Textstil) {
  groups.Branding.push([brandKey(key), label, brandDefaults[key] ?? base, ...range]);
}
const fields = Object.values(groups).flat();
function preset(layout = "Classic") {
  if (!Object.prototype.hasOwnProperty.call(layouts, layout))
    throw Error("Unbekanntes Layout.");
  return Object.assign(
    Object.fromEntries(fields.map(([k, , v]) => [k, v])),
    { layout },
    layouts[layout],
  );
}
// 0.1.25: „Fett“ (an/aus) wurde zum Schriftschnitt. Alte Einstellungen mit Fett behalten ihr Aussehen.
function migrate(s) {
  if (!s || typeof s !== "object") return s;
  const out = { ...s };
  for (const [bold, weight] of [["bold", "weight"], ["brandTextBold", "brandTextWeight"]]) {
    if (out[weight] === undefined && typeof out[bold] === "boolean") out[weight] = out[bold] ? "Black" : "Normal";
    delete out[bold];
  }
  if (typeof out.text === "string") out.text = out.text.replace(/\r\n?/g, "\n");
  return out;
}
function validate(s) {
  if (!s || typeof s !== "object" || typeof s.layout !== "string")
    throw Error("Einstellungen oder Layout fehlen.");
  s = migrate(s);
  const clean = preset(s.layout);
  for (const [k, label, base, range, max] of fields) {
    // Ältere Einstellungen ohne neue Felder erhalten deren Standardwert.
    const v = s[k] === undefined ? base : s[k];
    if (
      typeof v !== typeof base ||
      (Array.isArray(range) && !range.includes(v)) ||
      (typeof v === "number" &&
        (!Number.isFinite(v) ||
          (typeof range === "number" && (v < range || v > max)))) ||
      (typeof v === "string" &&
        (v.length > (k === "logo" ? 1024 : 180) || (k === "text" ? /[\x00-\x09\x0b-\x1f]/ : /[\x00-\x1f]/).test(v))) ||
      (typeof base === "string" &&
        base.startsWith("#") &&
        base.length === 7 &&
        !/^#[a-f0-9]{6}$/i.test(v))
    )
      throw Error("Ungültiger Wert für " + label + ".");
    clean[k] = v;
  }
  if (clean.left + clean.right >= 100 || clean.top + clean.bottom >= 100)
    throw Error("Gameplay-Crop entfernt das gesamte Bild.");
  if(clean.itemLeft+clean.itemRight>99.90000001 || clean.itemTop+clean.itemBottom>99.90000001)throw Error("Der Item-Ausschnitt muss je Achse mindestens 0,1 % des Quellbildes enthalten.");
  if (clean.cx + clean.cw > 1.0000001 || clean.cy + clean.ch > 1.0000001)
    throw Error("Facecam-Quellbereich liegt außerhalb des Bildes.");
  if (clean.shortForm && clean.title && !clean.text.trim()) throw Error("Titeltext fehlt.");
  if (clean.text.split("\n").length > 6) throw Error("Titeltext: höchstens 6 Zeilen.");
  if (clean.shortForm && clean.outro && !clean.outroName.trim() && !clean.outroLine.trim()) throw Error("Outro-Text fehlt.");
  if (clean.brand && clean.brandType === "Benutzername" && !clean.handle.trim())
    throw Error("Benutzername fehlt.");
  return clean;
}
function pack(s) {
  return JSON.stringify({ version: 1, settings: validate(s) }, null, 2);
}
function unpack(raw) {
  const p = JSON.parse(raw);
  if (!p || p.version !== 1) throw Error("Unbekannte Preset-Version.");
  return validate(p.settings);
}
function sourceCheck(c) {
  if (
    !c ||
    ![c.w, c.h, c.fps, c.start, c.end].every(Number.isFinite) ||
    Math.min(c.w, c.h, c.fps) <= 0 ||
    c.start < 0 ||
    c.end <= c.start
  )
    throw Error("Gültigen Videoclip mit positivem In/Out-Bereich auswählen.");
}
function fit(c, rect, width, x, y, W, H) {
  const [l, t, w, h] = rect,
    scale = width / (c.w * w),
    height = c.h * h * scale;
  return {
    x,
    y,
    w: width,
    h: height,
    rect,
    scale,
    position: [
      x + ((0.5 - l - w / 2) * c.w * scale) / W,
      y + ((0.5 - t - h / 2) * c.h * scale) / H,
    ],
  };
}
function dimensions(s) {
  const [a,b]=s.aspect.split(":").map(Number);
  const unit=2*Math.round(s.width/(2*Math.min(a,b)));
  return {W:a*unit,H:b*unit};
}
function layout(s, source, camera) {
  sourceCheck(source);
  s = validate(s);
  const {W,H}=dimensions(s);
  const game = fit(
    source,
    [
      s.left / 100,
      s.top / 100,
      1 - (s.left + s.right) / 100,
      1 - (s.top + s.bottom) / 100,
    ],
    (W * s.zoom) / 100,
    s.gameX / 100,
    s.gameY / 100,
    W,
    H,
  );
  if (!s.lockAspect) {
    game.scaleY = (game.scale * s.stretch) / 100;
    game.h *= s.stretch / 100;
    game.position[1] = game.y + ((game.position[1] - game.y) * s.stretch) / 100;
  }
  const c = s.camSource === "Separater Clip" ? camera : source;
  let face = null;
  if (s.cam && c) {
    sourceCheck(c);
    let [x, y, w, h] = [s.cx, s.cy, s.cw, s.ch];
    if (s.camRatio !== "Quelle") {
      const [a, b] = s.camRatio.split(":").map(Number),
        ratio = a / b;
      const nw = Math.min(w, (h * c.h * ratio) / c.w),
        nh = Math.min(h, (w * c.w) / (ratio * c.h));
      x += (w - nw) / 2;
      y += (h - nh) / 2;
      w = nw;
      h = nh;
    }
    face = fit(
      c,
      [x, y, w, h],
      (W * s.camSize) / 100,
      s.camX / 100,
      s.camY / 100,
      W,
      H,
    );
  }
  const back = fit(
    source,
    [0, 0, 1, 1],
    (Math.max(W, (H * source.w) / source.h) * s.bgZoom) / 100,
    0.5,
    0.5,
    W,
    H,
  );
  const item=s.itemOn?fit(source,[
    s.itemLeft/100,s.itemTop/100,(100-s.itemLeft-s.itemRight)/100,(100-s.itemTop-s.itemBottom)/100
  ],W*s.itemSize/100*(s.itemScale/100),s.itemX/100,s.itemY/100,W,H):null;
  return { W, H, game, face, back, item };
}
// Werte für Lumetri-Farbe (Schlüssel wie in host.jsx) oder null, wenn die Korrektur aus ist.
const lumetriKeys = ["exposure", "contrast", "highlights", "shadows", "temperature", "tint", "saturation", "vibrance", "sharpen"];
function lumetri(s) {
  if (!s.lcOn) return null;
  return Object.fromEntries(lumetriKeys.map((k) => [k, s["lc" + k[0].toUpperCase() + k.slice(1)]]));
}
const neutralLumetri = Object.fromEntries(lumetriKeys.map((k) => [k, k === "saturation" ? 100 : 0]));
// Schlüssel, die ein Stil-Preset der jeweiligen Gruppe speichert.
const styleKeys = {
  Textstil: groups.Textstil.map((f) => f[0]),
  Farbkorrektur: groups.Farbkorrektur.map((f) => f[0]),
};
// 0.2.12/0.2.13: Werte, die „Auf Standard zurücksetzen“ zurücksetzt. Bedienelemente oben (Format, Short, Titeltext)
// und das gewählte Logo samt seiner Maße bleiben unberührt.
const keepOnReset = ["aspect", "shortForm", "title", "text", "logo", "logoW", "logoH"];
function resetKeys(group) {
  return (groups[group] || []).map((f) => f[0]).filter((k) => !keepOnReset.includes(k));
}
module.exports = { brandKey, resetKeys, migrate, weights, animations,
  lumetri,
  neutralLumetri,
  styleKeys,
  dimensions,
  layouts,
  groups,
  fields,
  preset,
  validate,
  pack,
  unpack,
  layout,
  sourceCheck,
};
