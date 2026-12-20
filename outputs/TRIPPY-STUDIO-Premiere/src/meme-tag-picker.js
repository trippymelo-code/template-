// 0.2.26: Tags per Klick statt Tippen. Ein Klick setzt den Tag oder nimmt ihn weg.
// Gruppen: Helden (deadlock-heroes.json), Vorlage/Stimmung/Situation (meme-tags.json), Eigene.
// Häufig benutzte Tags stehen vorne; eigene Tags bleiben als Knopf erhalten.
const heroData = require("./assets/deadlock-heroes.json");
const tagData = require("./assets/meme-tags.json");

const CUSTOM_KEY = "trippy.memes.tags.custom";
const OPEN_KEY = "trippy.memes.tags.open";
const HERO_PREVIEW = 16;

function splitTags(text) {
  return String(text || "").split(",").map(s => s.trim()).filter(Boolean);
}
function hasTag(text, tag) {
  const lower = tag.toLowerCase();
  return splitTags(text).some(t => t.toLowerCase() === lower);
}
function toggleTag(text, tag) {
  const list = splitTags(text);
  const lower = tag.toLowerCase();
  const rest = list.filter(t => t.toLowerCase() !== lower);
  if (rest.length === list.length) rest.push(tag);
  return rest.join(", ").slice(0, 240);
}
function groups(custom) {
  const known = new Set();
  const out = [{ name: "Helden", tags: heroData.helden.slice(), preview: HERO_PREVIEW }];
  for (const g of tagData.gruppen) out.push({ name: g.name, tags: g.tags.slice() });
  for (const g of out) for (const t of g.tags) known.add(t.toLowerCase());
  out.push({ name: "Eigene", tags: custom.filter(t => !known.has(t.toLowerCase())), preview: 30 });
  return out;
}
// Häufigste zuerst, bei Gleichstand die Reihenfolge der Liste.
function sortByUse(tags, usage) {
  return tags.map((tag, index) => ({ tag, index, count: usage.get(tag.toLowerCase())?.count || 0 }))
    .sort((a, b) => b.count - a.count || a.index - b.index).map(e => e.tag);
}

function markup() {
  return `
      <details id="mTagPicker" class="m-tag-picker" open>
        <summary>Tag-Knöpfe <small id="mTagCount"></small></summary>
        <div class="m-toolbar">
          <input id="mTagFilter" type="search" placeholder="Tag-Knöpfe filtern" aria-label="Tag-Knöpfe filtern">
          <button id="mAiSuggest" type="button" title="Lässt das lokale KI-Modell Tags für dieses Meme vorschlagen (dauert etwas)">KI-Vorschlag</button>
        </div>
        <div id="mTagGroups"></div>
        <div class="m-toolbar">
          <input id="mTagNew" maxlength="40" placeholder="Eigener Tag" aria-label="Eigenen Tag hinzufügen">
          <button id="mTagAdd" type="button">＋ Tag</button>
        </div>
      </details>`;
}

// ctx: getTags() → String, setTags(String), usage() → Map(lowercase → {tag, count})
function bindTagPicker(root, ctx) {
  const find = id => root.querySelector("#" + id);
  const showAll = new Set();
  const custom = () => {
    try {
      const list = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
      return Array.isArray(list) ? list.filter(t => typeof t === "string" && t.trim()) : [];
    } catch (_) { return []; }
  };
  const remember = tag => {
    const list = custom();
    if (!list.some(t => t.toLowerCase() === tag.toLowerCase())) {
      list.push(tag);
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(list.slice(-200)));
    }
  };
  function render() {
    const current = ctx.getTags();
    const usage = ctx.usage();
    const filter = find("mTagFilter").value.trim().toLowerCase();
    // Tags, die schon an Memes hängen, aber in keiner Liste stehen, werden zu eigenen Knöpfen.
    const own = [];
    const addOwn = t => { if (!own.some(o => o.toLowerCase() === t.toLowerCase())) own.push(t); };
    custom().forEach(addOwn);
    for (const entry of usage.values()) addOwn(entry.tag);
    splitTags(current).forEach(addOwn);
    const box = find("mTagGroups");
    const frag = document.createDocumentFragment();
    for (const group of groups(own)) {
      const all = showAll.has(group.name);
      let tags = sortByUse(group.tags, usage);
      if (filter) tags = tags.filter(t => t.toLowerCase().includes(filter));
      let hidden = 0;
      if (group.preview && !filter && !all && tags.length > group.preview) {
        const head = tags.slice(0, group.preview);
        for (const t of tags.slice(group.preview)) if (hasTag(current, t)) head.push(t);
        hidden = tags.length - head.length;
        tags = head;
      }
      if (!tags.length && !hidden) continue;
      const row = document.createElement("div");
      row.className = "m-tag-group";
      row.dataset.group = group.name;
      const label = document.createElement("small");
      label.textContent = group.name;
      // 0.2.28: Gruppen mit „+N weitere“ lassen sich auch über die Überschrift auf- und zuklappen,
      // damit man nach dem Aufklappen nicht bis ans Ende der Liste zum „weniger“-Knopf muss.
      if (group.preview && !filter && (hidden || (all && tags.length > group.preview))) {
        label.className = "m-group-toggle";
        label.setAttribute("role", "button");
        label.tabIndex = 0;
        label.textContent = group.name + (all ? " ▴ weniger" : " ▾ alle");
        label.onclick = () => { if (all) showAll.delete(group.name); else showAll.add(group.name); render(); };
      }
      row.appendChild(label);
      for (const tag of tags) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "m-chip";
        chip.textContent = tag;
        chip.dataset.tag = tag;
        chip.setAttribute("aria-pressed", String(hasTag(current, tag)));
        chip.onclick = () => { ctx.setTags(toggleTag(ctx.getTags(), tag)); render(); };
        row.appendChild(chip);
      }
      if (group.preview && !filter && (hidden || (all && tags.length > group.preview))) {
        const more = document.createElement("button");
        more.type = "button";
        more.className = "m-chip m-chip-more";
        more.textContent = all ? "weniger" : "+" + hidden + " weitere";
        more.onclick = () => { if (all) showAll.delete(group.name); else showAll.add(group.name); render(); };
        row.appendChild(more);
      }
      frag.appendChild(row);
    }
    box.replaceChildren(frag);
    const count = splitTags(current).length;
    find("mTagCount").textContent = count ? "· " + count + " gewählt" : "";
  }
  // 0.2.28: Der ganze Tag-Bereich lässt sich zuklappen; der Zustand bleibt gespeichert.
  const details = find("mTagPicker");
  if (localStorage.getItem(OPEN_KEY) === "0") details.open = false;
  details.addEventListener("toggle", () => localStorage.setItem(OPEN_KEY, details.open ? "1" : "0"));
  find("mTagFilter").oninput = render;
  const add = () => {
    const tag = find("mTagNew").value.replace(/[,\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!tag) return;
    remember(tag);
    if (!hasTag(ctx.getTags(), tag)) ctx.setTags(toggleTag(ctx.getTags(), tag));
    find("mTagNew").value = "";
    render();
  };
  find("mTagAdd").onclick = add;
  find("mTagNew").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  return { render };
}

module.exports = { markup, bindTagPicker, splitTags, hasTag, toggleTag, sortByUse };
