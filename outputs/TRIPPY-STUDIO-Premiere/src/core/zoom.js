// 0.2.0: Reine Zoom-Logik ohne Premiere-Abhängigkeit (Effekte, Keyframe-Pläne, Validierung, Persistenz).
// 0.2.2: Gemeinsame Effekt-Bibliothek: Zooms (group "zoom") und Effekte Shake, Pop, Flash (group "effect").
// param: welcher Wert animiert wird ("scale" = Transform-Skalierung, "position" = Transform-Position,
// "opacity" = Deckkraft des Flash-Standbilds auf eigener Spur). Überschneidungen gelten je Spur und param.
const ZOOMS_KEY = "trippy.zooms.v1";
const PREFS_KEY = "trippy.effects.prefs.v1";
const EFFECT_PRESETS_KEY = "trippy.effects.presets.v1";
const TARGET_PREFS_KEY = "trippy.effects.target.v1";

const LIMITS = {
  minStrength: 5,
  maxStrength: 100,
  minDuration: 0.1,
  maxDuration: 5.0,
  minClipRemaining: 0.05,
};

const EFFECTS = [
  {
    id: "punch-in",
    name: "Punch-In",
    role: "game",
    defaultTrack: 2,
    trackLabel: "V6 (Gameplay)",
    strength: 20,
    duration: 0.5,
    group: "zoom",
    param: "scale",
    mode: "punch",
    description: "Harter Sprung auf +Stärke, halten, hart zurück.",
  },
  {
    id: "smooth-zoom",
    name: "Smooth Zoom",
    role: "game",
    defaultTrack: 2,
    trackLabel: "V6 (Gameplay)",
    strength: 15,
    duration: 1.0,
    group: "zoom",
    param: "scale",
    mode: "smooth",
    rampInRatio: 0.3,
    rampOutRatio: 0.3,
    description: "Weich rein, halten, weich zurück.",
  },
  {
    id: "reaction-zoom",
    name: "Reaction Zoom",
    role: "face",
    defaultTrack: 1,
    trackLabel: "V2 (Facecam)",
    strength: 25,
    duration: 1.0,
    group: "zoom",
    param: "scale",
    mode: "smooth",
    rampInRatio: 0.15,
    rampOutRatio: 0.15,
    description: "Schnell rein, halten, schnell zurück auf Facecam.",
  },
  {
    id: "shake",
    name: "Shake",
    role: "game",
    defaultTrack: 2,
    trackLabel: "V6 (Gameplay)",
    group: "effect",
    param: "position",
    mode: "shake",
    strength: 3,
    duration: 0.4,
    strengthLabel: "Ausschlag (%)",
    limits: { minStrength: 0.5, maxStrength: 20, minDuration: 0.1, maxDuration: 2.0 },
    description: "Bild wackelt um die Ausgangsposition und kommt zur Ruhe.",
  },
  {
    id: "pop",
    name: "Pop",
    role: "game",
    defaultTrack: 2,
    trackLabel: "V6 (Gameplay)",
    group: "effect",
    param: "scale",
    mode: "pop",
    strength: 12,
    duration: 0.35,
    limits: { minStrength: 2, maxStrength: 50, minDuration: 0.15, maxDuration: 1.5 },
    description: "Kurz aufploppen, leicht zurückfedern, wieder 100 %.",
  },
  {
    id: "flash",
    name: "Flash",
    role: "flash",
    defaultTrack: 11,
    trackLabel: "V12 (Flash)",
    group: "effect",
    param: "opacity",
    mode: "flash",
    strength: 80,
    duration: 0.3,
    strengthLabel: "Helligkeit (%)",
    limits: { minStrength: 10, maxStrength: 100, minDuration: 0.1, maxDuration: 2.0 },
    description: "Weißer Blitz über dem ganzen Bild, blendet aus.",
  },
  {
    id: "flash-pulse", name: "Dreifach-Flash", role: "flash", defaultTrack: 11,
    trackLabel: "V12 (Flash)", group: "effect", param: "opacity", mode: "flash",
    strength: 55, duration: 1.5, steps: 3, duty: 55, strengthLabel: "Helligkeit (%)",
    limits: { minStrength: 10, maxStrength: 100, minDuration: 0.3, maxDuration: 5 },
    description: "Mehrstufige Lichtimpulse mit einstellbarer Anzahl, Intensität und Timing. Enthält blinkendes Licht.",
  },
];

