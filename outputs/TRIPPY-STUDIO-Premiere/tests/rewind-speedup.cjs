// Tests für Zeit-Effekte: Speed-Up (Zeitraffer) und Rewind (Zurückspulen) – Logik, Hostskript und UI.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");
const speed = require("../src/core/speed");

// --- 1. Reine Logik (src/core/speed.js) ---

test("Speed-Up-Plan: berechnet Ziel-Dauer, negatives Delta und Quellbereich exakt", () => {
  const clip = { start: 0, end: 20, inPoint: 5, duration: 20, nodeId: "g1" };
  const plan = speed.planSpeedUp({
    playhead: 4.0,
    clip,
    fps: 60,
    speed: 4,
    duration: 4.0,
    facecamMode: "sync",
    audioMode: "mute",
  });
  assert.equal(plan.effectId, "speed-up");
  assert.equal(plan.timelineStart, 4.0);
  assert.equal(plan.timelineEnd, 8.0);
  assert.equal(plan.newDuration, 1.0);
  assert.equal(plan.delta, -3.0);
  assert.equal(plan.resultEnd, 5.0);
  assert.equal(plan.sourceStart, 9.0);
  assert.equal(plan.sourceEnd, 13.0);
  assert.equal(plan.shortened, false);
});

test("Speed-Up-Plan: kürzt am Clipende und lehnt ungültige Parameter ab", () => {
  const clip = { start: 0, end: 6.0, inPoint: 0, duration: 6.0, nodeId: "g1" };
  const plan = speed.planSpeedUp({
    playhead: 4.0,
    clip,
    fps: 60,
    speed: 2,
    duration: 5.0,
    facecamMode: "freeze",
    audioMode: "pitch",
  });
  assert.equal(plan.shortened, true);
  assert.equal(plan.duration, 2.0);
  assert.equal(plan.newDuration, 1.0);
  assert.equal(plan.delta, -1.0);
  assert.equal(plan.facecamMode, "freeze");
  assert.equal(plan.audioMode, "pitch");

  assert.throws(() => speed.validateSpeedUp({ speed: 12, duration: 2 }), /Tempo muss zwischen/);
  assert.throws(() => speed.validateSpeedUp({ speed: 4, duration: 0.1 }), /Bereich muss zwischen/);
  assert.throws(() => speed.planSpeedUp({ playhead: 7, clip, fps: 60, speed: 2, duration: 1 }), /außerhalb/);
});

test("Rewind-Plan: erzeugt Rewind+Replay-Segmente, positives Delta und optional Glitch-Keys", () => {
  const clip = { start: 0, end: 15, inPoint: 2, duration: 15, nodeId: "g1" };
  const plan = speed.planRewind({
    playhead: 3.0,
    clip,
    fps: 60,
    speed: 3,
    duration: 1.5,
    repeats: 2,
    replaySpeed: 0.5,
    audioMode: "mute",
    look: "glitch",
  });
  assert.equal(plan.effectId, "rewind");
  assert.equal(plan.timelineStart, 3.0);
  assert.equal(plan.timelineEnd, 4.5);
  assert.equal(plan.rewindDuration, 0.5);
  assert.equal(plan.replayDuration, 3.0);
  assert.equal(plan.delta, 7.0); // 2 * (0.5 + 3.0)
  assert.equal(plan.segments.length, 4);
  assert.deepEqual(
    plan.segments.map((s) => [s.kind, s.start, s.end, s.speed, s.reverse]),
    [
      ["rewind", 4.5, 5.0, 3, true],
      ["replay", 5.0, 8.0, 0.5, false],
      ["rewind", 8.0, 8.5, 3, true],
      ["replay", 8.5, 11.5, 0.5, false],
    ],
  );
  assert.ok(Array.isArray(plan.glitchKeys) && plan.glitchKeys.length >= 4);
  assert.throws(() => speed.validateRewind({ speed: 3, duration: 1, repeats: 5 }), /Wiederholungen/);
});

test("Zeit-Effekt-Einstellungen: Persistenz und sicherer Fallback bei kaputten Daten", () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  speed.saveTimePrefs(
    {
      "speed-up": { speed: 8, duration: 5, facecamMode: "freeze", audioMode: "pitch" },
      rewind: { speed: 4, duration: 2, repeats: 2, replaySpeed: 0.75, audioMode: "reverse", look: "vhs", soundFile: "", soundGain: 0 },
    },
    storage,
  );
  const loaded = speed.readTimePrefs(storage);
  assert.equal(loaded["speed-up"].speed, 8);
  assert.equal(loaded["speed-up"].facecamMode, "freeze");
  assert.equal(loaded.rewind.repeats, 2);
  assert.equal(loaded.rewind.look, "vhs");

  storage.setItem(speed.TIME_PREFS_KEY, "{kaputt");
  const fallback = speed.readTimePrefs(storage);
  assert.equal(fallback["speed-up"].speed, 4);
  assert.equal(fallback.rewind.speed, 3);
});

// --- 2. Hostskript-Tests (panel/jsx/host.jsx im vm-Kontext) ---

function list(key, items = []) {
  Object.defineProperty(items, key, {
    get() {
      return this.length;
    },
  });
  return items;
}

