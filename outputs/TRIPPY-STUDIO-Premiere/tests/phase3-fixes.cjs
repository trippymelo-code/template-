// Phase 3 Regressionstests (A-14 bis A-22 aus Code-Analyse Stand 0.2.21).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");
const { JSDOM } = require("jsdom");

const premiereDir = path.resolve(__dirname, "..");
const outputsDir = path.resolve(__dirname, "../..");
const panelDir = path.join(premiereDir, "panel");

// ---------------------------------------------------------------------------
// A-14: Install-Fonts.ps1 nutzt AddFontResourceW + WM_FONTCHANGE (0x001D)
// ---------------------------------------------------------------------------
test("A-14 (P1): Install-Fonts.ps1 enthält AddFontResourceW + SendMessageTimeout(WM_FONTCHANGE) und ist syntaktisch gültig", () => {
  const scriptPath = path.join(premiereDir, "Install-Fonts.ps1");
  const text = fs.readFileSync(scriptPath, "utf8");
  assert.match(text, /AddFontResourceW/);
  assert.match(text, /SendMessageTimeout/);
  assert.match(text, /0x001D/i);
  if (process.platform === "win32") {
    const check = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-Command", `$t = $null; $e = $null; $null = [System.Management.Automation.Language.Parser]::ParseFile('${scriptPath.replace(/'/g, "''")}', [ref]$t, [ref]$e); if ($e.Count) { $e | ForEach-Object { Write-Error $_.Message }; exit 1 }`],
      { encoding: "utf8", windowsHide: true },
    );
    assert.equal(check.status, 0, check.stderr);
  }
});

// ---------------------------------------------------------------------------
// A-15: Komplettpaket/Install.bat nennt Import (90 s) und Firefox-Hinweis
// ---------------------------------------------------------------------------
test("A-15 (P2): Komplettpaket/Install.bat verweist auf Import (90 s) und erklärt temporäres Firefox-Add-on", () => {
  const bat = fs.readFileSync(path.join(outputsDir, "Komplettpaket", "Install.bat"), "utf8");
  assert.match(bat, /Meme-Import:.*Import \(90 s\)/i);
  assert.match(bat, /Sound-Import:.*Import \(90 s\)/i);
  assert.match(bat, /Firefox-Neustart neu geladen/i);
});

// ---------------------------------------------------------------------------
// A-16: trippy-exporter/background.js fängt fehlendes/abgelehntes openPopup ab
// ---------------------------------------------------------------------------
test("A-16 (P2): trippy-exporter/background.js liefert false bei fehlendem oder abgelehntem action.openPopup (Firefox)", async () => {
  const exporterDir = path.join(outputsDir, "trippy-exporter");
  const manifest = JSON.parse(fs.readFileSync(path.join(exporterDir, "manifest.firefox.json"), "utf8"));
  const listeners = [];
  const chanPath = "/channels/1231286446472691825/1231286447131328544";
  const runCase = async (actionObj) => {
    listeners.length = 0;
    const ctx = {
      chrome: {
        runtime: { id: "ff", lastError: null, onMessage: { addListener: (fn) => listeners.push(fn) }, getManifest: () => manifest },
        downloads: { download: () => {} },
        tabs: { get: async () => ({ active: true, windowId: 1, url: "https://discord.com" + chanPath }) },
        action: actionObj,
      },
      URL,
      Blob,
      AbortController,
      setTimeout,
      clearTimeout,
      console,
    };
    ctx.self = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(exporterDir, "parse.js"), "utf8"), ctx);
    vm.runInContext(fs.readFileSync(path.join(exporterDir, "background.js"), "utf8"), ctx);
    const openListener = listeners[1];
    return new Promise((resolve) => {
      openListener(
        { type: "TRIPPY_OPEN", target: chanPath },
        { tab: { id: 7 }, frameId: 0, url: "https://discord.com" + chanPath + "#trippy-export" },
        resolve,
      );
    });
  };
  assert.equal(await runCase({}), false, "Fehlendes openPopup liefert sauber false");
  assert.equal(await runCase({ openPopup: async () => { throw new Error("Requires user gesture"); } }), false, "Firefox User-Gesture-Fehler liefert sauber false");
  assert.match(fs.readFileSync(path.join(exporterDir, "launch.js"), "utf8"), /Erweiterungs-Icon/);
});

