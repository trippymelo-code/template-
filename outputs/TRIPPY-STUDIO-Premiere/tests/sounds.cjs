const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

// ---------- Hostbefehl sound (echtes host.jsx, Premiere nachgebildet) ----------
function list(key, items = []) { Object.defineProperty(items, key, { get() { return this.length; } }); return items; }
function host({ audioTracks = 3, existing = [], length = 1.332, rejectLevel = false } = {}) {
  const ctx = vm.createContext({ Folder: {}, File: function () { this.exists = true; }, Time: function () {} });
  const level = { displayName: "Level", v: Math.pow(10, -15 / 20), setValue(x) { if (!rejectLevel) this.v = x; }, getValue() { return this.v; } };
  const tracks = [];
  for (let i = 0; i < audioTracks; i++) tracks.push({ inserted: [], clips: list("numItems", []) });
  const clip = (start, end) => ({ nodeId: "a" + start, start: { seconds: start }, end: { seconds: end }, removed: false,
    components: list("numItems", [{ displayName: "Volume", matchName: "Volume", properties: list("numItems", [level]) }]) });
  if (tracks[2]) for (const [a, b] of existing) tracks[2].clips.push(clip(a, b));
  for (const track of tracks) {
    track.overwriteClip = (item, time) => {
      track.inserted.push(time.seconds);
      const c = clip(time.seconds, time.seconds + item.length);
      c.move = delta => { c.start.seconds+=delta.seconds; c.end.seconds+=delta.seconds; };
      c.remove = () => { c.removed = true; track.clips.splice(track.clips.indexOf(c), 1); };
      track.clips.push(c);
    };
  }
  const item = { length };
  const seq = { sequenceID: "S1", name: "SHORT_test", timebase: String(254016000000 / 60), audioTracks: list("numTracks", tracks), videoTracks: list("numTracks", []) };
  const p = { documentID: "P1", activeSequence: seq, imported: [],
    rootItem: { findItemsMatchingMediaPath: () => (p.imported.length ? [item] : []) },
    importFiles(files) { p.imported.push(...files); } };
  ctx.app = { project: p, enableQE() {} };
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/jsx/host.jsx"), "utf8"), ctx);
  const call = job => JSON.parse(vm.runInContext("TrippyStudioCEP.sound(\"P1\",\"S1\"," + JSON.stringify(job) + ")", ctx));
  return { call, tracks, level, p };
}
const job = { file: "C:/Sounds/Medien/abc.mp3", at: 2, duration: 1.332, gain: 0 };

test("Sound: wird am Abspielkopf auf A3 eingefügt, Lautstärke in dB", () => {
  const h = host({ existing: [[0, 1]] });
  const r = h.call({ ...job, gain: -6 });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(h.tracks[2].inserted, [2]);
  assert.equal(h.tracks[0].inserted.length + h.tracks[1].inserted.length, 0, "A1/A2 bleiben unberührt");
  assert.ok(Math.abs(h.level.v - Math.pow(10, -21 / 20)) < 1e-9);
  assert.equal(r.value.gain, -6);
  assert.equal(r.value.start, 2);
});

test("Sound: belegtes A3 meldet sich bei strictA3=true und weicht nicht auf andere Spuren aus", () => {
  const h = host({ audioTracks: 4, existing: [[2.5, 4]] });
  const r = h.call({ ...job, strictA3: true });
  assert.equal(r.ok, false);
  assert.match(r.error, /A3 ist hier schon belegt \(2\.50–4\.00 s\)/);
  assert.equal(h.tracks.reduce((n, t) => n + t.inserted.length, 0), 0);
  assert.equal(h.p.imported.length, 0, "nichts importiert");
});

test("Sound: fehlendes A3, ungültige Werte und abgelehnte Lautstärke", () => {
  assert.match(host({ audioTracks: 2 }).call(job).error, /nur 2 Tonspuren/);
  assert.match(host().call({ ...job, file: "C:/x.exe" }).error, /Ungültige Einfügewerte/);
  assert.match(host().call({ ...job, gain: 30 }).error, /Ungültige Einfügewerte/);
  const h = host({ rejectLevel: true });
  const r = h.call({ ...job, gain: 3 });
  assert.match(r.error, /Lautstärke/);
  assert.equal(h.tracks[2].clips.length, 0, "Clip wird zurückgenommen");
});

