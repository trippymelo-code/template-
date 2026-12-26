// Texteditor für das Intro. Die fertige Grafik liegt je Gestaltung als eigene Datei im Studio-Ordner.
const remember = require("./remember");
const { disk, path } = require("./bridge");
const { studio } = require("./studio-paths");
const { families } = require("./fonts");
const { draw, clean, DEFAULTS, LOOKS } = require("./intro-text");
const KEY = "trippy.longform.introtext.v1";
const slider = (id, label, min, max) => `<label>${label} <input id="lI${id}" type="range" min="${min}" max="${max}"></label>`;

const markup = `<div id="lIntroEdit">
      <canvas id="lICanvas" aria-label="Vorschau des Introtexts"></canvas>
      <div class="l-row">${Object.keys(LOOKS).map((n) => `<button data-look="${n}">${n}</button>`).join("")}</div>
      <div class="l-grid">
        <label>Text <input id="lItitle" type="text" maxlength="60"></label>
        <label>Zweite Zeile <input id="lIlink" type="text" maxlength="80"></label>
        <label>Schriftart <select id="lIfont"></select></label>
        <label>Schnitt <select id="lIweight"><option value="400">Normal</option><option value="600">Halbfett</option><option value="700">Fett</option><option value="900">Extra fett</option></select></label>
        ${slider("size", "Größe", 30, 200)}${slider("spacing", "Abstand", 0, 40)}
        <label>Textfarbe <input id="lIcolor" type="color"></label><label>Farbe 2. Zeile <input id="lIlinkColor" type="color"></label>
        ${slider("stroke", "Kontur", 0, 40)}<label>Konturfarbe <input id="lIstrokeColor" type="color"></label>
        ${slider("shadow", "Schatten", 0, 100)}<label>Schattenfarbe <input id="lIshadowColor" type="color"></label>
        ${slider("shadowBlur", "Weichheit", 0, 100)}${slider("shadowDistance", "Versatz", 0, 60)}
      </div>
      <div class="l-row"><label><input id="lIlogo" type="checkbox"> Twitch-Logo</label><label><input id="lIitalic" type="checkbox"> Kursiv</label></div></div>`;

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
function init($) {
  let style = clean({}), fonts = false;
  try { style = clean(JSON.parse(localStorage.getItem(KEY)) || {}); } catch (_) {}
  const field = (k) => $("I" + k), keys = Object.keys(DEFAULTS);

  function fill() {
    if (![...field("font").options].some((o) => o.value === style.font)) field("font").add(new Option(style.font, style.font));
    for (const k of keys) if (typeof DEFAULTS[k] === "boolean") field(k).checked = style[k]; else field(k).value = String(style[k]);
  }
  function change() {
    const next = {};
    for (const k of keys) next[k] = typeof DEFAULTS[k] === "boolean" ? field(k).checked : field(k).value;
    style = clean(next); remember(KEY, JSON.stringify(style)); draw($("ICanvas"), style);
  }
  for (const k of keys) field(k).oninput = field(k).onchange = change;
  for (const b of $("IntroEdit").querySelectorAll("[data-look]"))
    b.onclick = () => { style = clean({ ...style, ...LOOKS[b.dataset.look] }); fill(); change(); };
  fill();
  return {
    show() {
      if (!fonts) {
        fonts = true;
        field("font").replaceChildren(...families().map((f) => new Option(f, f)));
        fill();
      }
      draw($("ICanvas"), style);
    },
    file() {
      if (!style.title.trim() && !style.link.trim()) throw Error("Introtext ist leer. Text oder zweite Zeile eingeben.");
      const folder = path.join(studio("Longform-Medien"), "Intro"), file = path.join(folder, "Intro-" + hash("1" + JSON.stringify(style)) + ".png");
      if (!disk.existsSync(file)) {
        const canvas = document.createElement("canvas");
        draw(canvas, style);
        disk.mkdirSync(folder, { recursive: true });
        disk.writeFileSync(file, canvas.toDataURL("image/png").split(",")[1], "base64");
      }
      return file;
    },
  };
}
module.exports = { init, markup };
