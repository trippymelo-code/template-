// Phase 4: Ordnung der Einstellungen (#preferences) und überspringbare Erststart-Einführung.
// Regelmäßige Optionen oben offen, seltene/einmalige unten standardmäßig geschlossen.
// Bestehende Nutzer und gespeicherte Layouts werden respektiert; kein Eingriff in Presets oder Short-Logik.

const ONBOARDING_KEY = "trippy.onboarding.v1";
const PREFS_LAYOUT_KEY = "trippy.focus.preferences.v1";

function node(doc, tag, cls, text = "") {
  const el = doc.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

function readOnboarding(storage) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ONBOARDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && (parsed.status === "done" || parsed.status === "skipped")) {
      return parsed.status;
    }
  } catch (_) {
    /* Ungültiger oder gesperrter Speicher */
  }
  return null;
}

function writeOnboarding(storage, status) {
  if (!storage) return;
  try {
    storage.setItem(ONBOARDING_KEY, JSON.stringify({ status }));
  } catch (_) {
    /* Privater oder gesperrter Speicher */
  }
}

function hasExistingTrippyData(storage) {
  if (!storage) return false;
  try {
    const len = Number(storage.length) || 0;
    for (let i = 0; i < len; i++) {
      const k = storage.key(i);
      if (typeof k === "string" && k.startsWith("trippy.") && k !== ONBOARDING_KEY) {
        return true;
      }
    }
  } catch (_) {
    /* Fallback: direkte Prüfung auf typische Bestandsschlüssel */
  }
  const knownKeys = [
    "trippy.library.v1",
    "trippy.focus.short.v1",
    PREFS_LAYOUT_KEY,
    "trippy.navigation.v1",
    "trippy.memes.v1",
    "trippy.memeFolder",
    "trippy.soundFolder",
    "trippy.assets.folder",
    "trippy.export.presets.v1",
    "trippy.effects.prefs.v1"
  ];
  for (const k of knownKeys) {
    try {
      if (storage.getItem(k) != null) return true;
    } catch (_) {}
  }
  return false;
}

function isFirstStart(storage) {
  if (readOnboarding(storage)) return false;
  return !hasExistingTrippyData(storage);
}

function createOnboardingContent(doc) {
  const wrap = node(doc, "div", "pref-onboarding");
  wrap.id = "prefOnboarding";

  wrap.append(node(doc, "p", "pref-onboarding-lead", "In 3 kurzen Schritten zum ersten Short:"));

  const steps = node(doc, "ol", "pref-steps");
  const items = [
    ["Quelle prüfen", "Standardmäßig wird die aktive Timeline übernommen – alternativ oben Clip oder Datei wählen."],
    ["Ausgabe festlegen", "Bildformat und Auflösung unter „Ausgabe“ bei Bedarf anpassen (Standard: 9:16)."],
    ["Short erzeugen", "Im Tab „Short“ Vorschau & Titel prüfen und „Short aus Timeline erstellen“ klicken."]
  ];
  for (const [title, desc] of items) {
    const li = node(doc, "li");
    const strong = node(doc, "strong", "", title + ": ");
    li.append(strong, doc.createTextNode(desc));
    steps.append(li);
  }
  wrap.append(steps);

  const statusNote = node(doc, "small", "pref-onboarding-status", "");
  statusNote.id = "onboardingStatus";
  statusNote.hidden = true;
  wrap.append(statusNote);

  const actions = node(doc, "div", "pref-onboarding-actions");
  const doneBtn = node(doc, "button", "primary", "Verstanden");
  doneBtn.id = "onboardingDone";
  doneBtn.type = "button";

  const skipBtn = node(doc, "button", "pref-skip", "Überspringen");
  skipBtn.id = "onboardingSkip";
  skipBtn.type = "button";

  actions.append(doneBtn, skipBtn);
  wrap.append(actions);

  return { wrap, doneBtn, skipBtn, statusNote };
}

