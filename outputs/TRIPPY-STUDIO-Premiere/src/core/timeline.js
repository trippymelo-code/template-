const { layout, lumetri, brandKey, groups, weights } = require("./model");
const { textArt, tga, rgb, frameArt } = require("./artwork");
const { outroArt } = require("./outro");
// A position edit reuses the same bitmap. Keep at most one bitmap per layer.
function artworkCache() {
  const layers = new Map();
  return (layer, render, ...args) => {
    const key = JSON.stringify(args);
    const cached = layers.get(layer);
    if (cached && cached.key === key) return cached.bitmap;
    const bitmap = render(...args);
    layers.set(layer, { key, bitmap });
    return bitmap;
  };
}
function solidArt(color) {
  const pixel = [...rgb(color), 255];
  return tga(256, 256, () => pixel);
}
const draw = (layer, render, ...args) => render(...args);
// 0.1.16: Alle Titel-Stilwerte in Pixeln der Short-Leinwand.
function hookStyle(s, W) {
  const k = W / 1080;
  return {
    text: s.text, size: s.size * k, ink: s.ink, outline: s.strokeColor, stroke: s.strokeOn === false ? 0 : s.stroke * k,
    plate: s.plate ? s.plateColor : null, maxWidth: W * 0.96,
    font: s.font, weight: weights[s.weight] || 400, italic: s.italic, upper: s.upper, spacing: s.spacing * k,
    radius: s.plateRadius * k,
    shadow: s.shadow ? { color: s.shadowColor, x: s.shadowX * k, y: s.shadowY * k, blur: s.shadowBlur * k, opacity: s.shadowOpacity / 100 } : null,
  };
}
// 0.1.28: Das Branding hat nur noch eine Größe (Breite im Short). Der Schriftzug wird immer in derselben
// Grundgröße (64) in dreifacher Auflösung gezeichnet und dann skaliert; Kontur, Schatten und Abstände
// bleiben dadurch im Verhältnis. Die frühere eigene Schriftgröße entfällt.
const BRAND_SIZE = 64, BRAND_RES = 3;
function brandStyle(s) {
  const values = Object.fromEntries(groups.Textstil.map(([key]) => [key, s[brandKey(key)]]));
  return {...hookStyle({...values, size:BRAND_SIZE, text:s.handle}, 1080 * BRAND_RES), maxWidth:1600 * BRAND_RES};
}
// 0.1.24: Branding liegt unter dem Titel (V4), der Titel obenauf (V5). Shorts bis 0.1.23 hatten
// Titel V4 und Branding V5; update.js erkennt sie und plant mit legacyTitles in der alten Reihenfolge.
function titleTracks(legacy) { return legacy ? { hook: 3, brand: 4 } : { hook: 4, brand: 3 }; }
// 0.1.25: Facecam liegt unter dem Gameplay. Shorts bis 0.1.24 hatten Gameplay V2 und Facecam V3 (legacyCam).
// 0.2.20: Items (V4) und Item-Rahmen (V5) liegen unter dem Gameplay (V6), damit Zoom auf Gameplay
// nicht hinter statischen Items/Overlays abgeschnitten wirkt. Alte Shorts bis 0.2.19 (legacyItems)
// behalten V2 Facecam, V3 Gameplay, V4 Branding, V5 Titel, V7 Facecam-Rahmen, V8 Items, V9 Item-Rahmen.
function videoTracks(opts = {}) {
  if (opts.legacyItems || opts.legacyCam || opts.legacyTitles) {
    return {
      ...titleTracks(opts.legacyTitles),
      game: opts.legacyCam ? 1 : 2,
      face: opts.legacyCam ? 2 : 1,
      faceBorder: 6,
      items: 7,
      itemBorder: 8,
      outro: 9,
    };
  }
  return {
    face: 1,
    faceBorder: 2,
    items: 3,
    itemBorder: 4,
    game: 5,
    brand: 6,
    hook: 7,
    outro: 9,
  };
}
const animation = (type, seconds) => (type && type !== "Aus" ? { type, seconds } : null);
function plan(s, source, cam, extra, bitmap = draw, opts = {}) {
  const T = videoTracks(opts);
  const g = layout(s, source, cam),
    fps = s.fps === "Auto" ? source.fps : Number(s.fps);
  if (s.cam && !g.face) throw Error("Separaten Facecam-Clip übernehmen.");
  const frames = Math.round((source.end - source.start) * fps);
  if (frames < 1) throw Error("Der Bereich ist kürzer als ein Ausgabeframe.");
  const tracks = Array(Math.max(6, T.game + 1, T.brand + 1, T.hook + 1)).fill(null),
    assets = [],
    audio = [];
  function media(key, c, motion, framesLong = frames, opacity = 100, at = 0) {
    return { key, c, motion, frames: framesLong, opacity, at };
  }
  function art(key, bitmap, x, y, width, framesLong, opacity, at) {
    const c = {
      w: bitmap.w,
      h: bitmap.h,
      path: "",
      name: key + ".tga",
      fps,
      start: 0,
      end: Math.max(frames, framesLong || 0) / fps,
      still: true,
      channels: 0,
    };
    if (bitmap.textStyle) c.name = key + ".mogrt";
    assets.push({ c, bytes: bitmap.bytes, textStyle: bitmap.textStyle, fallbackBytes: bitmap.fallbackBytes });
    return media(
      key,
      c,
      { position: [x, y], scale: width / bitmap.w, rect: [0, 0, 1, 1] },
      framesLong,
      opacity,
      at,
    );
  }
  if (s.bg === "Gameplay Blur")
    tracks[0] = media(
      "Hintergrund",
      source,
      g.back,
      frames,
      (s.opacity * s.brightness) / 100,
    );
  else if (s.bg !== "Aus") {
    const color = { Schwarz: "#000000", Violett: "#8B5CF6", Farbe: s.bgColor }[
      s.bg
    ];
    tracks[0] = art(
      "Hintergrund",
      bitmap("background", solidArt, color),
      0.5,
      0.5,
      g.H,
      frames,
      (s.opacity * s.brightness) / 100,
    );
  }
  tracks[T.game] = media("Gameplay", source, g.game);
  if (g.face) {
    const c = s.camSource === "Separater Clip" ? cam : source;
    if (c.end - c.start + 0.5 / c.fps < frames / fps - 0.5 / fps)
      throw Error("Der Facecam-Bereich ist kürzer als das Gameplay.");
    tracks[T.face] = media("Facecam", c, g.face);
    if (s.border > 0) {
      const b = Math.max(1, Math.round((s.border * g.W) / 1080));
      const w = Math.round(g.face.w) + 2 * b,
        h = Math.round(g.face.h) + 2 * b;
      while (tracks.length <= T.faceBorder) tracks.push(null);
      tracks[T.faceBorder] = art(
        "Facecam-Rahmen",
        bitmap("face", frameArt, w, h, b, s.borderColor),
        g.face.x,
        g.face.y,
        w,
      );
    }
  }
  if(g.item){
    while (tracks.length <= T.itemBorder) tracks.push(null);
    const item=g.item,edge=Math.round(s.itemBorder);
    const factor=(s.itemScale??100)/100;
    const w=Math.max(1,Math.round(item.w/factor))+2*edge,h=Math.max(1,Math.round(item.h/factor))+2*edge;
    tracks[T.items]=media("Items",source,item);
    tracks[T.itemBorder]=art("Item-Rahmen",bitmap("items", frameArt, w, h, edge, s.itemColor),item.x,item.y,w*factor);
  }
  if (s.title) {
    const a = bitmap("hook", textArt, hookStyle(s, g.W));
    tracks[T.hook] = art(
      "Hook",
      a,
      s.titleX / 100,
      s.titleY / 100,
      a.w,
      s.full
        ? frames
        : Math.min(frames, Math.max(1, Math.round(s.seconds * fps))),
    );
    tracks[T.hook].anim = animation(s.anim, s.animTime);
  }
  if (s.brand) {
    const width = (g.W * s.brandSize) / 100;
    if (s.brandType === "PNG-Logo") {
      if (!/^(?:[a-z]:[\\/]|\\\\).+\.png$/i.test(s.logo))
        throw Error("Lokales PNG-Logo auswählen.");
      const c = {
        w: s.logoW,
        h: s.logoH,
        name: "Logo",
        path: s.logo,
        fps,
        start: 0,
        end: frames / fps,
        still: true,
        channels: 0,
      };
      tracks[T.brand] = media(
        "Branding",
        c,
        {
          rect: [0, 0, 1, 1],
          position: [s.brandX / 100, s.brandY / 100],
          scale: width / c.w,
        },
        frames,
        s.brandOpacity,
      );
    } else {
      const a = bitmap("brand", textArt, brandStyle(s));
      tracks[T.brand] = art(
        "Branding",
        a,
        s.brandX / 100,
        s.brandY / 100,
        width,
        frames,
        s.brandOpacity,
      );
    }
    tracks[T.brand].anim = animation(s.brandAnim, s.animTime);
  }
  let outroFrames = 0;
  if (s.outro) {
    outroFrames = Math.max(1, Math.round(s.outroSeconds * fps));
    while (tracks.length < T.outro) tracks.push(null);
    const logos = [["YouTube", s.outroYouTube], ["TikTok", s.outroTikTok], ["Twitch", s.outroTwitch]].filter((l) => l[1]).map((l) => l[0]);
    const a = bitmap("outro", outroArt, g.W, g.H, { line: s.outroLine, name: s.outroName, bg: s.outroBg, ink: s.outroInk,
      stroke: s.outroStroke, font: s.outroFont, weight: weights[s.outroWeight] || 900, logos,
      lineSize: s.outroLineSize, lineInk: s.outroLineInk, lineStroke: s.outroLineStroke, lineStrokeWidth: s.outroLineStrokeWidth,
      nameSize: s.outroNameSize, nameStrokeWidth: s.outroNameStrokeWidth,
      logoSize: s.outroLogoSize, logoStroke: s.outroLogoStroke, logoBorder: s.outroLogoBorder });
    tracks[T.outro] = art("Outro", a, 0.5, 0.5, g.W, outroFrames, 100, frames);
    // 0.1.26: Kurzer Pop beim Erscheinen des Outros (0,3 s).
    tracks[T.outro].anim = animation(s.outroAnim, 0.3);
  }
  // 0.1.16: Lumetri-Werte für die Spuren aus dem Gameplay-Bild (Items immer wie Gameplay).
  const look = lumetri(s);
  if (look)
    for (const l of tracks)
      if (l && !l.c.still && (l.key === "Gameplay" || l.key === "Items" ||
        (l.key === "Hintergrund" && s.lcTarget !== "Nur Gameplay") ||
        (l.key === "Facecam" && s.lcTarget === "Alles inkl. Facecam")))
        l.lumetri = look;
  if (s.audio === "Quelle" && source.channels !== 0) {
    if (![1, 2].includes(source.channels))
      throw Error(
        "Audiokanäle unklar oder Mehrkanalquelle. Hauptaudio auf Stumm setzen und eine Mono-/Stereoquelle als Zusatzton wählen.",
      );
    audio[0] = media("Hauptaudio", source, null);
  }
  if (extra) {
    if (extra.path === source.path && audio[0])
      throw Error("Dieselbe Audiodatei wurde zweimal gewählt.");
    if (
      ![1, 2].includes(extra.channels) ||
      extra.end - extra.start + 0.5 / fps < frames / fps
    )
      throw Error(
        "Zusatzton benötigt einen ausreichend langen Mono-/Stereobereich.",
      );
    audio[1] = media("Zusatzton", extra, null);
  }
  return {
    g,
    fps,
    frames,
    total: frames + outroFrames,
    tracks,
    assets,
    audio,
    blur: s.bg === "Gameplay Blur" ? s.blur : 0,
  };
}
const esc = (v) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
function url(path) {
  // 0.1.15: Verschachtelte Quell-Timeline; nur als Verweis im gespeicherten XML, nicht importiert.
  if (/^sequence:/i.test(path)) return path;
  const p = path.replace(/\\/g, "/");
  if (!/^[a-z]:\//i.test(p) && !p.startsWith("//"))
    throw Error("Kein absoluter Medienpfad: " + path);
  return (
    (p.startsWith("//") ? "file://" : "file://localhost/") +
    p
      .replace(/^\/\//, "")
      .split("/")
      .map((seg, i) => (i === 0 ? seg : encodeURIComponent(seg)))
      .join("/")
  );
}
function rate(fps) {
  const nominal = Math.round(fps);
  const ntsc = Math.abs(fps - (nominal * 1000) / 1001) < 0.007;
  if (!ntsc && Math.abs(fps - nominal) > 0.007)
    throw Error("Ungewöhnliche Bildrate: " + fps);
  return (
    "<rate><timebase>" +
    nominal +
    "</timebase><ntsc>" +
    (ntsc ? "TRUE" : "FALSE") +
    "</ntsc></rate>"
  );
}
function xml(name, p) {
  const files = new Map(),
    sequenceRate = rate(p.fps);
  function format(w, h, fps) {
    return (
      "<samplecharacteristics>" +
      rate(fps) +
      "<width>" +
      w +
      "</width><height>" +
      h +
      "</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics>"
    );
  }
  function file(c) {
    if (files.has(c.path)) return '<file id="' + files.get(c.path) + '"/>';
    const id = "file-" + (files.size + 1);
    files.set(c.path, id);
    const a =
      c.channels > 0
        ? "<audio><channelcount>" + c.channels + "</channelcount></audio>"
        : "";
    const v = c.w ? "<video>" + format(c.w, c.h, c.fps) + "</video>" : "";
    return (
      '<file id="' +
      id +
      '"><name>' +
      esc(c.name) +
      "</name><pathurl>" +
      esc(url(c.path)) +
      "</pathurl>" +
      rate(c.fps) +
      "<duration>" +
      Math.ceil((c.duration || c.end) * c.fps) +
      "</duration><media>" +
      v +
      a +
      "</media></file>"
    );
  }
  function clip(l, index, audio) {
    if (!l) return "";
    const c = l.c,
      start = Math.round(c.start * c.fps),
      end = Math.round((c.start + l.frames / p.fps) * c.fps);
    return (
      '<clipitem id="' +
      (audio ? "a" : "v") +
      (index + 1) +
      '"><name>' +
      esc(l.key) +
      "</name><enabled>TRUE</enabled><duration>" +
      Math.ceil((c.duration || c.end) * c.fps) +
      "</duration>" +
      rate(c.fps) +
      "<start>" +
      (l.at || 0) +
      "</start><end>" +
      ((l.at || 0) + l.frames) +
      "</end><in>" +
      start +
      "</in><out>" +
      end +
      "</out>" +
      (c.still ? "<stillframe>TRUE</stillframe>" : "") +
      file(c) +
      (audio
        ? "<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>"
        : "") +
      "</clipitem>"
    );
  }
  const video = p.tracks
    .map(
      (l, i) =>
        "<track>" +
        clip(l, i, false) +
        "<enabled>TRUE</enabled><locked>FALSE</locked></track>",
    )
    .join("");
  const audio = Array.from(
    { length: 3 },
    (_, i) =>
      '<track premiereTrackType="' +
      (p.audio[i]?.c.channels === 1 ? "Mono" : "Stereo") +
      '">' +
      clip(p.audio[i], i, true) +
      "<enabled>TRUE</enabled><locked>FALSE</locked></track>",
  ).join("");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="short"><name>' +
    esc(name) +
    "</name><duration>" +
    (p.total || p.frames) +
    "</duration>" +
    sequenceRate +
    "<media><video><format>" +
    format(p.g.W, p.g.H, p.fps) +
    "</format>" +
    video +
    "</video><audio><numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>" +
    audio +
    "</audio></media></sequence></xmeml>"
  );
}
function hookSrt(text, frames, fps) {
  const ms = Math.round((frames * 1000) / fps);
  const two = (v) => String(v).padStart(2, "0");
  const stamp =
    two(Math.floor(ms / 3600000)) +
    ":" +
    two(Math.floor(ms / 60000) % 60) +
    ":" +
    two(Math.floor(ms / 1000) % 60) +
    "," +
    String(ms % 1000).padStart(3, "0");
  return "1\r\n00:00:00,000 --> " + stamp + "\r\n" + String(text).replace(/\r?\n/g, "\r\n") + "\r\n";
}
module.exports = { videoTracks, titleTracks, brandStyle, artworkCache, plan, xml, url, rate, hookSrt, hookStyle };
