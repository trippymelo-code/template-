// 0.2.0: Reine Zoom-Logik ohne Premiere-Abhängigkeit (Effekte, Keyframe-Pläne, Validierung, Persistenz).
// 0.2.2: Gemeinsame Effekt-Bibliothek: Zooms (group "zoom") und Effekte Shake, Pop, Flash (group "effect").
// param: welcher Wert animiert wird ("scale" = Transform-Skalierung, "position" = Transform-Position,
// "opacity" = Deckkraft des Flash-Standbilds auf eigener Spur). Überschneidungen gelten je Spur und param.
const ZOOMS_KEY = "trippy.zooms.v1";
const PREFS_KEY = "trippy.effects.prefs.v1";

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
    trackLabel: "V3 (Gameplay)",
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
    trackLabel: "V3 (Gameplay)",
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
    trackLabel: "V3 (Gameplay)",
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
    trackLabel: "V3 (Gameplay)",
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
    strength: 55, duration: 1.5, strengthLabel: "Helligkeit (%)",
    limits: { minStrength: 10, maxStrength: 100, minDuration: 1.2, maxDuration: 5 },
    description: "Drei Lichtimpulse mit dunklen Pausen. Enthält blinkendes Licht.",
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
  const s = Number(strength);
  const d = Number(duration);
  if (!Number.isFinite(s) || s < L.minStrength || s > L.maxStrength) {
    throw Error(
      `${effect.name}: Stärke muss zwischen ${num(L.minStrength)} % und ${num(L.maxStrength)} % liegen.`,
    );
  }
  if (!Number.isFinite(d) || d < L.minDuration || d > L.maxDuration) {
    throw Error(
      `${effect.name}: Dauer muss zwischen ${L.minDuration.toFixed(1).replace(".", ",")} s und ${L.maxDuration.toFixed(1).replace(".", ",")} s liegen.`,
    );
  }
  return { effect, strength: round6(s), duration: round6(d) };
}

function checkOverlap(existing, start, end, trackIndex, param) {
  const eps = 0.001;
  for (const z of existing || []) {
    if (trackIndex !== undefined && z.trackIndex !== trackIndex) continue;
    if (param !== undefined && paramOf(z) !== param) continue;
    if (start < z.timelineEnd + eps && z.timelineStart < end + eps) {
      return z;
    }
  }
  return null;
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
function shakeKeys(start, duration, strength) {
  const steps = Math.max(3, Math.round(duration * 24));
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

  if (effect.mode === "shake") {
    keys = shakeKeys(clipStart, actualDuration, strength);
  } else if (effect.mode === "pop") {
    const under = round6(100 - strength * 0.25);
    keys = [
      { time: clipStart, value: 100, interp: "bezier" },
      { time: round6(clipStart + actualDuration * 0.35), value: peak, interp: "bezier" },
      { time: round6(clipStart + actualDuration * 0.7), value: under, interp: "bezier" },
      { time: clipEnd, value: 100, interp: "bezier" },
    ];
  } else if (effect.id === "flash-pulse") {
    if (shortened) throw Error("Für drei Impulse die Dauer verkürzen oder den Abspielkopf früher setzen.");
    keys = [{time:0,value:0,interp:"linear"}];
    for (let i=0;i<3;i++) {
      for (const [phase,value] of [[0.15,strength],[0.68,0],[1,0]]) {
        keys.push({time:round6((i+phase)*actualDuration/3),value,interp:"linear"});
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
    keys = [
      { time: clipStart, value: 100, interp: "bezier" },
      { time: round6(clipStart + rampIn), value: peak, interp: "bezier" },
      { time: round6(clipEnd - rampOut), value: peak, interp: "bezier" },
      { time: clipEnd, value: 100, interp: "bezier" },
    ];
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

function readPrefs(storage = globalThis.localStorage) {
  const defaults = {};
  for (const e of EFFECTS) {
    defaults[e.id] = { strength: e.strength, duration: e.duration };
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
          strength: clean.strength,
          duration: clean.duration,
        };
      } catch (ignore) {}
    }
  } catch (ignore) {}
  return defaults;
}

function savePrefs(prefs, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(PREFS_KEY, JSON.stringify({ version: 1, values: prefs }));
}

module.exports = {
  limitsOf,
  paramOf,
  shakeKeys,
  ZOOMS_KEY,
  PREFS_KEY,
  LIMITS,
  EFFECTS,
  getEffect,
  validateParams,
  checkOverlap,
  cropAnchor,
  formatTimecode,
  planZoom,
  readZooms,
  saveZooms,
  zoomsForSequence,
  addZoomRecord,
  removeZoomRecord,
  readPrefs,
  savePrefs,
};
