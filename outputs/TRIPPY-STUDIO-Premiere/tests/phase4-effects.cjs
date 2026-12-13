// Phase 4: Effekte-Tab (Ziel-Ebene, Gameplay bleibt gleich groß, Dreifach-Effekt, Presets, Verlauf-Löschen, Dauer nachträglich ändern).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const zoom = require("../src/core/zoom");

const clip = { start: 0, end: 15, inPoint: 0, duration: 15, nodeId: "c1" };

test("Dreifach-Effekt (flash-pulse): Stufen (2–6) und Timing (20–85 %) steuern die Keyframes", () => {
  const p5 = zoom.planZoom({ effectId: "flash-pulse", strength: 70, duration: 2.0, playhead: 1, clip, fps: 60, trackIndex: 11, steps: 5, duty: 40 });
  assert.equal(p5.steps, 5);
  assert.equal(p5.duty, 40);
  assert.equal(p5.keys.filter(k => k.value === 70).length, 5);
  assert.equal(p5.keys.at(-1).value, 0);
  assert.equal(p5.keys.at(-1).time, 2.0);
  // Höherer Impulsanteil verschiebt die fallende Flanke nach hinten
  const p80 = zoom.planZoom({ effectId: "flash-pulse", strength: 70, duration: 2.0, playhead: 1, clip, fps: 60, trackIndex: 11, steps: 2, duty: 80 });
  const p30 = zoom.planZoom({ effectId: "flash-pulse", strength: 70, duration: 2.0, playhead: 1, clip, fps: 60, trackIndex: 11, steps: 2, duty: 30 });
  assert.ok(p80.keys[2].time > p30.keys[2].time, "Größerer Impulsanteil hält Blitz länger");
});

test("Ease-Kurven (linear/smooth/bounce) und Shake-Frequenz in zoom.js", () => {
  const lin = zoom.planZoom({ effectId: "smooth-zoom", strength: 20, duration: 1.0, playhead: 2, clip, fps: 60, ease: "linear" });
  assert.ok(lin.keys.every(k => k.interp === "linear"));
  const bnc = zoom.planZoom({ effectId: "smooth-zoom", strength: 20, duration: 1.0, playhead: 2, clip, fps: 60, ease: "bounce" });
  assert.equal(bnc.keys.length, 6);
  assert.ok(bnc.keys[1].value > 120, "Bounce überschwingt den Zielwert");
  const slowShake = zoom.planZoom({ effectId: "shake", strength: 5, duration: 1.0, playhead: 2, clip, fps: 60, freq: 10 });
  const fastShake = zoom.planZoom({ effectId: "shake", strength: 5, duration: 1.0, playhead: 2, clip, fps: 60, freq: 36 });
  assert.ok(fastShake.keys.length > slowShake.keys.length * 2, "Höhere Shake-Frequenz erzeugt mehr Keyframes");
});

test("Effekt-Presets: Export und Import validieren Format und Werte", () => {
  const raw = zoom.exportEffectPreset("Mein Zoom", {
    "punch-in": { strength: 35, duration: 0.7 },
    "flash-pulse": { strength: 80, duration: 1.2, steps: 4, duty: 65 }
  }, { target: "face", keepGameplay: true, anchor: "facecam" });
  const parsed = zoom.parseEffectPreset(raw);
  assert.equal(parsed.name, "Mein Zoom");
  assert.equal(parsed.values["punch-in"].strength, 35);
  assert.equal(parsed.values["flash-pulse"].steps, 4);
  assert.equal(parsed.target.keepGameplay, true);
  assert.throws(() => zoom.parseEffectPreset("{}"), /Ungültiges Effekt-Preset-Format/);
  assert.throws(() => zoom.parseEffectPreset("kaputt"), /beschädigt/);
});

