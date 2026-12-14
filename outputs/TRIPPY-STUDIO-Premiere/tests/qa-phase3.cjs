const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const cp = require("node:child_process");
const { JSDOM } = require("jsdom");

const artwork = require("../src/core/artwork");
const store = require("../src/core/store");
const model = require("../src/core/model");
const soundLib = require("../../09 Sound Library/import.cjs");

function makeWav(sampleRate, durationSec, freq = 440) {
  const numSamples = Math.round(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(12000 * Math.sin((2 * Math.PI * freq * i) / sampleRate));
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf;
}

test("Phase 3 (2.3): Umlaute, Sonderzeichen, Mehrzeilig und Emoji-Fallback in textArt", () => {
  // Umlaute, Euro, Gedankenstrich, Auslassungspunkte und mehrzeilig funktionieren im eingebetteten Font
  const art = artwork.textArt({
    text: "ÄÖÜ äöüß 100€\nCLUTCH – SIEG …!",
    size: 64,
    ink: "#ffffff",
    outline: "#000000",
    stroke: 4,
    maxWidth: 900,
  });
  assert.ok(art.w > 100 && art.h > 100 && art.bytes.length === 18 + 4 * art.w * art.h);

  // Ohne Canvas2D wirft ein Emoji im TRIPPY-Standard-Font eine klare Fehlermeldung
  assert.throws(
    () => artwork.textArt({ text: "DEADLOCK 🔥", size: 64, ink: "#ffffff", outline: "#000000", stroke: 4, maxWidth: 900 }),
    /Zeichen im Titelfont fehlt: 🔥/
  );

  // Mit nativem Canvas2D (wie in Premiere CEP/Chromium) fällt textArt wie textBox auf Canvas zurück
  const prevDoc = global.document;
  const prevCanvas = global.HTMLCanvasElement;
  try {
    function FakeCanvas() {
      this.width = 0;
      this.height = 0;
    }
    FakeCanvas.prototype.getContext = function getContext() {
      return {
        canvas: this,
        font: "",
        fillStyle: "",
        textBaseline: "",
        clearRect() {},
        measureText(t) {
          return { width: Array.from(t).length * 28, actualBoundingBoxAscent: 48, actualBoundingBoxDescent: 12 };
        },
        fillText() {},
        getImageData: () => {
          const w = Math.max(1, this.width);
          const h = Math.max(1, this.height);
          const data = new Uint8ClampedArray(w * h * 4);
          const idx1 = (Math.floor(h / 2) * w + Math.min(10, w - 1)) * 4;
          const idx2 = (Math.floor(h / 2) * w + Math.max(0, w - 11)) * 4;
          data[idx1 + 3] = 255;
          data[idx2 + 3] = 255;
          return { data };
        },
      };
    };
    // Simuliert Chromium-native toString()-Signatur für canvas2d()
    FakeCanvas.prototype.getContext.toString = () => "function getContext() { [native code] }";
    global.HTMLCanvasElement = FakeCanvas;
    global.document = { createElement: () => new FakeCanvas() };

    const emojiArt = artwork.textArt({
      text: "DEADLOCK 🔥",
      size: 64,
      ink: "#ffffff",
      outline: "#000000",
      stroke: 4,
      maxWidth: 900,
    });
    assert.ok(emojiArt.w > 20 && emojiArt.h > 20 && emojiArt.bytes.length === 18 + 4 * emojiArt.w * emojiArt.h);
  } finally {
    global.document = prevDoc;
    global.HTMLCanvasElement = prevCanvas;
  }
});

test("Phase 3 (2.2): Preset-Lebenszyklus (Erstellen, Umbenennen, Export/Import, 0.1/0.2-Migration)", () => {
  const entries = [];
  const base = model.preset();
  const s1 = { ...base, camX: 55, camY: 25, hookText: "Mein Preset" };
  assert.equal(store.add(entries, "Deadlock Classic", s1), "Deadlock Classic");
  assert.throws(() => store.add(entries, "deadlock classic", s1), /Name bereits vergeben/);
  assert.equal(store.rename(entries, "Deadlock Classic", "Deadlock Ranked"), "Deadlock Ranked");
  assert.ok(store.find(entries, "Deadlock Ranked"));

  // Export/Import Roundtrip (pack/unpack)
  const exported = store.pack(entries[0].settings);
  const imported = store.unpack(exported);
  assert.equal(imported.camX, 55);
  assert.equal(imported.camY, 25);

  // Altes 0.1-Preset mit veraltetem/ungültigem Feldwert überlebt store.read()
  const prevStorage = global.localStorage;
  const mem = new Map();
  global.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  try {
    const legacy = {
      version: 1,
      last: { layout: base.layout, camX: 48, camY: 999999 }, // camY außerhalb der Grenzen
      entries: [{ name: "Alt 0.1", settings: { layout: base.layout, camX: 42, hookText: "Alt" } }],
      profiles: [],
    };
    global.localStorage.setItem("trippy.library.v1", JSON.stringify(legacy));
    const loaded = store.read();
    assert.equal(loaded.entries.length, 1);
    assert.equal(loaded.entries[0].name, "Alt 0.1");
    assert.equal(loaded.entries[0].settings.camX, 42);
    assert.ok(loaded.notice && /angepasst/.test(loaded.notice));
  } finally {
    global.localStorage = prevStorage;
  }
});

test("Phase 3 (2.8 & 3.4): Sound Library offline mit 44,1/48 kHz WAV, Dedupe und Offline-Fehlerbehandlung", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-qa-snd-"));
  try {
    const inbox = path.join(dir, "Eingang");
    fs.mkdirSync(inbox, { recursive: true });
    const wav44 = makeWav(44100, 1.0, 440);
    const wav48 = makeWav(48000, 0.5, 660);
    const past = new Date(Date.now() - 10000);
    for (const [name, data] of [["alpha_44k.wav", wav44], ["beta_48k.wav", wav48], ["alpha_copy.wav", wav44]]) {
      const f = path.join(inbox, name);
      fs.writeFileSync(f, data);
      fs.utimesSync(f, past, past);
    }
    // Remote-Exportliste -> muss offline einen sauberen Fehler melden, ohne lokale Sounds zu verlieren
    fs.writeFileSync(
      path.join(inbox, "sounds_offline.json"),
      JSON.stringify({
        format: "trippy-sounds",
        source: "myinstants",
        sounds: [{ id: "12345", name: "OfflineTest", mp3: "https://www.myinstants.com/media/sounds/test.mp3", categories: ["Viral"], rank: 1 }],
      })
    );

    const lib = soundLib.createLibrary(dir, {
      lists: [inbox],
      delay: 0,
      fetch: async () => { throw new Error("getaddrinfo ENOTFOUND www.myinstants.com"); },
    });
    const status = await lib.scan();
    assert.equal(status.unique, 2);
    assert.equal(status.added, 2);
    assert.equal(status.duplicates, 1);
    assert.ok(status.errors.some((e) => e.includes("OfflineTest") && e.includes("ENOTFOUND")));

    const catalog = JSON.parse(fs.readFileSync(path.join(dir, "Katalog.json"), "utf8"));
    assert.equal(catalog.length, 2);
    const durs = catalog.map((c) => c.duration).sort((a, b) => a - b);
    assert.ok(Math.abs(durs[0] - 0.5) < 0.02);
    assert.ok(Math.abs(durs[1] - 1.0) < 0.02);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Phase 3 (2.7): Assets-Tab meldet verständlichen Fehler ohne installierte Deadlock-Assets", async () => {
  const panel = path.resolve(__dirname, "../panel");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-qa-assets-"));
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), {
    url: "https://panel.invalid",
    runScripts: "outside-only",
  });
  const w = dom.window;
  try {
    w.cep_node = {
      require(name) {
        if (name === "os") return { ...os, homedir: () => home };
        return require(name);
      },
    };
    w.__adobe_cep__ = { evalScript(code, cb) { cb(JSON.stringify({ ok: true, value: null })); } };
    w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
    await new Promise((resolve) => w.addEventListener("load", resolve, { once: true }));
    w.document.getElementById("tabAssets").click();
    assert.match(w.document.getElementById("status").textContent, /catalog\.json|Katalog fehlt/i);
    assert.equal(w.document.getElementById("aCount").textContent, "Keine Treffer");
  } finally {
    w.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("Phase 3 (3.1–3.3): Studio-Pfade.ps1 unterstützt 8.3-Kurzpfade, Umlaute, Migration und Konfliktschutz", { skip: process.platform !== "win32" }, () => {
  const script = path.resolve(__dirname, "..", "Studio-Pfade.ps1");
  // Bewusst os.tmpdir() verwenden (enthält unter Windows ggf. 8.3-Kurzpfad wie DANIAL~1)
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-qa-paths-"));
  try {
    const runPs = (userProfile, appData, running=false) =>
      cp.spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
        "function Get-Process { if ($env:MOCK_RUNNING -eq 'yes') { 'Adobe Premiere Pro' } }; & $env:TEST_SCRIPT"], {
        env: { ...process.env, USERPROFILE: userProfile, APPDATA: appData,
          TRIPPY_DESKTOP: path.join(userProfile,"Desktop"), TRIPPY_DOWNLOADS: path.join(userProfile,"Downloads"),
          MOCK_RUNNING: running?"yes":"no", TEST_SCRIPT: script },
        encoding: "utf8",
      });

    // 1. Neuinstallation mit Umlauten, Leerzeichen und Sonderzeichen im Benutzernamen
    const u1 = path.join(tmpRoot, "Max Müller (Test)");
    const a1 = path.join(u1, "AppData", "Roaming");
    fs.mkdirSync(a1, { recursive: true });
    const blocked = runPs(u1, a1, true);
    assert.notEqual(blocked.status,0);
    assert.match(blocked.stderr,/Premiere zuerst schliessen/);
    assert.ok(!fs.existsSync(path.join(u1,"Desktop")));
    const r1 = runPs(u1, a1);
    assert.equal(r1.status, 0, r1.stderr || r1.stdout);
    const studio1 = path.join(u1, "Desktop", "TRIPPY STUDIO - Lokale Daten", "01 Studio");
    assert.ok(fs.existsSync(path.join(studio1, "Premiere-Panel")));
    assert.ok(fs.existsSync(path.join(studio1, "Presets")));
    assert.ok(fs.existsSync(path.join(studio1, "Short-Medien")));

    // 2. Wiederholte Installation derselben Version (Idempotenz)
    fs.writeFileSync(path.join(studio1, "Premiere-Panel", "TrippyStudio.id"), "ok");
    const r2 = runPs(u1, a1);
    assert.equal(r2.status, 0, r2.stderr || r2.stdout);

    // 3. Konfliktschutz: Beide Ordner vorhanden -> Abbruch ohne Zusammenlegen
    const u2 = path.join(tmpRoot, "Conflict");
    const a2 = path.join(u2, "AppData", "Roaming");
    const base2 = path.join(u2, "Desktop", "TRIPPY STUDIO - Lokale Daten");
    fs.mkdirSync(a2, { recursive: true });
    fs.mkdirSync(path.join(base2, "07 Meme Library"), { recursive: true });
    fs.mkdirSync(path.join(base2, "01 Studio", "07 Meme Library"), { recursive: true });
    fs.writeFileSync(path.join(base2, "07 Meme Library", "import.cjs"), "old");
    fs.writeFileSync(path.join(base2, "01 Studio", "07 Meme Library", "import.cjs"), "new");
    const r3 = runPs(u2, a2);
    assert.notEqual(r3.status, 0);
    assert.equal(fs.readFileSync(path.join(base2, "07 Meme Library", "import.cjs"), "utf8"), "old");
    assert.equal(fs.readFileSync(path.join(base2, "01 Studio", "07 Meme Library", "import.cjs"), "utf8"), "new");
  } finally {
    // Junctions sicher entfernen bevor tmpRoot gelöscht wird
    cp.spawnSync("powershell", [
      "-NoProfile",
      "-Command",
      `Get-ChildItem -LiteralPath '${tmpRoot.replace(/'/g, "''")}' -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint } | ForEach-Object { [IO.Directory]::Delete($_.FullName) }`,
    ]);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
