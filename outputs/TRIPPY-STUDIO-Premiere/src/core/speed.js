// Reine Logik für Zeit-Effekte (Speed-Up / Zeitraffer und Rewind / Zurückspulen) ohne Premiere-Abhängigkeit.
const { formatTimecode, shakeKeys } = require("./zoom");

const TIME_PREFS_KEY = "trippy.time.prefs.v1";

const SPEED_LIMITS = {
  minSpeed: 1.5,
  maxSpeed: 8,
  minDuration: 0.5,
  maxDuration: 30,
  minClipRemaining: 0.2,
};

const REWIND_LIMITS = {
  minSpeed: 1.5,
  maxSpeed: 8,
  minDuration: 0.3,
  maxDuration: 10,
  minRepeats: 1,
  maxRepeats: 3,
  minClipRemaining: 0.15,
};

const FACECAM_MODES = ["sync", "freeze"];
const SPEED_AUDIO_MODES = ["mute", "pitch", "keep"];
const REWIND_AUDIO_MODES = ["mute", "reverse"];
const REWIND_REPLAY_SPEEDS = [1, 0.75, 0.5];
const REWIND_LOOKS = ["none", "vhs", "glitch"];

const TIME_EFFECTS = [
  {
    id: "speed-up",
    name: "Speed-Up",
    group: "time",
    param: "time",
    role: "time",
    trackLabel: "Alle Spuren (synchron)",
    speed: 4,
    duration: 3.0,
    facecamMode: "sync",
    audioMode: "mute",
    limits: SPEED_LIMITS,
    description: "Längere Szene beschleunigen (2×–8×) und nachfolgende Clips synchron nachziehen.",
  },
  {
    id: "rewind",
    name: "Rewind",
    group: "time",
    param: "time",
    role: "time",
    trackLabel: "Alle Spuren (synchron)",
    speed: 3,
    duration: 1.5,
    repeats: 1,
    replaySpeed: 1,
    audioMode: "mute",
    look: "none",
    soundFile: "",
    soundGain: 0,
    limits: REWIND_LIMITS,
    description: "Szene normal abspielen, schnell zurückspulen und nochmals abspielen (Timeline verlängert sich synchron).",
  },
];

const round6 = (v) => Math.round(v * 1e6) / 1e6;
const fmtNum = (v) => String(v).replace(".", ",");

function getTimeEffect(id) {
  return TIME_EFFECTS.find((e) => e.id === id) || null;
}

function validateSpeedUp(opts = {}) {
  const speed = Number(opts.speed);
  const duration = Number(opts.duration);
  if (!Number.isFinite(speed) || speed < SPEED_LIMITS.minSpeed || speed > SPEED_LIMITS.maxSpeed) {
    throw Error(
      `Speed-Up: Tempo muss zwischen ${fmtNum(SPEED_LIMITS.minSpeed)}× und ${fmtNum(SPEED_LIMITS.maxSpeed)}× liegen.`,
    );
  }
  if (!Number.isFinite(duration) || duration < SPEED_LIMITS.minDuration || duration > SPEED_LIMITS.maxDuration) {
    throw Error(
      `Speed-Up: Bereich muss zwischen ${fmtNum(SPEED_LIMITS.minDuration)} s und ${fmtNum(SPEED_LIMITS.maxDuration)} s liegen.`,
    );
  }
  const facecamMode = FACECAM_MODES.includes(opts.facecamMode) ? opts.facecamMode : "sync";
  const audioMode = SPEED_AUDIO_MODES.includes(opts.audioMode) ? opts.audioMode : "mute";
  return {
    speed: round6(speed),
    duration: round6(duration),
    facecamMode,
    audioMode,
  };
}

function validateRewind(opts = {}) {
  const speed = Number(opts.speed);
  const duration = Number(opts.duration);
  const repeats = Math.round(Number(opts.repeats === undefined ? 1 : opts.repeats));
  const replaySpeed = Number(opts.replaySpeed === undefined ? 1 : opts.replaySpeed);
  if (!Number.isFinite(speed) || speed < REWIND_LIMITS.minSpeed || speed > REWIND_LIMITS.maxSpeed) {
    throw Error(
      `Rewind: Rückspul-Tempo muss zwischen ${fmtNum(REWIND_LIMITS.minSpeed)}× und ${fmtNum(REWIND_LIMITS.maxSpeed)}× liegen.`,
    );
  }
  if (!Number.isFinite(duration) || duration < REWIND_LIMITS.minDuration || duration > REWIND_LIMITS.maxDuration) {
    throw Error(
      `Rewind: Bereich muss zwischen ${fmtNum(REWIND_LIMITS.minDuration)} s und ${fmtNum(REWIND_LIMITS.maxDuration)} s liegen.`,
    );
  }
  if (!Number.isFinite(repeats) || repeats < REWIND_LIMITS.minRepeats || repeats > REWIND_LIMITS.maxRepeats) {
    throw Error(
      `Rewind: Wiederholungen müssen zwischen ${REWIND_LIMITS.minRepeats} und ${REWIND_LIMITS.maxRepeats} liegen.`,
    );
  }
  const cleanReplay = REWIND_REPLAY_SPEEDS.includes(replaySpeed) ? replaySpeed : 1;
  const audioMode = REWIND_AUDIO_MODES.includes(opts.audioMode) ? opts.audioMode : "mute";
  const look = REWIND_LOOKS.includes(opts.look) ? opts.look : "none";
  const soundFile = typeof opts.soundFile === "string" ? opts.soundFile.trim() : "";
  const rawGain = Number(opts.soundGain === undefined ? 0 : opts.soundGain);
  const soundGain = Number.isFinite(rawGain) ? Math.max(-48, Math.min(6, Math.round(rawGain * 10) / 10)) : 0;
  return {
    speed: round6(speed),
    duration: round6(duration),
    repeats,
    replaySpeed: cleanReplay,
    audioMode,
    look,
    soundFile,
    soundGain,
  };
}

