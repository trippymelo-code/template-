// 0.2.12: Discord- und Sound-Exporter sind eine Brave-Erweiterung („TRIPPY Exporter“ 2.0.0).
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("fs"),path=require("path"),vm=require("vm");
const dir=path.resolve(__dirname,"../../trippy-exporter");
const manifest=JSON.parse(fs.readFileSync(path.join(dir,"manifest.json"),"utf8"));

test("Nur noch eine Erweiterung im Repo, die alten Ordner sind weg",()=>{
  assert.equal(fs.existsSync(path.resolve(dir,"../discord-exporter")),false);
  assert.equal(fs.existsSync(path.resolve(dir,"../sound-exporter")),false);
  assert.equal(manifest.name,"TRIPPY Exporter (lokal)");
  assert.equal(manifest.version,"2.0.0");
});
test("Manifest: Rechte für beide Bereiche, Dateien vorhanden, Kanäle wie im Panel",()=>{
  assert.deepEqual(manifest.permissions,["activeTab","scripting","downloads"]);
  assert.deepEqual(manifest.host_permissions,["https://discord.com/*","https://www.myinstants.com/*"]);
  for(const file of ["background.js","popup.html","popup.js","content.js","launch.js","parse.js","README.md"])
    assert.ok(fs.existsSync(path.join(dir,file)),file);
  const channels=Object.keys(require("../src/discord-channels.json")).map(c=>"https://discord.com/channels/"+c+"*");
  assert.deepEqual(manifest.content_scripts[0].matches,channels);
});
test("Hintergrund: Discord-Downloads, Popup-Öffnen und Sound-Export hören alle mit",()=>{
  const listeners=[],downloads=[];
  const chrome={runtime:{id:"x",lastError:null,onMessage:{addListener:f=>listeners.push(f)},getManifest:()=>manifest},
    downloads:{download:(o,cb)=>{downloads.push(o);cb(1);}},tabs:{},action:{}};
  const parse=fs.readFileSync(path.join(dir,"parse.js"),"utf8");
  const ctx={chrome,URL,AbortController,setTimeout,clearTimeout,console};
  ctx.self=ctx;ctx.importScripts=()=>vm.runInContext(parse,ctx);
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(dir,"background.js"),"utf8"),ctx);
  assert.equal(listeners.length,3);
  let answer;
  for(const l of listeners)l({type:"DCE_DOWNLOAD",url:"https://cdn.invalid/a.gif",filename:"DiscordExport/x/chat.json"},{id:"x",tab:{id:1}},r=>answer=r);
  assert.deepEqual({...answer},{ok:true,error:null});
  assert.equal(downloads[0].filename,"DiscordExport/x/chat.json");
  let status;
  for(const l of listeners)l({type:"TSE_STATUS"},{id:"x"},r=>status=r);
  assert.equal(status.running,false);
  let refused;
  for(const l of listeners)l({type:"TSE_START",keys:["gibtsnicht"]},{id:"x"},r=>refused=r);
  assert.match(refused.error,/Kategorie/);
});
test("Firefox: parse.js über das Manifest, data:-Downloads als blob:",()=>{
  assert.deepEqual(manifest.background.scripts,["parse.js",manifest.background.service_worker]);
  assert.ok(manifest.browser_specific_settings.gecko.id);
  const listeners=[],downloads=[];
  const chrome={runtime:{id:"x",lastError:null,onMessage:{addListener:f=>listeners.push(f)},getManifest:()=>manifest},
    downloads:{download:(o,cb)=>{downloads.push(o);cb(1);}},tabs:{},action:{}};
  // Ereignisseite wie in Firefox: kein importScripts, aber URL.createObjectURL.
  const ctx=vm.createContext({chrome,URL,Blob,AbortController,setTimeout:()=>0,console});
  for(const file of manifest.background.scripts)vm.runInContext(fs.readFileSync(path.join(dir,file),"utf8"),ctx);
  assert.equal(vm.runInContext("typeof TrippySounds.exportSounds",ctx),"function");
  for(const l of listeners)l({type:"DCE_DOWNLOAD",url:"data:application/json;charset=utf-8,%7B%7D",filename:"DiscordExport/x/chat.json"},{id:"x",tab:{id:1}},()=>{});
  assert.match(downloads[0].url,/^blob:/);
});
test("Popup: zwei Bereiche ohne doppelte IDs, Auswahl folgt der geöffneten Seite",async()=>{
  const {JSDOM}=require("jsdom");
  const html=fs.readFileSync(path.join(dir,"popup.html"),"utf8");
  const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,"IDs doppelt: "+ids.filter((x,i)=>ids.indexOf(x)!==i));
  const open=async url=>{
    const dom=new JSDOM(html,{url:"https://erweiterung.invalid/popup.html",runScripts:"outside-only"});
    const w=dom.window;
    w.chrome={tabs:{query:async()=>[{id:1,url}]},runtime:{getManifest:()=>manifest,sendMessage:async()=>({running:false,text:"Bereit."})}};
    w.setInterval=()=>0;
    w.eval(fs.readFileSync(path.join(dir,"popup.js"),"utf8"));
    for(let i=0;i<10;i++)await new Promise(r=>setTimeout(r,5));
    return w;
  };
  const d=await open("https://discord.com/channels/1243977533133820045/1245526502901284935");
  assert.equal(d.document.getElementById("discord").hidden,false);
  assert.equal(d.document.getElementById("sounds").hidden,true);
  assert.equal(d.document.getElementById("start").textContent,"Für TRIPPY STUDIO exportieren");
  assert.equal(d.document.getElementById("fmt-json").checked,true);
  const s=await open("https://www.myinstants.com/de/index/de/");
  assert.equal(s.document.getElementById("sounds").hidden,false);
  assert.equal(s.document.getElementById("s-status").textContent,"Bereit.");
  s.document.getElementById("tab-discord").click();
  assert.equal(s.document.getElementById("discord").hidden,false);
  assert.equal(s.localStorage.getItem("trippy.exporter.tab"),"discord");
});