function createTimeHostEnv(options = {}) {
  const TICKS = 254016000000;
  const seqFps = options.fps || 60;
  function MockTime(s = 0) {
    this.seconds = s;
  }
  Object.defineProperty(MockTime.prototype, "ticks", {
    get() {
      return String(Math.round(this.seconds * TICKS));
    },
  });

  let nextId = 1;
  const ctx = vm.createContext({
    Folder: { startup: { fsName: "C:\\Premiere" }, myDocuments: { fsName: "C:\\Docs" } },
    File: function (p) { this.fsName = p; this.exists = true; },
    Time: MockTime,
  });

  function makeParam(displayName, initial) {
    let val = Array.isArray(initial) ? vm.runInContext(JSON.stringify(initial), ctx) : initial;
    let varying = false;
    const keys = new Map();
    return {
      displayName,
      keys,
      getValue: () => val,
      setValue: (v) => { val = v; },
      isTimeVarying: () => varying,
      setTimeVarying: (f) => { varying = !!f; if (!varying) keys.clear(); },
      addKey: (t) => keys.set(Number(t), val),
      setValueAtKey: (t, v) => keys.set(Number(t), v),
      getValueAtKey: (t) => keys.get(Number(t)),
      getKeys: () => Array.from(keys.keys()).sort((a, b) => a - b),
    };
  }

  function makeItem(mediaPath, inSec = 0, outSec = 20) {
    return {
      nodeId: "item-" + nextId++,
      name: path.win32.basename(mediaPath),
      isSequence: () => false,
      isOffline: () => false,
      getMediaPath: () => mediaPath,
      getInPoint: () => new MockTime(inSec),
      getOutPoint: () => new MockTime(outSec),
      createSubClip(name, aTicks, bTicks) {
        return makeItem(mediaPath, Number(aTicks) / TICKS, Number(bTicks) / TICKS);
      },
    };
  }

  function makeClip(mediaPath, startSec, endSec, inSec = 0, cropVals = [0, 0, 0, 0]) {
    let speedVal = 1;
    let revVal = false;
    const motion = {
      matchName: "ADBE Motion",
      displayName: "Motion",
      properties: list("numItems", [
        makeParam("Position", [0.5, 0.5]),
        makeParam("Uniform Scale", true),
        makeParam("Scale Width", 100),
        makeParam("Scale", 170),
      ]),
    };
    const opacity = {
      matchName: "ADBE Opacity",
      displayName: "Opacity",
      properties: list("numItems", [makeParam("Opacity", 100)]),
    };
    const crop = {
      matchName: "ADBE Crop",
      displayName: "Crop",
      properties: list("numItems", [
        makeParam("Left", cropVals[0]),
        makeParam("Top", cropVals[1]),
        makeParam("Right", cropVals[2]),
        makeParam("Bottom", cropVals[3]),
      ]),
    };
    const vol = {
      matchName: "ADBE Volume",
      displayName: "Volume",
      properties: list("numItems", [makeParam("Level", Math.pow(10, -15 / 20))]),
    };
    const clip = {
      nodeId: "c-" + nextId++,
      name: path.win32.basename(mediaPath),
      start: new MockTime(startSec),
      end: new MockTime(endSec),
      inPoint: new MockTime(inSec),
      outPoint: new MockTime(inSec + (endSec - startSec)),
      disabled: false,
      projectItem: makeItem(mediaPath, inSec, inSec + (endSec - startSec)),
      components: list("numItems", [motion, opacity, crop, vol]),
      get duration() {
        return new MockTime(this.end.seconds - this.start.seconds);
      },
      getSpeed: () => speedVal,
      isSpeedReversed: () => revVal,
      _setSpeedState(s, r) {
        revVal = !!r;
        const used = (this.end.seconds - this.start.seconds) * Math.abs(speedVal || 1);
        speedVal = s;
        this.end = new MockTime(this.start.seconds + used / s);
      },
      setSelected(v) { this._selected = !!v; },
      move(deltaTime) {
        const d = Number(deltaTime.seconds);
        this.start = new MockTime(this.start.seconds + d);
        this.end = new MockTime(this.end.seconds + d);
      },
      remove() {
        // handled by track if needed
      },
    };
    return clip;
  }

  // Premiere zählt im Zeitcode ganze Frames (Basis gerundet), die Zeit folgt der echten Bildrate.
  function parseTC(tc, fps = 60) {
    const [hh, mm, ss, ff] = String(tc).split(/[:;]/).map(Number);
    const base = Math.round(fps);
    let frames = (hh * 3600 + mm * 60 + ss) * base + ff;
    if (String(tc).includes(";")) {
      const minutes = hh * 60 + mm;
      frames -= (base / 15) * (minutes - Math.floor(minutes / 10));
    }
    return frames / fps - (options.zeroPoint || 0);
  }

  function makeTrack(clipsArr = [], locked = false) {
    const track = {
      clips: list("numItems", clipsArr),
      isLocked: () => locked,
      overwriteClip(item, atTime) {
        const st = atTime instanceof MockTime ? atTime.seconds : Number(atTime) / TICKS;
        const dur = Math.max(0.1, item.getOutPoint().seconds - item.getInPoint().seconds);
        const c = makeClip(item.getMediaPath(), st, st + dur, item.getInPoint().seconds);
        c.projectItem = item;
        track.clips.push(c);
        if (options.paired && item.isSequence() && videoTracks.includes(track)) {
          const paired = makeClip(item.getMediaPath(), st, st + 60);
          paired.projectItem = item;
          const list = audioTracks[0].clips;
          paired.remove = () => list.splice(list.indexOf(paired),1);
          list.push(paired);
        }
      },
    };
    return track;
  }

  function makeQETrack(domTrack, fps = 60) {
    return {
      get numItems() {
        return domTrack.clips.length;
      },
      getItemAt(idx) {
        const domClip = domTrack.clips[idx];
        if (!domClip) return null;
        return {
          name: domClip.name,
          start: options.wholeSeconds
            ? { secs: Math.floor(domClip.start.seconds), ticks: options.noTicks ? undefined : domClip.start.ticks }
            : { secs: domClip.start.seconds, seconds: domClip.start.seconds },
          setSpeed: options.disableSetSpeed
            ? undefined
            : (spd, duration, rev, _pitch, ripple) => {
                assert.equal(ripple, false);
                if (options.rejectSetSpeed) throw new Error("Bad argument list");
                // Wie Premiere (Forenbericht + Live-Fehler 18.12.): Das zweite Argument ist die neue
                // Dauer als Zeitcode. Eine Tick-Zahl liest Premiere falsch und setzt ein anderes Tempo
                // (live: 1.8098 statt 3×).
                if (!/^\d+[:;]\d+[:;]\d+[:;]\d+$/.test(String(duration))) {
                  domClip._setSpeedState(Number(spd) * 0.6033, !!rev);
                  return;
                }
                // Genutzter Quellabschnitt = aktuelle Länge × aktuelles Tempo. Passen Tempo und Dauer auf
                // einen Frame zusammen, gilt das verlangte Tempo; sonst gewinnt die Dauer.
                const newDur = parseTC(duration, fps) + (options.zeroPoint || 0);
                const used = (domClip.end.seconds - domClip.start.seconds) * Math.abs(domClip.getSpeed() || 1);
                const want = Number(spd);
                domClip._setSpeedState(Math.abs(used / want - newDur) <= 1 / fps ? want : used / newDur, !!rev);
              },
          addVideoEffect(fx) {
            if (fx.name === "Transform") {
              domClip.components.push({
                matchName: "ADBE Geometry2",
                displayName: "Transform",
                properties: list("numItems", [
                  makeParam("Anchor Point", [0.5, 0.5]),
                  makeParam("Position", [0.5, 0.5]),
                  makeParam("Uniform Scale", true),
                  makeParam("Scale Height", 100),
                ]),
              });
            } else if (fx.name === "Lumetri Color") {
              domClip.components.push({
                matchName: "AE.ADBE Lumetri",
                displayName: "Lumetri Color",
                properties: list("numItems", [
                  makeParam("Saturation", 100),
                  makeParam("Contrast", 0),
                  makeParam("Sharpen", 0),
                ]),
              });
            }
          },
        };
      },
      razor(tc) {
        const t = parseTC(tc, fps);
        for (let i = 0; i < domTrack.clips.length; i++) {
          const c = domTrack.clips[i];
          if (c.start.seconds < t - 0.005 && c.end.seconds > t + 0.005) {
            const oldEnd = c.end.seconds;
            const offset = t - c.start.seconds;
            const right = makeClip(c.projectItem.getMediaPath(), t, oldEnd, c.inPoint.seconds + offset);
            right.projectItem = c.projectItem;
            c.end = new MockTime(t);
            c.outPoint = new MockTime(c.inPoint.seconds + offset);
            domTrack.clips.splice(i + 1, 0, right);
            return true;
          }
        }
        return false;
      },
    };
  }

  // Standard 0.2.20 Short-Spurbelegung: V1 BG, V2 Facecam, V4 Items, V6 Gameplay, V7 Branding, V10 Outro, V11 Meme, A1 Main, A3 Sound
  const videoTracks = Array.from({ length: 12 }, (_, idx) => {
    if (idx === 0) return makeTrack([makeClip("C:\\Medien\\BG.tga", 0, 12, 0)]);
    if (idx === 1) return makeTrack([makeClip("C:\\Medien\\Spiel.mp4", 0, 12, 0, [0, 33, 85, 52.5])], !!options.lockFacecam);
    if (idx === 3) return makeTrack([makeClip("C:\\Medien\\Spiel.mp4", 0, 12, 0)]);
    if (idx === 5) return makeTrack([makeClip("C:\\Medien\\Spiel.mp4", 0, 12, 0)]);
    if (idx === 6) return makeTrack([makeClip("C:\\Medien\\Branding.tga", 0, 12, 0)]);
    if (idx === 9) return makeTrack([makeClip("C:\\Medien\\Outro.tga", 12, 13, 0)]);
    if (idx === 10) return makeTrack([makeClip("C:\\Medien\\Meme.png", 9, 10.5, 0)]);
    return makeTrack([]);
  });
  const audioTracks = [
    makeTrack([makeClip("C:\\Medien\\Spiel.mp4", 0, 12, 0)]),
    makeTrack([]),
    makeTrack([makeClip("C:\\Sounds\\Hit.mp3", 9, 9.8, 0)]),
    makeTrack([]),
  ];

  let playerPos = new MockTime(2.0);
  const seq = {
    sequenceID: "S1",
    name: "SHORT_ZeitTest",
    timebase: String(TICKS / seqFps),
    zeroPoint: String(Math.round((options.zeroPoint || 0) * TICKS)),
    videoTracks: list("numTracks", videoTracks),
    audioTracks: list("numTracks", audioTracks),
    getSettings: () => ({ videoFrameWidth: 1080, videoFrameHeight: 1920 }),
    getPlayerPosition: () => playerPos,
    setPlayerPosition: (tTicks) => { playerPos = new MockTime(Number(tTicks) / TICKS); },
  };

  ctx.app = {
    enableQE() {},
    project: {
      documentID: "P1",
      name: "Test.prproj",
      path: "C:\\Test.prproj",
      sequences: list("numSequences", [seq]),
      activeSequence: seq,
      openSequence(id) { this.activeSequence = this.sequences.find(s => s.sequenceID === id); },
      rootItem: {
        findItemsMatchingMediaPath: (p) => [makeItem(p, 0, 1.5)],
      },
    },
  };
  // Die vorbereiteten Spuren gehören der Arbeitskopie. Das Original bleibt separat.
  const original = { ...seq, videoTracks: list("numTracks", videoTracks.map(t => makeTrack(
    t.clips.map(c => makeClip(c.projectItem.getMediaPath(), c.start.seconds, c.end.seconds)), t.isLocked()
  ))), audioTracks: list("numTracks", audioTracks.map(t => makeTrack(
    t.clips.map(c => makeClip(c.projectItem.getMediaPath(), c.start.seconds, c.end.seconds))
  ))), clone() {
    seq.sequenceID = "S2";
    ctx.app.project.sequences.push(seq);
  }};
  ctx.app.project.sequences[0] = ctx.app.project.activeSequence = original;
  ctx.qe = {
    project: {
      getActiveSequence: () => ({
        get CTI() {
          const total = Math.round((options.staleCti ? 2.0 : playerPos.seconds) * 60);
          const ff = total % 60;
          const s = Math.floor(total / 60);
          const pad = (n) => String(n).padStart(2, "0");
          return { timecode: `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(ff)}` };
        },
        getVideoTrackAt: (i) => makeQETrack(videoTracks[i], seqFps),
        getAudioTrackAt: (i) => makeQETrack(audioTracks[i], seqFps),
      }),
      getVideoEffectByName: (name) => (name === "Transform" || name === "Lumetri Color" ? { name } : null),
    },
  };

  vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../panel/jsx/host.jsx"), "utf8"), ctx);
  const callHost = (method, ...args) => JSON.parse(ctx.TrippyStudioCEP[method](...args));
  const clipFor = (ref) => (ref.audio ? audioTracks : videoTracks)[ref.track].clips.find((c) => Math.abs(c.start.seconds - ref.start) < 0.01);
  // user(step, clip) ersetzt die Nutzeraktion; Standard: Strg+R mit den angezeigten Werten.
  function runTime(method, plan, user) {
    const prep = callHost(method, "P1", "S1", plan);
    if (!prep.ok) return prep;
    const v = prep.value;
    for (let k = 0; k < v.steps.length; k++) {
      const st = v.steps[k];
      if (k > 0) {
        const sel = callHost("timeSelect", "P1", v.seqId, { refs: st.refs });
        if (!sel.ok) return sel;
      }
      for (const ref of st.refs) {
        const c = clipFor(ref);
        assert.ok(c && c._selected, "Clip auf " + (ref.audio ? "A" : "V") + (ref.track + 1) + " markiert");
        if (user) user(st, c, ref);
        else c._setSpeedState(st.speed, st.reverse);
      }
    }
    const fin = method === "speedUp"
      ? callHost("speedUpFinish", "P1", v.seqId, { segments: v.segments, freeze: v.freeze, audioTrim: v.audioTrim })
      : callHost("rewindFinish", "P1", v.seqId, { segments: v.segments, look: plan.look, glitchKeys: plan.glitchKeys, soundFile: plan.soundFile, soundGain: plan.soundGain });
    if (!fin.ok) return fin;
    return { ok: true, value: { ...v, ...fin.value }, prep: v };
  }
  return { ctx, seq, videoTracks, audioTracks, callHost, runTime, makeClip, original };
}

