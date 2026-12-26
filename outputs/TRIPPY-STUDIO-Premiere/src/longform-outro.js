// Outro im Querformat: dieselbe Grafik wie bei den Shorts, mit den dort eingestellten Texten, Farben und Logos.
const { disk, path } = require("./bridge");
const { outroArt } = require("./core/outro");
const { weights } = require("./core/model");
const SCALE = 0.68; // 16:9 ist niedriger als 9:16, darum kleiner als im Short

function options(s) {
  return { line: s.outroLine, name: s.outroName, bg: s.outroBg, ink: s.outroInk, stroke: s.outroStroke, font: s.outroFont, weight: weights[s.outroWeight] || 900,
    logos: [["YouTube", s.outroYouTube], ["TikTok", s.outroTikTok], ["Twitch", s.outroTwitch]].filter((l) => l[1]).map((l) => l[0]),
    lineSize: s.outroLineSize, lineInk: s.outroLineInk, lineStroke: s.outroLineStroke, lineStrokeWidth: s.outroLineStrokeWidth,
    nameSize: s.outroNameSize, nameStrokeWidth: s.outroNameStrokeWidth, logoSize: s.outroLogoSize, logoStroke: s.outroLogoStroke, logoBorder: s.outroLogoBorder, scale: SCALE };
}
function hash(text) { let h = 5381; for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0; return h.toString(16); }
function file(folder, settings) {
  const o = options(settings), target = path.join(folder, "Outro-" + hash("1" + JSON.stringify(o)) + ".tga");
  if (!disk.existsSync(target)) { disk.mkdirSync(folder, { recursive: true }); disk.writeFileSync(target, outroArt(1920, 1080, o).bytes); }
  return target;
}
function preview(canvas, settings) {
  const art = outroArt(480, 270, options(settings)), g = canvas.getContext("2d"), image = g.createImageData(480, 270);
  for (let i = 0; i < 480 * 270 * 4; i += 4) { image.data[i] = art.bytes[18 + i + 2]; image.data[i + 1] = art.bytes[18 + i + 1]; image.data[i + 2] = art.bytes[18 + i]; image.data[i + 3] = 255; }
  g.putImageData(image, 0, 0);
}
const markup = `
    <section class="l-card"><strong>Outro</strong>
      <canvas id="lOutroCanvas" width="480" height="270"></canvas>
      <small>Wie bei den Shorts. Text, Farben und Logos änderst du im Tab Short unter Outro.</small>
      <div class="l-row"><label>Dauer (s) <input id="lOutroHold" type="number" min="1" max="20" step="0.5" value="5"></label></div>
      <button class="primary" id="lOutroInsert">Outro ans Videoende setzen</button></section>`;
module.exports = { file, preview, markup, options };
