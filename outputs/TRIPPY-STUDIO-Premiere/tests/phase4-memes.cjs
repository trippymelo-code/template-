// Phase 4: Memes-Tab (große Vorschau Modal, Dauer-Regler vor und nach dem Einfügen auf V11 inkl. Host-Kollisionsschutz).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

function list(key, items = []) { Object.defineProperty(items, key, { get() { return this.length; } }); return items; }

test("Host memeDuration: ändert Dauer eines eingefügten Memes auf V11 und schützt nachfolgende Clips", () => {
  const clips = list("numItems", [
    { nodeId: "m1", name: "meme1.png", start: { seconds: 2 }, end: { seconds: 4 } },
    { nodeId: "m2", name: "meme2.png", start: { seconds: 6 }, end: { seconds: 8 } }
  ]);
  const vTracks = Array.from({ length: 12 }, (_, i) => ({
    clips: i === 10 ? clips : list("numItems", []),
    isLocked: () => false
  }));
  const seq = {
    sequenceID: "S1",
    name: "SHORT_meme_dur",
    timebase: String(254016000000 / 60),
    videoTracks: list("numTracks", vTracks),
    audioTracks: list("numTracks", [])
  };
  const ctx = vm.createContext({
    Folder: {},
    File: function () { this.exists = true; },
    Time: function () {},
    app: { project: { documentID: "P1", rootItem: {}, activeSequence: seq }, enableQE() {} }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/jsx/host.jsx"), "utf8"), ctx);
  const call = job => JSON.parse(vm.runInContext('TrippyStudioCEP.memeDuration("P1","S1",' + JSON.stringify(job) + ")", ctx));

  // Verkürzen & Verlängern in freier Lücke (bis 6 s -> max 4 s Dauer)
  const ok = call({ clipNodeId: "m1", duration: 3.5 });
  assert.equal(ok.ok, true, ok.error);
  assert.ok(Math.abs(ok.value.duration - 3.5) < 0.01);
  assert.ok(Math.abs(clips[0].end.seconds - 5.5) < 0.01);

  // Kollision mit m2 (startet bei 6 s -> Dauer 5 s ergäbe Ende 7 s) wird abgelehnt
  const clash = call({ clipNodeId: "m1", duration: 5.0 });
  assert.equal(clash.ok, false);
  assert.match(clash.error, /V11 ist ab 6\.00 s belegt/);
  assert.ok(Math.abs(clips[0].end.seconds - 5.5) < 0.01, "Clip unverändert bei Fehler");

  // Gesperrte Spur wird abgelehnt
  vTracks[10].isLocked = () => true;
  assert.match(call({ clipNodeId: "m1", duration: 2.0 }).error, /V11 ist gesperrt/);
});

test("Memes-Tab (jsdom): Große Vorschau Modal, Dauer-Regler vor Einfügen und Live-Dauer-Regler für Timeline-Clip", async t => {
  const panel = path.resolve(__dirname, "../panel");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-memes-p4-"));
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), { runScripts: "outside-only", url: "https://panel.invalid" });
  const w = dom.window;
  t.after(() => { w.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const id = "a".repeat(64);
  fs.mkdirSync(path.join(dir, "Medien"), { recursive: true });
  fs.writeFileSync(path.join(dir, "Medien", id + ".png"), "PNGDATA");
  fs.writeFileSync(path.join(dir, "Katalog.json"), JSON.stringify([
    { sha256: id, file: "Medien/" + id + ".png", name: "Lash Clutch.png", sources: ["Community - memes"], tags: ["Lash"] }
  ]));
  w.localStorage.setItem("trippy.memeFolder", dir);

  const calls = [];
  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      calls.push(code);
      if (code.includes(".playhead(")) return cb(JSON.stringify({ ok: true, value: { projectId: "P1", seqId: "S1", isShort: true, playhead: 3 } }));
      if (code.includes(".meme(")) return cb(JSON.stringify({ ok: true, value: { clipNodeId: "m99", scale: 100, start: 3, duration: 4.5 } }));
      if (code.includes(".memeDuration(")) return cb(JSON.stringify({ ok: true, value: { clipNodeId: "m99", duration: 6.2, name: "Lash Clutch.png" } }));
      if (code.includes(".memeScale(")) return cb(JSON.stringify({ ok: true, value: { clipNodeId: "m99", scale: 150, name: "Lash Clutch.png" } }));
      cb(JSON.stringify({ ok: true, value: {} }));
    }
  };

  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, { once: true }));
  const by = x => w.document.getElementById(x);
  by("tabMemes").click();
  await new Promise(r => setTimeout(r, 30));

  // 0.2.28: keine automatische Auswahl mehr – wie im Panel erst anklicken.
  assert.equal(by("mInsert").hidden, true);
  by("mGrid").children[0].click();
  assert.equal(by("mInsert").hidden, false);
  // 1) Große Vorschau öffnen und schließen
  assert.equal(by("mPreviewModal").hidden, true);
  by("mPreviewBtn").click();
  assert.equal(by("mPreviewModal").hidden, false);
  assert.equal(by("mPreviewTitle").textContent, "Lash Clutch.png");
  assert.ok(by("mPreviewStage").querySelector("img"), "Großes Vorschaubild gerendert");
  by("mPreviewClose").click();
  assert.equal(by("mPreviewModal").hidden, true);

  // 2) Dauer-Regler vor dem Einfügen synchronisiert sich mit Zahlenfeld
  by("mDurationRange").value = "4.5";
  by("mDurationRange").dispatchEvent(new w.Event("input"));
  assert.equal(by("mDuration").value, "4.5");

  // 3) Einfügen auf V11 -> Live-Größe UND Live-Dauer werden sichtbar
  by("mInsert").click();
  await new Promise(r => setTimeout(r, 40));
  assert.equal(by("mLive").hidden, false);
  assert.equal(by("mLiveDur").value, "4.5");

  // 4) Live-Dauer-Regler ändert bereits eingefügten Timeline-Clip über memeDuration
  by("mLiveDurRange").value = "6.2";
  by("mLiveDurRange").dispatchEvent(new w.Event("input"));
  await new Promise(r => setTimeout(r, 120));
  assert.equal(by("mLiveDur").value, "6.2");
  assert.ok(calls.some(c => c.includes('TrippyStudioCEP.memeDuration("P1","S1",{"clipNodeId":"m99","duration":6.2})')), "memeDuration wurde für Timeline-Clip aufgerufen");
});
