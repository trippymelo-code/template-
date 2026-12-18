// 0.2.0: Tests für Zoom-Logik, Hostskript (vm-Mock) und Tab „Effekte“ (jsdom).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zoom = require("../src/core/zoom");

// --- 1. Reine Logik (src/core/zoom.js) ---

test("Punch-In: harter Sprung auf +20 %, 0,5 s halten, exakt 100 % am Ende", () => {
  const clip = { start: 0, end: 10, inPoint: 12.5, duration: 10, nodeId: "g1" };
  const p = zoom.planZoom({
    effectId: "punch-in",
    strength: 20,
    duration: 0.5,
    playhead: 4.0,
    clip,
    fps: 60,
  });
  assert.equal(p.trackIndex, 2);
  assert.equal(p.shortened, false);
  assert.equal(p.clipStart, 16.5);
  assert.equal(p.clipEnd, 17.0);
  assert.equal(p.keys.length, 4);
  assert.equal(p.keys[0].time, 16.5);
  assert.equal(p.keys[0].value, 100);
  assert.equal(p.keys[1].value, 120);
  assert.equal(p.keys[2].value, 120);
  assert.equal(p.keys[3].time, 17.0);
  assert.equal(p.keys[3].value, 100);
});

test("Smooth Zoom: weich auf +15 % in 0,3 s, 0,4 s halten, weich zurück in 0,3 s", () => {
  const clip = { start: 1.0, end: 11.0, inPoint: 5.0, duration: 10, nodeId: "g1" };
  const p = zoom.planZoom({
    effectId: "smooth-zoom",
    strength: 15,
    duration: 1.0,
    playhead: 3.0,
    clip,
    fps: 60,
  });
  // Clipzeit = 3.0 - 1.0 + 5.0 = 7.0
  assert.equal(p.clipStart, 7.0);
  assert.equal(p.clipEnd, 8.0);
  assert.deepEqual(
    p.keys.map((k) => [k.time, k.value]),
    [
      [7.0, 100],
      [7.3, 115],
      [7.7, 115],
      [8.0, 100],
    ],
  );
});

test("Reaction Zoom auf V2 (Facecam): +25 %, 0,15 s rein, 0,7 s halten, 0,15 s raus", () => {
  const clip = { start: 0, end: 12, inPoint: 2.0, duration: 12, nodeId: "f1" };
  const p = zoom.planZoom({
    effectId: "reaction-zoom",
    strength: 25,
    duration: 1.0,
    playhead: 2.0,
    clip,
    fps: 60,
  });
  assert.equal(p.trackIndex, 1);
  assert.equal(p.role, "face");
  assert.deepEqual(
    p.keys.map((k) => [k.time, k.value]),
    [
      [4.0, 100],
      [4.15, 125],
      [4.85, 125],
      [5.0, 100],
    ],
  );
});

test("Kürzen am Clipende: Dauer wird begrenzt und shortened gemeldet", () => {
  const clip = { start: 0, end: 5.0, inPoint: 0, duration: 5.0, nodeId: "g1" };
  const p = zoom.planZoom({
    effectId: "smooth-zoom",
    strength: 15,
    duration: 1.0,
    playhead: 4.6,
    clip,
    fps: 60,
  });
  assert.equal(p.shortened, true);
  assert.equal(p.duration, 0.4);
  assert.equal(p.timelineEnd, 5.0);
  assert.equal(p.keys[p.keys.length - 1].time, 5.0);
  assert.equal(p.keys[p.keys.length - 1].value, 100);
});

test("Überschneidung auf derselben Spur wird abgelehnt, andere Spur ist erlaubt", () => {
  const clip = { start: 0, end: 10, inPoint: 0, duration: 10, nodeId: "g1" };
  const existing = [
    { id: "z1", trackIndex: 2, label: "Punch-In", timelineStart: 3.0, timelineEnd: 3.5 },
  ];
  assert.throws(
    () =>
      zoom.planZoom({
        effectId: "smooth-zoom",
        strength: 15,
        duration: 1.0,
        playhead: 3.2,
        clip,
        fps: 60,
        existing,
      }),
    /Überschneidung/,
  );
  // Andere Spur (V2 Facecam) zur selben Zeit ist erlaubt:
  const onFace = zoom.planZoom({
    effectId: "reaction-zoom",
    strength: 25,
    duration: 1.0,
    playhead: 3.2,
    clip,
    fps: 60,
    existing,
  });
  assert.equal(onFace.trackIndex, 1);
});

test("Playhead außerhalb des Clips oder Clip zu kurz wird abgelehnt", () => {
  const clip = { start: 2.0, end: 6.0, inPoint: 0, duration: 4.0, nodeId: "g1" };
  assert.throws(
    () =>
      zoom.planZoom({
        effectId: "punch-in",
        strength: 20,
        duration: 0.5,
        playhead: 1.5,
        clip,
        fps: 60,
      }),
    /außerhalb des Clips/,
  );
  assert.throws(
    () =>
      zoom.planZoom({
        effectId: "punch-in",
        strength: 20,
        duration: 0.5,
        playhead: 5.98,
        clip,
        fps: 60,
      }),
    /zu kurz/,
  );
});

// --- 2. Host-Tests per vm-Mock (panel/jsx/host.jsx) ---

function list(key, items = []) {
  Object.defineProperty(items, key, {
    get() {
      return this.length;
    },
  });
  return items;
}

function makeParam(ctx, displayName, initialValue, opts = {}) {
  let v = Array.isArray(initialValue)
    ? vm.runInContext(JSON.stringify(initialValue), ctx)
    : initialValue;
  let varying = false;
  const keys = new Map();
  const interps = new Map();
  const writes = [];
  return {
    displayName,
    writes,
    keys,
    interps,
    getValue() {
      return v;
    },
    setValue(x) {
      writes.push(x);
      v = x;
    },
    isTimeVarying() {
      return varying;
    },
    setTimeVarying(flag) {
      varying = !!flag;
      if (!varying) {
        keys.clear();
        interps.clear();
      }
    },
    addKey(t) {
      if (opts.failOnAddKey && opts.failOnAddKey(t, keys.size)) {
        throw new Error("Mock-Keyframe abgelehnt");
      }
      keys.set(Number(t), v);
    },
    setValueAtKey(t, val) {
      if (opts.rejectKeyValue && opts.rejectKeyValue(t, val)) {
        keys.set(Number(t), 999);
        return;
      }
      keys.set(Number(t), val);
    },
    getValueAtKey(t) {
      return keys.get(Number(t));
    },
    removeKey(t) {
      const num = typeof t === "object" && t !== null ? Number(t.seconds) : Number(t);
      keys.delete(num);
      interps.delete(num);
    },
    getKeys() {
      return Array.from(keys.keys()).sort((a, b) => a - b);
    },
    setInterpolationTypeAtKey(t, code) {
      interps.set(Number(t), code);
    },
  };
}

const TF_NAMES = {
  en: { anchor: "Anchor Point", position: "Position", uniform: "Uniform Scale", height: "Scale Height", width: "Scale Width", skew: "Skew" },
  de: { anchor: "Ankerpunkt", position: "Position", uniform: "Gleichmäßige Skalierung", height: "Skalierungshöhe", width: "Skalierungsbreite", skew: "Neigung" },
};
const tfParam = (tf, key, german = false) =>
  tf.properties.find((p) => p.displayName === (german ? TF_NAMES.de : TF_NAMES.en)[key]);

