// 0.2.4: Alte Bildfassungen aufräumen. Jede Live-Änderung schreibt ein neues Bild mit Zeitstempel
// (z. B. mxhky6zp_Hook.tga), weil Premiere ein geändertes Bild unter gleichem Namen nicht neu lädt.
// Geprüft werden das Aufräum-Modul, der Hostbefehl mediaPaths und der Knopf im ausgelieferten Panel.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),vm=require("node:vm");
const cleanup=require("../src/cleanup");

const BASE=Date.UTC(2026,11,12);
const stamp=n=>(BASE+n*1000).toString(36);
function folder(names){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-clean-"));
  for(const n of names)fs.writeFileSync(path.join(dir,n),Buffer.alloc(100,1));
  return dir;
}
const left=dir=>fs.readdirSync(dir).sort();

test("Zeitstempel-Fassungen werden erkannt, feste Dateien nicht",()=>{
  assert.deepEqual(cleanup.versionOf(stamp(1)+"_Hook.tga")?.group,"Hook.tga");
  assert.deepEqual(cleanup.versionOf("Hook_"+stamp(2)+".tga")?.group,"Hook.tga");
  assert.deepEqual(cleanup.versionOf(stamp(3)+"_Item-Rahmen.tga")?.group,"Item-Rahmen.tga");
  for(const n of ["Hook.tga","Branding.tga","Item-Rahmen.tga","Flash_1080x1920.tga","Einstellungen.json",
    "Hook.srt","SHORT_x_Classic_001.xml",stamp(1)+"_Hook.mogrt","abcdefgh_Hook.tga"])
    assert.equal(cleanup.versionOf(n),null,n);
});

test("Je Ebene bleiben die letzten 3 Fassungen, ältere werden gelöscht",()=>{
  const hooks=[1,2,3,4,5].map(n=>stamp(n)+"_Hook.tga"),brands=[1,2].map(n=>stamp(n)+"_Branding.tga");
  const dir=folder([...hooks,...brands,"Hook.tga","Branding.tga","Einstellungen.json","Hook_"+stamp(6)+".tga"]);
  const r=cleanup.prune(fs,path,dir);
  assert.equal(r.files,3);
  assert.equal(r.bytes,300);
  assert.deepEqual(left(dir),[...brands,hooks[3],hooks[4],"Branding.tga","Einstellungen.json","Hook.tga","Hook_"+stamp(6)+".tga"].sort());
});

test("Was die Timeline noch benutzt, bleibt auch als ältere Fassung",()=>{
  const hooks=[1,2,3,4,5].map(n=>stamp(n)+"_Hook.tga");
  const dir=folder(hooks);
  const used=path.join(dir,hooks[0]).replace(/\\/g,"/").toUpperCase();
  const r=cleanup.prune(fs,path,dir,{protect:[used,null,undefined]});
  assert.equal(r.files,1);
  assert.deepEqual(left(dir),[hooks[0],hooks[2],hooks[3],hooks[4]].sort());
});

test("Ganzer Medienordner: alle Short-Ordner, andere Dateien bleiben unberührt",()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-root-"));
  for(const short of ["SHORT_a_001_x","SHORT_b_002_y"]){
    fs.mkdirSync(path.join(root,short));
    for(let n=1;n<=6;n++)fs.writeFileSync(path.join(root,short,stamp(n)+"_Outro.tga"),Buffer.alloc(50));
    fs.writeFileSync(path.join(root,short,"Outro.tga"),"x");
  }
  fs.writeFileSync(path.join(root,stamp(1)+"_Lose.tga"),"x");
  const r=cleanup.cleanTree(fs,path,root);
  assert.equal(r.files,6);
  assert.equal(r.bytes,300);
  assert.equal(fs.readdirSync(path.join(root,"SHORT_a_001_x")).length,4);
  assert.ok(fs.existsSync(path.join(root,stamp(1)+"_Lose.tga")),"oberste Ebene bleibt");
  assert.deepEqual(cleanup.cleanTree(fs,path,path.join(root,"fehlt")),{files:0,bytes:0,failed:0});
});

