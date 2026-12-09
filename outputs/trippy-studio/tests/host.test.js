const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  Module = require("node:module");
function loadHost(pp, uxp = {}) {
  const file = path.resolve(__dirname, "../src/premiere.js"),
    m = new Module(file, module);
  m.filename = file;
  const real = Module.createRequire(file);
  m.require = (id) =>
    id === "premierepro"
      ? pp
      : id === "uxp"
        ? { storage: { localFileSystem: {}, ...uxp } }
        : real(id);
  m._compile(fs.readFileSync(file, "utf8"), file);
  return m.exports;
}

function importFixture(badAudio) {
  const { preset } = require("../src/model");
  const s = {
    ...preset("Gameplay Only"),
    bg: "Aus",
    title: false,
    audio: "Stumm",
  };
  const props = ["Position", "Scale"].map((displayName) => ({
    displayName,
    createKeyframe: (v) => v,
    createSetValueAction(v) {
      return () => {
        this.value = v;
      };
    },
    getValueAtTime() {
      return this.value;
    },
  }));
  const chain = {
    getComponentCount: () => 1,
    getComponentAtIndex: () => ({
      getMatchName: () => "AE.ADBE Motion",
      getDisplayName: () => "Motion",
      getParamCount: () => 2,
      getParam: (i) => props[i],
    }),
  };
  const main = {
    name: "Vin.mp4",
    path: "D:\\Vin.mp4",
    projectId: "P",
    w: 1920,
    h: 1080,
    start: 1,
    end: 3,
    duration: 20,
    channels: 2,
    fps: 30,
  };
  const item = {
    getComponentChain: () => chain,
    getDuration: () => ({ seconds: 2 }),
    getInPoint: () => ({ seconds: 1 }),
    getProjectItem: () => ({
      isOffline: () => false,
      getMediaFilePath: () => main.path,
    }),
  };
  const original = Object.freeze({ name: "Original", guid: "ORIGINAL" });
  const seq = {
    name: "SHORT_Vin_Gameplay Only_001",
    guid: "NEW",
    getFrameSize: () => ({ width: 1080, height: 1920 }),
    getTimebase: () => String(254016000000 / 60),
    getEndTime: () => ({ seconds: 2 }),
    getSettings: () => ({
      getAudioSampleRate: () => ({ value: 48000 }),
      getVideoFieldType: () => 0,
    }),
    getVideoTrack: (i) => ({ getTrackItems: () => (i === 1 ? [item] : []) }),
    getAudioTrackCount: () => 3,
    getAudioTrack: (i) => ({
      getTrackItems: () => (badAudio && i === 0 ? [item] : []),
    }),
  };
  let seqs = [original],
    opened = null,
    edits = 0;
  const project = {
    guid: "P",
    getSequences: () => seqs,
    getRootItem: () => ({}),
    importFiles() {
      seqs = [original, seq];
      return true;
    },
    openSequence(q) {
      opened = q;
      return true;
    },
    lockedAccess: (fn) => fn(),
    executeTransaction(fn) {
      fn({ addAction: (a) => a() });
      edits++;
      return true;
    },
  };
  const pp = {
    Project: { getActiveProject: () => project },
    ClipProjectItem: { cast: (i) => i },
    Constants: {
      TrackItemType: { CLIP: 1 },
      VideoFieldType: { PROGRESSIVE: 0 },
    },
    TickTime: { createWithSeconds: (v) => ({ seconds: v }) },
    PointF: class {
      constructor(x, y) {
        this.x = x;
        this.y = y;
      }
    },
  };
  const directory = {
    createFile: (name) => ({
      nativePath: "D:\\Test\\" + name,
      write: () => {},
    }),
  };
  return {
    run: () =>
      loadHost(pp).generate(
        s,
        main,
        null,
        null,
        { createFolder: () => directory },
        () => {},
      ),
    state: () => ({ opened, edits, seq, props }),
  };
}
test("Adapter prüft die neue Sequenz, schreibt Layoutwerte und öffnet ausschließlich das Ergebnis", async () => {
  const f = importFixture(false);
  assert.match(await f.run(), /Erstellt/);
  const { opened, edits, seq, props } = f.state();
  assert.equal(opened, seq);
  assert.equal(edits, 1);
  assert.equal(props[0].value.x, 0.5);
  assert.equal(props[0].value.y, 0.5);
  assert.ok(Math.abs(props[1].value - 92.8125) < 0.0001);
});
test("Unerwartetes Audio beendet den Importlauf vor Layout und Erfolgsmeldung", async () => {
  const f = importFixture(true);
  await assert.rejects(f.run(), /unvollständig.*Audiobelegung/);
  assert.equal(f.state().opened, null);
  assert.equal(f.state().edits, 0);
});
test("Sequenzname ist Windows-tauglich und bei Kollision nummeriert", () => {
  const host = loadHost({});
  assert.equal(
    host.nextName("Vin:Clip.mp4", "Classic", [
      { name: "short_vin_clip_classic_001" },
    ]),
    "SHORT_Vin_Clip_Classic_002",
  );
});
test("Separate Timeline-Quelle wird über ihre Spurposition synchronisiert", () => {
  const host = loadHost({}),
    main = { seqId: "S", timelineStart: 12 };
  const cam = { seqId: "S", timelineStart: 10, start: 20, end: 40, fps: 30 };
  assert.equal(host.sync(main, cam).start, 22);
  assert.equal(cam.start, 20);
  assert.throws(() => host.sync({ ...main, timelineStart: 0 }, cam));
  assert.equal(host.sync({ ...main, seqId: null }, cam), cam);
});
function fixture(timeline, count = 1) {
  const tick = (seconds) => ({ seconds });
  const item = Object.freeze({
    name: "Vin.mp4",
    getContentType: () => 1,
    isOffline: () => false,
    getMediaFilePath: () => "C:\\Vin.mp4",
    getFootageInterpretation: () => ({
      getFrameRate: () => 60,
      getPixelAspectRatio: () => 1,
    }),
    getMedia: () => ({ getDuration: () => tick(22) }),
    getInPoint: () => tick(2),
    getOutPoint: () => tick(15),
  });
  const track = Object.freeze({
    getIsSelected: () => true,
    getProjectItem: () => item,
    getInPoint: () => tick(4),
    getOutPoint: () => tick(10),
    getStartTime: () => tick(8),
    getDuration: () => tick(6),
    isSpeedReversed: () => false,
  });
  const seq = timeline
    ? {
        name: "Original",
        guid: "S",
        getVideoTrackCount: () => 1,
        getVideoTrack: () => ({ getTrackItems: () => [track] }),
      }
    : null;
  const project = { name: "Stream", guid: "P", getActiveSequence: () => seq };
  const pp = {
    Project: { getActiveProject: () => project },
    ProjectUtils: {
      getSelection: () => ({ getItems: () => Array(count).fill(item) }),
    },
    ClipProjectItem: { cast: (i) => i },
    Constants: {
      MediaType: { VIDEO: 1 },
      TrackItemType: { CLIP: 1 },
      ContentType: { MEDIA: 1 },
    },
    Metadata: {
      getProjectColumnsMetadata: () =>
        JSON.stringify([
          {
            ColumnID: "Column.Intrinsic.VideoInfo",
            ColumnValue: "2560 x 1440 (1.0)",
          },
          {
            ColumnID: "Column.Intrinsic.AudioInfo",
            ColumnValue: "48 kHz - Stereo",
          },
        ]),
    },
  };
  return loadHost(pp);
}
test("Timeline-Auswahl liest Medien-In/Out und getrennte Sequenzzeit", async () => {
  const c = await fixture(true).capture();
  assert.deepEqual(
    [c.start, c.end, c.timelineStart, c.w, c.h, c.channels],
    [4, 10, 8, 2560, 1440, 2],
  );
});
test("Projektfenster-Fallback und verständlicher Auswahlfehler", async () => {
  const c = await fixture(false).capture();
  assert.deepEqual([c.start, c.end, c.seqId], [2, 15, null]);
  await assert.rejects(fixture(false, 0).capture(), /markieren/);
  await assert.rejects(fixture(false, 2).capture(), /markieren/);
});
test("Ohne aktives Projekt und bei Projektwechsel endet Generate vor dem Import", async () => {
  await assert.rejects(
    loadHost({ Project: { getActiveProject: () => null } }).active(),
    /Projekt öffnen/,
  );
  await assert.rejects(
    fixture(false).generate({}, { projectId: "Anderes Projekt" }),
    /neu übernehmen/,
  );
});