// ---------- Tab „Sounds“ im Panel ----------
test("Sounds-Tab: Katalog, Kategorien, Favorit, Vorhören und Einfügen auf A3", async t => {
  const panel = path.resolve(__dirname, "../panel");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-sounds-tab-"));
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), { runScripts: "outside-only", url: "https://panel.invalid" });
  const w = dom.window;
  t.after(() => { w.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const calls = [], spawns = [];
  let occupied = false;
  w.cep_node = { require(name) {
    if (name === "child_process") return { spawn(exe, args, opts) { spawns.push([exe, args, opts.cwd]); return { on() {}, unref() {} }; } };
    return require(name);
  } };
  const plays = [];
  w.HTMLMediaElement.prototype.play = function () { plays.push(this.src); return Promise.resolve(); };
  w.HTMLMediaElement.prototype.pause = function () {};
  w.__adobe_cep__ = { evalScript(code, cb) {
    calls.push(code);
    if (code.includes(".sound(")) {
      if (occupied) return cb(JSON.stringify({ ok: false, error: "A3 ist hier schon belegt (2.50–4.00 s)." }));
      return cb(JSON.stringify({ ok: true, value: { clipNodeId: "A1", start: 2, end: 3.33, gain: -6 } }));
    }
    cb(JSON.stringify({ ok: true, value: { projectId: "P1", seqId: "S1", isShort: true, playhead: 2 } }));
  } };
  const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64);
  fs.mkdirSync(path.join(dir, "Medien"));
  fs.writeFileSync(path.join(dir, "Medien", a + ".mp3"), "x");
  fs.writeFileSync(path.join(dir, "Medien", b + ".wav"), "x");
  fs.writeFileSync(path.join(dir, "import.cjs"), "");
  fs.writeFileSync(path.join(dir, "Katalog.json"), JSON.stringify([
    { sha256: a, file: "Medien/" + a + ".mp3", name: "VINE BOOM SOUND", duration: 1.332, categories: ["Sound Effects", "Viral"] },
    { sha256: b, file: "Medien/" + b + ".wav", name: "Mein Sound", duration: 75, categories: ["Eigene"] },
    { sha256: c, file: "Medien/" + c + ".mp3", name: "Fehlt auf der Platte", duration: 2, categories: ["Viral"] },
    { sha256: "zz", file: "../../evil.mp3", name: "Böse", duration: 1, categories: ["Viral"] }
  ]));
  w.localStorage.setItem("trippy.soundFolder", dir);
  const by = id => w.document.getElementById(id);
  const input = (id, value, type = "input") => { by(id).value = value; by(id).dispatchEvent(new w.Event(type)); };
  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, { once: true }));
  by("tabSounds").click();
  assert.equal(by("sounds").hidden, false);
  assert.equal(calls.length, 0, "kein Hostaufruf beim Öffnen");
  const names = () => Array.from(by("sList").querySelectorAll(".s-name"), n => n.textContent);
  assert.deepEqual(names(), ["VINE BOOM SOUND", "Mein Sound"]);
  assert.deepEqual(Array.from(by("sList").querySelectorAll("small"), n => n.textContent), ["1.3 s", "1:15"]);
  assert.match(by("sSync").textContent, /Import nicht gestartet/);
  Array.from(by("sQuick").children).find(x => x.textContent === "Eigene").click();
  assert.deepEqual(names(), ["Mein Sound"]);
  Array.from(by("sQuick").children).find(x => x.textContent === "Viral").click();
  assert.deepEqual(names(), ["VINE BOOM SOUND"]);
  // 0.2.28: keine automatische Auswahl mehr – wie im Panel erst anklicken.
  assert.equal(by("sInsert").hidden, true);
  by("sList").children[0].click();
  by("sStar").click();
  assert.deepEqual(names(), ["★ VINE BOOM SOUND"]);
  by("sList").querySelector(".s-play").click();
  assert.equal(plays.length, 1);
  assert.match(plays[0], /^file:.*aaaa.*\.mp3$/);
  assert.equal(by("sList").querySelector(".s-play").textContent, "■");
  input("sGainRange", "-6");
  assert.equal(by("sGain").value, "-6");
  // 0.2.28: Knopf steht unten im Tab, sobald ein Sound gewählt ist, und gibt nach dem Einfügen den Fokus ab
  // (sonst fügt jede Leertaste denselben Sound noch einmal ein).
  assert.equal(by("sInsert").hidden, false);
  assert.equal(by("sInsert").parentElement.id, "sounds");
  by("sInsert").focus();
  assert.equal(w.document.activeElement, by("sInsert"));
  by("sInsert").click();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.notEqual(w.document.activeElement, by("sInsert"));
  assert.match(calls.at(-1), /TrippyStudioCEP\.sound\("P1","S1",/);
  assert.match(calls.at(-1), /"at":2,"duration":1\.332,"gain":-6/);
  assert.match(by("status").textContent, /auf A3 eingefügt · 2\.00–3\.33 s · -6 dB/);
  input("sTrim","0.625");
  assert.equal(by("sDuration").value,"0.625");
  by("sInsert").click();
  await new Promise(resolve => setTimeout(resolve,30));
  assert.match(calls.at(-1), /"duration":0\.625,"gain":-6,"trim":true/);
  by("sFull").click();
  assert.equal(by("sDuration").value,"1.332");
  occupied = true;
  by("sInsert").click();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.match(by("status").textContent, /A3 ist hier schon belegt/);
  input("sGain", "99", "change");
  assert.match(by("status").textContent, /-60 bis \+15 dB/);
  by("sStartImport").click();
  assert.deepEqual(JSON.parse(JSON.stringify(spawns)), [["node", [path.join(dir, "import.cjs"), "--watch", "--duration", "90"], dir]]);
  assert.equal(JSON.parse(w.localStorage.getItem("trippy.sounds.v1"))[a].favorite, true);
});

