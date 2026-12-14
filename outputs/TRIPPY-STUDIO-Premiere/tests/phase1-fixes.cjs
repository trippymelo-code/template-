// Phase 1 Bugfix-Regressionstests (A-01 bis A-07, A-11 aus Code-Analyse Stand 0.2.21).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

const panelDir = path.resolve(__dirname, "../panel");
const hostSrc = fs.readFileSync(path.join(panelDir, "jsx/host.jsx"), "utf8");

function list(key, items = []) {
  Object.defineProperty(items, key, { get() { return this.length; } });
  return items;
}

function makeTimeClass() {
  function MockTime() { this.seconds = 0; }
  Object.defineProperty(MockTime.prototype, "ticks", {
    get() { return String(Math.round(this.seconds * 254016000000)); },
  });
  return MockTime;
}

// ---------------------------------------------------------------------------
// A-01: Flash übergibt Ticks (nicht Sekunden) an item.setOutPoint()
// ---------------------------------------------------------------------------
test("A-01 (P0): Host flash() übergibt Ticks an item.setOutPoint und schützt spätere Flashes auf V12", () => {
  const TICKS_PER_SEC = 254016000000;
  const setOutCalls = [];
  let clipId = 0;
  const makeTrack = (clipsArr = []) => {
    const tr = { clips: list("numItems", clipsArr), isLocked: () => false };
    tr.overwriteClip = (item, t) => {
      const start = Number(t.seconds);
      const len = item._outSec || 5;
      for (let i = tr.clips.length - 1; i >= 0; i--) {
        const cs = Number(tr.clips[i].start.seconds);
        if (cs >= start - 1e-6 && cs < start + len) tr.clips.splice(i, 1);
      }
      const keys = new Map();
      const op = {
        displayName: "Opacity",
        setTimeVarying() {},
        addKey(kt) { keys.set(Number(kt), 100); },
        setValueAtKey(kt, val) { keys.set(Number(kt), val); },
        getValueAtKey(kt) { return keys.get(Number(kt)); },
      };
      const clip = {
        nodeId: "fl-" + ++clipId,
        start: { seconds: start },
        end: { seconds: start + len },
        inPoint: { seconds: 0 },
        components: list("numItems", [
          { matchName: "ADBE Opacity", displayName: "Opacity", properties: list("numItems", [op]) },
        ]),
        remove() {
          const idx = tr.clips.indexOf(clip);
          if (idx >= 0) tr.clips.splice(idx, 1);
        },
      };
      tr.clips.push(clip);
      tr.clips.sort((a, b) => a.start.seconds - b.start.seconds);
    };
    return tr;
  };

  const tracks = list("numTracks", Array.from({ length: 12 }, () => makeTrack([])));
  // Bestehender späterer Flash bei 3.0 s auf V12 (Index 11)
  tracks[11].clips.push({
    nodeId: "later-flash",
    start: { seconds: 3.0 },
    end: { seconds: 3.3 },
    inPoint: { seconds: 0 },
    components: list("numItems", []),
    remove() {},
  });

  const imported = new Map();
  const seq = {
    sequenceID: "S1",
    name: "SHORT_a01",
    timebase: String(TICKS_PER_SEC / 60),
    videoTracks: tracks,
  };
  const ctx = vm.createContext({
    Folder: {},
    File: function () { this.exists = true; },
    Time: makeTimeClass(),
    app: {
      project: {
        documentID: "P1",
        activeSequence: seq,
        rootItem: { findItemsMatchingMediaPath: (p) => (imported.has(p) ? [imported.get(p)] : []) },
        importFiles(paths) {
          for (const p of paths) {
            imported.set(p, {
              getMediaPath: () => p,
              setOutPoint(val, mediaType) {
                setOutCalls.push({ val, mediaType });
                // Premiere erwartet Ticks; Sekunden (< 1e6) würden sonst als ~0 oder ignoriert behandelt
                this._outSec = Number(val) / TICKS_PER_SEC;
              },
            });
          }
        },
      },
      enableQE() {},
    },
  });
  vm.runInContext(hostSrc, ctx);

  const plan = {
    trackIndex: 11,
    timelineStart: 1.0,
    duration: 0.3,
    file: "C:\\Short\\Flash.tga",
    keys: [
      { time: 0, value: 0 },
      { time: 0.05, value: 85 },
      { time: 0.3, value: 0 },
    ],
  };
  const res = JSON.parse(vm.runInContext('TrippyStudioCEP.flash("P1","S1",' + JSON.stringify(plan) + ")", ctx));
  assert.equal(res.ok, true, res.error);
  assert.equal(setOutCalls.length, 1);
  assert.equal(setOutCalls[0].mediaType, 4);
  assert.equal(setOutCalls[0].val, String(Math.round(0.3 * TICKS_PER_SEC)), "setOutPoint muss Ticks erhalten");
  assert.equal(tracks[11].clips.length, 2, "Späterer Flash bei 3.0 s bleibt erhalten");
  assert.ok(tracks[11].clips.some((c) => c.nodeId === "later-flash"));
});