const limitsOf = (effect) => Object.assign({}, LIMITS, (effect && effect.limits) || {});
const paramOf = (record) => (record && record.param) || "scale";

const round6 = (v) => Math.round(v * 1e6) / 1e6;

function getEffect(id) {
  return EFFECTS.find((e) => e.id === id) || null;
}

function validateParams(effectId, strength, duration) {
  const effect = getEffect(effectId);
  if (!effect) throw Error("Unbekannter Effekt: " + effectId);
  const L = limitsOf(effect);
  const num = (v) => String(v).replace(".", ",");
  // Dauer: ganze Zahlen und eine Nachkommastelle erscheinen mit einer Nachkommastelle (5 -> "5,0", 1.5 -> "1,5"),
  // zweite Nachkommastellen werden nicht abgeschnitten (0.15 -> "0,15").
  const numDur = (v) => {
    const str = String(v);
    const dec = str.includes(".") ? str.split(".")[1].length : 0;
    return dec > 1 ? str.replace(".", ",") : Number(v).toFixed(1).replace(".", ",");
  };
  const s = Number(strength);
  const d = Number(duration);
  if (!Number.isFinite(s) || s < L.minStrength || s > L.maxStrength) {
    throw Error(
      `${effect.name}: Stärke muss zwischen ${num(L.minStrength)} % und ${num(L.maxStrength)} % liegen.`,
    );
  }
  if (!Number.isFinite(d) || d < L.minDuration || d > L.maxDuration) {
    throw Error(
      `${effect.name}: Dauer muss zwischen ${numDur(L.minDuration)} s und ${numDur(L.maxDuration)} s liegen.`,
    );
  }
  return { effect, strength: round6(s), duration: round6(d) };
}

function checkOverlap(existing, start, end, trackIndex, param) {
  const eps = 0.001;
  for (const z of existing || []) {
    if (trackIndex !== undefined && z.trackIndex !== trackIndex) continue;
    if (param !== undefined && paramOf(z) !== param) continue;
    // Nur echte Überschneidung melden: Aneinandergrenzen (start === timelineEnd) ist erlaubt,
    // ebenso eine Rundungsüberlappung bis eps Sekunden.
    const overlap = Math.min(end, z.timelineEnd) - Math.max(start, z.timelineStart);
    if (overlap > eps) {
      return z;
    }
  }
  return null;
}

// 0.2.3: Keyframe-Zeiten aller ANDEREN Einträge derselben Spur und desselben params.
// Aneinandergrenzende Effekte teilen einen gemeinsamen Keyframe; der darf beim Rückgängigmachen nicht gelöscht werden.
function keepKeysFor(items, rec) {
  const out = [];
  if (!rec) return out;
  const param = paramOf(rec);
  for (const z of items || []) {
    if (!z) continue;
    if (rec.id !== undefined && z.id === rec.id) continue;
    if (rec.trackIndex !== undefined && z.trackIndex !== rec.trackIndex) continue;
    if (paramOf(z) === "time") continue;
    if (paramOf(z) !== param) continue;
    for (const k of z.keys || []) {
      const t = typeof k === "number" ? k : (k && typeof k === "object" && typeof k.time === "number" ? k.time : NaN);
      if (Number.isFinite(t)) out.push(t);
    }
  }
  return out;
}

