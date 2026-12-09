const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
test("Release-Panel initialisiert, wechselt Layout und zeigt fehlenden Clip an", async () => {
  const dom = new JSDOM(
    fs.readFileSync(path.join(root, "index.html"), "utf8"),
    { url: "https://test.invalid/", runScripts: "outside-only" },
  );
  try {
    const w = dom.window;
    w.require = (id) =>
      id === "uxp"
        ? { entrypoints: { setup() {} }, storage: { localFileSystem: {} } }
        : { Project: { getActiveProject: async () => null } };
    w.eval(fs.readFileSync(path.join(root, "panel.js"), "utf8"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    const doc = w.document;
    assert.equal(doc.querySelectorAll("#templates button").length, 4);
    assert.match(doc.getElementById("screen").textContent, /Facecam/);
    doc.querySelectorAll("#templates button")[1].click();
    await Promise.resolve();
    assert.doesNotMatch(doc.getElementById("screen").textContent, /Facecam/);
    assert.equal(
      JSON.parse(w.localStorage.getItem("trippy.library.v1")).last.layout,
      "Gameplay Only",
    );
    doc.getElementById("generate").click();
    await new Promise((r) => setImmediate(r));
    assert.match(
      doc.getElementById("status").textContent,
      /Quellclip übernehmen/,
    );
  } finally {
    dom.window.close();
  }
});