// ---------------------------------------------------------------------------
// A-04: mediaPaths(true) erlaubt synthetische Items, bricht bei echten Fehlern weiter ab
// ---------------------------------------------------------------------------
test("A-04 (P1): Host mediaPaths(true) überspringt synthetische Premiere-Items, bleibt bei echten Fehlern strikt", () => {
  const runMediaPaths = (children) => {
    const ctx = vm.createContext({
      Folder: {},
      File: function () { this.exists = true; },
      Time: makeTimeClass(),
      app: {
        project: {
          documentID: "P1",
          rootItem: { type: 3, children: list("numItems", children) },
        },
      },
    });
    vm.runInContext(hostSrc, ctx);
    return JSON.parse(vm.runInContext("TrippyStudioCEP.mediaPaths(true)", ctx));
  };

  // 1) Synthetische Items (Farbfläche, Einstellungsebene, Sequenz) + echte Datei -> Erfolg
  const ok = runMediaPaths([
    { type: 1, getMediaPath: () => "C:\\Medien\\Clip.mp4", canChangeMediaPath: () => true },
    { type: 1, getMediaPath: () => "", isAdjustmentLayer: () => true, canChangeMediaPath: () => false },
    { type: 1, getMediaPath: () => "", canChangeMediaPath: () => false }, // Farbfläche / Schwarzvideo
    { type: 1, getMediaPath: () => "", isSequence: () => true },
  ]);
  assert.equal(ok.ok, true, ok.error);
  assert.deepEqual(ok.value, ["C:\\Medien\\Clip.mp4"]);

  // 2) Echtes Clip-Item mit leerem Pfad, das aber canChangeMediaPath() === true hat -> strikter Abbruch
  const failEmpty = runMediaPaths([
    { type: 1, getMediaPath: () => "", canChangeMediaPath: () => true },
  ]);
  assert.equal(failEmpty.ok, false);
  assert.match(failEmpty.error, /Medienprüfung unvollständig/);

  // 3) Lesefehler in getMediaPath() -> strikter Abbruch
  const failThrow = runMediaPaths([
    { type: 1, getMediaPath: () => { throw new Error("E/A"); }, canChangeMediaPath: () => false },
  ]);
  assert.equal(failThrow.ok, false);
  assert.match(failThrow.error, /Medienpfad nicht lesbar/);
});

