const test = require("node:test");
const assert = require("node:assert/strict");
const { liveSync } = require("../src/live-sync");

test("Bei langsamem Host folgt nur der neueste Wert dem laufenden Auftrag", async () => {
  const values = [], messages = [];
  let finish;
  const sync = liveSync(value => {
    values.push(value);
    return new Promise(resolve => { finish = resolve; });
  }, message => messages.push(message));
  sync.edit(100);
  await sync.flush();
  assert.deepEqual(values, []);
  sync.bind({ id: "A", seqId: "Short" });
  sync.edit(90);
  const done = sync.flush();
  sync.edit(80);
  sync.edit(70);
  assert.deepEqual(values, [90]);
  finish("90");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(values, [90, 70]);
  finish("70");
  await done;
  assert.deepEqual(messages, ["70"]);
});

test("Ohne verbundenen Short erscheint genau ein Hinweis", async () => {
  let hints = 0, applied = 0;
  const sync = liveSync(async () => { applied++; return "ok"; }, () => {}, () => hints++);
  sync.edit(1); sync.edit(2); sync.edit(3);
  await sync.flush();
  assert.equal(hints, 1);
  assert.equal(applied, 0);
  assert.equal(sync.bound, false);
  sync.bind({ id: "A", seqId: "S" });
  assert.equal(sync.bound, true);
  sync.edit(4);
  await sync.flush();
  assert.equal(applied, 1);
  sync.bind(null);
  sync.edit(5);
  assert.equal(hints, 2);
});

test("0.2.25: Mit interval kommen beim Ziehen gleichmäßige Aufrufe mit Pause für Premiere", async () => {
  const starts = [], values = [];
  const sync = liveSync(async (v) => { starts.push(Date.now()); values.push(v); await new Promise(r => setTimeout(r, 30)); return "ok"; }, () => {}, () => {}, { interval: 150 });
  sync.bind({ id: "A" });
  // Regler wird 600 ms lang alle 15 ms bewegt.
  for (let i = 1; i <= 40; i++) { sync.edit(i); await new Promise(r => setTimeout(r, 15)); }
  await sync.flush();
  assert.ok(starts.length >= 3, "Auch während des Ziehens laufen Aufrufe (" + starts.length + ")");
  assert.ok(starts.length <= 6, "Nicht im Dauerfeuer (" + starts.length + ")");
  for (let i = 1; i < starts.length - 1; i++) assert.ok(starts[i] - starts[i - 1] >= 170, "Abstand " + (starts[i] - starts[i - 1]) + " ms");
  assert.equal(values.at(-1), 40, "Der letzte Wert kommt immer an");
});
