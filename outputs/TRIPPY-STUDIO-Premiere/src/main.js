const { storage, call } = require("./bridge");
const fs = storage.localFileSystem;
const host = require("./adapter"),
  model = require("./core/model"),
  store = require("./core/store");
const {drag,scrub,bounded}=require("./drag");
const units = require("./units");
const { preview } = require("./core/preview");
const color = require("./core/color");
const { STANDARD, canvas2d, fonts: featured } = require("./core/artwork");
// 0.2.5: Deadlock-Schriften aus panel/fonts/deadlock (Install-Fonts.ps1 installiert sie), eigene Gruppe oben.
const deadlockFonts = require("./assets/deadlock-fonts.json");
// 0.1.25: Alle installierten Schriften; ohne Node-Zugriff bleibt die kuratierte Liste.
// 0.2.18: Erst bei Bedarf (Öffnen einer Schriftauswahl) scannen, damit der Panelstart nicht
// synchron hunderte Windows-Schriftdateien einliest.
let systemFontsLoaded = false;
let sortedInstalledFonts = null;
function systemFonts(loadNow = false) {
  if (!systemFontsLoaded && !loadNow) return new Map();
  try {
    const map = require("./fonts").installedFonts();
    systemFontsLoaded = true;
    return map;
  } catch (e) { return new Map(); }
}
function sortedSystemFonts() {
  if (!systemFontsLoaded) return [];
  if (!sortedInstalledFonts) {
    sortedInstalledFonts = [...systemFonts(true).keys()].sort((a, b) => a.localeCompare(b, "de"));
  }
  return sortedInstalledFonts;
}
// 0.1.16: Felder, die nur bei aktivem Schalter erscheinen, und Zwischenüberschriften.
const needs = {
  stroke:"strokeOn", strokeColor:"strokeOn",
  plateColor: "plate", plateRadius: "plate",
  shadowColor: "shadow", shadowX: "shadow", shadowY: "shadow", shadowBlur: "shadow", shadowOpacity: "shadow",
  ...Object.fromEntries(model.groups.Farbkorrektur.map((f) => f[0]).filter((k) => k !== "lcOn").map((k) => [k, "lcOn"])),
  ...Object.fromEntries(model.groups.Outro.map((f) => f[0]).filter((k) => k !== "outro").map((k) => [k, "outro"])),
};
for (const [key, parent] of Object.entries(needs)) {
  if (model.groups.Textstil.some(f => f[0] === key)) needs[model.brandKey(key)] = model.brandKey(parent);
}
const switches = new Set(Object.values(needs));
const headings = { font: "Schrift", ink: "Farbe & Kontur", plate: "Hinterlegung", shadow: "Schatten", lcExposure: "Manuell anpassen",
  outroLineSize: "Spruch gestalten", outroNameSize: "Kanalname gestalten", outroLogoSize: "Logos gestalten" };
const fontCache = new Map();
// true/false, ob Windows die Schrift kennt; null, wenn keine Prüfung möglich ist.
function fontInstalled(name) {
  if (name === STANDARD) return true;
  if (systemFonts().has(name)) return true;
  if (name === "The Bold Font" && fontInstalled("THE BOLD FONT (FREE VERSION)") === true) return true;
  if (fontCache.has(name)) return fontCache.get(name);
  const ctx = canvas2d();
  let found = null;
  if (ctx) {
    found = false;
    for (const base of ["monospace", "serif"]) {
      ctx.font = "72px " + base;
      const plain = ctx.measureText("mmmmmmmmmmlliWW@#1").width;
      ctx.font = '72px "' + name + '", ' + base;
      if (ctx.measureText("mmmmmmmmmmlliWW@#1").width !== plain) found = true;
    }
  }
  fontCache.set(name, found);
  return found;
}
let db,
  s,
  main,
  cam,
  audio,
  loadedSources,
  busy = false,
  initialized = false,
  titleDraft = null,
  chosen = "";
const focusLayout = require("./focus");
const open = focusLayout.sections;
const update = require("./update");
const tone = require("./core/audio-tracks");
const live = require("./live-sync").liveSync(update.apply, status, () =>
  status("Im Panel gespeichert. Für Live-Bearbeitung die SHORT_-Timeline öffnen und „Werte aus aktivem Short laden“ wählen."));
