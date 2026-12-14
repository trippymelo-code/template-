const { path } = require("./bridge");

function pickFolder(title, initial, normalize = false) {
  const chooser = typeof window !== "undefined" && window.cep && window.cep.fs;
  if (!chooser || typeof chooser.showOpenDialog !== "function") {
    throw Error("Ordnerwahl in dieser CEP-Sitzung nicht verfügbar.");
  }
  const choice = chooser.showOpenDialog(false, true, title, initial, []);
  if (choice.err) throw Error("CEP-Ordnerdialog meldet Fehler " + choice.err);
  const picked = choice.data && choice.data[0];
  if (!picked) return null;
  return normalize ? path.normalize(picked) : picked;
}

module.exports = { pickFolder };
