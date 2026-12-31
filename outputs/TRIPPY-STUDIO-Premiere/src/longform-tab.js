// Longform-Tab: Item-Kauf, Like/Abo und Intro für 16:9-Sequenzen.
const remember = require("./remember");
const { disk, path, nativeRequire, call, mediaURL } = require("./bridge");
const { studio } = require("./studio-paths");
const { readAssets, readArchive, visibleAssets, hiddenEvents } = require("./assets-tab");
const match = require("./longform-match");
const view = require("./longform-items");
const introText = require("./longform-intro");
const outro = require("./longform-outro");
const likes = require("./longform-likes");
const { whoosh, shape, KINDS } = require("./whoosh");
const PREFS = "trippy.longform.";
const LIMIT = 60;

function panelDir() {
  const raw = String(window.__adobe_cep__?.getSystemPath?.("extension") || "");
  const dir = /^file:/i.test(raw) ? decodeURIComponent(raw.replace(/^file:\/\/\/?/i, "")) : raw;
  if (!dir) throw Error("Panelordner nicht gefunden. Panel in Premiere neu öffnen.");
  return dir;
}
// Mitgelieferte Medien in den Studio-Ordner kopieren: Projekte sollen nicht auf den Panelordner verweisen.
function bundled(name) {
  const target = path.join(studio("Longform-Medien"), name);
  if (!disk.existsSync(target)) {
    const source = path.join(panelDir(), "longform", name);
    disk.mkdirSync(path.dirname(target), { recursive: true });
    disk.copyFileSync(source, target);
  }
  return target;
}
// Hilfsskripte laufen direkt aus dem Panel, damit ein Update sie mitnimmt.
const helper = (name) => path.join(panelDir(), "longform", name);
function pngSize(file) {
  const head = nativeRequire("buffer").Buffer.alloc(24), fd = disk.openSync(file, "r");
  try { disk.readSync(fd, head, 0, 24, 0); } finally { disk.closeSync(fd); }
  if (head.toString("latin1", 1, 4) !== "PNG" || !head.readUInt32BE(16) || !head.readUInt32BE(20)) throw Error("Keine gültige PNG-Datei: " + path.basename(file));
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}
function pickFile() {
  const chooser = window.cep && window.cep.fs;
  if (!chooser || typeof chooser.showOpenDialog !== "function") throw Error("Dateiauswahl in dieser CEP-Sitzung nicht verfügbar.");
  const r = chooser.showOpenDialog(false, false, "PNG oder MOV wählen", "", ["png", "mov"]);
  if (r.err) throw Error("CEP-Dateidialog meldet Fehler " + r.err);
  const file = r.data && r.data[0];
  if (file && !/\.(png|mov)$/i.test(file)) throw Error("Bitte eine PNG- oder MOV-Datei wählen.");
  return file || null;
}