function createHostEnv(options = {}) {
  function MockTime() {
    this.seconds = 0;
  }
  Object.defineProperty(MockTime.prototype, "ticks", {
    get() {
      return String(Math.round(this.seconds * 254016000000));
    },
  });
  const ctx = vm.createContext({ Folder: {}, File: function () { this.exists = true; }, Time: MockTime });
  function makeClip(nodeId, mediaPath, cropVals = [0, 0, 0, 0]) {
    const motionPos = makeParam(ctx, "Position", [0.5, 0.5]);
    const motionScale = makeParam(ctx, "Scale", 170);
    const opacity = makeParam(ctx, "Opacity", 100);
    const cropComps = [
      makeParam(ctx, "Left", cropVals[0]),
      makeParam(ctx, "Top", cropVals[1]),
      makeParam(ctx, "Right", cropVals[2]),
      makeParam(ctx, "Bottom", cropVals[3]),
    ];
    const components = list("numItems", [
      { matchName: "ADBE Motion", displayName: "Bewegung", properties: list("numItems", [motionPos, motionScale]) },
      { matchName: "ADBE Opacity", displayName: "Deckkraft", properties: list("numItems", [opacity]) },
      { matchName: "ADBE Crop", displayName: "Zuschneiden", properties: list("numItems", cropComps) },
    ]);
    return {
      nodeId,
      start: { seconds: 0 },
      end: { seconds: 10 },
      inPoint: { seconds: 5 },
      duration: { seconds: 10 },
      projectItem: { isSequence: () => false, getMediaPath: () => mediaPath },
      components,
      _motionPos: motionPos,
      _motionScale: motionScale,
      _opacity: opacity,
    };
  }

  const v1 = makeClip("c1", "C:\\Medien\\Spiel.mp4");
  const v2 = makeClip("c2", "C:\\Medien\\Spiel.mp4", [0, 33, 85, 52.5]); // OBS Facecam-Crop
  const v3 = makeClip("c3", "C:\\Medien\\Spiel.mp4");
  // 0.2.2: Spuren können Standbilder aufnehmen (Flash). overwriteClip überschreibt wie Premiere alles,
  // was im Bereich [Start, Start + Standbilddauer) beginnt; ohne setOutPoint gilt die Standarddauer 5 s.
  let stillCount = 0;
  function makeTrack(clipsArr, locked = () => false) {
    const track = { clips: list("numItems", clipsArr), isLocked: locked };
    track.overwriteClip = (item, t) => {
      const start = Number(t.seconds);
      const len = item.out || 5;
      for (let i = track.clips.length - 1; i >= 0; i--) {
        const cs = Number(track.clips[i].start.seconds);
        if (cs >= start - 1e-6 && cs < start + len) track.clips.splice(i, 1);
      }
      const op = makeParam(ctx, "Opacity", 100, options.flashOpacityOpts || {});
      const clip = {
        nodeId: "fl" + ++stillCount,
        start: { seconds: start },
        end: { seconds: start + len },
        inPoint: { seconds: 0 },
        projectItem: item,
        components: list("numItems", [
          { matchName: "ADBE Opacity", displayName: "Opacity", properties: list("numItems", [op]) },
          makeClip("mock", "").components[0],
        ]),
        move(delta) {
          this.start.seconds += delta.seconds;
          this.end.seconds += delta.seconds;
        },
        _opacity: op,
        remove() {
          const i = track.clips.indexOf(clip);
          if (i >= 0) track.clips.splice(i, 1);
        },
      };
      track.clips.push(clip);
      track.clips.sort((a, b) => a.start.seconds - b.start.seconds);
    };
    return track;
  }
  const tracks = list("numTracks", [
    makeTrack([v1]),
    makeTrack([v2], () => !!options.lockV2),
    makeTrack([v3], () => !!options.lockV3),
  ]);
  const imported = new Map();

  let playerPos = options.playhead ?? 4.0;
  const seq = {
    sequenceID: "S1",
    name: options.seqName || "SHORT_012",
    timebase: String(254016000000 / 60),
    getPlayerPosition: () => ({ seconds: playerPos }),
    getSettings: () => ({ videoFrameWidth: 1080, videoFrameHeight: 1920 }),
    videoTracks: tracks,
  };

  ctx.app = {
    project: {
      documentID: "P1",
      name: "Test.prproj",
      rootItem: {
        findItemsMatchingMediaPath: (p) => (imported.has(p) ? [imported.get(p)] : []),
      },
      importFiles(paths) {
        for (const p of paths)
          imported.set(p, {
            getMediaPath: () => p,
            setOutPoint(tickVal) {
              if (!options.ignoreOutPoint) this.out = Number(tickVal) / 254016000000;
            },
          });
      },
      activeSequence: seq,
      sequences: list("numSequences", [seq]),
    },
    enableQE() {},
  };

  ctx.qe = {
    project: {
      getActiveSequence: () => ({
        addTracks(n) {
          for (let i = 0; i < n; i++) tracks.push(makeTrack([]));
        },
        getVideoTrackAt: (ti) => ({
          getItemAt: () => ({
            addVideoEffect(fx) {
              if (!fx || options.failAddTransform) return;
              const clip = tracks[ti].clips[0];
              // 0.2.1: Parameter wie im echten Premiere 26 (live geprüft): Transform hat kein „Scale“,
              // sondern „Uniform Scale“ (Häkchen, standardmäßig aus), „Scale Height“ und „Scale Width“.
              const n = options.german ? TF_NAMES.de : TF_NAMES.en;
              const c0 = options.pixelAnchor ? [960, 540] : [0.5, 0.5];
              const tfAnchor = makeParam(ctx, n.anchor, c0);
              const tfPos = makeParam(ctx, n.position, c0);
              const tfUniform = makeParam(ctx, n.uniform, false);
              const tfScale = makeParam(ctx, n.height, 100, options.scaleOpts || {});
              const tfWidth = makeParam(ctx, n.width, 100);
              const tfSkew = makeParam(ctx, n.skew, 0);
              clip.components.push({
                matchName: "ADBE Geometry2",
                displayName: options.german ? "Transformieren" : "Transform",
                properties: list("numItems", [tfAnchor, tfPos, tfUniform, tfScale, tfWidth, tfSkew]),
              });
            },
          }),
        }),
      }),
      getVideoEffectByName: (name) =>
        !options.failAddTransform && (name === "Transform" || name === "Transformieren")
          ? { name }
          : null,
    },
  };

  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "../panel/jsx/host.jsx"), "utf8"),
    ctx,
  );
  const callHost = (method, ...args) =>
    JSON.parse(
      vm.runInContext(
        "TrippyStudioCEP." + method + "(" + args.map((a) => JSON.stringify(a)).join(",") + ")",
        ctx,
      ),
    );
  return {
    callHost,
    tracks,
    imported,
    v2,
    v3,
    setPlayhead(sec) {
      playerPos = sec;
    },
  };
}

