const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { execFileSync, spawnSync } = require("node:child_process");
const { JSDOM } = require("jsdom");

const panelDir = path.resolve(__dirname, "../panel");
const memeImporter = path.resolve(__dirname, "../../07 Meme Library/import.cjs");
const soundImporter = path.resolve(__dirname, "../../09 Sound Library/import.cjs");
const cleanup = require("../src/cleanup");
const store = require("../src/core/store");

function seedDuplicateLibrary(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-p1-dedupe-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const inbox = path.join(home, "Eingang");
  const media = path.join(home, "Medien");
  fs.mkdirSync(inbox, { recursive: true });
  fs.mkdirSync(media, { recursive: true });
  fs.copyFileSync(memeImporter, path.join(home, "import.cjs"));

  execFileSync("powershell.exe", ["-NoProfile", "-Command", `
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Drawing
    $b=[Drawing.Bitmap]::new(240,240)
    $g=[Drawing.Graphics]::FromImage($b)
    $g.Clear([Drawing.Color]::FromArgb(255,15,20,30))
    $g.FillRectangle([Drawing.Brushes]::Crimson,0,0,120,240)
    $g.FillEllipse([Drawing.Brushes]::Gold,60,60,120,120)
    $b.Save("$pwd/orig.png",[Drawing.Imaging.ImageFormat]::Png)
    $b.Save("$pwd/dup.jpg",[Drawing.Imaging.ImageFormat]::Jpeg)
    $g.Dispose()
    $b.Dispose()
  `], { cwd: inbox, windowsHide: true });

  const origBuf = fs.readFileSync(path.join(inbox, "orig.png"));
  const dupBuf = fs.readFileSync(path.join(inbox, "dup.jpg"));
  const origSha = crypto.createHash("sha256").update(origBuf).digest("hex");
  const dupSha = crypto.createHash("sha256").update(dupBuf).digest("hex");
  const origRel = "Medien/" + origSha + ".png";
  const dupRel = "Medien/" + dupSha + ".jpg";
  fs.writeFileSync(path.join(home, origRel), origBuf);
  fs.writeFileSync(path.join(home, dupRel), dupBuf);

  const catalog = [
    { sha256: origSha, file: origRel, type: "Bild", name: "orig.png", sources: [{ channel: "Community - memes", messageId: "1", timestamp: null }], tags: ["A"], favorite: false },
    { sha256: dupSha, file: dupRel, type: "Bild", name: "dup.jpg", sources: [{ channel: "Community - memes", messageId: "2", timestamp: null }], tags: ["B"], favorite: true }
  ];
  const catalogRaw = JSON.stringify(catalog, null, 2);
  fs.writeFileSync(path.join(home, "Katalog.json"), catalogRaw);
  return { home, origSha, dupSha, origRel, dupRel, catalogRaw };
}

function runImporter(cwd, args) {
  return spawnSync(process.execPath, ["./import.cjs", ...args], {
    cwd,
    encoding: "utf8",
    windowsHide: true,
  });
}

test("Phase 1 (P0): Importer bricht --dedupe-images ab bei fehlender, beschädigter oder ungültiger Schutzdatei", { skip: process.platform !== "win32" || !fs.existsSync(memeImporter) }, t => {
  const { home, origRel, dupRel, catalogRaw } = seedDuplicateLibrary(t);
  const assertUnchanged = (label) => {
    assert.equal(fs.existsSync(path.join(home, origRel)), true, label + ": orig.png muss bleiben");
    assert.equal(fs.existsSync(path.join(home, dupRel)), true, label + ": dup.jpg muss bleiben");
    assert.equal(fs.existsSync(path.join(home, "Papierkorb")), false, label + ": kein Papierkorb angelegt");
    assert.equal(fs.readFileSync(path.join(home, "Katalog.json"), "utf8"), catalogRaw, label + ": Katalog unverändert");
  };

  // 1) --protect-file komplett weggelassen
  let res = runImporter(home, ["--dedupe-images", "--local-trash"]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /Schutzdatei.*fehlt/i);
  assertUnchanged("ohne --protect-file");

  // 2) --protect-file zeigt auf fehlende Datei
  res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", path.join(home, "existiert-nicht.json")]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /fehlt oder ist nicht lesbar/i);
  assertUnchanged("fehlende Schutzdatei");

  // 3) Beschädigte JSON-Schutzdatei
  const badJson = path.join(home, "bad.json");
  fs.writeFileSync(badJson, "{kaputt");
  res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", badJson]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /beschädigt/i);
  assertUnchanged("beschädigtes JSON");

  // 4) Unbestätigte Schutzdatei (rohes Array [] oder verified:false)
  const rawArr = path.join(home, "raw-arr.json");
  fs.writeFileSync(rawArr, "[]");
  res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", rawArr]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /unvollständig oder nicht bestätigt/i);
  assertUnchanged("rohes Array");

  const unverified = path.join(home, "unverified.json");
  fs.writeFileSync(unverified, JSON.stringify({ version: 1, verified: false, paths: [] }));
  res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", unverified]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /unvollständig oder nicht bestätigt/i);
  assertUnchanged("verified:false");

  // 5) Ungültige Einträge in paths (Zahl, leerer String)
  const badEntries = path.join(home, "bad-entries.json");
  fs.writeFileSync(badEntries, JSON.stringify({ version: 1, verified: true, paths: [123] }));
  res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", badEntries]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /ungültige Einträge/i);
  assertUnchanged("Zahl in paths");

  fs.writeFileSync(badEntries, JSON.stringify({ version: 1, verified: true, paths: ["   "] }));
  res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", badEntries]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /ungültige Einträge/i);
  assertUnchanged("leerer String in paths");

  // 6) Gegenprobe: reine Trefferanzeige (--check-images) funktioniert ohne Schutzdatei und ändert nichts
  res = runImporter(home, ["--check-images"]);
  assert.equal(res.status, 0, res.stderr);
  const checkOut = JSON.parse(res.stdout);
  assert.equal(checkOut.matches.length, 1);
  assertUnchanged("check-images");
});