// ---------------------------------------------------------------------------
// A-17: assets-tab.js normalisiert Pfadvergleich (Groß-/Kleinschreibung & Slash)
// ---------------------------------------------------------------------------
test("A-17 (P2): assets-tab.js blockiert Standardordner mit anderer Schreibweise/Trailing-Slash nicht als nur-lesbar", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-a17-"));
  const base = path.join(tmp, "Desktop", "TRIPPY STUDIO - Lokale Daten", "01 Studio", "08 Deadlock Essentials");
  fs.mkdirSync(path.join(base, "Tools"), { recursive: true });
  fs.writeFileSync(path.join(base, "catalog.json"), JSON.stringify({ items: [] }));
  fs.writeFileSync(path.join(base, "Tools", "panel_sync.py"), "# stub");
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid",
  });
  const w = dom.window;
  t.after(() => w.close());

  // Abweichende Schreibweise + Trailing-Slash im gespeicherten Ordner
  w.localStorage.setItem("trippy.assets.folder", base.toUpperCase() + "\\");
  let spawned = false;
  w.cep_node = {
    require(name) {
      if (name === "os") return { ...os, homedir: () => tmp };
      if (name === "process") return { ...process, env: { ...process.env, TRIPPY_DESKTOP: path.join(tmp, "Desktop") } };
      if (name === "child_process") {
        return {
          execFile(exe, args, opts, cb) {
            spawned = true;
            cb(null, JSON.stringify({ packages: {} }), "");
          },
        };
      }
      return require(name);
    },
  };
  w.__adobe_cep__ = { evalScript: (_c, cb) => cb(JSON.stringify({ ok: true, value: {} })) };
  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  await new Promise((r) => w.addEventListener("load", r, { once: true }));
  w.document.getElementById("tabAssets").click();
  await new Promise((r) => setTimeout(r, 40));
  w.document.getElementById("aCheck").click();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(spawned, true, "panel_sync.py wurde trotz anderer Schreibweise/Trailing-Slash gestartet");
  assert.doesNotMatch(w.document.getElementById("aInfo").textContent, /nur zum Lesen/i);
});

// ---------------------------------------------------------------------------
// A-18: #screen-Drag synchronisiert sowohl Zahlenfeld als auch range-Regler
// ---------------------------------------------------------------------------
test("A-18 (P2): Ziehen in #screen synchronisiert Zahlenfeld und range-Regler", () => {
  const src = fs.readFileSync(path.join(premiereDir, "src", "main.js"), "utf8");
  assert.match(src, /field\.closest\("\.field"\)\?\.querySelector\('input\[type="range"\]'\)/);
});

// ---------------------------------------------------------------------------
// A-19: update.js prüft XML-parsererror und räumt geschriebene TGAs bei apply-Fehler auf
// ---------------------------------------------------------------------------
test("A-19 (P2): update.js erkennt defekte XML (parsererror) und löscht neue TGAs bei fehlgeschlagenem apply", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-a19-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const model = require("../src/core/model");
  const badDir = path.join(tmp, "SHORT_badxml");
  fs.mkdirSync(badDir, { recursive: true });
  fs.writeFileSync(path.join(badDir, "Einstellungen.json"), model.pack(model.preset("Classic")));
  fs.writeFileSync(path.join(badDir, "SHORT_badxml.xml"), "<xmeml><kaputt");

  const okDir = path.join(tmp, "SHORT_tga");
  fs.mkdirSync(okDir, { recursive: true });
  const initial = model.validate({ ...model.preset("Gameplay Only"), bg: "Schwarz", cam: false, itemOn: false, brand: false, outro: false, text: "Alt", title: true });
  fs.writeFileSync(path.join(okDir, "Einstellungen.json"), model.pack(initial));
  const { plan, xml: buildXml } = require("../src/core/timeline");
  const src = { path: "C:\\g.mp4", name: "g.mp4", w: 1920, h: 1080, fps: 60, start: 0, end: 10, channels: 0 };
  const built = plan(initial, src, null, null);
  for (const a of built.assets) {
    a.c.path = path.join(okDir, a.c.name);
    fs.writeFileSync(a.c.path, a.bytes);
  }
  fs.writeFileSync(path.join(okDir, "SHORT_tga.xml"), buildXml("SHORT_tga", built));
  const beforeTgas = new Set(fs.readdirSync(okDir).filter((f) => f.endsWith(".tga")));

  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://panel.invalid" });
  const prevWin = global.window, prevLS = global.localStorage, prevDP = global.DOMParser;
  let activeSeq = { id: "S_BAD", name: "SHORT_badxml" };
  dom.window.localStorage.setItem("trippy.short.P1.S_BAD", badDir);
  dom.window.localStorage.setItem("trippy.short.P1.S_TGA", okDir);
  global.window = dom.window;
  global.localStorage = dom.window.localStorage;
  global.DOMParser = dom.window.DOMParser;
  global.window.require = require;
  global.window.__adobe_cep__ = {
    evalScript(code, cb) {
      if (code.includes(".project(")) {
        return cb(JSON.stringify({ ok: true, value: { id: "P1", name: "T.prproj", projectPath: path.join(tmp, "T.prproj"), documents: tmp, seqId: activeSeq.id, seqName: activeSeq.name, names: [activeSeq.name.toLowerCase()] } }));
      }
      if (code.includes(".apply(")) {
        return cb(JSON.stringify({ ok: false, error: "Simulierter apply-Fehler" }));
      }
      return cb(JSON.stringify({ ok: true, value: {} }));
    },
  };
  delete require.cache[require.resolve("../src/bridge")];
  delete require.cache[require.resolve("../src/update")];
  try {
    const update = require("../src/update");
    // 1) Defekte XML -> klare Fehlermeldung
    await assert.rejects(() => update.context(), /XML-Fehler/i);

    // 2) Fehlgeschlagenes apply -> neu geschriebene .tga werden wieder gelöscht
    activeSeq = { id: "S_TGA", name: "SHORT_tga" };
    const next = model.validate({ ...initial, text: "Neuer Titel" });
    await assert.rejects(() => update.apply(next), /Simulierter apply-Fehler/);
    const leftNewTgas = fs.readdirSync(okDir).filter((f) => f.endsWith(".tga") && !beforeTgas.has(f));
    assert.deepEqual(leftNewTgas, [], "Keine verwaisten neuen TGA-Dateien nach fehlgeschlagenem apply");
  } finally {
    dom.window.close();
    global.window = prevWin;
    global.localStorage = prevLS;
    global.DOMParser = prevDP;
    delete require.cache[require.resolve("../src/bridge")];
    delete require.cache[require.resolve("../src/update")];
  }
});

