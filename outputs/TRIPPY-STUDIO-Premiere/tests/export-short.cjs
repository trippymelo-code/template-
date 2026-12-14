const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {JSDOM}=require("jsdom");
const panel=path.join(__dirname,"../panel");
function mock(){
  const queue=[];
  const seq={sequenceID:"S",name:"SHORT_Demo",end:254016000000,
    getSettings:()=>({videoFrameWidth:1080,videoFrameHeight:1920})};
  const project={documentID:"P",activeSequence:seq,rootItem:{},sequences:{numSequences:0}};
  const encoder={launchEncoder:()=>0,encodeSequence(...args){queue.push(args);return "123";},
    startBatch(){queue.push("start");return 0;}};
  const ctx=vm.createContext({app:{project,encoder},Folder:{startup:{fsName:"C:/Adobe"},myDocuments:{fsName:"C:/Docs"}},
    File:function(file){this.fsName=file;this.parent={exists:true};this.exists=file.endsWith(".epr");}});
  vm.runInContext(fs.readFileSync(path.join(panel,"jsx/host.jsx"),"utf8"),ctx);
  const send=()=>JSON.parse(ctx.TrippyStudioCEP.exportShort("P","S","C:/out.mp4",true));
  return {queue,seq,ctx,send,encoder};
}
test("A-36: Panel übergibt den ganzen 9:16-Short mit H.264-Preset und startet nur auf Wunsch",async t=>{
  const {ctx,queue,seq}=mock();
  const dom=new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"});
  const w=dom.window,by=id=>w.document.getElementById(id);
  const tmp=fs.mkdtempSync(path.join(require("os").tmpdir(),"ame-"));
  t.after(()=>{w.close();fs.rmSync(tmp,{recursive:true,force:true});});
  w.cep_node={require:n=>n==="os"?{homedir:()=>tmp}:require(n)};
  let folders=[];
  w.cep={fs:{showOpenDialog:()=>({err:0,data:folders})}};
  w.__adobe_cep__={evalScript(code,cb){cb(vm.runInContext(code,ctx));}};
  w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  await new Promise(resolve=>w.addEventListener("load",resolve,{once:true}));
  const click=async()=>{by("exportShort").click();await new Promise(r=>setImmediate(r));};
  await click();assert.equal(queue.length,0);assert.match(by("status").textContent,/abgebrochen/);
  folders=[tmp];await click();
  assert.equal(queue.length,1,by("status").textContent);
  assert.equal(queue[0][0],seq);
  assert.equal(path.dirname(queue[0][1]),tmp);
  assert.match(queue[0][1],/SHORT_Demo_.*\.mp4$/);
  assert.match(queue[0][2],/4E49434B_48323634\/00 - Match Source - High bitrate\.epr$/);
  assert.deepEqual(queue[0].slice(3),[0,0]);
  by("startQueue").checked=true;await click();
  assert.equal(queue[2],"start");assert.match(by("status").textContent,/gestartet/);
});
test("A-36: Fremdsequenz, falsches Format, leere Timeline, fehlendes Preset, belegtes Ziel und fehlender Encoder",()=>{
  for(const change of [
    m=>m.seq.sequenceID="other",m=>m.seq.name="Replay",m=>m.seq.end=0,
    m=>m.seq.getSettings=()=>({videoFrameWidth:1920,videoFrameHeight:1080}),
    m=>m.ctx.File=function(){this.exists=false;this.parent={exists:true};},
    m=>m.ctx.File=function(){this.exists=true;this.parent={exists:true};},
    m=>m.ctx.app.encoder=null,m=>m.encoder.launchEncoder=()=>1,m=>m.encoder.encodeSequence=()=>"0"
  ]){
    const m=mock();change(m);assert.equal(m.send().ok,false);assert.equal(m.queue.length,0);
  }
  const m=mock();m.encoder.startBatch=()=>{throw Error("busy");};
  assert.equal(m.send().value.started,false);assert.equal(m.queue.length,1);
});
