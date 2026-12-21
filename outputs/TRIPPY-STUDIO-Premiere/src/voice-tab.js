// 0.2.31: Effekte → Stimme (Reverb, Demon Voice, Slow Pitch).
const { call, disk, path } = require("./bridge");
const voice = require("./core/voice");

function init(root, status, run) {
  const make = (tag, parent, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    parent.appendChild(n);
    return n;
  };
  const prefs = voice.read(), section = make("section", root, null, "effects-section");
  section.dataset.section = "voice";
  make("h2", section, "Stimme");
  make("p", section, "Wirkt ab dem Abspielkopf auf die Stimme (A2). Der erste Effekt legt eine Kopie deines Shorts an, das Original bleibt erhalten. Bild und Länge ändern sich nicht.", "time-note");
  const targetRow = make("label", section, null, "effects-inline-field");
  make("span", targetRow, "Tonspur");
  const target = make("select", targetRow);
  target.id = "voiceTarget";
  targetRow.hidden = true;
  const cards = make("div", section, null, "zoom-cards");

  let lastSequence;
  function showTargets(tracks, sequence) {
    const old = lastSequence === sequence ? target.value : "";
    lastSequence = sequence;
    targetRow.hidden = tracks.some((t) => t.role === "Stimme");
    target.textContent = "";
    target.add(new Option("Bitte wählen …", ""));
    for (const t of tracks) target.add(new Option("A" + (t.index + 1) + (t.role ? " · " + t.role : " · gesamter Ton"), String(t.index)));
    target.value = tracks.some((t) => String(t.index) === old) ? old : "";
  }
  async function context() {
    const info = await call("playhead");
    if (!info.isShort) throw Error("Zuerst eine SHORT_-Timeline in Premiere öffnen.");
    const state = await call("voiceInfo", info.projectId, info.seqId);
    showTargets(state.tracks, JSON.stringify([info.projectId, info.seqId]));
    return { info, ...state };
  }
  const seconds = (n) => n.toFixed(2).replace(".", ",") + " s";

  for (const eff of voice.EFFECTS) {
    const card = make("div", cards, null, "zoom-card");
    card.dataset.effect = eff.id;
    card.style.setProperty("--eff-accent", eff.color);
    const head = make("div", card, null, "zoom-card-head"), title = make("div", head, null, "zoom-card-title");
    make("strong", title, eff.name);
    title.title = eff.description;
    make("span", head, "Stimme", "track-badge");
    const body = make("div", card, null, "zoom-card-body"), controls = make("div", body, null, "zoom-controls"), inputs = {};
    const values = () => Object.fromEntries(Object.entries(inputs).map(([k, n]) => [k, n.value]));
    const store = () => { try { prefs[eff.id] = voice.clean(eff.id, values()); voice.save(prefs); } catch (_) {} };
    for (const f of eff.fields) {
      const row = make("div", controls, null, "zoom-param-row");
      make("span", row, f.label, "zoom-param-label");
      const wrap = make("span", row, null, "zoom-num-wrap"), num = make("input", wrap, null, "zoom-num");
      make("span", wrap, f.unit, "zoom-unit");
      const range = make("input", row, null, "zoom-slider");
      num.type = "number";
      range.type = "range";
      for (const n of [num, range]) {
        n.min = f.min; n.max = f.max; n.step = f.step;
        n.value = String(prefs[eff.id][f.key]);
        n.setAttribute("aria-label", eff.name + " " + f.label + (n === range ? " Regler" : ""));
      }
      num.dataset.param = f.key;
      inputs[f.key] = num;
      num.oninput = () => { range.value = num.value; store(); };
      range.oninput = () => { num.value = range.value; store(); };
    }
    if (eff.curve) {
      const row = make("div", controls, null, "zoom-param-row");
      make("span", row, "Verlauf", "zoom-param-label");
      const sel = make("select", row, null, "zoom-ease-select");
      sel.setAttribute("aria-label", eff.name + " Verlauf");
      sel.add(new Option("Gleichmäßig", "even"));
      sel.add(new Option("Am Ende stärker", "late"));
      sel.value = prefs[eff.id].curve;
      sel.onchange = store;
      inputs.curve = sel;
    }
    const actions = make("div", body, null, "zoom-actions");
    const add = make("button", actions, "Einfügen", "zoom-apply"), remove = make("button", actions, "Entfernen", "small");
    add.type = remove.type = "button";
    add.dataset.voiceAdd = remove.dataset.voiceRemove = eff.id;
    add.onclick = () => run(async () => {
      const { info, tracks } = await context();
      const job = voice.plan(eff.id, values(), info.playhead, tracks, target.value);
      store();
      const r = await call("voiceApply", info.projectId, info.seqId, job);
      status(eff.name + " eingefügt: " + r.trackLabel + ", " + seconds(r.start) + " bis " + seconds(r.end) +
        (r.shortened ? " (am Clipende gekürzt)" : "") + ". " + (r.note || ""));
    });
    remove.onclick = () => run(async () => {
      const { info } = await context();
      const r = await call("voiceRemove", info.projectId, info.seqId, { effect: eff.id, at: info.playhead });
      status(eff.name + " entfernt: " + r.trackLabel + ", " + seconds(r.start) + " bis " + seconds(r.end) + ".");
    });
  }

  const check = make("details", section);
  make("summary", check, "Live-Prüfung (nur Testkopie)");
  make("p", check, "Prüft in einem Projekt mit „Testkopie“ im Namen, welche Regler Premiere freigibt. Das Ergebnis liegt danach als Datei neben dem Projekt.", "time-note");
  const probe = make("button", check, "Effekte prüfen", "small");
  probe.type = "button";
  probe.id = "voiceProbe";
  probe.onclick = () => run(async () => {
    const { info, tracks } = await context(), project = await call("project");
    const track = (tracks.find((t) => t.role === "Stimme") || tracks[0])?.index;
    if (track === undefined) throw Error("Der Short enthält keinen Ton.");
    const report = await call("voiceProbe", info.projectId, info.seqId, { track });
    const file = path.join(path.dirname(project.projectPath), "Stimmprobe_" + new Date().toISOString().replace(/[-:.]/g, "") + ".json");
    disk.writeFileSync(file, JSON.stringify(report, null, 2));
    const failed = report.effects.filter((e) => e.error).map((e) => e.effect + ": " + e.error);
    status(failed.length ? "Prüfung mit Fehlern. " + failed.join(" ") + " Bericht: " + file : "Prüfung gespeichert: " + file, !!failed.length);
  });
}
module.exports = { init };
