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
    const card = createEl("div", cardHosts[eff.group] || cardHosts.zoom, null, "zoom-card");
    card.dataset.effect = eff.id;

    const head = createEl("div", card, null, "zoom-card-head");
    createEl("strong", head, eff.name);
    createEl("span", head, eff.trackLabel, "track-badge");

    const fields = createEl("div", card, null, "zoom-fields");

    const sWrap = createEl("label", fields, null, "zoom-field");
    createEl("span", sWrap, eff.strengthLabel || "Stärke (%)");
    const sInput = createEl("input", sWrap);
    sInput.type = "number";
    sInput.min = String(L.minStrength);
    sInput.max = String(L.maxStrength);
    sInput.step = L.minStrength < 1 ? "0.5" : "1";
    sInput.value = String(prefs[eff.id].strength);
    sInput.setAttribute("aria-label", eff.name + " " + (eff.strengthLabel || "Stärke (%)"));

    const dWrap = createEl("label", fields, null, "zoom-field");
    createEl("span", dWrap, "Dauer (s)");
    const dInput = createEl("input", dWrap);
    dInput.type = "number";
    dInput.min = String(L.minDuration);
    dInput.max = String(L.maxDuration);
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
      const durText = Number(z.duration).toFixed(2).replace(".", ",");
      createEl("strong", li, z.label);
      createEl(
        "span",
        li,
        `${z.trackName} · ${zoom.formatTimecode(z.timelineStart, fps)} · ${zoom.paramOf(z) === "scale" ? "+" : ""}${String(z.strength).replace(".", ",")} % (${durText} s)`,
      );
    }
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
        pair.dInput.value = String(prefs[eff.id].duration);
      }
      renderList();
      run(() => refresh(true));
    },
    refresh: () => run(() => refresh(false)),
  };
}

module.exports = { initEffectsTab };