test("Aufräumen bricht nie eine Live-Änderung ab",()=>{
  const broken={readdirSync(){throw Error("kaputt");}};
  assert.deepEqual(cleanup.pruneSafe(broken,path,"C:\\x",[]),{files:0,bytes:0,failed:0});
  const dir=folder([1,2,3,4].map(n=>stamp(n)+"_Hook.tga"));
  const failing={...fs,readdirSync:fs.readdirSync,statSync:fs.statSync,unlinkSync(){throw Error("gesperrt");}};
  assert.deepEqual(cleanup.prune(failing,path,dir),{files:0,bytes:0,failed:1});
});

test("Meldung nennt Anzahl und Größe",()=>{
  assert.match(cleanup.summary({files:0,bytes:0,failed:0}),/Nichts aufzuräumen/);
  const t=cleanup.summary({files:12,bytes:2.5*1024*1024*1024,failed:1});
  assert.match(t,/12 alte Bildfassungen/);
  assert.match(t,/2,5 GB/);
  assert.match(t,/1 Datei/);
  assert.match(cleanup.summary({files:1,bytes:3*1024*1024,failed:0}),/1 alte Bildfassung gelöscht \(3,0 MB/);
});

test("Hostbefehl mediaPaths liefert alle Medienpfade des Projekts samt Unterordnern",()=>{
  const item=(name,p)=>({name,type:1,getMediaPath(){return p;}});
  const bin=(name,kids)=>({name,type:2,children:Object.assign(kids,{numItems:kids.length})});
  const rootItem=bin("root",[item("a","C:\\M\\a.tga"),bin("Ordner",[item("b","C:\\M\\b.tga"),item("seq","")]),item("c","C:\\M\\a.tga")]);
  const ctx=vm.createContext({app:{project:{documentID:"A",rootItem}},Folder:{},File:function(){},Time:function(){}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../panel/jsx/host.jsx"),"utf8"),ctx);
  const r=JSON.parse(vm.runInContext("TrippyStudioCEP.mediaPaths()",ctx));
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(r.value.sort(),["C:\\M\\a.tga","C:\\M\\b.tga"]);
});

test("Knopf „Medienordner aufräumen“ im ausgelieferten Panel",async()=>{
  const {JSDOM}=require("jsdom");
  const root=path.resolve(__dirname,"../panel");
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-panel-clean-"));
  const media=path.join(tmp,"Desktop","TRIPPY STUDIO - Lokale Daten","01 Studio","Short-Medien","Projekt-c40bf6cc"),short=path.join(media,"SHORT_t_001_z");
  fs.mkdirSync(short,{recursive:true});
  const names=[1,2,3,4,5].map(n=>stamp(n)+"_Hook.tga");
  for(const n of names)fs.writeFileSync(path.join(short,n),Buffer.alloc(1000));
  const dom=new JSDOM(fs.readFileSync(path.join(root,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"});
  const w=dom.window,calls=[];
  w.cep_node={require:n=>n==="os"?{...os,homedir:()=>tmp}:require(n)};
  w.__adobe_cep__={evalScript(code,cb){
    const method=code.match(/^TrippyStudioCEP\.(\w+)/)[1];calls.push(method);
    if(method==="project")return cb(JSON.stringify({ok:true,value:{id:"A",name:"Test",projectPath:path.join(tmp,"film.prproj"),documents:tmp,seqId:null}}));
    // Die Timeline benutzt noch die älteste Fassung, z. B. nach Strg+Z.
    if(method==="mediaPaths")return cb(JSON.stringify({ok:true,value:[path.join(short,names[0])]}));
    cb(JSON.stringify({ok:false,error:"unerwartet: "+method}));
  }};
  w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  const settle=()=>new Promise(r=>setTimeout(r,20));await settle();
  const button=[...w.document.querySelectorAll("button")].find(b=>b.textContent==="Medienordner aufräumen");
  assert.ok(button,"Knopf vorhanden");
  button.click();
  for(let i=0;i<20&&!/Bildfassung/.test(w.document.getElementById("status").textContent);i++)await settle();
  assert.deepEqual(calls,["project","mediaPaths"]);
  assert.deepEqual(fs.readdirSync(short).sort(),[names[0],names[2],names[3],names[4]].sort());
  assert.match(w.document.getElementById("status").textContent,/1 alte Bildfassung gelöscht/);
});
