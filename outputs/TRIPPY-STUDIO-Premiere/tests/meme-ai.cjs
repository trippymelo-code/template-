// 0.2.26: KI-Tags und ähnliche Memes (Ollama gemockt über einen lokalen HTTP-Server).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { JSDOM } = require("jsdom");
const ai = require("../src/meme-ai");
const heroFile = require("../src/assets/deadlock-heroes.json");

test("Heldenliste: 44 eindeutige Namen, Aliase zeigen auf echte Helden", () => {
  assert.equal(heroFile.helden.length, 44);
  assert.equal(new Set(heroFile.helden.map(h => h.toLowerCase())).size, 44);
  for (const target of Object.values(heroFile.aliase)) assert.ok(heroFile.helden.includes(target), target);
  const prompt = ai.tagPrompt();
  for (const hero of heroFile.helden) assert.ok(prompt.includes(hero), hero);
  assert.match(prompt, /Nichts raten/);
});

test("dHash, Hamming-Abstand und ähnliche Paare", () => {
  const up = Array.from({ length: 72 }, (_, i) => i % 9);
  const down = up.map(v => 8 - v);
  assert.equal(ai.dhash(up), "ffffffffffffffff");
  assert.equal(ai.dhash(down), "0000000000000000");
  assert.equal(ai.hamming("ffffffffffffffff", "0000000000000000"), 64);
  assert.equal(ai.hamming("ffffffffffffffff", "fffffffffffffff0"), 4);
  assert.throws(() => ai.dhash([1, 2, 3]));
  const pairs = ai.similarPairs([
    { id: "a", hash: "ffffffffffffffff" }, { id: "b", hash: "fffffffffffffff0" },
    { id: "c", hash: "0000000000000000" }, { id: "d", hash: "kaputt" },
  ]);
  assert.deepEqual(pairs, [{ a: "a", b: "b", distance: 4 }]);
  assert.equal(ai.pairKey("b", "a"), ai.pairKey("a", "b"));
});

test("KI-Antworten: nur Helden aus der Liste, Tags zusammenführen, Urteil", () => {
  const answer = ai.cleanTagAnswer("```json\n" + JSON.stringify({
    template: "Drake Hotline Bling", inhalt: "Lash springt  über   alle", stimmung: "lustig",
    helden: ["lash", "Mario", "The Doorman", "Geist", "Lash"], tags: ["Sprung", "lustig", "Clutch, Play"],
  }) + "\n```");
  assert.deepEqual(answer.heroes, ["Lash", "Doorman", "Lady Geist"]);
  assert.deepEqual(answer.tags, ["Lash", "Doorman", "Lady Geist", "Drake Hotline Bling", "lustig", "Sprung", "Clutch Play"]);
  assert.equal(answer.text, "Lash springt über alle");
  assert.throws(() => ai.cleanTagAnswer("keine Ahnung"), /JSON/);
  assert.equal(ai.mergeTags("Clutch, lash", ["Lash", "Haze"]), "Clutch, lash, Haze");
  assert.deepEqual(ai.parseVerdict('{"urteil":"GLEICH","grund":"nur kleiner"}'), { verdict: "gleich", reason: "nur kleiner" });
  assert.equal(ai.parseVerdict('{"urteil":"vielleicht"}').verdict, "unklar");
  assert.equal(ai.parseVerdict("Unsinn").verdict, "unklar");
  assert.throws(() => ai.createClient({ url: "http://example.com:11434", http }), /nur lokal/);
});

// --- Panel im jsdom --------------------------------------------------------------
const PATTERNS = {
  // Inhalt der Testdatei → Helligkeitsverlauf und Bildgröße
  WIDE: { up: true, w: 1080, h: 1080 },
  SMALL: { up: true, w: 540, h: 540, noise: true },
  OTHER: { up: false, w: 800, h: 600 },
  LASH: { checker: true, w: 640, h: 640 },
};
const sha = n => n.repeat(64).slice(0, 64);

