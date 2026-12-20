const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { JSDOM } = require("jsdom");

test("Memes: Zwischenablage, Katalog, Favoriten, Suche und Übergabe an V11", async t => {
  const panel = path.resolve(__dirname, "../panel");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trippy-memes-"));
  const dom = new JSDOM(fs.readFileSync(path.join(panel, "index.html"), "utf8"), {
    runScripts: "outside-only", url: "https://panel.invalid"
  });
  const w = dom.window;
  t.after(() => {
    w.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let protectedPaths = [];
  const calls = [];
  const launches = [];
  const execCalls = [];
  w.cep_node = { require(name) {
    if (name === "child_process") return {
      spawn(exe, args) {
        launches.push([exe, args[0]]);
        return {on() {}, unref() {}};
      },
      execFile(exe, args, opts, cb) {
        execCalls.push([exe, args]);
        cb(null, JSON.stringify({ checked: 5, moved: 2, trash: "Windows-Papierkorb", errors: [], matches: [] }), "");
      }
    };
    if (name === "process") return {env: {ProgramFiles: dir}};
    return require(name);
  }};
  const brave = path.join(dir, "BraveSoftware", "Brave-Browser", "Application", "brave.exe");
  fs.mkdirSync(path.dirname(brave), { recursive: true });
  fs.writeFileSync(brave, "");
  w.localStorage.setItem("trippy.memeFolder", dir);
  w.__adobe_cep__ = { evalScript(code, cb) {
    calls.push(code);
    if (code.includes(".mediaPaths(")) return cb(JSON.stringify({ok:true,value:protectedPaths}));
    if (code.includes(".meme(")) return cb(JSON.stringify({ok:true,value:{clipNodeId:"M1",scale:100}}));
    if (code.includes(".memeScale(")) return cb(JSON.stringify({ok:true,value:{clipNodeId:"M1",scale:380}}));
    cb(JSON.stringify({ok:true, value:{ projectId:"P1", seqId:"S1", isShort:true, playhead:2 }}));
  }};
  const by = id => w.document.getElementById(id);
  const input = (id, value) => {
    by(id).value = value;
    by(id).dispatchEvent(new w.Event("input"));
  };
  w.eval(fs.readFileSync(path.join(panel, "panel.js"), "utf8"));
  await new Promise(resolve => w.addEventListener("load", resolve, {once:true}));
  by("tabMemes").click();
  assert.equal(by("mEmpty").hidden, false);
  assert.equal(calls.length, 0);
  assert.equal(launches.length, 0);
  assert.equal(by("mChannel").options.length, 3);
  by("mChannel").selectedIndex = 2;
  by("mChannel").dispatchEvent(new w.Event("change"));
  by("mDiscord").click();
  assert.deepEqual(launches, [[brave, "https://discord.com/channels/1231286446472691825/1231286447131328544#trippy-export"]]);
  const event = new w.Event("paste");
  const image = new w.File(["image"], "Lash.png", {type:"image/png"});
  Object.defineProperty(event, "clipboardData", {value:{files:[image,image]}});
  w.document.dispatchEvent(event);
  for (let i=0; i<50 && !by("mGrid").children.length; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(by("mGrid").children.length, 1, by("status").textContent);
  assert.equal(fs.readdirSync(path.join(dir, "Import")).length, 1);
  by("mStar").click();
  input("mTags", "Clutch");
  by("mFav").click();
  input("mSearch", "haze");
  assert.equal(by("mOptions").hidden, true);
  input("mSearch", "lash clutch");
  // 0.2.28: keine automatische Auswahl mehr – wie im Panel erst anklicken.
  assert.equal(by("mOptions").hidden, true);
  by("mGrid").children[0].click();
  assert.equal(by("mOptions").hidden, false);
  assert.equal(by("mRange"), null);
  assert.equal(by("mScale"), null);
  assert.equal(by("mLive").hidden, true);
  input("mDuration","3.5");
  by("mInsert").click();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.match(calls.at(-1), /TrippyStudioCEP\.meme\("P1","S1",/);
  assert.match(calls.at(-1), /"scale":100,"duration":3.5/);
  assert.equal(by("mLive").hidden, false);
  assert.equal(by("mLiveScale").value, "100");
  input("mLiveRange", "380");
  assert.equal(by("mLiveScale").value, "380");
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.match(calls.at(-1), /TrippyStudioCEP\.memeScale\("P1","S1",/);
  assert.match(calls.at(-1), /"clipNodeId":"M1"/);
  assert.match(calls.at(-1), /"scale":380/);
  fs.writeFileSync(path.join(dir, "import.cjs"), "");
  by("mDedupe").click();
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(execCalls.length, 1);
  assert.ok(execCalls[0][1].includes("--dedupe-images"));
  assert.ok(execCalls[0][1].includes("--allow-running"));
  assert.match(by("status").textContent, /2 doppelte Memes in den Windows-Papierkorb/);
  by("mQuick").children[1].click();
  assert.equal(by("mGrid").children.length,0);
  assert.equal(by("mChannel").selectedIndex,0);
  by("mQuick").children[0].click();
  const click = async id => { by(id).click(); await new Promise(resolve=>setTimeout(resolve,30)); };
  await click("mClean");
  assert.equal(by("mGrid").children.length,1);
  by("mFav").click();
  by("mGrid").children[0].click();
  by("mStar").click();
  protectedPaths = [path.join(dir,"Import",fs.readdirSync(path.join(dir,"Import"))[0])];
  await click("mClean");
  assert.equal(by("mGrid").children.length,1);
  protectedPaths = [];
  await click("mClean");
  assert.equal(by("mGrid").children.length,0);
  await click("mRestore");
  assert.equal(by("mGrid").children.length,1);
  by("tabShort").click();
  assert.equal(by("memes").hidden, true);
  by("tabMemes").click();
  assert.equal(by("mTags").value, "Clutch");
});
