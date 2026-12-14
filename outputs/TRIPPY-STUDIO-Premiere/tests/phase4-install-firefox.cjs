// Phase 4: Automatisierte Installation (ein Durchgang, Ordner + Start-JSONs) und Firefox-Exporter-Variante.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const rootDir = path.resolve(__dirname, "../..");
const exporterDir = path.join(rootDir, "trippy-exporter");

test("Firefox-Exporter: manifest.firefox.json valide, Gecko-ID und Background-Scripts gesetzt", () => {
  const ffPath = path.join(exporterDir, "manifest.firefox.json");
  assert.ok(fs.existsSync(ffPath), "manifest.firefox.json fehlt");
  const ff = JSON.parse(fs.readFileSync(ffPath, "utf8"));
  const brave = JSON.parse(fs.readFileSync(path.join(exporterDir, "manifest.json"), "utf8"));
  assert.equal(ff.manifest_version, 3);
  assert.equal(ff.version, brave.version);
  assert.deepEqual(ff.permissions, brave.permissions);
  assert.deepEqual(ff.host_permissions, brave.host_permissions);
  assert.deepEqual(ff.content_scripts, brave.content_scripts);
  assert.deepEqual(ff.background.scripts, ["parse.js", "background.js"]);
  assert.equal(ff.background.service_worker, undefined);
  assert.ok(ff.browser_specific_settings?.gecko?.id, "gecko.id gesetzt");
});

