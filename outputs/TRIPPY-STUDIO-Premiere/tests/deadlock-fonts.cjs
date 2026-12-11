// 0.2.5: Deadlock-Schriften: Liste in src/assets passt zu den Dateien in panel/fonts/deadlock.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("fs"),path=require("path");
test("Jede Deadlock-Schrift der Auswahl liegt als Datei bei, alphabetisch sortiert",()=>{
  global.window={require};
  const {scan}=require("../src/fonts");
  const dir=path.join(__dirname,"../panel/fonts/deadlock"),found=new Set();
  for(const f of fs.readdirSync(dir))for(const x of scan(path.join(dir,f)))found.add(x.family);
  const list=require("../src/assets/deadlock-fonts.json");
  assert.deepEqual([...found].sort((a,b)=>a.localeCompare(b,"de")),list);
  assert.deepEqual([...list].sort((a,b)=>a.localeCompare(b,"de")),list);
  assert.match(fs.readFileSync(path.join(__dirname,"../Install-Fonts.ps1"),"utf8"),/panel\\fonts\\deadlock/);
});
