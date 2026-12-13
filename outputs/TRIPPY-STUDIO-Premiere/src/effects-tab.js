// 0.2.0: Eigenständiges UI-Modul für den Tab „Effekte“ (Zoom-Bibliothek).
// 0.2.2: Gemeinsame Effekt-Bibliothek: Abschnitt „Zoom“ und Abschnitt „Effekte“ (Shake, Pop, Flash), eine Liste.
const { call, disk, path } = require("./bridge");
const { tga } = require("./core/artwork");
const update = require("./update");
const model = require("./core/model");
const zoom = require("./core/zoom");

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

  const bar = createEl("div", root, null, "effects-bar");
  const contextText = createEl("span", bar, "Noch nicht abgefragt", "effects-context");
  contextText.id = "effectsContext";
  const refreshBtn = createEl("button", bar, "Aktualisieren", "small");
  refreshBtn.id = "effectsRefresh";
  refreshBtn.type = "button";

  // Modulare Abschnittsstruktur: später kommen hier weitere Abschnitte (SFX, Memes) hinzu.
  const sectionsHost = createEl("div", root, null, "effects-sections");

  const inputs = new Map();
  const confirmTimers = new Map();
  const groups = [
    { id: "zoom", title: "Zoom" },
    { id: "effect", title: "Effekte" },
  ];
  const cardHosts = {};
  for (const grp of groups) {
    const section = createEl("section", sectionsHost, null, "effects-section");
    section.dataset.section = grp.id;
    createEl("h2", section, grp.title);
    cardHosts[grp.id] = createEl("div", section, null, "zoom-cards");
  }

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
    createEl("span", head, eff.trackLabel, "track-badge");

    const body = createEl("div", card, null, "zoom-card-body");
    const controls = createEl("div", body, null, "zoom-controls");

    const sStep = L.minStrength < 1 ? "0.5" : "1";
    const sLabelText = (eff.strengthLabel || "Stärke (%)").replace(/\s*\(%\)\s*$/, "");
    const sRow = createEl("div", controls, null, "zoom-param-row");
    createEl("span", sRow, sLabelText, "zoom-param-label");
    const sRange = createEl("input", sRow, null, "zoom-slider");
    sRange.type = "range";
    sRange.min = String(L.minStrength);
    sRange.max = String(L.maxStrength);
    sRange.step = sStep;
    sRange.value = String(prefs[eff.id].strength);
    sRange.dataset.param = "strength";
    sRange.setAttribute("aria-label", eff.name + " " + sLabelText + " Regler");

    const sValWrap = createEl("span", sRow, null, "zoom-num-wrap");
    const sInput = createEl("input", sValWrap, null, "zoom-num");
    sInput.type = "number";
    sInput.min = String(L.minStrength);
    sInput.max = String(L.maxStrength);
    sInput.step = sStep;
    sInput.value = String(prefs[eff.id].strength);
    sInput.dataset.param = "strength";
    sInput.setAttribute("aria-label", eff.name + " " + (eff.strengthLabel || "Stärke (%)"));
    createEl("span", sValWrap, "%", "zoom-unit");

    const dRow = createEl("div", controls, null, "zoom-param-row");
    createEl("span", dRow, "Zeit", "zoom-param-label");
    const dRange = createEl("input", dRow, null, "zoom-slider");
    dRange.type = "range";
    dRange.min = String(L.minDuration);
    dRange.max = String(L.maxDuration);
    dRange.step = "0.05";
    dRange.value = String(prefs[eff.id].duration);
    dRange.dataset.param = "duration";
    dRange.setAttribute("aria-label", eff.name + " Zeit (s) Regler");

    const dValWrap = createEl("span", dRow, null, "zoom-num-wrap");
    const dInput = createEl("input", dValWrap, null, "zoom-num");
    dInput.type = "number";
    dInput.min = String(L.minDuration);
    dInput.max = String(L.maxDuration);
    dInput.step = "0.05";
    dInput.value = String(prefs[eff.id].duration);
    dInput.dataset.param = "duration";
    dInput.setAttribute("aria-label", eff.name + " Zeit (s)");
    createEl("span", dValWrap, "s", "zoom-unit");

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
        prefs[eff.id] = { strength: clean.strength, duration: clean.duration };
        zoom.savePrefs(prefs);
      } catch (ignore) {}
    };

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
    inputs.set(eff.id, { sInput, sRange, dInput, dRange, applyBtn, confirmEl });
  }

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
      const li = createEl("li", listEl, null, "zoom-item");
      const vis = EFFECT_VISUALS[z.type];
      if (vis) li.style.setProperty("--eff-accent", vis.color);
      const durText = Number(z.duration).toFixed(2).replace(".", ",");
      createEl("strong", li, z.label);
      createEl(
        "span",
        li,
        `${z.trackName} · ${zoom.formatTimecode(z.timelineStart, fps)} · ${zoom.paramOf(z) === "scale" ? "+" : ""}${String(z.strength).replace(".", ",")} % (${durText} s)`,
      );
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
      let anchor = null;
      if (role === "face") {
        const gameClip = c.clip("v" + (c.T.game + 1));
        const faceClip =
          c.old.camSource === "Separater Clip" ? c.clip("v" + (c.T.face + 1)) : null;
        if (gameClip) {
          const g = model.layout(c.old, gameClip, faceClip);
          if (g && g.face && g.face.rect) anchor = zoom.cropAnchor(g.face.rect);
        }
      }
      return { trackIndex, anchor, gameIndex: c.T.game, dir: c.dir };
    } catch (ignore) {
      return { trackIndex: null, anchor: null, gameIndex: null, dir: null };
    }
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
    prefs[effectId] = { strength: clean.strength, duration: clean.duration };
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
    const trackIndex =
      resolved.trackIndex !== null ? resolved.trackIndex : eff.defaultTrack;
    const trackName = "V" + (trackIndex + 1);
    const isFlash = eff.role === "flash";
    // Flash: Bezug für Abspielposition und Länge ist der Gameplay-Clip; die Flash-Spur darf noch fehlen.
    const refIndex = isFlash ? (resolved.gameIndex !== null ? resolved.gameIndex : 2) : trackIndex;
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

    const existing = zoom.zoomsForSequence(
      zoom.readZooms(),
      info.projectId,
      info.seqId,
    );
    const plan = zoom.planZoom({
      effectId,
      strength: clean.strength,
      duration: clean.duration,
      playhead: info.playhead,
      clip: trackInfo.clip,
      fps: info.fps,
      existing,
      trackIndex,
      anchor: resolved.anchor,
    });

    let hostResult;
    if (isFlash) {
      if (!resolved.dir)
        throw Error("Flash braucht einen mit TRIPPY STUDIO erstellten Short (Medienordner nicht gefunden).");
      const file = flashImage(resolved.dir, info.frameWidth || 1080, info.frameHeight || 1920);
      hostResult = await call("flash", info.projectId, info.seqId, Object.assign({}, plan, { file }));
    } else {
      hostResult = await call("zoom", info.projectId, info.seqId, plan);
    }
    const record = {
      id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      projectId: info.projectId,
      seqId: info.seqId,
      trackIndex: plan.trackIndex,
      trackName: plan.trackName,
      clipNodeId: (hostResult && hostResult.clipNodeId) || plan.clipNodeId,
      type: plan.effectId,
      param: plan.param,
      base: (hostResult && hostResult.base) || null,
      label: plan.label,
      strength: plan.strength,
      duration: plan.duration,
      timelineStart: plan.timelineStart,
      timelineEnd: plan.timelineEnd,
      clipStart: plan.clipStart,
      clipEnd: plan.clipEnd,
      keys: plan.keys.map((k) => k.time),
      shortened: plan.shortened,
    };
    zoom.addZoomRecord(record);
    renderList();

    const tc = zoom.formatTimecode(plan.timelineStart, info.fps);
    showConfirmation(effectId, tc);

    const parts = [
      `${plan.label} auf ${plan.trackName} bei ${tc} gesetzt.`,
    ];
    if (plan.shortened) {
      parts.push(
        `Auf Clipende gekürzt (${plan.duration.toFixed(2).replace(".", ",")} s statt ${plan.requestedDuration.toFixed(2).replace(".", ",")} s).`,
      );
    }
    if (hostResult && hostResult.note) parts.push(hostResult.note);
    status(parts.join(" "));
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
    const remainingOnTrack = items.filter(
      (z) => z.id !== last.id && z.trackIndex === last.trackIndex && zoom.paramOf(z) === zoom.paramOf(last),
    ).length;
    const hostResult =
      zoom.paramOf(last) === "opacity"
        ? await call("unflash", info.projectId, info.seqId, { trackIndex: last.trackIndex, clipNodeId: last.clipNodeId })
        : await call("unzoom", info.projectId, info.seqId, {
            trackIndex: last.trackIndex,
            clipNodeId: last.clipNodeId,
            keys: last.keys,
            remainingCount: remainingOnTrack,
            param: zoom.paramOf(last),
            base: last.base || null,
          });
    zoom.removeZoomRecord(last.id);
    renderList();
    status(
      `Effekt rückgängig gemacht: ${last.label} auf ${last.trackName}.` +
        (hostResult && hostResult.note ? " " + hostResult.note : ""),
    );
  }

  refreshBtn.addEventListener("click", () => run(() => refresh(false)));
  undoBtn.addEventListener("click", () => run(undoLast));

  renderList();

  return {
    onShow() {
      prefs = zoom.readPrefs();
      for (const eff of zoom.EFFECTS) {
        const pair = inputs.get(eff.id);
        if (!pair) continue;
        pair.sInput.value = String(prefs[eff.id].strength);
        pair.sRange.value = String(prefs[eff.id].strength);
        pair.dInput.value = String(prefs[eff.id].duration);
        pair.dRange.value = String(prefs[eff.id].duration);
      }
      renderList();
      run(() => refresh(true));
    },
    refresh: () => run(() => refresh(false)),
  };
}

module.exports = { initEffectsTab };
