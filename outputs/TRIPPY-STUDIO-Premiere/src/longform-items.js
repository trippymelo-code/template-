// Item-Ansicht im Longform-Tab: Karte oder Icon erzeugen, Position in einer 16:9-Vorschau setzen.
const remember = require("./remember");
const { disk, path, mediaURL } = require("./bridge");
const { studio } = require("./studio-paths");
const { runPython } = require("./longform-python");
const card = require("./item-card");
const original = require("./item-original");
const { load } = require("./longform-api");
const KEY = "trippy.longform.itemview.v1";
const WEEK = 7 * 24 * 3600 * 1000;
const HOLD = { card: 3, icon: 1.4 };
const SPOTS = { "Links": [0.16, 0.36], "Mitte": [0.5, 0.5], "Oben Mitte": [0.5, 0.25], "Rechts": [0.84, 0.36] };

const markup = `
      <div class="l-row"><label>Ansicht <select id="lItemView"><option value="card">Karte mit Beschreibung</option><option value="icon">Nur Icon</option></select></label>
        <label>Sprache <select id="lItemLang"><option value="english">Englisch</option><option value="german">Deutsch</option></select></label></div>
      <div id="lStage" role="group" aria-label="Position im Bild"><i></i><img id="lStageItem" alt="" draggable="false"></div>
      <small>Item in der Vorschau an die gewünschte Stelle ziehen. An der Bildmitte rastet es ein.</small>
      <div class="l-row">${Object.keys(SPOTS).map((n) => `<button data-spot="${n}">${n}</button>`).join("")}</div>
      <div class="l-row"><label>Größe <input id="lItemSize" type="range" min="50" max="180" value="100"></label>
        <label>Standzeit (s) <input id="lItemHold" type="number" min="0.1" max="30" step="0.1" value="3"></label></div>
      <div class="l-row"><label>Animation <select id="lItemAnim"><option value="fly">Reinfliegen + Puls</option><option value="pop">Pop</option></select></label></div>
      <small>Schon eingefügt, passt aber nicht? Position oben ändern, dann:</small>
      <div class="l-row"><button id="lMoveHere">Item am Abspielkopf anpassen</button><button id="lMoveAll">Alle Items anpassen</button></div>`;

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
function picture(file) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img); img.onerror = () => fail(Error("Icon nicht lesbar: " + path.basename(file)));
    // Als Daten laden: aus Dateipfaden geladene Bilder würden den Export der Zeichenfläche sperren.
    img.src = "data:image/" + (/\.svg$/i.test(file) ? "svg+xml" : "png") + ";base64," + disk.readFileSync(file).toString("base64");
  });
}