async function ollamaMock(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", c => { body += c; });
    req.on("end", async () => {
      const json = body ? JSON.parse(body) : null;
      requests.push({ method: req.method, url: req.url, body: json });
      const out = await handler(req, json);
      res.writeHead(out.status || 200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(out.body));
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { server, requests, url: "http://127.0.0.1:" + server.address().port };
}

async function openPanel(t, { url, protectedPaths = [] }) {
  const panel = path.resolve(__dirname, "../panel");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-memeai-"));
  const media = path.join(dir, "Medien");
  fs.mkdirSync(media);
  const rows = [];
  for (const [index, name] of Object.keys(PATTERNS).entries()) {
    const id = sha("abcd"[index]);
    fs.writeFileSync(path.join(media, id + ".png"), name);
    rows.push({ sha256: id, file: "Medien/" + id + ".png", name: name + ".png", sources: [{ channel: "Deadlock - #memes" }], tags: index === 3 ? ["Clutch"] : [] });
  }
  fs.writeFileSync(path.join(dir, "Katalog.json"), JSON.stringify(rows));
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), { runScripts: "outside-only", url: "https://panel.invalid" });
  const w = dom.window;
  t.after(() => { w.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const hostCalls = [];
  w.cep_node = { require: name => require(name) };
  w.__adobe_cep__ = { evalScript(code, cb) {
    hostCalls.push(code);
    if (code.includes(".mediaPaths(")) return cb(JSON.stringify({ ok: true, value: protectedPaths }));
    cb(JSON.stringify({ ok: true, value: {} }));
  } };
  w.localStorage.setItem("trippy.memeFolder", dir);
  w.localStorage.setItem("trippy.ollama.url", url);
  // Browser-APIs, die jsdom nicht hat: Blob-URLs, Bild laden, Canvas.
  const blobs = new Map();
  w.URL.createObjectURL = blob => { const key = "blob:" + blobs.size; blobs.set(key, blob); return key; };
  w.URL.revokeObjectURL = key => blobs.delete(key);
  w.Image = class {
    set src(key) {
      blobs.get(key).text().then(text => {
        this.pattern = PATTERNS[text];
        if (!this.pattern) return this.onerror();
        this.naturalWidth = this.pattern.w;
        this.naturalHeight = this.pattern.h;
        this.onload();
      });
    }
  };
  w.HTMLCanvasElement.prototype.getContext = function () {
    const canvas = this;
    return {
      fillRect() {},
      drawImage(img) { canvas.pattern = img.pattern; },
      getImageData(x, y, cw, ch) {
        const data = new Uint8ClampedArray(cw * ch * 4);
        for (let i = 0; i < cw * ch; i++) {
          const col = i % cw, row = Math.floor(i / cw);
          const p = canvas.pattern;
          let v = p.checker ? ((col + row) % 2) * 200 : (p.up ? col : cw - col) * 20;
          if (p.noise && i === 5) v += 30;
          data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
        }
        return { data };
      },
    };
  };
  w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/jpeg;base64,QUJD";
  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, { once: true }));
  const by = id => w.document.getElementById(id);
  by("tabMemes").click();
  const until = async (fn, what) => {
    for (let i = 0; i < 300; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 10)); }
    assert.fail("Zeitüberschreitung: " + what + " · " + by("mAiState").textContent);
  };
  const meta = () => JSON.parse(w.localStorage.getItem("trippy.memes.v1") || "{}");
  return { w, by, dir, media, until, meta, hostCalls, ids: rows.map(r => r.sha256) };
}

