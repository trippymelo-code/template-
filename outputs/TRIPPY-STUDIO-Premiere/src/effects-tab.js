// 0.2.0: Eigenständiges UI-Modul für den Tab „Effekte“ (Zoom-Bibliothek).
// 0.2.2: Gemeinsame Effekt-Bibliothek: Abschnitt „Zoom“ und Abschnitt „Effekte“ (Shake, Pop, Flash), eine Liste.
const { call, disk, path } = require("./bridge");
const { tga } = require("./core/artwork");
const update = require("./update");
const model = require("./core/model");
const zoom = require("./core/zoom");
const speed = require("./core/speed");
const studioPaths = require("./studio-paths");

function createEl(tag, parent, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (cls) node.className = cls;
  if (parent) parent.appendChild(node);
  return node;
}

const SVG_NS = "http://www.w3.org/2000/svg";

// 0.2.3: Eigenes visuelles UI-Element (Mini-Kurve / Symbol) je Effekt zur schnellen Zuordnung.
const EFFECT_VISUALS = {
  "punch-in": {
    color: "#a855f7",
    paths: [
      { d: "M2 18 H9 V5 H25 V18 H32", stroke: true, width: 2 },
    ],
    dots: [[9, 5], [25, 5]],
  },
  "smooth-zoom": {
    color: "#60a5fa",
    paths: [
      { d: "M2 18 C7 18 8 5 13 5 H21 C26 5 27 18 32 18", stroke: true, width: 2 },
    ],
    dots: [[13, 5], [21, 5]],
  },
  "reaction-zoom": {
    color: "#34d399",
    paths: [
      { d: "M2 18 C5 18 6 5 9 5 H25 C28 5 29 18 32 18", stroke: true, width: 2 },
      { d: "M17 9.5 A2.5 2.5 0 1 0 17 14.5 A2.5 2.5 0 1 0 17 9.5", stroke: true, width: 1.4 },
    ],
    dots: [[17, 12]],
  },
  shake: {
    color: "#c7a6ff",
    paths: [
      { d: "M2 12 L6 4 L10 19 L14 6 L18 17 L22 9 L26 14 L30 11 L32 12", stroke: true, width: 1.8 },
    ],
    dots: [],
  },
  pop: {
    color: "#f472b6",
    paths: [
      { d: "M2 15 C6 15 8 4 13 4 C18 4 19 19 24 19 C27 19 29 15 32 15", stroke: true, width: 2 },
    ],
    dots: [[13, 4], [24, 19]],
  },
  "flash-pulse": {
    color: "#f48aca",
    paths: [{ d: "M2 18 L5 4 L9 18 H13 L16 4 L20 18 H24 L27 4 L32 18", stroke: true, width: 2 }],
    dots: [[5,4],[16,4],[27,4]],
  },
  flash: {
    color: "#fde047",
    paths: [
      { d: "M2 18 L8 4 L32 18 Z", fill: true, opacity: 0.25 },
      { d: "M2 18 L8 4 L32 18", stroke: true, width: 2 },
    ],
    dots: [[8, 4]],
  },
  "speed-up": {
    color: "#38bdf8",
    paths: [
      { d: "M6 5 L15 11 L6 17", stroke: true, width: 2 },
      { d: "M17 5 L26 11 L17 17", stroke: true, width: 2 },
    ],
    dots: [[29, 11]],
  },
  rewind: {
    color: "#fb923c",
    paths: [
      { d: "M16 5 L7 11 L16 17", stroke: true, width: 2 },
      { d: "M27 5 L18 11 L27 17", stroke: true, width: 2 },
    ],
    dots: [[4, 11]],
  },
};

function createEffectGlyph(parent, eff) {
  const spec = EFFECT_VISUALS[eff.id] || EFFECT_VISUALS["punch-in"];
  const wrap = createEl("span", parent, null, "effect-glyph");
  wrap.dataset.glyph = eff.id;
  wrap.title = eff.description || eff.name;
  wrap.setAttribute("aria-hidden", "true");

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 34 22");
  svg.setAttribute("width", "34");
  svg.setAttribute("height", "22");
  svg.setAttribute("focusable", "false");

  const baseLine = document.createElementNS(SVG_NS, "line");
  baseLine.setAttribute("x1", "2");
  baseLine.setAttribute("y1", "18");
  baseLine.setAttribute("x2", "32");
  baseLine.setAttribute("y2", "18");
  baseLine.setAttribute("stroke", "currentColor");
  baseLine.setAttribute("stroke-opacity", "0.22");
  baseLine.setAttribute("stroke-width", "1");
  svg.appendChild(baseLine);

  for (const p of spec.paths) {
    const pathEl = document.createElementNS(SVG_NS, "path");
    pathEl.setAttribute("d", p.d);
    if (p.fill) {
      pathEl.setAttribute("fill", "currentColor");
      pathEl.setAttribute("fill-opacity", String(p.opacity || 0.25));
      pathEl.setAttribute("stroke", "none");
    } else {
      pathEl.setAttribute("fill", "none");
      pathEl.setAttribute("stroke", "currentColor");
      pathEl.setAttribute("stroke-width", String(p.width || 2));
      pathEl.setAttribute("stroke-linecap", "round");
      pathEl.setAttribute("stroke-linejoin", "round");
    }
    svg.appendChild(pathEl);
  }

  for (const [cx, cy] of spec.dots) {
    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(cy));
    dot.setAttribute("r", "1.8");
    dot.setAttribute("fill", "currentColor");
    svg.appendChild(dot);
  }

  wrap.appendChild(svg);
  return wrap;
}

const FLASH_TRACK = 11;
// Weißes Vollbild in Sequenzgröße, einmal je Größe im Medienordner des Shorts.
function flashImage(dir, w, h) {
  const file = path.join(dir, `Flash_${w}x${h}.tga`);
  if (!disk.existsSync(file)) disk.writeFileSync(file, tga(w, h, () => [255, 255, 255, 255]).bytes);
  return file;
}

