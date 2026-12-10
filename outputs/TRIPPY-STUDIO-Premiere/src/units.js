// 0.1.10: Anzeige in Pixeln wie in Premiere. Gespeichert wird weiterhin in Prozent,
// damit vorhandene Presets, OBS-Profile und Einstellungen.json unverändert lesbar bleiben.
// Bezug: "W"/"H" = Short-Leinwand, "SW"/"SH" = Quellvideo (Gameplay oder Kamera).
const axes = {
  itemX:"W",itemY:"H",itemSize:"W",itemLeft:"SW",itemRight:"SW",itemTop:"SH",itemBottom:"SH",
  gameX: "W", gameY: "H", camX: "W", camY: "H",
  titleX: "W", titleY: "H", brandX: "W", brandY: "H",
  camSize: "W", brandSize: "W",
  left: "SW", right: "SW", top: "SH", bottom: "SH",
};
const labels = {
  itemX:"Item-Box Mitte X (px)",itemY:"Item-Box Mitte Y (px)",itemSize:"Item-Box Breite (px im Short)",
  itemLeft:"Items links (px)",itemRight:"Items rechts (px)",itemTop:"Items oben (px)",itemBottom:"Items unten (px)",
  gameX: "Mitte X (px)", gameY: "Mitte Y (px)",
  left: "Crop links (px im Quellvideo)", right: "Crop rechts (px im Quellvideo)",
  top: "Crop oben (px im Quellvideo)", bottom: "Crop unten (px im Quellvideo)",
  camSize: "Facecam-Breite (px im Short)",
  camX: "Facecam-Position X (px)", camY: "Facecam-Position Y (px)",
  titleX: "Mitte X (px)", titleY: "Mitte Y (px)",
  brandSize: "Größe (Breite in px)", brandX: "Mitte X (px)", brandY: "Mitte Y (px)",
};
function round(v) {
  return Math.round(v * 10) / 10;
}
// dims: {W, H, SW, SH}
function size(key, dims) {
  return axes[key] ? dims[axes[key]] : 0;
}
function toDisplay(key, pct, dims) {
  const d = size(key, dims);
  return d ? round((pct * d) / 100) : pct;
}
function fromDisplay(key, value, dims) {
  const d = size(key, dims);
  return d ? (value * 100) / d : value;
}
module.exports = { axes, labels, toDisplay, fromDisplay, size, round };
