// 0.2.26: Bedienung für „KI-Tags und ähnliche Memes“ im Meme-Tab.
// Läuft außerhalb von run(), damit das Panel während langer KI-Läufe bedienbar bleibt und sich abbrechen lässt.
// Gelöscht wird nie automatisch: Ähnliche Paare werden nur angezeigt; erst nach Bestätigung
// wandern die markierten Dateien in den Bibliotheks-Papierkorb (über „Zurückholen“ wiederherstellbar).
const { disk, path, nativeRequire, call, mediaURL } = require("./bridge");
const ai = require("./meme-ai");

const KEYS = { on: "trippy.memes.ai.on", url: "trippy.ollama.url", model: "trippy.ollama.model", pairs: "trippy.memes.ai.pairs" };
const LABEL = { gleich: "KI: gleiches Meme", vorlage: "KI: gleiche Vorlage, anderer Text", anders: "KI: verschieden", unklar: "KI: unklar", ohne: "ohne KI (nur Bildvergleich)" };

function markup() {
  return `
    <section id="mAi" class="m-ai" aria-label="KI (lokal): Tags und ähnliche Memes">
      <label><input type="checkbox" id="mAiOn"> KI-Funktionen nutzen · Ollama mit <code id="mAiModel"></code></label>
      <div class="m-toolbar">
        <button id="mAiTag" title="Beschreibt die Memes des aktuellen Filters und ergänzt Tags (Vorlage, Stimmung, Helden)">KI-Tags erzeugen</button>
        <label title="Sonst werden schon getaggte Memes übersprungen"><input type="checkbox" id="mAiRetag"> auch bereits getaggte</label>
      </div>
      <div class="m-toolbar">
        <button id="mAiSimilar" title="Findet optisch gleiche Memes (andere Auflösung oder anderes Format) und lässt die KI jedes Paar prüfen">Ähnliche Memes suchen</button>
        <button id="mAiStop" hidden>Abbrechen</button>
      </div>
      <progress id="mAiProgress" max="1" value="0" hidden></progress>
      <small id="mAiState" aria-live="polite"></small>
      <div id="mAiPairs" role="list" aria-label="Ähnliche Memes"></div>
      <div class="m-toolbar" id="mAiActions" hidden>
        <button id="mAiRemove">Markierte in den Papierkorb …</button>
        <span id="mAiAsk" hidden><strong id="mAiAskText"></strong> <button id="mAiYes" class="primary">Ja, verschieben</button> <button id="mAiNo">Abbrechen</button></span>
      </div>
      <small>Nur lokal (Ollama, kurzes keep_alive). Es wird nichts automatisch gelöscht. Projektmedien und Favoriten bleiben geschützt; „Zurückholen“ holt verschobene Memes zurück.</small>
    </section>`;
}

