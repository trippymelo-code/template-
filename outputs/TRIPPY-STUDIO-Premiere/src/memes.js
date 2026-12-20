const { disk, path, nativeRequire, call, mediaURL } = require("./bridge");
const { bindScale } = require("./overlay-scale");
const memeAI = require("./meme-ai-tab");
const tagPicker = require("./meme-tag-picker");

function init(root, status, run) {
  const find = id => root.querySelector("#" + id);
  root.innerHTML = `
    <div class="m-toolbar" id="mFirst">
      <button id="mImport" class="importAction">Datei auswählen</button>
      <button id="mReload">↻ Aktualisieren</button>
      <button id="mStartImport" title="Importdienst für 90 Sekunden starten (beendet sich automatisch)">▶ Import (90 s)</button>
      <small>Discord-Export (chat.json) oder Medien</small>
      <input id="mFiles" type="file" multiple hidden accept=".json,.jpg,.jpeg,.png,.gif,.webp,.mov,.mp4,.webm">
    </div>
    <div class="m-toolbar">
      <input id="mSearch" type="search" placeholder="Name, Hero oder Tag suchen" aria-label="Memes suchen">
    </div>
    <div class="m-toolbar">
      <select id="mType" aria-label="Medientyp"><option value="">Alle Medien</option><option>Bild</option><option>GIF</option><option>Video</option></select>
      <select id="mSource" aria-label="Quelle"></select>
      <button id="mFav" aria-pressed="false" title="Nur Favoriten" aria-label="Nur Favoriten">☆</button>
      <button id="mFolder" title="Bibliotheksordner wählen">Ordner…</button>
    </div>
    <div class="m-toolbar" id="mDiscordBar">
      <select id="mChannel" aria-label="Discord-Kanal"></select>
      <button id="mDiscord">Discord &amp; Exporter öffnen</button>
    </div>
    <div id="mQuick" role="group" aria-label="Memes nach Kanal filtern"></div>
    <small id="mSync" aria-live="polite"></small>
    <div id="mGrid"></div>
    <div id="mEmpty"><strong>Dein erstes Meme</strong><p>Dateien hierher ziehen oder ein Bild mit Strg+V einfügen.</p><button id="mChoose">Dateien auswählen</button></div>
    <div class="m-toolbar" id="mPages"><button id="mPrev" aria-label="Zurück">‹</button><small id="mCount"></small><button id="mNext" aria-label="Weiter">›</button></div>
    <section id="mOptions" hidden>
      <div class="m-toolbar"><strong id="mName"></strong><button id="mPreviewBtn" type="button" title="Große Vorschau öffnen">🔍 Vorschau</button><button id="mStar" aria-label="Favorit"></button></div>
      <label>Tags<input id="mTags" maxlength="240" placeholder="z. B. Lash, Clutch"></label>
      ${tagPicker.markup()}
      <div class="m-dur-row">
        <label for="mDuration">Dauer (s)</label>
        <input type="number" id="mDuration" min="0.1" max="60" step="0.1" value="2">
        <input type="range" id="mDurationRange" min="0.1" max="15" step="0.1" value="2" aria-label="Meme-Dauer in Sekunden">
      </div>
      <label>Position<select id="mPosition"><option value="0.5">Mitte</option><option value="0.25">Oben</option><option value="0.75">Unten</option></select></label>
      <label><input type="checkbox" id="mNextGap"> Bei belegter V11 nächste freie Lücke nutzen</label>
    </section>
    <section id="mLive" hidden></section>
    <div class="m-toolbar"><button id="mDedupe">Doppelte Memes entfernen</button><button id="mClean">Ungenutzte Memes aufräumen</button><button id="mRestore">Zurückholen</button></div>
    <small>Doppelte Memes gehen direkt in den Windows-Papierkorb (Projektmedien bleiben geschützt). Ungenutzte Memes landen im Bibliotheks-Papierkorb und lassen sich zurückholen.</small>
    ${memeAI.markup()}
    <small id="mPath"></small>
    <button class="primary tab-action" id="mInsert" hidden>Am Abspielkopf auf V11 einfügen</button>`;

  require("./discord").bindDiscord(root, status);
  const prefs = "trippy.memes.v1";
  let folder, items = [], selected, timer, stamp, page = 0, favorites = false;
  let meta = {};
  const pageSize = 12;
  const types = { png:"Bild", jpg:"Bild", jpeg:"Bild", webp:"Bild", gif:"GIF", mp4:"Video", mov:"Video", webm:"Video" };
  const { readMirror, writeMirror } = require("./core/store");
  const save = () => writeMirror(prefs, "Memes-Metadaten.json", JSON.stringify(meta));
  const guard = fn => {
    try { fn(); } catch (e) { status(e.message, true); }
  };

  const channels = require("./discord-channels.json");
  const sources = Object.values(channels).map(name => name.replace(" · #", " - "));
  for (const [index, label] of ["Alle", "#memes", "#general", "#deadlock-chat"].entries()) {
    const button = document.createElement("button");
    button.textContent = label;
    button.title = index ? Object.values(channels)[index-1] + " · filtern und für Export auswählen" : "Alle Quellen";
    button.dataset.source = sources[index-1] || "";
    button.onclick = () => {
      if (index) {
        find("mChannel").selectedIndex = index-1;
        find("mChannel").onchange();
      }
      find("mSource").value = button.dataset.source;
      page = 0;
      render();
    };
    find("mQuick").appendChild(button);
  }
  const liveScale = bindScale(root, "m", "memeScale", "V11", status, { durationMethod: "memeDuration" });

  // 0.2.20: Dauer-Regler vor dem Einfügen mit Zahlenfeld synchronisieren
  const durNum = find("mDuration"), durRange = find("mDurationRange");
  durRange.oninput = () => { durNum.value = durRange.value; };
  durNum.oninput = () => {
    const v = Number(String(durNum.value).replace(",", "."));
    if (v >= 0.1 && v <= 60) durRange.value = String(Math.min(15, v));
  };

  // 0.2.20: Große Vorschau (Modal) für Memes
  let modal = document.getElementById("mPreviewModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "mPreviewModal";
    modal.className = "m-preview-modal";
    modal.hidden = true;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Meme-Vorschau");
    modal.innerHTML = `
      <div class="m-preview-dialog">
        <div class="m-preview-head">
          <strong id="mPreviewTitle"></strong>
          <button type="button" id="mPreviewClose" aria-label="Vorschau schließen">✕ Schließen</button>
        </div>
        <div id="mPreviewStage" class="m-preview-stage"></div>
        <small id="mPreviewMeta"></small>
      </div>`;
    document.body.appendChild(modal);
  }
  function closePreview() {
    const vid = modal.querySelector("video");
    if (vid) try { vid.pause(); } catch (_) {}
    modal.hidden = true;
  }
  function openPreview(item) {
    if (!item || !disk.existsSync(item.file)) return;
    const stage = modal.querySelector("#mPreviewStage");
    stage.replaceChildren();
    const isVideo = item.type === "Video";
    const media = document.createElement(isVideo ? "video" : "img");
    media.src = mediaURL(item.file);
    if (isVideo) {
      media.controls = true;
      media.loop = true;
      media.autoplay = true;
      media.muted = true;
      media.play?.().catch(() => {});
    } else {
      media.alt = item.name;
    }
    stage.appendChild(media);
    modal.querySelector("#mPreviewTitle").textContent = item.name;
    const tagText = meta[item.id]?.tags ?? item.tags.join(", ");
    modal.querySelector("#mPreviewMeta").textContent = [item.type, item.sources.join(", "), tagText, meta[item.id]?.aiText].filter(Boolean).join(" · ");
    modal.hidden = false;
  }
  modal.querySelector("#mPreviewClose").onclick = closePreview;
  modal.onclick = e => { if (e.target === modal) closePreview(); };
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) closePreview(); });
  find("mPreviewBtn").onclick = () => { if (selected) openPreview(selected); };

  function refresh(force = false, focusId) {
    const file = path.join(folder, "Katalog.json");
    const updated = disk.existsSync(file) ? disk.statSync(file).mtimeMs : 0;
    const state = path.join(folder,"Status.json");
    let sync = "";
    if (disk.existsSync(state)) {
      try {
        const data = JSON.parse(disk.readFileSync(state,"utf8"));
        if (!data.watching || Date.now()-Date.parse(data.time)>600000) sync = "Import ruht · „▶ Import (90 s)“ oder „Aktualisieren“ drücken";
        else if (data.errors?.length) sync = "Import unvollständig · Status.json prüfen, ggf. neu exportieren";
        else sync = data.pending ? "Anhänge werden geladen …" : "Import aktiv (endet automatisch)";
      } catch (_) { sync = "Importstatus wird aktualisiert …"; }
    }
    find("mSync").textContent = sync;
    if (!force && updated === stamp) return;
    let records = [];
    if (updated) {
      try { records = JSON.parse(disk.readFileSync(file, "utf8")); }
      catch (_) { throw Error("Meme-Katalog (Katalog.json) ist beschädigt."); }
      if (!Array.isArray(records)) throw Error("Meme-Katalog (Katalog.json) hat ein ungültiges Format.");
    }
    const mediaDir = path.join(folder, "Medien");
    const mediaFiles = disk.existsSync(mediaDir)
      ? new Set(disk.readdirSync(mediaDir).map(name => name.toLowerCase()))
      : new Set();
    const unique = new Map();
    for (const row of records) {
      if (!row || typeof row !== "object" || typeof row.file !== "string") continue;
      if (!/^[a-f0-9]{64}$/.test(row.sha256) || !row.file.startsWith("Medien/" + row.sha256 + ".")) continue;
      const ext = row.file.split(".").pop().toLowerCase();
      if (!types[ext] || row.file !== "Medien/" + row.sha256 + "." + ext) continue;
      if (!mediaFiles.has((row.sha256 + "." + ext).toLowerCase())) continue;
      const rowSources = Array.isArray(row.sources) ? row.sources.map(s => s && typeof s.channel === "string" ? s.channel : "").filter(Boolean) : [];
      const rowTags = Array.isArray(row.tags) ? row.tags.filter(t => typeof t === "string") : [];
      const rowName = String(row.name || row.sha256);
      unique.set(row.sha256, { id: row.sha256, name: rowName, type: types[ext],
        file: path.join(folder, row.file), sources: rowSources, tags: rowTags,
        _baseSearch: [rowName, ...rowSources].join(" ").toLowerCase(),
        _defaultTags: rowTags.join(" ").toLowerCase() });
    }
    const manual = path.join(folder, "Import");
    if (disk.existsSync(manual)) {
      for (const name of disk.readdirSync(manual)) {
        const match = /^([a-f0-9]{64})\.(\w+)$/.exec(name);
        if (!match || !types[match[2]] || unique.has(match[1])) continue;
        const id = match[1];
        const displayName = meta[id]?.name || name;
        unique.set(id, { id, name: displayName, file: path.join(manual, name),
          type: types[match[2]], sources: ["Panel"], tags: [],
          _baseSearch: (displayName + " panel").toLowerCase(), _defaultTags: "" });
      }
    }
    items = Array.from(unique.values()).reverse();
    const source = find("mSource");
    const previous = source.value;
    source.innerHTML = '<option value="">Alle Quellen</option>';
    for (const channel of new Set([...sources,...items.flatMap(item => item.sources)])) source.add(new Option(channel, channel));
    source.value = previous;
    if (source.selectedIndex < 0) source.selectedIndex = 0;
    find("mPath").textContent = folder;
    stamp = updated;
    if (focusId) {
      const index = items.findIndex(item => item.id === focusId);
      page = Math.max(0, Math.floor(index / pageSize));
      selected = items[index];
    }
    render();
  }

  function filteredItems() {
    const query = find("mSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const type = find("mType").value;
    const source = find("mSource").value;
    return items.filter(item => {
      const info = meta[item.id] || {};
      if ((type && item.type !== type) || (source && !item.sources.includes(source)) || (favorites && !info.favorite)) return false;
      if (!query.length) return true;
      const tags = info.tags !== undefined ? String(info.tags).toLowerCase() : item._defaultTags;
      const text = item._baseSearch + " " + tags + (info.aiText ? " " + String(info.aiText).toLowerCase() : "");
      return query.every(word => text.includes(word));
    });
  }

  function render() {
    const source = find("mSource").value;
    for (const button of find("mQuick").children)
      button.setAttribute("aria-pressed",String(source === button.dataset.source));
    const filtered = filteredItems();
    page = Math.max(0, Math.min(page, Math.ceil(filtered.length / pageSize) - 1));
    const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
    const grid = find("mGrid");
    const frag = document.createDocumentFragment();
    find("mEmpty").hidden = !!filtered.length;
    find("mEmpty").querySelector("strong").textContent = items.length ? "Keine Treffer" : "Dein erstes Meme";
    find("mEmpty").querySelector("p").textContent = items.length ? "Suche oder Filter ändern." : "Dateien hierher ziehen oder ein Bild mit Strg+V einfügen.";
    find("mChoose").hidden = !!items.length;
    find("mPages").hidden = !filtered.length;
    find("mCount").textContent = filtered.length + " Medien · Seite " + (page + 1) + " / " + Math.ceil(filtered.length / pageSize);
    find("mPrev").disabled = page === 0;
    find("mNext").disabled = (page + 1) * pageSize >= filtered.length;
    for (const item of visible) {
      const card = document.createElement("button");
      card.title = item.name + " · " + item.sources.join(", ");
      const video = item.type === "Video";
      const preview = document.createElement(video ? "video" : "img");
      if (video) {
        preview.muted = true;
        preview.loop = true;
        preview.preload = "metadata";
        card.onmouseenter = () => preview.play().catch(() => {});
        card.onmouseleave = () => preview.pause();
      }
      preview.onerror = () => { preview.replaceWith(document.createTextNode("Vorschau fehlt")); };
      preview.src = mediaURL(item.file);
      const caption = document.createElement("span");
      caption.textContent = (meta[item.id]?.favorite ? "★ " : "") + item.name;
      const zoomBtn = document.createElement("span");
      zoomBtn.className = "m-zoom-badge";
      zoomBtn.textContent = "🔍";
      zoomBtn.title = "Große Vorschau";
      zoomBtn.onclick = e => { e.stopPropagation(); choose(item); openPreview(item); };
      card.append(preview, caption, zoomBtn);
      card.onclick = () => choose(item);
      card.ondblclick = () => { choose(item); openPreview(item); };
      card.dataset.id = item.id;
      frag.appendChild(card);
    }
    grid.replaceChildren(frag);
    // 0.2.28: Keine automatische Auswahl mehr; eine bestehende Auswahl bleibt, solange das Meme sichtbar ist.
    choose(visible.find(item => item.id === selected?.id));
  }

  function choose(item) {
    selected = item;
    find("mOptions").hidden = !item;
    // 0.2.28: Einfügen-Knopf erscheint fest unten im Tab, sobald ein Meme gewählt ist.
    find("mInsert").hidden = !item;
    if (!item) return;
    for (const card of find("mGrid").children) card.setAttribute("aria-pressed", String(card.dataset.id === item.id));
    find("mName").textContent = item.name;
    find("mStar").textContent = meta[item.id]?.favorite ? "★ Favorit" : "☆ Favorit";
    find("mTags").value = meta[item.id]?.tags ?? item.tags.join(", ");
    picker.render();
  }

  async function importFiles(files) {
    const dir = path.join(folder, "Import");
    disk.mkdirSync(dir, { recursive: true });
    let count = 0, duplicates = 0, skipped = 0, focusId, lists=0;
    const known = new Set(items.map(item => item.id));
    for (const file of files) {
      const ext = file.name.split(".").pop().toLowerCase();
      if(ext==="json"){
        const script=path.join(folder,"import.cjs");
        if(!disk.existsSync(script))throw Error("Meme-Importdienst fehlt im Bibliotheksordner.");
        if(!file.size||file.size>50*1024*1024)throw Error("Discord-Export ist leer oder größer als 50 MB.");
        const text=await file.text();
        let data;
        try{data=JSON.parse(text);}catch{throw Error("Ungültige JSON-Datei.");}
        const channel=String(data?.url||"").replace(/^https:\/\/discord\.com\/channels\//,"");
        if(!String(data?.url).startsWith("https://discord.com/channels/")||!Object.prototype.hasOwnProperty.call(channels,channel)||!Array.isArray(data.messages))
          throw Error("Bitte chat.json aus einem unterstützten Discord-Kanal wählen.");
        const hash=nativeRequire("crypto").createHash("sha256").update(text).digest("hex");
        const inbox=path.join(folder,"Eingang","Export-"+hash);
        disk.mkdirSync(inbox,{recursive:true});
        const target=path.join(inbox,"chat.json");
        if(!disk.existsSync(target))disk.writeFileSync(target,text,{flag:"wx"});
        lists++;
        continue;
      }
      if (!Object.hasOwnProperty.call(types, ext) || !file.size) { skipped++; continue; }
      const hash = nativeRequire("crypto").createHash("sha256");
      const Buffer = nativeRequire("buffer").Buffer;
      const temp = path.join(dir, nativeRequire("crypto").randomBytes(12).toString("hex") + ".part");
      try {
        for (let offset = 0; offset < file.size; offset += 1048576) {
          const chunk = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(Buffer.from(new Uint8Array(reader.result)));
            reader.onerror = () => reject(Error("Datei nicht lesbar: " + file.name));
            reader.readAsArrayBuffer(file.slice(offset, offset + 1048576));
          });
          hash.update(chunk);
          disk.appendFileSync(temp, chunk);
        }
        const id = hash.digest("hex");
        if (known.has(id)) { duplicates++; focusId = id; continue; }
        disk.renameSync(temp, path.join(dir, id + "." + ext));
        known.add(id);
        meta[id] = { ...meta[id], name: file.name };
        save();
        focusId = id;
        count++;
      } finally {
        if (disk.existsSync(temp)) disk.unlinkSync(temp);
      }
    }
    page = 0;
    favorites = false;
    find("mFav").setAttribute("aria-pressed", "false");
    find("mSearch").value = find("mType").value = find("mSource").value = "";
    refresh(true, focusId);
    if(lists){
      try{startImport(false);}catch(_){}
      status(lists+" Discord-Exporte im Eingang · Import läuft automatisch (90 s) und aktualisiert den Katalog.");
    }else status(count + " importiert · " + duplicates + " Duplikate · " + skipped + " übersprungen");
  }

  const { startLibImport } = require("./lib-import");
  const { pickFolder } = require("./folder-picker");
  function startImport(loud) {
    return startLibImport({
      folder,
      loud,
      status,
      startedMsg: "Meme-Import gestartet (90 s, beendet sich automatisch). Neue Exporte aus Downloads\\DiscordExport und Eingang werden geladen.",
    });
  }

  function receive(files) {
    const list = Array.from(files);
    if (list.length) run(async () => {
      try { await importFiles(list); } catch (error) {
        refresh(true);
        throw error;
      }
    });
  }
  find("mChoose").onclick = find("mImport").onclick = () => find("mFiles").click();
  find("mStartImport").onclick = () => guard(() => startImport(true));
  find("mReload").onclick = () => guard(() => {
    const started = startImport(false);
    refresh(true);
    status("Meme-Bibliothek aktualisiert · " + items.length + " Medien" + (started ? " · Import läuft 90 s" : ""));
  });
  find("mFiles").onchange = e => { receive(e.target.files); e.target.value = ""; };
  root.ondragover = e => e.preventDefault();
  root.ondrop = e => { e.preventDefault(); receive(e.dataTransfer.files); };
  document.addEventListener("paste", e => {
    if (root.hidden || !e.clipboardData?.files.length) return;
    e.preventDefault();
    receive(e.clipboardData.files);
  });
  find("mFolder").onclick = () => guard(() => {
    const picked = pickFolder("Meme-Bibliothek wählen", folder);
    if (picked) {
      folder = picked;
      aiTab.clear();
      localStorage.setItem("trippy.memeFolder", folder);
      refresh(true);
    }
  });
  for (const id of ["mSearch", "mType", "mSource"]) find(id).oninput = () => { page = 0; render(); };
  find("mFav").onclick = () => {
    favorites = !favorites;
    find("mFav").setAttribute("aria-pressed", String(favorites));
    page = 0;
    render();
  };
  find("mPrev").onclick = () => { page--; render(); };
  find("mNext").onclick = () => { page++; render(); };
  find("mStar").onclick = () => guard(() => {
    const info = meta[selected.id] || {};
    meta[selected.id] = { ...info, favorite: !info.favorite };
    save();
    render();
  });
  find("mTags").oninput = e => guard(() => {
    meta[selected.id] = { ...meta[selected.id], tags: e.target.value };
    save();
    picker.render();
  });
  // 0.2.26: Tags per Klick (Helden, Vorlage, Stimmung, Situation, eigene)
  const tagsOf = item => (meta[item.id]?.tags !== undefined ? String(meta[item.id].tags) : item.tags.join(", "));
  const picker = tagPicker.bindTagPicker(root, {
    getTags: () => (selected ? tagsOf(selected) : ""),
    setTags: text => guard(() => {
      if (!selected) return;
      meta[selected.id] = { ...meta[selected.id], tags: text };
      save();
      find("mTags").value = text;
    }),
    usage: () => {
      const map = new Map();
      for (const item of items) for (const tag of tagPicker.splitTags(tagsOf(item))) {
        const key = tag.toLowerCase();
        const entry = map.get(key) || { tag, count: 0 };
        entry.count++;
        map.set(key, entry);
      }
      return map;
    },
  });
  find("mAiSuggest").onclick = () => {
    const item = selected;
    if (item) aiTab.suggest(item).then(() => { if (selected?.id === item.id) choose(item); });
  };
  find("mInsert").onclick = () => run(async () => {
    const item = selected;
    if (!item || !disk.existsSync(item.file)) throw Error("Mediendatei fehlt. Bitte erneut importieren.");
    await liveScale.flush();
    const duration = Number(find("mDuration").value);
    if (!(duration >= 0.1 && duration <= 60))
      throw Error("Dauer 0,1–60 s wählen.");
    const info = await call("playhead");
    if (!info.isShort) throw Error("Zuerst eine SHORT_-Sequenz öffnen.");
    const placed = await call("meme", info.projectId, info.seqId, {
      file: item.file, scale: 100, duration, y: Number(find("mPosition").value), at: info.playhead, ...(find("mNextGap").checked ? {nextGap:true} : {})
    });
    meta[item.id] = {...meta[item.id], inserted:true};
    save();
    liveScale.attach(info, placed, item.name, duration);
    status(item.name + " auf V11 eingefügt · " + (placed.start ?? info.playhead).toFixed(2) + " s");
  });
  function normPath(p) {
    return path.resolve(String(p)).replace(/\//g, "\\").toLowerCase();
  }
  function canonicalPath(p) {
    const full = path.resolve(String(p));
    if (typeof disk.realpathSync === "function") {
      try {
        const real = disk.realpathSync.native ? disk.realpathSync.native(full) : disk.realpathSync(full);
        return real.replace(/\//g, "\\").toLowerCase();
      } catch (_) {}
    }
    return full.replace(/\//g, "\\").toLowerCase();
  }
  function verifiedMediaPaths(res) {
    if (!Array.isArray(res) || res.some(f => typeof f !== "string" || !f.trim() || f.includes("\0")))
      throw Error("Projektmedien konnten nicht zuverlässig geprüft werden (ungültige Antwort von Premiere). Keine Memes wurden verschoben oder gelöscht.");
    return res;
  }
  async function tidy(restore) {
    const base = folder;
    let used = [];
    if (!restore) {
      let res;
      try { res = await call("mediaPaths", true); }
      catch (err) { throw Error("Aufräumen abgebrochen: Projektmedien konnten nicht geprüft werden (" + (err.message || err) + "). Keine Memes wurden verschoben."); }
      used = verifiedMediaPaths(res);
      if (base !== folder) throw Error("Aufräumen abgebrochen: Bibliotheksordner wurde während der Prüfung gewechselt.");
    }
    const protectIds = new Set(used.map(f => path.basename(f).split(".")[0].toLowerCase()));
    const protectPaths = new Set();
    for (const f of used) { protectPaths.add(normPath(f)); protectPaths.add(canonicalPath(f)); }
    const trash = path.join(base,"Papierkorb");
    const directory = dir => {
      if (!disk.existsSync(dir)) return false;
      if (!disk.lstatSync(dir).isDirectory()) throw Error("Verknüpfungen werden nicht bearbeitet.");
      return true;
    };
    if (!directory(base)) throw Error("Bibliothek fehlt.");
    directory(trash);
    let moved = 0;
    try {
      for (const kind of ["Import","Medien"]) {
        const original = path.join(base,kind), bin = path.join(trash,kind);
        const from = restore ? bin : original, to = restore ? original : bin;
        if (!directory(from)) continue;
        directory(to);
        for (const name of disk.readdirSync(from)) {
          const match = /^([a-f0-9]{64})\.(png|jpe?g|gif|webp|mp4|mov|webm)$/.exec(name);
          if (!match) continue;
          const id = match[1], info = meta[id] || {};
          const file = path.join(from,name), dest = path.join(to,name);
          const isUsed = protectIds.has(id) || protectPaths.has(normPath(file)) || protectPaths.has(canonicalPath(file));
          if (!restore && (isUsed || info.favorite || (kind === "Medien" && !info.inserted))) continue;
          if (!disk.lstatSync(file).isFile() || disk.existsSync(dest)) continue;
          disk.mkdirSync(to,{recursive:true});
          disk.renameSync(file,dest);
          moved++;
        }
      }
    } finally { refresh(true); }
    status(moved + (restore ? " Memes zurückgeholt." : " Memes im Papierkorb. Projektmedien und Favoriten bleiben erhalten."));
  }
  find("mDedupe").onclick = () => run(async () => {
    const base = folder;
    const script = path.join(base, "import.cjs");
    if (!disk.existsSync(script)) throw Error("import.cjs fehlt im Bibliotheksordner.");
    let res;
    try {
      res = await call("mediaPaths", true);
    } catch (err) {
      throw Error("Duplikatbereinigung abgebrochen: Projektmedien konnten nicht geprüft werden (" + (err.message || err) + "). Keine Memes wurden verschoben oder gelöscht.");
    }
    const used = verifiedMediaPaths(res);
    if (base !== folder)
      throw Error("Duplikatbereinigung abgebrochen: Bibliotheksordner wurde während der Prüfung gewechselt. Keine Memes wurden verschoben.");
    const os = nativeRequire("os");
    const crypto = nativeRequire("crypto");
    const cp = nativeRequire("child_process");
    const protectFile = path.join(os.tmpdir(), "trippy-protect-" + crypto.randomBytes(6).toString("hex") + ".json");
    const payload = { version: 1, verified: true, source: "premiere.mediaPaths", paths: used };
    disk.writeFileSync(protectFile, JSON.stringify(payload), "utf8");
    try {
      status("Prüfe doppelte Memes …");
      const out = await new Promise((resolve, reject) => {
        cp.execFile("node", [script, "--dedupe-images", "--allow-running", "--protect-file", protectFile],
          { cwd: base, windowsHide: true, maxBuffer: 4 * 1024 * 1024, timeout: 120000 },
          (err, stdout, stderr) => {
            if (err) return reject(Error((stderr || err.message || "Duplikatprüfung fehlgeschlagen.").trim()));
            resolve(stdout);
          });
      });
      let data;
      try { data = JSON.parse(out); } catch (_) { throw Error("Duplikatprüfung lieferte eine ungültige Antwort."); }
      refresh(true);
      if (data.moved > 0) {
        status(data.moved + " doppelte Memes in den Windows-Papierkorb verschoben (" + data.checked + " geprüft).");
      } else {
        status("Keine doppelten Memes gefunden (" + data.checked + " geprüft).");
      }
    } finally {
      try { if (disk.existsSync(protectFile)) disk.unlinkSync(protectFile); } catch (_) {}
    }
  });
  const aiTab = memeAI.bindMemeAI(root, {
    status, run, normPath, verifiedMediaPaths,
    folder: () => folder,
    items: () => items,
    filtered: filteredItems,
    meta: () => meta,
    save, render,
    refresh: () => refresh(true),
  });
  find("mClean").onclick = () => run(() => tidy(false));
  find("mRestore").onclick = () => run(() => tidy(true));
  let isVisible = false;
  function stopVideos() {
    for (const v of find("mGrid").querySelectorAll("video")) try { v.pause(); } catch (_) {}
  }
  document.addEventListener("visibilitychange", () => {
    if (!isVisible) return;
    clearInterval(timer);
    if (document.hidden) { stopVideos(); return; }
    guard(() => refresh());
    timer = setInterval(() => guard(() => refresh()), 5000);
  });
  return { flush: liveScale.flush, setVisible(active) {
    isVisible = !!active;
    clearInterval(timer);
    if (!active) { stopVideos(); return; }
    guard(() => {
      const nextFolder = require("./studio-paths").library("07 Meme Library","trippy.memeFolder");
      const folderChanged = nextFolder !== folder;
      folder = nextFolder;
      if (folderChanged) aiTab.clear();
      try {
        const parsed = JSON.parse(readMirror(prefs, "Memes-Metadaten.json") || "{}");
        meta = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (_) { meta = {}; }
      refresh(folderChanged || stamp === undefined);
      if (!document.hidden) timer = setInterval(() => guard(() => refresh()), 5000);
    });
  }};
}

module.exports = { init };