const by = (id) => document.getElementById(id);
function el(tag, parent, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}
function status(text, error = false) {
  by("status").textContent = text;
  by("status").style.color = error ? "#ffabb2" : "#f5f5f5";
  const log = by("history");
  log.textContent = [
    new Date().toLocaleTimeString() + "  " + text,
    ...log.textContent.split("\n"),
  ]
    .slice(0, 6)
    .join("\n");
}
async function run(fn) {
  if (busy) return;
  busy = true;
  by("loadShort").disabled = by("generate").disabled = true;
  by("panel").inert = true;
  try {
    await live.flush();
    await fn();
  } catch (e) {
    status(e.message || String(e), true);
  } finally {
    // 0.2.28: Fokus vom Knopf nehmen. Sonst löst jede Leertaste (z. B. für Play in Premiere)
    // denselben Knopf erneut aus und Sounds/Memes landen mehrfach in der Timeline.
    const active = document.activeElement;
    if (active && active.tagName === "BUTTON" && typeof active.blur === "function") active.blur();
    by("panel").inert = false;
    busy = false;
    by("loadShort").disabled = by("generate").disabled = false;
  }
}
function btn(parent, label, fn, cls) {
  const b = el("button", parent, label);
  if (cls) b.className = cls;
  b.addEventListener("click", () => run(fn));
  return b;
}
function save() {
  db.last = model.validate(s);
  db.activePreset = chosen;
  store.persist(db);
}
function refresh(sync = true, onlyKey = null) {
  save();
  if (sync) live.edit(db.last);
  showLook();
  syncFieldResets(by("panel"), onlyKey);
}
// Der Feld-Reset folgt dem geladenen Preset. Layout zurücksetzen bleibt unabhängig.
const resettableKeys = new Set(Object.keys(model.groups).flatMap((g) => model.resetKeys(g)));
function standardValues() {
  return db.entries.find(entry => entry.name === chosen)?.settings || store.withDefaults(db, model.preset(s.layout));
}
function same(a, b) {
  return typeof a === "string" && typeof b === "string" ? a.toLowerCase() === b.toLowerCase() : a === b;
}
function shown(key, v) {
  if (typeof v === "number" && units.axes[key]) return units.toDisplay(key, v, dims()) + " px";
  return typeof v === "boolean" ? (v ? "Ein" : "Aus") : String(v);
}
function fieldLabel(key) {
  const f = model.fields.find((x) => x[0] === key);
  return units.labels[key] || (f ? f[1] : key);
}
function syncFieldResets(root = by("panel"), onlyKey = null) {
  if (!s || !root) return;
  const standard = standardValues();
  const selector = onlyKey ? 'button.reset-field[data-reset-key="' + onlyKey + '"]' : "button.reset-field";
  for (const b of root.querySelectorAll(selector)) {
    const k = b.dataset.resetKey;
    const diff = !same(s[k], standard[k]);
    b.disabled = !diff;
    if (chosen) {
      b.title = fieldLabel(k) + " · " + chosen + " (" + shown(k, standard[k]) + ")";
      b.setAttribute("aria-label", fieldLabel(k) + " auf " + chosen + " zurücksetzen");
      continue;
    }
    b.title = diff
      ? fieldLabel(k) + " auf Standard zurücksetzen (" + shown(k, standard[k]) + ")"
      : "Auf Standardwert (" + shown(k, standard[k]) + ")";
  }
}
// 0.2.13: Kleiner, schlichter ↺-Knopf links neben dem Feldtext; setzt sofort auf Standard zurück
// und aktualisiert den verbundenen Short direkt über refresh() (wie beim Regler), ohne das UI neu zu bauen.
function attachFieldReset(r, key, applyUi) {
  if (!resettableKeys.has(key)) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "reset-field";
  b.textContent = "↺";
  b.dataset.resetKey = key;
  const label = fieldLabel(key);
  b.setAttribute("aria-label", label + " auf Standard zurücksetzen");
  r.insertBefore(b, r.firstChild);
  b.addEventListener("click", () => {
    if (busy || b.disabled) return;
    const standard = standardValues();
    if (same(s[key], standard[key])) return;
    const next = { ...s, [key]: standard[key] };
    try {
      model.validate(next);
    } catch (e) {
      status(e.message || String(e), true);
      return;
    }
    s[key] = standard[key];
    if (applyUi) applyUi(s[key]);
    try {
      refresh();
      if (switches.has(key) || key === "bg" || key === "brandType") render();
      else status(label + " auf " + (chosen || "Standard") + " zurückgesetzt (" + shown(key, s[key]) + ").");
    } catch (e) {
      status(e.message || String(e), true);
    }
  });
}
function fold(parent, name, draw) {
  const group = el("div", parent);
  group.className = "group";
  group.dataset.dock=name;
  const header = el("button", group);
  header.className = "fold";
  const body = el("div", group);
  function toggle() {
    const yes = open.has(name);
    header.setAttribute("aria-expanded",String(yes));
    header.textContent = (yes ? "▾  " : "▸  ") + name;
    body.style.display = yes ? "block" : "none";
  }
  header.addEventListener("click", () => {
    if (open.has(name)) open.delete(name);
    else open.add(name);
    focusLayout.save();
    toggle();
  });
  draw(body);
  toggle();
}
function row(parent, label) {
  const r = el("div", parent);
  r.className = "field";
  el("label", r, label);
  return r;
}
function input(parent, value, label) {
  const i = el("input", parent);
  i.type = "text";
  i.value = String(value);
  i.setAttribute("aria-label", label);
  return i;
}
// 0.1.10: Bezugsgrößen für die Pixelanzeige (Short-Leinwand und Quellvideo).
function dims(source = loadedSources?.game || main) {
  const { W, H } = model.dimensions(s);
  return { W, H, SW: (source && source.w) || 1920, SH: (source && source.h) || 1080 };
}
function cameraSource() {
  return s.camSource === "Separater Clip" ? (loadedSources?.camera || cam) : (loadedSources?.game || main);
}
function fontField(parent, f) {
  const r = row(parent, f[1]), select = el("select", r);
  select.className = "font-select";
  select.setAttribute("aria-label", f[1]);
  const option = (parent, name) => {
    const known = fontInstalled(name);
    const o = el("option", parent, name + (known === false ? " (nicht installiert)" : ""));
    o.disabled = known === false;
    o.value = name;
    if (name !== STANDARD) o.style.fontFamily = '"' + name + '", Arial';
  };
  const deadlock = el("optgroup", select);
  deadlock.label = "Deadlock";
  for (const name of deadlockFonts) option(deadlock, name);
  const top = el("optgroup", select);
  top.label = "Empfohlen";
  for (const name of featured) option(top, name);
  let allGroup = null;
  function populateAllFonts() {
    if (allGroup) return;
    systemFonts(true);
    const installed = sortedSystemFonts();
    if (!installed.length) return;
    allGroup = el("optgroup", select);
    allGroup.label = "Alle installierten Schriften";
    const frag = document.createDocumentFragment();
    for (const name of installed) if (!featured.includes(name) && !deadlockFonts.includes(name)) option(frag, name);
    allGroup.appendChild(frag);
    select.value = s[f[0]];
  }
  if (systemFontsLoaded) populateAllFonts();
  else {
    const loadOnce = () => {
      populateAllFonts();
      select.removeEventListener("focus", loadOnce);
      select.removeEventListener("pointerdown", loadOnce);
    };
    select.addEventListener("focus", loadOnce);
    select.addEventListener("pointerdown", loadOnce);
  }
  if (![...select.options].some((o) => o.value === s[f[0]])) option(select, s[f[0]]);
  select.value = s[f[0]];
  const hint = el("p", parent);
  hint.className = "hint";
  const names = { 100: "Dünn", 200: "Dünn", 300: "Leicht", 400: "Normal", 500: "Mittel", 600: "Halbfett", 700: "Fett", 800: "Extrafett", 900: "Black" };
  const explain = () => {
    const faces = systemFonts().get(s[f[0]]) || [];
    const cuts = [...new Set(faces.filter((x) => !x.italic).sort((a, b) => a.weight - b.weight).map((x) => names[Math.round(x.weight / 100) * 100] || x.weight))];
    hint.textContent = s[f[0]] === STANDARD ? "Eingebettete Schrift, funktioniert auf jedem Rechner. Schriftschnitt: Normal oder ab Halbfett verstärkt."
      : fontInstalled(s[f[0]]) === false ? "Diese Schrift ist unter Windows nicht installiert. Der Titel nutzt dann Arial. Schrift installieren und Premiere neu starten."
      : "Windows-Schrift; der Titel wird als Grafik erzeugt." + (cuts.length ? " Vorhandene Schnitte: " + cuts.join(", ") + (cuts.length === 1 ? " (diese Schrift gibt es nur in einem Schnitt)." : ".") : "");
  };
  explain();
  select.addEventListener("change", () => {
    s[f[0]] = select.value;
    explain();
    try { refresh(); } catch (e) { status(e.message, true); }
  });
  attachFieldReset(r, f[0], (v) => {
    select.value = v;
    explain();
  });
}
function textField(parent, f) {
  if (f[0] === "font" || f[0] === "brandTextFont" || f[0] === "outroFont") return fontField(parent, f);
  if (typeof f[2] === "string" && f[2].startsWith("#")) return colorField(parent, f);
  const [key, label0, base, options] = f,
    label = units.labels[key] || label0,
    r = row(parent, label);
  if (typeof base === "boolean") {
    const toggle = el("input", r);
    toggle.type = "checkbox";
    toggle.checked = s[key];
    toggle.setAttribute("aria-label", label);
    toggle.onchange = () => {
      s[key] = toggle.checked;
      refresh();
      if (switches.has(key) || key === "bg" || key === "brandType") render();
    };
    attachFieldReset(r, key, (v) => { toggle.checked = v; });
  } else if (Array.isArray(options)) {
    const list = Array.isArray(options) ? options : [true, false],
      show = (v) => (typeof v === "boolean" ? (v ? "Ein" : "Aus") : String(v));
    const choices = el("div", parent);
    choices.className = "choices";
    choices.style.display = "none";
    const toggle = el("button", r, show(s[key]) + " ▾");
    toggle.addEventListener("click", () => {
      choices.style.display =
        choices.style.display === "none" ? "flex" : "none";
    });
    for (const v of list)
      btn(choices, show(v), () => {
        s[key] = v;
        toggle.textContent = show(v) + " ▾";
        choices.style.display = "none";
        refresh();
        if (switches.has(key) || key === "bg" || key === "brandType") render();
      });
    attachFieldReset(r, key, (v) => {
      toggle.textContent = show(v) + " ▾";
      choices.style.display = "none";
    });
  } else {
    const px = typeof base === "number" && units.axes[key];
    const show = (v) => (px ? units.toDisplay(key, v, dims()) : v);
    let i;
    // 0.1.25: Titeltext mehrzeilig (Enter = neue Zeile).
    if (key === "text") { i = el("textarea", r); i.rows = 2; i.maxLength = 180; i.value = s[key]; i.setAttribute("aria-label", label); }
    else i = input(r, show(s[key]), label);
    if(typeof base==="number"){
      i.dataset.setting=key;
      const opposite={left:"right",right:"left",top:"bottom",bottom:"top",itemLeft:"itemRight",itemRight:"itemLeft",itemTop:"itemBottom",itemBottom:"itemTop"}[key];
      const max=()=>show(opposite?Math.min(f[4],(key.startsWith("item")?99.9:99.999)-s[opposite]):f[4]);
      scrub(i,show(options),max,px?1:key==="seconds"?0.025:key==="lcExposure"?0.01:0.25);
    }
    // 0.1.28: Jedes Zahlenfeld hat rechts neben der Zahl einen Schieberegler (wie R/G/B):
    // Beschriftung | Zahl | Regler. Zahl eintippen, ziehen oder den Regler schieben.
    let range = null;
    if (typeof base === "number" && typeof options === "number" && Number.isFinite(f[4])) {
      r.classList.add("number-field");
      const lo = Number(show(options)), hi = Number(show(f[4])), span = hi - lo;
      range = el("input", r);
      range.type = "range";
      range.min = String(Math.min(lo, hi));
      range.max = String(Math.max(lo, hi));
      range.step = px ? "1" : /seconds|Seconds|Time/.test(key) ? "0.05" : span >= 50 ? "1" : span >= 5 ? "0.05" : "0.01";
      range.value = String(show(s[key]));
      range.setAttribute("aria-label", label + " Regler");
      range.addEventListener("input", () => {
        const v = Number(range.value);
        s[key] = px ? units.fromDisplay(key, v, dims()) : v;
        i.value = String(px ? show(s[key]) : v);
        try { refresh(true, key); } catch (e) { by("status").textContent = e.message; }
      });
    }
    i.addEventListener("input", () => {
      const n = i.value.trim() ? Number(i.value.replace(",", ".")) : NaN;
      s[key] =
        typeof base === "number"
          ? px ? units.fromDisplay(key, n, dims()) : n
          : i.value;
      if (range && Number.isFinite(n)) range.value = String(n);
      try {
        refresh(true, key);
      } catch (e) {
        by("status").textContent = e.message;
      }
    });
    attachFieldReset(r, key, (v) => {
      i.value = String(show(v));
      if (range) range.value = String(show(v));
    });
  }
}
// 0.1.10: Farbauswahl ohne Hex-Kenntnis: Farbfelder, R/G/B-Regler und optional Hex-Code.
const palette = ["#FFFFFF","#000000","#19191F","#8B5CF6","#6D28D9","#EC4899","#EF4444","#F97316","#FACC15","#22C55E","#06B6D4","#3B82F6"];
// 0.1.28: Outro-Farben zusätzlich mit einer Grauskala von fast Schwarz bis fast Weiß.
const grays = ["#0D0D0D","#1A1A1A","#262626","#333333","#404040","#4D4D4D","#595959","#666666","#737373","#808080","#8C8C8C","#999999","#A6A6A6","#B3B3B3","#BFBFBF","#CCCCCC","#D9D9D9","#E6E6E6"];
function colorField(parent, f) {
  const [key, label] = f,
    r = row(parent, label);
  r.classList.add("color-row");
  const swatch = el("button", r);
  swatch.className = "swatch";
  swatch.title = "Farbe wählen";
  swatch.setAttribute("aria-label", label + " wählen");
  const hex = input(r, s[key], label);
  hex.className = "hex";
  hex.maxLength = 7;
  const box = el("div", parent);
  box.className = "colorbox";
  box.hidden = true;
  const chips = el("div", box);
  chips.className = "chips";
  const sliders = ["R", "G", "B"].map((c) => {
    const line = el("label", box);
    line.className = "rgb";
    el("span", line, c);
    const range = el("input", line);
    range.type = "range";
    range.min = "0";
    range.max = "255";
    range.setAttribute("aria-label", label + " " + c);
    const num = el("output", line);
    return { range, num };
  });
  function set(v, from) {
    v = String(v).toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(v)) return false;
    s[key] = v;
    swatch.style.background = v;
    if (from !== "hex") hex.value = v;
    const rgb = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
    sliders.forEach((x, i) => {
      if (from !== "slider") x.range.value = String(rgb[i]);
      x.num.textContent = String(rgb[i]);
    });
    return true;
  }
  function commit(v, from) {
    if (!set(v, from)) return;
    try {
      refresh();
      by("status").textContent = label + ": " + s[key];
    } catch (e) {
      status(e.message, true);
    }
  }
  for (const c of key.startsWith("outro") ? [...palette, ...grays] : palette) {
    const b = el("button", chips);
    b.className = "chip";
    b.style.background = c;
    b.title = c;
    b.setAttribute("aria-label", label + " " + c);
    b.addEventListener("click", () => commit(c));
  }
  sliders.forEach((x) =>
    x.range.addEventListener("input", () =>
      commit("#" + sliders.map((y) => Number(y.range.value).toString(16).padStart(2, "0")).join(""), "slider"),
    ),
  );
  hex.addEventListener("input", () => {
    let v = hex.value.trim();
    if (!v.startsWith("#")) v = "#" + v;
    if (/^#[0-9a-f]{6}$/i.test(v)) commit(v, "hex");
  });
  swatch.addEventListener("click", () => {
    box.hidden = !box.hidden;
  });
  set(s[key]);
  attachFieldReset(r, key, (v) => { set(v); });
}
function sourceInfo(c) {
  return (
    c.name +
    "\n" +
    (c.w ? c.w + " × " + c.h + " · " : "") +
    c.fps.toFixed(2) +
    " fps · " +
    (c.end - c.start).toFixed(2) +
    " s\nIn " +
    c.start.toFixed(2) +
    " s  /  Out " +
    c.end.toFixed(2) +
    " s"
  );
}
function sourcePicker(body, camera){
  const area=el("div",body);
  btn(body,camera?"Facecam im Quellbild markieren":"Items im Quellbild markieren",async()=>{
    if (!loadedSources && (!main || main.sequence)) main = await host.captureTimeline();
    const source=camera?cameraSource():(loadedSources?.game||main);
    if(!source)throw Error(camera&&s.camSource==="Separater Clip"?"Zuerst „Auswahl als Facecam“ verwenden.":"Zuerst den Gameplay-Clip übernehmen.");
    if(area.firstChild){area.replaceChildren();return;}
    el("p",area,camera?"Im Quellbild ein Rechteck um die Kamera ziehen.":"Im Quellbild ein Rechteck um die gewünschten Items ziehen.");
    const stage=el("div",area);stage.className="item-source";
    stage.style.aspectRatio=source.w+" / "+source.h;
    const video=el("video",stage);
    video.muted=true;video.preload="auto";video.draggable=false;
    const mark=el("div",stage);mark.className="item-mark";
    function paint(l,t,r,b){
      Object.assign(mark.style,{left:l+"%",top:t+"%",width:(r-l)+"%",height:(b-t)+"%",borderColor:camera?s.borderColor:s.itemColor});
    }
    function original(){
      if(camera)paint(100*s.cx,100*s.cy,100*(s.cx+s.cw),100*(s.cy+s.ch));
      else paint(s.itemLeft,s.itemTop,100-s.itemRight,100-s.itemBottom);
    }
    original();
    const seek=input(row(area,"Vorschaubild wählen"),source.start||0,"Zeit im Quellclip");
    seek.type="range";seek.min=source.start||0;seek.max=source.end;seek.step=1/(source.fps||30);
    seek.value=String(source.start||0);
    seek.addEventListener("input",()=>{if(video.readyState>=1)video.currentTime=Number(seek.value);});
    video.addEventListener("loadedmetadata",()=>{video.currentTime=source.start||0;});
    video.addEventListener("error",()=>{
      area.replaceChildren();
      el("p",area,"Das Panel kann dieses Video nicht anzeigen. Den Ausschnitt über die vier Pixelwerte einstellen.");
    },{once:true});
    // 0.1.15: Bei einer Timeline-Quelle zeigt das Panel den ersten Videoclip der Timeline.
    const still=source.sequence?source.preview:source.path;
    if(!still||/^sequence:/i.test(still)){
      area.replaceChildren();
      el("p",area,"Für diese Timeline gibt es kein Vorschauvideo. Den Ausschnitt über die vier Pixelwerte einstellen.");
      return;
    }
    if(source.sequence){seek.min=source.previewStart||0;seek.max=source.previewEnd||source.end;seek.value=String(source.previewStart||0);}
    video.addEventListener("loadedmetadata",()=>{if(source.sequence)video.currentTime=source.previewStart||0;});
    video.src=require("./bridge").mediaURL(still);
    let anchor=null,pointer=null;
    const point=e=>{
      const r=stage.getBoundingClientRect();
      return [bounded(100*(e.clientX-r.left)/r.width,0,100),bounded(100*(e.clientY-r.top)/r.height,0,100)];
    };
    function rect(e){
      const [x,y]=point(e);
      return [Math.min(anchor[0],x),Math.min(anchor[1],y),Math.max(anchor[0],x),Math.max(anchor[1],y)];
    }
    stage.onpointerdown=e=>{
      if(e.button!==0||anchor||video.readyState<2)return;
      e.preventDefault();anchor=point(e);pointer=e.pointerId;stage.setPointerCapture(pointer);
    };
    stage.onpointermove=e=>{if(anchor&&pointer===e.pointerId)paint(...rect(e));};
    stage.onpointercancel=stage.onlostpointercapture=()=>{
      anchor=null;original();
    };
    stage.onpointerup=e=>{
      if(!anchor||pointer!==e.pointerId)return;
      const [l,t,r,b]=rect(e);anchor=null;
      if(r-l<0.1||b-t<0.1){original();return;}
      if(camera)Object.assign(s,{cam:true,cx:l/100,cy:t/100,cw:(r-l)/100,ch:(b-t)/100});
      else Object.assign(s,{itemOn:true,itemLeft:l,itemTop:t,itemRight:100-r,itemBottom:100-b});
      refresh();render();status(camera?"Facecam-Ausschnitt übernommen.":"Item-Bereich übernommen. Position und Größe stehen im Feintuning.");
    };
  });
}

