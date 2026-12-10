// 0.1.30: Live-Bearbeitung ist alles oder nichts. Lehnt Premiere einen Wert ab, werden die bereits
// geschriebenen Werte zurückgesetzt. Führt das echte host.jsx aus.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
function list(key,items=[]){Object.defineProperty(items,key,{get(){return this.length}});return items;}
function param(displayName,v,rejects){
  return {displayName,v,writes:[],setValue(x){this.writes.push(x);if(!rejects||rejects(x))this.v=x;},getValue(){return this.v},isTimeVarying:()=>false};
}
function setup(rejectScale){
  // Werte wie in Premiere aus derselben Skriptumgebung wie host.jsx (Array-Prüfung per instanceof).
  const ctx=vm.createContext({Folder:{},File:function(){},Time:function(){}});
  const pos=param("Position",vm.runInContext("[0.5,0.5]",ctx)),scale=param("Scale",100,x=>!rejectScale||x===100),op=param("Opacity",100);
  const clip={nodeId:"n1",projectItem:{isSequence:()=>false,getMediaPath:()=>"C:\\Medien\\Spiel.mp4"},
    components:list("numItems",[{matchName:"ADBE Motion",properties:list("numItems",[pos,scale])},{matchName:"ADBE Opacity",properties:list("numItems",[op])}])};
  const seq={sequenceID:"9",getSettings:()=>({videoFrameWidth:1080,videoFrameHeight:1920}),
    videoTracks:list("numTracks",[{clips:list("numItems",[clip])}])};
  const p={documentID:"A",rootItem:{},activeSequence:seq,sequences:list("numSequences",[seq])};
  ctx.app={project:p};
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../panel/jsx/host.jsx"),"utf8"),ctx);
  const call=(...args)=>JSON.parse(vm.runInContext("TrippyStudioCEP.apply("+args.map(a=>JSON.stringify(a)).join(",")+")",ctx));
  const edit={index:0,path:"C:/Medien/Spiel.mp4",position:[0.3,0.4],opacity:80,scale:0.5,heightScale:0.5};
  return {pos,scale,op,edit,call};
}
test("Alle Werte werden geschrieben, wenn Premiere sie übernimmt",()=>{
  const {pos,scale,op,edit,call}=setup(false),r=call("A","9",1080,1920,[edit]);
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(JSON.parse(JSON.stringify([pos.v,scale.v,op.v])),[[0.3,0.4],50,80]);
});
test("Lehnt Premiere die Skalierung ab, werden Position und Deckkraft zurückgesetzt",()=>{
  const {pos,scale,op,edit,call}=setup(true),r=call("A","9",1080,1920,[edit]);
  assert.equal(r.ok,false);
  assert.match(r.error,/Skalierung/);
  assert.doesNotMatch(r.error,/Rücknahme unvollständig/);
  assert.deepEqual(JSON.parse(JSON.stringify([pos.v,scale.v,op.v])),[[0.5,0.5],100,100]);
  assert.ok(pos.writes.length>=2,"Position wurde geschrieben und zurückgesetzt");
});
test("Anderer Short aktiv: nichts wird geschrieben",()=>{
  const {pos,edit,call}=setup(false),r=call("A","8",1080,1920,[edit]);
  assert.equal(r.ok,false);
  assert.equal(pos.writes.length,0);
});