function cropAnchor(rect) {
  if (!Array.isArray(rect) || rect.length < 4) return null;
  const [l, t, w, h] = rect.map(Number);
  if (![l, t, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return [round6(l + w / 2), round6(t + h / 2)];
}

function formatTimecode(sec, fps = 60) {
  const rate = Number.isFinite(fps) && fps > 0 ? Math.round(fps) : 60;
  const totalFrames = Math.max(0, Math.round((Number(sec) || 0) * rate));
  const ff = totalFrames % rate;
  const totalSec = Math.floor(totalFrames / rate);
  const ss = totalSec % 60;
  const mm = Math.floor(totalSec / 60) % 60;
  const hh = Math.floor(totalSec / 3600);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

// Shake: Versätze in Anteilen der Bildbreite/-höhe um die Ausgangsposition, etwa 24 Ausschläge pro Sekunde,
// abklingend, letzter Keyframe wieder exakt auf der Ausgangsposition. Feste Folge statt Zufall (gleiches Ergebnis
// bei gleichem Aufruf, testbar).
const SHAKE_PATTERN = [[1, 0.35], [-0.8, -0.6], [0.55, 0.9], [-1, 0.15], [0.3, -0.95], [-0.45, 0.7], [0.9, -0.3], [-0.6, -0.8]];
function shakeKeys(start, duration, strength, freq = 24) {
  const hz = Number.isFinite(Number(freq)) ? Math.max(8, Math.min(40, Math.round(Number(freq)))) : 24;
  const steps = Math.max(3, Math.round(duration * hz));
  const amp = strength / 100;
  const keys = [{ time: start, value: [0, 0], interp: "linear" }];
  for (let i = 1; i < steps; i++) {
    const decay = 1 - i / steps;
    const [px, py] = SHAKE_PATTERN[(i - 1) % SHAKE_PATTERN.length];
    keys.push({ time: round6(start + (duration * i) / steps), value: [round6(px * amp * decay), round6(py * amp * decay * 0.6)], interp: "linear" });
  }
  keys.push({ time: round6(start + duration), value: [0, 0], interp: "linear" });
  return keys;
}

function planZoom(opts) {
  const { effect, strength, duration } = validateParams(
    opts.effectId,
    opts.strength,
    opts.duration,
  );
  const trackIndex =
    opts.trackIndex !== undefined ? opts.trackIndex : effect.defaultTrack;
  const trackName = "V" + (trackIndex + 1);
  // Flash liegt auf einer eigenen Spur: Bezug ist der Gameplay-Clip (Abspielposition muss im Short liegen),
  // die Keyframes sind relativ zum neuen Standbild (Start 0).
  const clip = opts.clip;
  if (
    !clip ||
    ![clip.start, clip.end, clip.inPoint].every(Number.isFinite) ||
    clip.end <= clip.start
  ) {
    throw Error(`Kein gültiger Clip auf ${trackName} gefunden.`);
  }
  const playhead = Number(opts.playhead);
  if (!Number.isFinite(playhead)) {
    throw Error("Playhead-Position konnte nicht gelesen werden.");
  }
  if (playhead < clip.start - 0.001 || playhead >= clip.end - 0.001) {
    throw Error(`Playhead liegt außerhalb des Clips auf ${trackName}.`);
  }
  const fps = Number.isFinite(opts.fps) && opts.fps > 0 ? opts.fps : 60;
  const frameStep = 1 / fps;
  const remaining = clip.end - playhead;
  const minRequired = Math.max(LIMITS.minClipRemaining, frameStep * 2);
  if (remaining < minRequired) {
    throw Error(
      `Clip auf ${trackName} ist ab dem Playhead zu kurz für einen Zoom (Restdauer ${remaining.toFixed(2).replace(".", ",")} s).`,
    );
  }

  let actualDuration = duration;
  let shortened = false;
  if (actualDuration > remaining) {
    actualDuration = round6(remaining);
    shortened = true;
  }

  const timelineStart = round6(playhead);
  const timelineEnd = round6(playhead + actualDuration);
  const conflict = checkOverlap(
    opts.existing,
    timelineStart,
    timelineEnd,
    trackIndex,
    effect.param,
  );
  if (conflict) {
    throw Error(
      `Überschneidung auf ${trackName} mit vorhandenem ${conflict.label || "Effekt"} (${formatTimecode(conflict.timelineStart, fps)}). Playhead versetzen oder den vorherigen Effekt rückgängig machen.`,
    );
  }

  // Keyframe-Zeiten sind clipbezogen (wie animate() in host.jsx: t0 = clip.inPoint).
  const clipStart = effect.mode === "flash" ? 0 : round6(playhead - clip.start + clip.inPoint);
  const clipEnd = round6(clipStart + actualDuration);
  const peak = round6(100 + strength);
  let keys;
  const flashSteps = effect.id === "flash-pulse"
    ? Math.max(2, Math.min(6, Math.round(Number(opts.steps) || effect.steps || 3)))
    : undefined;
  const flashDuty = effect.id === "flash-pulse"
    ? Math.max(20, Math.min(85, Math.round(Number(opts.duty) || effect.duty || 55)))
    : undefined;
  const shakeFreq = effect.mode === "shake"
    ? Math.max(8, Math.min(40, Math.round(Number(opts.freq) || 24)))
    : undefined;
  const easeMode = effect.mode === "smooth"
    ? (["linear", "smooth", "bounce"].includes(opts.ease) ? opts.ease : "smooth")
    : undefined;

  if (effect.mode === "shake") {
    keys = shakeKeys(clipStart, actualDuration, strength, shakeFreq);
  } else if (effect.mode === "pop") {
    const under = round6(100 - strength * 0.25);
    keys = [
      { time: clipStart, value: 100, interp: "bezier" },
      { time: round6(clipStart + actualDuration * 0.35), value: peak, interp: "bezier" },
      { time: round6(clipStart + actualDuration * 0.7), value: under, interp: "bezier" },
      { time: clipEnd, value: 100, interp: "bezier" },
    ];
  } else if (effect.id === "flash-pulse") {
    if (shortened) throw Error(`Für ${flashSteps} Impulse die Dauer verkürzen oder den Abspielkopf früher setzen.`);
    const dutyFrac = flashDuty / 100;
    const riseFrac = round6(Math.max(0.05, dutyFrac * 0.27));
    const fallFrac = round6(Math.min(0.95, dutyFrac));
    keys = [{ time: 0, value: 0, interp: "linear" }];
    for (let i = 0; i < flashSteps; i++) {
      for (const [phase, value] of [[riseFrac, strength], [fallFrac, 0], [1, 0]]) {
        keys.push({ time: round6(((i + phase) * actualDuration) / flashSteps), value, interp: "linear" });
      }
    }
  } else if (effect.mode === "flash") {
    keys = [
      { time: clipStart, value: 0, interp: "linear" },
      { time: round6(clipStart + Math.min(actualDuration * 0.15, 0.05)), value: strength, interp: "linear" },
      { time: clipEnd, value: 0, interp: "linear" },
    ];
  } else if (effect.mode === "punch") {
    const eps = round6(Math.min(0.001, actualDuration / 10));
    keys = [
      { time: clipStart, value: 100, interp: "hold" },
      { time: round6(clipStart + eps), value: peak, interp: "hold" },
      { time: round6(clipEnd - eps), value: peak, interp: "hold" },
      { time: clipEnd, value: 100, interp: "linear" },
    ];
  } else {
    const rampIn = round6(actualDuration * effect.rampInRatio);
    const rampOut = round6(actualDuration * effect.rampOutRatio);
    const interp = easeMode === "linear" ? "linear" : "bezier";
    if (easeMode === "bounce") {
      const overshoot = round6(100 + strength * 1.18);
      const midIn = round6(clipStart + rampIn * 0.7);
      const midOut = round6(clipEnd - rampOut * 0.3);
      keys = [
        { time: clipStart, value: 100, interp: "bezier" },
        { time: midIn, value: overshoot, interp: "bezier" },
        { time: round6(clipStart + rampIn), value: peak, interp: "bezier" },
        { time: round6(clipEnd - rampOut), value: peak, interp: "bezier" },
        { time: midOut, value: round6(100 - strength * 0.1), interp: "bezier" },
        { time: clipEnd, value: 100, interp: "bezier" },
      ];
    } else {
      keys = [
        { time: clipStart, value: 100, interp },
        { time: round6(clipStart + rampIn), value: peak, interp },
        { time: round6(clipEnd - rampOut), value: peak, interp },
        { time: clipEnd, value: 100, interp },
      ];
    }
  }

  return {
    effectId: effect.id,
    label: effect.name,
    role: effect.role,
    group: effect.group,
    param: effect.param,
    trackIndex,
    trackName,
    strength,
    duration: actualDuration,
    requestedDuration: duration,
    shortened,
    timelineStart,
    timelineEnd,
    clipStart,
    clipEnd,
    keys,
    anchor: opts.anchor || null,
    clipNodeId: clip.nodeId || "",
    ...(flashSteps !== undefined ? { steps: flashSteps, duty: flashDuty } : {}),
    ...(shakeFreq !== undefined ? { freq: shakeFreq } : {}),
    ...(easeMode !== undefined ? { ease: easeMode } : {}),
  };
}

function readZooms(storage = globalThis.localStorage) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(ZOOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.items)) {
      return parsed.items;
    }
    return [];
  } catch (e) {
    return [];
  }
}