function cameraCrop(body) {
  el("h3",body,"Ausschnitt aus dem Kamerabild");
  // 0.1.10: Kanten in Pixeln des Kamera-Quellvideos statt in Prozent.
  const src=dims(cameraSource()),axis=[src.SW,src.SH,src.SW,src.SH];
  const hint=el("p",body,"Pixel im Quellvideo "+src.SW+" × "+src.SH+(cameraSource()?"":" (Annahme, bis ein Clip übernommen ist)"));
  hint.className="hint";
  const values=[s.cx,s.cy,1-s.cx-s.cw,1-s.cy-s.ch];
  const labels=["Links","Oben","Rechts","Unten"];
  const ranges = [];
  const controls=labels.map((label,i)=>{
    const text="Facecam-Crop "+label+" (px)";
    const r=row(body,text);
    const val=units.round(values[i]*axis[i]);
    const field=input(r,val,text);
    const range=el("input",r);
    range.type="range";
    range.min="0";
    range.max=String(Math.max(1,Math.floor(axis[i]*0.95)));
    range.step="1";
    range.value=String(val);
    range.setAttribute("aria-label",text+" Regler");
    range.oninput=()=>{ field.value=range.value; applyCrop(); };
    ranges.push(range);
    const resetBtn=btn(r,"↺",()=>{ field.value="0"; range.value="0"; applyCrop(); });
    resetBtn.className="ghost reset-field";
    resetBtn.title=text+" zurücksetzen";
    resetBtn.setAttribute("aria-label",text+" zurücksetzen");
    return field;
  });
  controls.forEach((field,i)=>scrub(field,0,()=>{
    const opposite=Number(controls[(i+2)%4].value.replace(",","."));
    return Number.isFinite(opposite)?Math.max(0,axis[i]*0.999-opposite):axis[i]*0.999;
  },1));
  const applyCrop=()=>{
    const [left,top,right,bottom]=controls.map((f,i)=>f.value.trim()?Number(f.value.replace(",","."))/axis[i]:NaN);
    controls.forEach((f,i)=>{ if(ranges[i]) ranges[i].value=String(Math.max(0,Number(f.value.replace(",","."))||0)); });
    Object.assign(s,{cx:left,cy:top,cw:+(1-left-right).toFixed(12),ch:+(1-top-bottom).toFixed(12)});
    try{
      if([left,top,right,bottom].some(v=>!Number.isFinite(v)||v<0)||s.cw<0.001||s.ch<0.001)
        throw Error("Je Richtung mindestens 0,1 % des Kamerabildes stehen lassen.");
      refresh();status("Facecam-Ausschnitt gespeichert.");
    }catch(e){status(e.message,true);}
  };
  controls.forEach(f=>f.addEventListener("input",applyCrop));
  btn(body,"Ganzes Kamerabild verwenden",()=>{
    Object.assign(s,{cx:0,cy:0,cw:1,ch:1});refresh();render();
  });
}
function pickProfile(body) {
  const r = row(body, "OBS-Profil"),
    name = input(r, "", "Profilname");
  name.placeholder = "Profilname";
  btn(body, "OBS-Bereich speichern", () => {
    if (!name.value.trim()) throw Error("Zuerst im Feld „OBS-Profil“ einen Profilnamen eingeben.");
    const n = store.nameOf(name.value);
    model.validate(s);
    const v = { name: n, rect: [s.cx, s.cy, s.cw, s.ch], ratio: s.camRatio, placement:{camX:s.camX,camY:s.camY,camSize:s.camSize} };
    const old = store.find(db.profiles, n);
    if (old) Object.assign(old, v);
    else db.profiles.push(v);
    store.persist(db);
    render();
    status("OBS-Profil gespeichert: " + n);
  });
  for (const p of db.profiles) {
    const line = el("div", body);
    line.className = "row";
    btn(line, p.name, () => {
      [s.cx, s.cy, s.cw, s.ch] = p.rect;
      s.camRatio = p.ratio;
      if(p.placement)Object.assign(s,p.placement);
      refresh();
      render();
    });
    const del = btn(line, "✕", () => {
      db.profiles = db.profiles.filter(x => x !== p);
      store.persist(db);
      render();
      status("OBS-Profil gelöscht: " + p.name);
    });
    del.className = "ghost";
    del.title = "OBS-Profil „" + p.name + "“ löschen";
    del.setAttribute("aria-label", "OBS-Profil " + p.name + " löschen");
  }
}
async function pickLogo() {
  const file = await fs.getFileForOpening({ types: ["png"] });
  if (!file) return;
  const data = new DataView(
    await file.read({ format: storage.formats.binary }),
  );
  if (
    data.byteLength < 24 ||
    data.getUint32(0) !== 0x89504e47 ||
    data.getUint32(12) !== 0x49484452
  )
    throw Error("Ungültiges PNG.");
  Object.assign(s, {
    logo: file.nativePath,
    logoW: data.getUint32(16),
    logoH: data.getUint32(20),
    brandType: "PNG-Logo",
  });
  refresh();
  render();
}
function saveNamedPreset(value) {
  commitTitle();
  const name = store.nameOf(value), entry = store.find(db.entries, name);
  if (!entry) chosen = store.add(db.entries, name, s);
  else {
    if (entry.name !== chosen) throw Error("Zum Überschreiben zuerst dieses Preset laden.");
    entry.settings = model.validate(s);
    chosen = entry.name;
  }
}
function library(body) {
  const select = el("select", row(body,"Aktives Preset"));
  select.setAttribute("aria-label","Aktives Preset");
  el("option",select,"Kein gespeichertes Preset").value = "";
  for (const entry of db.entries) el("option",select,entry.name).value = entry.name;
  select.value = chosen;
  select.onchange = () => run(() => {
    const entry = store.find(db.entries,select.value);
    chosen = entry?.name || "";
    if (entry) s = model.validate(entry.settings);
    done(entry ? "Preset geladen: " + chosen : "Preset-Auswahl aufgehoben.", !!entry);
  });
  const r = row(body, "Presetname"),
    name = input(r, chosen, "Presetname");
  const actions = el("div", body);
  actions.className = "tools";
  function selected() {
    const entry = store.find(db.entries, chosen);
    if (!entry) throw Error("Zuerst ein gespeichertes Preset laden.");
    return entry;
  }
  function done(msg, changed = false) {
    refresh(changed);
    render();
    status(msg);
  }
  btn(actions, "Speichern", () => {
    saveNamedPreset(name.value);
    done("Preset gespeichert.");
  });
  btn(actions, "Umbenennen", () => {
    chosen = store.rename(db.entries, selected().name, name.value);
    done("Preset umbenannt.");
  });
  btn(actions, "Duplizieren", () => {
    const e = selected();
    chosen = store.add(
      db.entries,
      name.value === chosen ? chosen + " Kopie" : name.value,
      e.settings,
    );
    s = model.validate(e.settings);
    done("Kopie gespeichert.", true);
  });
  btn(actions, "Löschen", () => {
    const e = selected();
    db.entries.splice(db.entries.indexOf(e), 1);
    chosen = "";
    done("Preset gelöscht.");
  });
  btn(body, "JSON importieren", async () => {
    const f = await fs.getFileForOpening({ types: ["json"] });
    if (!f) return;
    s = store.unpack(await f.read());
    chosen = "";
    done("Import geladen. Mit Namen speichern.", true);
  });
  btn(body, "JSON exportieren", async () => {
    const raw = store.pack(s),
      f = await fs.getFileForSaving((chosen || s.layout) + ".json", {
        types: ["json"],
      });
    if (f) await f.write(raw);
  });
  btn(body, "Layout zurücksetzen", () => {
    s = store.withDefaults(db, model.preset(s.layout));
    chosen = "";
    done("Layout zurückgesetzt.", true);
  });
}
// 0.1.16: Stil-Presets je Gruppe. Das zuletzt gespeicherte Preset wird Standard (★) und gilt
// beim Zurücksetzen des Layouts; beim Panelstart bleiben ohnehin die letzten Werte erhalten.
function stylePresets(body, kind) {
  const list = db.styles[kind];
  el("h3", body, kind + "-Presets");
  const name = input(row(body, "Presetname"), "", kind + "-Presetname");
  btn(body, "Als Preset speichern (wird Standard)", () => {
    const n = store.nameOf(name.value), values = store.pickStyle(kind, model.validate(s)), old = store.find(list, n);
    if (old) old.values = values;
    else list.push({ name: n, values });
    db.defaults[kind] = (old || list[list.length - 1]).name;
    store.persist(db);
    render();
    status(kind + "-Preset gespeichert und als Standard gesetzt: " + n);
  });
  for (const entry of list) {
    const line = el("div", body);
    line.className = "preset-row";
    const standard = db.defaults[kind] === entry.name;
    btn(line, (standard ? "★ " : "") + entry.name, () => {
      Object.assign(s, entry.values);
      refresh();
      render();
      status(kind + "-Preset geladen: " + entry.name);
    }, standard ? "active" : "");
    btn(line, standard ? "Standard" : "Als Standard", () => {
      if (standard) delete db.defaults[kind];
      else db.defaults[kind] = entry.name;
      store.persist(db);
      render();
    }, "small");
    btn(line, "✕", () => {
      list.splice(list.indexOf(entry), 1);
      if (standard) delete db.defaults[kind];
      store.persist(db);
      render();
      status(kind + "-Preset gelöscht: " + entry.name);
    }, "small");
  }
}
function waitFor(video, event, ms) {
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(Error("Das Video antwortet nicht. Auto-Korrektur abgebrochen.")), ms);
    video.addEventListener(event, () => { clearTimeout(timer); ok(); }, { once: true });
    video.addEventListener("error", () => { clearTimeout(timer); fail(Error("Das Panel kann dieses Video nicht lesen. Werte manuell einstellen.")); }, { once: true });
  });
}
// Sechs Einzelbilder des Quellclips (bei einer Timeline: ihr erster Videoclip) in kleiner Auflösung.
async function sampleFrames(source) {
  const file = source.sequence ? source.preview : source.path;
  if (!file || /^sequence:/i.test(file)) throw Error("Für die Auto-Korrektur fehlt ein lesbarer Videoclip in der Quelle.");
  const video = document.createElement("video");
  video.muted = true; video.preload = "auto";
  video.src = require("./bridge").mediaURL(file);
  await waitFor(video, "loadeddata", 10000);
  const from = source.sequence ? source.previewStart || 0 : source.start,
    to = source.sequence ? source.previewEnd || video.duration : source.end;
  const canvas = document.createElement("canvas");
  canvas.width = 192; canvas.height = 108;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }), frames = [];
  try {
    for (let k = 0; k < 6; k++) {
      video.currentTime = from + ((to - from) * (k + 0.5)) / 6;
      await waitFor(video, "seeked", 6000);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
    }
  } catch (e) {
    if (e && e.name === "SecurityError") throw Error("Premiere-Panel darf das Video nicht auslesen. Premiere nach dem Update neu starten.");
    throw e;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
  return frames;
}
async function autoColor() {
  const source = loadedSources?.game || main;
  if (!source) throw Error("Zuerst die Timeline oder einen Clip übernehmen.");
  status("Auto-Korrektur: Einzelbilder auswerten …");
  const values = color.autoLook(color.analyze(await sampleFrames(source)));
  Object.assign(s, values, { lcOn: true });
  open.add("Farbkorrektur");
  refresh();
  render();
  status("Auto-Korrektur gesetzt: " + color.describe(values) + ". Unten von Hand nachjustieren.");
}
function colorIntro(body) {
  const hint = el("p", body, "Auto wertet Einzelbilder der Quelle aus (Helligkeit, Kontrast, Farbstich, Sättigung) und setzt die Regler. Danach unten von Hand nachjustieren. In Premiere wird dafür „Lumetri-Farbe“ angelegt.");
  hint.className = "hint";
  btn(body, "Auto-Korrektur", autoColor, "primary");
  el("h3", body, "Looks");
  const looks = el("div", body);
  looks.className = "tools";
  for (const [name, values] of Object.entries(color.looks))
    btn(looks, name, () => {
      Object.assign(s, values, { lcOn: true });
      refresh();
      render();
      status("Look „" + name + "“ gesetzt.");
    });
}

