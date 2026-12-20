const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const panelDir = path.resolve(__dirname, "../panel");
const { liveSync } = require("../src/live-sync");

test("Phase 2: liveSync verwirft veraltete Antworten nach Sequenzwechsel (bind)", async () => {
  const reports = [];
  let resolveFirst;
  const apply = (settings, target) => new Promise(resolve => {
    if (target.seqId === "S1") resolveFirst = () => resolve("Alt S1");
    else resolve("Neu " + target.seqId);
  });
  const sync = liveSync(apply, (msg, err) => reports.push([msg, !!err]));
  sync.bind({ id: "P1", seqId: "S1" });
  sync.edit({ zoom: 120 });
  await new Promise(r => setTimeout(r, 80));
  assert.ok(resolveFirst, "erste Anfrage läuft");

  // Sequenz wechselt, während S1 noch im Host hängt
  sync.bind({ id: "P1", seqId: "S2" });
  resolveFirst();
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(reports, [], "veraltete S1-Antwort darf nach Sequenzwechsel nicht gemeldet werden");

  // Neue Änderung auf S2 wird normal ausgeführt
  sync.edit({ zoom: 140 });
  await sync.flush();
  assert.deepEqual(reports, [["Neu S2", false]]);
});

test("Phase 2: bridge.call bricht bei ausbleibender Host-Antwort per Timeout ab und ignoriert späte Callbacks", async t => {
  const dom = new JSDOM("<!doctype html><html><body><div id='hostTimes'></div></body></html>", { url: "https://panel.invalid" });
  const prevWin = global.window, prevDoc = global.document, prevSetTimeout = global.setTimeout;
  global.window = dom.window;
  global.document = dom.window.document;
  dom.window.cep_node = { require };
  let lateCb = null;
  dom.window.__adobe_cep__ = {
    evalScript(_code, cb) { lateCb = cb; }
  };
  // Verkürze nur den 25s-Host-Timeout für einen schnellen deterministischen Test
  global.setTimeout = (fn, ms, ...args) => prevSetTimeout(fn, ms >= 20000 ? 25 : ms, ...args);
  t.after(() => {
    global.setTimeout = prevSetTimeout;
    global.window = prevWin;
    global.document = prevDoc;
    dom.window.close();
    delete require.cache[require.resolve("../src/bridge.js")];
  });
  delete require.cache[require.resolve("../src/bridge.js")];
  const { call } = require("../src/bridge.js");

  await assert.rejects(() => call("playhead"), /Premiere antwortet nicht rechtzeitig \(playhead\)/);
  assert.ok(lateCb);
  // Später Callback nach Timeout darf keinen Fehler auslösen
  assert.doesNotThrow(() => lateCb(JSON.stringify({ ok: true, value: { playhead: 1 } })));
});

test("Phase 2: Schriften werden beim Panelstart nicht synchron gescannt, sondern erst bei Fokus geladen", async t => {
  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    url: "https://panel.invalid", runScripts: "outside-only"
  });
  const w = dom.window;
  t.after(() => w.close());
  let fontDirReads = 0;
  w.cep_node = {
    require(name) {
      if (name === "fs") {
        return new Proxy(fs, {
          get(target, prop) {
            if (prop === "readdirSync") {
              return (dir, ...rest) => {
                if (/Fonts$/i.test(String(dir))) fontDirReads++;
                return target.readdirSync(dir, ...rest);
              };
            }
            return target[prop];
          }
        });
      }
      return require(name);
    }
  };
  w.__adobe_cep__ = { evalScript(_code, cb) { cb(JSON.stringify({ ok: true, value: {} })); } };
  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));

  assert.equal(fontDirReads, 0, "Panelstart darf keinen synchronen Windows-Fonts-Scan auslösen");
  const select = w.document.querySelector("select.font-select");
  assert.ok(select);
  const beforeOptions = select.options.length;
  select.dispatchEvent(new w.Event("focus"));
  assert.ok(fontDirReads > 0, "Fokus auf Schriftauswahl lädt Systemschriften bei Bedarf");
  assert.ok(select.options.length >= beforeOptions);
});

