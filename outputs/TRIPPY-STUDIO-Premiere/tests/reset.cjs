// 0.2.12: „↺ Bereich auf Standard“ je Bereich und ↺ je Feld im ausgelieferten Panel.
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
  const buttons=()=>[...w.document.querySelectorAll("#settings button")];
  const group=name=>buttons().find(b=>b.textContent==="↺ "+name+" auf Standard");
  const field=label=>buttons().find(b=>b.getAttribute("aria-label")===label+" auf Standard zurücksetzen");
  const press=async b=>{b.click();for(let i=0;i<20;i++)await new Promise(r=>setTimeout(r,5));};
  return {w,saved,group,field,press};
}

test("Jeder Bereich hat oben einen Zurücksetzen-Knopf, der nur bei Abweichungen aktiv ist",()=>{
  const {group}=panel(model.preset());
  for(const name of Object.keys(model.groups)){
    const b=group(name);
    assert.ok(b,"Knopf fehlt: "+name);
    assert.equal(b.disabled,true,name+" ist schon auf Standard");
  }
});
test("Gameplay auf Standard: Zoom, Mitte und Crop zurück, andere Bereiche bleiben",async()=>{
  const base=model.preset();
  const {group,saved,press}=panel({...base,zoom:250,gameX:10,gameY:80,left:12,camSize:40,text:"MEIN TITEL"});
  const b=group("Gameplay");
  assert.equal(b.disabled,false);
  await press(b);
  const s=saved();
  assert.equal(s.zoom,base.zoom);assert.equal(s.gameX,base.gameX);assert.equal(s.gameY,base.gameY);assert.equal(s.left,base.left);
  assert.equal(s.camSize,40,"Facecam bleibt");assert.equal(s.text,"MEIN TITEL","Titeltext bleibt");
  assert.equal(group("Gameplay").disabled,true,"danach nichts mehr abweichend");
});
test("↺ an einem Feld setzt nur dieses Feld zurück und erscheint nur bei Abweichung",async()=>{
  const base=model.preset();
  const {field,saved,press}=panel({...base,zoom:250,gameY:80});
  const zoomLabel=model.groups.Gameplay.find(f=>f[0]==="zoom")[1];
  const b=field(zoomLabel);
  assert.ok(b,"↺ beim Zoom");
  assert.match(b.title,new RegExp("\\("+base.zoom+"\\)"));
  assert.equal(field(model.groups.Gameplay.find(f=>f[0]==="right")[1]),undefined,"kein ↺ bei Standardwert");
  await press(b);
  assert.equal(saved().zoom,base.zoom);assert.equal(saved().gameY,80,"anderes Feld bleibt");
  assert.equal(field(zoomLabel),undefined,"↺ verschwindet nach dem Zurücksetzen");
});
test("Textstil auf Standard nimmt das ★-Standard-Preset statt der Werkswerte",async()=>{
  const base=model.preset(),values=Object.fromEntries(model.styleKeys.Textstil.map(k=>[k,base[k]]));
  values.size=base.size+20;
  const {group,saved,press}=panel({...base,size:base.size+50},{styles:{Textstil:[{name:"Mein Stil",values}],Farbkorrektur:[]},defaults:{Textstil:"Mein Stil"}});
  await press(group("Textstil"));
  assert.equal(saved().size,base.size+20);
});
test("Ausgabe auf Standard lässt Bildformat und Short-Schalter in Ruhe",async()=>{
  const base=model.preset();
  const {group,saved,press}=panel({...base,aspect:"1:1",fps:"30"});
  await press(group("Ausgabe"));
  assert.equal(saved().fps,base.fps);assert.equal(saved().aspect,"1:1");
  assert.ok(!model.resetKeys("Branding").includes("logo"),"gewähltes Logo bleibt");
});
