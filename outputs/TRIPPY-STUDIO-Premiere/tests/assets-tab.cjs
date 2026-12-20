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
  by("aDuration").value="4";by("aY").value=".25";assert.equal(by("aInsert").hidden,false);assert.equal(by("aInsert").disabled,false);assert.equal(by("aInsert").parentElement.id,"assets");by("aInsert").click();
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
