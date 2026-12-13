// Phase 4 (P1): Regressionstest gegen das echte panel/jsx/host.jsx für Sound-Spurwahl (A3 -> A4, A5 ...).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function list(key, items = []) {
  Object.defineProperty(items, key, { get() { return this.length; } });
  return items;
}

function makeHost({ audioTracks = 3, occupied = {}, locked = {}, length = 1.332, canAddTracks = true } = {}) {
  const ctx = vm.createContext({ Folder: {}, File: function () { this.exists = true; }, Time: function () {} });
  const level = {
    displayName: "Level",
    v: Math.pow(10, -15 / 20),
    setValue(x) { this.v = x; },
    getValue() { return this.v; }
  };
  const tracks = [];
  const makeClip = (start, end, id) => ({
    nodeId: id || ("a_" + start + "_" + Math.random().toString(16).slice(2, 6)),
    start: { seconds: start },
    end: { seconds: end },
    removed: false,
    components: list("numItems", [{ displayName: "Volume", matchName: "Volume", properties: list("numItems", [level]) }])
  });
  const makeTrack = idx => {
    const tr = {
      index: idx,
      inserted: [],
      clips: list("numItems", []),
      isLocked: () => !!locked[idx]
    };
    tr.overwriteClip = (item, time) => {
      tr.inserted.push(time.seconds);
      const c = makeClip(time.seconds, time.seconds + item.length);
      c.move = delta => { c.start.seconds += delta.seconds; c.end.seconds += delta.seconds; };
      c.remove = () => {
        c.removed = true;
        const pos = tr.clips.indexOf(c);
        if (pos >= 0) tr.clips.splice(pos, 1);
      };
      tr.clips.push(c);
    };
    if (occupied[idx]) {
      for (const [a, b] of occupied[idx]) tr.clips.push(makeClip(a, b, "existing_" + idx + "_" + a));
    }
    return tr;
  };
  for (let i = 0; i < audioTracks; i++) tracks.push(makeTrack(i));
  const item = { length };
  const seq = {
    sequenceID: "S1",
    name: "SHORT_sound_test",
    timebase: String(254016000000 / 60),
    audioTracks: list("numTracks", tracks),
    videoTracks: list("numTracks", [])
  };
  const p = {
    documentID: "P1",
    activeSequence: seq,
    imported: [],
    rootItem: { findItemsMatchingMediaPath: () => (p.imported.length ? [item] : []) },
    importFiles(files) { p.imported.push(...files); }
  };
  let addedAudioTracks = 0;
  ctx.app = { project: p, enableQE() {} };
  ctx.qe = {
    project: {
      getActiveSequence: () => ({
        addTracks(vCount, vAfter, aCount) {
          if (!canAddTracks) return;
          for (let i = 0; i < aCount; i++) {
            tracks.push(makeTrack(tracks.length));
            addedAudioTracks++;
          }
        }
      })
    }
  };
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/jsx/host.jsx"), "utf8"), ctx);
  const call = job => JSON.parse(vm.runInContext('TrippyStudioCEP.sound("P1","S1",' + JSON.stringify(job) + ")", ctx));
  return { call, tracks, seq, get addedAudioTracks() { return addedAudioTracks; } };
}

const baseJob = { file: "C:/Sounds/Medien/boom.mp3", at: 37.5, duration: 1.0, gain: 0 };

test("P1 Sound: belegtes A3 weicht automatisch auf A4 aus und legt A4 bei Bedarf an", () => {
  const h = makeHost({ audioTracks: 3, occupied: { 2: [[37.15, 38.4]] } });
  const existingClip = h.tracks[2].clips[0];
  const r = h.call(baseJob);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.value.trackLabel, "A4");
  assert.equal(r.value.trackIndex, 3);
  assert.equal(h.addedAudioTracks, 1, "A4 wurde automatisch angelegt");
  assert.equal(h.tracks[2].clips.length, 1, "Vorhandener Clip auf A3 unverändert");
  assert.equal(h.tracks[2].clips[0], existingClip);
  assert.equal(h.tracks[3].clips.length, 1, "Neuer Sound liegt auf A4");
  assert.ok(Math.abs(h.tracks[3].clips[0].start.seconds - 37.5) < 0.02);
});

test("P1 Sound: belegtes A3 und A4 weichen auf A5 aus, gesperrte Spur wird übersprungen", () => {
  const h = makeHost({
    audioTracks: 4,
    occupied: { 2: [[37.0, 39.0]] },
    locked: { 3: true }
  });
  const r = h.call(baseJob);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.value.trackLabel, "A5");
  assert.equal(r.value.trackIndex, 4);
  assert.equal(h.tracks[2].clips.length, 1);
  assert.equal(h.tracks[3].clips.length, 0);
  assert.equal(h.tracks[4].clips.length, 1);
});

test("P1 Sound: tatsächliche Länge größer als Lücke auf A3 weicht sauber auf A4 aus ohne A3 zu überschreiben", () => {
  const h = makeHost({ audioTracks: 3, occupied: { 2: [[38.0, 39.0]] }, length: 2.0 });
  const existingClip = h.tracks[2].clips[0];
  const r = h.call({ ...baseJob, at: 37.0, duration: 0.5, trim: false });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.value.trackLabel, "A4");
  assert.deepEqual(h.tracks[2].clips, [existingClip], "A3-Clip blieb unberührt");
  assert.equal(h.tracks[3].clips.length, 1);
  assert.ok(Math.abs(h.tracks[3].clips[0].end.seconds - 39.0) < 0.02);
});

test("P1 Sound: Option strictA3=true bricht bei belegtem A3 weiterhin mit Meldung ab", () => {
  const h = makeHost({ audioTracks: 4, occupied: { 2: [[37.15, 38.4]] } });
  const r = h.call({ ...baseJob, strictA3: true });
  assert.equal(r.ok, false);
  assert.match(r.error, /A3 ist hier schon belegt \(37\.15–38\.40 s\)/);
  assert.equal(h.tracks[3].clips.length, 0);
});
