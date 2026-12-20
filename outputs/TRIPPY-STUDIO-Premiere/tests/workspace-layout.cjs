// Phase 2: Arbeitsbereich (Spaltentrenner, Höhe, Responsive, Normal-/Bearbeitungsmodus).
// Lädt src/workspace.js direkt (kein Bundle nötig).
const test=require("node:test");
const assert=require("node:assert/strict");
const {JSDOM}=require("jsdom");
const modPath=require.resolve("../src/workspace");
const GLOBALS=["window","document","localStorage","requestAnimationFrame","cancelAnimationFrame","ResizeObserver","MutationObserver"];
function setup(t,{button=true,saved=null,id="memes"}={}){
  const dom=new JSDOM(`<!doctype html><body><header>${button?'<button id="layoutEdit" type="button">Layout</button>':""}</header><main id="panel"><section id="${id}"></section></main></body>`,{url:"https://preview.invalid"});
  const w=dom.window,d=w.document;
  const old={};for(const k of GLOBALS)old[k]=global[k];
  Object.assign(global,{window:w,document:d,localStorage:w.localStorage,requestAnimationFrame:f=>setTimeout(f,0),cancelAnimationFrame:clearTimeout,ResizeObserver:undefined,MutationObserver:w.MutationObserver});
  t.after(()=>{for(const k of GLOBALS)global[k]=old[k];w.close();});
  delete require.cache[modPath];
  const ws=require(modPath);
  const key="trippy.focus."+id+".v1";
  if(saved)w.localStorage.setItem(key,JSON.stringify(saved));
  const root=d.getElementById(id);
  const mk=name=>{const p=d.createElement("p");p.id=name;p.textContent=name;return p;};
  const footer=d.createElement("button");footer.id="mInsert";
  ws.mount(root,[["Import",0,[mk("a")]],["Bibliothek",1,[mk("b"),mk("mPages")]],["Platzierung",2,[mk("c")]],["Discord",2,[mk("e")]]],[footer]);
  const q=s=>d.querySelector(s);
  const state=()=>JSON.parse(w.localStorage.getItem(key));
  const ev=(el,type,props={})=>{const e=new w.Event(type,{bubbles:true,cancelable:true});Object.assign(e,{button:0,isPrimary:true,pointerId:1,clientX:0,clientY:0},props);el.dispatchEvent(e);return e;};
  const key2=(el,k,extra={})=>el.dispatchEvent(new w.KeyboardEvent("keydown",{key:k,bubbles:true,...extra}));
  return {w,d,q,ws,root,state,ev,key:key2,footer};
}
function size(board,lane,width,laneWidth){
  Object.defineProperty(board,"clientWidth",{configurable:true,get:()=>width});
  Object.defineProperty(board.querySelector(".dockSplit"),"offsetWidth",{configurable:true,get:()=>18});
  lane.getBoundingClientRect=()=>({width:laneWidth,left:0,right:laneWidth,top:0,bottom:0,height:0});
}
test("Layout: #layoutEdit schaltet Bearbeitungsmodus mit aria-pressed, Esc beendet",t=>{
  const {d,q,key}=setup(t);
  const b=q("#layoutEdit");
  assert.equal(d.body.classList.contains("layoutEditing"),false);
  assert.equal(b.getAttribute("aria-pressed"),"false");
  b.click();
  assert.equal(d.body.classList.contains("layoutEditing"),true);
  assert.equal(b.getAttribute("aria-pressed"),"true");
  b.click();
  assert.equal(b.getAttribute("aria-pressed"),"false");
  b.click();key(d.body,"Escape");
  assert.equal(d.body.classList.contains("layoutEditing"),false);
  assert.equal(b.getAttribute("aria-pressed"),"false");
});
test("Layout: ohne #layoutEdit bleibt Bearbeiten erreichbar (fehlertolerant)",t=>{
  const {d,ws}=setup(t,{button:false});
  assert.equal(d.body.classList.contains("layoutEditing"),true);
  ws.setLayoutEdit(false);
  assert.equal(ws.layoutEditing(),false);
});
test("Layout: Ziehen nur im Bearbeitungsmodus, Vorschau nennt das Ziel",t=>{
  const {d,q,ev}=setup(t);
  const grip=q(".left .dockGrip");
  ev(grip,"pointerdown");ev(grip,"pointermove",{clientX:40,clientY:40});
  assert.equal(q(".dockGhost"),null);
  ev(grip,"pointerup");
  q("#layoutEdit").click();
  const right=q(".dockLane.right");
  right.getBoundingClientRect=()=>({left:0,right:500,top:0,bottom:400,width:500,height:400});
  ev(grip,"pointerdown");ev(grip,"pointermove",{clientX:40,clientY:40});
  const ghost=q(".dockGhost");
  assert.ok(ghost);
  assert.match(ghost.textContent,/Bibliothek/);
  assert.ok(q(".dockBoard").classList.contains("docking"));
  ev(grip,"pointerup",{clientX:40,clientY:40});
  assert.equal(q(".dockGhost"),null);
  assert.equal(d.querySelectorAll(".dockTarget").length,0);
});
test("Layout: Normalmodus behält Klappen, Höhe und Trenner; Werkzeugzeile bleibt im DOM",t=>{
  const {q,state,footer,root}=setup(t);
  assert.ok(q(".dockTools .dockReset"));
  assert.ok(q(".dockSplit .dockSplitGrip"));
  assert.equal(q(".dockSplit").getAttribute("role"),"separator");
  q(".left .dockFold").click();
  assert.equal(state().layout[1][0].closed,true);
  assert.equal(root.lastElementChild,footer);
  assert.ok(q("#mPages"));
});
test("Layout: Spaltentrenner per Taste, dynamische Grenzen und Doppelklick-Reset",t=>{
  const {w,q,state,key,ev}=setup(t);
  const board=q(".dockBoard"),split=q(".dockSplit"),left=q(".dockLane.left");
  size(board,left,1018,500);
  key(split,"ArrowRight");
  assert.ok(state().ratio===52,String(state().ratio));
  left.getBoundingClientRect=()=>({width:950});
  key(split,"ArrowRight");
  assert.equal(state().ratio,75);
  assert.equal(split.getAttribute("aria-valuemax"),"75");
  ev(split,"dblclick");
  assert.equal(state().ratio,54);
  assert.equal(board.style.getPropertyValue("--first"),"54fr");
  // breit: Mindestspalte max. 300 px → engere Grenzen in Prozent
  size(board,left,2018,1900);
  key(split,"ArrowRight");
  assert.equal(state().ratio,85);
  // schmal: eine Spalte
  size(board,left,400,200);
  w.dispatchEvent(new w.Event("resize"));
  assert.ok(board.classList.contains("single"));
  size(board,left,1018,500);
  w.dispatchEvent(new w.Event("resize"));
  assert.equal(board.classList.contains("single"),false);
});
test("Layout: Höhe kleiner/größer, Doppelklick und Auto setzen zurück",t=>{
  const {q,state,key,ev}=setup(t);
  const box=q(".left .dockBlock"),handle=box.querySelector(".dockHeight");
  Object.defineProperty(box,"offsetHeight",{configurable:true,get:()=>parseInt(box.style.height,10)||300});
  key(handle,"ArrowDown");
  assert.equal(box.style.height,"320px");
  assert.equal(state().layout[1][0].height,320);
  box.querySelector(".dockShrink").click();
  assert.equal(box.style.height,"240px");
  box.querySelector(".dockGrow").click();
  assert.equal(box.style.height,"320px");
  ev(handle,"dblclick");
  assert.equal(box.style.height,"");
  assert.equal(state().layout[1][0].height,null);
  key(handle,"ArrowUp");key(handle,"ArrowUp");
  box.querySelector(".dockAuto").click();
  assert.equal(box.style.height,"");
  for(let i=0;i<20;i++)key(handle,"ArrowUp");
  assert.equal(box.style.height,"124px");
});
test("Layout: alter Speicherstand pro Tab lädt weiter, Reset stellt Standard her",t=>{
  const saved={ratio:40,layout:[[],[{name:"Platzierung",closed:true,height:260}],[{name:"Unbekannt"},{name:"Bibliothek",height:"x"}]]};
  const {q,state,ev}=setup(t,{saved});
  assert.equal(q(".left .dockBlock").dataset.dock,"Platzierung");
  assert.equal(q(".left .dockBlock").style.height,"260px");
  assert.ok(q(".left .dockBlock").classList.contains("shut"));
  assert.ok(q('.right [data-dock="Bibliothek"]'));
  assert.ok(q('.top [data-dock="Import"]'));
  assert.equal(q(".dockBoard").style.getPropertyValue("--first"),"40fr");
  q("#layoutEdit").click();
  q(".dockReset").click();
  assert.equal(q(".left .dockBlock").dataset.dock,"Bibliothek");
  assert.equal(state().ratio,54);
  assert.deepEqual(Object.keys(state()).sort(),["layout","ratio"]);
});