test("KI-Tags: Ollama aus → Panel bleibt wie bisher, nichts wird geändert", async t => {
  const closed = http.createServer();
  await new Promise(r => closed.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + closed.address().port;
  await new Promise(r => closed.close(r));
  const p = await openPanel(t, { url });
  assert.equal(p.by("mGrid").children.length, 4);
  assert.equal(p.by("mAiOn").checked, true);
  p.by("mAiTag").click();
  await p.until(() => /nicht erreichbar/.test(p.by("mAiState").textContent), "Fehlermeldung");
  await p.until(() => !p.by("mAiTag").disabled, "Knopf wieder frei");
  assert.deepEqual(p.meta(), {});
  assert.equal(p.by("mGrid").children.length, 4);
  // Abschalten: Knöpfe gesperrt, kein Netzwerkzugriff.
  p.by("mAiOn").checked = false;
  p.by("mAiOn").dispatchEvent(new p.w.Event("change"));
  assert.equal(p.by("mAiTag").disabled, true);
  assert.equal(p.by("mAiSimilar").disabled, true);
  assert.equal(p.w.localStorage.getItem("trippy.memes.ai.on"), "0");
});

test("KI-Tags: Helden nur aus der Liste, Tags in den Meme-Metadaten, kurzes keep_alive, Pakete", async t => {
  const mock = await ollamaMock((req, body) => {
    if (req.url === "/api/tags") return { body: { models: [{ name: "qwen4:35b-a3b" }] } };
    return { body: { message: { content: JSON.stringify({
      template: "Stonks", inhalt: "Held jubelt über Sieg", stimmung: "triumphierend",
      helden: ["Lash", "Mario", "grey talon"], tags: ["Sieg", "Jubel"],
    }) } } };
  });
  t.after(() => mock.server.close());
  const p = await openPanel(t, { url: mock.url });
  p.by("mAiTag").click();
  await p.until(() => /4 Memes getaggt/.test(p.by("mAiState").textContent), "Tagging fertig");
  const chats = mock.requests.filter(r => r.url === "/api/chat");
  assert.equal(chats.length, 4);
  for (const chat of chats) {
    assert.equal(chat.body.model, "qwen4:35b-a3b");
    assert.equal(chat.body.keep_alive, "2m");
    assert.equal(chat.body.stream, false);
    assert.deepEqual(chat.body.messages[0].images, ["QUJD"]);
    assert.match(chat.body.messages[0].content, /Grey Talon, Haze/);
  }
  const meta = p.meta();
  const lash = meta[p.ids[3]];
  assert.equal(lash.tags, "Clutch, Lash, Grey Talon, Stonks, triumphierend, Sieg, Jubel");
  assert.equal(lash.aiTagged, "qwen4:35b-a3b");
  assert.equal(lash.aiText, "Held jubelt über Sieg");
  assert.ok(!JSON.stringify(meta).includes("Mario"));
  // Suche findet KI-Tags und Beschreibung.
  p.by("mSearch").value = "talon jubelt";
  p.by("mSearch").dispatchEvent(new p.w.Event("input"));
  assert.equal(p.by("mGrid").children.length, 4);
  // Zweiter Lauf überspringt schon getaggte Memes.
  p.by("mAiTag").click();
  await p.until(() => /Keine Memes ohne KI-Tags/.test(p.by("mAiState").textContent), "nichts mehr zu tun");
  assert.equal(mock.requests.filter(r => r.url === "/api/chat").length, 4);
});

test("KI-Tags: Abbrechen stoppt nach dem laufenden Meme", async t => {
  const mock = await ollamaMock(async req => {
    if (req.url === "/api/tags") return { body: { models: [{ name: "qwen4:35b-a3b" }] } };
    await new Promise(r => setTimeout(r, 150));
    return { body: { message: { content: '{"helden":[],"tags":["x"]}' } } };
  });
  t.after(() => mock.server.close());
  const p = await openPanel(t, { url: mock.url });
  p.by("mAiTag").click();
  await p.until(() => !p.by("mAiStop").hidden && mock.requests.some(r => r.url === "/api/chat"), "läuft");
  p.by("mAiStop").click();
  await p.until(() => /abgebrochen/.test(p.by("mAiState").textContent), "abgebrochen");
  assert.equal(mock.requests.filter(r => r.url === "/api/chat").length, 1);
  await p.until(() => p.by("mAiStop").hidden && !p.by("mAiTag").disabled, "Knöpfe wieder frei");
});

test("Ähnliche Memes: Wahrnehmungs-Hash, Qwen als Schiedsrichter, löschen nur nach Bestätigung", async t => {
  const mock = await ollamaMock(req => {
    if (req.url === "/api/tags") return { body: { models: [{ name: "qwen4:35b-a3b" }] } };
    return { body: { message: { content: '{"urteil":"gleich","grund":"gleicher Text, kleiner"}' } } };
  });
  t.after(() => mock.server.close());
  const p = await openPanel(t, { url: mock.url });
  const [wide, small] = p.ids;
  p.by("mAiSimilar").click();
  await p.until(() => /ähnliche Paare/.test(p.by("mAiState").textContent), "Paare");
  const chats = mock.requests.filter(r => r.url === "/api/chat");
  assert.equal(chats.length, 1, "nur das verdächtige Paar geht an die KI");
  assert.equal(chats[0].body.messages[0].images.length, 2);
  assert.equal(chats[0].body.keep_alive, "2m");
  const rows = p.by("mAiPairs").querySelectorAll(".m-ai-pair");
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].dataset.a, rows[0].dataset.b].sort(), [wide, small].sort());
  assert.match(rows[0].textContent, /KI: gleiches Meme/);
  assert.match(rows[0].textContent, /1080×1080/);
  const select = rows[0].querySelector("select");
  assert.equal(select.value, rows[0].dataset.a === small ? "a" : "b", "Vorschlag: kleinere Auflösung entfernen");
  // Noch nichts verschoben; erst Rückfrage.
  p.by("mAiRemove").click();
  assert.equal(p.by("mAiAsk").hidden, false);
  assert.match(p.by("mAiAskText").textContent, /1 Meme in den Bibliotheks-Papierkorb/);
  p.by("mAiNo").click();
  assert.equal(fs.existsSync(path.join(p.media, small + ".png")), true);
  assert.equal(p.hostCalls.filter(c => c.includes(".mediaPaths(")).length, 0);
  p.by("mAiRemove").click();
  p.by("mAiYes").click();
  await p.until(() => /Bibliotheks-Papierkorb ·|1 Memes im/.test(p.by("mAiState").textContent), "verschoben");
  assert.equal(fs.existsSync(path.join(p.media, small + ".png")), false);
  assert.equal(fs.existsSync(path.join(p.dir, "Papierkorb", "Medien", small + ".png")), true);
  assert.equal(fs.existsSync(path.join(p.media, wide + ".png")), true);
  assert.equal(p.by("mGrid").children.length, 3);
  // Urteil ist gespeichert: zweiter Lauf fragt die KI nicht erneut.
  p.by("mAiSimilar").click();
  await p.until(() => /Keine ähnlichen Memes/.test(p.by("mAiState").textContent), "keine Paare mehr");
  assert.equal(mock.requests.filter(r => r.url === "/api/chat").length, 1);
  // „Zurückholen“ holt das Meme wieder.
  p.by("mRestore").click();
  await p.until(() => fs.existsSync(path.join(p.media, small + ".png")), "zurückgeholt");
});

