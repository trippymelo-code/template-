// 0.2.21: Zeitbegrenzter Auto-Import (--watch --duration 90) in Memes & Sounds ohne manuelles Start.cmd/Stopp.cmd.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { JSDOM } = require("jsdom");

const outputsDir = path.resolve(__dirname, "../..");

test("Meme- und Sound-Importer beenden sich mit --watch --duration 1 automatisch selbst", t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-autoimp-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const memeDir = path.join(tmp, "memes");
  const soundDir = path.join(tmp, "sounds");
  fs.mkdirSync(memeDir, { recursive: true });
  fs.mkdirSync(soundDir, { recursive: true });
  fs.copyFileSync(path.join(outputsDir, "07 Meme Library", "import.cjs"), path.join(memeDir, "import.cjs"));
  fs.copyFileSync(path.join(outputsDir, "09 Sound Library", "import.cjs"), path.join(soundDir, "import.cjs"));

  // Beide Importer müssen (mit isoliertem USERPROFILE) nach ~1 s sauber terminieren, watching=false schreiben und Import.pid entfernen
  const isoEnv = { ...process.env, USERPROFILE: tmp };
  execFileSync("node", [path.join(memeDir, "import.cjs"), "--watch", "--duration", "1"], { cwd: memeDir, env: isoEnv, timeout: 10000 });
  const mStatus = JSON.parse(fs.readFileSync(path.join(memeDir, "Status.json"), "utf8"));
  assert.equal(mStatus.watching, false, "Meme-Importer hat sich selbst beendet");
  assert.equal(fs.existsSync(path.join(memeDir, "Import.pid")), false, "Meme Import.pid aufgeräumt");

  execFileSync("node", [path.join(soundDir, "import.cjs"), "--watch", "--duration", "1"], { cwd: soundDir, env: isoEnv, timeout: 10000 });
  const sStatus = JSON.parse(fs.readFileSync(path.join(soundDir, "Status.json"), "utf8"));
  assert.equal(sStatus.watching, false, "Sound-Importer hat sich selbst beendet");
  assert.equal(fs.existsSync(path.join(soundDir, "Import.pid")), false, "Sound Import.pid aufgeräumt");
});

test("Panel Memes & Sounds: Button ▶ Import (90 s) und ↻ Aktualisieren starten den zeitbegrenzten Import", async t => {
  const panel = path.resolve(__dirname, "../panel");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-panel-autoimp-"));
  const memeDir = path.join(tmp, "memes");
  const soundDir = path.join(tmp, "sounds");
  fs.mkdirSync(memeDir, { recursive: true });
  fs.mkdirSync(soundDir, { recursive: true });
  fs.writeFileSync(path.join(memeDir, "import.cjs"), "");
  fs.writeFileSync(path.join(memeDir, "Katalog.json"), "[]");
  fs.writeFileSync(path.join(soundDir, "import.cjs"), "");
  fs.writeFileSync(path.join(soundDir, "Katalog.json"), "[]");

  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), { runScripts: "outside-only", url: "https://panel.invalid" });
  const w = dom.window;
  t.after(() => { w.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  const spawns = [];
  w.cep_node = {
    require(name) {
      if (name === "child_process") {
        return { spawn(exe, args, opts) { spawns.push({ exe, args, cwd: opts.cwd }); return { on() {}, unref() {} }; } };
      }
      return require(name);
    }
  };
  w.__adobe_cep__ = { evalScript(code, cb) { cb(JSON.stringify({ ok: true, value: {} })); } };
  w.localStorage.setItem("trippy.memeFolder", memeDir);
  w.localStorage.setItem("trippy.soundFolder", soundDir);

  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, { once: true }));
  const by = id => w.document.getElementById(id);

  const lastArgs = () => JSON.parse(JSON.stringify(spawns.at(-1).args));

  // Memes-Tab: ▶ Import (90 s) und ↻ Aktualisieren
  by("tabMemes").click();
  by("mStartImport").click();
  assert.deepEqual(lastArgs(), [path.join(memeDir, "import.cjs"), "--watch", "--duration", "90"]);
  assert.match(by("status").textContent, /Meme-Import gestartet \(90 s/);

  by("mReload").click();
  assert.deepEqual(lastArgs(), [path.join(memeDir, "import.cjs"), "--watch", "--duration", "90"]);
  assert.match(by("status").textContent, /Import läuft 90 s/);

  // Sounds-Tab: ▶ Import (90 s) und ↻ Aktualisieren
  by("tabSounds").click();
  by("sStartImport").click();
  assert.deepEqual(lastArgs(), [path.join(soundDir, "import.cjs"), "--watch", "--duration", "90"]);
  assert.match(by("status").textContent, /Sound-Import gestartet \(90 s/);

  by("sReload").click();
  assert.deepEqual(lastArgs(), [path.join(soundDir, "import.cjs"), "--watch", "--duration", "90"]);
  assert.match(by("status").textContent, /Import läuft 90 s/);
});

// Run the standalone importers with redirected shell folders and no access to real exports.
test("Windows: beide Importer lesen umgeleitete Downloads, Sounds auch den OneDrive-Desktop",
  {skip:process.platform!=="win32"},t=>{
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-folders-"));
    t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
    const dirs={Desktop:path.join(tmp,"OneDrive","Desktop"),Downloads:path.join(tmp,"Downloads Müller")};
    const preload=path.join(tmp,"folders.cjs");
    fs.writeFileSync(preload,`
      const fs=require("node:fs"), os=require("node:os");
      os.homedir=()=>__dirname;
      os.userInfo=()=>({homedir:__dirname});
      require("node:child_process").execFileSync=()=>process.env.TEST_DIRS;
      const exists=fs.existsSync;
      fs.existsSync=file=>{
        fs.appendFileSync("paths.log",String(file)+"\\n");
        return exists(file);
      };
    `);
    for(const name of ["07 Meme Library","09 Sound Library"]){
      const cwd=path.join(tmp,name);
      fs.mkdirSync(cwd);
      fs.copyFileSync(path.join(outputsDir,name,"import.cjs"),path.join(cwd,"import.cjs"));
      execFileSync(process.execPath,["-r",preload,"import.cjs"],{cwd,env:{...process.env,TEST_DIRS:JSON.stringify(dirs)}});
      const paths=fs.readFileSync(path.join(cwd,"paths.log"),"utf8").split("\n");
      const sound=name.startsWith("09");
      assert.ok(paths.includes(path.join(dirs.Downloads,sound?"TrippySounds":"DiscordExport")));
      if(sound)assert.ok(paths.includes(path.join(dirs.Desktop,"TrippySounds")));
    }
  });