function saveZooms(items, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(ZOOMS_KEY, JSON.stringify({ version: 1, items }));
}

function zoomsForSequence(items, projectId, seqId) {
  return (items || []).filter(
    (z) => z.projectId === projectId && z.seqId === seqId,
  );
}

function addZoomRecord(record, storage = globalThis.localStorage) {
  const items = readZooms(storage);
  items.push(record);
  saveZooms(items, storage);
  return items;
}

function removeZoomRecord(id, storage = globalThis.localStorage) {
  const items = readZooms(storage).filter((z) => z.id !== id);
  saveZooms(items, storage);
  return items;
}

function updateZoomRecord(id, patch, storage = globalThis.localStorage) {
  const items = readZooms(storage).map((z) => (z.id === id ? { ...z, ...patch } : z));
  saveZooms(items, storage);
  return items;
}

function readPrefs(storage = globalThis.localStorage) {
  const defaults = {};
  for (const e of EFFECTS) {
    defaults[e.id] = {
      strength: e.strength,
      duration: e.duration,
      ...(e.id === "flash-pulse" ? { steps: e.steps || 3, duty: e.duty || 55 } : {}),
      ...(e.mode === "shake" ? { freq: 24 } : {}),
      ...(e.mode === "smooth" ? { ease: "smooth" } : {}),
    };
  }
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const data = parsed && parsed.version === 1 ? parsed.values : parsed;
    if (!data || typeof data !== "object") return defaults;
    for (const e of EFFECTS) {
      const entry = data[e.id];
      if (!entry || typeof entry !== "object") continue;
      try {
        const clean = validateParams(e.id, entry.strength, entry.duration);
        defaults[e.id] = {
          ...defaults[e.id],
          strength: clean.strength,
          duration: clean.duration,
        };
        if (e.id === "flash-pulse") {
          const st = Math.round(Number(entry.steps));
          if (st >= 2 && st <= 6) defaults[e.id].steps = st;
          const du = Math.round(Number(entry.duty));
          if (du >= 20 && du <= 85) defaults[e.id].duty = du;
        }
        if (e.mode === "shake") {
          const fq = Math.round(Number(entry.freq));
          if (fq >= 8 && fq <= 40) defaults[e.id].freq = fq;
        }
        if (e.mode === "smooth" && ["linear", "smooth", "bounce"].includes(entry.ease)) {
          defaults[e.id].ease = entry.ease;
        }
      } catch (ignore) {}
    }
  } catch (ignore) {}
  return defaults;
}

