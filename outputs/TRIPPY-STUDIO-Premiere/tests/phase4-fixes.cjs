// Phase 4 Regressionstests (A-23 bis A-32 aus Code-Analyse Stand 0.2.21).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

const premiereDir = path.resolve(__dirname, "..");
const outputsDir = path.resolve(__dirname, "../..");
const panelDir = path.join(premiereDir, "panel");

function list(key, items = []) {
  Object.defineProperty(items, key, { get() { return this.length; } });
  return items;
}

// ---------------------------------------------------------------------------
// A-23 & A-24: Dynamische Spur-Badges, Wellenform ab A3, einheitliches Feldschema
// ---------------------------------------------------------------------------
test("A-23 & A-24 (P2): Dynamische Spur-Badges im Effekte-Tab, Zahl vor Regler, Wellenform ab A3", async (t) => {
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid",
  });
  const w = dom.window;
  t.after(() => w.close());

  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      if (code.includes(".playhead(")) {
        return cb(JSON.stringify({
          ok: true,
          value: {
            projectId: "P1", seqId: "S1", seqName: "SHORT_p4", isShort: true,
            playhead: 2, fps: 60, frameWidth: 1080, frameHeight: 1920,
            tracks: {
              1: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "f", start: 0, end: 10, inPoint: 0, duration: 10 } },
              3: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "o", start: 0, end: 10, inPoint: 0, duration: 10 } },
              5: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "g", start: 0, end: 10, inPoint: 0, duration: 10 } },
            },
          },
        }));
      }
      cb(JSON.stringify({ ok: true, value: {} }));
    },
  };
  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise((r) => w.addEventListener("load", r, { once: true }));
  const by = (id) => w.document.getElementById(id);

  // A-23: Spur-Badges starten mit V6 (Gameplay) und passen sich Ziel-Ebene an
  by("tabEffects").click();
  await new Promise((r) => setTimeout(r, 30));
  const punchBadge = () => w.document.querySelector('[data-effect="punch-in"] .track-badge').textContent;
  assert.equal(punchBadge(), "V6 (Gameplay)");

  by("effectTarget").value = "all";
  by("effectTarget").dispatchEvent(new w.Event("change"));
  assert.equal(punchBadge(), "V6 + V2 + V4");

  by("effectKeepGameplay").checked = true;
  by("effectKeepGameplay").dispatchEvent(new w.Event("change"));
  assert.equal(punchBadge(), "V2 + V4");

  // A-24: Beschriftung | Zahl | Regler in zoom-param-row
  const row = w.document.querySelector('[data-effect="punch-in"] .zoom-param-row');
  const children = Array.from(row.children);
  assert.ok(children[0].classList.contains("zoom-param-label"));
  assert.ok(children[1].classList.contains("zoom-num-wrap"));
  assert.equal(children[2].type, "range");

  // A-23: Sounds-Block heißt "Wellenform · ab A3"
  assert.match(w.document.getElementById("sounds").textContent, /Wellenform · ab A3/);

  // A-25: Doppelter #sStart entfernt
  assert.equal(by("sStart"), null);
  assert.ok(by("sStartImport"));
});

// ---------------------------------------------------------------------------
// A-26: OBS-Profile haben einen Löschen-Button (✕)
// ---------------------------------------------------------------------------
test("A-26 (P2): OBS-Profile lassen sich über den ✕-Button löschen", async (t) => {
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid",
  });
  const w = dom.window;
  t.after(() => w.close());

  const store = require("../src/core/store");
  const model = require("../src/core/model");
  w.localStorage.setItem("trippy.library.v1", JSON.stringify({
    version: 1,
    last: model.preset("Classic"),
    entries: [],
    profiles: [{ name: "Alt-OBS", rect: [0.1, 0.1, 0.2, 0.2], ratio: "1:1" }],
  }));
  w.cep_node = { require };
  w.__adobe_cep__ = { evalScript: (_c, cb) => cb(JSON.stringify({ ok: true, value: {} })) };
  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise((r) => w.addEventListener("load", r, { once: true }));

  const delBtn = w.document.querySelector('button[aria-label="OBS-Profil Alt-OBS löschen"]');
  assert.ok(delBtn, "Löschen-Button für OBS-Profil vorhanden");
  delBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(w.document.querySelector('button[aria-label="OBS-Profil Alt-OBS löschen"]'), null);
  const saved = JSON.parse(w.localStorage.getItem("trippy.library.v1"));
  assert.equal(saved.profiles.length, 0);
});

// ---------------------------------------------------------------------------
// A-27: Host assetDuration auf V12 inkl. Kollisionsschutz
// ---------------------------------------------------------------------------
test("A-27 (P2): Host assetDuration ändert Dauer eines Assets auf V12 und schützt nachfolgende Clips/Flashes", () => {
  const clips = list("numItems", [
    { nodeId: "a1", name: "lash.png", start: { seconds: 1 }, end: { seconds: 3 } },
    { nodeId: "fl1", name: "Flash.tga", start: { seconds: 5 }, end: { seconds: 5.4 } },
  ]);
  const vTracks = Array.from({ length: 12 }, (_, i) => ({
    clips: i === 11 ? clips : list("numItems", []),
    isLocked: () => false,
  }));
  const seq = {
    sequenceID: "S1",
    name: "SHORT_a27",
    timebase: String(254016000000 / 60),
    videoTracks: list("numTracks", vTracks),
  };
  const ctx = vm.createContext({
    Folder: {},
    File: function () { this.exists = true; },
    Time: function () {},
    app: { project: { documentID: "P1", rootItem: {}, activeSequence: seq }, enableQE() {} },
  });
  vm.runInContext(fs.readFileSync(path.join(panelDir, "jsx/host.jsx"), "utf8"), ctx);
  const run = (job) => JSON.parse(vm.runInContext('TrippyStudioCEP.assetDuration("P1","S1",' + JSON.stringify(job) + ")", ctx));

  const ok = run({ clipNodeId: "a1", duration: 3.5 });
  assert.equal(ok.ok, true, ok.error);
  assert.ok(Math.abs(ok.value.duration - 3.5) < 0.01);

  // Kollision mit Flash ab 5.0 s wird abgelehnt
  const clash = run({ clipNodeId: "a1", duration: 4.5 });
  assert.equal(clash.ok, false);
  assert.match(clash.error, /V12 ist ab 5\.00 s belegt/);
});

