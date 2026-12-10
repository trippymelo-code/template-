// 0.1.29: Eine beschädigte oder veraltete Preset-Bibliothek darf den Panelstart nicht blockieren.
const {test,beforeEach}=require("node:test"),assert=require("node:assert/strict");
const mem=new Map();
global.localStorage={getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)};
const store=require("../src/core/store"),model=require("../src/core/model");
const key="trippy.library.v1";
beforeEach(()=>mem.clear());

test("Nicht lesbares JSON: Sicherung anlegen und leer starten",()=>{
  mem.set(key,"{kaputt");
  const db=store.read();
  assert.deepEqual(db.entries,[]);
  assert.equal(mem.get(key+".defekt"),"{kaputt");
  assert.match(db.notice,/gesichert/);
});
test("Ungültiger Wert in einem Preset: nur dieser Wert fällt auf den Standard zurück",()=>{
  const good=model.preset();
  const bad={...model.preset(),stroke:-999,font:"Anton"};
  mem.set(key,JSON.stringify({version:1,last:bad,entries:[{name:"Gut",settings:good},{name:"Alt",settings:bad}],profiles:[]}));
  const db=store.read();
  assert.equal(db.entries.length,2);
  const alt=db.entries.find(e=>e.name==="Alt").settings;
  assert.equal(alt.stroke,model.preset().stroke);
  assert.equal(alt.font,"Anton","gültige Werte bleiben erhalten");
  assert.equal(db.last.stroke,model.preset().stroke);
  assert.match(db.notice,/angepasst/);
});
test("Preset ohne Layout wird übersprungen, der Rest bleibt",()=>{
  mem.set(key,JSON.stringify({version:1,last:model.preset(),entries:[{name:"Kaputt",settings:null},{name:"Gut",settings:model.preset()}],profiles:[]}));
  const db=store.read();
  assert.deepEqual(db.entries.map(e=>e.name),["Gut"]);
});
test("Falsche Struktur: Sicherung und Neustart",()=>{
  mem.set(key,JSON.stringify({version:7}));
  const db=store.read();
  assert.deepEqual(db.entries,[]);
  assert.ok(mem.get(key+".defekt"));
});
test("Intakte Bibliothek bleibt unverändert und ohne Hinweis",()=>{
  mem.set(key,JSON.stringify({version:1,last:model.preset(),entries:[{name:"A",settings:model.preset()}],profiles:[]}));
  const db=store.read();
  assert.equal(db.entries.length,1);
  assert.equal(db.notice,undefined);
});
test("Ausgeliefertes Panel startet trotz ungültigem Preset und meldet die Anpassung",()=>{
  const {JSDOM}=require("jsdom"),fs=require("fs"),path=require("path");
  const root=path.resolve(__dirname,"../panel");
  const dom=new JSDOM(fs.readFileSync(path.join(root,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"});
  const w=dom.window;w.cep_node={require};w.__adobe_cep__={evalScript(){throw Error("Kein Hostzugriff beim Start erwartet");}};
  w.localStorage.setItem(key,JSON.stringify({version:1,last:{...model.preset(),stroke:-999},entries:[],profiles:[]}));
  w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  const text=w.document.getElementById("status").textContent;
  assert.doesNotMatch(text,/Startfehler/);
  assert.match(text,/angepasst/);
  assert.equal(JSON.parse(w.localStorage.getItem(key)).last.stroke,model.preset().stroke,"bereinigt gespeichert");
  assert.equal(JSON.parse(w.localStorage.getItem(key)).notice,undefined);
});
