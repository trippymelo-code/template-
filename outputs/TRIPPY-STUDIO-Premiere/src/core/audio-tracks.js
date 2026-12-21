// 0.2.31: Zuordnung der Tonspuren einer Quelle (Index ab 0: A1 = 0).
// OBS-Standard, vom Nutzer in Premiere bestätigt: A1 Gameplay, A2 Stream Mix, A3 Mikrofon.
const OBS = { voice: 2, mix: 1 };
const label = (index) => "A" + (index + 1);

function detect(layout) {
  const occupied = Array.isArray(layout?.occupied) ? layout.occupied : [];
  if (occupied.length < 2) return { mode: "whole" };
  if (layout.parallel && occupied.join() === "0,1,2") return { mode: "split", ...OBS };
  return { mode: "ask" };
}
// Merkt eine manuelle Wahl nur für dieselbe Quelle mit derselben Spurbelegung.
function sourceKey(source) {
  const l = source?.audioLayout;
  return [source?.projectId, source?.path, l?.occupied?.join(), !!l?.parallel].join("|");
}
function validate(choice, layout) {
  if (!choice || choice.mode === "ask")
    throw Error("Tonspuren sind nicht eindeutig. Unter „Tonspuren“ die Stimme wählen oder „Gesamtton“ einstellen.");
  if (choice.mode === "whole") return null;
  const has = (n) => layout.occupied.includes(n);
  const mix = Number.isInteger(choice.mix) ? choice.mix : null;
  if (!has(choice.voice)) throw Error("Die gewählte Stimmspur ist in der Quelle leer.");
  if (mix !== null && !has(mix)) throw Error("Die gewählte Stream-Mix-Spur ist in der Quelle leer.");
  if (mix === choice.voice) throw Error("Stimme und Stream Mix müssen verschiedene Spuren sein.");
  return { voice: choice.voice, mix, occupied: layout.occupied.slice() };
}
function describe(choice, layout) {
  if (choice.mode === "ask") return "Nicht eindeutig. Bitte die Stimmspur wählen.";
  if (choice.mode === "whole") return "Der Short bekommt den Gesamtton auf A1.";
  const game = layout.occupied.filter((n) => n !== choice.voice && n !== choice.mix).map(label);
  return (game.length ? game.join(" + ") + " → A1 Gameplay · " : "") + label(choice.voice) + " → A2 Stimme" +
    (Number.isInteger(choice.mix) ? " · " + label(choice.mix) + " → A6 Stream Mix" : "");
}
module.exports = { detect, sourceKey, validate, describe, label };