function init(root, status, run, settings) {
  const $ = (id) => root.querySelector("#l" + id);
  const card = (key, title, spots, hold, extra) => `
    <section class="l-card"><strong>${title}</strong>
      <div class="l-row"><img id="l${key}Image" alt=""><small id="l${key}File"></small></div>
      <div class="l-row"><button id="l${key}Pick">Eigene Datei …</button><button id="l${key}Reset">Standard</button></div>
      <div class="l-row"><label>Position <select id="l${key}Spot">${spots}</select></label>
        <label>Standzeit (s) <input id="l${key}Hold" type="number" min="0.1" max="30" step="0.1" value="${hold}"></label></div>
      ${extra}<button class="primary" id="l${key}Insert">${title} einfügen</button></section>`;
  root.innerHTML = `
    <small>Bausteine kommen am Abspielkopf auf freie Spuren einer 16:9-Sequenz.</small>
    <section class="l-card"><strong>Longform-Video</strong>
      <div class="l-row"><label><input id="lWithIntro" type="checkbox" checked> Intro</label><label><input id="lWithLike" type="checkbox" checked> Like/Abo</label><label><input id="lWithOutro" type="checkbox" checked> Outro</label></div>
      <button class="primary" id="lVideoCreate">Longform-Video erstellen</button>
      <div class="l-row"><button id="lVideoUndo" disabled>Zurück</button></div>
      <small>Fügt alles mit einem Klick ein: Intro an den Anfang, Like/Abo verteilt, Outro ans Ende. Es gelten die Einstellungen der Karten unten. Was schon da ist, wird nicht doppelt eingefügt. Items fügst du selbst ein.</small></section>
    <section class="l-card"><strong>Items</strong>
      <div class="l-row l-modes" role="group" aria-label="Quelle der Items"><button data-mode="one">Einzelnes Item</button><button data-mode="match">Aus Match</button></div>
      <div id="lModeOne">
      <input id="lSearch" type="search" placeholder="Item suchen" aria-label="Item suchen">
      <div id="lGrid"></div><small id="lCount"></small></div>
      <div id="lModeMatch">${match.markup}</div>
${view.markup}
      <label class="l-row"><input id="lPop" type="checkbox" checked> Pop-Sound</label>
      <button class="primary" id="lItemInsert" disabled>Item einfügen</button>
      <div id="lModeEnd">${match.finish}</div>
      <div class="l-row"><button id="lItemUndo" disabled>Zurück</button><button id="lItemClear">Alle Items entfernen</button></div>
      <small>„Zurück“ nimmt das letzte Einfügen heraus. „Alle Items entfernen“ löscht nur Items und ihre Sounds aus diesem Tab.</small></section>
    ${card("Like", "Like/Abo", '<option value="0.5,0.7407">Unten Mitte</option><option value="0.5,0.15">Oben Mitte</option><option value="0.15625,0.5">Links</option>', "2.5",
      '<label class="l-row"><input id="lClick" type="checkbox" checked> Klick-Ton der Animation</label><div class="l-row"><label>Anzahl <select id="lLikeCount"><option value="0">Automatisch</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label><button id="lLikeSpread">Übers ganze Video verteilen</button></div><small>Automatisch: Anfang und Ende, ab 15 Minuten auch die Mitte.</small>')}
    ${card("Intro", "Intro", '<option value="0.5,0.5">Mitte</option><option value="0.5,0.25">Oben</option>', "1.8",
      introText.markup + '<label class="l-row">Unschärfe am Anfang <input id="lBlur" type="range" min="0" max="100" value="40"></label><label class="l-row">Verlauf ins Match <input id="lFade" type="range" min="0.5" max="10" step="0.5" value="3"> <output id="lFadeText"></output></label><small>Nach der Standzeit werden Text und Unschärfe über diese Zeit immer schwächer. Im gesamten Intro darf kein Schnitt im Gameplay liegen.</small><div class="l-row"><label><input id="lWhoosh" type="checkbox" checked> Whoosh im Übergang</label><label>Klang <select id="lWhooshKind">' + Object.entries(KINDS).map(([id, k]) => '<option value="' + id + '">' + k.name + "</option>").join("") + '</select></label><label>Lautstärke <input id="lWhooshGain" type="range" min="-30" max="0" value="-10"></label><button id="lWhooshPlay">Anhören</button></div>')}
    ${outro.markup}`;
  let items = [], archive = [], selected = null, stamp = "", outroLook = "";

  function render() {
    const words = $("Search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const hits = visibleAssets(items).filter((a) => words.every((w) => a._search.includes(w)));
    $("Grid").replaceChildren(...hits.slice(0, LIMIT).map((a) => {
      const btn = document.createElement("button"), img = new Image(), label = document.createElement("span");
      img.alt = ""; img.loading = "lazy"; img.src = mediaURL(a.file); label.textContent = a.name; btn.title = a.name;
      btn.append(img, label);
      btn.setAttribute("aria-pressed", String(selected === a));
      btn.onclick = () => {
        for (const other of $("Grid").children) other.setAttribute("aria-pressed", String(other === btn));
        selected = a; $("ItemInsert").disabled = false; look.select(a);
      };
      return btn;
    }));
    $("Count").textContent = !hits.length ? "Keine Treffer" : hits.length > LIMIT ? LIMIT + " von " + hits.length + " · Suche eingrenzen" : hits.length + " Items";
    if (!hits.includes(selected)) { selected = null; $("ItemInsert").disabled = true; }
  }
  const look = view.init($, run, status, () => helper("karten_teile.py"));
  $("Search").oninput = render;

  // Eine MOV bringt eigene Länge und Position mit; der Host kürzt auf die Quelllänge.
  function makeJob(kind, key, file, extra) {
    if (!disk.existsSync(file)) throw Error("Datei fehlt: " + file);
    const hold = /\.mov$/i.test(file) ? 30 : Number($(key + "Hold").value);
    if (!(hold >= 0.1 && hold <= 30)) throw Error("Standzeit 0,1–30 s wählen.");
    const [x, y] = extra && extra.x !== undefined ? [extra.x, extra.y] : $(key + "Spot").value.split(",").map(Number);
    const job = { kind, file, hold, x, y, ...extra };
    if (/\.png$/i.test(file)) job.naturalWidth = pngSize(file).width;
    return job;
  }
  async function sequence() {
    const info = await call("playhead");
    if (!info.seqId) throw Error("Zuerst eine 16:9-Sequenz öffnen.");
    if (info.isShort) throw Error("Longform-Bausteine gehören in eine 16:9-Sequenz, nicht in einen Short.");
    return info;
  }
  // Eingefügtes merken, damit „Zurück“ genau diese Clips wieder herausnimmt. Gilt bis zum Schließen des Panels.
  function history(button, amount) {
    const steps = [];
    const state = () => {
      const last = steps[steps.length - 1];
      button.disabled = !last; button.textContent = last ? "Zurück (" + amount(last.count) + ")" : "Zurück";
    };
    button.onclick = () => run(async () => {
      const info = await sequence(), last = steps[steps.length - 1];
      if (!last) return;
      if (last.seqId !== info.seqId || last.projectId !== info.projectId) throw Error("Das liegt in einer anderen Sequenz. Diese zuerst öffnen.");
      const done = await call("longformRemove", info.projectId, info.seqId, { clips: last.clips });
      steps.pop(); state();
      status(amount(last.count) + " zurückgenommen." + (done.missing ? " " + done.missing + " Clips waren schon weg oder wurden geändert." : ""));
    });
    return {
      open(info) {
        const step = { seqId: info.seqId, projectId: info.projectId, clips: [], count: 0 };
        return {
          add(done) {
            if (!step.count) steps.push(step);
            step.clips.push(...(done.clips || [])); step.count++; state();
          },
          // Zeichnet die Timeline neu und liefert, wie viele der eingefügten Clips fehlen.
          async show(at) {
            if (!step.count) return 0;
            try { return step.clips.length - (await call("longformShow", info.projectId, info.seqId, { at, clips: step.clips })).found; } catch (_) { return 0; }
          },
        };
      },
      forget(seqId) { for (let i = steps.length - 1; i >= 0; i--) if (steps[i].seqId === seqId) steps.splice(i, 1); state(); },
    };
  }
  const itemSteps = history($("ItemUndo"), (n) => (n === 1 ? "1 Item" : n + " Items"));
  const partSteps = history($("VideoUndo"), (n) => (n === 1 ? "1 Baustein" : n + " Bausteine"));
  const insert = (kind, key, file, extra) => place(makeJob(kind, key, file, extra));
  async function place(job, item) {
    const info = await sequence();
    job.at = info.playhead;
    const done = await call("longform", info.projectId, info.seqId, job);
    const step = (item ? itemSteps : partSteps).open(info); step.add(done); await step.show();
    status("Eingefügt auf " + done.label + "." + (done.note ? " " + done.note : ""));
  }
  async function itemJob(item) {
    const file = await look.visual(item), size = pngSize(file);
    return makeJob("item", "Item", file, { ...look.place(size.width, size.height, file === item.file ? "icon" : undefined), anim: look.anim(), sound: $("Pop").checked ? { file: bundled("pop.wav"), gain: -6 } : null });
  }
  $("ItemInsert").onclick = () => run(async () => place(await itemJob(selected), true));
  // Erster Klick zählt, zweiter löscht.
  let armed = null;
  const disarm = () => { if (armed) clearTimeout(armed.timer); armed = null; $("ItemClear").textContent = "Alle Items entfernen"; };
  $("ItemClear").onclick = () => run(async () => {
    const info = await sequence(), sure = armed && armed.seqId === info.seqId;
    disarm();
    const job = { cards: path.join(studio("Longform-Medien"), "Karten"), icons: iconFolder(), pop: path.join(studio("Longform-Medien"), "pop.wav") };
    const found = await call("longformClear", info.projectId, info.seqId, { ...job, count: !sure });
    const text = (found.images === 1 ? "1 Item" : found.images + " Items") + " und " + (found.sounds === 1 ? "1 Sound" : found.sounds + " Sounds");
    if (!found.images && !found.sounds) { status("In der Sequenz liegen keine Items aus diesem Tab."); return; }
    if (!sure) {
      armed = { seqId: info.seqId, timer: setTimeout(disarm, 10000) };
      $("ItemClear").textContent = "Wirklich entfernen: " + text; status("Zum Bestätigen noch mal klicken."); return;
    }
    itemSteps.forget(info.seqId); status(text + " entfernt. Du kannst neu einfügen.");
  });
  const iconFolder = () => path.join(localStorage.getItem("trippy.assets.folder") || studio("08 Deadlock Essentials"), "Items");
  // Schon eingefügte Items auf die aktuelle Position und Größe setzen; Bild, Zeit und Standzeit bleiben.
  async function moveItems(here) {
    const info = await sequence(), cards = path.join(studio("Longform-Medien"), "Karten");
    const icons = iconFolder();
    const found = await call("longformItems", info.projectId, info.seqId, { folders: [cards, icons], here }), list = [];
    const inCards = (file) => path.resolve(file).toLowerCase().startsWith(path.resolve(cards).toLowerCase() + path.sep);
    let skipped = found.skipped;
    for (const clip of found.items) {
      if (!disk.existsSync(clip.file)) { skipped++; continue; }
      const size = pngSize(clip.file);
      list.push({ clipNodeId: clip.clipNodeId, naturalWidth: size.width, ...look.place(size.width, size.height, inCards(clip.file) ? "card" : "icon") });
    }
    const rest = skipped ? " " + skipped + " übersprungen (gesperrt, von Hand geändert oder Bild fehlt)." : "";
    if (!list.length) throw Error((here ? "Kein passendes Item am Abspielkopf. Abspielkopf auf das Item setzen." : "Keine eingefügten Items gefunden.") + rest);
    const done = await call("longformMove", info.projectId, info.seqId, { items: list });
    status((done.moved === 1 ? "1 Item" : done.moved + " Items") + " angepasst." + rest);
  }
  $("MoveHere").onclick = () => run(() => moveItems(true));
  $("MoveAll").onclick = () => run(() => moveItems(false));
  // Einzelnes Item und Match teilen sich Vorschau, Position, Größe und Sound.
  let mode = localStorage.getItem(PREFS + "itemmode") === "match" ? "match" : "one", shownInMatch = null;
  function modes() {
    for (const b of root.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    $("ModeOne").hidden = $("ItemInsert").hidden = mode !== "one"; $("ModeMatch").hidden = $("ModeEnd").hidden = mode !== "match";
    const item = mode === "one" ? selected : shownInMatch;
    if (item) look.show(item);
  }
  for (const b of root.querySelectorAll("[data-mode]")) b.onclick = () => { mode = b.dataset.mode; remember(PREFS + "itemmode", mode); modes(); };
  const matchTab = match.init($, status, run, { items: () => [...archive, ...items], sequence, job: itemJob, notes: look.notes, undo: itemSteps.open, show: (item) => { shownInMatch = item; if (mode === "match") look.show(item); }, script: () => helper("match_lokal.py") });

  modes();

  // Animation aus dem Studio-Ordner; ist sie nicht da, gilt die mitgelieferte Grafik.
  function animated(name) {
    const file = name && path.join(studio("Longform-Medien"), name + ".mov");
    return file && disk.existsSync(file) ? file : null;
  }
  const editor = introText.init($);
  // standard: Name der mitgelieferten Grafik, beim Intro der Texteditor.
  function slot(kind, key, standard, extra, animation) {
    const pref = PREFS + kind + ".file";
    const show = () => {
      const own = localStorage.getItem(pref), file = own || animated(animation), mov = /\.mov$/i.test(file || "");
      $(key + "File").textContent = file ? path.basename(file) + (mov ? " · eigene Länge und Position" : "") : standard === editor ? "Eigener Text, unten bearbeiten" : "Standardgrafik";
      if (standard === editor) $("IntroEdit").hidden = !!file;
      $(key + "Image").hidden = mov || (standard === editor && !file);
      $(key + "Spot").disabled = $(key + "Hold").disabled = mov;
      if (file && !mov) $(key + "Image").src = mediaURL(file);
      else if (!file && standard !== editor) $(key + "Image").src = "longform/" + standard;
      $(key + "Reset").disabled = !own;
      if (key === "Like") $("Click").disabled = file !== animated("Like-Abo-Glocke");
    };
    $(key + "Pick").onclick = () => run(async () => {
      const file = pickFile();
      if (file) { remember(pref, file); show(); }
    });
    $(key + "Reset").onclick = () => { localStorage.removeItem(pref); show(); };
    const source = () => localStorage.getItem(pref) || animated(animation) || (standard === editor ? editor.file() : bundled(standard));
    $(key + "Insert").onclick = () => run(() => { show(); const file = source(); return insert(kind, key, file, extra(file)); });
    show();
    return () => {
      const file = source();
      return makeJob(kind, key, file, extra(file));
    };
  }
  const likeJob = slot("like", "Like", "Like-Abo.png", (file) => {
    const sound = file.replace(/\.mov$/i, ".wav");
    return { width: 0.25, sound: file === animated("Like-Abo-Glocke") && $("Click").checked && disk.existsSync(sound) ? { file: sound, gain: 6 } : null };
  }, "Like-Abo-Glocke");
  // Die drei festen Bausteine. Jeder meldet, was passiert ist, und fügt nichts doppelt ein.
  const outroFolder = () => path.join(studio("Longform-Medien"), "Outro");
  async function addIntro(info, step) {
    const job = introJob(), video = await call("longformInfo", info.projectId, info.seqId, { file: job.file, prefix: path.join(studio("Longform-Medien"), "Intro", "Intro-") });
    if (video.present.length) return "Intro war schon da.";
    const done = await call("longform", info.projectId, info.seqId, { ...job, at: 0 });
    step.add(done); return "Intro eingefügt." + (done.note ? " " + done.note : "");
  }
  async function addLikes(info, step) {
    const first = likeJob(), video = await call("longformInfo", info.projectId, info.seqId, { file: first.file, skip: outroFolder() + path.sep });
    if (!(video.end > 0)) throw Error("Die Sequenz ist noch leer.");
    const length = video.length ? Math.min(video.length, first.hold + 0.5) : first.hold + 0.5;
    const all = likes.spread(video.end, length, Number($("LikeCount").value)), todo = likes.missing(all, video.present), done = [];
    for (const at of todo) {
      try { step.add(await call("longform", info.projectId, info.seqId, { ...likeJob(), at })); }
      catch (e) { throw Error(done.length + " von " + todo.length + " eingefügt, dann Abbruch bei " + likes.clock(at) + ": " + e.message); }
      done.push(likes.clock(at));
    }
    const kept = all.length - todo.length;
    return (done.length ? "Like/Abo eingefügt bei " + done.join(", ") + "." : "Kein Like/Abo eingefügt.") + (kept ? " " + kept + " war" + (kept > 1 ? "en" : "") + " schon da." : "");
  }
  async function addOutro(info, step) {
    const hold = Number($("OutroHold").value);
    if (!(hold >= 1 && hold <= 20)) throw Error("Dauer 1–20 s wählen.");
    const file = outro.file(outroFolder(), settings()), video = await call("longformInfo", info.projectId, info.seqId, { file, prefix: path.join(outroFolder(), "Outro-") });
    if (!(video.end > 0)) throw Error("Die Sequenz ist noch leer.");
    if (video.present.length) return "Outro war schon da. Für ein neues das alte erst löschen.";
    step.add(await call("longform", info.projectId, info.seqId, { kind: "outro", file, at: video.end, hold: hold - 0.75, x: 0.5, y: 0.5, width: 1, naturalWidth: 1920 }));
    return "Outro eingefügt bei " + likes.clock(video.end) + ".";
  }
  const single = (part) => run(async () => {
    const info = await sequence(), step = partSteps.open(info);
    try { status(await part(info, step)); } finally { await step.show(); }
  });
  $("OutroInsert").onclick = () => single(addOutro);
  $("LikeSpread").onclick = () => single(addLikes);
  // Ein Klick für alles: Scheitert ein Teil, bleiben die anderen erhalten und der Grund steht in der Meldung.
  const parts = [["WithIntro", "Intro", addIntro], ["WithLike", "Like/Abo", addLikes], ["WithOutro", "Outro", addOutro]];
  for (const [id] of parts) {
    $(id).checked = localStorage.getItem(PREFS + id) !== "false";
    $(id).onchange = () => remember(PREFS + id, $(id).checked);
  }
  $("VideoCreate").onclick = () => run(async () => {
    const chosen = parts.filter(([id]) => $(id).checked), said = [], failed = [];
    if (!chosen.length) throw Error("Mindestens einen Baustein ankreuzen.");
    const info = await sequence(), step = partSteps.open(info);
    for (const [, name, part] of chosen) {
      status(name + " wird eingefügt …");
      try { said.push(await part(info, step)); } catch (e) { failed.push(name + " fehlt: " + e.message); }
    }
    const lost = await step.show();
    if (lost) failed.push(lost + " Clips fehlen in der Timeline.");
    if (failed.length) throw Error([...failed, ...said].join(" "));
    status(said.join(" "));
  });
  function whooshFile() {
    const fade = Number($("Fade").value), folder = path.join(studio("Longform-Medien"), "Intro"), file = path.join(folder, "Whoosh-2-" + $("WhooshKind").value + "-" + fade.toFixed(1).replace(".", "_") + "s.wav");
    if (!disk.existsSync(file)) { disk.mkdirSync(folder, { recursive: true }); disk.writeFileSync(file, whoosh(fade, $("WhooshKind").value)); }
    return file;
  }
  // Der Host legt den Höhepunkt in die Mitte des Verlaufs.
  function whooshSound() {
    if (!$("Whoosh").checked) return null;
    const fade = Number($("Fade").value);
    return { file: whooshFile(), gain: Number($("WhooshGain").value), peak: shape(fade, $("WhooshKind").value).peak };
  }
  let playing = null;
  $("WhooshPlay").onclick = () => run(async () => {
    if (playing) playing.pause(); // beim Vergleichen nicht übereinander abspielen
    const audio = playing = new Audio(mediaURL(whooshFile())); audio.volume = Math.pow(10, Number($("WhooshGain").value) / 20);
    await audio.play();
  });
  for (const [id, key] of [["Whoosh", "checked"], ["WhooshKind", "value"], ["WhooshGain", "value"]]) {
    const saved = localStorage.getItem(PREFS + "intro." + id);
    if (saved !== null && (id !== "WhooshKind" || KINDS[saved])) $(id)[key] = key === "checked" ? saved === "true" : saved;
    $(id).onchange = () => remember(PREFS + "intro." + id, $(id)[key]);
  }
  const introJob = slot("intro", "Intro", editor, () => ({ width: localStorage.getItem(PREFS + "intro.file") ? 0.5 : 1, blur: Number($("Blur").value), fade: Number($("Fade").value), sound: whooshSound() }));
  for (const key of ["Blur", "Fade"]) {
    const saved = localStorage.getItem(PREFS + "intro." + key + (key === "Fade" ? "Seconds" : ""));
    if (saved !== null) $(key).value = saved;
    $(key).onchange = () => remember(PREFS + "intro." + key + (key === "Fade" ? "Seconds" : ""), $(key).value);
  }
  const fadeText = () => { $("FadeText").textContent = Number($("Fade").value).toLocaleString("de-DE") + " s"; };
  $("Fade").oninput = fadeText; fadeText();

  return {
    show() {
      editor.show();
      // Nur bei geänderten Einstellungen neu zeichnen; Vorschau ist nur Beiwerk.
      try { const look = JSON.stringify(outro.options(settings())); if (look !== outroLook) { outro.preview($("OutroCanvas"), settings()); outroLook = look; } } catch (_) {}
      const folder = localStorage.getItem("trippy.assets.folder") || studio("08 Deadlock Essentials");
      try {
        const now = folder + disk.statSync(path.join(folder, "catalog.json")).mtimeMs + hiddenEvents();
        if (now === stamp) return;
        items = readAssets(folder).filter((a) => a.kind === "item");
        archive = readArchive(folder);
        stamp = now; render(); matchTab.render();
      } catch (e) {
        items = []; stamp = ""; render();
        $("Count").textContent = "Item-Katalog nicht lesbar. Pakete im Tab „Assets“ prüfen.";
      }
    },
  };
}
module.exports = { init };