function savePrefs(prefs, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(PREFS_KEY, JSON.stringify({ version: 1, values: prefs }));
}

function readTargetPrefs(storage = globalThis.localStorage) {
  const def = { target: "auto", keepGameplay: false, anchor: "auto" };
  if (!storage) return def;
  try {
    const raw = storage.getItem(TARGET_PREFS_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw);
    return {
      target: ["auto", "game", "face", "overlay", "all"].includes(p.target) ? p.target : "auto",
      keepGameplay: !!p.keepGameplay,
      anchor: ["auto", "center", "facecam"].includes(p.anchor) ? p.anchor : "auto",
    };
  } catch (_) {
    return def;
  }
}

function saveTargetPrefs(t, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(TARGET_PREFS_KEY, JSON.stringify(t));
}

function sanitizePresetValues(values) {
  const out = {};
  for (const e of EFFECTS) {
    const entry = values && values[e.id];
    if (!entry || typeof entry !== "object") continue;
    try {
      const clean = validateParams(e.id, entry.strength, entry.duration);
      out[e.id] = { strength: clean.strength, duration: clean.duration };
      if (e.id === "flash-pulse") {
        const st = Math.round(Number(entry.steps));
        if (st >= 2 && st <= 6) out[e.id].steps = st;
        const du = Math.round(Number(entry.duty));
        if (du >= 20 && du <= 85) out[e.id].duty = du;
      }
      if (e.mode === "shake") {
        const fq = Math.round(Number(entry.freq));
        if (fq >= 8 && fq <= 40) out[e.id].freq = fq;
      }
      if (e.mode === "smooth" && ["linear", "smooth", "bounce"].includes(entry.ease)) {
        out[e.id].ease = entry.ease;
      }
    } catch (_) {}
  }
  return out;
}

