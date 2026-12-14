// 0.2.25: Reaction Zoom gehört zur Facecam. Eine gespeicherte Ziel-Ebene (z. B. „Gameplay“)
// darf ihn nicht auf das Gameplay umlenken (Live-Befund 15.12.2026).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

async function openEffects(t, faceClip) {
  const panel = path.resolve(__dirname, "../panel");
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), { runScripts: "outside-only", url: "https://panel.invalid" });
  const w = dom.window;
  t.after(() => w.close());
  const calls = [];
  const clip = (nodeId) => ({ nodeId, start: 0, end: 20, inPoint: 0, duration: 20 });
  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      calls.push(code);
      if (code.includes(".playhead(")) {
        return cb(JSON.stringify({ ok: true, value: {
          projectId: "P1", seqId: "S1", seqName: "SHORT_r", isShort: true,
          playhead: 2, fps: 60, frameWidth: 1080, frameHeight: 1920,
          tracks: {
            1: faceClip ? { exists: true, locked: false, clipCount: 1, clip: clip("face1") } : { exists: true, locked: false, clipCount: 0, clip: null },
            5: { exists: true, locked: false, clipCount: 1, clip: clip("game1") },
            11: { exists: true, locked: false, clipCount: 0, clip: null },
          },
        } }));
      }
      if (code.includes(".zoom(")) return cb(JSON.stringify({ ok: true, value: { clipNodeId: "z", note: "" } }));
      return cb(JSON.stringify({ ok: true, value: {} }));
    },
  };
  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise((r) => w.addEventListener("load", r, { once: true }));
  const by = (id) => w.document.getElementById(id);
  by("tabEffects").click();
  await new Promise((r) => setTimeout(r, 30));
  by("effectTarget").value = "game";
  by("effectTarget").dispatchEvent(new w.Event("change"));
  const btn = w.document.querySelector('[data-apply-effect="reaction-zoom"]');
  btn.click();
  const confirm = Array.from(btn.closest(".zoom-card, article, section").querySelectorAll("button")).find((b) => b.textContent === "Zoom einfügen");
  confirm.click();
  await new Promise((r) => setTimeout(r, 40));
  return { calls: calls.filter((c) => c.includes(".zoom(")), status: by("status").textContent };
}

test("Reaction Zoom trifft die Facecam (V2), auch wenn Ziel-Ebene = Gameplay gespeichert ist", async (t) => {
  const { calls } = await openEffects(t, true);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes('"trackIndex":1'), "Facecam V2 getroffen");
  assert.ok(!calls[0].includes('"trackIndex":5'), "Gameplay V6 nicht getroffen");
});

test("Reaction Zoom ohne Facecam-Clip meldet das verständlich statt das Gameplay zu zoomen", async (t) => {
  const { calls, status } = await openEffects(t, false);
  assert.equal(calls.length, 0);
  assert.match(status, /Facecam/);
});
