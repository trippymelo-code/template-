// Phase 4: Einstellungen (#preferences) – Ordnung, Klappen über Titel, Erststart-Einführung & Bestandsschutz.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const panelDir = path.join(__dirname, "../panel");
const html = fs.readFileSync(path.join(panelDir, "index.html"), "utf8");
const wsPath = require.resolve("../src/workspace");
const prefPath = require.resolve("../src/preferences");

const GLOBALS = ["window", "document", "localStorage", "requestAnimationFrame", "cancelAnimationFrame", "ResizeObserver", "MutationObserver"];

function setup(t, initialStorage = {}) {
  const dom = new JSDOM(html, { url: "https://preview.invalid" });
  const w = dom.window;
  const d = w.document;
  const old = {};
  for (const k of GLOBALS) old[k] = global[k];
  Object.assign(global, {
    window: w,
    document: d,
    localStorage: w.localStorage,
    requestAnimationFrame: (f) => setTimeout(f, 0),
    cancelAnimationFrame: clearTimeout,
    ResizeObserver: undefined,
    MutationObserver: w.MutationObserver
  });
  t.after(() => {
    for (const k of GLOBALS) global[k] = old[k];
    w.close();
  });

  for (const [k, v] of Object.entries(initialStorage)) {
    w.localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  }

  delete require.cache[prefPath];
  delete require.cache[wsPath];
  const ws = require(wsPath);
  const prefs = require(prefPath);
  const root = d.getElementById("preferences");
  const ctrl = prefs.mountPreferences(root, ws.mount);

  const q = (s) => d.querySelector(s);
  const block = (name) => root.querySelector(`[data-dock="${name}"]`);
  const savedLayout = () => JSON.parse(w.localStorage.getItem(prefs.PREFS_LAYOUT_KEY));
  return { w, d, root, ws, prefs, ctrl, q, block, savedLayout };
}

test("Preferences Phase 4: Echter Erststart zeigt Einführung oben, regelmäßige offen, seltene unten geschlossen", (t) => {
  const { root, ctrl, block } = setup(t);
  assert.equal(ctrl.isFirstStart(), true);

  const intro = block("Erste Schritte");
  const source = block("Quelle und Sequenz");
  const output = block("Ausgabe");
  const presets = block("Preset-Verwaltung");
  const diag = block("Protokoll und Diagnose");

  assert.ok(intro && intro.parentElement.classList.contains("top"));
  assert.equal(intro.classList.contains("shut"), false);
  assert.equal(intro.querySelector(".dockBody").hidden, false);

  assert.ok(source.parentElement.classList.contains("left"));
  assert.equal(source.classList.contains("shut"), false);
  assert.ok(output.parentElement.classList.contains("left"));
  assert.equal(output.classList.contains("shut"), false);

  assert.ok(presets.parentElement.classList.contains("right"));
  assert.equal(presets.classList.contains("shut"), true);
  assert.equal(presets.querySelector(".dockBody").hidden, true);

  assert.ok(diag.parentElement.classList.contains("right"));
  assert.equal(diag.classList.contains("shut"), true);
  assert.equal(diag.querySelector(".dockBody").hidden, true);

  for (const id of [
    "sourceSettings", "timeline", "capture", "browseClip", "shortForm",
    "loadShort", "formatSetting", "aspect", "outputSettings", "presets",
    "history", "hostLatency", "hostTimes"
  ]) {
    assert.ok(root.querySelector("#" + id), "ID erhalten: #" + id);
  }
});

test("Preferences Phase 4: Einführung abschließen oder überspringen legt sie unten geschlossen ab und bleibt aufrufbar", (t) => {
  const first = setup(t);
  first.root.querySelector("#onboardingSkip").click();

  const intro = first.block("Erste Schritte");
  assert.ok(intro.parentElement.classList.contains("right"));
  assert.equal(intro.classList.contains("shut"), true);
  assert.equal(intro.querySelector(".dockBody").hidden, true);
  assert.deepEqual(JSON.parse(first.w.localStorage.getItem(first.prefs.ONBOARDING_KEY)), { status: "skipped" });

  // Neustart mit gespeichertem Zustand: Einführung bleibt unten geschlossen.
  const storageSnapshot = {};
  for (let i = 0; i < first.w.localStorage.length; i++) {
    const k = first.w.localStorage.key(i);
    storageSnapshot[k] = first.w.localStorage.getItem(k);
  }

  const second = setup(t, storageSnapshot);
  assert.equal(second.ctrl.isFirstStart(), false);
  const intro2 = second.block("Erste Schritte");
  assert.ok(intro2.parentElement.classList.contains("right"));
  assert.equal(intro2.classList.contains("shut"), true);

  // Wieder aufrufbar per Klick auf den Titel im Normalmodus.
  intro2.querySelector(".dockGrip").click();
  assert.equal(intro2.classList.contains("shut"), false);
  assert.equal(intro2.querySelector(".dockBody").hidden, false);
  assert.equal(second.root.querySelector("#onboardingSkip").hidden, true);
  assert.equal(second.root.querySelector("#onboardingDone").textContent, "Schließen");

  // Über „Schließen“ wieder einklappen.
  second.root.querySelector("#onboardingDone").click();
  assert.equal(intro2.classList.contains("shut"), true);
});