test("Phase 1 (P0): Gültige Schutzliste, Junction-Pfade und leere bestätigte Antwort als Gegenprobe", { skip: process.platform !== "win32" || !fs.existsSync(memeImporter) }, t => {
  const { home, origRel, dupRel } = seedDuplicateLibrary(t);
  const junctionDir = path.join(os.tmpdir(), "trippy-p1-junction-" + crypto.randomBytes(4).toString("hex"));
  fs.symlinkSync(home, junctionDir, "junction");
  t.after(() => fs.rmSync(junctionDir, { recursive: true, force: true }));

  // Beide über unterschiedliche Pfade (Originalpfad + Junction mit Vorwärtsschrägstrichen/Großschreibung) geschützt -> nichts verschieben
  const protectBoth = path.join(home, "protect-both.json");
  fs.writeFileSync(protectBoth, JSON.stringify({
    version: 1,
    verified: true,
    paths: [
      path.join(home, origRel),
      path.join(junctionDir, dupRel).replace(/\\/g, "/").toUpperCase()
    ]
  }));
  let res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", protectBoth]);
  assert.equal(res.status, 0, res.stderr);
  let out = JSON.parse(res.stdout);
  assert.equal(out.moved, 0);
  assert.equal(fs.existsSync(path.join(home, origRel)), true);
  assert.equal(fs.existsSync(path.join(home, dupRel)), true);

  // Nur dup.jpg über Junction-Pfad geschützt -> dup.jpg bleibt, orig.png wird verschoben!
  const protectDupViaJunction = path.join(home, "protect-dup.json");
  fs.writeFileSync(protectDupViaJunction, JSON.stringify({
    version: 1,
    verified: true,
    paths: [path.join(junctionDir, dupRel).replace(/\\/g, "/")]
  }));
  res = runImporter(home, ["--dedupe-images", "--local-trash", "--protect-file", protectDupViaJunction]);
  assert.equal(res.status, 0, res.stderr);
  out = JSON.parse(res.stdout);
  assert.equal(out.moved, 1);
  assert.equal(fs.existsSync(path.join(home, dupRel)), true, "geschütztes Duplikat über Junction bleibt");
  assert.equal(fs.existsSync(path.join(home, origRel)), false, "ungeschütztes Gegenstück wurde verschoben");
  assert.equal(fs.existsSync(path.join(home, "Papierkorb", origRel)), true);
});