// ---------------------------------------------------------------------------
// A-05: addEffect() überspringt QE-DOM Empty-Lücken und trifft den echten Clip
// ---------------------------------------------------------------------------
test("A-05 (P1): Host addEffect() findet Clip nach Empty-Lücke im QE-DOM über numItems", () => {
  const addedTo = [];
  const makeParam = (name, val) => {
    let v = val;
    const keys = new Map();
    return {
      displayName: name,
      getValue: () => v,
      setValue(nv) { v = nv; },
      setTimeVarying() {},
      isTimeVarying: () => keys.size > 0,
      addKey(t) { keys.set(Number(t), v); },
      setValueAtKey(t, nv) { keys.set(Number(t), nv); },
      getValueAtKey(t) { return keys.get(Number(t)); },
      getKeys: () => Array.from(keys.keys()),
    };
  };
  const clip = {
    nodeId: "v6-clip",
    name: "Gameplay",
    start: { seconds: 5.0 },
    end: { seconds: 20.0 },
    inPoint: { seconds: 0 },
    components: list("numItems", []),
  };
  const vTracks = Array.from({ length: 6 }, (_, i) => ({
    clips: list("numItems", i === 5 ? [clip] : []),
    isLocked: () => false,
  }));
  const seq = {
    sequenceID: "S1",
    name: "SHORT_a05",
    timebase: String(254016000000 / 60),
    videoTracks: list("numTracks", vTracks),
  };
  const qeItems = [
    {
      type: "Empty",
      start: { secs: 0 },
      addVideoEffect() { addedTo.push("Empty"); throw new Error("Empty kann keine Effekte tragen"); },
    },
    {
      type: "Clip",
      name: "Gameplay",
      start: { secs: 5.0 },
      addVideoEffect(fx) {
        addedTo.push("Clip:" + fx);
        clip.components.push({
          matchName: "ADBE Geometry2",
          displayName: "Transform",
          properties: list("numItems", [
            makeParam("Anchor Point", [0.5, 0.5]),
            makeParam("Position", [0.5, 0.5]),
            makeParam("Uniform Scale", false),
            makeParam("Scale Height", 100),
            makeParam("Scale Width", 100),
          ]),
        });
      },
    },
  ];
  const ctx = vm.createContext({
    Folder: {},
    File: function () { this.exists = true; },
    Time: makeTimeClass(),
    app: { project: { documentID: "P1", activeSequence: seq, rootItem: {} }, enableQE() {} },
    qe: {
      project: {
        getActiveSequence: () => ({
          getVideoTrackAt: () => ({
            numItems: qeItems.length,
            getItemAt: (idx) => qeItems[idx],
          }),
        }),
        getVideoEffectByName: (name) => (name === "Transform" ? "FX_TRANSFORM" : null),
      },
    },
  });
  vm.runInContext(hostSrc, ctx);

  const plan = {
    trackIndex: 5,
    clipNodeId: "v6-clip",
    param: "scale",
    anchor: [0.5, 0.5],
    keys: [
      { time: 1.0, value: 100, interp: "linear" },
      { time: 1.5, value: 120, interp: "linear" },
      { time: 2.0, value: 100, interp: "linear" },
    ],
  };
  const res = JSON.parse(vm.runInContext('TrippyStudioCEP.zoom("P1","S1",' + JSON.stringify(plan) + ")", ctx));
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(addedTo, ["Clip:FX_TRANSFORM"]);
});