// Originalteile einmalig aus der lokalen Deadlock-Installation holen. Ohne Spiel oder Python gilt die einfache Karte.
let ready = null, readyStamp = 0;
// Zeitpunkt des letzten Item-Abgleichs aus den Spieldateien.
function catalogTime() {
  try { return disk.statSync(path.join(studio("08 Deadlock Essentials"), "catalog.json")).mtimeMs; } catch (_) { return 0; }
}
function originals(folder, script) {
  const target = path.join(folder, "Original"), tools = path.join(studio("08 Deadlock Essentials"), "Tools");
  async function fetchParts() {
    if (!disk.existsSync(path.join(tools, "library.py")) || !disk.existsSync(script)) throw Error("Werkzeuge fehlen");
    await runPython([script, tools, target], 120000);
  }
  // Nach „Items aktualisieren“ neu holen; klappt das nicht, gelten die vorhandenen Teile.
  const done = path.join(target, "teile.json"), stamp = catalogTime();
  if (stamp !== readyStamp) ready = null;
  if (!ready) ready = (async () => {
    readyStamp = stamp;
    if (!disk.existsSync(done)) await fetchParts();
    else if (disk.statSync(done).mtimeMs < stamp) try { await fetchParts(); } catch (_) {}
    if (typeof FontFace === "function") for (const [name, [file, weight, style]] of Object.entries(original.FONTS)) {
      const face = new FontFace(name.split("#")[0], new Uint8Array(disk.readFileSync(path.join(target, file))).buffer, { weight, style: style || "normal" });
      document.fonts.add(await face.load());
    }
    return target;
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

function init($, run, status, script) {
  let state = { view: "card", lang: "english", x: 0.16, y: 0.36, size: 100, hold: null, anim: "fly" };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) }; } catch (_) {}
  const texts = {}, refreshed = {}, failed = {};
  const notes = new Set();
  let note = "", shown = { file: "", width: 200, height: 200 }, asked = 0;
  const save = () => remember(KEY, JSON.stringify(state));

  // Beschreibungen je Sprache einmal pro Woche laden; ohne Netz gilt der letzte Stand.
  async function descriptions(token) {
    const lang = state.lang, folder = path.join(studio("Longform-Medien"), "Karten"), file = path.join(folder, "texte2-" + lang + ".json");
    if (!texts[lang]) try { texts[lang] = JSON.parse(disk.readFileSync(file, "utf8")); } catch (_) {}
    const old = texts[lang];
    // Ein unbekanntes Item löst je Sprache nur einen Abruf pro Panel-Start aus.
    const stale = !old || Date.now() - old.at > WEEK || old.at < catalogTime();
    const wait = Date.now() - failed[lang] < 60000;
    if (!old || (!wait && (stale || (!old.items[token] && !refreshed[lang])))) try {
      status("Item-Beschreibungen werden geladen …");
      const rows = await load("assets/items/by-type/upgrade?language=" + lang), items = {};
      for (const i of rows) if (i.shopable) items[i.class_name] = card.parse(i);
      refreshed[lang] = true;
      texts[lang] = { at: Date.now(), items: { ...(old && old.items), ...items } };
      disk.mkdirSync(folder, { recursive: true });
      disk.writeFileSync(file, JSON.stringify(texts[lang]));
    } catch (e) { failed[lang] = Date.now(); if (!old) throw Error(e.message + " Alternativ Ansicht „Nur Icon“ wählen."); }
    const model = texts[lang].items[token];
    if (!model) return null; // nicht mehr im Spiel oder offline noch unbekannt
    return { model, lang, folder };
  }
  // Liefert die Bilddatei für ein Item. Der Dateiname hängt vom Inhalt ab, damit alte Projekte nach einem Patch ihre Karte behalten.
  async function visual(item) {
    if (state.view === "icon") return item.file;
    const found = await descriptions(item.token);
    if (!found) { note = " Ohne Beschreibung, darum nur als Icon."; notes.add(" " + item.name + " ohne Beschreibung, darum nur als Icon."); return item.file; }
    const { model, lang, folder } = found;
    let parts = null;
    try { parts = await originals(folder, script()); } catch (_) { note = " Originalteile nicht lesbar, darum einfache Karte."; notes.add(note); }
    // Geänderte Originalteile ergeben eine neue Datei.
    const sizes = parts ? original.files(model).map((n) => { try { return disk.statSync(path.join(parts, n)).size; } catch (_) { return 0; } }).join() : "";
    const file = path.join(folder, String(item.token).replace(/[^\w-]/g, "_") + "-" + lang + "-" + hash((parts ? "original2" + sizes : "2") + JSON.stringify(model)) + ".png");
    if (!disk.existsSync(file)) {
      const canvas = document.createElement("canvas"), icon = await picture(item.file);
      if (parts) {
        const images = {};
        for (const name of original.files(model)) if (disk.existsSync(path.join(parts, name))) images[name] = await picture(path.join(parts, name));
        original.draw(canvas, model, icon, lang, images);
      } else card.draw(canvas, model, icon, lang);
      disk.mkdirSync(folder, { recursive: true });
      disk.writeFileSync(file, canvas.toDataURL("image/png").split(",")[1], "base64");
    }
    return file;
  }
  // Breite im Bild (Anteil) und Mittelpunkt; Karten bleiben immer vollständig im Bild.
  function place(width, height, view = state.view) {
    const ratio = (height / width) * (16 / 9);
    let w = (view === "icon" ? 0.075 : 0.224) * state.size / 100;
    if (w * ratio > 0.94) w = 0.94 / ratio;
    const fit = (v, half) => Math.min(Math.max(v, half + 0.01), 0.99 - half);
    return { width: w, x: fit(state.x, w / 2), y: fit(state.y, w * ratio / 2) };
  }
  function layout() {
    const p = place(shown.width, shown.height), img = $("StageItem");
    img.style.width = p.width * 100 + "%"; img.style.left = p.x * 100 + "%"; img.style.top = p.y * 100 + "%";
  }
  async function preview(item, quiet) {
    const turn = ++asked;
    if (!item) return;
    note = "";
    const file = await visual(item);
    if (turn !== asked) return;
    if (!quiet) status(item.name + " ausgewählt." + note);
    const img = $("StageItem");
    img.onload = () => { shown = { file, width: img.naturalWidth || 200, height: img.naturalHeight || 200 }; layout(); };
    img.src = mediaURL(file);
  }
  let current = null;
  function select(item) { current = item; run(() => preview(item)); }
  // Nur die Vorschau wechseln, ohne Statusmeldung.
  function show(item) { current = item; return preview(item, true).catch((e) => status(e.message, true)); }

  function controls() {
    $("ItemView").value = state.view; $("ItemLang").value = state.lang; $("ItemLang").disabled = state.view === "icon";
    $("ItemAnim").value = state.anim = state.anim === "pop" ? "pop" : "fly"; $("ItemSize").value = state.size; $("ItemHold").value = state.hold || HOLD[state.view];
  }
  $("ItemView").onchange = () => { state.view = $("ItemView").value; state.hold = null; save(); controls(); layout(); select(current); };
  $("ItemLang").onchange = () => { state.lang = $("ItemLang").value; save(); select(current); };
  $("ItemAnim").onchange = () => { state.anim = $("ItemAnim").value; save(); };
  $("ItemSize").oninput = () => { state.size = Number($("ItemSize").value); save(); layout(); };
  $("ItemHold").onchange = () => { state.hold = Number($("ItemHold").value) || null; save(); };
  for (const b of $("Stage").parentNode.querySelectorAll("[data-spot]"))
    b.onclick = () => { [state.x, state.y] = SPOTS[b.dataset.spot]; save(); layout(); };
  const drag = (e) => {
    const r = $("Stage").getBoundingClientRect(), snap = (v) => (Math.abs(v - 0.5) < 0.02 ? 0.5 : Math.min(1, Math.max(0, v)));
    if (!r.width || !r.height) return;
    state.x = snap((e.clientX - r.left) / r.width); state.y = snap((e.clientY - r.top) / r.height); layout();
  };
  $("Stage").onpointerdown = (e) => {
    if ($("Stage").setPointerCapture && e.pointerId !== undefined) $("Stage").setPointerCapture(e.pointerId);
    $("Stage").onpointermove = drag; drag(e);
  };
  $("Stage").onpointerup = $("Stage").onpointercancel = () => { $("Stage").onpointermove = null; save(); };
  controls(); layout();
  return { visual, place, select, show, notes, anim: () => state.anim };
}
module.exports = { init, markup };
