// Match-Import: Item-Käufe eines Matches laden (deadlock-api.com) und zeitgenau einfügen. Gesendet wird nur die Match-ID.
const rememberValue = require("./remember");
const { call, mediaURL } = require("./bridge");
const { load } = require("./longform-api");
const { runPython } = require("./longform-python");
const { pauses, real, cuts } = require("./longform-pauses");
const deaths = require("./longform-deaths");
const CACHE = "trippy.longform.gamedata.v1";
const HISTORY = "trippy.longform.matches.v1", KEEP = 5;
const ACCOUNT = "trippy.longform.account";
const GAP = { pop: 0.36, fly: 0.7 }; // Ein- und Ausblendung eines Items im Host (LF_TIMES.item und LF_FLY)

const markup = `
      <div class="l-row"><input id="lMatchId" type="text" placeholder="Match-ID oder Link" aria-label="Match-ID oder Link"><button id="lMatchLoad">Laden</button></div>
      <label class="l-row" id="lMatchRecent" hidden>Zuletzt geladen <select id="lMatchHistory" aria-label="Zuletzt geladene Matches"></select></label>
      <div id="lMatchAsk" hidden><small id="lMatchAskText"></small><div class="l-row"><button id="lMatchSteam">ID stimmt, über den Dienst abfragen</button></div></div>
      <div id="lMatchBox" hidden>
        <select id="lMatchPlayer" aria-label="Spieler"></select>
        <div class="l-row"><label>Vorauswahl <select id="lMatchTier"><option value="1">Alle Items</option><option value="2" selected>Ab Stufe 2</option><option value="3">Ab Stufe 3</option><option value="4">Nur Stufe 4</option></select></label><small id="lMatchCount"></small></div>
        <div id="lMatchList"></div>
        <small>Klick auf ein Item zeigt es unten in der Vorschau.</small>
      </div>`;
const finish = `
      <div id="lMatchEnd" hidden>
        <div class="l-row"><label>Spieluhr am Abspielkopf <input id="lMatchClock" type="text" placeholder="5:00"></label><button id="lMatchAnchor">Stelle neu übernehmen</button></div>
        <label class="l-row" id="lMatchPauseRow" hidden><input id="lMatchPause" type="checkbox" checked> <span id="lMatchPauseText"></span></label>
        <button id="lMatchCut" hidden>Pause rausschneiden</button>
        <div id="lMatchDeaths" hidden><strong>Deine Tode</strong>
          <small>„Ansehen“ springt zum Tod, damit du hörst, ob du dort etwas Wichtiges sagst. Häkchen weg = bleibt im Video. Geschnitten wird 3 s nach dem Tod bis 2 s vor dem Respawn, vor Items, Like/Abo und Musik.</small>
          <div id="lMatchDeathList"></div>
          <button id="lMatchDeathCut">Tode rausschneiden</button></div>
        <small id="lMatchHint"></small>
        <button class="primary" id="lMatchInsert">Ausgewählte Items einfügen</button></div>`;
const HINT = "Abspielkopf auf eine Stelle mit sichtbarer Spieluhr stellen, dann die Zeit eintippen. Die Liste zeigt danach, wo jedes Item im Video landet.";