test("Host speedUp: schneidet & beschleunigt V6/V2/V4, stummt A1, zieht Outro/Meme/Sound synchron nach", () => {
  const { videoTracks, audioTracks, runTime } = createTimeHostEnv();
  const plan = speed.planSpeedUp({
    playhead: 2.0,
    clip: { start: 0, end: 12, inPoint: 0 },
    fps: 60,
    speed: 4,
    duration: 4.0,
    facecamMode: "sync",
    audioMode: "mute",
    gameIndex: 5,
    faceIndex: 1,
    itemsIndex: 3,
  });
  const res = runTime("speedUp", plan);
  assert.equal(res.ok, true, res.error);
  assert.equal(res.value.delta, -3.0);
  // Gameplay V6: 3 Clips ([0..2], [2..3 bei 4x], [3..9])
  assert.equal(videoTracks[5].clips.length, 3);
  assert.equal(videoTracks[5].clips[1].getSpeed(), 4);
  assert.equal(videoTracks[5].clips[1].end.seconds, 3.0);
  assert.equal(videoTracks[5].clips[2].start.seconds, 3.0);
  // Facecam V2 synchron auf 4x
  assert.equal(videoTracks[1].clips[1].getSpeed(), 4);
  // Audio A1 im Bereich stumm geschaltet
  assert.equal(audioTracks[0].clips[1].disabled, true);
  // Nachfolgende Clips synchron um -3 s vorgezogen: Outro (12 -> 9), Meme (9 -> 6), Sound A3 (9 -> 6)
  assert.equal(videoTracks[9].clips[0].start.seconds, 9.0);
  assert.equal(videoTracks[10].clips[0].start.seconds, 6.0);
  assert.equal(audioTracks[2].clips[0].start.seconds, 6.0);
  // Statisches Branding V7 auf neue Short-Länge (12 -> 9) gekürzt
  assert.equal(videoTracks[6].clips[0].end.seconds, 9.0);
});