// ---------------------------------------------------------------------------
// A-06: Kurze Video-/GIF-Memes brechen nicht ab und räumen Subclips in Bin auf
// ---------------------------------------------------------------------------
test("A-06 (P1): Host meme() respektiert kürzere Video-/GIF-Quelldauer und verschiebt Subclip in TRIPPY Memes Bin", () => {
  const createdBins = [];
  const movedToBins = [];
  const subclipCalls = [];
  const rootChildren = list("numItems", []);
  const makeTrack = () => {
    const tr = { clips: list("numItems", []), isLocked: () => false };
    tr.overwriteClip = (item, t) => {
      const start = Number(t.seconds);
      const maxDur = item._dur;
      let curEnd = start + maxDur;
      const scaleP = { displayName: "Scale", _v: 100, getValue() { return this._v; }, setValue(v) { this._v = v; } };
      const posP = { displayName: "Position", _v: [0.5, 0.5], getValue() { return this._v; }, setValue(v) { this._v = v; } };
      const clip = {
        nodeId: "m-" + (tr.clips.length + 1),
        start: { seconds: start },
        get end() { return { seconds: curEnd }; },
        set end(val) {
          // Simuliert Premiere: ein Video/GIF lässt sich nicht über seine Quelldauer hinaus verlängern
          const req = Number(val.seconds);
          curEnd = Math.min(req, this.start.seconds + maxDur);
        },
        components: list("numItems", [
          { matchName: "ADBE Motion", displayName: "Motion", properties: list("numItems", [scaleP, posP]) },
        ]),
        move(delta) {
          this.start.seconds += delta.seconds;
          curEnd += delta.seconds;
        },
        remove() {
          const i = tr.clips.indexOf(clip);
          if (i >= 0) tr.clips.splice(i, 1);
        },
      };
      tr.clips.push(clip);
    };
    return tr;
  };
  const tracks = list("numTracks", Array.from({ length: 12 }, () => makeTrack()));
  const seq = {
    sequenceID: "S1",
    name: "SHORT_a06",
    timebase: String(254016000000 / 60),
    videoTracks: tracks,
  };
  const sources = {
    "C:\\Memes\\short.mp4": {
      _dur: 1.2,
      getMediaPath: () => "C:\\Memes\\short.mp4",
      getOutPoint: () => ({ seconds: 1.2 }),
      createSubClip(name, startT, endT) {
        const dur = Number(endT) / 254016000000;
        subclipCalls.push({ name, dur });
        return {
          _dur: Math.min(1.2, dur),
          moveBin(bin) { movedToBins.push(bin.name); },
        };
      },
    },
    "C:\\Memes\\short.gif": {
      _dur: 0.9,
      getMediaPath: () => "C:\\Memes\\short.gif",
    },
  };
  const ctx = vm.createContext({
    Folder: {},
    File: function () { this.exists = true; },
    Time: makeTimeClass(),
    app: {
      project: {
        documentID: "P1",
        activeSequence: seq,
        rootItem: {
          children: rootChildren,
          createBin(name) {
            const b = { type: 2, name };
            createdBins.push(name);
            rootChildren.push(b);
            return b;
          },
          findItemsMatchingMediaPath: (p) => (sources[p] ? [sources[p]] : []),
        },
      },
      enableQE() {},
    },
  });
  vm.runInContext(hostSrc, ctx);

  // 1) 1.2 s MP4 bei 2.0 s Regler -> klappt mit realer Dauer 1.2 s, Subclip in "TRIPPY Memes"
  const mp4Res = JSON.parse(vm.runInContext('TrippyStudioCEP.meme("P1","S1",' + JSON.stringify({
    file: "C:\\Memes\\short.mp4", at: 1.0, duration: 2.0, scale: 100, y: 0.5,
  }) + ")", ctx));
  assert.equal(mp4Res.ok, true, mp4Res.error);
  assert.ok(Math.abs(mp4Res.value.duration - 1.2) < 0.02, "Dauer auf 1,2 s gekappt");
  assert.ok(Math.abs(subclipCalls[0].dur - 1.2) < 0.02, "createSubClip fordert nur 1,2 s an");
  assert.deepEqual(createdBins, ["TRIPPY Memes"]);
  assert.deepEqual(movedToBins, ["TRIPPY Memes"]);

  // 2) 0.9 s GIF bei 2.0 s Regler -> klappt mit realer Dauer 0.9 s
  const gifRes = JSON.parse(vm.runInContext('TrippyStudioCEP.meme("P1","S1",' + JSON.stringify({
    file: "C:\\Memes\\short.gif", at: 4.0, duration: 2.0, scale: 100, y: 0.5,
  }) + ")", ctx));
  assert.equal(gifRes.ok, true, gifRes.error);
  assert.ok(Math.abs(gifRes.value.duration - 0.9) < 0.02, "GIF-Dauer auf 0,9 s gekappt");
});