// ---------- Wellenform und Pegel ----------
const wave = require("../src/waveform.js");
test("Wellenform: Spitze, Lautheit, Übersteuerung und Vorschlag", () => {
  const rate = 1000, quiet = new Float32Array(rate), hot = new Float32Array(rate);
  for (let i = 0; i < rate; i++) { quiet[i] = 0.1 * Math.sin(i / 5); hot[i] = Math.max(-1, Math.min(1, 3 * Math.sin(i / 5))); }
  const q = wave.analyze([quiet], rate, 50), h = wave.analyze([hot, quiet], rate, 50);
  assert.equal(q.peaks.length, 50);
  assert.equal(q.duration, 1);
  assert.ok(Math.abs(q.peakDb - -20) < 0.1);
  assert.equal(q.clippedShare, 0);
  assert.ok(h.clippedShare > 0.5, "hart begrenzte Datei");
  assert.equal(wave.verdict(h, 0).level, "zu laut");
  assert.equal(wave.verdict(q, 0).level, "ok");
  const g = wave.suggestGain(h);
  assert.ok(g <= -1 && g >= -48);
  assert.ok(h.rmsDb + g <= -19.5 && h.peakDb + g <= -1);
  assert.equal(wave.suggestGain(q), 0 - Math.min(0, 0) + Math.round(Math.min(-20 - q.rmsDb, -1 - q.peakDb) * 2) / 2);
  assert.match(wave.describe(h, 0).text, /^⚠ Zu laut \/ übersteuert · Spitze 0,0 dBFS/);
  assert.match(wave.describe(h, -12).text, /Spitze −12,0 dBFS/);
  const ops = [];
  const fake = { width: 100, height: 40, getContext: () => new Proxy({}, { get: (_, k) => (...a) => ops.push([k, ...a]), set: (_, k, v) => (ops.push(["set", k, v]), true) }) };
  assert.equal(wave.draw(fake, h, 0), true);
  assert.ok(ops.some(o => o[0] === "set" && o[1] === "fillStyle" && o[2] === "#ff3b3b"), "übersteuerte Balken rot");
  ops.length = 0;
  wave.draw(fake, h, -20);
  assert.ok(!ops.some(o => o[0] === "set" && o[2] === "#ff3b3b"), "nach -20 dB nicht mehr rot");
});