function mountPreferences(root, mountFn, options = {}) {
  const doc = options.doc || (root && root.ownerDocument) || (typeof document !== "undefined" ? document : null);
  if (!root || !doc || typeof mountFn !== "function") return null;

  let storage = options.storage;
  if (storage === undefined) {
    try {
      storage = (doc.defaultView && doc.defaultView.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
    } catch (_) {
      storage = null;
    }
  }

  const by = (id) => doc.getElementById(id);
  const sourceSettings = by("sourceSettings");
  const history = by("history");
  const hostLatency = by("hostLatency");
  const formatSetting = by("formatSetting");
  const outputSettings = by("outputSettings");
  const presets = by("presets");

  const firstStart = isFirstStart(storage);
  let dismissed = !firstStart;

  const ui = createOnboardingContent(doc);

  // Regelmäßig benötigt: oben, standardmäßig offen (Lane 1 = links / im schmalen Panel oben).
  // Selten & einmalig: unten, standardmäßig geschlossen (Lane 2 = rechts / im schmalen Panel unten).
  // Einführung: bei echtem Erststart oben offen (Lane 0), sonst unten geschlossen (Lane 2).
  const definitions = [];

  if (sourceSettings) {
    definitions.push(["Quelle und Sequenz", 1, [sourceSettings], { closed: false, className: "pref-regular" }]);
  }

  const outputNodes = [formatSetting, outputSettings].filter(Boolean);
  if (outputNodes.length) {
    definitions.push(["Ausgabe", 1, outputNodes, { closed: false, className: "pref-regular" }]);
  }

  if (presets) {
    definitions.push(["Preset-Verwaltung", 2, [presets], { closed: true, className: "pref-rare" }]);
  }

  const diagNodes = [history, hostLatency].filter(Boolean);
  if (diagNodes.length) {
    definitions.push(["Protokoll und Diagnose", 2, diagNodes, { closed: true, className: "pref-rare" }]);
  }

  definitions.push([
    "Erste Schritte",
    firstStart ? 0 : 2,
    [ui.wrap],
    { closed: !firstStart, className: "pref-onboarding-block" }
  ]);

  const board = mountFn(root, definitions);

  function syncUi() {
    ui.wrap.dataset.state = dismissed ? "dismissed" : "active";
    ui.skipBtn.hidden = dismissed;
    ui.doneBtn.textContent = dismissed ? "Schließen" : "Verstanden";
    const status = readOnboarding(storage);
    if (dismissed) {
      ui.statusNote.hidden = false;
      ui.statusNote.textContent =
        status === "skipped"
          ? "Übersprungen – über den Titel jederzeit wieder aufrufbar."
          : "Einführung jederzeit über den Titel auf- und zuklappbar.";
    } else {
      ui.statusNote.hidden = true;
      ui.statusNote.textContent = "";
    }
  }

  function finish(reason) {
    const wasDismissed = dismissed;
    dismissed = true;
    writeOnboarding(storage, reason);
    syncUi();

    const entry = board && board.blocks && board.blocks.get("Erste Schritte");
    if (entry) {
      entry.index = 2;
      entry.defaultClosed = true;
      if (!wasDismissed && board.lanes && board.lanes[2]) {
        board.lanes[2].append(entry.box);
      }
      entry.close(true);
      if (typeof board.save === "function") board.save();
    }
  }

  ui.doneBtn.addEventListener("click", () => {
    if (dismissed) {
      const entry = board && board.blocks && board.blocks.get("Erste Schritte");
      if (entry) {
        entry.close(true);
        if (typeof board.save === "function") board.save();
      }
      return;
    }
    finish("done");
  });

  ui.skipBtn.addEventListener("click", () => finish("skipped"));

  syncUi();

  return {
    board,
    isFirstStart: () => firstStart,
    isDismissed: () => dismissed,
    finish
  };
}

module.exports = {
  ONBOARDING_KEY,
  PREFS_LAYOUT_KEY,
  readOnboarding,
  writeOnboarding,
  hasExistingTrippyData,
  isFirstStart,
  mountPreferences
};
