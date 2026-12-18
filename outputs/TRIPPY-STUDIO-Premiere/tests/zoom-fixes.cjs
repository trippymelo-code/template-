// 0.2.2: Tests für die Fixes in src/core/zoom.js:
// Fehler B (checkOverlap: aneinandergrenzende Effekte) und Fehler J (Dauer-Fehlermeldung mit echten Grenzen).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const zoom = require("../src/core/zoom");

const existing = [
  {
    id: "z1",
    label: "Smooth Zoom",
    trackIndex: 2,
    param: "scale",
    timelineStart: 1,
    timelineEnd: 2,
  },
];

test("checkOverlap: aneinander anschliessender Effekt 2..3 nach 1..2 ist erlaubt", () => {
  assert.equal(zoom.checkOverlap(existing, 2, 3, 2, "scale"), null);
});

test("checkOverlap: winzige Rundungsüberlappung ab 1.9995 ist erlaubt", () => {
  assert.equal(zoom.checkOverlap(existing, 1.9995, 3, 2, "scale"), null);
});

test("checkOverlap: echte Überlappungen werden gemeldet", () => {
  assert.equal(zoom.checkOverlap(existing, 1.5, 2.5, 2, "scale"), existing[0]);
  assert.equal(zoom.checkOverlap(existing, 0.5, 1.2, 2, "scale"), existing[0]);
  assert.equal(zoom.checkOverlap(existing, 1.2, 1.8, 2, "scale"), existing[0]);
});

test("checkOverlap: andere Spur oder anderer param bleibt frei", () => {
  assert.equal(zoom.checkOverlap(existing, 1.5, 2.5, 3, "scale"), null);
  assert.equal(zoom.checkOverlap(existing, 1.5, 2.5, 2, "opacity"), null);
});

test("validateParams: Pop-Dauer meldet die echten Grenzen 0,15 s und 1,5 s", () => {
  assert.throws(() => zoom.validateParams("pop", 12, 0.1), (err) => {
    assert.match(err.message, /0,15 s/);
    assert.match(err.message, /1,5 s/);
    return true;
  });
});

test("validateParams: Punch-In-Dauer meldet weiterhin 0,1 s und 5,0 s", () => {
  assert.throws(() => zoom.validateParams("punch-in", 20, 9), (err) => {
    assert.match(err.message, /0,1 s/);
    assert.match(err.message, /5,0 s/);
    return true;
  });
});

test("keepKeysFor: andere Spur, anderer param, param \"time\" und der eigene Eintrag werden ignoriert", () => {
  const items = [
    { id: "a", trackIndex: 2, param: "scale", keys: [1, { time: 2 }] },
    { id: "b", trackIndex: 2, param: "scale", keys: [{ time: 3 }, 4] },
    { id: "c", trackIndex: 3, param: "scale", keys: [9] },
    { id: "d", trackIndex: 2, param: "position", keys: [8] },
    { id: "e", trackIndex: 2, param: "time", keys: [7] },
    { id: "f", trackIndex: 2, param: "scale", keys: ["x", null, 5] },
  ];
  assert.deepEqual(zoom.keepKeysFor(items, items[0]), [3, 4, 5]);
  assert.deepEqual(zoom.keepKeysFor(items, items[1]), [1, 2, 5]);
  // Plan ohne id: alle passenden Einträge zählen mit.
  assert.deepEqual(zoom.keepKeysFor(items, { trackIndex: 2, param: "scale" }), [1, 2, 3, 4, 5]);
  assert.deepEqual(zoom.keepKeysFor([], items[0]), []);
});