test("Host speedUp: facecamMode=freeze lässt Facecam auf 1× und audioMode=pitch beschleunigt Ton", () => {
  const { videoTracks, audioTracks, runTime } = createTimeHostEnv();
  const plan = speed.planSpeedUp({
    playhead: 2.0,
    clip: { start: 0, end: 12, inPoint: 0 },
    fps: 60,
    speed: 2,
    duration: 4.0,
    facecamMode: "freeze",
    audioMode: "pitch",
  });
  const res = runTime("speedUp", plan);
  assert.equal(res.ok, true, res.error);
  assert.equal(videoTracks[1].clips[1].getSpeed(), 1);
  assert.equal(videoTracks[1].clips[1].end.seconds, 4.0);
  assert.equal(audioTracks[0].clips[1].getSpeed(), 2);
  assert.equal(audioTracks[0].clips[1].disabled, false);
});

test("Host speedUp: gesperrte Spur und fehlendes QE setSpeed melden klar ohne stille Fehler", () => {
  const envLocked = createTimeHostEnv({ lockFacecam: true });
  const plan = speed.planSpeedUp({ playhead: 2.0, clip: { start: 0, end: 12, inPoint: 0 }, fps: 60, speed: 4, duration: 4.0 });
  const rLocked = envLocked.callHost("speedUp", "P1", "S1", plan);
  assert.equal(rLocked.ok, false);
  assert.match(rLocked.error, /gesperrt/);

  // Fertig ohne Strg+R: klare Anleitung statt stiller Fehler, Timeline unverändert.
  const envNoUser = createTimeHostEnv();
  const rNoUser = envNoUser.runTime("speedUp", plan, () => {});
  assert.equal(rNoUser.ok, false);
  assert.match(rNoUser.error, /noch nicht geändert.*Strg\+R → 400 %/);
  assert.equal(envNoUser.videoTracks[9].clips[0].start.seconds, 12);
});