test("Tab Effekte (jsdom): Ziel-Ebene, Gameplay bleibt gleich groß, Presets, Einzel-Löschen und Dauer nachträglich ändern", async t => {
  const panel = path.resolve(__dirname, "../panel");
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), { runScripts: "outside-only", url: "https://panel.invalid" });
  const w = dom.window;
  t.after(() => w.close());

  const calls = [];
  let playheadSec = 2.0;
  w.cep_node = { require };
  w.__adobe_cep__ = {
    evalScript(code, cb) {
      calls.push(code);
      if (code.includes(".playhead(")) {
        return cb(JSON.stringify({
          ok: true,
          value: {
            projectId: "P1", seqId: "S1", seqName: "SHORT_p4", isShort: true,
            playhead: playheadSec, fps: 60, frameWidth: 1080, frameHeight: 1920,
            tracks: {
              1: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "face1", start: 0, end: 20, inPoint: 0, duration: 20 } },
              3: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "item1", start: 0, end: 20, inPoint: 0, duration: 20 } },
              5: { exists: true, locked: false, clipCount: 1, clip: { nodeId: "game1", start: 0, end: 20, inPoint: 0, duration: 20 } },
              11: { exists: true, locked: false, clipCount: 0, clip: null }
            }
          }
        }));
      }
      if (code.includes(".zoom(")) return cb(JSON.stringify({ ok: true, value: { clipNodeId: "zclip", note: "" } }));
      if (code.includes(".unzoom(")) return cb(JSON.stringify({ ok: true, value: { cleared: true, remaining: 0, note: "" } }));
      return cb(JSON.stringify({ ok: true, value: {} }));
    }
  };

  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, { once: true }));
  const by = id => w.document.getElementById(id);
  by("tabEffects").click();
  await new Promise(r => setTimeout(r, 30));

  // 1) Ziel-Ebene = "all" + "Gameplay bleibt gleich groß" -> nur Facecam (V2) und Overlay (V4), NICHT Gameplay (V6)!
  by("effectTarget").value = "all";
  by("effectTarget").dispatchEvent(new w.Event("change"));
  by("effectKeepGameplay").checked = true;
  by("effectKeepGameplay").dispatchEvent(new w.Event("change"));

  const popBtn = w.document.querySelector('[data-apply-effect="pop"]');
  popBtn.click();
  await new Promise(r => setTimeout(r, 40));

  const zoomCalls = calls.filter(c => c.includes(".zoom("));
  assert.equal(zoomCalls.length, 2, "Pop auf Kamera (V2) und Overlay (V4), nicht Gameplay (V6)");
  assert.ok(zoomCalls.some(c => c.includes('"trackIndex":1')), "Facecam V2 getroffen");
  assert.ok(zoomCalls.some(c => c.includes('"trackIndex":3')), "Overlay V4 getroffen");
  assert.ok(!zoomCalls.some(c => c.includes('"trackIndex":5')), "Gameplay V6 blieb unverändert");

  // 2) Verlauf hat zwei Einträge mit individuellem Lösch-Button und Dauer-Regler
  const items = () => Array.from(by("zoomList").querySelectorAll("li.zoom-item"));
  assert.equal(items().length, 2);

  // Nachträgliche Dauer-Änderung am ersten Eintrag
  const firstId = items()[0].dataset.recordId;
  const durInput = w.document.querySelector(`[data-edit-dur="${firstId}"]`);
  durInput.value = "0.8";
  durInput.dispatchEvent(new w.Event("input"));
  w.document.querySelector(`[data-apply-dur="${firstId}"]`).click();
  await new Promise(r => setTimeout(r, 40));
  assert.match(by("status").textContent, /Dauer geändert.*0,80 s/);
  assert.ok(calls.some(c => c.includes(".unzoom(")), "Alter Effekt wurde vor Neusetzen entfernt");

  // Individuelles Löschen des zweiten Eintrags (nicht nur des letzten!)
  const secondId = items()[1].dataset.recordId;
  w.document.querySelector(`[data-delete-effect="${secondId}"]`).click();
  await new Promise(r => setTimeout(r, 40));
  assert.equal(items().length, 1);
  assert.equal(items()[0].dataset.recordId, firstId);

  // 3) Effekt-Preset speichern, Werte verstellen, Preset laden
  by("effectPresetName").value = "Action";
  by("effectPresetSave").click();
  await new Promise(r => setTimeout(r, 20));
  assert.match(by("status").textContent, /Effekt-Preset „Action“ gespeichert/);
  by("effectKeepGameplay").checked = false;
  by("effectKeepGameplay").dispatchEvent(new w.Event("change"));
  by("effectPresetLoad").click();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(by("effectKeepGameplay").checked, true, "Preset hat Option wiederhergestellt");
});
