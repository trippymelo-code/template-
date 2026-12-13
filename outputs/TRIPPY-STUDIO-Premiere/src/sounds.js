// 0.2.11: Tab „Sounds“ – Sound Library (09 Sound Library) vorhören und am Abspielkopf auf A3 einfügen.
const { disk, path, nativeRequire, call, mediaURL } = require("./bridge");
const wave = require("./waveform");

const CATEGORIES = ["Viral", "TikTok Trends", "Sound Effects", "Eigene"];
const PAGE = 20;

function init(root, status, run) {
  const find = id => root.querySelector("#" + id);
  root.innerHTML = `
    <div class="s-toolbar" id="sFirst">
      <button id="sAdd" class="importAction">Datei auswählen</button>
      <input id="sFiles" type="file" multiple hidden accept=".mp3,.wav,.json">
      <button id="sReload">↻ Aktualisieren</button>
      <button id="sStartImport" title="Sound-Import für 90 Sekunden starten (beendet sich automatisch)">▶ Import (90 s)</button>
      <button id="sMyinstants" title="Instant Buttons (myinstants) im Browser öffnen">Instant Buttons öffnen</button>
      <small>Exporter-Liste (JSON), WAV oder MP3</small>
    </div>
    <div class="s-toolbar">
      <input id="sSearch" type="search" placeholder="Sound suchen" aria-label="Sounds suchen">
      <button id="sFav" aria-pressed="false" title="Nur Favoriten" aria-label="Nur Favoriten">☆</button>
      <button id="sFolder" title="Bibliotheksordner wählen">Ordner…</button>
    </div>
    <div id="sQuick" class="s-toolbar" role="group" aria-label="Kategorie"></div>
    <small id="sSync" aria-live="polite"></small>
    <div id="sList" role="listbox" aria-label="Sounds"></div>
    <div id="sEmpty"><strong>Noch keine Sounds</strong><p>Mit „Instant Buttons öffnen“ myinstants im Browser (Brave/Firefox) öffnen, über den TRIPPY Exporter (Bereich Sounds) exportieren und den Import starten.</p></div>
    <div class="s-toolbar" id="sPages"><button id="sPrev" aria-label="Zurück">‹</button><small id="sCount"></small><button id="sNext" aria-label="Weiter">›</button></div>
    <section id="sOptions" hidden>
      <div class="s-toolbar"><button id="sListen" aria-label="Vorhören">▶</button><strong id="sName"></strong><button id="sStar" aria-label="Favorit"></button></div>
      <div class="waveBox">
        <canvas id="sWave" width="960" height="224" aria-label="Wellenform mit Pegel"></canvas>
        <div id="sCut"></div><div id="sCursor" hidden></div>
      </div>
      <div class="waveTime"><span id="sNow">0:00,0</span><span id="sFormat"></span><span id="sEnd"></span></div>
      <div class="s-toolbar"><label for="sDuration">Dauer ab Anfang (s)</label>
        <input id="sDuration" type="number" step="any" min="0.001">
        <button id="sFull">Ganze Datei</button></div>
      <input id="sTrim" type="range" min="0.001" step="0.001" aria-label="Sounddauer in Sekunden">
      <div id="sLevel" aria-live="polite"></div>
      <div class="field number-field">
        <label for="sGain">Lautstärke</label>
        <input type="text" id="sGain" inputmode="decimal" value="0"> dB
      </div>
      <input type="range" id="sGainRange" min="-48" max="6" step="0.5" value="0" aria-label="Lautstärke (dB)">
      <div class="s-toolbar"><button id="sSuggest" hidden></button></div>
      <label class="check"><input type="checkbox" id="sStrictA3"> Nur A3 nutzen (bei Belegung abbrechen)</label>
      <button class="primary" id="sInsert">Am Abspielkopf einfügen (ab A3)</button>
    </section>
    <div class="s-toolbar">
      <button id="sStart">Import starten</button>
      <button id="sOpen" title="Bibliotheksordner im Explorer öffnen">Ordner öffnen</button>
    </div>
    <small>Sounds landen auf A3 oder automatisch auf der nächsten freien Tonspur (A4, A5 …).</small>
    <small id="sPath"></small>`;

  const prefs = "trippy.sounds.v1";
  let folder, items = [], selected, timer, stamp, page = 0, favorites = false, category = "", meta = {};
  const player = new Audio();
  const analyses = new Map();
  const MAX_ANALYSES = 64;
  let audioContext = null, shown = null;
  function decode(item) {
    if (analyses.has(item.id)) {
      const hit = analyses.get(item.id);
      analyses.delete(item.id);
      analyses.set(item.id, hit);
      return hit;
    }
    const job = new Promise((resolve, reject) => {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw Error("Wellenform braucht Web Audio.");
      audioContext = audioContext || new Context();
      if (audioContext.state === "suspended" && typeof audioContext.resume === "function") {
        audioContext.resume().catch(() => {});
      }
      const raw = disk.readFileSync(item.file);
      const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      const done = buffer => {
        const channels = [];
        for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
        resolve(wave.analyze(channels, buffer.sampleRate));
      };
      const result = audioContext.decodeAudioData(bytes, done, () => reject(Error("Datei nicht lesbar.")));
      if (result && result.then) result.then(() => {}, () => {});
    });
    job.catch(() => analyses.delete(item.id));
    analyses.set(item.id, job);
    while (analyses.size > MAX_ANALYSES) analyses.delete(analyses.keys().next().value);
    return job;
  }
  function showLevel() {
    const stats = shown && analyses.get(shown.id) && shown.stats;
    const canvas = find("sWave"), suggest = find("sSuggest");
    if (!stats) { suggest.hidden = true; return; }
    let db;
    try { db = gain(); } catch (_) { return; }
    wave.draw(canvas, stats, db);
    const info = wave.describe(stats, db);
    find("sLevel").replaceChildren(...info.text.split(" · ").map(text=>{
      const part=document.createElement("span");part.textContent=text;return part;
    }));
    find("sLevel").dataset.level = info.level;
    const proposal = wave.suggestGain(stats);
    suggest.hidden = Math.abs(proposal - db) < 0.5;
    suggest.textContent = "Vorschlag übernehmen: " + (proposal > 0 ? "+" : "") + String(proposal).replace(".", ",") + " dB";
    suggest.dataset.gain = String(proposal);
  }
  function loadWave(item) {
    shown = { id: item.id, stats: null };
    find("sLevel").textContent = "Wellenform wird berechnet …";
    find("sLevel").dataset.level = "";
    find("sSuggest").hidden = true;
    const ctx = find("sWave").getContext && find("sWave").getContext("2d");
    if (ctx) ctx.clearRect(0, 0, find("sWave").width, find("sWave").height);
    let job;
    try { job = decode(item); } catch (e) { find("sLevel").textContent = e.message; return; }
    job.then(stats => {
      if (!shown || shown.id !== item.id) return;
      shown.stats = stats;
      showLevel();
    }, e => { if (shown && shown.id === item.id) find("sLevel").textContent = "Wellenform nicht verfügbar: " + e.message; });
  }
  let playing = null;
  const save = () => localStorage.setItem(prefs, JSON.stringify(meta));
  const guard = fn => { try { fn(); } catch (e) { status(e.message, true); } };

  for (const name of ["", ...CATEGORIES]) {
    const button = document.createElement("button");
    button.textContent = name || "Alle";
    button.dataset.category = name;
    button.onclick = () => { category = name; page = 0; render(); };
    find("sQuick").appendChild(button);
  }

  const gain = () => {
    const value = Number(String(find("sGain").value).replace(",", "."));
    if (!(value >= -60 && value <= 15)) throw Error("Lautstärke -60 bis +15 dB wählen.");
    return Math.round(value * 10) / 10;
  };
  const savedGain = Number(localStorage.getItem("trippy.sounds.gain"));
  if (savedGain >= -48 && savedGain <= 6) find("sGain").value = find("sGainRange").value = String(savedGain);
  find("sStrictA3").checked = localStorage.getItem("trippy.sounds.strictA3") === "1";
  find("sStrictA3").onchange = () => localStorage.setItem("trippy.sounds.strictA3", find("sStrictA3").checked ? "1" : "0");
  const applyGain = () => {
    localStorage.setItem("trippy.sounds.gain", String(gain()));
    player.volume = Math.min(1, Math.pow(10, gain() / 20));
    showLevel();
  };
  find("sGainRange").oninput = () => guard(() => { find("sGain").value = find("sGainRange").value; applyGain(); });
  find("sGain").onchange = () => guard(() => {
    find("sGainRange").value = String(Math.max(-48, Math.min(6, gain())));
    applyGain();
  });

  const time = s => s >= 60 ? Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0") : s.toFixed(1) + " s";

  function refresh(force = false) {
    const file = path.join(folder, "Katalog.json");
    const updated = disk.existsSync(file) ? disk.statSync(file).mtimeMs : 0;
    const state = path.join(folder, "Status.json");
    let sync = disk.existsSync(path.join(folder, "import.cjs")) ? "Import nicht gestartet · „Import starten“ drücken" : "import.cjs fehlt im Bibliotheksordner";
    if (disk.existsSync(state)) {
      try {
        const data = JSON.parse(disk.readFileSync(state, "utf8"));
        if (!data.watching || Date.now() - Date.parse(data.time) > 600000) sync = "Import aus · „Import starten“ drücken";
        else if (data.errors?.length) sync = "Import aktiv · " + data.errors[0];
        else sync = data.pending ? "Sounds werden geladen …" : "Import aktiv · " + data.unique + " Sounds";
      } catch (_) { sync = "Importstatus wird aktualisiert …"; }
    }
    find("sSync").textContent = sync;
    find("sPath").textContent = folder;
    if (!force && updated === stamp) return;
    let records = [];
    if (updated) {
      try { records = JSON.parse(disk.readFileSync(file, "utf8")); }
      catch (_) { throw Error("Sound-Katalog (Katalog.json) ist beschädigt."); }
      if (!Array.isArray(records)) throw Error("Sound-Katalog (Katalog.json) hat ein ungültiges Format.");
    }
    stamp = updated;
    const unique = new Map();
    for (const row of Array.isArray(records) ? records : []) {
      if (!row || !/^[a-f0-9]{64}$/.test(row.sha256)) continue;
      const match = /^Medien\/([a-f0-9]{64})\.(mp3|wav)$/.exec(row.file);
      if (!match || match[1] !== row.sha256 || !(row.duration > 0)) continue;
      const full = path.join(folder, row.file);
      if (!disk.existsSync(full)) continue;
      const displayName = String(row.name || row.sha256).slice(0, 120);
      unique.set(row.sha256, {
        id: row.sha256, name: displayName, _search: displayName.toLowerCase(), file: full, duration: Number(row.duration),
        categories: Array.isArray(row.categories) ? row.categories.filter(c => typeof c === "string") : []
      });
    }
    items = Array.from(unique.values());
    render();
  }

  function render() {
    const words = find("sSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const button of find("sQuick").children) button.setAttribute("aria-pressed", String(button.dataset.category === category));
    const filtered = items.filter(item => (!category || item.categories.includes(category)) &&
      (!favorites || meta[item.id]?.favorite) && (!words.length || words.every(w => item._search.includes(w))));
    page = Math.max(0, Math.min(page, Math.ceil(filtered.length / PAGE) - 1));
    const visible = filtered.slice(page * PAGE, (page + 1) * PAGE);
    const list = find("sList");
    const frag = document.createDocumentFragment();
    find("sEmpty").hidden = !!filtered.length;
    find("sEmpty").querySelector("strong").textContent = items.length ? "Keine Treffer" : "Noch keine Sounds";
    find("sEmpty").querySelector("p").textContent = items.length ? "Suche oder Kategorie ändern."
      : "Mit „Instant Buttons öffnen“ myinstants im Browser (Brave/Firefox) öffnen, über den TRIPPY Exporter (Bereich Sounds) exportieren und den Import starten.";
    find("sPages").hidden = !filtered.length;
    find("sCount").textContent = filtered.length + " Sounds · Seite " + (page + 1) + " / " + Math.max(1, Math.ceil(filtered.length / PAGE));
    find("sPrev").disabled = page === 0;
    find("sNext").disabled = (page + 1) * PAGE >= filtered.length;
    for (const item of visible) {
      const row = document.createElement("div");
      row.className = "s-row";
      row.setAttribute("role", "option");
      row.dataset.id = item.id;
      const play = document.createElement("button");
      play.className = "s-play";
      play.textContent = playing === item.id ? "■" : "▶";
      play.setAttribute("aria-label", (playing === item.id ? "Stopp: " : "Anhören: ") + item.name);
      play.onclick = e => { e.stopPropagation(); toggle(item); };
      const name = document.createElement("span");
      name.className = "s-name";
      name.textContent = (meta[item.id]?.favorite ? "★ " : "") + item.name;
      name.title = item.name + " · " + item.categories.join(", ");
      const length = document.createElement("small");
      length.textContent = time(item.duration);
      row.append(play, name, length);
      row.onclick = () => choose(item);
      frag.appendChild(row);
    }
    list.replaceChildren(frag);
    choose(visible.find(item => item.id === selected?.id) || visible[0]);
  }

  const clock=seconds=>{
    const t=Math.round(seconds*10);
    return Math.floor(t/600)+":"+String(Math.floor(t/10)%60).padStart(2,"0")+","+t%10;
  };
  function position(){
    const active=!!playing&&playing===selected?.id;
    const t=active?player.currentTime||0:0;
    find("sCursor").hidden=!active;
    find("sCursor").style.left=(active?Math.min(100,t/selected.duration*100):0)+"%";
    find("sNow").textContent=clock(t);
    find("sListen").textContent=active?"■":"▶";
    find("sListen").setAttribute("aria-label",active?"Stoppen":"Vorhören");
  }
  function setDuration(value) {
    if(!selected)return;
    const length = Math.min(selected.duration,Math.max(0.001,value));
    find("sTrim").value = find("sDuration").value = String(length);
    find("sCut").style.left = (100*length/selected.duration)+"%";
  }
  find("sFull").onclick=()=>setDuration(selected.duration);
  find("sTrim").oninput=()=>setDuration(Number(find("sTrim").value));
  find("sDuration").onchange=()=>setDuration(Number(find("sDuration").value)||selected.duration);
  player.ontimeupdate=()=>{
    if(playing && player.currentTime>=Number(find("sDuration").value) && Number(find("sDuration").value)<selected.duration) {
      stop(); render();
    } else position();
  };
  find("sListen").onclick=()=>{if(selected)toggle(selected);};
  find("sReload").onclick=()=>guard(()=>{const started=startImport(false);refresh(true);status("Sound-Bibliothek aktualisiert · "+items.length+" Sounds"+(started?" · Import läuft 90 s":""));});
  find("sStartImport").onclick=()=>guard(()=>startImport(true));
  find("sMyinstants").onclick=()=>guard(()=>{
    const url="https://www.myinstants.com/de/index/de/";
    const env=nativeRequire("process").env||{};
    const brave=[env.ProgramFiles,env["ProgramFiles(x86)"],env.LOCALAPPDATA]
      .filter(Boolean)
      .map(dir=>path.join(dir,"BraveSoftware","Brave-Browser","Application","brave.exe"))
      .find(file=>disk.existsSync(file));
    if(brave){
      const child=nativeRequire("child_process").spawn(brave,[url],{detached:true,stdio:"ignore"});
      child.on("error",err=>status("Browser konnte nicht starten: "+err.message,true));
      child.unref();
      status("Instant Buttons (myinstants) in Brave geöffnet. Dort den TRIPPY Exporter (Bereich Sounds) starten.");
      return;
    }
    if(window.cep&&window.cep.util&&typeof window.cep.util.openURLInDefaultBrowser==="function"){
      window.cep.util.openURLInDefaultBrowser(url);
      status("Instant Buttons (myinstants) im Standardbrowser geöffnet. Dort den TRIPPY Exporter (Bereich Sounds) starten.");
      return;
    }
    const child=nativeRequire("child_process").spawn("cmd.exe",["/c","start","",url],{detached:true,stdio:"ignore",windowsHide:true});
    child.on("error",err=>status("Browser konnte nicht starten: "+err.message,true));
    child.unref();
    status("Instant Buttons (myinstants) im Browser geöffnet. Dort den TRIPPY Exporter (Bereich Sounds) starten.");
  });
  function choose(item) {
    if(playing && playing!==item?.id)stop();
    const changed = selected?.id !== item?.id;
    selected = item;
    if(item && changed){
      find("sTrim").max = find("sDuration").max = String(item.duration);
      setDuration(item.duration);
    }
    find("sOptions").hidden = !item;
    if (!item) return;
    for (const row of find("sList").children) row.setAttribute("aria-selected", String(row.dataset.id === item.id));
    find("sName").textContent = item.name;
    find("sName").title=item.name;
    find("sFormat").textContent=item.file.split(".").pop().toUpperCase();
    find("sEnd").textContent=clock(item.duration);
    position();
    find("sStar").textContent = meta[item.id]?.favorite ? "★ Favorit" : "☆ Favorit";
    if (!shown || shown.id !== item.id) loadWave(item);
  }

  function stop() {
    player.pause();
    playing = null;
    position();
  }
  function toggle(item) {
    guard(() => {
      if (playing === item.id) { stop(); render(); return; }
      stop();
      applyGain();
      player.src = mediaURL(item.file);
      playing = item.id;
      const result = player.play();
      if (result && result.catch) result.catch(() => { if (playing === item.id) { playing = null; render(); } status("Vorhören nicht möglich: " + item.name, true); });
      choose(item);
      render();
    });
  }
  player.onended = () => { playing = null; render(); };

  find("sSuggest").onclick = () => guard(() => {
    const value = Number(find("sSuggest").dataset.gain);
    find("sGain").value = find("sGainRange").value = String(value);
    applyGain();
  });
  find("sSearch").oninput = () => { page = 0; render(); };
  find("sFav").onclick = () => {
    favorites = !favorites;
    find("sFav").setAttribute("aria-pressed", String(favorites));
    page = 0;
    render();
  };
  find("sPrev").onclick = () => { page--; render(); };
  find("sNext").onclick = () => { page++; render(); };
  find("sStar").onclick = () => guard(() => {
    meta[selected.id] = { ...meta[selected.id], favorite: !meta[selected.id]?.favorite };
    save();
    render();
  });
  find("sFolder").onclick = () => guard(() => {
    const chooser = window.cep && window.cep.fs;
    if (!chooser || typeof chooser.showOpenDialog !== "function")
      throw Error("Ordnerwahl in dieser CEP-Sitzung nicht verfügbar.");
    const choice = chooser.showOpenDialog(false, true, "Sound-Bibliothek wählen", folder, []);
    if (choice.err) throw Error("CEP-Ordnerdialog meldet Fehler " + choice.err);
    if (choice.data?.[0]) {
      folder = choice.data[0];
      localStorage.setItem("trippy.soundFolder", folder);
      refresh(true);
    }
  });
  // Ausgewählte Dateien landen in „Eingang“; der Import übernimmt sie (Doppelte werden aussortiert).
  async function addFiles(files) {
    const inbox = path.join(folder, "Eingang");
    disk.mkdirSync(inbox, { recursive: true });
    const Buffer = nativeRequire("buffer").Buffer;
    let sounds = 0, lists = 0, skipped = 0;
    for (const file of files) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!["mp3", "wav", "json"].includes(ext) || !file.size || file.size > 20 * 1024 * 1024) { skipped++; continue; }
      const bytes = Buffer.from(new Uint8Array(await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(Error("Datei nicht lesbar: " + file.name));
        reader.readAsArrayBuffer(file);
      })));
      let name = file.name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 120);
      if (ext === "json") {
        let data;
        try { data = JSON.parse(bytes.toString("utf8")); } catch (_) { data = null; }
        if (!data || data.format !== "trippy-sounds" || !Array.isArray(data.sounds)) { skipped++; continue; }
        if (!/^sounds_.*\.json$/i.test(name)) name = "sounds_" + Date.now() + "_" + name;
        lists++;
      } else sounds++;
      let target = path.join(inbox, name), n = 1;
      while (disk.existsSync(target)) target = path.join(inbox, name.replace(/(\.\w+)$/, " (" + (++n) + ")$1"));
      disk.writeFileSync(target, bytes);
    }
    if (sounds || lists) startImport(false);
    status(sounds + " Sounds und " + lists + " Listen an den Import übergeben" + (skipped ? " · " + skipped + " übersprungen" : "") + ". Sie erscheinen in wenigen Sekunden.");
  }
  find("sAdd").onclick = () => find("sFiles").click();
  find("sFiles").onchange = e => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (files.length) run(() => addFiles(files));
  };
  root.ondragover=e=>e.preventDefault();
  root.ondrop=e=>{
    e.preventDefault();
    const files=Array.from(e.dataTransfer.files);
    if(files.length)run(()=>addFiles(files));
  };
  find("sOpen").onclick = () => guard(() => {
    if (!disk.existsSync(folder)) throw Error("Bibliotheksordner fehlt: " + folder);
    nativeRequire("child_process").spawn("explorer.exe", [folder], { detached: true, stdio: "ignore" }).unref();
  });
  function importRunning() {
    try {
      const data = JSON.parse(disk.readFileSync(path.join(folder, "Status.json"), "utf8"));
      return data.watching && Date.now() - Date.parse(data.time) < 60000;
    } catch (_) { return false; }
  }
  function startImport(loud) {
    if (!loud && importRunning()) return false;
    const script = path.join(folder, "import.cjs");
    if (!disk.existsSync(script)) {
      if (loud) throw Error("import.cjs fehlt im Bibliotheksordner.");
      return false;
    }
    const child = nativeRequire("child_process").spawn("node", [script, "--watch", "--duration", "90"],
      { cwd: folder, detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => status("Node.js nicht gefunden. Start.cmd im Bibliotheksordner ausführen.", true));
    child.unref();
    if (loud) status("Sound-Import gestartet (90 s, beendet sich automatisch). Neue Listen aus Downloads\\TrippySounds und Desktop\\TrippySounds werden geladen.");
    return true;
  }
  find("sStart").onclick = () => guard(() => startImport(true));
  find("sInsert").onclick = () => run(async () => {
    const item = selected;
    if (!item || !disk.existsSync(item.file)) throw Error("Sounddatei fehlt. Import prüfen.");
    const db = gain(), duration = Number(find("sDuration").value);
    if(!(duration>0 && duration<=item.duration))throw Error("Gültige Sounddauer wählen.");
    stop();
    render();
    const info = await call("playhead");
    if (!info.isShort) throw Error("Zuerst eine SHORT_-Sequenz öffnen.");
    const strictA3 = !!find("sStrictA3").checked;
    const placed = await call("sound", info.projectId, info.seqId, { file: item.file, at: info.playhead, duration, gain: db, trim: duration < item.duration, strictA3 });
    meta[item.id] = { ...meta[item.id], inserted: true };
    save();
    const trackLabel = placed.trackLabel || "A3";
    status(item.name + " auf " + trackLabel + " eingefügt · " + placed.start.toFixed(2) + "–" + placed.end.toFixed(2) + " s" + (db ? " · " + db + " dB" : ""));
  });

  let isVisible = false;
  function suspendAudio() {
    if (audioContext && audioContext.state === "running" && typeof audioContext.suspend === "function") {
      audioContext.suspend().catch(() => {});
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (!isVisible) return;
    clearInterval(timer);
    if (document.hidden) { stop(); suspendAudio(); return; }
    guard(() => refresh());
    timer = setInterval(() => guard(() => refresh()), 5000);
  });
  return {
    setVisible(active) {
      isVisible = !!active;
      clearInterval(timer);
      if (!active) { stop(); suspendAudio(); return; }
      guard(() => {
        const nextFolder = require("./studio-paths").library("09 Sound Library","trippy.soundFolder");
        const folderChanged = nextFolder !== folder;
        folder = nextFolder;
        try {
          const parsed = JSON.parse(localStorage.getItem(prefs) || "{}");
          meta = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
        } catch (_) { meta = {}; }
        refresh(folderChanged || stamp === undefined);
        if (!document.hidden) timer = setInterval(() => guard(() => refresh()), 5000);
      });
    }
  };
}

module.exports = { init };