function validateClipWindow(clip, playhead, fps, minRequired, label) {
  if (
    !clip ||
    ![clip.start, clip.end, clip.inPoint].every(Number.isFinite) ||
    clip.end <= clip.start
  ) {
    throw Error("Kein gültiger Gameplay-Clip gefunden.");
  }
  const ph = Number(playhead);
  if (!Number.isFinite(ph)) {
    throw Error("Playhead-Position konnte nicht gelesen werden.");
  }
  if (ph < clip.start - 0.001 || ph >= clip.end - 0.001) {
    throw Error(`Playhead liegt außerhalb des Gameplay-Clips für ${label}.`);
  }
  const rate = Number.isFinite(fps) && fps > 0 ? fps : 60;
  const remaining = clip.end - ph;
  const minNeed = Math.max(minRequired, (2 / rate));
  if (remaining < minNeed) {
    throw Error(
      `Clip ist ab dem Playhead zu kurz für ${label} (Restdauer ${remaining.toFixed(2).replace(".", ",")} s).`,
    );
  }
  return { playhead: ph, fps: rate, remaining };
}

function planSpeedUp(opts = {}) {
  const clean = validateSpeedUp(opts);
  const { playhead, fps, remaining } = validateClipWindow(
    opts.clip,
    opts.playhead,
    opts.fps,
    SPEED_LIMITS.minClipRemaining,
    "Speed-Up",
  );
  let actualDuration = clean.duration;
  let shortened = false;
  if (actualDuration > remaining) {
    actualDuration = round6(remaining);
    shortened = true;
  }
  actualDuration = round6(Math.round(actualDuration * fps) / fps);
  const newDuration = round6(Math.ceil(Math.round(actualDuration * fps) / clean.speed) / fps);
  if (actualDuration * fps + 0.0001 < clean.speed) {
    throw Error("Speed-Up: Ergebnis wäre kürzer als ein Frame. Tempo reduzieren oder Bereich vergrößern.");
  }
  const timelineStart = round6(playhead);
  const timelineEnd = round6(playhead + actualDuration);
  const delta = round6(newDuration - actualDuration); // negativ: Timeline wird kürzer
  const sourceStart = round6(playhead - opts.clip.start + opts.clip.inPoint);
  const sourceEnd = round6(sourceStart + actualDuration);

  return {
    effectId: "speed-up",
    label: "Speed-Up",
    param: "time",
    speed: clean.speed,
    duration: actualDuration,
    requestedDuration: clean.duration,
    shortened,
    newDuration,
    delta,
    timelineStart,
    timelineEnd,
    resultEnd: round6(timelineStart + newDuration),
    sourceStart,
    sourceEnd,
    facecamMode: clean.facecamMode,
    audioMode: clean.audioMode,
    gameIndex: Number.isInteger(opts.gameIndex) ? opts.gameIndex : 5,
    faceIndex: Number.isInteger(opts.faceIndex) ? opts.faceIndex : 1,
    itemsIndex: Number.isInteger(opts.itemsIndex) ? opts.itemsIndex : 3,
    fps,
  };
}