function readEffectPresets(storage = globalThis.localStorage) {
  if (!storage) return [];
  try {
    const raw =
      storage === globalThis.localStorage
        ? require("./store").readMirror(EFFECT_PRESETS_KEY, "Effekt-Presets.json", storage)
        : storage.getItem(EFFECT_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.items) ? parsed.items : [];
    return list
      .filter((x) => x && typeof x.name === "string" && x.name.trim() && x.values && typeof x.values === "object")
      .map((x) => ({
        name: x.name.trim().slice(0, 60),
        values: sanitizePresetValues(x.values),
        target: x.target && typeof x.target === "object" ? {
          target: ["auto", "game", "face", "overlay", "all"].includes(x.target.target) ? x.target.target : "auto",
          keepGameplay: !!x.target.keepGameplay,
          anchor: ["auto", "center", "facecam"].includes(x.target.anchor) ? x.target.anchor : "auto",
        } : undefined,
      }));
  } catch (_) {
    return [];
  }
}

function saveEffectPresets(items, storage = globalThis.localStorage) {
  if (!storage) return;
  const raw = JSON.stringify({ version: 1, items });
  if (storage === globalThis.localStorage) {
    require("./store").writeMirror(EFFECT_PRESETS_KEY, "Effekt-Presets.json", raw, storage);
  } else {
    storage.setItem(EFFECT_PRESETS_KEY, raw);
  }
}

function exportEffectPreset(name, values, target) {
  const cleanName = String(name || "").trim().slice(0, 60);
  if (!cleanName) throw Error("Preset-Namen eingeben.");
  return JSON.stringify({
    format: "trippy-effect-preset",
    version: 1,
    name: cleanName,
    values: sanitizePresetValues(values),
    target: target || { target: "auto", keepGameplay: false, anchor: "auto" },
  }, null, 2);
}

function parseEffectPreset(raw) {
  let doc;
  try { doc = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (_) {
    throw Error("Effekt-Preset JSON ist beschädigt.");
  }
  if (!doc || doc.format !== "trippy-effect-preset" || !doc.name || !doc.values || typeof doc.values !== "object") {
    throw Error("Ungültiges Effekt-Preset-Format (erwartet trippy-effect-preset).");
  }
  const values = sanitizePresetValues(doc.values);
  if (!Object.keys(values).length) throw Error("Effekt-Preset enthält keine gültigen Effektwerte.");
  return {
    name: String(doc.name).trim().slice(0, 60),
    values,
    target: doc.target && typeof doc.target === "object" ? {
      target: ["auto", "game", "face", "overlay", "all"].includes(doc.target.target) ? doc.target.target : "auto",
      keepGameplay: !!doc.target.keepGameplay,
      anchor: ["auto", "center", "facecam"].includes(doc.target.anchor) ? doc.target.anchor : "auto",
    } : undefined,
  };
}

module.exports = {
  limitsOf,
  paramOf,
  shakeKeys,
  ZOOMS_KEY,
  PREFS_KEY,
  EFFECT_PRESETS_KEY,
  TARGET_PREFS_KEY,
  EFFECTS,
  getEffect,
  validateParams,
  checkOverlap,
  keepKeysFor,
  cropAnchor,
  formatTimecode,
  planZoom,
  readZooms,
  saveZooms,
  zoomsForSequence,
  addZoomRecord,
  removeZoomRecord,
  updateZoomRecord,
  readPrefs,
  savePrefs,
  readTargetPrefs,
  saveTargetPrefs,
  readEffectPresets,
  saveEffectPresets,
  exportEffectPreset,
  parseEffectPreset,
};
