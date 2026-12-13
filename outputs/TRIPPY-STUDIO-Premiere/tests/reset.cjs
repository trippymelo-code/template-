// 0.2.13: Kleiner, schlichter ↺-Knopf links neben der Feldbeschriftung mit sofortiger Live-Aktualisierung.
const {test}=require("node:test"),assert=require("node:assert/strict");
const {JSDOM}=require("jsdom"),fs=require("fs"),path=require("path");
const model=require("../src/core/model");
const key="trippy.library.v1",root=path.resolve(__dirname,"../panel");

function panel(last,extra={}){
  const dom=new JSDOM(fs.readFileSync(path.join(root,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"});
  const w=dom.window;w.cep_node={require};
  w.__adobe_cep__={evalScript(script,cb){if(cb)cb("");}};
  w.localStorage.setItem(key,JSON.stringify({version:1,last,entries:[],profiles:[],...extra}));
  w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  const saved=()=>JSON.parse(w.localStorage.getItem(key)).last;
  const resetBtn=k=>w.document.querySelector('#panel button.reset-field[data-reset-key="'+k+'"]');
  return {w,saved,resetBtn};
}

test("Kleiner ↺-Knopf steht links vor dem Text jedes Felds, keine Bereichs-Reset-Knöpfe",()=>{
  const {w,resetBtn}=panel(model.preset());
  assert.equal(w.document.querySelectorAll("#settings button.reset-group").length,0,"keine Bereichs-Reset-Knöpfe");
  const b=resetBtn("zoom");
  assert.ok(b,"↺-Knopf für Zoom vorhanden");
  assert.equal(b.textContent,"↺");
  assert.equal(b.parentElement.firstElementChild,b,"Knopf steht links vor dem Label");
  assert.equal(b.nextElementSibling.tagName,"LABEL","direkt rechts daneben steht der Feldtext");
  assert.equal(b.disabled,true,"auf Standardwert ausgegraut");
});

test("Änderung am Regler/Eingabefeld aktiviert den linken ↺-Knopf sofort und Klick setzt direkt zurück",()=>{
  const base=model.preset();
  const {w,saved,resetBtn}=panel(base);
  const b=resetBtn("zoom");
  const zoomInput=w.document.querySelector('[data-setting="zoom"]');
  const zoomRange=zoomInput.nextElementSibling;
  assert.equal(b.disabled,true);

  zoomInput.value="250";
  zoomInput.dispatchEvent(new w.Event("input"));
  assert.equal(b.disabled,false,"↺-Knopf wird sofort aktiv");
  assert.equal(saved().zoom,250);

  // Klick setzt sofort im selben DOM-Element zurück (kein Neuaufbau, kein UI-Verschwinden)
  const settingsNodeBefore=w.document.querySelector("#settings .group");
  b.click();
  assert.equal(saved().zoom,base.zoom,"Standardwert gespeichert");
  assert.equal(zoomInput.value,String(base.zoom),"Zahlenfeld sofort zurückgesetzt");
  assert.equal(zoomRange.value,String(base.zoom),"Schieberegler sofort zurückgesetzt");
  assert.equal(b.disabled,true,"↺-Knopf wieder deaktiviert");
  assert.equal(w.document.querySelector("#settings .group"),settingsNodeBefore,"DOM wurde nicht zerstört/neu gebaut");
});

test("Farb-, Schrift- und Auswahlfeld setzen direkt über den linken ↺-Knopf zurück",()=>{
  const base=model.preset();
  const {w,saved,resetBtn}=panel({...base,ink:"#FF0000",fps:"30",gameY:80});
  const inkBtn=resetBtn("ink");
  const fpsBtn=resetBtn("fps");
  assert.equal(inkBtn.disabled,false);
  assert.equal(fpsBtn.disabled,false);

  inkBtn.click();
  assert.equal(saved().ink,base.ink);
  assert.equal(inkBtn.disabled,true);
  assert.equal(saved().gameY,80,"andere Felder bleiben unberührt");

  fpsBtn.click();
  assert.equal(saved().fps,base.fps);
  assert.equal(fpsBtn.disabled,true);
});

test("Textstil-Reset nimmt das ★-Standard-Preset statt der Werkswerte",()=>{
  const base=model.preset(),values=Object.fromEntries(model.styleKeys.Textstil.map(k=>[k,base[k]]));
  values.size=base.size+20;
  const {saved,resetBtn}=panel({...base,size:base.size+50},{styles:{Textstil:[{name:"Mein Stil",values}],Farbkorrektur:[]},defaults:{Textstil:"Mein Stil"}});
  const b=resetBtn("size");
  assert.equal(b.disabled,false);
  b.click();
  assert.equal(saved().size,base.size+20);
  assert.equal(b.disabled,true);
});

test("Ungültiges Feldpaar beim Einzel-Reset meldet Fehler und zerstört weder Zustand noch UI",()=>{
  const base=model.preset();
  // Standard itemLeft=60; mit itemLeft=10, itemRight=50 ist 60+50=110 > 99.9 ungültig
  const {w,saved,resetBtn}=panel({...base,itemOn:true,itemLeft:10,itemRight:50});
  const b=resetBtn("itemLeft");
  assert.equal(b.disabled,false);
  b.click();
  assert.equal(saved().itemLeft,10,"Zustand bleibt unverändert gültig");
  assert.equal(w.document.querySelectorAll("#settings .group").length,Object.keys(model.groups).length-1,"Alle Feintuning-Gruppen bleiben erhalten");
  assert.ok(w.document.querySelector('#preferences #outputSettings [data-reset-key="width"]'),"Ausgabe bleibt in Einstellungen verfügbar");
  assert.match(w.document.getElementById("status").textContent,/Item-Ausschnitt/);
});

test("↺ stellt die Kamera des geladenen Presets wieder her",()=>{
  const base=model.preset(),settings={...base,camX:33};
  const {w,saved,resetBtn}=panel({...base,camX:71},{activePreset:"Kamera",entries:[{name:"Kamera",settings}]});
  resetBtn("camX").click();
  assert.equal(saved().camX,33);
  assert.ok(resetBtn("camX").disabled);
  w.close();
});
test("Titel und Größe werden gemeinsam bestätigt",async()=>{
  const base={...model.preset(),title:true};
  const {w,saved}=panel(base);
  const el=id=>w.document.getElementById(id);
  el("hookText").value="Kurz";
  el("titleSize").value="56";
  el("titleSize").dispatchEvent(new w.Event("input"));
  assert.equal(saved().text,base.text);
  assert.equal(saved().size,base.size);
  assert.ok(el("titleSafe").textContent);
  el("applyTitle").click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(saved().size,56);
  assert.equal(saved().text,"Kurz");
  w.close();
});
