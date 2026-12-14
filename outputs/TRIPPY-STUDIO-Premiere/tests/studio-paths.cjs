const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("fs"),path=require("path"),os=require("os");
test("Migration, eigene Ordner, Projekttrennung und Wiederherstellung ohne CEP-Cache",t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"studio-"));
  const values=new Map();
  let flush;
  global.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  global.window={location:{protocol:"file:"},__adobe_cep__:{},
    addEventListener:(event,fn)=>{flush=fn;},
    cep_node:{require:n=>n==="os"?{homedir:()=>tmp}:require(n)}};
  t.after(()=>{delete global.window;delete global.localStorage;fs.rmSync(tmp,{recursive:true,force:true});});
  const {studio,library,media}=require("../src/studio-paths");
  window.__adobe_cep__.getSystemPath=key=>key==="desktop"?"file:///C:/OneDrive/Max%20M%C3%BCller/Desktop":"";
  if(process.platform==="win32")assert.equal(studio(),path.join("C:/OneDrive/Max Müller/Desktop","TRIPPY STUDIO - Lokale Daten","01 Studio"));
  delete window.__adobe_cep__.getSystemPath;
  const name="09 Sound Library";
  values.set("sound",path.join(path.dirname(studio()),name).toUpperCase()+"/");
  assert.equal(library(name,"sound"),studio(name));
  assert.equal(values.get("sound"),studio(name));
  values.set("sound",tmp);
  assert.equal(library(name,"sound"),tmp);
  assert.notEqual(media({id:"A"}),media({id:"B"}));
  const store=require("../src/core/store");
  const data=store.read();
  data.entries.push({name:"Test",settings:data.last});
  store.persist(data);flush();
  values.clear();
  assert.equal(store.read().entries[0].name,"Test");
});
