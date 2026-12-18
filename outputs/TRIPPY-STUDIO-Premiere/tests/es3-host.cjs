// Premiere führt host.jsx als ExtendScript (ES3) aus. Node akzeptiert mehr als ES3:
// Ein unmaskiertes "/" in einer Regex-Zeichenklasse lässt Premiere die ganze Datei verwerfen
// ("Premiere konnte das Hostskript nicht ausführen", 0.2.28 vor dem Fix).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

test("host.jsx: keine Regex-Zeichenklasse mit unmaskiertem / (ES3)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "panel", "jsx", "host.jsx"), "utf8");
  const found = [];
  src.split("\n").forEach((line, i) => {
    const re = /\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^\/\\\n\[])+)\/[gimy]*/g;
    let m;
    while ((m = re.exec(line))) {
      for (const cls of m[1].match(/\[(?:\\.|[^\]\\])*\]/g) || []) {
        if (/(^|[^\\])(\\\\)*\//.test(cls.slice(1, -1))) found.push(i + 1 + ": " + cls);
      }
    }
  });
  assert.deepStrictEqual(found, []);
});