test("Host: Transformieren wird ergänzt, Keyframes landen zur Clipzeit, Bewegung bleibt unberührt", () => {
  const env = createHostEnv({ playhead: 4.0 });
  const ph = env.callHost("playhead");
  assert.equal(ph.ok, true, ph.error);
  assert.equal(ph.value.seqName, "SHORT_012");
  assert.equal(ph.value.playhead, 4.0);

  const plan = zoom.planZoom({
    effectId: "punch-in",
    strength: 20,
    duration: 0.5,
    playhead: ph.value.playhead,
    clip: ph.value.tracks[2].clip,
    fps: ph.value.fps,
  });
  const res = env.callHost("zoom", "P1", "S1", plan);
  assert.equal(res.ok, true, res.error);

  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  assert.ok(tf, "Transformieren-Effekt wurde hinzugefügt");
  const tfScale = tfParam(tf, "height");
  assert.equal(tfScale.isTimeVarying(), true);
  // Clipzeit = 4.0 - 0 + 5.0 = 9.0 bis 9.5
  assert.equal(tfScale.getValueAtKey(9.0), 100);
  assert.equal(tfScale.getValueAtKey(9.5), 100);
  assert.equal(env.v3._motionScale.isTimeVarying(), false, "Bewegung bleibt ohne Keyframes");
  assert.equal(env.v3._motionScale.getValue(), 170);
});

test("Host: Facecam-Zoom setzt Ankerpunkt und Position in Transformieren auf Crop-Mitte", () => {
  const env = createHostEnv({ playhead: 2.0 });
  const ph = env.callHost("playhead").value;
  const anchor = zoom.cropAnchor([0, 0.33, 0.15, 0.145]); // [0.075, 0.4025]
  const plan = zoom.planZoom({
    effectId: "reaction-zoom",
    strength: 25,
    duration: 1.0,
    playhead: ph.playhead,
    clip: ph.tracks[1].clip,
    fps: ph.fps,
    anchor,
  });
  const res = env.callHost("zoom", "P1", "S1", plan);
  assert.equal(res.ok, true, res.error);
  const tf = env.v2.components.find((c) => c.matchName === "ADBE Geometry2");
  assert.ok(tf);
  const ap = tfParam(tf, "anchor");
  const po = tfParam(tf, "position");
  assert.deepEqual(JSON.parse(JSON.stringify(ap.getValue())), anchor);
  assert.deepEqual(JSON.parse(JSON.stringify(po.getValue())), anchor);
});

test("Host: Fehler mitten im Zoom setzt alle Keyframes zurück (Rollback)", () => {
  const env = createHostEnv({
    playhead: 4.0,
    scaleOpts: { rejectKeyValue: (_t, val) => val === 120 },
  });
  const ph = env.callHost("playhead").value;
  const plan = zoom.planZoom({
    effectId: "punch-in",
    strength: 20,
    duration: 0.5,
    playhead: ph.playhead,
    clip: ph.tracks[2].clip,
    fps: ph.fps,
  });
  const res = env.callHost("zoom", "P1", "S1", plan);
  assert.equal(res.ok, false);
  assert.doesNotMatch(res.error, /Rücknahme unvollständig/);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  const tfScale = tfParam(tf, "height");
  assert.equal(tfScale.isTimeVarying(), false);
  assert.equal(tfScale.getKeys().length, 0);
  assert.equal(tfScale.getValue(), 100);
});

test("Host: Fehlendes Transformieren bricht klar ab ohne Fallback auf Bewegung", () => {
  const env = createHostEnv({ playhead: 4.0, failAddTransform: true });
  const ph = env.callHost("playhead").value;
  const plan = zoom.planZoom({
    effectId: "punch-in",
    strength: 20,
    duration: 0.5,
    playhead: ph.playhead,
    clip: ph.tracks[2].clip,
    fps: ph.fps,
  });
  const res = env.callHost("zoom", "P1", "S1", plan);
  assert.equal(res.ok, false);
  assert.match(res.error, /Transformieren/);
  assert.equal(env.v3._motionScale.isTimeVarying(), false);
});

test("Host: Gesperrte Spur gibt klare Meldung und ändert nichts", () => {
  const env = createHostEnv({ playhead: 4.0, lockV3: true });
  const ph = env.callHost("playhead").value;
  assert.equal(ph.tracks[2].locked, true);
  const plan = zoom.planZoom({
    effectId: "punch-in",
    strength: 20,
    duration: 0.5,
    playhead: ph.playhead,
    clip: ph.tracks[2].clip,
    fps: ph.fps,
  });
  const res = env.callHost("zoom", "P1", "S1", plan);
  assert.equal(res.ok, false);
  assert.match(res.error, /gesperrt/);
});

test("Host: Rückgängig entfernt nur den eigenen Zoom; danach ohne Keyframes zurück auf 100 %", () => {
  const env = createHostEnv({ playhead: 2.0 });
  const ph1 = env.callHost("playhead").value;
  const z1 = zoom.planZoom({
    effectId: "punch-in",
    strength: 20,
    duration: 0.5,
    playhead: 2.0,
    clip: ph1.tracks[2].clip,
    fps: 60,
  });
  assert.equal(env.callHost("zoom", "P1", "S1", z1).ok, true);

  const z2 = zoom.planZoom({
    effectId: "smooth-zoom",
    strength: 15,
    duration: 1.0,
    playhead: 5.0,
    clip: ph1.tracks[2].clip,
    fps: 60,
  });
  assert.equal(env.callHost("zoom", "P1", "S1", z2).ok, true);

  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  const tfScale = tfParam(tf, "height");
  assert.equal(tfScale.getKeys().length, 8);

  // Nur z2 entfernen: z1 bleibt vollständig erhalten
  const u2 = env.callHost("unzoom", "P1", "S1", {
    trackIndex: 2,
    clipNodeId: "c3",
    keys: z2.keys.map((k) => k.time),
    remainingCount: 1,
  });
  assert.equal(u2.ok, true, u2.error);
  assert.equal(u2.value.cleared, false);
  assert.equal(tfScale.getKeys().length, 4);
  assert.equal(tfScale.isTimeVarying(), true);

  // Jetzt auch z1 entfernen: Transformieren-Skalierung zurück auf 100 % ohne Keyframes
  const u1 = env.callHost("unzoom", "P1", "S1", {
    trackIndex: 2,
    clipNodeId: "c3",
    keys: z1.keys.map((k) => k.time),
    remainingCount: 0,
  });
  assert.equal(u1.ok, true, u1.error);
  assert.equal(u1.value.cleared, true);
  assert.equal(tfScale.getKeys().length, 0);
  assert.equal(tfScale.isTimeVarying(), false);
  assert.equal(tfScale.getValue(), 100);
});

test("WICHTIG: Nach einem Zoom läuft applyEdits (Live-Bearbeitung) ohne Fehler", () => {
  const env = createHostEnv({ playhead: 3.0 });
  const ph = env.callHost("playhead").value;
  const plan = zoom.planZoom({
    effectId: "smooth-zoom",
    strength: 15,
    duration: 1.0,
    playhead: 3.0,
    clip: ph.tracks[2].clip,
    fps: 60,
  });
  assert.equal(env.callHost("zoom", "P1", "S1", plan).ok, true);

  const editRes = env.callHost("apply", "P1", "S1", 1080, 1920, [
    {
      index: 2,
      path: "C:/Medien/Spiel.mp4",
      position: [0.45, 0.55],
      scale: 1.8,
      heightScale: 1.8,
      opacity: 95,
    },
  ]);
  assert.equal(editRes.ok, true, editRes.error);
  assert.equal(env.v3._motionScale.getValue(), 180);
  assert.equal(env.v3._opacity.getValue(), 95);
});

