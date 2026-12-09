const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { preset } = require("../src/model");
const { plan, xml } = require("../src/timeline");
const src = {
  name: "1 < 2.mp4",
  path: "D:\\OBS\\1 & 2.mp4",
  w: 3840,
  h: 2160,
  channels: 2,
  start: 4,
  end: 7,
  duration: 25,
  fps: 60000 / 1001,
};
test("Eingelesenes XML enthält gültige Medienreferenzen, Spuren und Zeitbereiche", () => {
  for (const layout of ["Classic", "Gameplay Only", "Reaction", "Montage"]) {
    const p = plan(
      { ...preset(layout), fps: "Auto", width: 2160, border: 5 },
      src,
    );
    for (const a of p.assets) a.c.path = "C:\\Assets\\" + a.c.name;
    const dom = new JSDOM(xml("SHORT_<Vin>_001", p), {
      contentType: "text/xml",
    });
    try {
      const doc = dom.window.document;
      assert.equal(
        doc.querySelector("sequence > name").textContent,
        "SHORT_<Vin>_001",
      );
      assert.equal(
        doc.querySelector("sequence > rate > ntsc").textContent,
        "TRUE",
      );
      const video = doc.querySelector("sequence > media > video");
      assert.equal(video.querySelector("format width").textContent, "2160");
      assert.equal(video.querySelector("format height").textContent, "3840");
      assert.equal(video.querySelectorAll("track").length, p.tracks.length);
      const aud = doc.querySelector("sequence > media > audio");
      assert.equal(aud.querySelectorAll("track").length, 3);
      assert.equal(aud.querySelectorAll("clipitem").length, 1);
      const paths = new Map();
      for (const f of doc.querySelectorAll("file")) {
        if (f.querySelector("pathurl"))
          paths.set(f.id, f.querySelector("pathurl").textContent);
        assert.ok(paths.has(f.id));
      }
      for (const [i, t] of Array.from(
        video.querySelectorAll("track"),
      ).entries()) {
        const item = t.querySelector("clipitem");
        assert.equal(Boolean(item), Boolean(p.tracks[i]));
        if (item)
          assert.equal(
            Number(item.querySelector("end").textContent),
            p.tracks[i].frames,
          );
      }
    } finally {
      dom.window.close();
    }
  }
});