test("Host rewind: verschiebt alle Spuren synchron nach rechts, fügt Rückwärts+Replay, VHS-Look und A3-Sound ein", () => {
  const { videoTracks, audioTracks, callHost, runTime } = createTimeHostEnv();
  const plan = speed.planRewind({
    playhead: 2.0,
    clip: { start: 0, end: 12, inPoint: 0 },
    fps: 60,
    speed: 3,
    duration: 1.5,
    repeats: 1,
    replaySpeed: 0.5,
    audioMode: "mute",
    look: "vhs",
    soundFile: "C:\\Sounds\\RewindTape.mp3",
    soundGain: 0,
  });
  // delta = 0.5 (rewind) + 3.0 (replay) = +3.5 s
  const res = runTime("rewind", plan);
  assert.equal(res.ok, true, res.error);
  assert.equal(res.value.delta, 3.5);
  assert.equal(res.prep.steps.length, 2, "Rücklauf und Zeitlupen-Replay als zwei Schritte");
  assert.deepEqual(res.value.soundTracks, ["A3"]);

  // Outro (12 -> 15.5), Meme (9 -> 12.5), bestehender Sound A3 (9 -> 12.5) synchron verschoben
  assert.equal(videoTracks[9].clips[0].start.seconds, 15.5);
  assert.equal(videoTracks[10].clips[0].start.seconds, 12.5);
  assert.equal(audioTracks[2].clips[0].start.seconds, 12.5);
  // Branding V7 verlängert (12 -> 15.5)
  assert.equal(videoTracks[6].clips[0].end.seconds, 15.5);

  // Gameplay V6: enthält Rewind-Clip (start 3.5, 3x reversed) + Replay-Clip (start 4.0, 0.5x forward)
  const rwClip = videoTracks[5].clips.find((c) => Math.abs(c.start.seconds - 3.5) < 0.02);
  const rpClip = videoTracks[5].clips.find((c) => Math.abs(c.start.seconds - 4.0) < 0.02);
  assert.ok(rwClip, "Rewind-Clip auf V6 eingefügt");
  assert.equal(rwClip.getSpeed(), 3);
  assert.equal(rwClip.isSpeedReversed(), true);
  assert.ok(rwClip.components.some((c) => /Lumetri/i.test(c.displayName)), "VHS-Look via Lumetri gesetzt");
  assert.ok(rpClip, "Replay-Clip auf V6 eingefügt");
  assert.equal(rpClip.getSpeed(), 0.5);
  assert.equal(rpClip.isSpeedReversed(), false);

  // playhead() liefert clipAtPlayhead auch nach mehrfacher Teilung
  const ph = callHost("playhead");
  assert.equal(ph.ok, true);
  assert.ok(ph.value.tracks[5].clipCount > 1);
  assert.ok(ph.value.tracks[5].clipAtPlayhead, "clipAtPlayhead liefert aktiven Clip bei mehreren Clips");
});