// --- 3. Tab-UI (jsdom) ---

test("Tab Effekte (jsdom): Short ist Standard, Tab-Wechsel funktioniert, gespeicherte Werte werden geladen", async () => {
  const { JSDOM } = require("jsdom");
  const root = path.resolve(__dirname, "../panel");
  const dom = new JSDOM(fs.readFileSync(path.join(root, "index.html"), "utf8"), {
    url: "https://test.invalid",
    runScripts: "outside-only",
  });
  const w = dom.window;
  w.cep_node = { require };

  const calls = [];
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      calls.push(code);
      if (code.startsWith("TrippyStudioCEP.playhead(")) {
        cb(
          JSON.stringify({
            ok: true,
            value: {
              projectId: "P1",
              projectName: "Test.prproj",
              seqId: "S1",
              seqName: "SHORT_012",
              isShort: true,
              playhead: 4.2,
              fps: 60,
              tracks: {
                1: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "f1", start: 0, end: 15, inPoint: 0, duration: 15 } },
                2: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "g1", start: 0, end: 15, inPoint: 0, duration: 15 } },
              },
            },
          }),
        );
        return;
      }
      if (code.startsWith("TrippyStudioCEP.zoom(")) {
        cb(JSON.stringify({ ok: true, value: { clipNodeId: "g1", note: "" } }));
        return;
      }
      if (code.startsWith("TrippyStudioCEP.unzoom(")) {
        cb(JSON.stringify({ ok: true, value: { cleared: true, remaining: 0, note: "" } }));
        return;
      }
      cb(JSON.stringify({ ok: false, error: "Unerwarteter Aufruf: " + code }));
    },
  };

  // Gespeicherte Werte vorab in localStorage legen
  w.localStorage.setItem(
    zoom.PREFS_KEY,
    JSON.stringify({
      version: 1,
      values: {
        "punch-in": { strength: 30, duration: 0.75 },
        "smooth-zoom": { strength: 18, duration: 1.2 },
        "reaction-zoom": { strength: 28, duration: 0.9 },
      },
    }),
  );

  w.eval(fs.readFileSync(path.join(root, "panel.js"), "utf8"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));

  // Beim Start: bisheriger Bereich ist Standard, kein Hostzugriff
  assert.equal(calls.length, 0, "Kein Hostzugriff beim Start");
  assert.equal(w.document.getElementById("editor").hidden, false);
  assert.equal(w.document.getElementById("effects").hidden, true);
  assert.equal(w.document.getElementById("tabShort").classList.contains("active"), true);

  // Gespeicherte Werte wurden in die Karten (Regler + Zahlenfelder) geladen
  const punchCard = w.document.querySelector('[data-effect="punch-in"]');
  assert.equal(punchCard.querySelector('input[type="number"][data-param="strength"]').value, "30");
  assert.equal(punchCard.querySelector('input[type="range"][data-param="strength"]').value, "30");
  assert.equal(punchCard.querySelector('input[type="number"][data-param="duration"]').value, "0.75");
  assert.equal(punchCard.querySelector('input[type="range"][data-param="duration"]').value, "0.75");

  // Wechsel zu Tab „Effekte“
  w.document.getElementById("tabEffects").click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(w.document.getElementById("editor").hidden, true);
  assert.equal(w.document.getElementById("effects").hidden, false);
  assert.match(w.document.getElementById("effectsContext").textContent, /SHORT_012 · 00:00:04:12/);

  // Punch-In anwenden
  punchCard.querySelector("button.zoom-apply").click();
  assert.equal(zoom.readZooms(w.localStorage).length,0);
  punchCard.querySelector(".durationChoices button").click();
  punchCard.querySelector(".durationStep .primary").click();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(w.document.getElementById("status").textContent, /Punch-In auf V3/);
  const savedZooms = zoom.readZooms(w.localStorage);
  assert.equal(savedZooms.length, 1);
  assert.equal(savedZooms[0].strength, 30);
  assert.equal(w.document.getElementById("undoLastZoom").disabled, false);
  assert.equal(w.localStorage.getItem("trippy.library.v1"), null, "trippy.library.v1 bleibt unberührt");

  // Rückgängig klicken
  w.document.getElementById("undoLastZoom").click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(zoom.readZooms(w.localStorage).length, 0);
  assert.match(w.document.getElementById("status").textContent, /rückgängig gemacht/);

  // Zurück zum Tab „Short“
  w.document.getElementById("tabShort").click();
  assert.equal(w.document.getElementById("editor").hidden, false);
  assert.equal(w.document.getElementById("effects").hidden, true);
});

// 0.2.1: Live-Fehler aus 0.2.0 („Parameter Skalierung im Effekt Transformieren fehlt“, Hostskript Zeile 712).
function punchPlan(env) {
  const ph = env.callHost("playhead").value;
  return zoom.planZoom({ effectId: "punch-in", strength: 20, duration: 0.5, playhead: ph.playhead, clip: ph.tracks[2].clip, fps: ph.fps });
}

test("Host 0.2.1: Zoom nutzt „Scale Height“ und schaltet „Uniform Scale“ ein (englisches Premiere)", () => {
  const env = createHostEnv({ playhead: 4.0 });
  const res = env.callHost("zoom", "P1", "S1", punchPlan(env));
  assert.equal(res.ok, true, res.error);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  assert.equal(tfParam(tf, "uniform").getValue(), true, "Uniform Scale muss an sein, sonst wird nur die Höhe gestreckt");
  const h = tfParam(tf, "height");
  assert.equal(h.isTimeVarying(), true);
  assert.equal(h.getKeys().length, 4);
  assert.equal(tfParam(tf, "width").isTimeVarying(), false, "Scale Width bleibt unberührt");
});

test("Host 0.2.1: Zoom funktioniert mit deutschen Parameternamen", () => {
  const env = createHostEnv({ playhead: 4.0, german: true });
  const res = env.callHost("zoom", "P1", "S1", punchPlan(env));
  assert.equal(res.ok, true, res.error);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  assert.equal(tfParam(tf, "uniform", true).getValue(), true);
  assert.equal(tfParam(tf, "height", true).isTimeVarying(), true);
  const u = env.callHost("unzoom", "P1", "S1", { trackIndex: 2, clipNodeId: "c3", keys: punchPlan(env).keys.map((k) => k.time), remainingCount: 0 });
  assert.equal(u.ok, true, u.error);
  assert.equal(tfParam(tf, "height", true).getValue(), 100);
});

test("Host 0.2.1: Rollback stellt auch „Uniform Scale“ wieder her", () => {
  const env = createHostEnv({ playhead: 4.0, scaleOpts: { rejectKeyValue: (_t, val) => val === 120 } });
  const res = env.callHost("zoom", "P1", "S1", punchPlan(env));
  assert.equal(res.ok, false);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  assert.equal(tfParam(tf, "uniform").getValue(), false);
  assert.equal(tfParam(tf, "height").getKeys().length, 0);
});