// ---------------------------------------------------------------------------
// A-28: Assets-Tab paginiert >60 Einträge und debounced die Suche (120 ms)
// ---------------------------------------------------------------------------
test("A-28 (P2): Assets-Tab paginiert große Kataloge (60 pro Seite) und debounced #aSearch", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-a28-"));
  const base = path.join(tmp, "Desktop", "TRIPPY STUDIO - Lokale Daten", "01 Studio", "08 Deadlock Essentials");
  fs.mkdirSync(path.join(base, "Helden", "Lash"), { recursive: true });
  const catalog = Array.from({ length: 75 }, (_, i) => ({
    id: "h" + i,
    token: "tok" + i,
    kind: "hero",
    hero: i === 70 ? "Yamato" : "Lash",
    name: "Icon " + i,
    group: "Porträts",
    source: "s",
    width: 128,
    height: 128,
    file: "Helden/Lash/icon_" + i + ".png",
  }));
  fs.writeFileSync(path.join(base, "catalog.json"), JSON.stringify(catalog));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid",
  });
  const w = dom.window;
  t.after(() => w.close());

  w.cep_node = {
    require(name) {
      if (name === "os") return { ...os, homedir: () => tmp };
      if (name === "process") return { ...process, env: { ...process.env, TRIPPY_DESKTOP: path.join(tmp, "Desktop") } };
      return require(name);
    },
  };
  w.__adobe_cep__ = { evalScript: (_c, cb) => cb(JSON.stringify({ ok: true, value: {} })) };
  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise((r) => w.addEventListener("load", r, { once: true }));
  const by = (id) => w.document.getElementById(id);

  by("tabAssets").click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(by("aGrid").children.length, 60, "Seite 1 rendert maximal 60 Einträge");
  assert.equal(by("aPages").hidden, false);
  assert.equal(by("aPageInfo").textContent, "Seite 1 / 2");

  by("aNext").click();
  assert.equal(by("aGrid").children.length, 15, "Seite 2 rendert restliche 15 Einträge");

  // Debounce: sofort nach oninput noch 15, nach 150 ms gefiltert auf 1 (Yamato)
  by("aSearch").value = "yamato";
  by("aSearch").oninput();
  assert.equal(by("aGrid").children.length, 15, "Suche wartet Debounce ab");
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(by("aGrid").children.length, 1, "Nach Debounce genau 1 Treffer (Yamato)");
  assert.equal(by("aPages").hidden, true);
});

// ---------------------------------------------------------------------------
// A-29, A-30, A-31, A-32: Performance, Helfer, Bereinigung & Null-Guard
// ---------------------------------------------------------------------------
test("A-29–A-32 (P2/P3): readdirSync-Sets, Ratio-Buckets, gemeinsame Helfer, Pack-Bereinigung und Null-Guard", () => {
  // A-29
  assert.match(fs.readFileSync(path.join(premiereDir, "src/memes.js"), "utf8"), /readdirSync\(mediaDir\)/);
  assert.match(fs.readFileSync(path.join(premiereDir, "src/sounds.js"), "utf8"), /readdirSync\(mediaDir\)/);
  assert.match(fs.readFileSync(path.join(outputsDir, "07 Meme Library/import.cjs"), "utf8"), /bucketKey/);

  // A-30: gemeinsame Helfer + konsistente Discord-Kanäle
  assert.ok(fs.existsSync(path.join(premiereDir, "src/lib-import.js")));
  assert.ok(fs.existsSync(path.join(premiereDir, "src/folder-picker.js")));
  assert.ok(fs.existsSync(path.join(premiereDir, "src/open-browser.js")));
  const channels = Object.keys(JSON.parse(fs.readFileSync(path.join(premiereDir, "src/discord-channels.json"), "utf8")));
  const braveManifest = JSON.parse(fs.readFileSync(path.join(outputsDir, "trippy-exporter/manifest.json"), "utf8"));
  const ffManifest = JSON.parse(fs.readFileSync(path.join(outputsDir, "trippy-exporter/manifest.firefox.json"), "utf8"));
  const expectedMatches = channels.map((c) => `https://discord.com/channels/${c}*`);
  assert.deepEqual(braveManifest.content_scripts[0].matches, expectedMatches);
  assert.deepEqual(ffManifest.content_scripts[0].matches, expectedMatches);

  // A-31: 0.2.8-Hack und EINSTELLUNGEN-0.1.6/7 entfernt
  assert.doesNotMatch(fs.readFileSync(path.join(outputsDir, "Pack-Komplett.ps1"), "utf8"), /0\.2\.8/);
  assert.doesNotMatch(fs.readFileSync(path.join(premiereDir, "package.json"), "utf8"), /EINSTELLUNGEN-0\.1\.[67]\.md/);

  // A-32: Null-Guard in player.ontimeupdate
  assert.match(fs.readFileSync(path.join(premiereDir, "src/sounds.js"), "utf8"), /player\.ontimeupdate\s*=\s*\(\)\s*=>\s*\{\s*if\s*\(!selected\)\s*return;/);
});