test("Phase 1 (P0): Panel mDedupe bricht bei Hostfehler und ungültiger mediaPaths-Antwort vor import.cjs ab", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-panel-dedupe-"));
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid"
  });
  const w = dom.window;
  t.after(() => {
    w.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  fs.writeFileSync(path.join(dir, "import.cjs"), "");
  const execCalls = [];
  const writtenPayloads = [];
  w.cep_node = {
    require(name) {
      if (name === "child_process") {
        return {
          execFile(exe, args, opts, cb) {
            execCalls.push([exe, args]);
            const idx = args.indexOf("--protect-file");
            if (idx !== -1 && fs.existsSync(args[idx + 1])) {
              writtenPayloads.push(JSON.parse(fs.readFileSync(args[idx + 1], "utf8")));
            }
            cb(null, JSON.stringify({ checked: 2, moved: 0, trash: "Windows-Papierkorb", errors: [], matches: [] }), "");
          }
        };
      }
      return require(name);
    }
  };
  w.localStorage.setItem("trippy.memeFolder", dir);

  let mediaResponse = () => JSON.stringify({ ok: false, error: "Projektbaum unvollständig." });
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      if (code.includes(".mediaPaths(")) return cb(mediaResponse());
      cb(JSON.stringify({ ok: true, value: {} }));
    }
  };

  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, { once: true }));
  const by = id => w.document.getElementById(id);
  by("tabMemes").click();
  const clickDedupe = async () => {
    by("mDedupe").click();
    await new Promise(resolve => setTimeout(resolve, 40));
  };

  // 1) Hostfehler
  await clickDedupe();
  assert.equal(execCalls.length, 0, "import.cjs darf bei Hostfehler nicht gestartet werden");
  assert.match(by("status").textContent, /Duplikatbereinigung abgebrochen.*Keine Memes wurden verschoben/i);

  // 2) EvalScript error
  mediaResponse = () => "EvalScript error.";
  await clickDedupe();
  assert.equal(execCalls.length, 0);
  assert.match(by("status").textContent, /Duplikatbereinigung abgebrochen/i);

  // 3) Ungültige Antworten: null, Objekt, ungültiges Element
  for (const bad of [null, { paths: [] }, [123], [""]]) {
    mediaResponse = () => JSON.stringify({ ok: true, value: bad });
    await clickDedupe();
    assert.equal(execCalls.length, 0, "import.cjs darf bei ungültiger Antwort nicht gestartet werden");
    assert.match(by("status").textContent, /ungültige Antwort/i);
  }

  // 4) Gegenprobe: nachweislich erfolgreiche leere Antwort
  mediaResponse = () => JSON.stringify({ ok: true, value: [] });
  await clickDedupe();
  assert.equal(execCalls.length, 1);
  assert.deepEqual(writtenPayloads[0], {
    version: 1,
    verified: true,
    source: "premiere.mediaPaths",
    paths: []
  });
  assert.match(by("status").textContent, /Keine doppelten Memes gefunden/);
});

test("Phase 1 (P0): cleanup.prune schützt Dateien auch über Windows-Verzeichnisverweise (Junction)", { skip: process.platform !== "win32" }, t => {
  const realDir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-clean-real-"));
  const junctionDir = path.join(os.tmpdir(), "trippy-clean-junc-" + crypto.randomBytes(4).toString("hex"));
  fs.symlinkSync(realDir, junctionDir, "junction");
  t.after(() => {
    fs.rmSync(junctionDir, { recursive: true, force: true });
    fs.rmSync(realDir, { recursive: true, force: true });
  });
  const base = Date.UTC(2026, 11, 12);
  const names = [1, 2, 3, 4, 5].map(n => (base + n * 1000).toString(36) + "_Hook.tga");
  for (const n of names) fs.writeFileSync(path.join(realDir, n), Buffer.alloc(64));

  // Älteste Fassung wird im Projekt über den alten Junction-Pfad referenziert
  const protectedViaJunction = path.join(junctionDir, names[0]);
  const r = cleanup.prune(fs, path, realDir, { protect: [protectedViaJunction] });
  assert.equal(r.files, 1);
  assert.equal(fs.existsSync(path.join(realDir, names[0])), true, "über Junction geschützte Datei muss bleiben");
  assert.equal(fs.existsSync(path.join(realDir, names[1])), false, "ungeschützte alte Fassung wird entfernt");
});

test("Phase 1 (P0): Medienordner aufräumen bricht bei fehlgeschlagenem mediaPaths ohne Löschen ab", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-panel-clean-err-"));
  const media = path.join(tmp, "Desktop", "TRIPPY STUDIO - Lokale Daten", "01 Studio", "Short-Medien", "Projekt-c40bf6cc");
  const shortDir = path.join(media, "SHORT_t_001_z");
  fs.mkdirSync(shortDir, { recursive: true });
  const base = Date.UTC(2026, 11, 12);
  const names = [1, 2, 3, 4, 5].map(n => (base + n * 1000).toString(36) + "_Hook.tga");
  for (const n of names) fs.writeFileSync(path.join(shortDir, n), Buffer.alloc(128));
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    url: "https://test.invalid", runScripts: "outside-only"
  });
  const w = dom.window;
  t.after(() => {
    w.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  w.cep_node = { require: n => n === "os" ? { ...os, homedir: () => tmp } : require(n) };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      if (code.includes(".project(")) return cb(JSON.stringify({ ok: true, value: { id: "A", name: "Test", projectPath: path.join(tmp, "film.prproj"), documents: tmp, seqId: null } }));
      if (code.includes(".mediaPaths(")) return cb(JSON.stringify({ ok: false, error: "Medienpfad nicht lesbar." }));
      cb(JSON.stringify({ ok: false, error: "unerwartet" }));
    }
  };
  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  const settle = () => new Promise(r => setTimeout(r, 25));
  await settle();
  const button = [...w.document.querySelectorAll("button")].find(b => b.textContent === "Medienordner aufräumen");
  assert.ok(button);
  button.click();
  await settle();
  await settle();
  assert.equal(fs.readdirSync(shortDir).length, 5, "alle 5 Dateien müssen bei mediaPaths-Fehler erhalten bleiben");
  assert.match(w.document.getElementById("status").textContent, /Aufräumen abgebrochen.*Keine Dateien gelöscht/i);
});