test("Firefox-Exporter: background.js läuft ohne importScripts (Background-Scripts-Modus) und nutzt Blob-URL", async () => {
  const listeners = [], downloads = [];
  const manifest = JSON.parse(fs.readFileSync(path.join(exporterDir, "manifest.firefox.json"), "utf8"));
  const chrome = {
    runtime: { id: "ff-id", lastError: null, onMessage: { addListener: f => listeners.push(f) }, getManifest: () => manifest },
    downloads: { download: (o, cb) => { downloads.push(o); cb(42); } },
    tabs: {},
    action: {}
  };
  const ctx = {
    chrome,
    URL: { createObjectURL: () => "blob:trippy-test", revokeObjectURL: () => {} },
    Blob,
    AbortController,
    setTimeout: fn => { fn(); return 0; },
    clearTimeout: () => {},
    console
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  // Wie Firefox background.scripts: zuerst parse.js, dann background.js ohne importScripts
  vm.runInContext(fs.readFileSync(path.join(exporterDir, "parse.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(exporterDir, "background.js"), "utf8"), ctx);
  assert.equal(listeners.length, 3);
  const res = await ctx.save({ format: "trippy-sounds", sounds: [] });
  assert.match(res, /^TrippySounds\/sounds_.*\.json$/);
  assert.equal(downloads[0].url, "blob:trippy-test");
});

test("Komplettpaket Install.bat: richtet alle Ordner, Start-JSONs und Brave+Firefox-Exporter ohne choice ein", t => {
  if (process.platform !== "win32") return;
  const batText = fs.readFileSync(path.join(rootDir, "Komplettpaket", "Install.bat"), "utf8");
  assert.doesNotMatch(batText, /\bchoice\b/i, "Kein interaktiver choice-Prompt mehr");
  assert.match(batText, /--no-pause/, "Ruft Premiere Install.bat ohne Pause auf");

  // Isolierte Testumgebung mit --tools-only (verändert niemals %APPDATA% oder echten Desktop!)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-install-p4-"));
  const fakeHome = path.join(tmp, "home");
  const pkg = path.join(tmp, "pkg");
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  fs.mkdirSync(path.join(fakeHome, "OneDrive", "Desktop"), { recursive: true });
  fs.mkdirSync(path.join(fakeHome, "Meine Downloads"), { recursive: true });
  fs.mkdirSync(path.join(pkg, "Premiere", "panel"), { recursive: true });
  fs.mkdirSync(path.join(pkg, "07 Meme Library"), { recursive: true });
  fs.mkdirSync(path.join(pkg, "09 Sound Library"), { recursive: true });
  fs.mkdirSync(path.join(pkg, "08 Deadlock Essentials", "Tools"), { recursive: true });
  fs.mkdirSync(path.join(pkg, "trippy-exporter"), { recursive: true });

  fs.copyFileSync(path.join(rootDir, "Komplettpaket", "Install.bat"), path.join(pkg, "Install.bat"));
  fs.copyFileSync(path.join(rootDir, "TRIPPY-STUDIO-Premiere", "Studio-Pfade.ps1"), path.join(pkg, "Premiere", "Studio-Pfade.ps1"));
  fs.copyFileSync(path.join(rootDir, "TRIPPY-STUDIO-Premiere", "Install.bat"), path.join(pkg, "Premiere", "Install.bat"));
  fs.copyFileSync(path.join(rootDir, "TRIPPY-STUDIO-Premiere", "Install-Fonts.ps1"), path.join(pkg, "Premiere", "Install-Fonts.ps1"));
  fs.writeFileSync(path.join(pkg, "Premiere", "panel", "panel.js"), "// stub");

  for (const f of ["Start.cmd", "Stopp.cmd", "import.cjs"]) {
    fs.copyFileSync(path.join(rootDir, "07 Meme Library", f), path.join(pkg, "07 Meme Library", f));
    fs.copyFileSync(path.join(rootDir, "09 Sound Library", f), path.join(pkg, "09 Sound Library", f));
  }
  fs.copyFileSync(path.join(rootDir, "09 Sound Library", "Einstellungen.json"), path.join(pkg, "09 Sound Library", "Einstellungen.json"));
  for (const f of ["Start.html", "Paketmanager.cmd"]) {
    fs.copyFileSync(path.join(rootDir, "08 Deadlock Essentials", f), path.join(pkg, "08 Deadlock Essentials", f));
  }
  for (const f of ["library.py", "manager.py", "export.py", "panel_sync.py"]) {
    fs.copyFileSync(path.join(rootDir, "08 Deadlock Essentials", "Tools", f), path.join(pkg, "08 Deadlock Essentials", "Tools", f));
  }
  fs.writeFileSync(path.join(pkg, "08 Deadlock Essentials", "Tools", "cli-windows-x64.zip"), "stub");
  for (const f of ["manifest.json", "manifest.firefox.json", "background.js", "content.js", "launch.js", "parse.js", "popup.html", "popup.js", "README.md"]) {
    fs.copyFileSync(path.join(exporterDir, f), path.join(pkg, "trippy-exporter", f));
  }

  execFileSync("cmd.exe", ["/c", path.join(pkg, "Install.bat"), "--tools-only"], {
    env: { ...process.env, USERPROFILE: fakeHome,
      TRIPPY_DESKTOP: path.join(fakeHome,"OneDrive","Desktop"), TRIPPY_DOWNLOADS: path.join(fakeHome,"Meine Downloads") },
    stdio: "pipe"
  });

  const studio = path.join(fakeHome, "OneDrive", "Desktop", "TRIPPY STUDIO - Lokale Daten", "01 Studio");
  assert.ok(fs.existsSync(path.join(studio, "07 Meme Library", "Katalog.json")), "Meme Katalog.json angelegt");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(studio, "07 Meme Library", "Katalog.json"), "utf8")), []);
  assert.ok(fs.existsSync(path.join(studio, "07 Meme Library", "Papierkorb")), "Meme Papierkorb angelegt");
  assert.ok(fs.existsSync(path.join(studio, "09 Sound Library", "Katalog.json")), "Sound Katalog.json angelegt");
  assert.ok(fs.existsSync(path.join(studio, "09 Sound Library", "Einstellungen.json")), "Sound Einstellungen.json angelegt");
  assert.ok(fs.existsSync(path.join(studio, "09 Sound Library", "Eingang")), "Sound Eingang angelegt");
  assert.ok(fs.existsSync(path.join(studio, "09 Sound Library", "Medien")), "Sound Medien angelegt");
  assert.ok(fs.existsSync(path.join(fakeHome, "Meine Downloads", "DiscordExport")), "Downloads\\DiscordExport angelegt");
  assert.ok(fs.existsSync(path.join(fakeHome, "Meine Downloads", "TrippySounds")), "Downloads\\TrippySounds angelegt");

  const braveManifest = JSON.parse(fs.readFileSync(path.join(studio, "trippy-exporter", "manifest.json"), "utf8"));
  const ffManifest = JSON.parse(fs.readFileSync(path.join(studio, "trippy-exporter-firefox", "manifest.json"), "utf8"));
  assert.equal(braveManifest.background.service_worker, "background.js");
  assert.deepEqual(ffManifest.background.scripts, ["parse.js", "background.js"]);
});