test("Phase 2: Mehrfacher Tabwechsel liest unveränderte Bibliothekskataloge nicht erneut ein", async t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-tab-cache-"));
  const studio = path.join(home, "Desktop", "TRIPPY STUDIO - Lokale Daten", "01 Studio");
  const memeDir = path.join(studio, "07 Meme Library");
  const soundDir = path.join(studio, "09 Sound Library");
  const assetDir = path.join(studio, "08 Deadlock Essentials");
  fs.mkdirSync(path.join(memeDir, "Medien"), { recursive: true });
  fs.mkdirSync(path.join(soundDir, "Medien"), { recursive: true });
  fs.mkdirSync(path.join(assetDir, "Helden", "Haze", "Fähigkeiten"), { recursive: true });

  const shaM = "a".repeat(64), shaS = "b".repeat(64);
  fs.writeFileSync(path.join(memeDir, "Medien", shaM + ".png"), "x");
  fs.writeFileSync(path.join(memeDir, "Katalog.json"), JSON.stringify([{ sha256: shaM, file: "Medien/" + shaM + ".png", name: "M.png", sources: [{ channel: "Community - memes" }], tags: [] }]));
  fs.writeFileSync(path.join(soundDir, "Medien", shaS + ".mp3"), "x");
  fs.writeFileSync(path.join(soundDir, "Katalog.json"), JSON.stringify([{ sha256: shaS, file: "Medien/" + shaS + ".mp3", name: "S", duration: 1.2, categories: ["Viral"] }]));
  fs.writeFileSync(path.join(assetDir, "catalog.json"), JSON.stringify([{ hero: "Haze", id: "h1", name: "Bullet", source: "s1", group: "Fähigkeiten", width: 64, height: 64, file: "Helden/Haze/Fähigkeiten/x.png" }]));

  const dom = new JSDOM(fs.readFileSync(path.join(panelDir, "index.html"), "utf8"), {
    url: "https://panel.invalid", runScripts: "outside-only"
  });
  const w = dom.window;
  t.after(() => {
    w.close();
    fs.rmSync(home, { recursive: true, force: true });
  });

  const catalogReads = { meme: 0, sound: 0, asset: 0 };
  w.cep_node = {
    require(name) {
      if (name === "os") return { ...os, homedir: () => home };
      if (name === "fs") {
        return new Proxy(fs, {
          get(target, prop) {
            if (prop === "readFileSync") {
              return (p, ...rest) => {
                const s = String(p);
                if (s.endsWith("07 Meme Library\\Katalog.json") || s.endsWith("07 Meme Library/Katalog.json")) catalogReads.meme++;
                if (s.endsWith("09 Sound Library\\Katalog.json") || s.endsWith("09 Sound Library/Katalog.json")) catalogReads.sound++;
                if (s.endsWith("catalog.json")) catalogReads.asset++;
                return target.readFileSync(p, ...rest);
              };
            }
            return target[prop];
          }
        });
      }
      return require(name);
    }
  };
  let suspended = 0;
  w.AudioContext = class {
    constructor() { this.state = "running"; }
    suspend() { suspended++; this.state = "suspended"; return Promise.resolve(); }
    resume() { this.state = "running"; return Promise.resolve(); }
    decodeAudioData(_b, ok) { ok({ numberOfChannels: 1, sampleRate: 44100, getChannelData: () => new Float32Array(100) }); }
  };
  w.__adobe_cep__ = { evalScript(_c, cb) { cb(JSON.stringify({ ok: true, value: { projectId: "P", seqId: "S", isShort: true, playhead: 1, fps: 60, tracks: {} } })); } };

  w.eval(fs.readFileSync(path.join(panelDir, "panel.js"), "utf8"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  const by = id => w.document.getElementById(id);

  // 0.2.28: Sound anklicken (keine automatische Auswahl mehr), damit ein AudioContext entsteht.
  by("tabSounds").click();
  by("sList").children[0]?.click();
  // 4 komplette Durchläufe über alle 6 Tabs
  const tabs = ["tabMemes", "tabSounds", "tabAssets", "tabEffects", "tabPreferences", "tabShort"];
  for (let i = 0; i < 4; i++) {
    for (const id of tabs) by(id).click();
  }

  assert.equal(catalogReads.meme, 1, "Meme-Katalog nur einmal gelesen bei unveränderter Datei");
  assert.equal(catalogReads.sound, 1, "Sound-Katalog nur einmal gelesen bei unveränderter Datei");
  assert.equal(catalogReads.asset, 1, "Asset-Katalog nur einmal gelesen bei unveränderter Datei");
  assert.ok(suspended >= 1, "AudioContext wird beim Verlassen des Sound-Tabs pausiert");

  // Gegenprobe: Explizites „Neu laden“ / „↻ Aktualisieren“ liest den Katalog neu
  by("tabAssets").click();
  by("aReload").click();
  assert.equal(catalogReads.asset, 2, "Explizites Neu laden liest catalog.json erneut");
});