// --- 3. UI-Integration im Effekte-Tab (jsdom mit gebautem panel/panel.js) ---

test("Tab Effekte (jsdom): Abschnitt Zeit-Effekte mit Speed-Up und Rewind anwendbar und im Verlauf sichtbar", async (t) => {
  const panelDir = path.resolve(__dirname, "../panel");
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only",
    url: "https://panel.invalid",
  });
  const w = dom.window;
  t.after(() => w.close());

  const calls = [];
  let activeSeq = "S1"; // wie Premiere: nach dem Vorbereiten ist die Kopie aktiv
  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      calls.push(code);
      if (code.includes(".playhead(")) {
        return cb(
          JSON.stringify({
            ok: true,
            value: {
              projectId: "P1",
              seqId: activeSeq,
              seqName: "SHORT_time",
              isShort: true,
              playhead: 2.0,
              fps: 60,
              frameWidth: 1080,
              frameHeight: 1920,
              tracks: {
                1: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "f1", start: 0, end: 20, inPoint: 0, duration: 20 }, clipAtPlayhead: { nodeId: "f1", start: 0, end: 20, inPoint: 0, duration: 20 } },
                3: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "i1", start: 0, end: 20, inPoint: 0, duration: 20 }, clipAtPlayhead: { nodeId: "i1", start: 0, end: 20, inPoint: 0, duration: 20 } },
                5: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "g1", start: 0, end: 20, inPoint: 0, duration: 20 }, clipAtPlayhead: { nodeId: "g1", start: 0, end: 20, inPoint: 0, duration: 20 } },
              },
            },
          }),
        );
      }
      const refs = [{ audio: false, track: 5, start: 2 }, { audio: false, track: 1, start: 2 }];
      if (code.includes(".speedUp(")) {
        activeSeq = "S2";
        return cb(JSON.stringify({ ok: true, value: { manual: true, seqId: "S2", seqName: "SHORT_time · Speed-Up", tracks: ["V6", "V2", "A1"], steps: [{ kind: "speed", speed: 8, reverse: false, refs }], segments: [{ start: 2, slot: 3, duration: 3, speed: 8, refs }], freeze: [], audioTrim: [], selected: 2, note: "" } }));
      }
      if (code.includes(".speedUpFinish(")) {
        return cb(JSON.stringify({ ok: true, value: { delta: -2.625, newDuration: 0.375, speed: 8 } }));
      }
      if (code.includes(".rewind(")) {
        activeSeq = "S3";
        return cb(JSON.stringify({ ok: true, value: { manual: true, seqId: "S3", seqName: "SHORT_time · Rewind", tracks: ["V6", "V2", "A1"], steps: [{ kind: "rewind", speed: 3, reverse: true, refs }], segments: [], selected: 2, note: "" } }));
      }
      if (code.includes(".rewindFinish(")) {
        return cb(JSON.stringify({ ok: true, value: { delta: 2.0, soundTracks: [], note: "" } }));
      }
      return cb(JSON.stringify({ ok: true, value: {} }));
    },
  };

  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise((resolve) => w.addEventListener("load", resolve, { once: true }));
  const by = (id) => w.document.getElementById(id);

  by("tabEffects").click();
  await new Promise((r) => setTimeout(r, 30));

  const timeSection = w.document.querySelector('[data-section="time"]');
  assert.ok(timeSection, "Abschnitt Zeit-Effekte ist im Tab Effekte vorhanden");
  const suCard = timeSection.querySelector('[data-effect="speed-up"]');
  const rwCard = timeSection.querySelector('[data-effect="rewind"]');
  assert.ok(suCard && rwCard, "Karten für Speed-Up und Rewind sind sichtbar");

  // Schnellwahl 8x anklicken und Speed-Up anwenden
  suCard.querySelector('[data-speed-preset="8"]').click();
  suCard.querySelector('[data-apply-effect="speed-up"]').click();
  await new Promise((r) => setTimeout(r, 40));

  const suCall = calls.find((c) => c.includes(".speedUp("));
  assert.ok(suCall && suCall.includes('"speed":8'), "Host speedUp mit Tempo 8x aufgerufen");
  const pending = timeSection.querySelector("[data-time-pending]");
  assert.equal(pending.hidden, false, "Anleitung sichtbar");
  assert.match(pending.textContent, /Strg\+R → Geschwindigkeit 800 %, „Rückwärts abspielen“ AUS/);
  assert.match(pending.textContent, /Original bleibt unverändert/);
  // Solange offen, startet kein zweiter Zeit-Effekt
  rwCard.querySelector('[data-apply-effect="rewind"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(calls.filter((c) => c.includes(".rewind(")).length, 0);
  pending.querySelector('[data-time-action="finish"]').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(calls.some((c) => c.includes(".speedUpFinish(\"P1\",\"S2\"")), "Fertig ruft speedUpFinish auf der Kopie");
  assert.equal(pending.hidden, true);
  assert.match(by("status").textContent, /Speed-Up \(8×\).*fertig/);

  // Rewind anwenden
  rwCard.querySelector('[data-apply-effect="rewind"]').click();
  await new Promise((r) => setTimeout(r, 40));

  const rwCall = calls.find((c) => c.includes(".rewind("));
  assert.ok(rwCall && rwCall.includes('"effectId":"rewind"'), "Host rewind aufgerufen");
  assert.match(pending.textContent, /Strg\+R → Geschwindigkeit 300 %, „Rückwärts abspielen“ AN/);
  pending.querySelector('[data-time-action="finish"]').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.match(by("status").textContent, /Rewind auf .* fertig \(Timeline \+2,00 s\)/);

  // Verlauf enthält beide Zeit-Effekte ohne Dauer-Änderungs-Slider; Entfernen gibt Strg+Z-Hinweis
  const items = Array.from(by("zoomList").querySelectorAll("li.zoom-item"));
  // Jeder Zeit-Effekt hat seine eigene Kopie; der Verlauf zeigt die der aktiven Sequenz (Rewind auf S3).
  assert.equal(items.length, 1);
  assert.equal(items[0].querySelector(".zoom-item-dur-row"), null);
  items[0].querySelector(".zoom-item-del").click();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(by("status").textContent, /Original-Short ist unverändert/);
});
const windowArgs = {playhead:2, clip:{start:0,end:12,inPoint:0},fps:60,speed:3,duration:1.5};
test("Rewind verschiebt nachfolgende Schnitte auf Video und Audio genau einmal", () => {
  const env = createTimeHostEnv();
  for (const track of [env.videoTracks[5],env.audioTracks[0]]) {
    track.clips.push(env.makeClip("next.mp4",12,15),env.makeClip("next2.mp4",17,19));
  }
  const plan = speed.planRewind({...windowArgs, audioMode:"reverse", repeats:2});
  const result = env.runTime("rewind",plan);
  assert.ok(result.ok,result.error);
  assert.equal(result.value.seqId,"S2");
  for (const track of [env.videoTracks[5],env.audioTracks[0]]) {
    assert.equal(track.clips.find(c=>c.name==="next.mp4").start.seconds,12+plan.delta);
    assert.equal(track.clips.find(c=>c.name==="next2.mp4").start.seconds,17+plan.delta);
  }
});
test("Zeit-Effekte lassen das Original bei QE-Fehlern aktiv und ungeschnitten", () => {
  for(const [method,plan] of [["speedUp",speed.planSpeedUp(windowArgs)],["rewind",speed.planRewind(windowArgs)]]){
    const env=createTimeHostEnv({zeroPoint:-1.5});
    const result=env.runTime(method,plan);
    assert.equal(result.ok,false);
    assert.match(result.error,/abgebrochen\. Original unverändert/);
    assert.equal(env.ctx.app.project.activeSequence,env.original);
    assert.equal(env.original.videoTracks[1].clips.length,1);
    assert.equal(env.original.videoTracks[0].clips[0].end.seconds,12);
  }
});
test("Speed-Up und Rewind planen ganze Frames bei nicht teilbarer Länge",()=>{
  const opts={...windowArgs,duration:1,speed:8};
  assert.equal(speed.planSpeedUp(opts).newDuration,0.133333);
  assert.equal(speed.planRewind(opts).rewindDuration,0.133333);
});
test("Am Schnitt gehört der Playhead zum beginnenden Clip",()=>{
  const env=createTimeHostEnv();
  const result=env.runTime("speedUp",speed.planSpeedUp(windowArgs));
  assert.ok(result.ok,result.error);
  assert.equal(env.callHost("playhead").value.tracks[5].clipAtPlayhead.start,2);
});

