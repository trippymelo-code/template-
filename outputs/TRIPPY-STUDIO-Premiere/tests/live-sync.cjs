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