function initEffectsTab({ root, status, run }) {
  if (!root) return { onShow() {}, refresh() {} };

  let current = null;
  let prefs = zoom.readPrefs();
  let targetPrefs = zoom.readTargetPrefs();
  let timePrefs = speed.readTimePrefs();

  const bar = createEl("div", root, null, "effects-bar");
  const contextText = createEl("span", bar, "Noch nicht abgefragt", "effects-context");
  contextText.id = "effectsContext";
  const refreshBtn = createEl("button", bar, "Aktualisieren", "small");
  refreshBtn.id = "effectsRefresh";
  refreshBtn.type = "button";

  // 0.2.20: Ziel-Ebene, Ankerpunkt und „Gameplay bleibt gleich groß“
  const targetBar = createEl("div", root, null, "effects-target-bar");
  const targetWrap = createEl("label", targetBar, null, "effects-inline-field");
  createEl("span", targetWrap, "Ziel-Ebene");
  const targetSel = createEl("select", targetWrap);
  targetSel.id = "effectTarget";
  targetSel.setAttribute("aria-label", "Ziel-Ebene für Effekte");
  for (const [val, txt] of [
    ["auto", "Standard (je Effekt)"],
    ["game", "Gameplay"],
    ["face", "Kamera"],
    ["overlay", "Overlay"],
    ["all", "Ganzer Clip"],
  ]) {
    targetSel.add(new Option(txt, val));
  }
  targetSel.value = targetPrefs.target;

  const anchorWrap = createEl("label", targetBar, null, "effects-inline-field");
  createEl("span", anchorWrap, "Ankerpunkt");
  const anchorSel = createEl("select", anchorWrap);
  anchorSel.id = "effectAnchor";
  anchorSel.setAttribute("aria-label", "Ankerpunkt für Zoom");
  for (const [val, txt] of [
    ["auto", "Auto"],
    ["center", "Bildmitte"],
    ["facecam", "Facecam"],
  ]) {
    anchorSel.add(new Option(txt, val));
  }
  anchorSel.value = targetPrefs.anchor;

  const keepWrap = createEl("label", targetBar, null, "check effects-keep-game");
  const keepGameCheck = createEl("input", keepWrap);
  keepGameCheck.type = "checkbox";
  keepGameCheck.id = "effectKeepGameplay";
  keepGameCheck.checked = !!targetPrefs.keepGameplay;
  keepWrap.appendChild(document.createTextNode(" Gameplay bleibt gleich groß"));

  const badges = new Map();
  function badgeLabelFor(eff) {
    if (eff.role === "flash") return "V12 (Flash)";
    const t = current && current.tracks;
    const gameNum = t ? (t[5] && t[5].clip ? 6 : t[2] && t[2].clip ? 3 : 6) : 6;
    const faceNum = t ? (t[1] && t[1].clip ? 2 : t[2] && t[2].clip && gameNum !== 3 ? 3 : 2) : 2;
    const ovNum = 4;
    if (eff.role === "face") return "V" + faceNum + " (Facecam)";
    const mode = targetPrefs.target;
    if (mode === "all") {
      const parts = [];
      if (!targetPrefs.keepGameplay) parts.push("V" + gameNum);
      parts.push("V" + faceNum, "V" + ovNum);
      return parts.join(" + ");
    }
    if (mode === "game") return targetPrefs.keepGameplay ? "V" + gameNum + " (gesperrt)" : "V" + gameNum + " (Gameplay)";
    if (mode === "face") return "V" + faceNum + " (Kamera)";
    if (mode === "overlay") return "V" + ovNum + " (Overlay)";
    return "V" + gameNum + " (Gameplay)";
  }
  function updateTrackBadges() {
    for (const eff of zoom.EFFECTS) {
      const el = badges.get(eff.id);
      if (el) el.textContent = badgeLabelFor(eff);
    }
  }
  const persistTarget = () => {
    targetPrefs = {
      target: targetSel.value,
      keepGameplay: !!keepGameCheck.checked,
      anchor: anchorSel.value,
    };
    zoom.saveTargetPrefs(targetPrefs);
    updateTrackBadges();
  };
  targetSel.addEventListener("change", persistTarget);
  anchorSel.addEventListener("change", persistTarget);
  keepGameCheck.addEventListener("change", persistTarget);

  // Modulare Abschnittsstruktur: später kommen hier weitere Abschnitte (SFX, Memes) hinzu.
  const sectionsHost = createEl("div", root, null, "effects-sections");

  const inputs = new Map();
  const confirmTimers = new Map();
  const groups = [
    { id: "zoom", title: "Zoom" },
    { id: "effect", title: "Effekte" },
    { id: "time", title: "Zeit-Effekte" },
  ];
  const cardHosts = {};
  for (const grp of groups) {
    const section = createEl("section", sectionsHost, null, "effects-section");
    section.dataset.section = grp.id;
    createEl("h2", section, grp.title);
    cardHosts[grp.id] = createEl("div", section, null, "zoom-cards");
  }
  // 0.2.28: Zeit-Effekte arbeiten halbautomatisch auf einer Sequenzkopie.
  const timeHint = createEl("p", cardHosts.time.parentElement, "Legt eine Kopie deiner Sequenz an, das Original bleibt erhalten. Das Panel schneidet und markiert die Clips; das Tempo stellst du in Premiere mit Strg+R ein. Die Werte zeigt das Panel an.", "time-hint");
  const pendingBox = createEl("div", cardHosts.time.parentElement, null, "time-pending");
  pendingBox.dataset.timePending = "1";
  pendingBox.setAttribute("aria-live", "polite");
  pendingBox.hidden = true;
  cardHosts.time.parentElement.insertBefore(timeHint, cardHosts.time);
  cardHosts.time.parentElement.insertBefore(pendingBox, cardHosts.time);
  let pendingTime = null;

  for (const eff of zoom.EFFECTS) {
    const L = zoom.limitsOf(eff);
    const vis = EFFECT_VISUALS[eff.id] || EFFECT_VISUALS["punch-in"];
    const card = createEl("div", cardHosts[eff.group] || cardHosts.zoom, null, "zoom-card");
    card.dataset.effect = eff.id;
    card.dataset.role = eff.role;
    card.style.setProperty("--eff-accent", vis.color);

    const head = createEl("div", card, null, "zoom-card-head");
    const titleWrap = createEl("div", head, null, "zoom-card-title");
    createEffectGlyph(titleWrap, eff);
    createEl("strong", titleWrap, eff.name);
    const badgeEl = createEl("span", head, badgeLabelFor(eff), "track-badge");
    badges.set(eff.id, badgeEl);

    const body = createEl("div", card, null, "zoom-card-body");
    const controls = createEl("div", body, null, "zoom-controls");

    const paramRow = ({ label, unit, min, max, step, value, param, ariaNum, ariaRange }) => {
      const row = createEl("div", controls, null, "zoom-param-row");
      createEl("span", row, label, "zoom-param-label");
      const valWrap = createEl("span", row, null, "zoom-num-wrap");
      const num = createEl("input", valWrap, null, "zoom-num");
      num.type = "number";
      num.min = String(min);
      num.max = String(max);
      num.step = String(step);
      num.value = String(value);
      num.dataset.param = param;
      num.setAttribute("aria-label", ariaNum);
      createEl("span", valWrap, unit, "zoom-unit");
      const range = createEl("input", row, null, "zoom-slider");
      range.type = "range";
      range.min = String(min);
      range.max = String(max);
      range.step = String(step);
      range.value = String(value);
      range.dataset.param = param;
      range.setAttribute("aria-label", ariaRange);
      return { row, input: num, range };
    };

    const sStep = L.minStrength < 1 ? "0.5" : "1";
    const sLabelText = (eff.strengthLabel || "Stärke (%)").replace(/\s*\(%\)\s*$/, "");
    const { input: sInput, range: sRange } = paramRow({
      label: sLabelText,
      unit: "%",
      min: L.minStrength,
      max: L.maxStrength,
      step: sStep,
      value: prefs[eff.id].strength,
      param: "strength",
      ariaNum: eff.name + " " + (eff.strengthLabel || "Stärke (%)"),
      ariaRange: eff.name + " " + sLabelText + " Regler",
    });

    const { row: dRow, input: dInput, range: dRange } = paramRow({
      label: "Zeit",
      unit: "s",
      min: L.minDuration,
      max: L.maxDuration,
      step: "0.05",
      value: prefs[eff.id].duration,
      param: "duration",
      ariaNum: eff.name + " Zeit (s)",
      ariaRange: eff.name + " Zeit (s) Regler",
    });

    const extraInputs = {};
    if (eff.id === "flash-pulse") {
      const st = paramRow({
        label: "Stufen",
        unit: "×",
        min: 2,
        max: 6,
        step: 1,
        value: prefs[eff.id].steps || 3,
        param: "steps",
        ariaNum: eff.name + " Anzahl Stufen",
        ariaRange: eff.name + " Stufen Regler",
      });
      const du = paramRow({
        label: "Timing",
        unit: "%",
        min: 20,
        max: 85,
        step: 5,
        value: prefs[eff.id].duty || 55,
        param: "duty",
        ariaNum: eff.name + " Impulsanteil (%)",
        ariaRange: eff.name + " Timing Regler",
      });
      extraInputs.stInput = st.input;
      extraInputs.stRange = st.range;
      extraInputs.duInput = du.input;
      extraInputs.duRange = du.range;
    } else if (eff.mode === "shake") {
      const fq = paramRow({
        label: "Frequenz",
        unit: "Hz",
        min: 8,
        max: 40,
        step: 1,
        value: prefs[eff.id].freq || 24,
        param: "freq",
        ariaNum: eff.name + " Frequenz (Hz)",
        ariaRange: eff.name + " Frequenz Regler",
      });
      extraInputs.fqInput = fq.input;
      extraInputs.fqRange = fq.range;
    } else if (eff.mode === "smooth") {
      const eaRow = createEl("div", controls, null, "zoom-param-row");
      createEl("span", eaRow, "Kurve", "zoom-param-label");
      const eaSel = createEl("select", eaRow, null, "zoom-ease-select");
      eaSel.dataset.param = "ease";
      eaSel.setAttribute("aria-label", eff.name + " Ease-Kurve");
      for (const [val, txt] of [["smooth", "Smooth"], ["linear", "Linear"], ["bounce", "Bounce"]]) {
        eaSel.add(new Option(txt, val));
      }
      eaSel.value = prefs[eff.id].ease || "smooth";
      extraInputs.eaSel = eaSel;
    }

    const actions = createEl("div", body, null, "zoom-actions");
    const applyBtn = createEl("button", actions, "Anwenden", "zoom-apply");
    applyBtn.type = "button";
    applyBtn.dataset.applyEffect = eff.id;

    const confirmEl = createEl("span", actions, "", "zoom-confirm");
    confirmEl.setAttribute("aria-live", "polite");

    const persistInput = () => {
      const sv = Number(String(sInput.value).replace(",", "."));
      const dv = Number(String(dInput.value).replace(",", "."));
      try {
        const clean = zoom.validateParams(eff.id, sv, dv);
        const next = { strength: clean.strength, duration: clean.duration };
        if (extraInputs.stInput) next.steps = Math.max(2, Math.min(6, Math.round(Number(extraInputs.stInput.value) || 3)));
        if (extraInputs.duInput) next.duty = Math.max(20, Math.min(85, Math.round(Number(extraInputs.duInput.value) || 55)));
        if (extraInputs.fqInput) next.freq = Math.max(8, Math.min(40, Math.round(Number(extraInputs.fqInput.value) || 24)));
        if (extraInputs.eaSel) next.ease = extraInputs.eaSel.value;
        prefs[eff.id] = next;
        zoom.savePrefs(prefs);
      } catch (ignore) {}
    };

    if (extraInputs.stRange) {
      extraInputs.stRange.addEventListener("input", () => { extraInputs.stInput.value = extraInputs.stRange.value; persistInput(); });
      extraInputs.stInput.addEventListener("input", () => { extraInputs.stRange.value = extraInputs.stInput.value; persistInput(); });
    }
    if (extraInputs.duRange) {
      extraInputs.duRange.addEventListener("input", () => { extraInputs.duInput.value = extraInputs.duRange.value; persistInput(); });
      extraInputs.duInput.addEventListener("input", () => { extraInputs.duRange.value = extraInputs.duInput.value; persistInput(); });
    }
    if (extraInputs.fqRange) {
      extraInputs.fqRange.addEventListener("input", () => { extraInputs.fqInput.value = extraInputs.fqRange.value; persistInput(); });
      extraInputs.fqInput.addEventListener("input", () => { extraInputs.fqRange.value = extraInputs.fqInput.value; persistInput(); });
    }
    if (extraInputs.eaSel) {
      extraInputs.eaSel.addEventListener("change", persistInput);
    }

    sRange.addEventListener("input", () => {
      sInput.value = sRange.value;
      persistInput();
    });
    sInput.addEventListener("input", () => {
      const sv = Number(String(sInput.value).replace(",", "."));
      if (Number.isFinite(sv) && sv >= L.minStrength && sv <= L.maxStrength) {
        sRange.value = String(sv);
      }
      persistInput();
    });

    dRange.addEventListener("input", () => {
      dInput.value = dRange.value;
      persistInput();
    });
    dInput.addEventListener("input", () => {
      const dv = Number(String(dInput.value).replace(",", "."));
      if (Number.isFinite(dv) && dv >= L.minDuration && dv <= L.maxDuration) {
        dRange.value = String(dv);
      }
      persistInput();
    });

    if (eff.group === "zoom") {
      const step = createEl("div", body, null, "durationStep");
      step.hidden = true;
      const label = createEl("strong", step, "Zoomdauer");
      const quick = createEl("div", step, null, "durationChoices");
      for (const seconds of [0.5, 1, 2]) {
        const b = createEl("button", quick, String(seconds).replace(".", ",") + " s");
        b.type = "button";
        b.onclick = () => { dRange.value = dInput.value = String(seconds); persistInput(); };
      }
      const cancel = createEl("button", step, "Abbrechen");
      const confirm = createEl("button", step, "Zoom einfügen", "primary");
      cancel.type = confirm.type = "button";
      const close = () => {
        controls.append(dRow);
        step.hidden = true;
        actions.hidden = false;
      };
      applyBtn.onclick = () => {
        label.after(dRow);
        actions.hidden = true;
        step.hidden = false;
        dInput.focus();
      };
      cancel.onclick = close;
      confirm.onclick = () => run(async () => { await applyEffect(eff.id); close(); });
    } else applyBtn.addEventListener("click", () => run(() => applyEffect(eff.id)));
    inputs.set(eff.id, { sInput, sRange, dInput, dRange, applyBtn, confirmEl, ...extraInputs });
  }

  // Zeit-Effekte: Speed-Up (Zeitraffer) und Rewind (Zurückspulen)
  const timeInputs = {};
  let soundCatalogCache = { file: "", stamp: -1, items: [] };
  function readSoundLibraryOptions() {
    try {
      const folder = studioPaths.library("09 Sound Library", "trippy.sounds.folder");
      const catalogFile = path.join(folder, "Katalog.json");
      if (!disk.existsSync(catalogFile)) {
        soundCatalogCache = { file: catalogFile, stamp: 0, items: [] };
        return [];
      }
      const stamp = disk.statSync(catalogFile).mtimeMs;
      if (soundCatalogCache.file === catalogFile && soundCatalogCache.stamp === stamp) {
        return soundCatalogCache.items;
      }
      const records = JSON.parse(disk.readFileSync(catalogFile, "utf8"));
      if (!Array.isArray(records)) return [];
      const out = [];
      for (const row of records) {
        if (!row || typeof row.file !== "string" || !/\.(mp3|wav)$/i.test(row.file)) continue;
        const full = path.join(folder, row.file);
        if (!disk.existsSync(full)) continue;
        out.push({ name: String(row.name || path.basename(full)).slice(0, 80), file: full });
      }
      out.sort((a, b) => {
        const ra = /rewind|tape|whoosh|back/i.test(a.name) ? 0 : 1;
        const rb = /rewind|tape|whoosh|back/i.test(b.name) ? 0 : 1;
        return ra - rb || a.name.localeCompare(b.name, "de");
      });
      soundCatalogCache = { file: catalogFile, stamp, items: out };
      return out;
    } catch (_) {
      return [];
    }
  }

  function makeTimeParamRow(controls, { label, unit, min, max, step, value, param, ariaNum, ariaRange }) {
    const row = createEl("div", controls, null, "zoom-param-row");
    createEl("span", row, label, "zoom-param-label");
    const valWrap = createEl("span", row, null, "zoom-num-wrap");
    const num = createEl("input", valWrap, null, "zoom-num");
    num.type = "number";
    num.min = String(min);
    num.max = String(max);
    num.step = String(step);
    num.value = String(value);
    num.dataset.param = param;
    num.setAttribute("aria-label", ariaNum);
    createEl("span", valWrap, unit, "zoom-unit");
    const range = createEl("input", row, null, "zoom-slider");
    range.type = "range";
    range.min = String(min);
    range.max = String(max);
    range.step = String(step);
    range.value = String(value);
    range.dataset.param = param;
    range.setAttribute("aria-label", ariaRange);
    return { row, input: num, range };
  }

  function makeTimeSelectRow(controls, { label, param, aria, options, value }) {
    const row = createEl("div", controls, null, "zoom-param-row");
    createEl("span", row, label, "zoom-param-label");
    const sel = createEl("select", row, null, "zoom-ease-select");
    sel.dataset.param = param;
    sel.setAttribute("aria-label", aria);
    for (const [val, txt] of options) sel.add(new Option(txt, val));
    sel.value = String(value);
    return sel;
  }

  for (const teff of speed.TIME_EFFECTS) {
    const vis = EFFECT_VISUALS[teff.id];
    const card = createEl("div", cardHosts.time, null, "zoom-card");
    card.dataset.effect = teff.id;
    card.dataset.role = "time";
    card.style.setProperty("--eff-accent", vis.color);

    const head = createEl("div", card, null, "zoom-card-head");
    const titleWrap = createEl("div", head, null, "zoom-card-title");
    createEffectGlyph(titleWrap, teff);
    createEl("strong", titleWrap, teff.name);
    createEl("span", head, teff.trackLabel, "track-badge");

    const body = createEl("div", card, null, "zoom-card-body");
    const controls = createEl("div", body, null, "zoom-controls");
    const tp = timePrefs[teff.id];

    if (teff.id === "speed-up") {
      const sp = makeTimeParamRow(controls, {
        label: "Tempo",
        unit: "×",
        min: speed.SPEED_LIMITS.minSpeed,
        max: speed.SPEED_LIMITS.maxSpeed,
        step: "0.5",
        value: tp.speed,
        param: "speed",
        ariaNum: "Speed-Up Tempo (Faktor)",
        ariaRange: "Speed-Up Tempo Regler",
      });
      const quickRow = createEl("div", controls, null, "time-quick-row");
      for (const factor of [2, 4, 8]) {
        const qb = createEl("button", quickRow, `${factor}×`, "small");
        qb.type = "button";
        qb.dataset.speedPreset = String(factor);
        qb.addEventListener("click", () => {
          sp.input.value = sp.range.value = String(factor);
          persistSpeedUp();
        });
      }
      const du = makeTimeParamRow(controls, {
        label: "Bereich",
        unit: "s",
        min: speed.SPEED_LIMITS.minDuration,
        max: speed.SPEED_LIMITS.maxDuration,
        step: "0.25",
        value: tp.duration,
        param: "duration",
        ariaNum: "Speed-Up Bereich (s)",
        ariaRange: "Speed-Up Bereich Regler",
      });
      const fcSel = makeTimeSelectRow(controls, {
        label: "Facecam",
        param: "facecamMode",
        aria: "Facecam-Verhalten beim Speed-Up",
        options: [
          ["sync", "Mitbeschleunigen (synchron)"],
          ["freeze", "Originaltempo (1×, kein Zeitraffer)"],
        ],
        value: tp.facecamMode,
      });
      const auSel = makeTimeSelectRow(controls, {
        label: "Ton",
        param: "audioMode",
        aria: "Ton beim Speed-Up",
        options: [
          ["mute", "Stumm"],
          ["pitch", "Hochgepitcht (mitbeschleunigen)"],
          ["keep", "Originalton kürzen (1×)"],
        ],
        value: tp.audioMode,
      });
      createEl("small", controls, "Konstantes Clip-Tempo ab Playhead (Premiere erlaubt keine Ramp-Keyframes per Script).", "time-note");

      const persistSpeedUp = () => {
        try {
          timePrefs["speed-up"] = speed.validateSpeedUp({
            speed: Number(String(sp.input.value).replace(",", ".")),
            duration: Number(String(du.input.value).replace(",", ".")),
            facecamMode: fcSel.value,
            audioMode: auSel.value,
          });
          speed.saveTimePrefs(timePrefs);
        } catch (_) {}
      };
      sp.range.addEventListener("input", () => { sp.input.value = sp.range.value; persistSpeedUp(); });
      sp.input.addEventListener("input", () => { sp.range.value = sp.input.value; persistSpeedUp(); });
      du.range.addEventListener("input", () => { du.input.value = du.range.value; persistSpeedUp(); });
      du.input.addEventListener("input", () => { du.range.value = du.input.value; persistSpeedUp(); });
      fcSel.addEventListener("change", persistSpeedUp);
      auSel.addEventListener("change", persistSpeedUp);

      const actions = createEl("div", body, null, "zoom-actions");
      const applyBtn = createEl("button", actions, "Vorbereiten", "zoom-apply");
      applyBtn.type = "button";
      applyBtn.dataset.applyEffect = "speed-up";
      const confirmEl = createEl("span", actions, "", "zoom-confirm");
      confirmEl.setAttribute("aria-live", "polite");
      applyBtn.title = "Legt eine Sequenzkopie an, schneidet und markiert die Clips. Das Tempo stellst du danach mit Strg+R ein.";
      applyBtn.addEventListener("click", () => run(() => applyTimeEffect("speed-up")));
      timeInputs["speed-up"] = { sp, du, fcSel, auSel, applyBtn, confirmEl };
      inputs.set("speed-up", { applyBtn, confirmEl });
    } else {
      const sp = makeTimeParamRow(controls, {
        label: "Rücklauf",
        unit: "×",
        min: speed.REWIND_LIMITS.minSpeed,
        max: speed.REWIND_LIMITS.maxSpeed,
        step: "0.5",
        value: tp.speed,
        param: "speed",
        ariaNum: "Rewind Rückspul-Tempo (Faktor)",
        ariaRange: "Rewind Rückspul-Tempo Regler",
      });
      const du = makeTimeParamRow(controls, {
        label: "Bereich",
        unit: "s",
        min: speed.REWIND_LIMITS.minDuration,
        max: speed.REWIND_LIMITS.maxDuration,
        step: "0.1",
        value: tp.duration,
        param: "duration",
        ariaNum: "Rewind Bereich (s)",
        ariaRange: "Rewind Bereich Regler",
      });
      const rp = makeTimeParamRow(controls, {
        label: "Wdh.",
        unit: "×",
        min: speed.REWIND_LIMITS.minRepeats,
        max: speed.REWIND_LIMITS.maxRepeats,
        step: "1",
        value: tp.repeats,
        param: "repeats",
        ariaNum: "Rewind Anzahl Wiederholungen",
        ariaRange: "Rewind Wiederholungen Regler",
      });
      const replaySel = makeTimeSelectRow(controls, {
        label: "Replay",
        param: "replaySpeed",
        aria: "Tempo der Wiederholung nach dem Rewind",
        options: [
          ["1", "1× Normaltempo"],
          ["0.75", "0,75× Langsam"],
          ["0.5", "0,5× Zeitlupe"],
        ],
        value: tp.replaySpeed,
      });
      const auSel = makeTimeSelectRow(controls, {
        label: "Ton",
        param: "audioMode",
        aria: "Ton im Rücklauf",
        options: [
          ["mute", "Stumm"],
          ["reverse", "Rückwärts abspielen"],
        ],
        value: tp.audioMode,
      });
      const lookSel = makeTimeSelectRow(controls, {
        label: "Look",
        param: "look",
        aria: "Optionaler Look im Rücklauf",
        options: [
          ["none", "Keiner"],
          ["vhs", "VHS-Look (Lumetri)"],
          ["glitch", "Glitch-Shake (Transform)"],
        ],
        value: tp.look,
      });
      const sndSel = makeTimeSelectRow(controls, {
        label: "Sound A3",
        param: "soundFile",
        aria: "Optionaler Rewind-Sound aus Sound Library (A3)",
        options: [["", "Kein Sound"]],
        value: tp.soundFile || "",
      });
      sndSel.addEventListener("focus", populateRewindSounds);
      sndSel.addEventListener("mousedown", populateRewindSounds);

      const persistRewind = () => {
        try {
          timePrefs.rewind = speed.validateRewind({
            speed: Number(String(sp.input.value).replace(",", ".")),
            duration: Number(String(du.input.value).replace(",", ".")),
            repeats: Number(rp.input.value),
            replaySpeed: Number(replaySel.value),
            audioMode: auSel.value,
            look: lookSel.value,
            soundFile: sndSel.value,
            soundGain: 0,
          });
          speed.saveTimePrefs(timePrefs);
        } catch (_) {}
      };
      sp.range.addEventListener("input", () => { sp.input.value = sp.range.value; persistRewind(); });
      sp.input.addEventListener("input", () => { sp.range.value = sp.input.value; persistRewind(); });
      du.range.addEventListener("input", () => { du.input.value = du.range.value; persistRewind(); });
      du.input.addEventListener("input", () => { du.range.value = du.input.value; persistRewind(); });
      rp.range.addEventListener("input", () => { rp.input.value = rp.range.value; persistRewind(); });
      rp.input.addEventListener("input", () => { rp.range.value = rp.input.value; persistRewind(); });
      replaySel.addEventListener("change", persistRewind);
      auSel.addEventListener("change", persistRewind);
      lookSel.addEventListener("change", persistRewind);
      sndSel.addEventListener("change", persistRewind);

      const actions = createEl("div", body, null, "zoom-actions");
      const applyBtn = createEl("button", actions, "Vorbereiten", "zoom-apply");
      applyBtn.type = "button";
      applyBtn.dataset.applyEffect = "rewind";
      const confirmEl = createEl("span", actions, "", "zoom-confirm");
      confirmEl.setAttribute("aria-live", "polite");
      applyBtn.title = "Legt eine Sequenzkopie an, schneidet und markiert die Clips. Das Tempo stellst du danach mit Strg+R ein.";
      applyBtn.addEventListener("click", () => run(() => applyTimeEffect("rewind")));
      timeInputs.rewind = { sp, du, rp, replaySel, auSel, lookSel, sndSel, applyBtn, confirmEl };
      inputs.set("rewind", { applyBtn, confirmEl });
    }
  }

  function populateRewindSounds() {
    const rw = timeInputs.rewind;
    if (!rw || !rw.sndSel) return;
    const prev = rw.sndSel.value || (timePrefs.rewind && timePrefs.rewind.soundFile) || "";
    const sounds = readSoundLibraryOptions();
    rw.sndSel.replaceChildren();
    rw.sndSel.add(new Option("Kein Sound", ""));
    for (const s of sounds) rw.sndSel.add(new Option(s.name, s.file));
    if (prev && sounds.some((s) => s.file === prev)) rw.sndSel.value = prev;
    else rw.sndSel.value = "";
  }

  function syncTimeUIFromPrefs() {
    const su = timeInputs["speed-up"];
    if (su && timePrefs["speed-up"]) {
      su.sp.input.value = su.sp.range.value = String(timePrefs["speed-up"].speed);
      su.du.input.value = su.du.range.value = String(timePrefs["speed-up"].duration);
      su.fcSel.value = timePrefs["speed-up"].facecamMode;
      su.auSel.value = timePrefs["speed-up"].audioMode;
    }
    const rw = timeInputs.rewind;
    if (rw && timePrefs.rewind) {
      rw.sp.input.value = rw.sp.range.value = String(timePrefs.rewind.speed);
      rw.du.input.value = rw.du.range.value = String(timePrefs.rewind.duration);
      rw.rp.input.value = rw.rp.range.value = String(timePrefs.rewind.repeats);
      rw.replaySel.value = String(timePrefs.rewind.replaySpeed);
      rw.auSel.value = timePrefs.rewind.audioMode;
      rw.lookSel.value = timePrefs.rewind.look;
      if (timePrefs.rewind.soundFile && !Array.from(rw.sndSel.options).some((o) => o.value === timePrefs.rewind.soundFile)) {
        rw.sndSel.add(new Option(path.basename(timePrefs.rewind.soundFile), timePrefs.rewind.soundFile));
      }
      rw.sndSel.value = timePrefs.rewind.soundFile || "";
    }
  }

  // 0.2.20: Effekt-Presets speichern, laden, löschen, exportieren und importieren
  const presetSection = createEl("section", sectionsHost, null, "effects-section");
  presetSection.dataset.section = "effect-presets";
  createEl("h2", presetSection, "Effekt-Presets");
  const presetSaveRow = createEl("div", presetSection, null, "effects-preset-row");
  const presetNameInput = createEl("input", presetSaveRow);
  presetNameInput.type = "text";
  presetNameInput.id = "effectPresetName";
  presetNameInput.placeholder = "Preset-Name";
  presetNameInput.setAttribute("aria-label", "Name für Effekt-Preset");
  const presetSaveBtn = createEl("button", presetSaveRow, "Speichern", "small");
  presetSaveBtn.id = "effectPresetSave";
  presetSaveBtn.type = "button";
  const presetExportBtn = createEl("button", presetSaveRow, "Exportieren", "small");
  presetExportBtn.id = "effectPresetExport";
  presetExportBtn.type = "button";
  const presetImportBtn = createEl("button", presetSaveRow, "Importieren", "small");
  presetImportBtn.id = "effectPresetImport";
  presetImportBtn.type = "button";
  const presetFileInput = createEl("input", presetSaveRow);
  presetFileInput.type = "file";
  presetFileInput.id = "effectPresetFile";
  presetFileInput.accept = ".json";
  presetFileInput.hidden = true;

  const presetLoadRow = createEl("div", presetSection, null, "effects-preset-row");
  const presetSelect = createEl("select", presetLoadRow);
  presetSelect.id = "effectPresetSelect";
  presetSelect.setAttribute("aria-label", "Gespeichertes Effekt-Preset");
  const presetLoadBtn = createEl("button", presetLoadRow, "Laden", "small");
  presetLoadBtn.id = "effectPresetLoad";
  presetLoadBtn.type = "button";
  const presetDelBtn = createEl("button", presetLoadRow, "Löschen", "small");
  presetDelBtn.id = "effectPresetDelete";
  presetDelBtn.type = "button";

  function syncUIFromPrefs() {
    for (const eff of zoom.EFFECTS) {
      const pair = inputs.get(eff.id);
      if (!pair || !prefs[eff.id]) continue;
      pair.sInput.value = pair.sRange.value = String(prefs[eff.id].strength);
      pair.dInput.value = pair.dRange.value = String(prefs[eff.id].duration);
      if (pair.stInput && prefs[eff.id].steps) pair.stInput.value = pair.stRange.value = String(prefs[eff.id].steps);
      if (pair.duInput && prefs[eff.id].duty) pair.duInput.value = pair.duRange.value = String(prefs[eff.id].duty);
      if (pair.fqInput && prefs[eff.id].freq) pair.fqInput.value = pair.fqRange.value = String(prefs[eff.id].freq);
      if (pair.eaSel && prefs[eff.id].ease) pair.eaSel.value = prefs[eff.id].ease;
    }
    targetSel.value = targetPrefs.target;
    anchorSel.value = targetPrefs.anchor;
    keepGameCheck.checked = !!targetPrefs.keepGameplay;
  }

  function renderPresetOptions() {
    const list = zoom.readEffectPresets();
    const prev = presetSelect.value;
    presetSelect.replaceChildren();
    if (!list.length) {
      presetSelect.add(new Option("Noch keine Presets", ""));
      presetLoadBtn.disabled = presetDelBtn.disabled = true;
      return;
    }
    for (const p of list) presetSelect.add(new Option(p.name, p.name));
    if (list.some((p) => p.name === prev)) presetSelect.value = prev;
    presetLoadBtn.disabled = presetDelBtn.disabled = false;
  }
  renderPresetOptions();

  presetSaveBtn.addEventListener("click", () => run(async () => {
    const name = presetNameInput.value.trim();
    if (!name) throw Error("Bitte einen Preset-Namen eingeben.");
    const list = zoom.readEffectPresets().filter((p) => p.name !== name);
    list.push({ name, values: JSON.parse(JSON.stringify(prefs)), target: { ...targetPrefs } });
    zoom.saveEffectPresets(list);
    renderPresetOptions();
    presetSelect.value = name;
    status(`Effekt-Preset „${name}“ gespeichert.`);
  }));

  presetLoadBtn.addEventListener("click", () => run(async () => {
    const name = presetSelect.value;
    const hit = zoom.readEffectPresets().find((p) => p.name === name);
    if (!hit) throw Error("Effekt-Preset nicht gefunden.");
    prefs = { ...zoom.readPrefs(), ...hit.values };
    zoom.savePrefs(prefs);
    if (hit.target) {
      targetPrefs = { ...targetPrefs, ...hit.target };
      zoom.saveTargetPrefs(targetPrefs);
    }
    syncUIFromPrefs();
    presetNameInput.value = hit.name;
    status(`Effekt-Preset „${hit.name}“ geladen.`);
  }));

  presetDelBtn.addEventListener("click", () => run(async () => {
    const name = presetSelect.value;
    if (!name) return;
    const list = zoom.readEffectPresets().filter((p) => p.name !== name);
    zoom.saveEffectPresets(list);
    renderPresetOptions();
    status(`Effekt-Preset „${name}“ gelöscht.`);
  }));

  presetExportBtn.addEventListener("click", () => run(async () => {
    const name = presetNameInput.value.trim() || presetSelect.value || "Effekt-Preset";
    const json = zoom.exportEffectPreset(name, prefs, targetPrefs);
    const { storage } = require("./bridge");
    const targetFile = await storage.localFileSystem.getFileForSaving(name.replace(/[^a-zA-Z0-9_-]+/g, "_") + ".json");
    if (!targetFile) { status("Preset-Export abgebrochen."); return; }
    await targetFile.write(json);
    status(`Effekt-Preset „${name}“ exportiert: ${targetFile.nativePath}`);
  }));

  presetImportBtn.addEventListener("click", () => presetFileInput.click());
  presetFileInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    run(async () => {
      const text = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(Error("Preset-Datei nicht lesbar."));
        reader.readAsText(file);
      });
      const parsed = zoom.parseEffectPreset(text);
      const list = zoom.readEffectPresets().filter((p) => p.name !== parsed.name);
      list.push(parsed);
      zoom.saveEffectPresets(list);
      prefs = { ...zoom.readPrefs(), ...parsed.values };
      zoom.savePrefs(prefs);
      if (parsed.target) {
        targetPrefs = { ...targetPrefs, ...parsed.target };
        zoom.saveTargetPrefs(targetPrefs);
      }
      syncUIFromPrefs();
      renderPresetOptions();
      presetSelect.value = parsed.name;
      presetNameInput.value = parsed.name;
      status(`Effekt-Preset „${parsed.name}“ importiert und geladen.`);
    });
  });

  const historySection = createEl("section", sectionsHost, null, "effects-section");
  historySection.dataset.section = "zoom-history";
  const histHead = createEl("div", historySection, null, "zoom-history-head");
  createEl("h2", histHead, "Gesetzte Effekte");
  const undoBtn = createEl("button", histHead, "Letzten Effekt rückgängig", "small");
  undoBtn.id = "undoLastZoom";
  undoBtn.type = "button";
  undoBtn.disabled = true;

  const listEl = createEl("ul", historySection, null, "zoom-list");
  listEl.id = "zoomList";

  function renderContext() {
    updateTrackBadges();
    if (!current || !current.seqId) {
      contextText.textContent = "Kein aktiver Short";
    } else {
      const tc = zoom.formatTimecode(current.playhead, current.fps);
      contextText.textContent =
        (current.isShort ? "" : "Kein Short: ") + current.seqName + " · " + tc;
    }
    renderList();
  }

  function renderList() {
    listEl.replaceChildren();
    const items =
      current && current.seqId
        ? zoom.zoomsForSequence(zoom.readZooms(), current.projectId, current.seqId)
        : [];
    undoBtn.disabled = items.length === 0;
    if (!items.length) {
      const empty = createEl(
        "li",
        listEl,
        current && current.seqId
          ? "Noch keine Effekte in diesem Short."
          : "SHORT_-Timeline öffnen und „Aktualisieren“ wählen.",
        "zoom-empty",
      );
      empty.dataset.empty = "true";
      return;
    }
    const fps = (current && current.fps) || 60;
    for (let i = items.length - 1; i >= 0; i--) {
      const z = items[i];
      const isTime = zoom.paramOf(z) === "time";
      const effDef = isTime ? speed.getTimeEffect(z.type) : zoom.getEffect(z.type);
      const li = createEl("li", listEl, null, "zoom-item");
      li.dataset.recordId = z.id;
      const vis = EFFECT_VISUALS[z.type];
      if (vis) li.style.setProperty("--eff-accent", vis.color);
      const mainRow = createEl("div", li, null, "zoom-item-main");
      createEl("strong", mainRow, z.label);
      if (isTime) {
        createEl("span", mainRow, speed.formatTimeSummary(z, fps));
      } else {
        const durText = Number(z.duration).toFixed(2).replace(".", ",");
        createEl(
          "span",
          mainRow,
          `${z.trackName} · ${zoom.formatTimecode(z.timelineStart, fps)} · ${zoom.paramOf(z) === "scale" ? "+" : ""}${String(z.strength).replace(".", ",")} % (${durText} s)`,
        );
      }
      const delBtn = createEl("button", mainRow, "✕", "small zoom-item-del");
      delBtn.type = "button";
      delBtn.dataset.deleteEffect = z.id;
      delBtn.title = `Effekt entfernen: ${z.label}`;
      delBtn.setAttribute("aria-label", `Effekt löschen: ${z.label} auf ${z.trackName}`);
      delBtn.addEventListener("click", () => run(() => removeEffectById(z.id)));

      if (isTime) continue;

      const L = zoom.limitsOf(effDef);

      const durRow = createEl("div", li, null, "zoom-item-dur-row");
      createEl("span", durRow, "Dauer (s)", "zoom-item-dur-label");
      const durRange = createEl("input", durRow, null, "zoom-item-dur-range");
      durRange.type = "range";
      durRange.min = String(L.minDuration);
      durRange.max = String(L.maxDuration);
      durRange.step = "0.05";
      durRange.value = String(z.duration);
      durRange.setAttribute("aria-label", `${z.label} Dauer anpassen Regler`);
      const durNum = createEl("input", durRow, null, "zoom-item-dur");
      durNum.type = "number";
      durNum.min = String(L.minDuration);
      durNum.max = String(L.maxDuration);
      durNum.step = "0.05";
      durNum.value = String(z.duration);
      durNum.dataset.editDur = z.id;
      durNum.setAttribute("aria-label", `${z.label} Dauer (s)`);
      durRange.addEventListener("input", () => { durNum.value = durRange.value; });
      durNum.addEventListener("input", () => {
        const v = Number(String(durNum.value).replace(",", "."));
        if (Number.isFinite(v) && v >= L.minDuration && v <= L.maxDuration) durRange.value = String(v);
      });
      const durApply = createEl("button", durRow, "Ändern", "small zoom-item-apply-dur");
      durApply.type = "button";
      durApply.dataset.applyDur = z.id;
      durApply.addEventListener("click", () => run(() => changeEffectDuration(z.id, Number(String(durNum.value).replace(",", ".")))));
    }
  }

  function showConfirmation(effectId, timecode) {
    const pair = inputs.get(effectId);
    if (!pair) return;
    if (confirmTimers.has(effectId)) {
      clearTimeout(confirmTimers.get(effectId));
    }
    pair.applyBtn.classList.add("is-confirmed");
    pair.applyBtn.textContent = "✓ Gesetzt";
    pair.confirmEl.textContent = `✓ ${timecode}`;
    pair.confirmEl.classList.add("visible");
    const timer = setTimeout(() => {
      pair.applyBtn.classList.remove("is-confirmed");
      pair.applyBtn.textContent = "Anwenden";
      pair.confirmEl.classList.remove("visible");
      confirmTimers.delete(effectId);
    }, 2200);
    if (timer && typeof timer.unref === "function") timer.unref();
    confirmTimers.set(effectId, timer);
  }

  async function resolveShortLayout(info, role) {
    try {
      const c = await update.context({ id: info.projectId, seqId: info.seqId });
      const trackIndex = role === "face" ? c.T.face : role === "flash" ? FLASH_TRACK : c.T.game;
      let faceAnchor = null;
      const gameClip = c.clip("v" + (c.T.game + 1));
      const faceClip =
        c.old.camSource === "Separater Clip" ? c.clip("v" + (c.T.face + 1)) : null;
      if (gameClip) {
        const g = model.layout(c.old, gameClip, faceClip);
        if (g && g.face && g.face.rect) faceAnchor = zoom.cropAnchor(g.face.rect);
      }
      return {
        trackIndex,
        anchor: role === "face" ? faceAnchor : null,
        faceAnchor,
        gameIndex: c.T.game,
        faceIndex: c.T.face,
        itemsIndex: c.T.items,
        dir: c.dir,
      };
    } catch (ignore) {
      return { trackIndex: null, anchor: null, faceAnchor: null, gameIndex: null, faceIndex: null, itemsIndex: null, dir: null };
    }
  }

  function resolveTargetList(info, eff, resolved) {
    const fallbackGame = info.tracks && info.tracks[5] && info.tracks[5].clip ? 5 : 2;
    const gameIdx = resolved.gameIndex !== null ? resolved.gameIndex : fallbackGame;
    const faceIdx = resolved.faceIndex !== null ? resolved.faceIndex : 1;
    const itemsIdx = resolved.itemsIndex !== null ? resolved.itemsIndex : 3;
    const overlayIdx = (info.tracks && info.tracks[itemsIdx] && info.tracks[itemsIdx].clip)
      ? itemsIdx
      : (info.tracks && info.tracks[10] && info.tracks[10].clip ? 10 : itemsIdx);
    if (eff.role === "flash") {
      return [{ trackIndex: FLASH_TRACK, refIndex: gameIdx, role: "flash" }];
    }
    // 0.2.25: Facecam-Effekte (Reaction Zoom) gelten immer der Kamera. Die Ziel-Ebene lenkt nur
    // die übrigen Effekte um; sonst zoomte Reaction Zoom bei „Gameplay“ das Gameplay.
    if (eff.role === "face") {
      const tr = info.tracks && info.tracks[faceIdx];
      if (tr && tr.exists && !tr.clip) {
        throw Error(`${eff.name} braucht eine Facecam auf V${faceIdx + 1}. Dieser Short hat dort keinen Clip.`);
      }
      return [{ trackIndex: faceIdx, refIndex: faceIdx, role: "face" }];
    }
    const mode = targetPrefs.target || "auto";
    let list;
    if (mode === "game") list = [{ trackIndex: gameIdx, refIndex: gameIdx, role: "game" }];
    else if (mode === "face") list = [{ trackIndex: faceIdx, refIndex: faceIdx, role: "face" }];
    else if (mode === "overlay") list = [{ trackIndex: overlayIdx, refIndex: overlayIdx, role: "overlay" }];
    else if (mode === "all") {
      const seen = new Set();
      list = [];
      for (const entry of [
        { trackIndex: gameIdx, refIndex: gameIdx, role: "game" },
        { trackIndex: faceIdx, refIndex: faceIdx, role: "face" },
        { trackIndex: overlayIdx, refIndex: overlayIdx, role: "overlay" },
      ]) {
        if (seen.has(entry.trackIndex)) continue;
        const tr = info.tracks && info.tracks[entry.trackIndex];
        if (tr && tr.exists && tr.clipCount === 1 && tr.clip) {
          seen.add(entry.trackIndex);
          list.push(entry);
        }
      }
      if (!list.length) list = [{ trackIndex: gameIdx, refIndex: gameIdx, role: "game" }];
    } else {
      const idx = resolved.trackIndex !== null
        ? resolved.trackIndex
        : eff.role === "game"
          ? fallbackGame
          : eff.defaultTrack;
      list = [{ trackIndex: idx, refIndex: idx, role: eff.role }];
    }
    if (targetPrefs.keepGameplay) {
      list = list.filter((x) => x.trackIndex !== gameIdx);
      if (!list.length) {
        throw Error("Option „Gameplay bleibt gleich groß“ ist aktiv. Ziel-Ebene auf Kamera oder Overlay stellen oder Option deaktivieren.");
      }
    }
    return list;
  }

  async function refresh(silent = false) {
    current = await call("playhead");
    renderContext();
    if (!silent) {
      if (!current.seqId) status("Keine aktive Sequenz in Premiere geöffnet.");
      else if (!current.isShort)
        status(`Aktive Sequenz „${current.seqName}“ ist kein Short. Eine SHORT_-Timeline öffnen.`, true);
      else
        status(
          `Playhead aktualisiert: ${current.seqName} · ${zoom.formatTimecode(current.playhead, current.fps)}`,
        );
    }
  }

  async function applyEffect(effectId) {
    const eff = zoom.getEffect(effectId);
    const pair = inputs.get(effectId);
    const strength = Number(String(pair.sInput.value).replace(",", "."));
    const duration = Number(String(pair.dInput.value).replace(",", "."));
    const clean = zoom.validateParams(effectId, strength, duration);
    const extraOpts = {};
    if (pair.stInput) extraOpts.steps = Math.max(2, Math.min(6, Math.round(Number(pair.stInput.value) || 3)));
    if (pair.duInput) extraOpts.duty = Math.max(20, Math.min(85, Math.round(Number(pair.duInput.value) || 55)));
    if (pair.fqInput) extraOpts.freq = Math.max(8, Math.min(40, Math.round(Number(pair.fqInput.value) || 24)));
    if (pair.eaSel) extraOpts.ease = pair.eaSel.value;
    prefs[effectId] = { strength: clean.strength, duration: clean.duration, ...extraOpts };
    zoom.savePrefs(prefs);

    const info = await call("playhead");
    current = info;
    renderContext();
    if (!info.seqId) throw Error("Zuerst eine SHORT_-Timeline in Premiere öffnen.");
    if (!info.isShort)
      throw Error(
        `Aktive Sequenz „${info.seqName}“ ist kein Short. Bitte eine SHORT_-Timeline öffnen.`,
      );

    const resolved = await resolveShortLayout(info, eff.role);
    const targets = resolveTargetList(info, eff, resolved);
    const isFlash = eff.role === "flash";
    const notes = [];
    const appliedTracks = [];
    let lastPlan = null;

    // Alle Zielspuren vor dem ersten Host-Aufruf komplett validieren und planen (A-07).
    const existing = zoom.zoomsForSequence(
      zoom.readZooms(),
      info.projectId,
      info.seqId,
    );
    const planned = [];
    const plannedRecords = existing.slice();
    for (const target of targets) {
      const trackIndex = target.trackIndex;
      const trackName = "V" + (trackIndex + 1);
      const refIndex = target.refIndex;
      const refName = "V" + (refIndex + 1);
      const trackInfo = info.tracks && info.tracks[refIndex];
      if (!trackInfo || !trackInfo.exists)
        throw Error(`Bildspur ${refName} fehlt im aktiven Short.`);
      if (!isFlash && trackInfo.locked)
        throw Error(`Bildspur ${refName} ist gesperrt. Spur zuerst entsperren.`);
      if (trackInfo.clipCount !== 1 || !trackInfo.clip)
        throw Error(
          `Auf ${refName} muss genau ein Clip liegen (gefunden: ${trackInfo.clipCount || 0}).`,
        );
      const flashInfo = isFlash && info.tracks && info.tracks[trackIndex];
      if (flashInfo && flashInfo.exists && flashInfo.locked)
        throw Error(`Bildspur ${trackName} ist gesperrt. Spur zuerst entsperren.`);

      let anchor = null;
      if (targetPrefs.anchor === "center") anchor = [0.5, 0.5];
      else if (targetPrefs.anchor === "facecam") anchor = resolved.faceAnchor || resolved.anchor;
      else if (target.role === "face") anchor = resolved.faceAnchor || resolved.anchor;

      const plan = zoom.planZoom({
        effectId,
        strength: clean.strength,
        duration: clean.duration,
        playhead: info.playhead,
        clip: trackInfo.clip,
        fps: info.fps,
        existing: plannedRecords,
        trackIndex,
        anchor,
        ...extraOpts,
      });
      if (isFlash && !resolved.dir)
        throw Error("Flash braucht einen mit TRIPPY STUDIO erstellten Short (Medienordner nicht gefunden).");
      planned.push({ target, plan });
      plannedRecords.push({
        trackIndex: plan.trackIndex,
        param: plan.param,
        timelineStart: plan.timelineStart,
        timelineEnd: plan.timelineEnd,
      });
    }

    const applied = [];
    try {
      for (const item of planned) {
        const { target, plan } = item;
        let hostResult;
        if (isFlash) {
          const file = flashImage(resolved.dir, info.frameWidth || 1080, info.frameHeight || 1920);
          hostResult = await call("flash", info.projectId, info.seqId, Object.assign({}, plan, { file }));
        } else {
          hostResult = await call("zoom", info.projectId, info.seqId, Object.assign({}, plan, { role: target.role, keepKeys: zoom.keepKeysFor(plannedRecords, plan) }));
        }
        const record = {
          id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
          projectId: info.projectId,
          seqId: info.seqId,
          trackIndex: plan.trackIndex,
          trackName: plan.trackName,
          role: target.role,
          clipNodeId: (hostResult && hostResult.clipNodeId) || plan.clipNodeId,
          type: plan.effectId,
          param: plan.param,
          base: (hostResult && hostResult.base) || null,
          anchor: plan.anchor || null,
          label: plan.label,
          strength: plan.strength,
          duration: plan.duration,
          timelineStart: plan.timelineStart,
          timelineEnd: plan.timelineEnd,
          clipStart: plan.clipStart,
          clipEnd: plan.clipEnd,
          keys: plan.keys.map((k) => k.time),
          shortened: plan.shortened,
          ...extraOpts,
        };
        zoom.addZoomRecord(record);
        applied.push(record);
        appliedTracks.push(plan.trackName);
        lastPlan = plan;
        if (hostResult && hostResult.note) notes.push(hostResult.note);
      }
    } catch (err) {
      if (applied.length) {
        const failedRollback = [];
        for (let i = applied.length - 1; i >= 0; i--) {
          const rec = applied[i];
          const remainingOnTrack = zoom
            .zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId)
            .filter(
              (z) => z.id !== rec.id && z.trackIndex === rec.trackIndex && zoom.paramOf(z) === zoom.paramOf(rec),
            ).length;
          try {
            if (zoom.paramOf(rec) === "opacity") {
              await call("unflash", info.projectId, info.seqId, {
                trackIndex: rec.trackIndex,
                clipNodeId: rec.clipNodeId,
              });
            } else {
              await call("unzoom", info.projectId, info.seqId, {
                trackIndex: rec.trackIndex,
                clipNodeId: rec.clipNodeId,
                keys: rec.keys,
                remainingCount: remainingOnTrack,
                param: zoom.paramOf(rec),
                base: rec.base || null,
                keepKeys: zoom.keepKeysFor(zoom.zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId), rec),
              });
            }
            zoom.removeZoomRecord(rec.id);
          } catch (_) {
            failedRollback.push(rec.trackName);
          }
        }
        if (failedRollback.length) {
          throw Error(
            `${err.message} Rücknahme auf ${failedRollback.join(", ")} fehlgeschlagen; bitte Verlauf/Timeline prüfen.`,
          );
        }
        throw Error(`${err.message} Bereits gesetzte Spuren wurden zurückgenommen.`);
      }
      throw err;
    } finally {
      renderList();
    }
    const tc = zoom.formatTimecode(lastPlan.timelineStart, info.fps);
    showConfirmation(effectId, tc);

    const parts = [
      `${lastPlan.label} auf ${appliedTracks.join(", ")} bei ${tc} gesetzt.`,
    ];
    if (lastPlan.shortened) {
      parts.push(
        `Auf Clipende gekürzt (${lastPlan.duration.toFixed(2).replace(".", ",")} s statt ${lastPlan.requestedDuration.toFixed(2).replace(".", ",")} s).`,
      );
    }
    if (notes.length) parts.push(notes.join(" "));
    status(parts.join(" "));
  }

  async function applyTimeEffect(effectId) {
    if (pendingTime) throw Error("Erst den vorbereiteten Zeit-Effekt mit „Fertig“ abschließen oder „Abbrechen“.");
    const info = await call("playhead");
    current = info;
    renderContext();
    if (!info.seqId) throw Error("Zuerst eine SHORT_-Timeline in Premiere öffnen.");
    if (!info.isShort) {
      throw Error(`Aktive Sequenz „${info.seqName}“ ist kein Short. Bitte eine SHORT_-Timeline öffnen.`);
    }
    const resolved = await resolveShortLayout(info, "game");
    const fallbackGame = info.tracks && info.tracks[5] && (info.tracks[5].clipAtPlayhead || info.tracks[5].clip) ? 5 : 2;
    const gameIndex = resolved.gameIndex !== null ? resolved.gameIndex : fallbackGame;
    const faceIndex = resolved.faceIndex !== null ? resolved.faceIndex : 1;
    const itemsIndex = resolved.itemsIndex !== null ? resolved.itemsIndex : 3;
    const gameTrack = info.tracks && info.tracks[gameIndex];
    const gameClip = gameTrack && (gameTrack.clipAtPlayhead || gameTrack.clip);
    if (!gameTrack || !gameTrack.exists || !gameClip) {
      throw Error(`Auf V${gameIndex + 1} (Gameplay) wurde am Playhead kein Clip gefunden.`);
    }
    if (gameTrack.locked) {
      throw Error(`Bildspur V${gameIndex + 1} ist gesperrt. Spur zuerst entsperren.`);
    }

    if (effectId === "speed-up") {
      const ui = timeInputs["speed-up"];
      const opts = speed.validateSpeedUp({
        speed: Number(String(ui.sp.input.value).replace(",", ".")),
        duration: Number(String(ui.du.input.value).replace(",", ".")),
        facecamMode: ui.fcSel.value,
        audioMode: ui.auSel.value,
      });
      timePrefs["speed-up"] = opts;
      speed.saveTimePrefs(timePrefs);
      const plan = speed.planSpeedUp({
        ...opts,
        playhead: info.playhead,
        clip: gameClip,
        fps: info.fps,
        gameIndex,
        faceIndex,
        itemsIndex,
      });
      const hostResult = await call("speedUp", info.projectId, info.seqId, plan);
      startPending("speed-up", info, plan, hostResult, gameIndex);
      return;
    }

    const ui = timeInputs.rewind;
    const opts = speed.validateRewind({
      speed: Number(String(ui.sp.input.value).replace(",", ".")),
      duration: Number(String(ui.du.input.value).replace(",", ".")),
      repeats: Number(ui.rp.input.value),
      replaySpeed: Number(ui.replaySel.value),
      audioMode: ui.auSel.value,
      look: ui.lookSel.value,
      soundFile: ui.sndSel.value,
      soundGain: 0,
    });
    timePrefs.rewind = opts;
    speed.saveTimePrefs(timePrefs);
    const plan = speed.planRewind({
      ...opts,
      playhead: info.playhead,
      clip: gameClip,
      fps: info.fps,
      gameIndex,
      faceIndex,
      itemsIndex,
    });
    const hostResult = await call("rewind", info.projectId, info.seqId, plan);
    startPending("rewind", info, plan, hostResult, gameIndex);
  }

  // 0.2.28 halbautomatisch: Das Panel hat geschnitten und markiert; das Tempo stellt der Nutzer mit
  // Strg+R in Premiere ein. „Fertig“ liest die echten Längen und schließt die Lücken.
  function refsText(refs) {
    const names = [];
    for (const r of refs || []) {
      const n = (r.audio ? "A" : "V") + (r.track + 1);
      if (!names.includes(n)) names.push(n);
    }
    return names.join(", ");
  }
  function startPending(effectId, info, plan, hostResult, gameIndex) {
    if (!hostResult || !hostResult.manual || !Array.isArray(hostResult.steps) || !hostResult.steps.length) {
      throw Error("Premiere hat keine Clips für das Tempo vorbereitet.");
    }
    if (hostResult.seqId) {
      current = { ...info, seqId: hostResult.seqId, seqName: hostResult.seqName };
      renderContext();
    }
    pendingTime = {
      effectId,
      projectId: info.projectId,
      originalId: info.seqId,
      copyId: hostResult.seqId || info.seqId,
      copyName: hostResult.seqName || info.seqName,
      fps: info.fps,
      gameIndex,
      plan,
      host: hostResult,
      step: 0,
    };
    renderPending();
    status(`${effectId === "speed-up" ? "Speed-Up" : "Rewind"} vorbereitet: ${pendingStepText()}`);
  }
  function pendingStepText() {
    if (!pendingTime) return "";
    const st = pendingTime.host.steps[pendingTime.step];
    const pct = Math.round(Number(st.speed) * 100);
    const rev = st.reverse ? "„Rückwärts abspielen“ AN" : "„Rückwärts abspielen“ AUS";
    const sel = pendingTime.host.manualSelect || pendingTime.selectFailed
      ? `Clips auf ${refsText(st.refs)} bei ${zoom.formatTimecode(st.refs[0].start, pendingTime.fps)} selbst markieren (Strg+Klick), dann`
      : `Markiert sind ${refsText(st.refs)}. In Premiere`;
    return `${sel} Strg+R → Geschwindigkeit ${pct} %, ${rev}, „Nachfolgende Clips verschieben“ AUS → OK. Danach hier „${pendingTime.step < pendingTime.host.steps.length - 1 ? "Weiter" : "Fertig"}“ klicken.`;
  }
  function renderPending() {
    pendingBox.textContent = "";
    pendingBox.hidden = !pendingTime;
    if (!pendingTime) return;
    const steps = pendingTime.host.steps;
    const title = pendingTime.effectId === "speed-up" ? "Speed-Up" : "Rewind";
    createEl("strong", pendingBox, `${title} · Schritt ${pendingTime.step + 1} von ${steps.length}`);
    createEl("p", pendingBox, pendingStepText(), "time-pending-text");
    createEl("p", pendingBox, `Arbeitskopie: ${pendingTime.copyName}. Dein Original bleibt unverändert.`, "time-pending-note");
    const row = createEl("div", pendingBox, null, "time-pending-actions");
    const last = pendingTime.step >= steps.length - 1;
    const goBtn = createEl("button", row, last ? "Fertig" : "Weiter", "zoom-apply");
    goBtn.type = "button";
    goBtn.dataset.timeAction = last ? "finish" : "next";
    goBtn.addEventListener("click", () => run(() => (last ? finishPending() : nextPendingStep())));
    const cancelBtn = createEl("button", row, "Abbrechen", "small");
    cancelBtn.type = "button";
    cancelBtn.dataset.timeAction = "cancel";
    cancelBtn.title = "Zurück zum Original. Die Arbeitskopie bleibt mit „(abgebrochen)“ im Projekt.";
    cancelBtn.addEventListener("click", () => run(() => cancelPending()));
  }
  async function nextPendingStep() {
    if (!pendingTime) return;
    pendingTime.step++;
    const st = pendingTime.host.steps[pendingTime.step];
    const r = await call("timeSelect", pendingTime.projectId, pendingTime.copyId, { refs: st.refs });
    pendingTime.selectFailed = !!(r && r.manualSelect);
    renderPending();
    status(pendingStepText());
  }
  async function cancelPending() {
    if (!pendingTime) return;
    const p = pendingTime;
    const r = await call("timeCancel", p.projectId, p.copyId, { originalId: p.originalId });
    pendingTime = null;
    renderPending();
    if (r && r.seqId) {
      current = { ...current, seqId: r.seqId, seqName: r.seqName };
      renderContext();
    }
    status(`Abgebrochen. Original „${(r && r.seqName) || ""}“ ist wieder aktiv; die Kopie heißt jetzt „… (abgebrochen)“ und kann gelöscht werden.`);
  }
  async function finishPending() {
    if (!pendingTime) return;
    const p = pendingTime;
    const plan = p.plan;
    const tracksLabel = Array.isArray(p.host.tracks) && p.host.tracks.length ? p.host.tracks.join(" + ") : `V${p.gameIndex + 1}`;
    const tc = zoom.formatTimecode(plan.timelineStart, p.fps);
    const id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    if (p.effectId === "speed-up") {
      const r = await call("speedUpFinish", p.projectId, p.copyId, {
        segments: p.host.segments,
        freeze: p.host.freeze,
        audioTrim: p.host.audioTrim,
      });
      zoom.addZoomRecord({
        id, projectId: p.projectId, seqId: p.copyId, trackIndex: p.gameIndex, trackName: tracksLabel,
        type: "speed-up", param: "time", label: "Speed-Up",
        speed: Math.round(r.speed * 100) / 100, duration: plan.duration, newDuration: r.newDuration, delta: r.delta,
        facecamMode: plan.facecamMode, audioMode: plan.audioMode,
        timelineStart: plan.timelineStart, timelineEnd: plan.timelineStart + r.newDuration,
      });
      pendingTime = null;
      renderPending();
      renderList();
      showConfirmation("speed-up", tc);
      status(`Speed-Up (${String(Math.round(r.speed * 100) / 100).replace(".", ",")}×) auf ${tracksLabel} bei ${tc} fertig (${plan.duration.toFixed(2).replace(".", ",")} s → ${r.newDuration.toFixed(2).replace(".", ",")} s). Arbeitskopie: ${p.copyName}.`);
      return;
    }
    const r = await call("rewindFinish", p.projectId, p.copyId, {
      segments: p.host.segments,
      look: plan.look,
      glitchKeys: plan.glitchKeys,
      soundFile: plan.soundFile,
      soundGain: plan.soundGain,
    });
    zoom.addZoomRecord({
      id, projectId: p.projectId, seqId: p.copyId, trackIndex: p.gameIndex, trackName: tracksLabel,
      type: "rewind", param: "time", label: "Rewind",
      speed: plan.speed, duration: plan.duration, repeats: plan.repeats, replaySpeed: plan.replaySpeed,
      delta: r.delta, audioMode: plan.audioMode, look: plan.look,
      timelineStart: plan.timelineStart, timelineEnd: plan.timelineEnd + r.delta,
    });
    pendingTime = null;
    renderPending();
    renderList();
    showConfirmation("rewind", tc);
    const parts = [`Rewind auf ${tracksLabel} bei ${tc} fertig (Timeline +${r.delta.toFixed(2).replace(".", ",")} s).`];
    if (Array.isArray(r.soundTracks) && r.soundTracks.length) parts.push(`Rewind-Sound auf ${r.soundTracks.join(", ")}.`);
    if (r.note) parts.push(r.note);
    parts.push(`Arbeitskopie: ${p.copyName}.`);
    status(parts.join(" "));
  }

  async function removeEffectById(recordId) {
    const info = await call("playhead");
    current = info;
    renderContext();
    if (!info.seqId) throw Error("Zuerst die SHORT_-Timeline öffnen.");
    const items = zoom.zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId);
    const target = items.find((z) => z.id === recordId);
    if (!target) throw Error("Effekt im Verlauf nicht mehr gefunden.");
    if (zoom.paramOf(target) === "time") {
      zoom.removeZoomRecord(target.id);
      renderList();
      status(`Verlaufseintrag entfernt: ${target.label}. Speed-Up und Rewind stecken in der Arbeitskopie „${info.seqName}“ – dein Original-Short ist unverändert. Zum Zurückgehen das Original im Projektfenster öffnen.`);
      return;
    }
    const remainingOnTrack = items.filter(
      (z) => z.id !== target.id && z.trackIndex === target.trackIndex && zoom.paramOf(z) === zoom.paramOf(target),
    ).length;
    const hostResult =
      zoom.paramOf(target) === "opacity"
        ? await call("unflash", info.projectId, info.seqId, { trackIndex: target.trackIndex, clipNodeId: target.clipNodeId })
        : await call("unzoom", info.projectId, info.seqId, {
            trackIndex: target.trackIndex,
            clipNodeId: target.clipNodeId,
            keys: target.keys,
            remainingCount: remainingOnTrack,
            param: zoom.paramOf(target),
            base: target.base || null,
            keepKeys: zoom.keepKeysFor(items, target),
          });
    zoom.removeZoomRecord(target.id);
    renderList();
    status(
      `Effekt entfernt: ${target.label} auf ${target.trackName}.` +
        (hostResult && hostResult.note ? " " + hostResult.note : ""),
    );
  }

  async function changeEffectDuration(recordId, newDuration) {
    const info = await call("playhead");
    current = info;
    renderContext();
    if (!info.seqId) throw Error("Zuerst die SHORT_-Timeline öffnen.");
    const items = zoom.zoomsForSequence(zoom.readZooms(), info.projectId, info.seqId);
    const target = items.find((z) => z.id === recordId);
    if (!target) throw Error("Effekt im Verlauf nicht mehr gefunden.");
    const eff = zoom.getEffect(target.type);
    const clean = zoom.validateParams(target.type, target.strength, newDuration);
    const isFlash = zoom.paramOf(target) === "opacity";
    const resolved = await resolveShortLayout(info, target.role || eff.role);
    const fallbackGame = info.tracks && info.tracks[5] && info.tracks[5].clip ? 5 : 2;
    const refIndex = isFlash ? (resolved.gameIndex !== null ? resolved.gameIndex : fallbackGame) : target.trackIndex;
    const trackInfo = info.tracks && info.tracks[refIndex];
    if (!trackInfo || !trackInfo.exists || trackInfo.clipCount !== 1 || !trackInfo.clip) {
      throw Error(`Clip auf V${refIndex + 1} für Dauer-Änderung nicht gefunden.`);
    }
    const others = items.filter((z) => z.id !== target.id);
    const newPlan = zoom.planZoom({
      effectId: target.type,
      strength: target.strength,
      duration: clean.duration,
      playhead: target.timelineStart,
      clip: trackInfo.clip,
      fps: info.fps,
      existing: others,
      trackIndex: target.trackIndex,
      anchor: target.anchor || null,
      steps: target.steps,
      duty: target.duty,
      freq: target.freq,
      ease: target.ease,
    });
    const remainingOnTrack = others.filter(
      (z) => z.trackIndex === target.trackIndex && zoom.paramOf(z) === zoom.paramOf(target),
    ).length;
    let oldPlan = null;
    try {
      oldPlan = zoom.planZoom({
        effectId: target.type,
        strength: target.strength,
        duration: target.duration,
        playhead: target.timelineStart,
        clip: trackInfo.clip,
        fps: info.fps,
        existing: others,
        trackIndex: target.trackIndex,
        anchor: target.anchor || null,
        steps: target.steps,
        duty: target.duty,
        freq: target.freq,
        ease: target.ease,
      });
    } catch (_) {
      oldPlan = null;
    }
    if (isFlash) {
      if (!resolved.dir) throw Error("Flash-Medienordner nicht gefunden.");
      const file = flashImage(resolved.dir, info.frameWidth || 1080, info.frameHeight || 1920);
      await call("unflash", info.projectId, info.seqId, { trackIndex: target.trackIndex, clipNodeId: target.clipNodeId });
      let hostResult;
      try {
        hostResult = await call("flash", info.projectId, info.seqId, Object.assign({}, newPlan, { file }));
      } catch (err) {
        let restored = null;
        if (oldPlan) {
          try {
            restored = await call("flash", info.projectId, info.seqId, Object.assign({}, oldPlan, { file }));
          } catch (_) {
            restored = null;
          }
        }
        if (restored) {
          zoom.updateZoomRecord(target.id, {
            clipNodeId: restored.clipNodeId || target.clipNodeId,
          });
          renderList();
          throw Error(`Dauer-Änderung fehlgeschlagen (${err.message}). Alter Effekt wurde wiederhergestellt.`);
        }
        zoom.removeZoomRecord(target.id);
        renderList();
        throw Error(`Dauer-Änderung fehlgeschlagen (${err.message}). Alter Effekt konnte nicht wiederhergestellt werden und wurde aus dem Verlauf entfernt.`);
      }
      zoom.updateZoomRecord(target.id, {
        clipNodeId: (hostResult && hostResult.clipNodeId) || newPlan.clipNodeId,
        duration: newPlan.duration,
        timelineEnd: newPlan.timelineEnd,
        clipEnd: newPlan.clipEnd,
        keys: newPlan.keys.map((k) => k.time),
        shortened: newPlan.shortened,
      });
    } else {
      await call("unzoom", info.projectId, info.seqId, {
        trackIndex: target.trackIndex,
        clipNodeId: target.clipNodeId,
        keys: target.keys,
        remainingCount: remainingOnTrack,
        param: zoom.paramOf(target),
        base: target.base || null,
        keepKeys: zoom.keepKeysFor(items, target),
      });
      let hostResult;
      try {
        hostResult = await call("zoom", info.projectId, info.seqId, Object.assign({}, newPlan, { role: target.role || eff.role }));
      } catch (err) {
        let restored = null;
        if (oldPlan) {
          try {
            restored = await call("zoom", info.projectId, info.seqId, Object.assign({}, oldPlan, { role: target.role || eff.role }));
          } catch (_) {
            restored = null;
          }
        }
        if (restored) {
          zoom.updateZoomRecord(target.id, {
            clipNodeId: restored.clipNodeId || target.clipNodeId,
            base: restored.base || target.base || null,
          });
          renderList();
          throw Error(`Dauer-Änderung fehlgeschlagen (${err.message}). Alter Effekt wurde wiederhergestellt.`);
        }
        zoom.removeZoomRecord(target.id);
        renderList();
        throw Error(`Dauer-Änderung fehlgeschlagen (${err.message}). Alter Effekt konnte nicht wiederhergestellt werden und wurde aus dem Verlauf entfernt.`);
      }
      zoom.updateZoomRecord(target.id, {
        clipNodeId: (hostResult && hostResult.clipNodeId) || newPlan.clipNodeId,
        base: (hostResult && hostResult.base) || target.base || null,
        duration: newPlan.duration,
        timelineEnd: newPlan.timelineEnd,
        clipEnd: newPlan.clipEnd,
        keys: newPlan.keys.map((k) => k.time),
        shortened: newPlan.shortened,
      });
    }
    renderList();
    status(`Dauer geändert: ${target.label} auf ${target.trackName} → ${newPlan.duration.toFixed(2).replace(".", ",")} s.`);
  }

  async function undoLast() {
    const info = await call("playhead");
    current = info;
    renderContext();
    if (!info.seqId) throw Error("Zuerst die SHORT_-Timeline öffnen.");
    const items = zoom.zoomsForSequence(
      zoom.readZooms(),
      info.projectId,
      info.seqId,
    );
    if (!items.length) throw Error("Kein eigener Effekt im aktiven Short vorhanden.");
    const last = items[items.length - 1];
    await removeEffectById(last.id);
    status(
      `Effekt rückgängig gemacht: ${last.label} auf ${last.trackName}.`,
    );
  }

  refreshBtn.addEventListener("click", () => run(() => refresh(false)));
  undoBtn.addEventListener("click", () => run(undoLast));

  renderList();

  return {
    onShow() {
      prefs = zoom.readPrefs();
      targetPrefs = zoom.readTargetPrefs();
      timePrefs = speed.readTimePrefs();
      syncUIFromPrefs();
      syncTimeUIFromPrefs();
      renderPresetOptions();
      renderList();
      run(() => refresh(true));
    },
    refresh: () => run(() => refresh(false)),
  };
}

module.exports = { initEffectsTab };