test("Sounds-Tab: Wellenform, Vorschlag und Dateien über den Explorer hinzufügen", async t => {
  const panel = path.resolve(__dirname, "../panel");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-sounds-wave-"));
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), { runScripts: "outside-only", url: "https://panel.invalid" });
  const w = dom.window;
  t.after(() => { w.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const spawns = [];
  w.cep_node = { require(name) {
    if (name === "child_process") return { spawn(exe, args) { spawns.push([exe, ...args]); return { on() {}, unref() {} }; } };
    return require(name);
  } };
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
  const hot = new Float32Array(4800).map((_, i) => Math.max(-1, Math.min(1, 4 * Math.sin(i / 7))));
  w.AudioContext = function () {};
  w.AudioContext.prototype.decodeAudioData = (bytes, ok) => { setTimeout(() => ok({ numberOfChannels: 1, sampleRate: 48000, getChannelData: () => hot }), 0); };
  w.__adobe_cep__ = { evalScript(code, cb) { cb(JSON.stringify({ ok: true, value: {} })); } };
  const a = "a".repeat(64);
  fs.mkdirSync(path.join(dir, "Medien"));
  fs.writeFileSync(path.join(dir, "Medien", a + ".mp3"), "x");
  fs.writeFileSync(path.join(dir, "import.cjs"), "");
  fs.writeFileSync(path.join(dir, "Katalog.json"), JSON.stringify([{ sha256: a, file: "Medien/" + a + ".mp3", name: "Earrape", duration: 0.1, categories: ["Viral"] }]));
  w.localStorage.setItem("trippy.soundFolder", dir);
  const by = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, { once: true }));
  by("tabSounds").click();
  by("sList").children[0].click();
  for (let i = 0; i < 50 && !/dBFS/.test(by("sLevel").textContent); i++) await new Promise(r => setTimeout(r, 10));
  assert.match(by("sLevel").textContent, /Zu laut/);
  assert.equal(by("sLevel").dataset.level, "zu laut");
  assert.equal(by("sSuggest").hidden, false);
  assert.match(by("sSuggest").textContent, /Vorschlag übernehmen: −?-?\d/);
  by("sSuggest").click();
  assert.ok(Number(by("sGain").value) <= -1, by("sGain").value);
  assert.doesNotMatch(by("sLevel").textContent, /Zu laut/);
  assert.equal(by("sSuggest").hidden, true);
  // Explorer-Auswahl: MP3 und Exporter-Liste landen in „Eingang“, fremdes JSON nicht
  const files = [
    new w.File(["ID3audio"], "Mein Boom.mp3", { type: "audio/mpeg" }),
    new w.File([JSON.stringify({ format: "trippy-sounds", sounds: [] })], "liste.json", { type: "application/json" }),
    new w.File(["{}"], "fremd.json", { type: "application/json" }),
    new w.File(["x"], "virus.exe")
  ];
  Object.defineProperty(by("sFiles"), "files", { value: files, configurable: true });
  by("sFiles").dispatchEvent(new w.Event("change"));
  for (let i = 0; i < 50 && !/übergeben/.test(by("status").textContent); i++) await new Promise(r => setTimeout(r, 10));
  assert.match(by("status").textContent, /1 Sounds und 1 Listen an den Import übergeben · 2 übersprungen/);
  const inbox = fs.readdirSync(path.join(dir, "Eingang")).sort();
  assert.equal(inbox.length, 2);
  assert.ok(inbox.includes("Mein Boom.mp3"));
  assert.ok(inbox.some(n => /^sounds_\d+_liste\.json$/.test(n)));
  assert.deepEqual(spawns.at(-1), ["node", path.join(dir, "import.cjs"), "--watch", "--duration", "90"], "Import wird gestartet, weil keiner läuft");
  by("sOpen").click();
  assert.deepEqual(spawns.at(-1), ["explorer.exe", dir]);
  const openedUrls = [];
  w.cep = { util: { openURLInDefaultBrowser: u => openedUrls.push(u) } };
  by("sMyinstants").click();
  assert.ok(
    openedUrls.includes("https://www.myinstants.com/de/index/de/") ||
    spawns.some(s => s.includes("https://www.myinstants.com/de/index/de/")),
    "Instant Buttons URL wird geöffnet"
  );
  assert.match(by("status").textContent, /Instant Buttons \(myinstants\)/);
});

test("A3 verwendet die echte Länge und schützt auch bei falschen Metadaten spätere Clips",()=>{
  const free=host({length:3});
  assert.equal(free.call(job).value.end,5);
  const h=host({existing:[[4,5]],length:3});
  const old=h.tracks[2].clips[0];
  assert.match(h.call({...job,strictA3:true}).error,/Platz/);
  assert.deepEqual(h.tracks[2].inserted,[5]);
  assert.deepEqual(h.tracks[2].clips,[old]);
  const result=h.call({...job,trim:true,duration:1});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.value.start,2);
  assert.equal(result.value.end,3);
  assert.equal(old.start.seconds,4);
});