test("Ähnliche Memes: Projektmedien bleiben geschützt, „gleiche Vorlage“ wird ausgeblendet, ohne Ollama nur Bildvergleich", async t => {
  let verdict = "vorlage";
  const mock = await ollamaMock(req => {
    if (req.url === "/api/tags") return { body: { models: [{ name: "qwen4:35b-a3b" }] } };
    return { body: { message: { content: JSON.stringify({ urteil: verdict, grund: "anderer Text" }) } } };
  });
  t.after(() => mock.server.close());
  const first = await openPanel(t, { url: mock.url });
  first.by("mAiSimilar").click();
  await first.until(() => /ausgeblendet/.test(first.by("mAiState").textContent), "Vorlage ausgeblendet");
  assert.equal(first.by("mAiPairs").children.length, 0);
  assert.equal(first.by("mAiActions").hidden, true);

  // Ohne Ollama: Paar erscheint als „ohne KI“, Vorschlag ist „Beide behalten“.
  const offline = await openPanel(t, { url: "http://127.0.0.1:9" });
  offline.by("mAiSimilar").click();
  await offline.until(() => /ähnliche Paare/.test(offline.by("mAiState").textContent), "Paare offline");
  const row = offline.by("mAiPairs").querySelector(".m-ai-pair");
  assert.match(row.textContent, /ohne KI/);
  assert.equal(row.querySelector("select").value, "keep");
  offline.by("mAiRemove").click();
  assert.equal(offline.by("mAiAsk").hidden, true, "nichts markiert → keine Rückfrage");

  // Datei im Projekt verwendet → wird trotz Auswahl nicht verschoben.
  verdict = "gleich";
  const usedFile = { value: "" };
  const prot = await openPanel(t, { url: mock.url, protectedPaths: [] });
  prot.by("mAiSimilar").click();
  await prot.until(() => /ähnliche Paare/.test(prot.by("mAiState").textContent), "Paare geschützt");
  const pair = prot.by("mAiPairs").querySelector(".m-ai-pair");
  const select = pair.querySelector("select");
  usedFile.value = path.join(prot.media, (select.value === "a" ? pair.dataset.a : pair.dataset.b) + ".png");
  prot.w.__adobe_cep__.evalScript = (code, cb) => cb(JSON.stringify({ ok: true, value: code.includes(".mediaPaths(") ? [usedFile.value] : {} }));
  prot.by("mAiRemove").click();
  prot.by("mAiYes").click();
  await prot.until(() => /0 Memes im Bibliotheks-Papierkorb · 1 geschützt/.test(prot.by("mAiState").textContent), "geschützt");
  assert.equal(fs.existsSync(usedFile.value), true);
});