test("Host 0.2.1: Facecam-Ankerpunkt wird in Pixel umgerechnet, wenn Premiere Pixel liefert", () => {
  const env = createHostEnv({ playhead: 2.0, pixelAnchor: true });
  const ph = env.callHost("playhead").value;
  const anchor = zoom.cropAnchor([0, 0.33, 0.15, 0.145]);
  const plan = zoom.planZoom({ effectId: "reaction-zoom", strength: 25, duration: 1.0, playhead: ph.playhead, clip: ph.tracks[1].clip, fps: ph.fps, anchor });
  const res = env.callHost("zoom", "P1", "S1", plan);
  assert.equal(res.ok, true, res.error);
  const tf = env.v2.components.find((c) => c.matchName === "ADBE Geometry2");
  const ap = JSON.parse(JSON.stringify(tfParam(tf, "anchor").getValue()));
  assert.ok(Math.abs(ap[0] - anchor[0] * 1920) < 0.02 && Math.abs(ap[1] - anchor[1] * 1080) < 0.02, String(ap));
  assert.deepEqual(JSON.parse(JSON.stringify(tfParam(tf, "position").getValue())), ap);
  // Zweiter Facecam-Zoom lässt den bereits gesetzten Ankerpunkt stehen
  const plan2 = zoom.planZoom({ effectId: "reaction-zoom", strength: 25, duration: 1.0, playhead: 6.0, clip: ph.tracks[1].clip, fps: ph.fps, anchor });
  assert.equal(env.callHost("zoom", "P1", "S1", plan2).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(tfParam(tf, "anchor").getValue())), ap);
});

// --- 0.2.2: Effekt-Bibliothek (Shake, Pop, Flash) ---

const gameClip = { start: 0, end: 10, inPoint: 5, duration: 10, nodeId: "c3" };

test("Effekte 0.2.2: Shake, Pop und Flash stehen im Modul mit eigenen Grenzen", () => {
  const ids = zoom.EFFECTS.map((e) => e.id);
  for (const id of ["punch-in", "smooth-zoom", "reaction-zoom", "shake", "pop", "flash"]) assert.ok(ids.includes(id), id);
  assert.deepEqual(zoom.EFFECTS.filter((e) => e.group === "effect").map((e) => e.id), ["shake", "pop", "flash", "flash-pulse"]);
  assert.equal(zoom.validateParams("shake", 0.5, 0.4).strength, 0.5, "Shake erlaubt kleine Ausschläge");
  assert.throws(() => zoom.validateParams("punch-in", 0.5, 0.5), /Punch-In: Stärke/);
  assert.throws(() => zoom.validateParams("flash", 120, 0.3), /Flash: Stärke/);
  const prefs = zoom.readPrefs(null);
  assert.deepEqual(prefs.flash, { strength: 80, duration: 0.3 });
});

test("Effekte 0.2.2: Shake-Plan klingt ab und endet exakt auf der Ausgangsposition", () => {
  const p = zoom.planZoom({ effectId: "shake", strength: 4, duration: 0.5, playhead: 2, clip: gameClip, fps: 60 });
  assert.equal(p.param, "position");
  assert.equal(p.keys.length, Math.round(0.5 * 24) + 1);
  assert.deepEqual(p.keys[0].value, [0, 0]);
  assert.deepEqual(p.keys[p.keys.length - 1].value, [0, 0]);
  assert.equal(p.keys[0].time, 7);
  assert.equal(p.keys[p.keys.length - 1].time, 7.5);
  const mag = (k) => Math.hypot(k.value[0], k.value[1]);
  assert.ok(mag(p.keys[1]) <= 0.04 + 1e-9 && mag(p.keys[1]) > 0.02);
  assert.ok(mag(p.keys[p.keys.length - 2]) < mag(p.keys[1]), "abklingend");
});

test("Effekte 0.2.2: Pop federt über 100 % hinaus und leicht darunter zurück", () => {
  const p = zoom.planZoom({ effectId: "pop", strength: 12, duration: 0.4, playhead: 2, clip: gameClip, fps: 60 });
  assert.equal(p.param, "scale");
  assert.deepEqual(p.keys.map((k) => k.value), [100, 112, 97, 100]);
});

test("Effekte 0.2.2: Flash-Plan: Keyframes ab Standbildbeginn, 0 → Stärke → 0", () => {
  const p = zoom.planZoom({ effectId: "flash", strength: 80, duration: 0.3, playhead: 2, clip: gameClip, fps: 60, trackIndex: 11 });
  assert.equal(p.trackName, "V12");
  assert.equal(p.timelineStart, 2);
  assert.deepEqual(p.keys.map((k) => [k.time, k.value]), [[0, 0], [0.045, 80], [0.3, 0]]);
});

test("Effekte 0.2.2: Überschneidung gilt je Spur und Wert (Pop vs. Zoom ja, Shake vs. Zoom nein)", () => {
  const existing = [{ trackIndex: 2, timelineStart: 2, timelineEnd: 2.5, label: "Punch-In" }];
  assert.throws(() => zoom.planZoom({ effectId: "pop", strength: 12, duration: 0.3, playhead: 2.2, clip: gameClip, fps: 60, existing }), /Überschneidung/);
  const sh = zoom.planZoom({ effectId: "shake", strength: 3, duration: 0.3, playhead: 2.2, clip: gameClip, fps: 60, existing });
  assert.equal(sh.param, "position");
});

test("Host 0.2.2: Shake setzt Position-Keyframes um die Ausgangsposition und Rückgängig stellt sie wieder her", () => {
  const env = createHostEnv({ playhead: 2.0 });
  const p = zoom.planZoom({ effectId: "shake", strength: 4, duration: 0.5, playhead: 2, clip: gameClip, fps: 60 });
  const res = env.callHost("zoom", "P1", "S1", p);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(JSON.parse(JSON.stringify(res.value.base)), [0.5, 0.5]);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  const po = tfParam(tf, "position");
  assert.equal(po.isTimeVarying(), true);
  assert.equal(po.getKeys().length, p.keys.length);
  const k1 = JSON.parse(JSON.stringify(po.getValueAtKey(p.keys[1].time)));
  assert.ok(Math.abs(k1[0] - (0.5 + p.keys[1].value[0])) < 1e-9);
  assert.equal(tfParam(tf, "height").isTimeVarying(), false, "Größe bleibt unberührt");
  assert.equal(env.v3._motionPos.isTimeVarying(), false, "Bewegung bleibt unberührt");
  const u = env.callHost("unzoom", "P1", "S1", { trackIndex: 2, clipNodeId: "c3", keys: p.keys.map((k) => k.time), remainingCount: 0, param: "position", base: [0.5, 0.5] });
  assert.equal(u.ok, true, u.error);
  assert.equal(po.isTimeVarying(), false);
  assert.deepEqual(JSON.parse(JSON.stringify(po.getValue())), [0.5, 0.5]);
});

