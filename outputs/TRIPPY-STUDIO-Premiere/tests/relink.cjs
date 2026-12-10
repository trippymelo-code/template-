// 0.1.30: „Text & Stil im aktiven Short aktualisieren" verknüpft den Bild-Titel neu. Seit 0.1.24 liegt
// der Titel auf V5 (Branding V4), Shorts bis 0.1.23 haben ihn auf V4. Führt das echte host.jsx aus.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
function list(key,items=[]){Object.defineProperty(items,key,{get(){return this.length}});return items;}
function setup(titleTrack){
  const item=p=>({path:p,getMediaPath(){return this.path},canChangeMediaPath:()=>true,changeMediaPath(x){this.path=x;}});
  const brand=item("C:\\Medien\\Branding.tga"),title=item("C:\\Medien\\Titel.tga");
  const tracks=list("numTracks",[0,1,2,3,4,5].map(()=>({clips:list("numItems")})));
  tracks[3].clips.push({projectItem:titleTrack===3?title:brand});
  tracks[4].clips.push({projectItem:titleTrack===3?brand:title});
  const seq={sequenceID:"9",videoTracks:tracks};
  const p={documentID:"A",rootItem:{},activeSequence:seq};
  const ctx=vm.createContext({app:{project:p},Folder:{},File:function(){},Time:function(){}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../panel/jsx/host.jsx"),"utf8"),ctx);
  const call=(...args)=>JSON.parse(vm.runInContext("TrippyStudioCEP.relink("+args.map(a=>JSON.stringify(a)).join(",")+")",ctx));
  return {brand,title,call};
}
test("Titel auf V5 (ab 0.1.24) wird neu verknüpft, Branding bleibt",()=>{
  const {brand,title,call}=setup(4),r=call("A","9","C:\\Medien\\Titel.tga","C:\\Medien\\Hook_neu.tga");
  assert.equal(r.ok,true,r.error);
  assert.equal(title.path,"C:\\Medien\\Hook_neu.tga");
  assert.equal(brand.path,"C:\\Medien\\Branding.tga");
});
test("Titel auf V4 (Shorts bis 0.1.23) wird weiter neu verknüpft",()=>{
  const {brand,title,call}=setup(3),r=call("A","9","C:\\Medien\\Titel.tga","C:\\Medien\\Hook_neu.tga");
  assert.equal(r.ok,true,r.error);
  assert.equal(title.path,"C:\\Medien\\Hook_neu.tga");
  assert.equal(brand.path,"C:\\Medien\\Branding.tga");
});
test("Fehlt die ursprüngliche Titelgrafik, bricht das Neuverknüpfen ab",()=>{
  const {call}=setup(4),r=call("A","9","C:\\Medien\\Anders.tga","C:\\Medien\\Hook_neu.tga");
  assert.equal(r.ok,false);
  assert.match(r.error,/Titelgrafik/);
});