// ---------------------------------------------------------------------------
// A-11: bridge.call() serialisiert undefined als null statt TypeError
// ---------------------------------------------------------------------------
test("A-11 (P1): bridge.call() serialisiert undefined-Argumente sicher als null", async () => {
  const prevWin = global.window;
  let capturedCode = "";
  global.window = {
    require,
    __adobe_cep__: {
      evalScript(code, cb) {
        capturedCode = code;
        cb(JSON.stringify({ ok: true, value: [] }));
      },
    },
  };
  delete require.cache[require.resolve("../src/bridge")];
  try {
    const bridge = require("../src/bridge");
    const res = await bridge.call("mediaPaths", undefined);
    assert.deepEqual(res, []);
    assert.equal(capturedCode, "TrippyStudioCEP.mediaPaths(null)");
  } finally {
    global.window = prevWin;
    delete require.cache[require.resolve("../src/bridge")];
  }
});

// ---------------------------------------------------------------------------
// A-02 & A-07: Rollback in changeEffectDuration() und Multi-Track applyEffect()
// ---------------------------------------------------------------------------
test("A-02 & A-07 (P0/P1): Effekte-Tab rollt fehlgeschlagene Dauer-Änderung und Ganzer-Clip-Teilfehler sauber zurück", async (t) => {
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid",
  });
  const w = dom.window;
  t.after(() => w.close());

  const calls = [];
  let lockTrack3 = false;
  let failTrack3Zoom = false;
  let zoomFailCount = 0;

  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      calls.push(code);
      if (code.includes(".playhead(")) {
        return cb(JSON.stringify({
          ok: true,
          value: {
            projectId: "P1", seqId: "S1", seqName: "SHORT_rb", isShort: true,
            playhead: 2.0, fps: 60, frameWidth: 1080, frameHeight: 1920,
            tracks: {
              1: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "face1", start: 0, end: 20, inPoint: 0, duration: 20 } },
              3: { exists: true, locked: lockTrack3, clipCount: 1, clip: { nodeId: "item1", start: 0, end: 20, inPoint: 0, duration: 20 } },
              5: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "game1", start: 0, end: 20, inPoint: 0, duration: 20 } },
              11: { exists: true, locked: false, clipCount: 0, clip: null },
            },
          },
        }));
      }
      if (code.includes(".zoom(")) {
        if (failTrack3Zoom && code.includes('"trackIndex":3')) {
          return cb(JSON.stringify({ ok: false, error: "Mock-Fehler auf V4" }));
        }
        if (zoomFailCount > 0) {
          zoomFailCount--;
          return cb(JSON.stringify({ ok: false, error: "Keyframe abgelehnt" }));
        }
        return cb(JSON.stringify({ ok: true, value: { clipNodeId: "zclip", base: 100, note: "" } }));
      }
      if (code.includes(".unzoom(")) {
        return cb(JSON.stringify({ ok: true, value: { cleared: true, remaining: 0, note: "" } }));
      }
      return cb(JSON.stringify({ ok: true, value: {} }));
    },
  };

  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise((resolve) => w.addEventListener("load", resolve, { once: true }));
  const by = (id) => w.document.getElementById(id);
  by("tabEffects").click();
  await new Promise((r) => setTimeout(r, 30));

  // A-07a: Vorab-Validierung bei Ganzer Clip -> gesperrte Spur V4 verhindert JEDEN Host-Aufruf auf V2
  by("effectTarget").value = "all";
  by("effectTarget").dispatchEvent(new w.Event("change"));
  by("effectKeepGameplay").checked = true;
  by("effectKeepGameplay").dispatchEvent(new w.Event("change"));
  lockTrack3 = true;
  calls.length = 0;

  w.document.querySelector('[data-apply-effect="pop"]').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(calls.filter((c) => c.includes(".zoom(")).length, 0, "Kein Host-zoom vor vollständiger Vorab-Validierung");
  assert.match(by("status").textContent, /V4 ist gesperrt/);

  // A-07b: Host-Fehler auf Spur 2 (V4) rollt Spur 1 (V2) automatisch per unzoom zurück
  lockTrack3 = false;
  failTrack3Zoom = true;
  calls.length = 0;

  w.document.querySelector('[data-apply-effect="pop"]').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(calls.filter((c) => c.includes(".unzoom(")).length, 1, "Bereits gesetzte Spur V2 wurde zurückgerollt");
  assert.equal(by("zoomList").querySelectorAll("li.zoom-item").length, 0, "Verlauf nach Rollback leer und synchron");
  assert.match(by("status").textContent, /zurückgenommen/);

  // A-02a: Normal setzen, dann Dauer-Änderung schlägt im 2. Schritt fehl -> alter Effekt wird wiederhergestellt
  failTrack3Zoom = false;
  by("effectTarget").value = "game";
  by("effectTarget").dispatchEvent(new w.Event("change"));
  by("effectKeepGameplay").checked = false;
  by("effectKeepGameplay").dispatchEvent(new w.Event("change"));
  w.document.querySelector('[data-apply-effect="pop"]').click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(by("zoomList").querySelectorAll("li.zoom-item").length, 1, "status: " + by("status").textContent);

  const recId = by("zoomList").querySelector("li.zoom-item").dataset.recordId;
  const durInput = w.document.querySelector(`[data-edit-dur="${recId}"]`);
  durInput.value = "1.2";
  durInput.dispatchEvent(new w.Event("input"));

  zoomFailCount = 1; // 1. zoom (neue Dauer) scheitert, 2. zoom (Rollback alte Dauer) gelingt
  calls.length = 0;
  w.document.querySelector(`[data-apply-dur="${recId}"]`).click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(calls.filter((c) => c.includes(".unzoom(")).length, 1);
  assert.equal(calls.filter((c) => c.includes(".zoom(")).length, 2, "Neusetzen + Rollback-Wiederherstellung");
  assert.equal(by("zoomList").querySelectorAll("li.zoom-item").length, 1, "Alter Effekt bleibt im Verlauf");
  assert.match(by("status").textContent, /Alter Effekt wurde wiederhergestellt/);

  // A-02b: Sowohl Neusetzen als auch Rollback scheitern -> Eintrag wird aus Verlauf entfernt (kein Desync)
  zoomFailCount = 2;
  w.document.querySelector(`[data-apply-dur="${recId}"]`).click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(by("zoomList").querySelectorAll("li.zoom-item").length, 0, "Verlauf bereinigt, wenn Rollback scheitert");
  assert.match(by("status").textContent, /aus dem Verlauf entfernt/);
});