// Item- und Heldennamen nur neu laden, wenn das Match unbekannte Einträge enthält (neuer Patch).
async function gameData(match) {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(CACHE)); } catch (_) {}
  const old = data, fresh = data && Date.now() - data.at < 7 * 864e5;
  const known = data && match.players.every((p) => data.heroes[p.hero_id] && p.items.every((x) => data.items[x.item_id] || data.other.includes(x.item_id)));
  if (known && fresh) return data;
  let upgrades, heroes;
  try { [upgrades, heroes] = await Promise.all([load("assets/items/by-type/upgrade"), load("assets/heroes")]); }
  catch (e) { if (!old) throw e; return { ...old, partial: !known }; } // ohne Netz gilt der letzte Stand
  data = { at: Date.now(), items: { ...(old && old.items) }, heroes: { ...(old && old.heroes) }, other: [] };
  for (const i of upgrades) data.items[i.id] = { token: i.class_name, name: i.name, tier: i.item_tier || 0 };
  for (const h of heroes) data.heroes[h.id] = h.name;
  // Fähigkeiten merken, damit sie beim nächsten Match nicht als unbekannt gelten.
  data.other = [...new Set([...((old && old.other) || []), ...match.players.flatMap((p) => p.items.map((x) => x.item_id))].filter((x) => !data.items[x]))];
  try { rememberValue(CACHE, JSON.stringify(data)); } catch (_) {}
  return data;
}
// Steam legt Matches lokal ab, sobald sie im Spiel geöffnet wurden. Das zählt nicht gegen das Limit des Dienstes.
async function local(script, id) {
  try { const found = JSON.parse(await runPython([script(), id], 20000)); return found.missing ? {} : { raw: found }; }
  catch (e) {
    return { reason: /Python fehlt|compression|zstd/.test(e.message) ? "Matches von deinem PC lassen sich nur mit Python 3.14 oder neuer lesen." : "Die Match-Datei auf deinem PC ist nicht lesbar (" + e.message + ")." };
  }
}
// Geladene Matches mit den nötigen Feldern merken: erneutes Öffnen braucht keinen Abruf mehr.
function history() {
  try { const list = JSON.parse(localStorage.getItem(HISTORY)); return Array.isArray(list) ? list.filter((m) => m && m.id && m.info && Array.isArray(m.info.players)) : []; }
  catch (_) { return []; }
}
function remember(id, info, hero) {
  const old = history(), before = old.find((m) => m.id === id);
  const slim = { match_id: Number(id), duration_s: info.duration_s, match_pauses: (info.match_pauses || []).map((p) => ({ game_time_s: p.game_time_s, pause_duration_s: p.pause_duration_s })), players: info.players.map((p) => ({
    account_id: p.account_id, hero_id: p.hero_id, team: p.team, kills: p.kills, deaths: p.deaths, assists: p.assists,
    death_details: Array.isArray(p.death_details) ? p.death_details.map((d) => ({ game_time_s: d.game_time_s, death_duration_s: d.death_duration_s })) : undefined,
    items: p.items.map((x) => ({ game_time_s: x.game_time_s, item_id: x.item_id })) })) };
  const list = [{ id, at: Date.now(), hero: hero || (before && before.hero) || "", info: slim }, ...old.filter((m) => m.id !== id)].slice(0, KEEP);
  try { rememberValue(HISTORY, JSON.stringify(list)); } catch (_) {}
}
const TIP = "Öffne das Match in Deadlock in deiner Match-Historie und klick dann noch mal auf „Laden“.";
function clock(text) {
  const m = /^\s*(\d{1,3})[:.](\d{2})\s*$/.exec(text);
  if (!m || Number(m[2]) > 59) throw Error("Spieluhr als Minuten:Sekunden eingeben, z. B. 5:00.");
  return Number(m[1]) * 60 + Number(m[2]);
}
const time = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

