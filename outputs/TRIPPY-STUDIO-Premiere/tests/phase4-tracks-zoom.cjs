// Phase 4 (P1): Spurreihenfolge (Items unter Gameplay) und Ziel-Isolation beim Zoom inkl. legacyCam/legacyItems.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const model = require("../src/core/model");
const { plan, videoTracks } = require("../src/core/timeline");
const zoom = require("../src/core/zoom");

const source = { path: "C:\\Videos\\fixture.mp4", name: "fixture.mp4", w: 1920, h: 1080, fps: 30, start: 0, end: 5, channels: 2 };

test("P1 Spurreihenfolge 0.2.20: Facecam (V2) und Items/Item-Rahmen (V4/V5) liegen unter Gameplay (V6)", () => {
  const s = { ...model.preset(), itemOn: true, border: 4, fps: "30" };
  const p = plan(s, source, null, null);
  const idx = key => p.tracks.findIndex(t => t && t.key === key);
  assert.equal(idx("Hintergrund"), 0);
  assert.equal(idx("Facecam"), 1);
  assert.equal(idx("Facecam-Rahmen"), 2);
  assert.equal(idx("Items"), 3);
  assert.equal(idx("Item-Rahmen"), 4);
  assert.equal(idx("Gameplay"), 5);
  assert.equal(idx("Branding"), 6);
  assert.equal(idx("Hook"), 7);
  assert.equal(idx("Outro"), 9);
  assert.ok(idx("Items") < idx("Gameplay"), "Items liegen unter Gameplay");
  assert.ok(idx("Item-Rahmen") < idx("Gameplay"), "Item-Rahmen liegt unter Gameplay");
  assert.ok(idx("Facecam") < idx("Gameplay"), "Facecam liegt unter Gameplay");
});

test("P1 Abwärtskompatibilität: legacyItems (0.1.25–0.2.19) und legacyCam (<=0.1.24) bleiben erhalten", () => {
  const legacyItems = videoTracks({ legacyItems: true });
  assert.equal(legacyItems.face, 1);
  assert.equal(legacyItems.game, 2);
  assert.equal(legacyItems.items, 7);
  assert.equal(legacyItems.itemBorder, 8);
  const legacyCam = videoTracks({ legacyCam: true });
  assert.equal(legacyCam.game, 1);
  assert.equal(legacyCam.face, 2);
  assert.equal(legacyCam.items, 7);
});

test("P1 Host: Punch-In-Zoom auf Gameplay (V6) verändert nur V6, Items (V4) und Facecam (V2) bleiben unberührt", () => {
  function list(key, items = []) { Object.defineProperty(items, key, { get() { return this.length; } }); return items; }
  function makeParam(displayName, val) {
    let v = val, tv = false, keys = new Map();
    return {
      displayName,
      getValue: () => v,
      setValue(x) { v = x; },
      isTimeVarying: () => tv,
      setTimeVarying(on) { tv = !!on; if (!tv) keys.clear(); },
      addKey(t) { keys.set(t, v); },
      setValueAtKey(t, x) { keys.set(t, x); },
      getValueAtKey(t) { return keys.get(t); },
      getKeys: () => Array.from(keys.keys()),
      removeKey(t) { keys.delete(t); },
      setInterpolationTypeAtKey() {}
    };
  }
  function makeClip(id) {
    return {
      nodeId: id,
      start: { seconds: 0 },
      end: { seconds: 10 },
      inPoint: { seconds: 0 },
      duration: { seconds: 10 },
      components: list("numItems", [
        { matchName: "ADBE Motion", displayName: "Motion", properties: list("numItems", [makeParam("Position", [0.5, 0.5]), makeParam("Scale", 100)]) }
      ])
    };
  }
  const clips = { 1: makeClip("face"), 3: makeClip("items"), 5: makeClip("game") };
  const tracks = Array.from({ length: 12 }, (_, i) => ({
    clips: list("numItems", clips[i] ? [clips[i]] : []),
    isLocked: () => false
  }));
  const seq = {
    sequenceID: "S1",
    name: "SHORT_v0220",
    timebase: String(254016000000 / 60),
    getPlayerPosition: () => ({ seconds: 2.0 }),
    getSettings: () => ({ videoFrameWidth: 1080, videoFrameHeight: 1920 }),
    videoTracks: list("numTracks", tracks),
    audioTracks: list("numTracks", [])
  };
  const ctx = vm.createContext({
    Folder: {},
    File: function () { this.exists = true; },
    Time: function () {},
    app: { project: { documentID: "P1", name: "Proj", rootItem: {}, activeSequence: seq }, enableQE() {} },
    qe: {
      project: {
        getActiveSequence: () => ({
          getVideoTrackAt: idx => ({
            getItemAt: () => ({
              addVideoEffect() {
                clips[idx].components.push({
                  matchName: "ADBE Geometry2",
                  displayName: "Transform",
                  properties: list("numItems", [
                    makeParam("Anchor Point", [960, 540]),
                    makeParam("Position", [960, 540]),
                    makeParam("Uniform Scale", false),
                    makeParam("Scale Height", 100),
                    makeParam("Scale Width", 100)
                  ])
                });
              }
            })
          })
        }),
        getVideoEffectByName: name => (name === "Transform" ? { name } : null)
      }
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/jsx/host.jsx"), "utf8"), ctx);
  const call = (m, ...a) => JSON.parse(vm.runInContext("TrippyStudioCEP." + m + "(" + a.map(x => JSON.stringify(x)).join(",") + ")", ctx));

  const ph = call("playhead");
  assert.equal(ph.ok, true, ph.error);
  assert.equal(ph.value.tracks[5].clip.nodeId, "game");
  assert.equal(ph.value.tracks[3].clip.nodeId, "items");
  assert.equal(ph.value.tracks[1].clip.nodeId, "face");

  const planObj = zoom.planZoom({
    effectId: "punch-in",
    strength: 20,
    duration: 0.5,
    playhead: 2.0,
    clip: ph.value.tracks[5].clip,
    fps: 60,
    trackIndex: 5
  });
  const zr = call("zoom", "P1", "S1", planObj);
  assert.equal(zr.ok, true, zr.error);
  assert.ok(clips[5].components.some(c => c.matchName === "ADBE Geometry2"), "Gameplay (V6) hat Transform-Effekt");
  assert.ok(!clips[3].components.some(c => c.matchName === "ADBE Geometry2"), "Items (V4) bleiben ohne Transform");
  assert.ok(!clips[1].components.some(c => c.matchName === "ADBE Geometry2"), "Facecam (V2) bleibt ohne Transform");
});