test("Host 0.2.2: Shake rechnet in Pixel um, wenn Premiere Pixel liefert", () => {
  const env = createHostEnv({ playhead: 2.0, pixelAnchor: true });
  const p = zoom.planZoom({ effectId: "shake", strength: 4, duration: 0.5, playhead: 2, clip: gameClip, fps: 60 });
  assert.equal(env.callHost("zoom", "P1", "S1", p).ok, true);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  const k1 = JSON.parse(JSON.stringify(tfParam(tf, "position").getValueAtKey(p.keys[1].time)));
  assert.ok(Math.abs(k1[0] - (960 + p.keys[1].value[0] * 1920)) < 1e-6, String(k1));
  assert.ok(Math.abs(k1[1] - (540 + p.keys[1].value[1] * 1080)) < 1e-6, String(k1));
});

test("Host 0.2.2: Pop läuft über Scale Height mit Uniform Scale", () => {
  const env = createHostEnv({ playhead: 2.0 });
  const p = zoom.planZoom({ effectId: "pop", strength: 12, duration: 0.4, playhead: 2, clip: gameClip, fps: 60 });
  assert.equal(env.callHost("zoom", "P1", "S1", p).ok, true);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  const h = tfParam(tf, "height");
  assert.deepEqual(p.keys.map((k) => h.getValueAtKey(k.time)), [100, 112, 97, 100]);
  assert.equal(tfParam(tf, "uniform").getValue(), true);
});

function flashPlan(at, dur = 0.3) {
  return Object.assign(zoom.planZoom({ effectId: "flash", strength: 80, duration: dur, playhead: at, clip: gameClip, fps: 60, trackIndex: 11 }), { file: "C:\\Medien\\Flash_1080x1920.tga" });
}

test("Host 0.2.2: Flash legt V12 an, setzt das Standbild an die Abspielposition und blendet die Deckkraft", () => {
  const env = createHostEnv({ playhead: 2.0 });
  const res = env.callHost("flash", "P1", "S1", flashPlan(2));
  assert.equal(res.ok, true, res.error);
  assert.equal(env.tracks.length, 12, "Spuren bis V12 angelegt");
  const clips = env.tracks[11].clips;
  assert.equal(clips.length, 1);
  assert.equal(clips[0].start.seconds, 2);
  assert.ok(Math.abs(clips[0].end.seconds - 2.3) < 0.01);
  const op = clips[0]._opacity;
  assert.deepEqual([0, 0.045, 0.3].map((t) => op.getValueAtKey(t)), [0, 80, 0]);
  assert.equal(res.value.clipNodeId, clips[0].nodeId);
  const ph = env.callHost("playhead").value;
  assert.equal(ph.tracks[11].exists, true);
  assert.equal(ph.frameWidth, 1080);
});

test("Host 0.2.2: Zweiter Flash überschreibt keinen späteren, Überschneidung wird abgelehnt, Rückgängig entfernt nur den eigenen", () => {
  const env = createHostEnv({ playhead: 2.0 });
  assert.equal(env.callHost("flash", "P1", "S1", flashPlan(4)).ok, true);
  const second = env.callHost("flash", "P1", "S1", flashPlan(2));
  assert.equal(second.ok, true, second.error);
  assert.deepEqual(env.tracks[11].clips.map((c) => c.start.seconds), [2, 4]);
  const clash = env.callHost("flash", "P1", "S1", flashPlan(2.1));
  assert.equal(clash.ok, false);
  assert.match(clash.error, /schon ein Flash/);
  const u = env.callHost("unflash", "P1", "S1", { trackIndex: 11, clipNodeId: second.value.clipNodeId });
  assert.equal(u.ok, true, u.error);
  assert.deepEqual(env.tracks[11].clips.map((c) => c.start.seconds), [4]);
});

test("Host 0.2.2: Ignoriert Premiere die Flash-Dauer und überschreibt einen späteren Flash, kommt eine klare Meldung", () => {
  const env = createHostEnv({ playhead: 2.0, ignoreOutPoint: true });
  assert.equal(env.callHost("flash", "P1", "S1", flashPlan(4)).ok, true);
  const res = env.callHost("flash", "P1", "S1", flashPlan(2));
  assert.equal(res.ok, false);
  assert.match(res.error, /überschrieben.*Strg\+Z/);
});

test("Host 0.2.2: Abgelehnte Flash-Deckkraft entfernt das eingefügte Standbild wieder", () => {
  const env = createHostEnv({ playhead: 2.0, flashOpacityOpts: { rejectKeyValue: (_t, v) => v === 80 } });
  const res = env.callHost("flash", "P1", "S1", flashPlan(2));
  assert.equal(res.ok, false);
  assert.equal(env.tracks[11].clips.length, 0);
});

test("Tab Effekte 0.2.2 (jsdom): Abschnitt „Effekte“ mit Shake/Pop/Flash, Shake anwenden und zurücknehmen, Flash ohne Medienordner meldet klar", async () => {
  const { JSDOM } = require("jsdom");
  const root = path.resolve(__dirname, "../panel");
  const dom = new JSDOM(fs.readFileSync(path.join(root, "index.html"), "utf8"), { url: "https://test.invalid", runScripts: "outside-only" });
  const w = dom.window;
  w.cep_node = { require };
  const calls = [];
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      calls.push(code);
      const ok = (value) => cb(JSON.stringify({ ok: true, value }));
      if (code.startsWith("TrippyStudioCEP.playhead("))
        return ok({ projectId: "P1", projectName: "T", seqId: "S1", seqName: "SHORT_012", isShort: true, playhead: 4.2, fps: 60, frameWidth: 1080, frameHeight: 1920,
          tracks: { 1: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "f1", start: 0, end: 15, inPoint: 0, duration: 15 } },
                    2: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "g1", start: 0, end: 15, inPoint: 0, duration: 15 } },
                    11: { exists: false } } });
      if (code.startsWith("TrippyStudioCEP.zoom(")) return ok({ clipNodeId: "g1", base: [0.5, 0.5], note: "" });
      if (code.startsWith("TrippyStudioCEP.unzoom(")) return ok({ cleared: true, remaining: 0, note: "" });
      cb(JSON.stringify({ ok: false, error: "Unerwarteter Aufruf: " + code }));
    },
  };
  w.eval(fs.readFileSync(path.join(root, "panel.js"), "utf8"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  const section = w.document.querySelector('[data-section="effect"]');
  assert.ok(section, "Abschnitt Effekte vorhanden");
  assert.deepEqual([...section.querySelectorAll("[data-effect]")].map((c) => c.dataset.effect), ["shake", "pop", "flash", "flash-pulse"]);
  assert.match(section.querySelector('[data-effect="flash"] .track-badge').textContent, /V12/);
  assert.match(section.querySelector('[data-effect="shake"]').textContent, /Ausschlag/);
  w.document.getElementById("tabEffects").click();
  await new Promise((r) => setTimeout(r, 20));
  section.querySelector('[data-effect="shake"] button.zoom-apply').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(w.document.getElementById("status").textContent, /Shake auf V3/);
  const rec = zoom.readZooms(w.localStorage);
  assert.equal(rec.length, 1);
  assert.equal(rec[0].param, "position");
  assert.deepEqual(rec[0].base, [0.5, 0.5]);
  const zoomCall = calls.find((c) => c.startsWith("TrippyStudioCEP.zoom("));
  assert.match(zoomCall, /"param":"position"/);
  w.document.getElementById("undoLastZoom").click();
  await new Promise((r) => setTimeout(r, 30));
  const unzoomCall = calls.find((c) => c.startsWith("TrippyStudioCEP.unzoom("));
  assert.match(unzoomCall, /"param":"position"/);
  assert.match(unzoomCall, /"base":\[0.5,0.5\]/);
  assert.equal(zoom.readZooms(w.localStorage).length, 0);
  section.querySelector('[data-effect="flash"] button.zoom-apply').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(w.document.getElementById("status").textContent, /Medienordner/);
  assert.equal(calls.some((c) => c.startsWith("TrippyStudioCEP.flash(")), false);
});