function init($, status, run, tab) {
  let match = null, data = null, buys = [], shown = null, anchor = null, pending = null, checks = 0, breaks = [], sure = null, died = [], playing = null;
  // Spielzeit in Aufnahmezeit umrechnen; gilt für die Käufe und für die eingetippte Spieluhr.
  const inVideo = (t) => real(t, $("MatchPause").checked ? breaks : []);

  const rescued = (b) => ({ time: inVideo(b.time), until: deaths.rescue(b.time, died, inVideo) });

  function count() { $("MatchCount").textContent = buys.filter((b) => b.on && b.file).length + " von " + buys.length + " gewählt"; }
  function places() {
    for (const b of buys) b.out.textContent = b.at === undefined ? "" : b.at === null ? "nicht im Video" : "→ " + time(b.at);
  }
  // Zeigt vor dem Einfügen, wo jedes Item landet. Die Timeline bleibt unverändert.
  async function check() {
    const list = buys, own = anchor, turn = ++checks;
    if (!own || !list.length) return;
    const plan = await call("longformPlan", own.projectId, own.seqId, { clock: inVideo(own.clock), pos: own.pos, items: list.map((b) => ({ ...rescued(b), file: "" })) });
    if (turn !== checks) return;
    list.forEach((b, i) => { b.at = plan.items[i].at; }); places();
  }
  const forget = (text) => { anchor = null; checks++; for (const b of buys) b.at = undefined; places(); $("MatchHint").textContent = text; };
  // Während einer Pause steht die Spieluhr: Die Uhrzeit passt dann zu vielen Stellen im Video.
  const outsidePause = (at) => { if (breaks.some((p) => Math.abs(at - p.at) <= 1)) throw Error("Bei " + time(at) + " war eine Pause, die Spieluhr stand. Bitte eine andere Stelle nehmen."); };
  // Uhrzeit und Abspielkopf gehören zusammen: beides wird beim Eintippen festgehalten.
  async function capture() {
    const text = $("MatchClock").value, at = clock(text), info = await tab.sequence();
    if ($("MatchPause").checked) outsidePause(at);
    anchor = { projectId: info.projectId, seqId: info.seqId, pos: info.playhead, clock: at, text };
    $("MatchHint").textContent = "Spieluhr " + time(at) + " gehört zu " + time(info.playhead) + " im Video. Du kannst den Abspielkopf jetzt frei bewegen.";
    try { await check(); } catch (e) { forget(e.message); throw e; }
  }
  $("MatchHint").textContent = HINT;
  $("MatchClock").onchange = () => {
    if (!$("MatchClock").value.trim()) { forget(HINT); return; }
    pending = capture().catch((e) => { forget(e.message); });
  };
  $("MatchPause").onchange = () => {
    try { if (anchor && $("MatchPause").checked) outsidePause(anchor.clock); } catch (e) { forget(e.message); return; }
    deathSum(); check().catch((e) => forget(e.message));
  };
  // Schneidet auf einer Sequenzkopie; danach gehört die Spieluhr zur Kopie.
  $("MatchCut").onclick = () => run(async () => {
    await pending;
    if (!$("MatchClock").value.trim()) throw Error("Zuerst unten die Spieluhr am Abspielkopf eintippen, damit das Panel die Pause im Video findet.");
    if (!anchor || anchor.text !== $("MatchClock").value) await capture();
    const info = await tab.sequence();
    if (info.seqId !== anchor.seqId) throw Error("Die Spieluhr gehört zu einer anderen Sequenz. „Stelle neu übernehmen“ klicken.");
    outsidePause(anchor.clock);
    $("MatchPause").checked = true; status("Pause wird herausgeschnitten …");
    const done = await call("longformCut", info.projectId, info.seqId, { clock: inVideo(anchor.clock), pos: anchor.pos, ranges: cuts(breaks) });
    anchor = { ...anchor, seqId: done.seqId, pos: done.pos };
    $("MatchHint").textContent = "Spieluhr " + time(anchor.clock) + " gehört zu " + time(done.pos) + " im Video. Du kannst den Abspielkopf jetzt frei bewegen.";
    await check();
    status(Math.round(done.removed) + " s Pause herausgeschnitten. Offen ist jetzt die Kopie „" + done.name + "“, das Original ist unverändert.");
  });
  // Gemeinsamer Anfang für alles, was die Spieluhr braucht.
  async function placed() {
    await pending;
    if (!$("MatchClock").value.trim()) throw Error("Zuerst unten die Spieluhr am Abspielkopf eintippen, damit das Panel die Tode im Video findet.");
    if (!anchor || anchor.text !== $("MatchClock").value) await capture();
    const info = await tab.sequence();
    if (info.seqId !== anchor.seqId) throw Error("Die Spieluhr gehört zu einer anderen Sequenz. „Stelle neu übernehmen“ klicken.");
    if ($("MatchPause").checked) outsidePause(anchor.clock);
    return info;
  }
  function deathSum() {
    const on = died.filter((d) => d.on), sum = on.reduce((all, d) => { const s = deaths.span(d, inVideo); return s ? all + s[1] - s[0] : all; }, 0);
    $("MatchDeathCut").disabled = !on.length;
    $("MatchDeathCut").textContent = on.length ? on.length + (on.length === 1 ? " Tod" : " Tode") + " rausschneiden (" + Math.round(sum) + " s)" : "Kein Tod gewählt";
  }
  function deathList(player) {
    playing = null; died = deaths.deaths(player, match.duration_s).map((d) => ({ ...d, on: true })).filter((d) => deaths.span(d, (t) => t));
    $("MatchDeaths").hidden = !died.length;
    $("MatchDeathList").replaceChildren(...died.map((d) => {
      const row = document.createElement("div"), box = document.createElement("input"), text = document.createElement("span"), look = document.createElement("button");
      box.type = "checkbox"; box.checked = true; box.onchange = () => { d.on = box.checked; deathSum(); }; box.setAttribute("aria-label", "Tod bei " + time(d.at) + " rausschneiden");
      text.textContent = time(d.at) + " · " + Math.round(d.until - d.at) + " s tot"; look.textContent = "Ansehen"; d.look = look;
      look.onclick = () => run(async () => {
        const info = await placed(), again = playing === d;
        if (playing) playing.look.textContent = "Ansehen";
        playing = null;
        if (again) { await call("longformPlay", info.projectId, info.seqId, { stop: true }); status("Angehalten."); return; }
        const plan = await call("longformPlan", info.projectId, info.seqId, { clock: inVideo(anchor.clock), pos: anchor.pos, items: [{ time: inVideo(d.at), file: "" }, { time: deaths.span(d, inVideo)[0] + 0.5, file: "" }] });
        if (!plan.items[0].at && plan.items[0].at !== 0) throw Error("Der Tod bei " + time(d.at) + " liegt nicht im Video.");
        if (plan.items[1].at === null) throw Error("Der Tod bei " + time(d.at) + " ist schon herausgeschnitten.");
        const done = await call("longformPlay", info.projectId, info.seqId, { at: plan.items[0].at });
        if (done.playing) { playing = d; look.textContent = "Stopp"; }
        status("Tod bei " + time(d.at) + ", im Video " + time(plan.items[0].at) + ". Respawn nach " + Math.round(d.until - d.at) + " s." + (done.playing ? "" : " Zum Abspielen in Premiere die Leertaste drücken."));
      });
      row.append(box, text, look); return row;
    }));
    deathSum();
  }
  $("MatchDeathCut").onclick = () => run(async () => {
    const info = await placed(), chosen = died.filter((d) => d.on);
    if (!chosen.length) throw Error("Kein Tod gewählt.");
    if (playing) { playing.look.textContent = "Ansehen"; playing = null; }
    await call("longformPlay", info.projectId, info.seqId, { stop: true });
    status("Tode werden herausgeschnitten …");
    const done = await call("longformCut", info.projectId, info.seqId, { kind: "deaths", clock: inVideo(anchor.clock), pos: anchor.pos, ranges: chosen.map((d) => deaths.span(d, inVideo)) });
    anchor = { ...anchor, seqId: done.seqId, pos: done.pos };
    $("MatchHint").textContent = "Spieluhr " + time(anchor.clock) + " gehört zu " + time(done.pos) + " im Video. Du kannst den Abspielkopf jetzt frei bewegen.";
    await check();
    status(done.count + (done.count === 1 ? " Tod" : " Tode") + " herausgeschnitten, " + Math.round(done.removed) + " s kürzer." + (done.count < chosen.length ? " " + (chosen.length - done.count) + " lagen nicht am Stück im Video." : "") + " Offen ist jetzt die Kopie „" + done.name + "“, das Original ist unverändert.");
  });
  $("MatchAnchor").onclick = () => run(async () => { await pending; await capture(); status("Stelle übernommen."); });
  function present(b) {
    shown = b;
    for (const x of buys) x.button.setAttribute("aria-pressed", String(x === b));
    if (b) tab.show(b);
  }
  function render() {
    if (!match) return;
    const player = match.players.find((p) => String(p.account_id) === $("MatchPlayer").value);
    if (died.owner !== player) { deathList(player); died.owner = player; }
    const icons = new Map(tab.items().map((a) => [a.token, a.file])), tier = Number($("MatchTier").value);
    buys = (player ? player.items : []).filter((x) => data.items[x.item_id])
      .map((x) => { const i = data.items[x.item_id]; return { time: x.game_time_s, name: i.name, file: icons.get(i.token), token: i.token, on: i.tier >= tier }; })
      .sort((a, b) => a.time - b.time);
    $("MatchList").replaceChildren(...buys.map((b) => {
      const row = document.createElement("div"), box = document.createElement("input"), pick = document.createElement("button"), at = document.createElement("b"), img = new Image(), name = document.createElement("span"), out = document.createElement("output");
      box.type = "checkbox"; box.checked = b.on && !!b.file; box.disabled = !b.file;
      box.onchange = () => { b.on = box.checked; count(); };
      at.textContent = time(b.time); name.textContent = " " + b.name + (b.file ? "" : " · Icon fehlt"); img.alt = "";
      if (b.file) img.src = mediaURL(b.file);
      box.setAttribute("aria-label", b.name + " einfügen"); pick.title = "In der Vorschau zeigen"; pick.disabled = !b.file;
      pick.onclick = () => present(b); b.button = pick; b.out = out;
      pick.append(at, img, name, out); row.append(box, pick);
      return row;
    }));
    count();
    present(buys.find((b) => shown && b.token === shown.token && b.file) || buys.find((b) => b.on && b.file) || null);
    check().catch((e) => forget(e.message));
  }
  $("MatchTier").onchange = render;
  $("MatchPlayer").onchange = () => { rememberValue(ACCOUNT, $("MatchPlayer").value); render(); remember(String(match.match_id), match, mark()); recent(); };

  // Reihenfolge: lokaler Steam-Zwischenspeicher, gespeicherte Matches des Dienstes, Steam-Abfrage (2 pro Stunde) nur nach Bestätigung.
  let asked = "";
  const typed = () => { const text = $("MatchId").value, link = /match(?:es)?\/(\d{5,})/i.exec(text); return link ? link[1] : (text.match(/\d{5,}/g) || []).pop(); };
  $("MatchId").oninput = () => { asked = ""; $("MatchAsk").hidden = true; };
  function recent() {
    const list = history();
    $("MatchRecent").hidden = !list.length;
    $("MatchHistory").replaceChildren(new Option("Match wählen …", ""), ...list.map((m) => new Option(
      m.id + (m.hero ? " · " + m.hero : "") + " · " + new Date(m.at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }), m.id)));
  }
  const mark = () => { const p = match && match.players.find((x) => String(x.account_id) === localStorage.getItem(ACCOUNT)); return p ? data.heroes[p.hero_id] || "" : ""; };
  const fetchMatch = (steam) => run(async () => {
    const id = steam ? asked : typed();
    if (!id) throw Error("Match-ID eingeben, z. B. 160895138.");
    asked = ""; $("MatchAsk").hidden = true;
    match = null; $("MatchBox").hidden = $("MatchEnd").hidden = true;
    status("Match " + id + (steam ? " wird bei Steam abgefragt …" : " wird geladen …"));
    const saved = history().find((m) => m.id === id && pauses(m.info)), kept = saved && deaths.complete(saved.info) ? saved : null;
    const own = kept ? { raw: { match_info: kept.info } } : await local(tab.script, id), tip = own.reason || TIP;
    let raw = own.raw;
    const offline = !!raw;
    try { raw = raw || await load("matches/" + id + "/metadata" + (steam ? "" : "?disable_steam=true")); }
    catch (e) { if (saved) raw = { match_info: saved.info }; else {
      if (steam || !e.missing) throw Error(e.message + " " + tip);
      asked = id; $("MatchAsk").hidden = false;
      $("MatchAskText").textContent = "Match " + id + " ist noch nicht gespeichert. Bitte die ID prüfen. " + (own.reason || "Am besten: " + TIP) + " Sonst über den Dienst, dort sind nur 2 Abfragen pro Stunde möglich.";
      status("Match " + id + " ist noch nicht gespeichert. Hinweis unter „Items aus Match“ beachten.");
      return;
    } }
    const info = raw.match_info || raw;
    if (!Array.isArray(info.players) || !info.players.length) throw Error("Das Match enthält keine Spielerdaten.");
    for (const p of info.players) if (!Array.isArray(p.items)) p.items = [];
    data = await gameData(info); breaks = pauses(info) || []; sure = null; match = info; match.match_id = id;
    $("MatchPlayer").replaceChildren(...info.players.map((p) => new Option(
      (data.heroes[p.hero_id] || "Held " + p.hero_id) + " · " + p.kills + "/" + p.deaths + "/" + p.assists + " · Team " + (p.team + 1), p.account_id)));
    const mine = localStorage.getItem(ACCOUNT), found = info.players.some((p) => String(p.account_id) === mine);
    if (found) $("MatchPlayer").value = mine;
    $("MatchPauseRow").hidden = !breaks.length; $("MatchCut").hidden = !cuts(breaks).length; $("MatchPause").checked = true;
    $("MatchPauseText").textContent = "Pausen einrechnen (" + breaks.map((p) => "bei " + time(p.at) + ": " + Math.round(p.length) + " s").join(", ") + "). Nur ausschalten, wenn die Aufnahme die Pause nicht enthält.";
    $("MatchBox").hidden = $("MatchEnd").hidden = false; render();
    remember(id, info, mark()); recent();
    status((offline ? "Match von deinem PC geladen. " : "Match geladen. ") + (found ? "Dein Spieler ist ausgewählt." : "Deinen Helden wählen.") +
      (breaks.length ? " Pausen im Match werden eingerechnet." : "") + (data.partial ? " Neue Items oder Helden fehlen, weil die Spieldaten nicht erreichbar sind." : ""));
  });

  $("MatchHistory").onchange = () => { const id = $("MatchHistory").value; if (id) { $("MatchId").value = id; fetchMatch(false); } };
  recent();
  $("MatchLoad").onclick = () => fetchMatch(false);
  $("MatchSteam").onclick = () => fetchMatch(true);

  $("MatchInsert").onclick = () => run(async () => {
    await pending;
    if (!anchor || anchor.text !== $("MatchClock").value) await capture();
    if ($("MatchPause").checked) outsidePause(anchor.clock);
    const chosen = buys.filter((b) => b.on && b.file);
    if (!chosen.length) throw Error("Keine Items ausgewählt.");
    const info = await tab.sequence(), jobs = [];
    if (info.seqId !== anchor.seqId) throw Error("Die Spieluhr gehört zu einer anderen Sequenz. „Stelle neu übernehmen“ klicken.");
    tab.notes.clear();
    for (const b of chosen) jobs.push(await tab.job(b));
    const plan = await call("longformPlan", info.projectId, info.seqId, { clock: inVideo(anchor.clock), pos: anchor.pos, items: chosen.map((b, i) => ({ ...rescued(b), file: jobs[i].file, icon: b.file, token: b.token })) });
    const todo = plan.items.map((p, i) => ({ ...p, job: jobs[i], name: chosen[i].name })).filter((p) => p.at !== null && !p.present).sort((a, b) => a.at - b.at);
    const missing = plan.items.filter((p) => p.at === null).length, present = plan.items.filter((p) => p.present).length;
    // Alte Einfügungen an anderer Stelle würden sonst doppelt erscheinen. Zweiter Klick fügt trotzdem ein.
    const again = sure && sure.seqId === info.seqId && Date.now() - sure.at < 15000; sure = null;
    if (todo.length && plan.misplaced && !again) {
      sure = { seqId: info.seqId, at: Date.now() };
      throw Error((plan.misplaced === 1 ? "1 Item dieses Matches liegt" : plan.misplaced + " Items dieses Matches liegen") + " schon an anderer Stelle. Erst „Alle Items entfernen“ klicken, sonst erscheinen sie doppelt. Noch mal klicken fügt trotzdem ein.");
    }
    let free = 0, done = 0, late = 0, first = null;
    const undo = tab.undo(info);
    for (const p of todo) {
      // Kurz hintereinander gekaufte Items erscheinen nacheinander, nie über das Videoende hinaus.
      const length = p.job.hold + (GAP[p.job.anim] || GAP.pop), at = Math.max(p.at, free);
      if (at + length > plan.end) { late++; continue; }
      p.job.at = at;
      try { undo.add(await call("longform", info.projectId, info.seqId, p.job)); }
      catch (e) { throw Error(done + " Items eingefügt, dann Abbruch bei " + p.name + ": " + e.message + (done ? " „Zurück“ nimmt sie wieder heraus." : "")); }
      if (first === null) first = at;
      free = at + length + 0.04; done++;
      status(done + " von " + todo.length + " Items eingefügt …");
    }
    const lost = done ? await undo.show(first + 0.6) : 0;
    status(done + " Items eingefügt." + (lost ? " Achtung: " + lost + " Bilder oder Sounds fehlen in der Timeline." : "") + (missing ? " " + missing + " nicht im Video." : "") + (present ? " " + present + " waren schon da." : "") + (late ? " " + late + " am Videoende ohne Platz." : "") + [...tab.notes].join(""));
  });
  return { render };
}
module.exports = { init, markup, finish };