test("Preferences Phase 4: Bestehende Nutzer werden nicht gestört und Nutzerdaten bleiben unberührt", (t) => {
  const libRaw = JSON.stringify({ version: 1, last: { layout: "Classic" }, entries: [{ name: "MeinPreset" }], profiles: [] });
  const { w, ctrl, block } = setup(t, { "trippy.library.v1": libRaw });

  assert.equal(ctrl.isFirstStart(), false);
  assert.equal(w.localStorage.getItem("trippy.library.v1"), libRaw);

  const intro = block("Erste Schritte");
  assert.ok(intro.parentElement.classList.contains("right"));
  assert.equal(intro.classList.contains("shut"), true);
  assert.equal(block("Quelle und Sequenz").classList.contains("shut"), false);
  assert.equal(block("Ausgabe").classList.contains("shut"), false);
  assert.equal(block("Preset-Verwaltung").classList.contains("shut"), true);
  assert.equal(block("Protokoll und Diagnose").classList.contains("shut"), true);
});

test("Preferences Phase 4: Bestehendes gespeichertes Layout wird respektiert", (t) => {
  const saved = {
    ratio: 42,
    layout: [
      [],
      [{ name: "Preset-Verwaltung", closed: false, height: 310 }],
      [
        { name: "Quelle und Sequenz", closed: true, height: null },
        { name: "Ausgabe", closed: false, height: 260 }
      ]
    ]
  };
  const { root, block } = setup(t, { "trippy.focus.preferences.v1": saved });

  const presets = block("Preset-Verwaltung");
  const source = block("Quelle und Sequenz");
  const output = block("Ausgabe");
  const diag = block("Protokoll und Diagnose");
  const intro = block("Erste Schritte");

  assert.ok(presets.parentElement.classList.contains("left"));
  assert.equal(presets.classList.contains("shut"), false);
  assert.equal(presets.style.height, "310px");

  assert.ok(source.parentElement.classList.contains("right"));
  assert.equal(source.classList.contains("shut"), true);

  assert.ok(output.parentElement.classList.contains("right"));
  assert.equal(output.style.height, "260px");

  // Neue Bereiche landen geschlossen unten ohne das gespeicherte Layout zu überschreiben.
  assert.ok(diag.parentElement.classList.contains("right"));
  assert.equal(diag.classList.contains("shut"), true);
  assert.ok(intro.parentElement.classList.contains("right"));
  assert.equal(intro.classList.contains("shut"), true);
  assert.equal(root.querySelector(".dockBoard").style.getPropertyValue("--first"), "42fr");
});

test("Preferences Phase 4: Auf-/Zuklappen über Titel im Normalmodus merkt Zustand, Bearbeitungsmodus klappt Titel nicht", (t) => {
  const first = setup(t, { "trippy.library.v1": '{"version":1,"entries":[],"profiles":[]}' });
  const presets = first.block("Preset-Verwaltung");
  const grip = presets.querySelector(".dockGrip");

  assert.equal(presets.classList.contains("shut"), true);
  assert.equal(grip.getAttribute("aria-expanded"), "false");

  // Normalmodus: Klick auf Titel öffnet und speichert.
  grip.click();
  assert.equal(presets.classList.contains("shut"), false);
  assert.equal(grip.getAttribute("aria-expanded"), "true");
  const saved = first.savedLayout();
  const savedEntry = saved.layout[2].find((e) => e.name === "Preset-Verwaltung");
  assert.equal(savedEntry.closed, false);

  // Bearbeitungsmodus: Klick auf Titel klappt NICHT um (Ziehen hat Vorrang).
  first.q("#layoutEdit").click();
  assert.equal(first.ws.layoutEditing(), true);
  grip.click();
  assert.equal(presets.classList.contains("shut"), false);

  // Nach Neustart bleibt der über den Titel geöffnete Zustand erhalten.
  const second = setup(t, {
    "trippy.library.v1": '{"version":1,"entries":[],"profiles":[]}',
    "trippy.focus.preferences.v1": first.w.localStorage.getItem(first.prefs.PREFS_LAYOUT_KEY)
  });
  assert.equal(second.block("Preset-Verwaltung").classList.contains("shut"), false);

  // UI zurücksetzen stellt Standardordnung (regelmäßige offen, seltene geschlossen) wieder her.
  second.root.querySelector(".dockReset").click();
  assert.equal(second.block("Quelle und Sequenz").classList.contains("shut"), false);
  assert.equal(second.block("Ausgabe").classList.contains("shut"), false);
  assert.equal(second.block("Preset-Verwaltung").classList.contains("shut"), true);
  assert.equal(second.block("Protokoll und Diagnose").classList.contains("shut"), true);
  assert.equal(second.block("Erste Schritte").classList.contains("shut"), true);
});
