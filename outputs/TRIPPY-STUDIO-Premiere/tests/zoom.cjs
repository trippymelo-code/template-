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
  const ctx = vm.createContext({ Folder: {}, File: function () {}, Time: function () {} });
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
  const tracks = list("numTracks", [
    { clips: list("numItems", [v1]), isLocked: () => false },
    { clips: list("numItems", [v2]), isLocked: () => !!options.lockV2 },
    { clips: list("numItems", [v3]), isLocked: () => !!options.lockV3 },
  ]);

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
      rootItem: {},
      activeSequence: seq,
      sequences: list("numSequences", [seq]),
    },
    enableQE() {},
  };

  ctx.qe = {
    project: {
      getActiveSequence: () => ({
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

  // Gespeicherte Werte wurden in die Karten geladen
  const punchCard = w.document.querySelector('[data-effect="punch-in"]');
  const punchInputs = punchCard.querySelectorAll("input");
  assert.equal(punchInputs[0].value, "30");
  assert.equal(punchInputs[1].value, "0.75");

  // Wechsel zu Tab „Effekte“
  w.document.getElementById("tabEffects").click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(w.document.getElementById("editor").hidden, true);
  assert.equal(w.document.getElementById("effects").hidden, false);
  assert.match(w.document.getElementById("effectsContext").textContent, /SHORT_012 · 00:00:04:12/);

  // Punch-In anwenden
  punchCard.querySelector("button.zoom-apply").click();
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