// ---------------------------------------------------------------------------
// A-03: #loadShort liest dynamisch c.T.game / c.T.face (Gameplay Only & Separater Clip)
// ---------------------------------------------------------------------------
test("A-03 (P1): #loadShort lädt dynamische Spuren (V6 Gameplay, V2 Separater Clip) in 0.2.20-Shorts", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-a03-"));
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid",
  });
  const w = dom.window;
  t.after(() => { w.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const makeXml = (camClip) => `<?xml version="1.0" encoding="UTF-8"?><xmeml version="4"><sequence><rate><timebase>60</timebase></rate><media><video>` +
    (camClip ? `<track><clipitem id="v2"><name>Facecam</name><in>0</in><out>600</out><file id="fcam"><name>cam.mp4</name><rate><timebase>60</timebase></rate><pathurl>file://localhost/C:/Test/cam.mp4</pathurl><media><video><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></video></media></file></clipitem></track>` : "") +
    `<track><clipitem id="v6"><name>Gameplay</name><in>0</in><out>600</out><file id="fgame"><name>game.mp4</name><rate><timebase>60</timebase></rate><pathurl>file://localhost/C:/Test/game.mp4</pathurl><media><video><samplecharacteristics><width>2560</width><height>1440</height></samplecharacteristics></video></media></file></clipitem></track>` +
    `</video><audio/></media></sequence></xmeml>`;

  const gameOnlyDir = path.join(dir, "SHORT_gameonly");
  const sepCamDir = path.join(dir, "SHORT_sepcam");
  fs.mkdirSync(gameOnlyDir, { recursive: true });
  fs.mkdirSync(sepCamDir, { recursive: true });
  fs.writeFileSync(path.join(gameOnlyDir, "SHORT_gameonly.xml"), makeXml(false));
  fs.writeFileSync(path.join(sepCamDir, "SHORT_sepcam.xml"), makeXml(true));

  const model = require("../src/core/model");
  const baseSettings = model.validate({ ...model.preset("Gameplay Only"), cam: false, itemOn: true });
  const sepSettings = model.validate({ ...model.preset("Classic"), cam: true, camSource: "Separater Clip", itemOn: true });

  fs.writeFileSync(path.join(gameOnlyDir, "Einstellungen.json"), model.pack(baseSettings));
  fs.writeFileSync(path.join(sepCamDir, "Einstellungen.json"), model.pack(sepSettings));

  w.localStorage.setItem("trippy.short.P1.S_GO", gameOnlyDir);
  w.localStorage.setItem("trippy.short.P1.S_SEP", sepCamDir);

  let activeSeq = { id: "S_GO", name: "SHORT_gameonly" };
  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      if (code.includes(".project(")) {
        return cb(JSON.stringify({
          ok: true,
          value: { id: "P1", name: "Test.prproj", projectPath: path.join(dir, "Test.prproj"), documents: dir, seqId: activeSeq.id, seqName: activeSeq.name, names: [activeSeq.name.toLowerCase()] },
        }));
      }
      return cb(JSON.stringify({ ok: true, value: {} }));
    },
  };

  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise((resolve) => w.addEventListener("load", resolve, { once: true }));
  const by = (id) => w.document.getElementById(id);

  const findBtn = (label) => Array.from(w.document.querySelectorAll("button")).find((b) => b.textContent.trim() === label);

  // 1) Gameplay Only (V6 = Gameplay, V2 existiert gar nicht)
  by("loadShort").click();
  await new Promise((r) => setTimeout(r, 40));
  assert.match(by("status").textContent, /Einstellungen geladen: SHORT_gameonly/);
  const itemBtn = findBtn("Items im Quellbild markieren");
  assert.ok(itemBtn, "Button 'Items im Quellbild markieren' vorhanden");
  itemBtn.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.doesNotMatch(by("status").textContent, /Zuerst den Gameplay-Clip übernehmen/);
  const itemVideo = w.document.querySelector("video");
  assert.ok(itemVideo && /game\.mp4/i.test(itemVideo.src), "Items-Quellbild nutzt V6 (game.mp4)");

  // 2) Separater Clip (V6 = Gameplay, V2 = Facecam)
  activeSeq = { id: "S_SEP", name: "SHORT_sepcam" };
  by("loadShort").click();
  await new Promise((r) => setTimeout(r, 40));
  assert.match(by("status").textContent, /Einstellungen geladen: SHORT_sepcam/);
  const camBtn = findBtn("Facecam im Quellbild markieren");
  assert.ok(camBtn, "Button 'Facecam im Quellbild markieren' vorhanden");
  camBtn.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.doesNotMatch(by("status").textContent, /Auswahl als Facecam/);
  const videos = Array.from(w.document.querySelectorAll("video")).map((v) => v.src);
  assert.ok(videos.some((src) => /cam\.mp4/i.test(src)), "Facecam-Quellbild nutzt V2 (cam.mp4)");
});
