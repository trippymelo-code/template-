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

function epr(name="Hochformat",width=1080){
  return '<PremiereData><PresetID>abc-123</PresetID><PresetName>'+name+'</PresetName>'+
    '<ExporterClassID>1313424203</ExporterClassID><ExporterFileType>1211250228</ExporterFileType><DoVideo>true</DoVideo>'+
    '<ExporterParam><ParamIdentifier>ADBEVideoWidth</ParamIdentifier><ParamValue>'+width+'</ParamValue></ExporterParam>'+
    '<ExporterParam><ParamIdentifier>ADBEVideoHeight</ParamIdentifier><ParamValue>1920</ParamValue></ExporterParam></PremiereData>';
}
async function presetPanel(t,tmp,saved){
  const m=mock();
  const dom=new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"});
  const w=dom.window,by=id=>w.document.getElementById(id);
  t.after(()=>w.close());
  if(saved)w.localStorage.setItem("trippy.export.presets.v1",saved);
  w.cep_node={require:n=>n==="os"?{homedir:()=>tmp}:require(n)};
  w.cep={fs:{showOpenDialog:(_,folder)=>({err:0,data:[folder?tmp:path.join(tmp,"Änderung.epr")]})}};
  w.__adobe_cep__={evalScript(code,cb){cb(vm.runInContext(code,m.ctx));}};
  w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  await new Promise(resolve=>w.addEventListener("load",resolve,{once:true}));
  const click=async()=>{by("exportShort").click();await new Promise(r=>setImmediate(r));};
  return {...m,w,by,click};
}
test("A-36: Adobe-Vorgabe per ID, freie EPR-Wahl, Neustart und keine stille Ersatzvorgabe",async t=>{
  const tmp=fs.mkdtempSync(path.join(require("os").tmpdir(),"ame-selection-"));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const adobe=path.join(tmp,"Documents","Adobe");
  const presets=path.join(adobe,"Adobe Media Encoder","26.0","Presets");
  const profile=path.join(adobe,"Premiere Pro","26.0","Profile-Test");
  for(const d of [presets,profile])fs.mkdirSync(d,{recursive:true});
  const first=path.join(presets,"Short.epr"),second=path.join(tmp,"Änderung.epr");
  fs.writeFileSync(first,epr("Short/HD"));
  fs.writeFileSync(path.join(profile,"Adobe Premiere Pro Prefs"),
    "<ExportSettings.ExportedPreset.SaveAsFile>&lt;PresetID&gt;abc-123&lt;/PresetID&gt;</ExportSettings.ExportedPreset.SaveAsFile>");
  const a=await presetPanel(t,tmp);
  assert.equal(a.by("exportPreset").value,first);
  assert.match(a.by("exportDetails").textContent,/1080 × 1920/);
  await a.click();assert.equal(a.queue[0][2],first);
  fs.writeFileSync(second,epr("Test",1920));a.by("browsePreset").click();
  assert.match(a.by("status").textContent,/kein 9:16/);
  assert.equal(a.by("exportPreset").value,first);
  fs.writeFileSync(second,epr("Eigene Vorgabe"));a.by("browsePreset").click();
  const b=await presetPanel(t,tmp,a.w.localStorage.getItem("trippy.export.presets.v1"));
  assert.equal(b.by("exportPreset").value,second);
  await b.click();assert.equal(b.queue[0][2],second);
  fs.unlinkSync(second);b.by("refreshPresets").click();await b.click();
  assert.equal(b.queue.length,1);assert.match(b.by("status").textContent,/fehlt/);
});
test("A-36: Premiere-Direktexport ohne AME prüft Ergebnis, Dateityp und Preset",async t=>{
  const tmp=fs.mkdtempSync(path.join(require("os").tmpdir(),"ame-direct-"));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const m=await presetPanel(t,tmp);
  const preset=path.join(tmp,"Änderung.epr");
  fs.writeFileSync(preset,epr());m.by("browsePreset").click();
  m.ctx.app.encoder=null;
  m.by("startQueue").checked=true;
  const route=m.by("exportRoute");route.value="direct";route.onchange();
  assert.equal(m.by("queueOption").hidden,true);assert.equal(m.by("startQueue").checked,false);
  let output="",size=42,calls=0;
  m.ctx.File=function(file){this.fsName=file;this.parent={exists:true};this.exists=file===preset||file===output;this.length=size;};
  m.seq.exportAsMediaDirect=(file,selected,area)=>{
    assert.equal(selected,preset);assert.equal(area,0);calls++;output=file;return true;
  };
  m.seq.getExportFileExtension=()=>"mov";await m.click();assert.equal(calls,0);
  m.seq.getExportFileExtension=()=>".mp4";await m.click();
  assert.equal(calls,1);assert.match(m.by("status").textContent,/MP4 exportiert/);
  output="";size=0;await m.click();assert.match(m.by("status").textContent,/nicht bestätigt/);
  assert.equal(m.queue.length,0);
});
