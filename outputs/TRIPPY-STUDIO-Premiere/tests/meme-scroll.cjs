const {test} = require("node:test");
const assert = require("node:assert/strict");
const {JSDOM} = require("jsdom");
const fs = require("node:fs");
const path = require("node:path");

for (const size of [0,1,13,100,1000,5000]) {
  test("Meme-Raster scrollt in beide Richtungen mit " + size + " Medien", t => {
    const dom = new JSDOM("<div></div>", {runScripts:"outside-only"});
    t.after(() => dom.window.close());
    const grid = dom.window.document.querySelector("div");
    let width = 405, released = 0;
    Object.defineProperties(grid, {clientWidth:{get:()=>width}, clientHeight:{value:396}});
    const gallery = require("../src/meme-grid")(grid, item => {
      const card = dom.window.document.createElement("button");
      card.dataset.id = item.id;
      const video = dom.window.document.createElement("video");
      video.pause = () => {};
      video.load = () => released++;
      card.append(video);
      return card;
    });
    const list = Array.from({length:size}, (_,i)=>({id:String(i)}));
    gallery.update(list);
    assert.equal(grid.children.length, Math.min(size,20));
    if (!size) return;
    const top = Math.max(0, Math.ceil(size/4)*132-7-396);
    for (const fraction of [0.25,0.5,0.75,1,0.5,0,1]) {
      grid.scrollTop = Math.floor(top*fraction);
      gallery.draw();
      assert.ok(grid.children.length <= 32);
      const ids = Array.from(grid.children, el=>Number(el.dataset.id));
      assert.ok(ids.every((v,i)=>!i || v===ids[i-1]+1));
      if (fraction===1) assert.equal(ids.at(-1), size-1);
      if (!fraction) assert.equal(ids[0],0);
    }
    if (size>=100) {
      assert.ok(released>0);
      const anchor = Math.floor(grid.scrollTop/132)*4;
      width = 200;
      gallery.draw();
      assert.ok(grid.querySelector('[data-id="'+anchor+'"]'));
    }
    gallery.reset();
    gallery.update([]);
    assert.equal(grid.children.length,0);
    assert.equal(grid.scrollTop,0);
  });
}

test("Meme-Auswahl bleibt außerhalb des Rasters und beim Tabwechsel erhalten",async t=>{
  const panel = path.resolve(__dirname,"../panel");
  const dom = new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{
    url:"https://panel.invalid",runScripts:"outside-only"
  });
  const w=dom.window;
  t.after(()=>w.close());
  w.HTMLMediaElement.prototype.pause=()=>{};
  const dir=path.join(__dirname,"mock-gallery");
  const rows=Array.from({length:100},(_,i)=>{
    const sha256=i.toString(16).padStart(64,"0");
    return {sha256,name:"Bild "+i,file:"Medien/"+sha256+".png"};
  });
  const mock={
    ...fs, existsSync:p=>p.endsWith(".png")||[path.join(dir,"Medien"),path.join(dir,"Katalog.json")].includes(p),
    statSync:()=>({mtimeMs:1}),readdirSync:()=>rows.map(r=>path.basename(r.file)),
    readFileSync:p=>p.endsWith("Katalog.json")?JSON.stringify(rows):"{}"
  };
  w.cep_node={require:name=>name==="fs"?mock:require(name)};
  w.localStorage.setItem("trippy.memeFolder",dir);
  w.__adobe_cep__={evalScript:(_,cb)=>cb(JSON.stringify({ok:true,value:{projectId:"P1",seqId:"S1"}}))};
  const by=id=>w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  await new Promise(resolve=>w.addEventListener("load",resolve,{once:true}));
  by("tabMemes").click();
  const grid=by("mGrid");
  Object.defineProperties(grid,{clientWidth:{value:405},clientHeight:{value:396}});
  assert.equal(by("mCount").textContent,"100 Medien",by("status").textContent);
  assert.equal(by("mInsert").hidden,true);
  assert.equal(by("mPrev"),null);
  grid.firstElementChild.click();
  const scroll=async top=>{
    grid.scrollTop=top;
    grid.dispatchEvent(new w.Event("scroll"));
    await new Promise(resolve=>w.setTimeout(resolve,10));
  };
  await scroll(2600);
  assert.equal(grid.querySelector('[aria-pressed="true"]'),null);
  assert.equal(by("mInsert").hidden,false);
  by("tabEffects").click();
  by("tabMemes").click();
  assert.equal(grid.scrollTop,2600);
  await scroll(0);
  assert.equal(grid.firstElementChild.getAttribute("aria-pressed"),"true");
  await scroll(2200);
  by("mSearch").value="keine-treffer";
  by("mSearch").dispatchEvent(new w.Event("input"));
  assert.equal(grid.scrollTop,0);
  assert.equal(by("mInsert").hidden,true);
  assert.equal(grid.children.length,0);
  by("mSearch").value="";
  by("mSearch").dispatchEvent(new w.Event("input"));
  assert.equal(grid.firstElementChild.getAttribute("aria-pressed"),"false");
  assert.equal(by("mInsert").hidden,true);
  grid.firstElementChild.click();
  by("layoutEdit").click();
  by("mPreviewBtn").click();
  assert.equal(by("mPreviewModal").hidden,false);
  w.document.dispatchEvent(new w.KeyboardEvent("keydown",{key:"Escape",cancelable:true}));
  assert.equal(by("mPreviewModal").hidden,true);
  assert.equal(by("layoutEdit").getAttribute("aria-pressed"),"true");
  w.document.dispatchEvent(new w.KeyboardEvent("keydown",{key:"Escape",cancelable:true}));
  assert.equal(by("layoutEdit").getAttribute("aria-pressed"),"false");
});