function bindMemeAI(root, ctx) {
  const find = id => root.querySelector("#" + id);
  const { status, run } = ctx;
  const model = () => localStorage.getItem(KEYS.model) || ai.DEFAULTS.model;
  const enabled = () => localStorage.getItem(KEYS.on) !== "0";
  let job = null, pairs = [];

  find("mAiModel").textContent = model();
  find("mAiOn").checked = enabled();
  const sync = () => {
    const busy = !!job, on = find("mAiOn").checked;
    find("mAiTag").disabled = find("mAiSimilar").disabled = busy || !on;
    find("mAiRetag").disabled = !on;
    find("mAiStop").hidden = !busy;
    find("mAiProgress").hidden = !busy;
    find("mAiRemove").disabled = busy;
    const suggest = find("mAiSuggest");
    if (suggest) suggest.disabled = busy || !on;
  };
  find("mAiOn").onchange = () => {
    localStorage.setItem(KEYS.on, find("mAiOn").checked ? "1" : "0");
    if (!find("mAiOn").checked) clearPairs();
    sync();
  };
  const state = text => { find("mAiState").textContent = text; };
  const progress = (done, total, label) => {
    const bar = find("mAiProgress");
    bar.max = Math.max(1, total);
    bar.value = done;
    state(label + " " + done + " / " + total);
  };
  function client() {
    return ai.createClient({
      url: localStorage.getItem(KEYS.url) || ai.DEFAULTS.url,
      model: model(),
      http: nativeRequire("http"),
    });
  }
  async function start(label, fn) {
    if (job || !find("mAiOn").checked) return;
    const folder = ctx.folder();
    job = { cancelled: false, folder };
    sync();
    state(label + " …");
    try {
      await fn(job);
    } catch (e) {
      state(e.message || String(e));
      status(e.message || String(e), true);
    } finally {
      job = null;
      sync();
    }
  }
  const cancelled = j => () => j.cancelled || j.folder !== ctx.folder();
  find("mAiStop").onclick = () => { if (job) { job.cancelled = true; state("Wird nach dem aktuellen Meme abgebrochen …"); } };
  const isImage = item => item.type === "Bild" || item.type === "GIF";

  // --- 1. KI-Tags --------------------------------------------------------------
  find("mAiTag").onclick = () => start("KI-Tags", async j => {
    const retag = find("mAiRetag").checked;
    const todo = ctx.filtered().filter(item => isImage(item) && (retag || !ctx.meta()[item.id]?.aiTagged));
    if (!todo.length) { state("Keine Memes ohne KI-Tags im aktuellen Filter (Videos werden übersprungen)."); return; }
    const llm = client();
    const check = await llm.status();
    if (!check.ok) { state(check.reason); status(check.reason, true); return; }
    let tagged = 0, failed = 0;
    const result = await ai.inBatches(todo, ai.DEFAULTS.batch, async item => {
      try {
        if (await tagOne(llm, item, j)) tagged++;
      } catch (e) {
        failed++;
        console.warn("KI-Tags", item.name, e);
      }
    }, { cancelled: cancelled(j), onProgress: (done, total) => {
      ctx.save();
      ctx.render();
      progress(done, total, "KI-Tags:");
    } });
    ctx.save();
    ctx.render();
    const text = tagged + " Memes getaggt" + (failed ? " · " + failed + " fehlgeschlagen" : "") + (result.cancelled ? " · abgebrochen" : "");
    state(text);
    status(text);
  });

  async function tagOne(llm, item, j) {
    const thumb = await ai.thumbnail(item.file, { disk });
    const answer = ai.cleanTagAnswer(await llm.chat(ai.tagPrompt(), [thumb.jpeg]));
    if (j.folder !== ctx.folder()) return false;
    const info = ctx.meta()[item.id] || {};
    const current = info.tags !== undefined ? info.tags : item.tags.join(", ");
    ctx.meta()[item.id] = { ...info, tags: ai.mergeTags(current, answer.tags), aiText: answer.text,
      aiTagged: llm.model, dhash: info.dhash || thumb.hash };
    return true;
  }
  // KI-Vorschlag für ein einzelnes Meme (Knopf in der Meme-Auswahl).
  function suggest(item) {
    if (!item || (item.type !== "Bild" && item.type !== "GIF")) { state("KI-Vorschlag gibt es nur für Bilder und GIFs."); return Promise.resolve(); }
    return start("KI-Vorschlag", async j => {
      const llm = client();
      const check = await llm.status();
      if (!check.ok) { state(check.reason); status(check.reason, true); return; }
      state("KI-Vorschlag für " + item.name + " …");
      if (!(await tagOne(llm, item, j))) return;
      ctx.save();
      ctx.render();
      const text = "KI-Vorschlag übernommen: " + item.name + " · Tags per Klick anpassen";
      state(text);
      status(text);
    });
  }

  // --- 2. Ähnliche Memes ---------------------------------------------------------
  const verdicts = () => {
    try { return JSON.parse(localStorage.getItem(KEYS.pairs) || "{}") || {}; } catch (_) { return {}; }
  };
  find("mAiSimilar").onclick = () => start("Ähnliche Memes", async j => {
    clearPairs();
    const images = ctx.items().filter(isImage);
    const byId = new Map(images.map(item => [item.id, item]));
    const sizes = new Map();
    let unreadable = 0;
    const hashed = await ai.inBatches(images, 8, async item => {
      const meta = ctx.meta();
      if (/^[0-9a-f]{16}$/.test(meta[item.id]?.dhash || "") && meta[item.id]?.size) {
        sizes.set(item.id, meta[item.id].size);
        return;
      }
      try {
        const thumb = await ai.thumbnail(item.file, { disk, jpeg: false });
        meta[item.id] = { ...meta[item.id], dhash: thumb.hash, size: thumb.width + "×" + thumb.height };
        sizes.set(item.id, meta[item.id].size);
      } catch (e) { unreadable++; }
    }, { cancelled: cancelled(j), onProgress: (done, total) => progress(done, total, "Bildvergleich:") });
    ctx.save();
    if (hashed.cancelled) { state("Abgebrochen."); return; }
    const found = ai.similarPairs(images.map(item => ({ id: item.id, hash: ctx.meta()[item.id]?.dhash })));
    if (!found.length) { state("Keine ähnlichen Memes gefunden (" + images.length + " Bilder verglichen" + (unreadable ? ", " + unreadable + " nicht lesbar" : "") + ")."); return; }
    const llm = client();
    const check = await llm.status();
    const cache = verdicts();
    const prompt = ai.judgePrompt();
    const judged = await ai.inBatches(found, 2, async pair => {
      const key = ai.pairKey(pair.a, pair.b);
      if (cache[key]) { Object.assign(pair, cache[key]); return; }
      if (!check.ok) { pair.verdict = "ohne"; return; }
      try {
        const [a, b] = await Promise.all([ai.thumbnail(byId.get(pair.a).file, { disk }), ai.thumbnail(byId.get(pair.b).file, { disk })]);
        Object.assign(pair, ai.parseVerdict(await llm.chat(prompt, [a.jpeg, b.jpeg])));
      } catch (e) {
        pair.verdict = "unklar";
        pair.reason = e.message;
      }
      if (pair.verdict !== "unklar") cache[key] = { verdict: pair.verdict, reason: pair.reason || "" };
    }, { cancelled: cancelled(j), onProgress: (done, total) => progress(done, total, "KI prüft Paare:") });
    localStorage.setItem(KEYS.pairs, JSON.stringify(cache));
    if (j.folder !== ctx.folder()) return;
    for (const pair of found) if (!pair.verdict) pair.verdict = "unklar";
    pairs = found.filter(p => p.verdict === "gleich" || p.verdict === "unklar" || p.verdict === "ohne");
    const hidden = found.length - pairs.length;
    for (const pair of pairs) {
      pair.left = byId.get(pair.a);
      pair.right = byId.get(pair.b);
      pair.choice = pair.verdict === "gleich" ? defaultRemoval(pair, sizes) : "keep";
    }
    showPairs(sizes);
    const note = !check.ok ? " · " + check.reason + " Paare nur per Bildvergleich." : "";
    state(pairs.length + " ähnliche Paare zum Prüfen" + (hidden ? " · " + hidden + " nur gleiche Vorlage oder verschieden (ausgeblendet)" : "") + note + (judged.cancelled ? " · KI-Prüfung abgebrochen" : ""));
  });
  function pixels(size) {
    const [w, h] = String(size || "").split("×").map(Number);
    return (w || 0) * (h || 0);
  }
  // Vorschlag bei „gleich“: die kleinere Auflösung entfernen, Favoriten nie.
  function defaultRemoval(pair, sizes) {
    const meta = ctx.meta();
    if (meta[pair.a]?.favorite && meta[pair.b]?.favorite) return "keep";
    if (meta[pair.a]?.favorite) return "b";
    if (meta[pair.b]?.favorite) return "a";
    return pixels(sizes.get(pair.a)) >= pixels(sizes.get(pair.b)) ? "b" : "a";
  }
  function clearPairs() {
    pairs = [];
    find("mAiPairs").replaceChildren();
    find("mAiActions").hidden = true;
    find("mAiAsk").hidden = true;
  }
  function showPairs(sizes) {
    const list = find("mAiPairs");
    list.replaceChildren();
    pairs.forEach((pair, index) => {
      const row = document.createElement("div");
      row.className = "m-ai-pair";
      row.setAttribute("role", "listitem");
      row.dataset.a = pair.a;
      row.dataset.b = pair.b;
      const side = (item, id) => {
        const box = document.createElement("figure");
        const img = document.createElement("img");
        img.src = mediaURL(item.file);
        img.alt = item.name;
        const cap = document.createElement("figcaption");
        cap.textContent = item.name + " · " + (sizes.get(id) || "?") + (ctx.meta()[id]?.favorite ? " · ★" : "");
        box.append(img, cap);
        return box;
      };
      const info = document.createElement("small");
      info.textContent = (LABEL[pair.verdict] || LABEL.unklar) + (pair.reason ? " – " + pair.reason : "") + " · Abstand " + pair.distance + "/64";
      const select = document.createElement("select");
      select.id = "mAiChoice" + index;
      select.setAttribute("aria-label", "Auswahl für Paar " + (index + 1));
      for (const [value, text] of [["keep", "Beide behalten"], ["a", "Links entfernen"], ["b", "Rechts entfernen"]]) select.add(new Option(text, value));
      select.value = pair.choice;
      select.onchange = () => { pair.choice = select.value; find("mAiAsk").hidden = true; };
      row.append(side(pair.left, pair.a), side(pair.right, pair.b), info, select);
      list.appendChild(row);
    });
    find("mAiActions").hidden = !pairs.length;
    find("mAiAsk").hidden = true;
  }

  // --- 3. Bestätigen und verschieben -------------------------------------------
  const marked = () => pairs.filter(p => p.choice === "a" || p.choice === "b");
  find("mAiRemove").onclick = () => {
    const count = new Set(marked().map(p => (p.choice === "a" ? p.a : p.b))).size;
    if (!count) { state("Nichts markiert. Bei einem Paar „Links entfernen“ oder „Rechts entfernen“ wählen."); return; }
    find("mAiAskText").textContent = count + (count === 1 ? " Meme" : " Memes") + " in den Bibliotheks-Papierkorb verschieben?";
    find("mAiAsk").hidden = false;
  };
  find("mAiNo").onclick = () => { find("mAiAsk").hidden = true; };
  find("mAiYes").onclick = () => run(async () => {
    find("mAiAsk").hidden = true;
    const base = ctx.folder();
    let used;
    try { used = ctx.verifiedMediaPaths(await call("mediaPaths", true)); }
    catch (err) { throw Error("Abgebrochen: Projektmedien konnten nicht geprüft werden (" + (err.message || err) + "). Keine Memes wurden verschoben."); }
    if (base !== ctx.folder()) throw Error("Abgebrochen: Bibliotheksordner wurde gewechselt. Keine Memes wurden verschoben.");
    const usedIds = new Set(used.map(f => path.basename(f).split(".")[0].toLowerCase()));
    const usedPaths = new Set(used.map(f => ctx.normPath(f)));
    const meta = ctx.meta();
    const removed = new Set();
    let moved = 0, kept = 0;
    for (const pair of marked()) {
      const drop = pair.choice === "a" ? pair.left : pair.right;
      const keep = pair.choice === "a" ? pair.right : pair.left;
      if (removed.has(drop.id)) continue;
      if (removed.has(keep.id) || usedIds.has(drop.id) || usedPaths.has(ctx.normPath(drop.file)) || meta[drop.id]?.favorite) { kept++; continue; }
      if (!disk.existsSync(drop.file) || !disk.lstatSync(drop.file).isFile()) { kept++; continue; }
      const kind = path.basename(path.dirname(drop.file));
      if (kind !== "Medien" && kind !== "Import") { kept++; continue; }
      const dest = path.join(base, "Papierkorb", kind, path.basename(drop.file));
      if (disk.existsSync(dest)) { kept++; continue; }
      disk.mkdirSync(path.dirname(dest), { recursive: true });
      disk.renameSync(drop.file, dest);
      removed.add(drop.id);
      const from = meta[drop.id] || {}, to = meta[keep.id] || {};
      meta[keep.id] = { ...to, tags: ai.mergeTags(to.tags !== undefined ? to.tags : keep.tags.join(", "),
        String(from.tags !== undefined ? from.tags : drop.tags.join(", ")).split(",").map(s => s.trim()).filter(Boolean)),
        favorite: !!(to.favorite || from.favorite), ...(to.inserted || from.inserted ? { inserted: true } : {}) };
      moved++;
    }
    ctx.save();
    clearPairs();
    ctx.refresh();
    const text = moved + " Memes im Bibliotheks-Papierkorb" + (kept ? " · " + kept + " geschützt oder übersprungen" : "") + ". „Zurückholen“ macht das rückgängig.";
    state(text);
    status(text);
  });

  sync();
  return { clear: clearPairs, busy: () => !!job, suggest };
}

module.exports = { markup, bindMemeAI };
