// Musik-Tab: Musik unter das ganze Video legen und Mikrofon, Game-Sound und Musik aufeinander abstimmen.
const remember = require("./remember");
const { nativeRequire, call, disk, path } = require("./bridge");
const { decode, loudness } = require("./wav");
const { ROLES, guess, ranges, balance } = require("./music-balance");
const KEY = "trippy.music.v1";
const TYPES = ["mp3", "wav", "m4a", "aac", "aif", "aiff"];
const show = (db) => (db > 0 ? "+" : "") + db.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " dB";

function init(root, status, run) {
  const $ = (id) => root.querySelector("#u" + id);
  root.innerHTML = `
    <section class="l-card"><strong>Musik</strong>
      <div id="uFiles"></div>
      <button id="uPick">Musik hinzufügen …</button>
      <label class="l-row"><input id="uRepeat" type="checkbox" checked> Wiederholen bis zum Videoende</label>
      <label class="l-row"><input id="uAuto" type="checkbox" checked> Danach Lautstärke automatisch einstellen</label>
      <label class="l-row">Einblenden am Anfang (s) <input id="uFadeIn" type="number" min="0" max="20" step="0.5" value="1"></label>
      <label class="l-row">Ausblenden am Ende (s) <input id="uFade" type="number" min="0" max="20" step="0.5" value="3"></label>
      <button class="primary" id="uInsert">Musik einfügen</button>
      <button id="uRemove">Musik entfernen</button></section>
    <section class="l-card"><strong>Mischpult</strong>
      <button id="uLoad">Tonspuren laden</button>
      <div id="uTracks"></div><small id="uHint"></small>
      <label class="l-row" id="uGameRow" hidden>Game leiser als Stimme <input id="uGame" type="range" min="0" max="24" value="8"> <output id="uGameText"></output></label>
      <label class="l-row"><span id="uMusicLabel">Musik leiser als Video</span> <input id="uMusic" type="range" min="4" max="34" value="14"> <output id="uMusicText"></output></label>
      <label class="l-row" id="uSfxRow" hidden><span id="uSfxLabel">Soundeffekt leiser als Video</span> <input id="uSfx" type="range" min="0" max="30" value="14"> <output id="uSfxText"></output></label>
      <button class="primary" id="uBalance">Automatisch einstellen</button>
      <button id="uUndo" disabled>Automatik zurücknehmen</button>
      <small>Die Automatik misst fünf Stellen im Video. Premiere ist dabei kurz beschäftigt. Solo in Premiere vorher ausschalten, sonst stimmt die Messung nicht. Danach kannst du jede Spur oben von Hand nachregeln.</small></section>`;

  let state = { files: [], repeat: true, auto: true, fadeIn: 1, fade: 3, game: 8, music: 14, sfx: 14 };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) }; } catch (_) {}
  if (!Array.isArray(state.files)) state.files = [];
  const save = () => remember(KEY, JSON.stringify(state));
  let info = null, roles = {}, undo = null;

  function files() {
    $("Files").replaceChildren(...state.files.map((file, i) => {
      const row = document.createElement("div"), name = document.createElement("span"), drop = document.createElement("button"), up = document.createElement("button");
      row.className = "u-file"; name.textContent = (i + 1) + ". " + path.basename(file); name.title = file;
      drop.textContent = "✕"; drop.title = "Aus der Liste nehmen"; drop.onclick = () => { state.files.splice(i, 1); save(); files(); };
      up.textContent = "↑"; up.title = "Früher spielen"; up.disabled = !i;
      up.onclick = () => { state.files.splice(i - 1, 0, state.files.splice(i, 1)[0]); save(); files(); };
      row.append(name, up, drop); return row;
    }));
    $("Insert").disabled = !state.files.length;
  }
  $("Repeat").checked = state.repeat; $("Auto").checked = state.auto;
  $("Repeat").onchange = () => { state.repeat = $("Repeat").checked; save(); };
  $("Auto").onchange = () => { state.auto = $("Auto").checked; save(); };
  for (const [id, key] of [["FadeIn", "fadeIn"], ["Fade", "fade"]]) {
    $(id).value = state[key];
    $(id).onchange = () => { state[key] = Math.min(20, Math.max(0, Number($(id).value) || 0)); $(id).value = state[key]; save(); };
  }
  for (const [id, key] of [["Game", "game"], ["Music", "music"], ["Sfx", "sfx"]]) {
    const text = () => { $(id + "Text").textContent = $(id).value + " dB"; };
    $(id).value = state[key]; text(); $(id).oninput = text;
    $(id).onchange = () => { state[key] = Number($(id).value); save(); };
  }
  $("Pick").onclick = () => run(async () => {
    const chooser = window.cep && window.cep.fs;
    if (!chooser || typeof chooser.showOpenDialog !== "function") throw Error("Dateiauswahl in dieser CEP-Sitzung nicht verfügbar.");
    const r = chooser.showOpenDialog(true, false, "Musik wählen", "", TYPES);
    if (r.err) throw Error("Dateiauswahl fehlgeschlagen.");
    for (const file of r.data || []) if (TYPES.includes(path.extname(file).slice(1).toLowerCase()) && !state.files.includes(file)) state.files.push(file);
    save(); files();
  });

  async function sequence() {
    const seq = await call("playhead");
    if (!seq.seqId) throw Error("Zuerst eine Sequenz öffnen.");
    return seq;
  }
  const rolesKey = (seq) => "trippy.music.roles." + seq.seqId;
  async function load(seq) {
    info = { ...(await call("musicInfo", seq.projectId, seq.seqId)), projectId: seq.projectId, seqId: seq.seqId };
    let own = {}; try { own = JSON.parse(localStorage.getItem(rolesKey(seq))) || {}; } catch (_) {}
    const found = guess(info);
    // Leer gespeichert stammt aus Versionen ohne „Soundeffekt“; bewusst gewähltes „Sonstiges“ steht als „none“ da.
    for (const i of Object.keys(own)) if (own[i] === "none") own[i] = ""; else if (own[i] === "" && found[i] === "sfx") delete own[i];
    roles = { ...found, ...own };
    for (const t of info.tracks) if (t.music) roles[t.index] = "music"; else if (roles[t.index] === "music" && own[t.index] !== "music") delete roles[t.index];
    render();
  }
  const isVod = () => info.tracks.some((t) => roles[t.index] === "vod");
  function hint() {
    // Der Game-Regler hilft nur, wenn Stimme und Game auf eigenen Spuren liegen.
    const vod = info.tracks.find((t) => roles[t.index] === "vod"), split = !vod && info.tracks.some((t) => ["mic", "game"].includes(roles[t.index]));
    $("GameRow").hidden = !split; $("MusicLabel").textContent = "Musik leiser als " + (split ? "Stimme" : "Video");
    $("SfxRow").hidden = !info.tracks.some((t) => roles[t.index] === "sfx"); $("SfxLabel").textContent = "Soundeffekt leiser als " + (split ? "Stimme" : "Video");
    const mix = info.tracks.find((t) => roles[t.index] === "mix" && !t.muted);
    $("Hint").textContent = !info.tracks.length ? "In der Sequenz liegt kein Ton."
      : vod ? "A" + (vod.index + 1) + " ist ein Twitch-VOD: Stimme und Game sind schon gemischt. Die Automatik stellt nur Musik und Soundeffekte ein."
      : mix ? "A" + (mix.index + 1) + " Stream Mix ist hörbar. Er enthält meist schon Stimme und Game, dann ist beides doppelt. In Premiere stummschalten."
      : !Object.values(roles).some((r) => r === "mic" || r === "game") ? "Wähle je Spur, was dort liegt: Twitch-VOD, wenn Stimme und Game zusammen sind, sonst Mikrofon und Game-Sound." : "";
  }
  // Von Hand geänderte Spuren nimmt „Automatik zurücknehmen“ nicht mehr an; ohne Nummer gilt das für alle.
  const forget = (index) => {
    if (undo) undo.tracks = index === undefined ? [] : undo.tracks.filter((t) => t.index !== index);
    if (undo && !undo.tracks.length) undo = null;
    $("Undo").disabled = !undo;
  };
  function render() {
    $("Tracks").replaceChildren(...info.tracks.map((t) => {
      const row = document.createElement("div"), name = document.createElement("b"), role = document.createElement("select"), slider = document.createElement("input"), text = document.createElement("output");
      row.className = "u-track"; name.textContent = "A" + (t.index + 1) + (t.muted ? " · stumm" : "") + (t.locked ? " · gesperrt" : ""); name.title = t.name;
      role.append(new Option("Sonstiges", ""), ...Object.entries(ROLES).map(([k, v]) => new Option(v, k))); role.value = roles[t.index] || ""; role.disabled = t.music;
      role.setAttribute("aria-label", "Inhalt von A" + (t.index + 1));
      role.onchange = () => {
        roles[t.index] = role.value;
        remember(rolesKey(info), JSON.stringify(Object.fromEntries(info.tracks.filter((x) => !x.music).map((x) => [x.index, roles[x.index] || "none"])))); hint();
      };
      slider.type = "range"; slider.min = -60; slider.max = 15; slider.step = 0.5; slider.value = t.db; slider.disabled = t.locked || t.db <= -200;
      slider.setAttribute("aria-label", "Lautstärke A" + (t.index + 1));
      const label = (db) => { text.textContent = db <= -200 ? "stumm" : show(db); text.title = t.uneven ? "Lautester Clip. Unterschiede zwischen den Clips bleiben erhalten." : ""; };
      label(t.db); slider.oninput = () => label(Number(slider.value));
      slider.onchange = () => run(async () => {
        const want = Number(slider.value), used = info;
        try { await call("musicLevels", used.projectId, used.seqId, { tracks: [{ index: t.index, delta: want - t.db }] }); }
        catch (e) { slider.value = t.db; label(t.db); throw e; }
        t.db = want; forget(t.index); status("A" + (t.index + 1) + " steht auf " + show(want) + ".");
      });
      row.append(name, role, slider, text); return row;
    }));
    hint();
  }
  $("Load").onclick = () => run(async () => { await load(await sequence()); status(info.tracks.length + " Tonspuren geladen."); });

  async function measure(seq, tracks) {
    const folder = disk.mkdtempSync(path.join(nativeRequire("os").tmpdir(), "trippy-pegel-"));
    let late = false;
    try {
      const done = await call("musicMeasure", seq.projectId, seq.seqId, { dir: folder, tracks: tracks.map((t) => t.index), ranges: tracks.map((t) => ranges(t.from, t.until)) }), out = [];
      for (const t of done.tracks) {
        const found = loudness(t.files.map((f) => decode(disk.readFileSync(f)))), track = tracks.find((x) => x.index === t.index);
        if (found) out.push({ index: t.index, role: roles[t.index], db: track.db, ...found });
      }
      return { list: out, note: done.note };
    } catch (e) {
      // Nach einem Timeout schreibt Premiere noch in den Ordner.
      late = /nicht rechtzeitig/.test(e.message);
      throw late ? Error(e.message + " Premiere misst eventuell noch: kurz warten und prüfen, ob wieder die Original-Sequenz offen ist.") : e;
    } finally {
      if (!late) try { for (const f of disk.readdirSync(folder)) disk.unlinkSync(path.join(folder, f)); disk.rmdirSync(folder); } catch (_) {}
    }
  }
  // Soundeffekte liegen nur an wenigen Stellen. Deshalb zählt ihre Datei plus Clip-Pegel statt einer Messung in Premiere.
  function effect(t) {
    try { const found = loudness([decode(disk.readFileSync(t.file))]); return found && { index: t.index, role: "sfx", db: t.db, lufs: found.lufs + t.db, peak: found.peak + t.db }; } catch (_) { return null; }
  }
  async function auto(seq, prefix) {
    await load(seq);
    const tracks = info.tracks.filter((t) => (isVod() ? ["vod", "music", "sfx"] : ["mic", "game", "music", "sfx"]).includes(roles[t.index]) && !t.muted && !t.locked && t.db > -200);
    if (!tracks.some((t) => !["music", "sfx"].includes(roles[t.index]))) throw Error(prefix + "Wähle im Mischpult, auf welcher Spur das Twitch-VOD oder Mikrofon und Game-Sound liegen. Die Spur darf nicht stumm oder gesperrt sein. Dann „Automatisch einstellen“ klicken.");
    if (isVod() && !tracks.some((t) => ["music", "sfx"].includes(roles[t.index]))) throw Error(prefix + "Zuerst Musik einfügen. Beim Twitch-VOD werden nur Musik und Soundeffekte eingestellt.");
    status(prefix + "Premiere misst die Lautstärke …");
    const effects = tracks.filter((t) => roles[t.index] === "sfx"), sounds = effects.map(effect).filter(Boolean);
    const measured = await measure(seq, tracks.filter((t) => !effects.includes(t)));
    if (isVod() && measured.list.length && !measured.list.some((m) => m.role === "vod")) throw Error(prefix + "Auf der VOD-Spur ist an den gemessenen Stellen kein Ton zu hören.");
    const change = balance([...measured.list, ...sounds], state).filter((c) => Math.abs(c.delta) >= 0.1);
    if (!measured.list.length) throw Error(prefix + "An den gemessenen Stellen ist kein Ton zu hören.");
    if (change.length) await call("musicLevels", seq.projectId, seq.seqId, { tracks: change });
    undo = change.length ? { seqId: seq.seqId, tracks: change.map((c) => ({ index: c.index, delta: -c.delta })) } : null; $("Undo").disabled = !undo;
    await load(seq);
    const unknown = effects.filter((t) => !sounds.some((s) => s.index === t.index)).map((t) => "A" + (t.index + 1));
    const silent = tracks.filter((t) => !effects.includes(t) && !measured.list.some((m) => m.index === t.index)).map((t) => "A" + (t.index + 1));
    status(prefix + (change.length ? "Eingestellt: " + change.map((c) => (ROLES[roles[c.index]] || "A" + (c.index + 1)) + " " + show(c.delta)).join(", ") + "." : "Die Lautstärke passt schon.") +
      (unknown.length ? " " + unknown.join(", ") + " ist zu kurz oder kein passendes WAV zum Messen, bitte von Hand regeln." : "") + (silent.length ? " Ohne Ton: " + silent.join(", ") + "." : "") + (measured.note ? " " + measured.note : ""));
  }
  $("Balance").onclick = () => run(async () => auto(await sequence(), ""));
  $("Undo").onclick = () => run(async () => {
    const seq = await sequence();
    if (!undo || undo.seqId !== seq.seqId) throw Error("Die Automatik lief in einer anderen Sequenz. Diese zuerst öffnen.");
    await call("musicLevels", seq.projectId, seq.seqId, { tracks: undo.tracks });
    undo = null; $("Undo").disabled = true; await load(seq); status("Automatik zurückgenommen.");
  });
  $("Insert").onclick = () => run(async () => {
    const gone = state.files.find((f) => !disk.existsSync(f));
    if (gone) throw Error("Musikdatei fehlt: " + gone);
    const seq = await sequence();
    status("Musik wird eingefügt …");
    const done = await call("musicAdd", seq.projectId, seq.seqId, { files: state.files, db: -18, fadeIn: state.fadeIn, fade: state.fade, repeat: state.repeat });
    forget();
    const text = "Musik liegt auf " + done.label + (done.until < done.end - 3 ? ", endet aber vor dem Video" : "") + ". ";
    if (state.auto) await auto(seq, text); else { await load(seq); status(text.trim()); }
  });
  $("Remove").onclick = () => run(async () => {
    const seq = await sequence(), done = await call("musicRemove", seq.projectId, seq.seqId);
    if (done.removed) forget();
    await load(seq); status(done.removed ? "Musik entfernt." : "In der Sequenz liegt keine Musik aus diesem Tab.");
  });
  files();
}
module.exports = { init };