test("Phase 1 (P0): Sound-Importer überschreibt beschädigte Katalog.json nicht", { skip: !fs.existsSync(soundImporter) }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-sound-corrupt-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const broken = "{defektes json";
  fs.writeFileSync(path.join(dir, "Katalog.json"), broken, "utf8");
  const { createLibrary } = require(soundImporter);
  const lib = createLibrary(dir, { lists: [], delay: 0 });
  await assert.rejects(() => lib.scan(), /Katalog\.json.*beschädigt/i);
  assert.equal(fs.readFileSync(path.join(dir, "Katalog.json"), "utf8"), broken);
});

test("Phase 1 (P1): Host schützt Clips auf gesperrten Spuren bei applyEdits, relink und toImage", () => {
  let removed = false, changedPath = false;
  const clip = {
    nodeId: "C1",
    projectItem: {
      nodeId: "PI1",
      getMediaPath() { return "C:\\Short\\Hook.tga"; },
      canChangeMediaPath() { return true; },
      changeMediaPath() { changedPath = true; }
    },
    components: { numItems: 0 },
    remove() { removed = true; }
  };
  const lockedTrack = {
    isLocked() { return true; },
    clips: Object.assign([clip], { numItems: 1 })
  };
  const seq = {
    sequenceID: "S1",
    name: "SHORT_Test",
    getSettings() { return { videoFrameWidth: 1080, videoFrameHeight: 1920 }; },
    videoTracks: Object.assign([lockedTrack], { numTracks: 1 })
  };
  const ctx = vm.createContext({
    app: { project: { documentID: "P1", activeSequence: seq, sequences: Object.assign([seq], { numSequences: 1 }), rootItem: {} } },
    Folder: {},
    File: function () { this.exists = true; },
    Time: function () {}
  });
  vm.runInContext(fs.readFileSync(path.join(panelDir, "jsx/host.jsx"), "utf8"), ctx);

  const rApply = JSON.parse(vm.runInContext('TrippyStudioCEP.apply("P1","S1",1080,1920,[{index:0,path:"C:\\\\Short\\\\Hook.tga"}])', ctx));
  assert.equal(rApply.ok, false);
  assert.match(rApply.error, /gesperrt/i);

  const rRelink = JSON.parse(vm.runInContext('TrippyStudioCEP.relink("P1","S1","C:\\\\Short\\\\Hook.tga","C:\\\\Short\\\\Hook2.tga")', ctx));
  assert.equal(rRelink.ok, false);
  assert.match(rRelink.error, /gesperrt/i);
  assert.equal(changedPath, false);

  const rToImg = JSON.parse(vm.runInContext('TrippyStudioCEP.toImage("P1","S1",0,"C1","C:\\\\Short\\\\Hook2.tga",60,30,{pos:[0.5,0.5],scale:1,opacity:100})', ctx));
  assert.equal(rToImg.ok, false);
  assert.match(rToImg.error, /gesperrt/i);
  assert.equal(removed, false);
});

test("Phase 1 (P1): store.read filtert beschädigte OBS-Profile statt abzustürzen", () => {
  const storage = new Map();
  storage.set("trippy.library.v1", JSON.stringify({
    version: 1,
    last: {},
    entries: [],
    profiles: [
      { name: "Gültig", rect: [0.1, 0.1, 0.2, 0.2], ratio: "1:1" },
      null,
      { name: "", rect: [0, 0, 1, 1] },
      { name: "Kaputt", rect: ["x", 0, 1, 1] }
    ]
  }));
  const prev = global.localStorage;
  global.localStorage = {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v))
  };
  try {
    const data = store.read();
    assert.equal(data.profiles.length, 1);
    assert.equal(data.profiles[0].name, "Gültig");
    assert.match(data.notice || "", /angepasst/i);
  } finally {
    global.localStorage = prev;
  }
});