test("Tag-Knöpfe: Hilfsfunktionen", () => {
  const picker = require("../src/meme-tag-picker");
  assert.equal(picker.toggleTag("Clutch, lash", "Lash"), "Clutch");
  assert.equal(picker.toggleTag("Clutch", "Lash"), "Clutch, Lash");
  assert.equal(picker.hasTag(" clutch ,Lash", "Clutch"), true);
  const usage = new Map([["haze", { tag: "Haze", count: 3 }], ["ivy", { tag: "Ivy", count: 1 }]]);
  assert.deepEqual(picker.sortByUse(["Abrams", "Ivy", "Haze"], usage), ["Haze", "Ivy", "Abrams"]);
  assert.match(ai.tagPrompt(), /Skeleton wartet/);
});

test("Tag-Knöpfe: Klick setzt und entfernt Tags, eigene Tags bleiben, Häufige vorne", async t => {
  const p = await openPanel(t, { url: "http://127.0.0.1:9" });
  const [first, second, , lash] = p.ids;
  const card = id => p.by("mGrid").querySelector(`[data-id="${id}"]`);
  const chip = (group, tag) => p.by("mTagGroups").querySelector(`[data-group="${group}"] [data-tag="${tag}"]`);
  card(lash).click();
  const heroes = p.by("mTagGroups").querySelector('[data-group="Helden"]');
  assert.equal(heroes.querySelectorAll(".m-chip:not(.m-chip-more)").length, 16);
  assert.equal(heroes.querySelector(".m-chip-more").textContent, "+28 weitere");
  assert.equal(chip("Situation", "Clutch").getAttribute("aria-pressed"), "true");
  assert.equal(chip("Helden", "Lash"), null, "Lash steht alphabetisch hinter den ersten 16");
  heroes.querySelector(".m-chip-more").click();
  assert.equal(p.by("mTagGroups").querySelectorAll('[data-group="Helden"] .m-chip:not(.m-chip-more)').length, 44);
  chip("Helden", "Lash").click();
  assert.equal(p.by("mTags").value, "Clutch, Lash");
  assert.equal(p.meta()[lash].tags, "Clutch, Lash");
  assert.equal(chip("Helden", "Lash").getAttribute("aria-pressed"), "true");
  chip("Situation", "Clutch").click();
  assert.equal(p.meta()[lash].tags, "Lash");
  // Eigener Tag bleibt als Knopf erhalten, auch bei anderen Memes.
  p.by("mTagNew").value = "Feuer, Rauch";
  p.by("mTagAdd").click();
  assert.equal(p.meta()[lash].tags, "Lash, Feuer Rauch");
  assert.deepEqual(JSON.parse(p.w.localStorage.getItem("trippy.memes.tags.custom")), ["Feuer Rauch"]);
  card(first).click();
  assert.equal(chip("Eigene", "Feuer Rauch").getAttribute("aria-pressed"), "false");
  // Häufig benutzte Helden rücken nach vorne, auch in der verkürzten Liste.
  chip("Helden", "Lash").click();
  p.by("mTagGroups").querySelector('[data-group="Helden"] .m-chip-more').click();
  card(second).click();
  assert.equal(p.by("mTagGroups").querySelectorAll('[data-group="Helden"] .m-chip:not(.m-chip-more)').length, 16);
  assert.equal(p.by("mTagGroups").querySelector('[data-group="Helden"] .m-chip').dataset.tag, "Lash");
  // 0.2.28: Überschrift klappt die Gruppe auf und wieder zu; der ganze Bereich ist zuklappbar.
  const heading = () => p.by("mTagGroups").querySelector('[data-group="Helden"] .m-group-toggle');
  assert.match(heading().textContent, /Helden ▾ alle/);
  heading().click();
  assert.equal(p.by("mTagGroups").querySelectorAll('[data-group="Helden"] .m-chip:not(.m-chip-more)').length, 44);
  assert.match(heading().textContent, /▴ weniger/);
  heading().click();
  assert.equal(p.by("mTagGroups").querySelectorAll('[data-group="Helden"] .m-chip:not(.m-chip-more)').length, 16);
  assert.equal(p.by("mTagPicker").tagName, "DETAILS");
  assert.equal(p.by("mTagCount").textContent, "");
  chip("Helden", "Lash").click();
  assert.equal(p.by("mTagCount").textContent, "· 1 gewählt");
  chip("Helden", "Lash").click();
  p.by("mTagPicker").open = false;
  p.by("mTagPicker").dispatchEvent(new p.w.Event("toggle"));
  assert.equal(p.w.localStorage.getItem("trippy.memes.tags.open"), "0");
  p.by("mTagPicker").open = true;
  p.by("mTagPicker").dispatchEvent(new p.w.Event("toggle"));
  // Tippen im Feld aktualisiert die Knöpfe, Filter grenzt ein.
  p.by("mTags").value = "Vyper";
  p.by("mTags").dispatchEvent(new p.w.Event("input"));
  assert.equal(chip("Helden", "Vyper").getAttribute("aria-pressed"), "true");
  p.by("mTagFilter").value = "vy";
  p.by("mTagFilter").dispatchEvent(new p.w.Event("input"));
  const shown = [...p.by("mTagGroups").querySelectorAll(".m-chip")].map(c => c.dataset.tag);
  assert.ok(shown.includes("Vyper") && !shown.includes("Abrams"), shown.join(","));
  // KI aus → KI-Vorschlag gesperrt.
  p.by("mAiOn").checked = false;
  p.by("mAiOn").dispatchEvent(new p.w.Event("change"));
  assert.equal(p.by("mAiSuggest").disabled, true);
});

