const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {JSDOM}=require("jsdom");
test("Assets: lazy catalog, filters, favorites, packages, V12",async t=>{
  const panel=path.resolve(__dirname,"../panel");
  const dom=new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{
    url:"https://panel.invalid",runScripts:"outside-only"
  });
  const w=dom.window, by=id=>w.document.getElementById(id);
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"assets-"));
  t.after(()=>{w.close();fs.rmSync(home,{recursive:true,force:true});});
  const base=path.join(home,"Desktop","TRIPPY STUDIO - Lokale Daten","01 Studio","08 Deadlock Essentials");
  fs.mkdirSync(path.join(base,"Tools"),{recursive:true});
  fs.writeFileSync(path.join(base,"Tools","panel_sync.py"),"");
  const rows=[
    {hero:"Haze",id:"hero_haze",name:"Bullet Dance",source:"dance",group:"Fähigkeiten",file:"Helden/Haze/Fähigkeiten/x.png"},
    {kind:"item",hero:"Legendary",id:"items_legendary",name:"Infinite Rounds",source:"infinite",group:"Legendary",brawl:true,file:"Items/Legendary/rounds.png"}
  ];
  for(const a of rows){
    const file=path.join(base,a.file);
    fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,"test");
  }
  fs.writeFileSync(path.join(base,"catalog.json"),JSON.stringify([...rows,{...rows[0],file:"Items/../../escape.png"}]));
  const calls=[],jobs=[];
  w.cep_node={require(name){
    if(name==="os")return {...os,homedir:()=>home};
    if(name==="child_process")return {execFile(exe,args,opts,cb){
      if(args.includes("-c"))return cb(exe==="py.exe" && jobs.length ? Error("kein Launcher") : null);
      assert.equal(exe,jobs.length?"python.exe":"py.exe");
      if(exe==="py.exe")assert.equal(args[0],"-3");
      jobs.push(args.at(-1));cb(null,JSON.stringify({packages:{items_legendary:{hero:"Legendary",count:0,total:1,updates:0}}}));
    }};
    return require(name);
  }};
  w.__adobe_cep__={evalScript(code,cb){
    calls.push(code);cb(JSON.stringify({ok:true,value:{projectId:"P",seqId:"S",isShort:true,playhead:3,clipNodeId:"A1"}}));
  }};
  w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  await new Promise(resolve=>w.addEventListener("load",resolve,{once:true}));
  assert.equal(by("aGrid").children.length,0);
  by("tabAssets").click();
  assert.equal(by("aGrid").children.length,2);
  assert.deepEqual(calls,[]);assert.deepEqual(jobs,[]);
  by("aSearch").value="street brawl";by("aSearch").oninput();
  await new Promise(r=>setTimeout(r,150));
  assert.equal(by("aGrid").children.length,1);
  by("aGrid").firstChild.click();by("aStar").click();
  by("aSearch").value="";by("aSearch").oninput();
  await new Promise(r=>setTimeout(r,150));
  by("aFav").click();by("aReload").click();
  assert.equal(by("aGrid").children.length,1);
  by("aGrid").firstChild.click();assert.equal(by("aScale"),null);
  assert.equal(by("aLive").hidden,true);
  by("aDuration").value="4";by("aY").value=".25";assert.equal(by("aInsert").hidden,false);assert.equal(by("aInsert").parentElement.id,"assets");by("aInsert").click();
  await new Promise(r=>setTimeout(r,20));
  assert.match(calls[1],/\.asset\("P","S",.*rounds.png.*"at":3,"scale":100,"duration":4,"y":0.25/);
  assert.equal(by("aLive").hidden,false);
  by("aLiveRange").value="220";by("aLiveRange").oninput();
  assert.equal(by("aLiveScale").value,"220");
  await new Promise(r=>setTimeout(r,260));
  assert.match(calls.at(-1),/\.assetScale\("P","S",\{"clipNodeId":"A1","scale":220/);
  by("aLiveScale").value="45";by("aLiveScale").oninput();
  assert.equal(by("aLiveRange").value,"45");
  await new Promise(r=>setTimeout(r,260));
  assert.match(calls.at(-1),/"scale":45/);
  by("aLiveXRange").value="82";by("aLiveXRange").oninput();
  by("aLiveY").value="12";by("aLiveY").oninput();
  by("aLiveAnim").value="Plop";by("aLiveAnim").onchange();
  await new Promise(r=>setTimeout(r,260));
  assert.match(calls.at(-1),/"scale":45,"x":0.82,"y":0.12,"animation":"Plop"/);
  by("aLiveCenter").click();await new Promise(r=>setTimeout(r,260));
  assert.match(calls.at(-1),/"x":0.5,"y":0.5/);
  by("aManage").click();by("aRows").querySelector("button").click();
  assert.deepEqual(jobs,["check","items_legendary"]);
});

test("Items aktualisieren: lädt Neues, entfernt Verschwundenes, Events einzeln ausblendbar",async t=>{
  const panel=path.resolve(__dirname,"../panel");
  const dom=new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{url:"https://panel.invalid",runScripts:"outside-only"});
  const w=dom.window,by=id=>w.document.getElementById(id),wait=()=>new Promise(r=>setTimeout(r,20));
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"assets-update-"));
  t.after(()=>{w.close();fs.rmSync(home,{recursive:true,force:true});});
  const base=path.join(home,"Desktop","TRIPPY STUDIO - Lokale Daten","01 Studio","08 Deadlock Essentials");
  fs.mkdirSync(path.join(base,"Tools"),{recursive:true});fs.mkdirSync(path.join(base,"Items","Weapon"),{recursive:true});
  fs.writeFileSync(path.join(base,"Tools","panel_sync.py"),"");
  const item=(name,event)=>({kind:"item",token:"upgrade_"+name.toLowerCase(),hero:"Weapon",id:"items_weapon",name,group:"Weapon",
    source:"panorama/images/items/"+(event?"seasonal/"+event+"/":"weapon/")+name,file:"Items/Weapon/"+name+".png"});
  const write=(...rows)=>{for(const a of rows)fs.writeFileSync(path.join(base,a.file),"png");fs.writeFileSync(path.join(base,"catalog.json"),JSON.stringify(rows));};
  const archive=()=>JSON.parse(fs.readFileSync(path.join(base,"Items-Archiv.json"),"utf8")).map(a=>a.name);
  write(item("Alt"),item("Bleibt"),item("Sled","christmas"));
  let next=null,jobs=[];
  w.cep_node={require(name){
    if(name==="os")return {...os,homedir:()=>home};
    if(name==="child_process")return {execFile(exe,args,opts,cb){
      if(args.includes("-c"))return cb(null);
      jobs.push(args.at(-1));if(!next)return cb(Error("kaputt"));
      write(...next);cb(null,JSON.stringify({changed:1,packages:{items_weapon:{hero:"Weapon",count:1,total:1,updates:0}}}));
    }};
    return require(name);
  }};
  w.__adobe_cep__={evalScript(code,cb){cb(JSON.stringify({ok:true,value:{}}));}};
  w.localStorage.setItem("trippy.assets.hideSeason","1"); // alte Einstellung gilt weiter
  w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  await new Promise(r=>w.addEventListener("load",r,{once:true}));
  const events=()=>[...by("aEvents").children].map(b=>b.textContent);
  by("tabAssets").click();assert.equal(by("aGrid").children.length,2);assert.deepEqual(events(),["Weihnachts-Items wieder zeigen (1)"]);
  // Fehler beim Abgleich: nichts wird entfernt.
  by("aItemsUpdate").click();await wait();assert.equal(by("aGrid").children.length,2);assert.match(by("status").textContent,/fehlgeschlagen/);assert.equal(by("aItemsUpdate").disabled,false);
  // Nach dem Spiel-Update: Alt ist weg, Neu und ein neues Event sind da, Weihnachten bleibt ausgeblendet.
  next=[item("Bleibt"),item("Neu"),item("Sled","christmas"),item("Kuerbis","halloween")];
  by("aItemsUpdate").click();await wait();
  assert.deepEqual(jobs,["items","items"]);assert.equal(by("aGrid").children.length,3);
  assert.match(by("status").textContent,/2 neu.*Neu, Kuerbis.*1 entfernt.*Alt/);
  assert.deepEqual(events(),["Weihnachts-Items wieder zeigen (1)","Halloween-Items entfernen (1)"]);assert.deepEqual(archive(),["Alt"]);
  // Event-Items verschwinden ganz, sobald sie in den Spieldateien fehlen; Zurückgekehrtes verlässt das Archiv.
  next=[item("Alt"),item("Bleibt"),item("Neu")];by("aItemsUpdate").click();await wait();
  assert.deepEqual(events(),[]);assert.deepEqual(archive().sort(),["Kuerbis","Sled"]);
  by("aItemsUpdate").click();await wait();assert.match(by("status").textContent,/Alles aktuell/);
  global.window=w;t.after(()=>{delete global.window;});
  const {readArchive}=require("../src/assets-tab");
  assert.deepEqual(readArchive(base).map(a=>a.token).sort(),["upgrade_kuerbis","upgrade_sled"]);assert.deepEqual(readArchive(home),[]);
});