test("V1: Speed-Up und Rewind bei gerundeten QE-Sekunden mit und ohne Ticks",()=>{
  for(const noTicks of [false,true])for(const method of ["speedUp","rewind"]){
    const env=createTimeHostEnv({wholeSeconds:true,noTicks});
    env.videoTracks[0].clips[0]=env.makeClip("Replay.mp4",0,12);
    const opts={...windowArgs,playhead:2.3,duration:1.5};
    const plan=method==="speedUp"?speed.planSpeedUp(opts):speed.planRewind(opts);
    const result=env.runTime(method,plan);
    assert.ok(result.ok,result.error);
    const clip=env.videoTracks[0].clips.find(c=>c.getSpeed()===3);
    assert.equal(clip.isSpeedReversed(),method==="rewind");
    assert.ok(Math.abs(clip.start.seconds-(method==="rewind"?3.8:2.3))<0.001);
  }
});
test("Rewind mit verschachteltem V1 lässt keine zusätzlichen langen Tonclips auf A1",()=>{
  const env=createTimeHostEnv({paired:true,wholeSeconds:true});
  const bg=env.makeClip("Replay",0,12);
  bg.projectItem.isSequence=()=>true;
  env.videoTracks[0].clips[0]=bg;
  const plan=speed.planRewind({...windowArgs,audioMode:"mute"});
  const result=env.runTime("rewind",plan);
  assert.ok(result.ok,result.error);
  assert.equal(env.audioTracks[0].clips.length,3);
  assert.equal(Math.max(...env.audioTracks[0].clips.map(c=>c.end.seconds)),12+plan.delta);
});