test("Tab Effekte 0.2.3 (jsdom): Regler für Stärke & Zeit (s), eigenes SVG-Element je Effekt, Anwenden rechts mit Bestätigung", async () => {
  const { JSDOM } = require("jsdom");
  const root = path.resolve(__dirname, "../panel");
  const dom = new JSDOM(fs.readFileSync(path.join(root, "index.html"), "utf8"), { url: "https://test.invalid", runScripts: "outside-only" });
  const w = dom.window;
  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      const ok = (value) => cb(JSON.stringify({ ok: true, value }));
      if (code.startsWith("TrippyStudioCEP.playhead("))
        return ok({ projectId: "P1", projectName: "T", seqId: "S1", seqName: "SHORT_012", isShort: true, playhead: 4.2, fps: 60, frameWidth: 1080, frameHeight: 1920,
          tracks: { 1: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "f1", start: 0, end: 15, inPoint: 0, duration: 15 } },
                    2: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "g1", start: 0, end: 15, inPoint: 0, duration: 15 } },
                    11: { exists: false } } });
      if (code.startsWith("TrippyStudioCEP.zoom(")) return ok({ clipNodeId: "g1", base: null, note: "" });
      cb(JSON.stringify({ ok: false, error: "Unerwarteter Aufruf: " + code }));
    },
  };
  w.eval(fs.readFileSync(path.join(root, "panel.js"), "utf8"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));

  // Jeder der 6 Effekte hat sein eigenes visuelles SVG-Element (distinct path)
  const paths = new Set();
  for (const eff of zoom.EFFECTS) {
    const card = w.document.querySelector(`[data-effect="${eff.id}"]`);
    assert.ok(card, `Karte für ${eff.id}`);
    const glyph = card.querySelector(`.effect-glyph[data-glyph="${eff.id}"] svg path`);
    assert.ok(glyph, `Eigenes SVG-Element für ${eff.id}`);
    paths.add(glyph.getAttribute("d"));
    assert.ok(card.querySelector(".zoom-actions button.zoom-apply"), `Anwenden-Knopf rechts für ${eff.id}`);
    assert.ok(card.querySelector(".zoom-actions .zoom-confirm"), `Bestätigungs-Element für ${eff.id}`);
  }
  assert.equal(paths.size, zoom.EFFECTS.length, "Alle Effekte haben unterschiedliche Kurven-Grafiken");

  // Regler <-> Zahlenfeld Synchronisation & Persistenz für Stärke (%) und Zeit (s)
  const popCard = w.document.querySelector('[data-effect="pop"]');
  const sRange = popCard.querySelector('input[type="range"][data-param="strength"]');
  const sNum = popCard.querySelector('input[type="number"][data-param="strength"]');
  const dRange = popCard.querySelector('input[type="range"][data-param="duration"]');
  const dNum = popCard.querySelector('input[type="number"][data-param="duration"]');

  sRange.value = "24";
  sRange.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(sNum.value, "24");

  dRange.value = "0.6";
  dRange.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(dNum.value, "0.6");

  const savedPrefs = zoom.readPrefs(w.localStorage);
  assert.deepEqual(savedPrefs.pop, { strength: 24, duration: 0.6 });

  // Zahlenfeld -> Regler Rückrichtung
  sNum.value = "18";
  sNum.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(sRange.value, "18");

  // Anwenden zeigt kleine Bestätigung direkt an der Karte
  w.document.getElementById("tabEffects").click();
  await new Promise((r) => setTimeout(r, 20));
  const applyBtn = popCard.querySelector("button.zoom-apply");
  const confirmEl = popCard.querySelector(".zoom-confirm");
  applyBtn.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(applyBtn.classList.contains("is-confirmed"), true);
  assert.match(applyBtn.textContent, /Gesetzt/);
  assert.equal(confirmEl.classList.contains("visible"), true);
  assert.match(confirmEl.textContent, /00:00:04:12/);
});


test("Meme auf V11 schützt spätere Clips und lehnt Überschneidungen ab", () => {
  const env = createHostEnv();
  const insert = at => env.callHost("meme", "P1", "S1", {
    file: "C:/Medien/test.png", at, duration: 2, scale: 75, y: 0.25
  });
  assert.equal(insert(4).ok, true);
  const clips = env.tracks[10].clips;
  const later = clips[0];
  const result = insert(1);
  assert.equal(result.ok, true, result.error);
  assert.equal(clips.length, 2);
  assert.equal(later.start.seconds, 4);
  assert.equal(later.end.seconds, 6);
  assert.equal(clips[1].start.seconds, 1);
  assert.equal(clips[1].end.seconds, 3);
  assert.equal(clips[1].components[1].properties[1].getValue(), 75);
  assert.match(insert(3).error, /belegt/);
  env.tracks[10].isLocked = () => true;
  assert.match(insert(7).error, /gesperrt/);
  assert.equal(clips.length, 2);
});

test("Assets auf V12 schützen Flash und lassen Memes auf V11 unberührt",()=>{
  const env=createHostEnv();
  const insert=at=>env.callHost("asset","P1","S1",{file:"C:/Medien/test.png",at,duration:1,scale:130,y:.25});
  assert.equal(env.callHost("flash","P1","S1",flashPlan(4)).ok,true);
  assert.match(insert(3.5).error,/V12.*belegt/);
  assert.equal(insert(1).ok,true);
  assert.equal(env.tracks[11].clips[0].start.seconds,4);
  assert.equal(env.tracks[11].clips[1].start.seconds,1);
  assert.equal(env.tracks[10].clips.length,0);
  assert.equal(env.callHost("flash","P1","S1",flashPlan(1)).ok,false);
  env.tracks[11].isLocked=()=>true;
  assert.match(insert(6).error,/V12.*gesperrt/);
});

test("Live-Größe bleibt auf der zuletzt eingefügten Clip-ID und der richtigen Spur",()=>{
  const env=createHostEnv({playhead:2});
  const insert=(kind,at)=>env.callHost(kind,"P1","S1",{file:"C:/Medien/test.png",at,duration:1,scale:100,y:.5}).value.clipNodeId;
  const meme=insert("meme",2), asset=insert("asset",4);
  assert.equal(env.callHost("flash","P1","S1",flashPlan(2)).ok,true);
  const resize=(kind,id,scale)=>env.callHost(kind+"Scale","P1","S1",{clipNodeId:id,scale});
  assert.equal(resize("asset",asset,245).ok,true);
  assert.equal(resize("meme",meme,55).ok,true);
  assert.equal(resize("asset",meme,80).ok,false);
  assert.equal(resize("asset","missing",80).ok,false);
  assert.equal(resize("asset",asset,0).ok,false);
  const clip=env.tracks[11].clips.find(c=>c.nodeId===asset);
  assert.equal(clip.components[1].properties[1].getValue(),245);
  assert.equal(env.tracks[10].clips[0].components[1].properties[1].getValue(),55);
  clip.remove();
  assert.equal(resize("asset",asset,300).ok,false);
});

