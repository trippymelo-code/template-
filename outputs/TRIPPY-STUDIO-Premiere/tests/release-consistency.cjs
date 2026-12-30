const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const premiereDir = path.join(__dirname, "..");
const repoDir = path.join(premiereDir, "../..");
const read = (file) => fs.readFileSync(path.join(premiereDir, file), "utf8");
const version = JSON.parse(read("package.json")).version;

function sameVersion(file, label, text, pattern) {
  const found = text.match(pattern)?.[1];
  assert.ok(found, `${file}: ${label} nicht gefunden. Format geändert? Dann diesen Test anpassen.`);
  assert.equal(found, version, `${file}: ${label} ist ${found}, package.json sagt ${version}. Auf ${version} angleichen.`);
}

test("Version ist in allen Paketdateien gleich", () => {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const lock = JSON.parse(read("package-lock.json"));
  assert.equal(lock.version, version, "package-lock.json: version angleichen (npm install --package-lock-only)");
  assert.equal(lock.packages[""].version, version, 'package-lock.json: packages[""].version angleichen (npm install --package-lock-only)');

  const manifest = read("panel/CSXS/manifest.xml");
  sameVersion("panel/CSXS/manifest.xml", "ExtensionBundleVersion", manifest, /ExtensionBundleVersion="([^"]+)"/);
  sameVersion("panel/CSXS/manifest.xml", "Extension Version", manifest, /<Extension\s+Id="[^"]+"\s+Version="([^"]+)"/);
  sameVersion("panel/index.html", "#appVersion", read("panel/index.html"), /id="appVersion"[^>]*>v([\d.]+)</);

  const guide = read("ANLEITUNG.txt");
  sameVersion("ANLEITUNG.txt", "Titelzeile", guide, /^\uFEFF?TRIPPY STUDIO ([\d.]+)/);
  sameVersion("ANLEITUNG.txt", "oberster Eintrag „Neu in“", guide, /^Neu in ([\d.]+)/m);
});

// Das Panel-ZIP enthält die Tests, aber weder README noch docs.
const inRepo = fs.existsSync(path.join(repoDir, "AGENTS.md"));

test("Doku nennt die aktuelle Version", { skip: !inRepo && "nur im Repository, nicht im Panel-ZIP" }, () => {
  const doc = (file) => fs.readFileSync(path.join(repoDir, file), "utf8");
  sameVersion("docs/Technik.md", "Überschrift", doc("docs/Technik.md"), /^\uFEFF?# .*?(\d+\.\d+\.\d+)/);
  sameVersion("docs/Praxis.md", "„gilt für“", doc("docs/Praxis.md"), /gilt für \[(\d+\.\d+\.\d+)\]/);
  sameVersion("docs/Pruefung.md", "oberster Eintrag", doc("docs/Pruefung.md"), /\[v(\d+\.\d+\.\d+)\]/);
  // README und Roadmap dürfen stabile Version und Vorabversion nebeneinander nennen.
  const mentions = new RegExp(`(?<![\\d.])${version.replaceAll(".", "\\.")}(?!\\.?\\d)`);
  for (const file of ["README.md", "Roadmap.md"]) {
    assert.match(doc(file), mentions, `${file}: Version ${version} wird nicht genannt`);
  }
});

const lineEndings = {
  "panel/index.html": "LF",
  "panel/panel.js": "LF",
  "panel/CSXS/manifest.xml": "CRLF",
  "src/main.js": "CRLF"
};

for (const [file, expected] of Object.entries(lineEndings)) {
  test(`Zeilenenden: ${file} ist durchgehend ${expected}`, () => {
    const text = read(file);
    const crlf = text.split("\r\n").length - 1;
    const lf = text.split("\n").length - 1 - crlf;
    assert.ok(crlf + lf > 0, `${file}: keine Zeilenumbrüche gefunden`);
    const wrong = expected === "LF" ? crlf : lf;
    assert.equal(wrong, 0,
      `${file}: ${wrong} Zeilen mit falschem Zeilenende (LF ${lf}, CRLF ${crlf}). ` +
      "core.autocrlf muss false sein; kein sed -i auf CRLF-Dateien.");
  });
}