// ---------------------------------------------------------------------------
// A-20: discord.js nutzt cmd.exe-Fallback statt TypeError ohne Brave & cep.util
// ---------------------------------------------------------------------------
test("A-20 (P2): discord.js fällt ohne Brave und ohne cep.util sauber auf cmd.exe zurück", () => {
  const dom = new JSDOM(`<select id="mChannel"></select><button id="mDiscord"></button>`, { url: "https://panel.invalid" });
  const prevWin = global.window, prevLS = global.localStorage, prevOption = global.Option;
  const spawned = [];
  global.window = dom.window;
  global.localStorage = dom.window.localStorage;
  global.Option = dom.window.Option;
  global.window.require = (name) => {
    if (name === "process") return { env: {} };
    if (name === "child_process") {
      return {
        spawn(exe, args, opts) {
          spawned.push({ exe, args, opts });
          return { on() {}, unref() {} };
        },
      };
    }
    return require(name);
  };
  delete require.cache[require.resolve("../src/bridge")];
  delete require.cache[require.resolve("../src/open-browser")];
  delete require.cache[require.resolve("../src/discord")];
  try {
    const { bindDiscord } = require("../src/discord");
    const msgs = [];
    bindDiscord(dom.window.document, (m) => msgs.push(m));
    dom.window.document.getElementById("mDiscord").click();
    assert.equal(spawned.length, 1);
    assert.equal(spawned[0].exe, "cmd.exe");
    assert.match(msgs[0], /Erweiterungs-Icon/i);
  } finally {
    dom.window.close();
    global.window = prevWin;
    global.localStorage = prevLS;
    global.Option = prevOption;
    delete require.cache[require.resolve("../src/bridge")];
    delete require.cache[require.resolve("../src/open-browser")];
    delete require.cache[require.resolve("../src/discord")];
  }
});