test("59,94 fps und Startzeitcode 01:00:00:00: Speed-Up und Rewind schneiden V1 auch nach 20 s exakt",()=>{
  for(const [fps,zeroPoint] of [[60000/1001,0],[60,3600],[60000/1001,215784*1001/60000]])for(const method of ["speedUp","rewind"]){
    const env=createTimeHostEnv({fps,zeroPoint});
    env.videoTracks[0].clips[0]=env.makeClip("Replay.mp4",0,40);
    for(const i of [1,3,5])env.videoTracks[i].clips[0].end.seconds=40;
    env.audioTracks[0].clips[0].end.seconds=40;
    const opts={...windowArgs,fps,playhead:Math.round(21.78*fps)/fps,clip:{start:0,end:40,inPoint:0}};
    const plan=method==="speedUp"?speed.planSpeedUp(opts):speed.planRewind(opts);
    const result=env.runTime(method,plan);
    assert.ok(result.ok,method+" "+fps+"/"+zeroPoint+": "+result.error);
    const fast=env.videoTracks[0].clips.find(c=>c.getSpeed()===3);
    assert.ok(fast,"V1-Segment mit Tempo 3 fehlt");
  }
});
test("Schnitt an falscher Stelle bricht mit Ort und Zeitcode ab",()=>{
  const env=createTimeHostEnv({zeroPoint:-1.5});
  const result=env.runTime("speedUp",speed.planSpeedUp(windowArgs));
  assert.equal(result.ok,false);
  assert.match(result.error,/statt .* geschnitten \(Zeitcode 00:00:0\d:\d\d, 60\.000 fps\)/);
});

test("Veralteter QE-Playhead (CTI) in der Sequenzkopie verhindert den Schnitt nicht",()=>{
  for(const method of ["speedUp","rewind"]){
    const env=createTimeHostEnv({staleCti:true});
    const opts={...windowArgs,playhead:4};
    const plan=method==="speedUp"?speed.planSpeedUp(opts):speed.planRewind(opts);
    const result=env.runTime(method,plan);
    assert.ok(result.ok,method+": "+result.error);
  }
});

// --- 0.2.28 halbautomatisch: Fehler beim Strg+R-Schritt klar melden, Timeline unverändert lassen ---
test("Halbautomatisch: unterschiedliches Tempo auf zwei Spuren wird gemeldet, nichts verschoben", () => {
  const env = createTimeHostEnv();
  const plan = speed.planSpeedUp({ ...windowArgs, speed: 3, duration: 3 });
  const r = env.runTime("speedUp", plan, (st, c, ref) => c._setSpeedState(ref.track === 1 ? 2 : 3, false));
  assert.equal(r.ok, false);
  assert.match(r.error, /Unterschiedliches Tempo: V\d+ \d+ %, V\d+ \d+ %/);
  assert.equal(env.videoTracks[9].clips[0].start.seconds, 12, "Outro unverändert");
});
test("Halbautomatisch: vergessenes „Rückwärts abspielen“ beim Rewind wird gemeldet", () => {
  const env = createTimeHostEnv();
  const plan = speed.planRewind({ ...windowArgs, repeats: 1, replaySpeed: 1, audioMode: "mute" });
  const r = env.runTime("rewind", plan, (st, c) => c._setSpeedState(st.speed, false));
  assert.equal(r.ok, false);
  assert.match(r.error, /„Rückwärts abspielen“ ist auf V\d+ nicht angehakt/);
});
test("Halbautomatisch: Rewind mit Replay 1× braucht nur einen Schritt und endet lückenlos", () => {
  const env = createTimeHostEnv();
  const plan = speed.planRewind({ ...windowArgs, repeats: 1, replaySpeed: 1, audioMode: "mute" });
  const r = env.runTime("rewind", plan);
  assert.ok(r.ok, r.error);
  assert.equal(r.prep.steps.length, 1);
  assert.ok(Math.abs(r.value.delta - plan.delta) < 0.02, "Timeline wächst um Rücklauf + Replay");
  assert.ok(Math.abs(env.videoTracks[9].clips[0].start.seconds - (12 + plan.delta)) < 0.02, "Outro schließt an");
});
test("Halbautomatisch: Abbrechen öffnet das Original und markiert die Kopie", () => {
  const env = createTimeHostEnv();
  const prep = env.callHost("speedUp", "P1", "S1", speed.planSpeedUp(windowArgs));
  assert.ok(prep.ok, prep.error);
  const r = env.callHost("timeCancel", "P1", prep.value.seqId, { originalId: "S1" });
  assert.ok(r.ok, r.error);
  assert.equal(env.ctx.app.project.activeSequence, env.original);
  assert.match(env.seq.name, /\(abgebrochen\)$/);
});