function planRewind(opts = {}) {
  const clean = validateRewind(opts);
  const { playhead, fps, remaining } = validateClipWindow(
    opts.clip,
    opts.playhead,
    opts.fps,
    REWIND_LIMITS.minClipRemaining,
    "Rewind",
  );
  let actualDuration = clean.duration;
  let shortened = false;
  if (actualDuration > remaining) {
    actualDuration = round6(remaining);
    shortened = true;
  }
  const frames = Math.round(actualDuration * fps);
  actualDuration = round6(frames / fps);
  const rewindDuration = round6(Math.ceil(frames / clean.speed) / fps);
  const replayDuration = round6(Math.ceil(frames / clean.replaySpeed) / fps);
  if (actualDuration * fps + 0.0001 < clean.speed) {
    throw Error("Rewind: Rückspul-Abschnitt wäre kürzer als ein Frame. Tempo reduzieren oder Bereich vergrößern.");
  }
  const timelineStart = round6(playhead);
  const timelineEnd = round6(playhead + actualDuration);
  const delta = round6(clean.repeats * (rewindDuration + replayDuration));
  const sourceStart = round6(playhead - opts.clip.start + opts.clip.inPoint);
  const sourceEnd = round6(sourceStart + actualDuration);

  const segments = [];
  let cursor = timelineEnd;
  for (let r = 0; r < clean.repeats; r++) {
    const rwStart = round6(cursor);
    const rwEnd = round6(rwStart + rewindDuration);
    segments.push({
      kind: "rewind",
      repeat: r + 1,
      start: rwStart,
      end: rwEnd,
      duration: rewindDuration,
      speed: clean.speed,
      reverse: true,
    });
    cursor = rwEnd;

    const rpStart = round6(cursor);
    const rpEnd = round6(rpStart + replayDuration);
    segments.push({
      kind: "replay",
      repeat: r + 1,
      start: rpStart,
      end: rpEnd,
      duration: replayDuration,
      speed: clean.replaySpeed,
      reverse: false,
    });
    cursor = rpEnd;
  }

  const glitchKeys = clean.look === "glitch"
    ? shakeKeys(0, rewindDuration, 4.5, 34)
    : null;

  return {
    effectId: "rewind",
    label: "Rewind",
    param: "time",
    speed: clean.speed,
    duration: actualDuration,
    requestedDuration: clean.duration,
    shortened,
    repeats: clean.repeats,
    replaySpeed: clean.replaySpeed,
    rewindDuration,
    replayDuration,
    delta,
    timelineStart,
    timelineEnd,
    resultEnd: round6(timelineEnd + delta),
    sourceStart,
    sourceEnd,
    audioMode: clean.audioMode,
    look: clean.look,
    glitchKeys,
    soundFile: clean.soundFile,
    soundGain: clean.soundGain,
    segments,
    gameIndex: Number.isInteger(opts.gameIndex) ? opts.gameIndex : 5,
    faceIndex: Number.isInteger(opts.faceIndex) ? opts.faceIndex : 1,
    itemsIndex: Number.isInteger(opts.itemsIndex) ? opts.itemsIndex : 3,
    fps,
  };
}

function readTimePrefs(storage = globalThis.localStorage) {
  const defaults = {
    "speed-up": {
      speed: 4,
      duration: 3.0,
      facecamMode: "sync",
      audioMode: "mute",
    },
    rewind: {
      speed: 3,
      duration: 1.5,
      repeats: 1,
      replaySpeed: 1,
      audioMode: "mute",
      look: "none",
      soundFile: "",
      soundGain: 0,
    },
  };
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(TIME_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const data = parsed && parsed.version === 1 ? parsed.values : parsed;
    if (!data || typeof data !== "object") return defaults;
    if (data["speed-up"]) {
      try {
        defaults["speed-up"] = validateSpeedUp(data["speed-up"]);
      } catch (_) {}
    }
    if (data.rewind) {
      try {
        defaults.rewind = validateRewind(data.rewind);
      } catch (_) {}
    }
  } catch (_) {}
  return defaults;
}

function saveTimePrefs(prefs, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(TIME_PREFS_KEY, JSON.stringify({ version: 1, values: prefs }));
}

function formatTimeSummary(record, fps = 60) {
  const tc = formatTimecode(record.timelineStart, fps);
  const spd = String(record.speed).replace(".", ",") + "×";
  if (record.type === "speed-up") {
    const src = Number(record.duration).toFixed(2).replace(".", ",");
    const res = Number(record.newDuration || (record.duration / record.speed)).toFixed(2).replace(".", ",");
    const fc = record.facecamMode === "freeze" ? "Facecam 1×" : "Facecam sync";
    return `${record.trackName} · ${tc} · ${spd} (${src} s → ${res} s · ${fc})`;
  }
  const src = Number(record.duration).toFixed(2).replace(".", ",");
  const dlt = Number(record.delta || 0).toFixed(2).replace(".", ",");
  const rep = `${record.repeats || 1}× Wdh.`;
  return `${record.trackName} · ${tc} · ${spd} (${src} s · ${rep} · +${dlt} s)`;
}

module.exports = {
  TIME_PREFS_KEY,
  SPEED_LIMITS,
  REWIND_LIMITS,
  FACECAM_MODES,
  SPEED_AUDIO_MODES,
  REWIND_AUDIO_MODES,
  REWIND_REPLAY_SPEEDS,
  REWIND_LOOKS,
  TIME_EFFECTS,
  getTimeEffect,
  validateSpeedUp,
  validateRewind,
  planSpeedUp,
  planRewind,
  readTimePrefs,
  saveTimePrefs,
  formatTimeSummary,
};
