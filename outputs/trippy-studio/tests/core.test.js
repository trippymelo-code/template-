const test = require("node:test");
const assert = require("node:assert/strict");
const { preset, layout, validate, pack, unpack } = require("../src/model");
const { plan, xml, url, rate } = require("../src/timeline");
const { textArt, frameArt } = require("../src/artwork");
const store = require("../src/store");
const source = {
  name: "Vin & Lash.mp4",
  path: "C:\\Medien\\Vin & Lash.mp4",
  w: 1920,
  h: 1080,
  fps: 30,
  start: 2,
  end: 6,
  duration: 20,
  channels: 2,
};
const approx = (a, b) => assert.ok(Math.abs(a - b) < 0.00001);
test("Vier Templates und versionierter JSON-Roundtrip", () => {
  for (const name of ["Classic", "Gameplay Only", "Reaction", "Montage"]) {
    const s = preset(name);
    assert.deepEqual(unpack(pack(s)), s);
  }
  assert.equal(preset().zoom, 120);
  assert.equal(preset().blur, 45);
  assert.equal(preset().camSize, 68);
  assert.equal(preset("Gameplay Only").cam, false);
  assert.equal(preset("Montage").brand, true);
  assert.ok(preset("Reaction").camSize > preset().camSize);
});
test("Ungültige Ausschnitte, Zahlen, Farben und Formate abweisen", () => {
  for (const patch of [
    { cw: 1 },
    { left: 60, right: 40 },
    { zoom: NaN },
    { width: 720 },
    { fps: "120" },
    { ink: "purple" },
    { cam: "yes" },
    { layout: "fehlend" },
    { layout: undefined },
  ])
    assert.throws(() => validate({ ...preset(), ...patch }));
  assert.throws(() => unpack('{"version":2}'));
  assert.throws(() => unpack("broken"));
});
test("1080p, 1440p und 4K liefern identische normierte Zielbereiche", () => {
  for (const width of [1920, 2560, 3840])
    for (const out of [1080, 1440, 2160]) {
      const c = { ...source, w: width, h: (width * 9) / 16 },
        s = { ...preset(), width: out },
        g = layout(s, c);
      approx(g.W / g.H, 9 / 16);
      approx(g.game.w / g.W, 1.2);
      approx(g.face.w / g.W, 0.68);
      approx(g.game.scale, (1.2 * out) / width);
      approx(g.back.h, g.H);
      const [x, y, w, h] = g.face.rect;
      approx(
        g.face.position[0] + ((x + w / 2 - 0.5) * c.w * g.face.scale) / g.W,
        s.camX / 100,
      );
      approx(
        g.face.position[1] + ((y + h / 2 - 0.5) * c.h * g.face.scale) / g.H,
        s.camY / 100,
      );
    }
});
test("Asymmetrischer Gameplay-Crop und freies Höhenverhältnis", () => {
  const g = layout(
    { ...preset(), left: 25, top: 10, lockAspect: false, stretch: 180 },
    source,
  );
  approx(g.game.w, 1296);
  approx(g.game.h, 1080 * 0.9 * 1.8 * g.game.scale);
  assert.ok(g.game.position[0] < g.game.x);
  assert.ok(g.game.position[1] < g.game.y);
});
test("Quadratische Facecam und unabhängige Quelldatei", () => {
  const cam = { ...source, w: 720, h: 1280 };
  const g = layout(
    { ...preset(), camSource: "Separater Clip", camRatio: "1:1" },
    source,
    cam,
  );
  approx(g.face.w, g.face.h);
  approx(g.game.w, 1296);
});
test("Fehlender Clip, ungültiges Zeitintervall und zu kurze Facecam", () => {
  assert.throws(() => plan(preset(), null));
  assert.throws(() => plan(preset(), { ...source, end: 2 }));
  const s = { ...preset(), camSource: "Separater Clip" };
  assert.throws(() => plan(s, source));
  assert.throws(() => plan(s, source, { ...source, end: 2.1 }));
});
test("Getrennte Ebenen und genau ein Audio-Clip für einen Stereo-Mix", () => {
  const original = JSON.stringify(source);
  const p = plan(preset(), source);
  assert.equal(p.frames, 240);
  assert.equal(p.tracks.length, 6);
  assert.equal(p.tracks[3].frames, 180);
  assert.equal(p.audio.filter(Boolean).length, 1);
  assert.equal(p.tracks[2].key, "Facecam");
  p.assets.forEach((a) => (a.c.path = "C:\\Short\\" + a.c.name));
  const result = xml("A & B", p);
  assert.equal((result.match(/<sourcetrack>/g) || []).length, 1);
  assert.match(result, /<in>60<\/in><out>180<\/out>/);
  assert.match(result, /<name>A &amp; B<\/name>/);
  assert.equal(JSON.stringify(source), original);
});
test("Audio stumm, separate Quelle A2 und Schutz vor Doppelbelegung", () => {
  const s = { ...preset(), title: false };
  assert.throws(() => plan(s, source, null, source));
  const p = plan({ ...s, audio: "Stumm" }, source, null, {
    ...source,
    path: "D:\\Mic.wav",
    w: 0,
    h: 0,
  });
  assert.equal(p.audio[0], undefined);
  assert.equal(p.audio[1].key, "Zusatzton");
  assert.equal(plan(s, { ...source, channels: 0 }).audio.length, 0);
  assert.throws(() => plan(s, { ...source, channels: 6 }));
});
test("Bildraten, URL-Encoding und NTSC", () => {
  assert.match(rate(60000 / 1001), /<timebase>60<\/timebase><ntsc>TRUE/);
  assert.match(rate(60), /<ntsc>FALSE/);
  assert.throws(() => rate(27.5));
  assert.equal(
    url("C:\\Ü (1)\\a#b.mp4"),
    "file://localhost/C:/%C3%9C%20(1)/a%23b.mp4",
  );
  assert.equal(
    url("\\\\studio\\data\\a b.mov"),
    "file://studio/data/a%20b.mov",
  );
  assert.throws(() => url("a.mov"));
});
test("Titelgrafik, transparente Pixel und Rahmen", () => {
  const a = textArt("Ärger #1", 60, "#FFFFFF", "#000000", 3, null, 500);
  assert.ok(a.w <= 500 && a.h > 20);
  assert.equal(a.bytes.length, 18 + a.w * a.h * 4);
  const alpha = a.bytes.filter((_, i) => i >= 18 && (i - 18) % 4 === 3);
  assert.ok(alpha.includes(0) && alpha.includes(255));
  const border = frameArt(8, 8, 2, "#FF0000");
  assert.equal(border.bytes[21], 255);
  assert.equal(border.bytes[21 + 4 * (3 + 3 * 8)], 0);
  assert.throws(() => textArt("🎮", 60, "#ffffff", "#000000", 2, null, 500));
});
test("Presetverwaltung und Persistenz über erneutes Lesen", () => {
  const data = new Map();
  global.localStorage = {
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
  };
  const db = store.read();
  store.add(db.entries, "Stream", preset());
  assert.throws(() => store.add(db.entries, "stream", preset()));
  store.add(db.entries, "Kopie", db.entries[0].settings);
  store.rename(db.entries, "Kopie", "Montag");
  db.entries[1].settings.zoom = 145;
  assert.equal(db.entries[0].settings.zoom, 120);
  db.last = preset("Reaction");
  db.entries.splice(0, 1);
  store.persist(db);
  assert.deepEqual(store.read(), db);
});
test("Kurzer Hook wird am Gameplay-Ende begrenzt", () => {
  const p = plan(preset(), { ...source, end: 2.2 });
  assert.equal(p.frames, 12);
  assert.equal(p.tracks[3].frames, 12);
});
