// Match-Import: Item-Käufe eines Matches laden (deadlock-api.com) und zeitgenau einfügen. Gesendet wird nur die Match-ID.
const { call, mediaURL } = require("./bridge");
const { load } = require("./longform-api");
const { runPython } = require("./longform-python");
const CACHE = "trippy.longform.gamedata.v1";
const HISTORY = "trippy.longform.matches.v1", KEEP = 5;
const ACCOUNT = "trippy.longform.account";
const GAP = 0.36; // Ein- und Ausblendung eines Items im Host (2 × 0,18 s)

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
        <small id="lMatchHint"></small>
        <button class="primary" id="lMatchInsert">Ausgewählte Items einfügen</button></div>`;
const HINT = "Abspielkopf auf eine Stelle mit sichtbarer Spieluhr stellen, dann die Zeit eintippen. Die Liste zeigt danach, wo jedes Item im Video landet.";

// Item- und Heldennamen nur neu laden, wenn das Match unbekannte Einträge enthält (neuer Patch).
async function gameData(match) {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(CACHE)); } catch (_) {}
  const known = data && match.players.every((p) => data.heroes[p.hero_id] && p.items.every((x) => data.items[x.item_id] || data.other.includes(x.item_id)));
  if (known) return data;
  const [upgrades, heroes] = await Promise.all([load("assets/items/by-type/upgrade"), load("assets/heroes")]);
  data = { items: {}, heroes: {}, other: [] };
  for (const i of upgrades) data.items[i.id] = { token: i.class_name, name: i.name, tier: i.item_tier || 0 };
  for (const h of heroes) data.heroes[h.id] = h.name;
  // Fähigkeiten merken, damit sie beim nächsten Match nicht als unbekannt gelten.
  data.other = [...new Set(match.players.flatMap((p) => p.items.map((x) => x.item_id)).filter((x) => !data.items[x]))];
  try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch (_) {}
  return data;
}
// Steam legt Matches lokal ab, sobald sie im Spiel geöffnet wurden. Das zählt nicht gegen das Limit des Dienstes.
async function local(script, id) {
  try { const found = JSON.parse(await runPython([script(), id], 20000)); return found.missing ? null : found; }
  catch (_) { return null; }
}
// Geladene Matches mit den nötigen Feldern merken: erneutes Öffnen braucht keinen Abruf mehr.
function history() {
  try { const list = JSON.parse(localStorage.getItem(HISTORY)); return Array.isArray(list) ? list.filter((m) => m && m.id && m.info && Array.isArray(m.info.players)) : []; }
  catch (_) { return []; }
}
function remember(id, info, hero) {
  const old = history(), before = old.find((m) => m.id === id);
  const slim = { match_id: Number(id), match_pauses: (info.match_pauses || []).map(() => ({})), players: info.players.map((p) => ({
    account_id: p.account_id, hero_id: p.hero_id, team: p.team, kills: p.kills, deaths: p.deaths, assists: p.assists,
    items: p.items.map((x) => ({ game_time_s: x.game_time_s, item_id: x.item_id })) })) };
  const list = [{ id, at: Date.now(), hero: hero || (before && before.hero) || "", info: slim }, ...old.filter((m) => m.id !== id)].slice(0, KEEP);
  try { localStorage.setItem(HISTORY, JSON.stringify(list)); } catch (_) {}
}
const TIP = "Öffne das Match in Deadlock in deiner Match-Historie und klick dann noch mal auf „Laden“.";
function clock(text) {
  const m = /^\s*(\d{1,3})[:.](\d{2})\s*$/.exec(text);
  if (!m || Number(m[2]) > 59) throw Error("Spieluhr als Minuten:Sekunden eingeben, z. B. 5:00.");
  return Number(m[1]) * 60 + Number(m[2]);
}
const time = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

function init($, status, run, tab) {
  let match = null, data = null, buys = [], shown = null, anchor = null, pending = null, checks = 0;

  function count() { $("MatchCount").textContent = buys.filter((b) => b.on && b.file).length + " von " + buys.length + " gewählt"; }
  function places() {
    for (const b of buys) b.out.textContent = b.at === undefined ? "" : b.at === null ? "nicht im Video" : "→ " + time(b.at);
  }
  // Zeigt vor dem Einfügen, wo jedes Item landet. Die Timeline bleibt unverändert.
  async function check() {
    const list = buys, own = anchor, turn = ++checks;
    if (!own || !list.length) return;
    const plan = await call("longformPlan", own.projectId, own.seqId, { clock: own.clock, pos: own.pos, items: list.map((b) => ({ time: b.time, file: "" })) });
    if (turn !== checks) return;
    list.forEach((b, i) => { b.at = plan.items[i].at; }); places();
  }
  const forget = (text) => { anchor = null; checks++; for (const b of buys) b.at = undefined; places(); $("MatchHint").textContent = text; };
  // Uhrzeit und Abspielkopf gehören zusammen: beides wird beim Eintippen festgehalten.
  async function capture() {
    const text = $("MatchClock").value, at = clock(text), info = await tab.sequence();
    anchor = { projectId: info.projectId, seqId: info.seqId, pos: info.playhead, clock: at, text };
    $("MatchHint").textContent = "Spieluhr " + time(at) + " gehört zu " + time(info.playhead) + " im Video. Du kannst den Abspielkopf jetzt frei bewegen.";
    try { await check(); } catch (e) { forget(e.message); throw e; }
  }
  $("MatchHint").textContent = HINT;
  $("MatchClock").onchange = () => {
    if (!$("MatchClock").value.trim()) { forget(HINT); return; }
    pending = capture().catch((e) => { forget(e.message); });
  };
  $("MatchAnchor").onclick = () => run(async () => { await pending; await capture(); status("Stelle übernommen."); });
  function present(b) {
    shown = b;
    for (const x of buys) x.button.setAttribute("aria-pressed", String(x === b));
    if (b) tab.show(b);
  }
  function render() {
    if (!match) return;
    const player = match.players.find((p) => String(p.account_id) === $("MatchPlayer").value);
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
  $("MatchPlayer").onchange = () => { localStorage.setItem(ACCOUNT, $("MatchPlayer").value); render(); remember(String(match.match_id), match, mark()); recent(); };

  // Reihenfolge: lokaler Steam-Zwischenspeicher, gespeicherte Matches des Dienstes, Steam-Abfrage (2 pro Stunde) nur nach Bestätigung.
  let asked = "";
  const typed = () => ($("MatchId").value.match(/\d{5,}/g) || []).pop();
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
    const kept = history().find((m) => m.id === id);
    let raw = kept ? { match_info: kept.info } : await local(tab.script, id);
    const offline = !!raw;
    try { raw = raw || await load("matches/" + id + "/metadata" + (steam ? "" : "?disable_steam=true")); }
    catch (e) {
      if (steam || !e.missing) throw Error(e.message + " " + TIP);
      asked = id; $("MatchAsk").hidden = false;
      $("MatchAskText").textContent = "Match " + id + " ist noch nicht gespeichert. Bitte die ID prüfen. Am besten: " + TIP + " Sonst über den Dienst, dort sind nur 2 Abfragen pro Stunde möglich.";
      status("Match " + id + " ist noch nicht gespeichert. Hinweis unter „Items aus Match“ beachten.");
      return;
    }
    const info = raw.match_info || raw;
    if (!Array.isArray(info.players) || !info.players.length) throw Error("Das Match enthält keine Spielerdaten.");
    data = await gameData(info); match = info; match.match_id = id;
    $("MatchPlayer").replaceChildren(...info.players.map((p) => new Option(
      (data.heroes[p.hero_id] || "Held " + p.hero_id) + " · " + p.kills + "/" + p.deaths + "/" + p.assists + " · Team " + (p.team + 1), p.account_id)));
    const mine = localStorage.getItem(ACCOUNT), found = info.players.some((p) => String(p.account_id) === mine);
    if (found) $("MatchPlayer").value = mine;
    $("MatchBox").hidden = $("MatchEnd").hidden = false; render();
    remember(id, info, mark()); recent();
    status((offline ? "Match von deinem PC geladen. " : "Match geladen. ") + (found ? "Dein Spieler ist ausgewählt." : "Deinen Helden wählen.") +
      ((info.match_pauses || []).length ? " Achtung: Das Match hatte Pausen, Zeiten danach prüfen." : ""));
  });

  $("MatchHistory").onchange = () => { const id = $("MatchHistory").value; if (id) { $("MatchId").value = id; fetchMatch(false); } };
  recent();
  $("MatchLoad").onclick = () => fetchMatch(false);
  $("MatchSteam").onclick = () => fetchMatch(true);

  $("MatchInsert").onclick = () => run(async () => {
    await pending;
    if (!anchor || anchor.text !== $("MatchClock").value) await capture();
    const chosen = buys.filter((b) => b.on && b.file);
    if (!chosen.length) throw Error("Keine Items ausgewählt.");
    const info = await tab.sequence(), jobs = [];
    if (info.seqId !== anchor.seqId) throw Error("Die Spieluhr gehört zu einer anderen Sequenz. „Stelle neu übernehmen“ klicken.");
    for (const b of chosen) jobs.push(await tab.job(b));
    const plan = await call("longformPlan", info.projectId, info.seqId, { clock: anchor.clock, pos: anchor.pos, items: chosen.map((b, i) => ({ time: b.time, file: jobs[i].file })) });
    const todo = plan.items.map((p, i) => ({ ...p, job: jobs[i], name: chosen[i].name })).filter((p) => p.at !== null && !p.present).sort((a, b) => a.at - b.at);
    const missing = plan.items.filter((p) => p.at === null).length, present = plan.items.filter((p) => p.present).length;
    let free = 0, done = 0, late = 0, first = null;
    const undo = tab.undo(info);
    for (const p of todo) {
      // Kurz hintereinander gekaufte Items erscheinen nacheinander, nie über das Videoende hinaus.
      const length = p.job.hold + GAP, at = Math.max(p.at, free);
      if (at + length > plan.end) { late++; continue; }
      p.job.at = at;
      try { undo.add(await call("longform", info.projectId, info.seqId, p.job)); }
      catch (e) { throw Error(done + " Items eingefügt, dann Abbruch bei " + p.name + ": " + e.message + (done ? " „Zurück“ nimmt sie wieder heraus." : "")); }
      if (first === null) first = at;
      free = at + length + 0.04; done++;
      status(done + " von " + todo.length + " Items eingefügt …");
    }
    const lost = done ? await undo.show(first + 0.6) : 0;
    status(done + " Items eingefügt." + (lost ? " Achtung: " + lost + " Bilder oder Sounds fehlen in der Timeline." : "") + (missing ? " " + missing + " nicht im Video." : "") + (present ? " " + present + " waren schon da." : "") + (late ? " " + late + " am Videoende ohne Platz." : ""));
  });
  return { render };
}
module.exports = { init, markup, finish };