test("Dreifach-Flash hat drei getrennte Impulse und endet transparent",()=>{
  const args={effectId:"flash-pulse",strength:55,duration:1.5,playhead:2,clip:gameClip,fps:60,trackIndex:11};
  const p=zoom.planZoom(args);
  assert.equal(p.keys.filter(k=>k.value===55).length,3);
  assert.equal(p.keys.at(-1).value,0);
  assert.equal(p.keys.at(-1).time,1.5);
  const result=createHostEnv().callHost("flash","P1","S1",{...p,file:"C:/Medien/Flash.tga"});
  assert.equal(result.ok,true,result.error);
});
test("V11 sucht nur auf Wunsch die nächste ausreichend große Lücke",()=>{
  const env=createHostEnv();
  const insert=(at,nextGap=false)=>env.callHost("meme","P1","S1",{file:"C:/Medien/test.png",at,duration:2,scale:100,y:.5,nextGap});
  assert.ok(insert(4).ok && insert(1).ok);
  assert.match(insert(2).error,/1\.00 bis 3\.00/);
  assert.equal(insert(2,true).value.start,6);
  assert.equal(env.tracks[10].clips.length,3);
});

for(const [kind,index] of [["meme",10],["asset",11]]){
  test("A-35: Position, Animation und manuelle Keyframes auf V"+(index+1),()=>{
    const env=createHostEnv({playhead:2});
    const placed=env.callHost(kind,"P1","S1",{file:"C:/Medien/test.png",at:2,duration:1,scale:100,y:.25}).value;
    assert.equal(placed.y,.25);
    const clip=env.tracks[index].clips[0];
    const [pos,scale]=clip.components[1].properties;
    const job={clipNodeId:placed.clipNodeId,x:.8,y:.15,scale:75,animation:"Mini-Pop"};
    const apply=()=>env.callHost(kind+"Scale","P1","S1",job);
    let result=apply();assert.ok(result.ok,result.error);
    assert.deepEqual(Array.from(pos.getValue()),[.8,.15]);
    assert.equal(scale.getKeys().length,3);assert.equal(clip._opacity.getKeys().length,2);
    job.previousKeys=result.value.keys;job.animation="Von unten";job.y=.9;
    result=apply();assert.ok(result.ok,result.error);
    assert.equal(scale.getKeys().length,0);assert.equal(pos.getKeys().length,3);
    job.previousKeys=result.value.keys;job.animation="Aus";
    assert.ok(apply().ok);assert.equal(pos.getKeys().length,0);assert.equal(clip._opacity.getKeys().length,0);
    job.previousKeys="";job.x=1.2;assert.equal(apply().ok,false);
    job.x=0;scale.setTimeVarying(true);scale.addKey(.7);
    assert.match(apply().error,/Keyframes/);assert.deepEqual(scale.getKeys(),[.7]);
  });
}

test("A-35: Fehlgeschlagene Animation stellt die vorherigen Werte wieder her",()=>{
  const env=createHostEnv({playhead:2,flashOpacityOpts:{failOnAddKey:()=>true}});
  const placed=env.callHost("asset","P1","S1",{file:"C:/Medien/test.png",at:2,duration:1,scale:95,y:.25}).value;
  const clip=env.tracks[11].clips[0];
  const [pos,scale]=clip.components[1].properties;
  const result=env.callHost("assetScale","P1","S1",{clipNodeId:placed.clipNodeId,x:.8,y:.9,scale:180,animation:"Plop"});
  assert.equal(result.ok,false);assert.equal(scale.getValue(),95);
  assert.deepEqual(Array.from(pos.getValue()),[.5,.25]);
  assert.equal(scale.getKeys().length,0);assert.equal(clip._opacity.getKeys().length,0);
});

test("Host: angrenzende Zooms teilen einen Keyframe; unzoom mit keepKeys behält ihn", () => {
  const env = createHostEnv({ playhead: 2.0 });
  const ph = env.callHost("playhead").value;
  const first = zoom.planZoom({ effectId: "smooth-zoom", strength: 15, duration: 1.0, playhead: 2.0, clip: ph.tracks[2].clip, fps: ph.fps });
  const second = zoom.planZoom({ effectId: "smooth-zoom", strength: 15, duration: 1.0, playhead: 3.0, clip: ph.tracks[2].clip, fps: ph.fps });
  assert.equal(first.timelineEnd, 3.0);
  assert.equal(second.timelineStart, 3.0);
  assert.equal(env.callHost("zoom", "P1", "S1", first).ok, true);
  assert.equal(env.callHost("zoom", "P1", "S1", second).ok, true);
  const tf = env.v3.components.find((c) => c.matchName === "ADBE Geometry2");
  const h = tfParam(tf, "height");
  assert.equal(h.getKeys().length, 7, "gemeinsamer Keyframe bei 8 s wird nur einmal angelegt");
  const u = env.callHost("unzoom", "P1", "S1", {
    trackIndex: 2,
    clipNodeId: "c3",
    keys: first.keys.map((k) => k.time),
    remainingCount: 1,
    keepKeys: second.keys.map((k) => k.time),
  });
  assert.equal(u.ok, true, u.error);
  assert.equal(u.value.cleared, false);
  assert.deepEqual(h.getKeys(), second.keys.map((k) => k.time));
  assert.equal(h.getKeys().length, 4);
  assert.equal(h.getValueAtKey(8.0), 100);
  assert.equal(h.isTimeVarying(), true);
});

test("0.2.25: X-Verschieben ohne Animation schreibt nur die Position (keine unnötige Skalierung)",()=>{
  const env=createHostEnv({playhead:2});
  const placed=env.callHost("asset","P1","S1",{file:"C:/Medien/test.png",at:2,duration:1,scale:100,y:.5}).value;
  const [pos,scale]=env.tracks[11].clips[0].components[1].properties;
  const sBefore=scale.writes.length,pBefore=pos.writes.length;
  const r=env.callHost("assetScale","P1","S1",{clipNodeId:placed.clipNodeId,x:.6,y:.5,scale:100,animation:"Aus",previousKeys:""});
  assert.ok(r.ok,r.error);
  assert.equal(scale.writes.length,sBefore,"Skalierung unverändert, also nicht geschrieben");
  assert.equal(pos.writes.length,pBefore+1);
  assert.deepEqual(Array.from(pos.getValue()),[.6,.5]);
  const same=env.callHost("assetScale","P1","S1",{clipNodeId:placed.clipNodeId,x:.6,y:.5,scale:100,animation:"Aus",previousKeys:""});
  assert.ok(same.ok);assert.equal(pos.writes.length,pBefore+1,"Gleiche Position wird nicht erneut geschrieben");
});