test("KI-Vorschlag: nur das gewählte Meme geht an Qwen", async t => {
  const mock = await ollamaMock(req => {
    if (req.url === "/api/tags") return { body: { models: [{ name: "qwen4:35b-a3b" }] } };
    return { body: { message: { content: '{"template":"Drake","stimmung":"lustig","helden":["Haze"],"tags":[]}' } } };
  });
  t.after(() => mock.server.close());
  const p = await openPanel(t, { url: mock.url });
  const lash = p.ids[3];
  p.by("mGrid").querySelector(`[data-id="${lash}"]`).click();
  p.by("mAiSuggest").click();
  await p.until(() => /KI-Vorschlag übernommen/.test(p.by("mAiState").textContent), "Vorschlag");
  assert.equal(mock.requests.filter(r => r.url === "/api/chat").length, 1);
  assert.equal(p.meta()[lash].tags, "Clutch, Haze, Drake, lustig");
  await p.until(() => p.by("mTags").value === "Clutch, Haze, Drake, lustig", "Feld aktualisiert");
  const pressed = [...p.by("mTagGroups").querySelectorAll('.m-chip[aria-pressed="true"]')].map(c => c.dataset.tag).sort();
  assert.deepEqual(pressed, ["Clutch", "Drake", "Haze", "lustig"]);
});
