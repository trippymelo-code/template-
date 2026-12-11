// 0.2.0: Eigenständiges UI-Modul für den Tab „Effekte“ (Zoom-Bibliothek).
const { call } = require("./bridge");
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

  const zoomSection = createEl("section", sectionsHost, null, "effects-section");
  zoomSection.dataset.section = "zoom";
  createEl("h2", zoomSection, "Zoom");

  const cardsHost = createEl("div", zoomSection, null, "zoom-cards");
  const inputs = new Map();

  for (const eff of zoom.EFFECTS) {
    const card = createEl("div", cardsHost, null, "zoom-card");
    card.dataset.effect = eff.id;

    const head = createEl("div", card, null, "zoom-card-head");
    createEl("strong", head, eff.name);
    createEl("span", head, eff.trackLabel, "track-badge");

    const fields = createEl("div", card, null, "zoom-fields");

    const sWrap = createEl("label", fields, null, "zoom-field");
    createEl("span", sWrap, "Stärke (%)");
    const sInput = createEl("input", sWrap);
    sInput.type = "number";
    sInput.min = String(zoom.LIMITS.minStrength);
    sInput.max = String(zoom.LIMITS.maxStrength);
    sInput.step = "1";
    sInput.value = String(prefs[eff.id].strength);
    sInput.setAttribute("aria-label", eff.name + " Stärke (%)");

    const dWrap = createEl("label", fields, null, "zoom-field");
    createEl("span", dWrap, "Dauer (s)");
    const dInput = createEl("input", dWrap);
    dInput.type = "number";
    dInput.min = String(zoom.LIMITS.minDuration);
    dInput.max = String(zoom.LIMITS.maxDuration);
    dInput.step = "0.05";
    dInput.value = String(prefs[eff.id].duration);
    dInput.setAttribute("aria-label", eff.name + " Dauer (s)");

    const applyBtn = createEl("button", card, "Anwenden", "zoom-apply");
    applyBtn.type = "button";
    applyBtn.dataset.applyEffect = eff.id;

    const persistInput = () => {
      const sv = Number(String(sInput.value).replace(",", "."));
      const dv = Number(String(dInput.value).replace(",", "."));
      try {
        const clean = zoom.validateParams(eff.id, sv, dv);
        prefs[eff.id] = { strength: clean.strength, duration: clean.duration };
        zoom.savePrefs(prefs);
      } catch (ignore) {}
    };
    sInput.addEventListener("input", persistInput);
    dInput.addEventListener("input", persistInput);

    applyBtn.addEventListener("click", () => run(() => applyEffect(eff.id)));
    inputs.set(eff.id, { sInput, dInput, applyBtn });
  }

  const historySection = createEl("section", sectionsHost, null, "effects-section");
  historySection.dataset.section = "zoom-history";
  const histHead = createEl("div", historySection, null, "zoom-history-head");
  createEl("h2", histHead, "Gesetzte Zooms");
  const undoBtn = createEl("button", histHead, "Letzten Zoom rückgängig", "small");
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
          ? "Noch keine Zooms in diesem Short."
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
      const durText = Number(z.duration).toFixed(2).replace(".", ",");
      createEl("strong", li, z.label);
      createEl(
        "span",
        li,
        `${z.trackName} · ${zoom.formatTimecode(z.timelineStart, fps)} · +${z.strength} % (${durText} s)`,
      );
    }
  }

  async function resolveShortLayout(info, role) {
    try {
      const c = await update.context({ id: info.projectId, seqId: info.seqId });
      const trackIndex = role === "face" ? c.T.face : c.T.game;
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
      return { trackIndex, anchor };
    } catch (ignore) {
      return { trackIndex: null, anchor: null };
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
    const trackInfo = info.tracks && info.tracks[trackIndex];
    if (!trackInfo || !trackInfo.exists)
      throw Error(`Bildspur ${trackName} fehlt im aktiven Short.`);
    if (trackInfo.locked)
      throw Error(`Bildspur ${trackName} ist gesperrt. Spur zuerst entsperren.`);
    if (trackInfo.clipCount !== 1 || !trackInfo.clip)
      throw Error(
        `Auf ${trackName} muss genau ein Clip liegen (gefunden: ${trackInfo.clipCount || 0}).`,
      );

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

    const hostResult = await call("zoom", info.projectId, info.seqId, plan);
    const record = {
      id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      projectId: info.projectId,
      seqId: info.seqId,
      trackIndex: plan.trackIndex,
      trackName: plan.trackName,
      clipNodeId: (hostResult && hostResult.clipNodeId) || plan.clipNodeId,
      type: plan.effectId,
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

    const parts = [
      `${plan.label} auf ${plan.trackName} bei ${zoom.formatTimecode(plan.timelineStart, info.fps)} gesetzt.`,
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
    if (!items.length) throw Error("Kein eigener Zoom im aktiven Short vorhanden.");
    const last = items[items.length - 1];
    const remainingOnTrack = items.filter(
      (z) => z.id !== last.id && z.trackIndex === last.trackIndex,
    ).length;
    const hostResult = await call("unzoom", info.projectId, info.seqId, {
      trackIndex: last.trackIndex,
      clipNodeId: last.clipNodeId,
      keys: last.keys,
      remainingCount: remainingOnTrack,
    });
    zoom.removeZoomRecord(last.id);
    renderList();
    status(
      `Zoom rückgängig gemacht: ${last.label} auf ${last.trackName}.` +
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
        pair.dInput.value = String(prefs[eff.id].duration);
      }
      renderList();
      run(() => refresh(true));
    },
    refresh: () => run(() => refresh(false)),
  };
}

module.exports = { initEffectsTab };