function lookOptions() {
  const select = by("look");
  select.innerHTML = "";
  el("option", select, "Aktuelle Einstellungen").value = "";
  for (const [label, prefix, names] of [
    ["Gespeicherte Presets", "preset:", db.entries.map(entry => entry.name)],
    ["Layouts", "layout:", Object.keys(model.layouts)]
  ]) {
    if (!names.length) continue;
    const group = el("optgroup", select);
    group.label = label;
    for (const name of names) el("option", group, name).value = prefix + name;
  }
}
function candidate() {
  const value = by("look").value;
  if (value.startsWith("preset:")) {
    const entry = store.find(db.entries, value.slice(7));
    return {name: entry.name, settings: model.validate(entry.settings)};
  }
  if (value.startsWith("layout:")) {
    commitTitle();
    const name = value.slice(7);
    const keep = [...model.styleKeys.Textstil, ...model.styleKeys.Farbkorrektur,
      ...model.groups.Branding.map(f => f[0]), ...model.groups.Ausgabe.map(f => f[0]), "title", "text"];
    const settings = name === s.layout ? {...s} : Object.assign(model.preset(name),
      Object.fromEntries(keep.map(key => [key, s[key]])));
    return {name: "", settings: {...settings, shortForm: true}};
  }
  return {name: chosen, settings: s};
}
function commitTitle() {
  if (!titleDraft || titleDraft.owner !== s) return;
  const {text,size} = titleDraft;
  model.validate({...s,text,size});
  Object.assign(s,{text,size});
  titleDraft = null;
}
function showLook() {
  if (titleDraft && titleDraft.owner !== s) titleDraft = null;
  const state = titleDraft ? {...s,text:titleDraft.text,size:titleDraft.size} : s;
  by("titlePixels").textContent = state.size + " px";
  by("titleSize").value = state.size;
  by("applyTitle").disabled = !s.title || !titleDraft;
  by("titleSize").disabled = !s.title;
  preview(state, loadedSources?.game || main, state.camSource === "Separater Clip" ? (loadedSources?.camera || cam) : (loadedSources?.game || main));
}
// 0.2.31: Tonspuren der Quelle zuordnen. Nur sichtbar, wenn die Quelle mehrere belegte Spuren hat.
const toneChoices = new Map();
const toneChoice = () => toneChoices.get(tone.sourceKey(main)) || tone.detect(main?.audioLayout);
const mixAudible = () => localStorage.getItem("trippy.mixAudible") === "1";
function toneSplit() {
  if (!s.shortForm || s.audio !== "Quelle" || !main?.channels || tone.detect(main.audioLayout).mode === "whole") return null;
  const split = tone.validate(toneChoice(), main.audioLayout);
  return split && { ...split, muteMix: !mixAudible() };
}
function renderTone() {
  const box = by("audioTracks"), layout = main?.audioLayout;
  box.textContent = "";
  box.hidden = !s.shortForm || s.audio !== "Quelle" || !main?.channels || tone.detect(layout).mode === "whole";
  if (box.hidden) return;
  const choice = toneChoice();
  el("strong", box, "Tonspuren");
  const pickTrack = (id, label, options, value, change) => {
    const wrap = el("label", box, label + " "), select = el("select", wrap);
    select.id = id;
    for (const [v, text] of options) select.add(new Option(text, v));
    select.value = value;
    select.onchange = () => {
      toneChoices.set(tone.sourceKey(main), change(select.value));
      renderTone();
      by(id)?.focus();
    };
  };
  const tracks = layout.occupied.map((n) => [String(n), tone.label(n)]);
  pickTrack("voiceTrack", "Stimme",
    [...(choice.mode === "ask" ? [["", "Bitte wählen …"]] : []), ...tracks, ["whole", "Gesamtton (nicht trennen)"]],
    choice.mode === "split" ? String(choice.voice) : choice.mode === "whole" ? "whole" : "",
    (v) => v === "" ? { mode: "ask" } : v === "whole" ? { mode: "whole" } :
      { mode: "split", voice: Number(v), mix: Number.isInteger(choice.mix) && choice.mix !== Number(v) ? choice.mix : null });
  if (choice.mode === "split") {
    pickTrack("mixTrack", "Stream Mix",
      [["", "Keine Spur"], ...tracks.filter(([v]) => Number(v) !== choice.voice)],
      Number.isInteger(choice.mix) ? String(choice.mix) : "",
      (v) => ({ ...choice, mix: v === "" ? null : Number(v) }));
    if (Number.isInteger(choice.mix)) {
      const wrap = el("label", box), check = el("input", wrap);
      wrap.className = "check";
      check.type = "checkbox";
      check.id = "mixAudible";
      check.checked = mixAudible();
      check.onchange = () => localStorage.setItem("trippy.mixAudible", check.checked ? "1" : "0");
      wrap.appendChild(document.createTextNode(" Stream Mix auf A6 hörbar (sonst stumm, gegen doppelten Ton)"));
    }
  }
  el("small", box, tone.describe(choice, layout));
}
function render() {
  const {W,H}=model.dimensions(s);
  renderTone();
  by("summary").textContent = (main ? main.name : "Markierter Clip") + (s.shortForm ? (main?.sequence?" · Timeline → ":" · Replay + ")+(chosen||s.layout)+" · "+W+" × "+H : " · Replay im Quellformat");
  by("generate").textContent=(!main||main.sequence)?"Short aus Timeline erstellen":s.shortForm?"Replay + Short erstellen":"Replay erstellen";
  by("shortForm").checked=s.shortForm;
  by("shortControls").hidden=!s.shortForm;
  by("settings").hidden=!s.shortForm;
  by("aspect").value=s.aspect;
  by("withTitle").checked=s.title;
  by("hookText").value=titleDraft?.owner===s ? titleDraft.text : s.text;
  by("hookText").disabled=!s.title;
  lookOptions();
  by("look").value = chosen ? "preset:" + chosen : "";
  by("hudName").placeholder = chosen || "Neues Preset";
  if (!by("hudPickers").children.length) {
    sourcePicker(by("hudPickers"),true);
    sourcePicker(by("hudPickers"),false);
  }
  const fineScroll = by("fine").scrollTop;
  const panelScroll = by("panel").scrollTop;
  const settingsFrag = document.createDocumentFragment();
  for (const [name, fields] of Object.entries(model.groups)) {
    const drawFields = (body) => {
      const crop = ["Gameplay","Item-Box","Facecam"].includes(name) ? focusLayout.crop(body,name) : null;
      if(name==="Item-Box"||name==="Facecam")sourcePicker(crop,name==="Facecam");
      if(name==="Facecam")cameraCrop(crop);
      if(name==="Farbkorrektur")colorIntro(body);
      fields
        .filter((f) => !["cx","cy","cw","ch","logo", "logoW", "logoH","aspect","shortForm","title","text"].includes(f[0]))
        .filter(([key]) => !key.startsWith("brandText") || s.brandType === "Benutzername")
        // 0.1.28: Branding wird nur über „Größe“ skaliert; eine eigene Schriftgröße gibt es nicht mehr.
        .filter(([key]) => key !== "brandTextSize")
        .filter(([key]) => !["bgTint","bgTintAmount"].includes(key) || s.bg === "Gameplay Blur")
        .filter((f) => !needs[f[0]] || s[needs[f[0]]])
        .forEach((f) => {
          if (headings[f[0]]) el("h3", body, headings[f[0]]);
          const edge = /^(left|right|top|bottom|itemLeft|itemRight|itemTop|itemBottom)$/.test(f[0]);
          textField(crop && edge ? crop : body, f);
        });
      if(crop)body.appendChild(crop);
      if(name==="Textstil"||name==="Farbkorrektur")stylePresets(body,name);
      if (name === "Gameplay")
        btn(body, "Horizontal zentrieren", () => {
          s.gameX = 50;
          refresh();
          render();
        });
      if (name === "Gameplay")
        btn(body, "Leinwandmitte", () => {
          s.gameX = 50;
          s.gameY = 50;
          refresh();
          render();
        });
      if (name === "Facecam") {
        btn(body, "Auswahl als Facecam", async () => {
          cam = await host.capture();
          if(loadedSources)loadedSources.camera=cam;
          Object.assign(s, {
            cam: true,
            camSource: "Separater Clip",
          });
          refresh();
          render();
        });
        if (cam) el("p", body, sourceInfo(cam));
        pickProfile(body);
      }
      if (name === "Ausgabe") {
        btn(body, "Auswahl als Zusatzton A2", async () => {
          audio = await host.capture(true);
          render();
        });
        if (audio) {
          el("p", body, sourceInfo(audio));
          btn(body, "Zusatzton entfernen", () => {
            audio = null;
            render();
          });
        }
        btn(body, "Medienordner wählen", async () => {
          await folder(true);
        });
        btn(body, "Medienordner aufräumen", async () => {
          status(await host.cleanMedia());
        });
      }
      if (name === "Branding") {
        btn(body, "PNG-Logo wählen", pickLogo);
        if (s.logo) el("p", body, s.logo);
      }
      if (name === "Titel")
        btn(body, "Text & Stil im aktiven Short aktualisieren", async () =>
          status(await host.updateHook(model.validate(s))),
        );
    };
    if(name==="Ausgabe"){
      const output=document.createDocumentFragment();
      drawFields(output);
      by("outputSettings").replaceChildren(output);
    }else fold(settingsFrag,name,drawFields);
  }
  by("settings").replaceChildren(settingsFrag);
  require("./workspace").fineGroups(by("settings"));
  const presetsFrag = document.createDocumentFragment();
  library(presetsFrag);
  by("presets").replaceChildren(presetsFrag);
  by("fine").scrollTop = fineScroll;
  by("panel").scrollTop = panelScroll;
  syncFieldResets();
  showLook();
}
function setFine(expanded) {
  by("fine").hidden = !expanded;
  by("fineButton").setAttribute("aria-expanded", String(expanded));
  by("fineButton").textContent = expanded ? "Feintuning schließen" : "Feintuning öffnen";
  by("columns").classList.toggle("expanded", expanded);
}
async function folder(force = false) {
  const key = "trippy.assets.token",
    token = localStorage.getItem(key);
  if (token && !force) {
    try {
      return await fs.getEntryForPersistentToken(token);
    } catch (e) {
      status("Medienordner erneut auswählen.");
    }
  }
  if (!force) return host.defaultFolder(main.projectId);
  status("Ordnerauswahl geöffnet. Bitte den Ordner bestätigen oder den Dialog abbrechen.");
  const f = await fs.getFolder();
  if (!f) { status("Ordnerauswahl abgebrochen."); return null; }
  localStorage.setItem(key, await fs.createPersistentToken(f));
  status("Medienordner: " + f.nativePath);
  return f;
}
async function init() {
  if (initialized || !by("panel")) return;
  initialized = true;
  const screen=by("screen");
  drag(screen,event=>{

    const item=event.target.closest(".item-drag");
    if((!item&&!event.target.closest(".facecam-drag"))||busy)return;
    const [x,y]=item?["itemX","itemY"]:["camX","camY"];
    const width=screen.clientWidth,height=screen.clientHeight;
    if(!width||!height)return;
    const startX=s[x],startY=s[y];
    return (dx,dy)=>{
      s[x]=bounded(startX+100*dx/width,-100,200);
      s[y]=bounded(startY+100*dy/height,-100,200);
      for(const key of [x,y]){
        const field=by("settings").querySelector('[data-setting="'+key+'"]');
        if(field){
          const displayVal=String(units.toDisplay(key,s[key],dims()));
          field.value=displayVal;
          const range=field.closest(".field")?.querySelector('input[type="range"]');
          if(range)range.value=displayVal;
        }
      }
      try{refresh();}
      catch(e){status(e.message,true);}
    };
  });
  for(const ratio of model.fields.find(f=>f[0]==="aspect")[3])el("option",by("aspect"),ratio);
  for(const [id,key] of [["aspect","aspect"],["shortForm","shortForm"],["withTitle","title"]]){
    by(id).onchange=()=>{s[key]=by(id).type==="checkbox"?by(id).checked:by(id).value;
      try{refresh();render();}catch(e){status(e.message,true);}};
  }
  by("hookText").oninput = by("titleSize").oninput = () => {
    titleDraft = {owner:s,text:by("hookText").value,size:Number(by("titleSize").value)};
    try { showLook(); } catch(e) { status(e.message,true); }
  };
  by("applyTitle").onclick=()=>run(async()=>{
    commitTitle();
    refresh();
    render();
    if(live.bound) await live.flush();
    else status("Titel im Panel übernommen.");
  });
  try {
    db = store.read();
    s = db.last;
    chosen = db.entries.find(e => e.name === db.activePreset)?.name || "";
    if (!("activePreset" in db)) {
      const matches = db.entries.filter(e => JSON.stringify(e.settings) === JSON.stringify(s));
      if (matches.length === 1) chosen = matches[0].name;
    }
    by("confirmLook").onclick = () => run(() => {
      const next = candidate();
      if (next.settings !== s) { s = next.settings; chosen = next.name; refresh(); }
      render();
      status("Vorlage geladen: " + (chosen || s.layout));
    });
    by("saveHud").onclick = () => run(() => {
      saveNamedPreset(by("hudName").value || chosen);
      save(); render(); by("hudName").value = "";
      status("UI-Bereiche als Preset gespeichert: " + chosen);
    });
    focusLayout.mount(setFine,render);
    render();
    // 0.1.29: Reparierte Preset-Bibliothek melden und gleich in der bereinigten Fassung speichern.
    if (db.notice) {
      const notice = db.notice;
      delete db.notice;
      store.persist(db);
      status(notice);
    }
  } catch (e) {
    status("Startfehler: " + e.message, true);
    return;
  }
  async function takeSource(filename="",timeline=false) {
      const c = timeline ? await host.captureTimeline() : await host.capture(false,filename);
      if (c.sequence && !s.shortForm) { s.shortForm = true; save(); }
      if (main?.projectId !== c.projectId) {
        cam = null;
        audio = null;
      }
      live.bind(null);
      main = c;loadedSources=null;
      by("project").textContent = c.projectName + " · " + c.seqName;
      by("source").textContent = sourceInfo(c);
      render();
      status(c.sequence?"Timeline übernommen: "+c.name+". Die Sequenz wird verschachtelt in den Short gelegt.":"Quellclip übernommen.");
  }
  by("timeline").onclick=()=>run(()=>takeSource("",true));
  by("capture").onclick=()=>run(()=>takeSource());
  by("browseClip").onclick=()=>run(async()=>{
    status("Videodatei auf diesem Rechner auswählen …");
    const chooser=window.cep?.fs;
    let filename;
    if(chooser?.showOpenDialog){
      const result=chooser.showOpenDialog(false,false,"Gameplay-Clip auswählen","",[]);
      filename=result.err?await call("pick","video"):result.data?.[0];
    }else filename=await call("pick","video");
    if(!filename){status("Dateiauswahl abgebrochen.");return;}
    await takeSource(filename);
  });
  by("loadShort").onclick=()=>run(async()=>{
    const c=await update.context();
    loadedSources={game:c.clip("v"+(c.T.game+1)),camera:c.old.camSource==="Separater Clip"?c.clip("v"+(c.T.face+1)):null};
    live.bind(c.p);
    s=c.old;chosen=db.entries.find(e=>e.name===localStorage.getItem("trippy.preset."+c.p.id+"."+c.p.seqId))?.name||"";refresh(false);render();status("Einstellungen geladen: "+c.p.seqName);
  });
  by("generate").addEventListener("click", () =>
    run(async () => {
      commitTitle();
      if (!main || main.sequence) {
        status("Aktive Timeline aus Premiere übernehmen …");
        const current = await host.captureTimeline();
        if (main && main.projectId !== current.projectId) { cam=null; audio=null; }
        main = current; loadedSources=null;
        if (!s.shortForm) { s.shortForm = true; save(); }
        by("source").textContent = sourceInfo(main);
        render();
      }
      const split = toneSplit();
      status((chosen || s.layout) + " · Medienordner vorbereiten …");
      const settings = model.validate(s),
        target = await folder();
      live.bind(null);
      const result = await host.generate(settings, main, cam, audio, target, status, chosen, split);
      live.bind(result.target);
      if(result.target) localStorage.setItem("trippy.preset."+result.target.id+"."+result.target.seqId,chosen);
      loadedSources = null;
      render();
      status(result.message);
    }),
  );
  // 0.2.0: Tab-Umschaltung („Short“ als Standard, „Effekte“ mit Zoom-Bibliothek).
  const effectsTab = require("./effects-tab").initEffectsTab({
    root: by("effects"),
    status,
    run,
  });
  require("./voice-tab").init(by("effects"), status, run);
  const assets = require("./assets-tab").init(by("assets"), status, run);
  const memes = require("./memes").init(by("memes"), status, run);
  const sounds = require("./sounds").init(by("sounds"), status, run);
  const exportOptions=require("./export-presets").init(by,status);
  by("exportShort").onclick=()=>run(async()=>{
    await memes.flush();
    await assets.flush();
    status("MP4-Export vorbereiten …");
    status(await host.exportShort(by("startQueue").checked,exportOptions()));
  });
  require("./workspace").libraries();
  const tabs = Array.from(document.querySelectorAll("#tabs [role=tab]"));
  for (const tab of tabs) {
    tab.onclick = () => {
      for (const button of tabs) {
        const active = button === tab;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
        by(button.getAttribute("aria-controls")).hidden = !active;
      }
      if (tab.id === "tabAssets") assets.show();
      memes.setVisible(tab.id === "tabMemes");
      sounds.setVisible(tab.id === "tabSounds");
      if (tab.id === "tabEffects") effectsTab.onShow();
    };
  }
  // 0.1.5: Kein automatischer Projektabruf beim Laden. Premiere lädt das Panel
  // beim Öffnen eines Projekts teils neu; ein ExtendScript-Zugriff auf
  // app.project während des Ladevorgangs steht im Verdacht, Premiere abstürzen
  // zu lassen. Das Projekt wird erst bei einer Aktion des Nutzers abgefragt.
  by("project").textContent =
    "Projekt wird beim Übernehmen des Quellclips geprüft.";
}
document.addEventListener("DOMContentLoaded", init);
if (document.readyState !== "loading") init();