// ---------------------------------------------------------------------------
// A-21: store.readMirror / writeMirror spiegelt Metadaten in 01 Studio/Presets/
// ---------------------------------------------------------------------------
test("A-21 (P2): store spiegelt Effekt-Presets, Meme-/Sound-Metadaten & Asset-Favoriten nach 01 Studio/Presets/ und stellt sie her", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-a21-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    clear: () => mem.clear(),
  };
  const prevWin = global.window, prevLS = global.localStorage;
  global.window = {
    location: { protocol: "file:" },
    addEventListener() {},
    __adobe_cep__: {},
    cep_node: {
      require(name) {
        if (name === "os") return { ...os, homedir: () => tmp };
        if (name === "process") return { ...process, env: { ...process.env, TRIPPY_DESKTOP: path.join(tmp, "Desktop") } };
        return require(name);
      },
    },
  };
  global.localStorage = mockStorage;
  for (const m of ["../src/bridge", "../src/studio-paths", "../src/core/store", "../src/core/zoom"]) {
    delete require.cache[require.resolve(m)];
  }
  try {
    const store = require("../src/core/store");
    const zoom = require("../src/core/zoom");
    zoom.saveEffectPresets([{ name: "TestPreset", values: { "punch-in": { strength: 25, duration: 0.5 } } }]);
    store.writeMirror("trippy.memes.v1", "Memes-Metadaten.json", JSON.stringify({ m1: { favorite: true, tags: ["Lash"] } }));
    store.writeMirror("trippy.sounds.v1", "Sounds-Metadaten.json", JSON.stringify({ s1: { favorite: true } }));
    store.writeMirror("trippy.assets.favorites", "Assets-Favoriten.json", JSON.stringify(["hero/lash"]));
    store.flushAll();

    const presetsDir = path.join(tmp, "Desktop", "TRIPPY STUDIO - Lokale Daten", "01 Studio", "Presets");
    for (const f of ["Effekt-Presets.json", "Memes-Metadaten.json", "Sounds-Metadaten.json", "Assets-Favoriten.json"]) {
      assert.ok(fs.existsSync(path.join(presetsDir, f)), f + " wurde gespiegelt");
    }

    // CEP-Cache leeren -> Wiederherstellung aus 01 Studio/Presets/
    mockStorage.clear();
    const restoredPresets = zoom.readEffectPresets();
    assert.equal(restoredPresets.length, 1);
    assert.equal(restoredPresets[0].name, "TestPreset");
    assert.deepEqual(JSON.parse(store.readMirror("trippy.memes.v1", "Memes-Metadaten.json")), { m1: { favorite: true, tags: ["Lash"] } });
    assert.deepEqual(JSON.parse(store.readMirror("trippy.sounds.v1", "Sounds-Metadaten.json")), { s1: { favorite: true } });
    assert.deepEqual(JSON.parse(store.readMirror("trippy.assets.favorites", "Assets-Favoriten.json")), ["hero/lash"]);
  } finally {
    global.window = prevWin;
    global.localStorage = prevLS;
    for (const m of ["../src/bridge", "../src/studio-paths", "../src/core/store", "../src/core/zoom"]) {
      delete require.cache[require.resolve(m)];
    }
  }
});

// ---------------------------------------------------------------------------
// A-22: Import.pid räumt verwaiste alte PIDs auf und fängt EEXIST sauber ab
// ---------------------------------------------------------------------------
test("A-22 (P2): Beide import.cjs räumen verwaiste alte Import.pid (PID-Recycling) auf und fangen EEXIST ab", (t) => {
  for (const [label, relPath] of [
    ["Memes", path.join("07 Meme Library", "import.cjs")],
    ["Sounds", path.join("09 Sound Library", "import.cjs")],
  ]) {
    const src = path.join(outputsDir, relPath);
    const code = fs.readFileSync(src, "utf8");
    assert.match(code, /LOCK_STALE_MS/, label + ": prüft Lock-Alter");
    assert.match(code, /EEXIST/, label + ": fängt EEXIST sauber ab");

    // Praktischer Lauf mit veralteter Import.pid (die sogar die eigene lebende PID enthält -> simuliert PID-Recycling)
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-a22-" + label + "-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.copyFileSync(src, path.join(dir, "import.cjs"));
    fs.mkdirSync(path.join(dir, "Eingang"), { recursive: true });
    fs.mkdirSync(path.join(dir, "Medien"), { recursive: true });
    fs.writeFileSync(path.join(dir, "Katalog.json"), "[]");
    const lockPath = path.join(dir, "Import.pid");
    fs.writeFileSync(lockPath, String(process.pid));
    const oldTime = new Date(Date.now() - 3 * 60 * 60 * 1000); // 3 Stunden alt
    fs.utimesSync(lockPath, oldTime, oldTime);

    const res = spawnSync(process.execPath, ["./import.cjs"], {
      cwd: dir,
      env: { ...process.env, USERPROFILE: dir, TRIPPY_DOWNLOADS: path.join(dir, "empty-downloads") },
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(res.status, 0, label + ": " + res.stderr);
    assert.doesNotMatch(res.stdout, /Import läuft bereits/, label + ": verwaiste alte PID wurde aufgeräumt");
    assert.equal(fs.existsSync(lockPath), false, label + ": Lockdatei nach Ende entfernt");
  }
});
