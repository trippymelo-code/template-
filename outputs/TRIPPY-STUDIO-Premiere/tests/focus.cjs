const test = require("node:test");
const assert = require("node:assert/strict");
const {JSDOM} = require("jsdom");
const fs = require("node:fs"), path = require("node:path");
const read = file=>fs.readFileSync(path.join(__dirname,"../panel",file),"utf8");
const layout="trippy.focus.short.v1", library="trippy.library.v1";
function setup(t,initial) {
  const dom=new JSDOM(read("index.html"),{url:"https://preview.invalid",runScripts:"outside-only"});
  const w=dom.window,d=w.document,calls=[];
  t.after(()=>w.close());
  w.cep_node={require};
  w.HTMLMediaElement.prototype.pause=()=>{};
  w.matchMedia=query=>({matches:query.includes("min-width")});
  w.__adobe_cep__={evalScript(cmd,done){calls.push(cmd);done("");}};
  if(initial)w.localStorage.setItem(layout,initial);
  w.localStorage.setItem(library,JSON.stringify({version:1,last:{...require("../src/core/model").preset(),itemOn:true,itemScale:140},entries:[],profiles:[]}));
  w.eval(read("panel.js"));d.dispatchEvent(new w.Event("DOMContentLoaded"));
  const q=s=>d.querySelector(s);
  return {w,d,q,calls,raw:()=>w.localStorage.getItem(library)};
}
test("Fokus: Zuschnitt ist getrennt von Skalierung und Platzierung",t=>{
  const {q}=setup(t);
  for(const name of ["Item-Box","Facecam","Gameplay"]){
    const crop=q('[data-crop="'+name+'"]');
    assert.equal(crop.open,false);
    assert.equal(crop.querySelectorAll('input[type=text]').length,4);
  }
  for(const key of ["itemOn","itemScale","itemX","itemY","gameX","gameY","zoom","camSize","camX","camY"]){
    const input=key==="itemOn" ? q('[data-reset-key="itemOn"]').parentElement.querySelector('input[type=checkbox]') : q('[data-setting="'+key+'"]');
    assert.ok(input,key);assert.equal(input.closest("details.crop"),null);
  }
});
test("Fokus: Crop bleibt beim Rendern erhalten, Layout-Reset lässt Video und Host in Ruhe",async t=>{
  const {w,q,calls,raw}=setup(t);
  const before=raw(),crop=q('[data-crop="Item-Box"]');
  crop.open=true;
  await new Promise(resolve=>w.setTimeout(resolve,10));
  q("#swapPanes").click();
  q("#fineButton").click();q("#fineButton").click();
  assert.equal(q('[data-crop="Item-Box"]'),crop);
  const next=setup(t,w.localStorage.getItem(layout));
  assert.equal(next.q('[data-crop="Item-Box"]').open,true);
  assert.ok(next.q("#columns").classList.contains("flipped"));
  q("#resetLayout").click();
  assert.equal(q('[data-crop="Item-Box"]').open,false);
  assert.equal(raw(),before);assert.deepEqual(calls,[]);
});
test("Fokus: Größe per Tastatur, obere und untere Grenzen, Neustart",t=>{
  const {w,q}=setup(t,'{"split":-33,"editing":99999,"finePane":12}');
  assert.equal(q("#finePane").style.height,"180px");
  assert.equal(q("#editing").style.height,"1600px");
  // jsdom does not calculate layout dimensions.
  Object.defineProperty(q("#finePane"),"offsetHeight",{get(){return parseInt(this.style.height,10);}});
  q("#finePane .heightGrip").dispatchEvent(new w.KeyboardEvent("keydown",{key:"ArrowDown"}));
  assert.equal(q("#finePane").style.height,"200px");
  assert.equal(JSON.parse(w.localStorage.getItem(layout)).finePane,200);
  assert.equal(q("#divider").getAttribute("aria-valuenow"),"25");
});
test("Fokus: Drag-Abbruch tauscht nichts, Loslassen im Ziel tauscht die Spalten",t=>{
  const {w,q}=setup(t,"invalid");
  const title=q("#editing .paneTitle");
  q("#finePane").getBoundingClientRect=()=>({left:310,right:600,top:0,bottom:400});
  const send=type=>title.dispatchEvent(new w.PointerEvent(type,{pointerId:1,button:0,clientX:350,clientY:100}));
  send("pointerdown");send("pointermove");send("pointerup");
  assert.ok(!q("#columns").classList.contains("flipped"));
  q("#layoutEdit").click();
  send("pointerdown");send("pointermove");send("pointercancel");
  assert.ok(!q("#columns").classList.contains("flipped"));
  send("pointerdown");send("pointermove");send("pointerup");
  assert.ok(q("#columns").classList.contains("flipped"));
});
test("Fokus: alle sechs Seiten, Ausgabe und Presets ausschließlich in Einstellungen",t=>{
  const {q,d}=setup(t);
  assert.equal(d.querySelectorAll("#tabs button").length,6);
  q("#tabPreferences").click();
  assert.equal(q("#preferences").hidden,false);
  for(const id of ["timeline","loadShort","shortForm","aspect","outputSettings","presets"]){
    assert.ok(q("#preferences #"+id),id);assert.equal(q("#fine #"+id),null);
  }
  assert.ok(q("#editing #look"));
  assert.equal(q('#settings [data-dock="Ausgabe"]'),null);
});
test("Fokus: Import in Verwaltung, Bereiche pro Tab unabhängig verschiebbar und rücksetzbar",t=>{
  const {w,q,calls,raw}=setup(t);
  const before=raw();
  for(const [tab,id] of [["memes","mImport"],["sounds","sAdd"]]){
    assert.equal(q("#"+tab+" .top #"+id),null);
    const block=q("#"+tab+" [data-dock='Verwaltung'] #"+id).closest("details");
    assert.equal(block.open,false);
    if (tab==="sounds") assert.ok(q("#sounds .top .dockBlock").querySelector("#sWave"));
    assert.ok(block.querySelector("#"+id));assert.ok(block.querySelector("#"+id[0]+"Reload"));
  }
  q("#layoutEdit").click();
  for(const tab of ["effects","memes","sounds","assets","preferences"]){
    const block=q("#"+tab+" .left .dockBlock");
    const parent=block.parentElement;
    block.querySelector(".dockGrip").dispatchEvent(new w.KeyboardEvent("keydown",{key:"ArrowRight"}));
    assert.ok(block.parentElement.classList.contains("right"));
    block.querySelector(".dockFold").click();
    assert.ok(block.querySelector(".dockBody").hidden);
    const saved=JSON.parse(w.localStorage.getItem("trippy.focus."+tab+".v1"));
    assert.equal(saved.layout[2].at(-1).name,block.dataset.dock);
    assert.equal(saved.layout[2].at(-1).closed,true);
    q("#"+tab+" .dockReset").click();
    assert.equal(block.parentElement,parent);
    assert.equal(block.querySelector(".dockBody").hidden,false);
  }
  assert.equal(raw(),before);assert.deepEqual(calls,[]);
});
test("Fokus: Feintuning-Reihenfolge überlebt Neuaufbau und wird separat zurückgesetzt",t=>{
  const {w,q}=setup(t);
  q("#layoutEdit").click();
  const first=q("#settings .group").dataset.dock;
  q("#settings .groupGrip").dispatchEvent(new w.KeyboardEvent("keydown",{key:"ArrowDown"}));
  q("#withTitle").dispatchEvent(new w.Event("change"));
  assert.notEqual(q("#settings .group").dataset.dock,first);
  q("#resetLayout").click();
  assert.equal(q("#settings .group").dataset.dock,first);
});
test("Fokus: Discord-JSON per Drop landet separat und überschreibt keinen älteren Export",async t=>{
  const {w,q,calls}=setup(t);
  const dir=fs.mkdtempSync(path.join(require("os").tmpdir(),"focus-import-"));
  t.after(()=>{try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:50});}catch(_){}});
  fs.writeFileSync(path.join(dir,"import.cjs"),"");
  fs.mkdirSync(path.join(dir,"Eingang"));
  fs.writeFileSync(path.join(dir,"Eingang","chat.json"),"vorher");
  w.localStorage.setItem("trippy.memeFolder",dir);
  q("#tabMemes").click();
  const data=JSON.stringify({url:"https://discord.com/channels/1243977533133820045/1245526502901284935",messages:[]});
  const file={name:"chat.json",size:data.length,text:async()=>data};
  q("#memes").ondrop({preventDefault(){},dataTransfer:{files:[file,file]}});
  await new Promise(resolve=>setTimeout(resolve,35));
  const folder=path.join(dir,"Eingang");
  const exports=fs.readdirSync(folder).filter(n=>n.startsWith("Export-"));
  assert.equal(exports.length,1,q("#status").textContent);
  assert.equal(fs.readFileSync(path.join(folder,exports[0],"chat.json"),"utf8"),data);
  assert.equal(fs.readFileSync(path.join(folder,"chat.json"),"utf8"),"vorher");
  assert.deepEqual(calls,[]);
});

test("Bibliotheken: Filter und seltene Werkzeuge lassen Platz für Medien",t=>{
  const {q,w}=setup(t);
  assert.ok(q("#editing .paneTitle #fineButton"));
  for(const id of ["mFirst","sFirst","mAi"]){
    const group=q("#"+id).closest("details");
    assert.equal(group.open,false);
    assert.equal(group.closest(".dockBlock").dataset.dock,"Verwaltung");
  }
  const toggle=q("#mFilterToggle");
  assert.ok(q("#mFilters").hidden);
  assert.ok(q("#mFilters #mQuick"));
  toggle.click();
  assert.equal(q("#mFilters").hidden,false);
  q("#mSearch").value="test";
  q("#mSearch").dispatchEvent(new w.Event("input"));
  toggle.click();
  assert.equal(toggle.textContent,"Filter aktiv");
  assert.equal(toggle.getAttribute("aria-expanded"),"false");
  assert.ok(q("#mFilters").hidden);
});
