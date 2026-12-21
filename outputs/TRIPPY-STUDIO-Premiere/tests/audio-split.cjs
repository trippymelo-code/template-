// 0.2.31 Phase 1: OBS-Mehrspurton sicher in den Short übernehmen (A1 Gameplay, A2 Stimme, A6 Stream Mix).
const {test}=require("node:test"),assert=require("node:assert/strict");
const setup=require("./helpers/audio-host"),tone=require("../src/core/audio-tracks");
const SPLIT={voice:2,mix:1,muteMix:true};

function cutTimeline(h,streams=3){
  const s=h.sequence("Schnitt",{v:1,a:3,w:1920,h:1080}),f=h.file("obs.mkv",streams);
  for(const [at,from] of [[0,0],[3,5]]){
    h.put(s.videoTracks[0],f,at,3,from);
    for(let i=0;i<streams;i++)h.put(s.audioTracks[i],f,at,3,from);
  }
  h.p.activeSequence=s;return s;
}
function fromTimeline(h,src,split){
  const path="sequence:"+src.sequenceID,layer={path,start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1],label:"Gameplay"};
  return h.call("finish","A","SHORT_X","S.xml",[null,layer],[path],1080,1920,30,0,null,[{start:1,frames:120}],true,split);
}
function fromFile(h,split){
  const f=h.file("obs.mkv",h.streams||3),path=f.getMediaPath();
  const layer={path,start:2,frames:60,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1],label:"Gameplay"};
  return h.call("finish","A","SHORT_X","S.xml",[null,layer],[path],1080,1920,30,0,
    {name:"REPLAY_X",path,w:1920,h:1080,fps:30,frames:60,start:2,audio:true},[{start:2,frames:60}],false,split);
}
const snapshot=(h,s)=>JSON.stringify([h.audio(s),s.audioTracks.map(t=>t.muted),s.videoTracks.map(t=>t.clips.length)]);

test("Zuordnung: OBS-Muster automatisch, Einspur unverändert, sonst Wahl nötig",()=>{
  assert.deepEqual(tone.detect({occupied:[0,1,2],parallel:true}),{mode:"split",voice:2,mix:1});
  for(const l of [undefined,{occupied:[]},{occupied:[0],parallel:true}])assert.equal(tone.detect(l).mode,"whole");
  for(const l of [{occupied:[0,1],parallel:true},{occupied:[0,1,2],parallel:false},{occupied:[0,1,2,3],parallel:true}]){
    assert.equal(tone.detect(l).mode,"ask");assert.throws(()=>tone.validate(tone.detect(l),l),/nicht eindeutig/);
  }
  const l={occupied:[0,1,2],parallel:false};
  assert.deepEqual(tone.validate({mode:"split",voice:1,mix:null},l),{voice:1,mix:null});
  assert.equal(tone.validate({mode:"whole"},l),null);
  assert.throws(()=>tone.validate({mode:"split",voice:4},l),/leer/);
  assert.throws(()=>tone.validate({mode:"split",voice:1,mix:1},l),/verschiedene/);
});
test("Host erkennt geschnittene Mehrspurclips und abweichende Spuren",()=>{
  const h=setup(),s=cutTimeline(h);
  assert.deepEqual(h.call("timeline").value.audioLayout,{occupied:[0,1,2],parallel:true});
  s.audioTracks[2].clips[1].remove();
  assert.deepEqual(h.call("timeline").value.audioLayout,{occupied:[0,1,2],parallel:false});
  const one=setup();cutTimeline(one,1);
  assert.deepEqual(one.call("timeline").value.audioLayout,{occupied:[0],parallel:true});
});
test("Timeline: A1 Gameplay, A2 Stimme, A6 Stream Mix stumm, A3–A5 frei, Quelle unverändert",()=>{
  const h=setup(),s=cutTimeline(h),before=snapshot(h,s),r=fromTimeline(h,s,SPLIT);
  assert.equal(r.ok,true,r.error);
  const short=h.p.activeSequence;assert.equal(short.name,"SHORT_X");
  assert.deepEqual(h.audio(short),[[["TON_X · Gameplay",0,4,1]],[["TON_X · Stimme",0,4,1]],[],[],[],[["TON_X · Stream Mix",0,4,1]]]);
  assert.deepEqual(short.audioTracks.map(t=>t.muted),[false,false,false,false,false,true]);
  // Je Rolle ist genau die passende Quellspur hörbar: kein doppelter und kein fehlender Ton.
  const open=n=>h.seqs.find(q=>q.name==="TON_X · "+n).audioTracks.map((t,i)=>t.muted?null:i).filter(i=>i!==null);
  assert.deepEqual([open("Gameplay"),open("Stimme"),open("Stream Mix")],[[0],[2],[1]]);
  assert.equal(short.videoTracks[1].clips.length,1);assert.equal(short.videoTracks[0].clips.length,0,"kein Bild der Tonkopien");
  assert.equal(snapshot(h,s),before);assert.match(r.value.note,/A2 Stimme, A6 Stream Mix \(stumm\)/);
});
test("Videodatei: Spuren kommen aus der Replay-Sequenz, Replay bleibt vollständig",()=>{
  const h=setup(),r=fromFile(h,SPLIT);assert.equal(r.ok,true,r.error);
  assert.deepEqual(h.audio(h.p.activeSequence).map(t=>t.map(c=>c[0])),[["TON_X · Gameplay"],["TON_X · Stimme"],[],[],[],["TON_X · Stream Mix"]]);
  assert.deepEqual(h.audio(h.p.activeSequence)[1][0].slice(1),[0,2,0]);
  const replay=h.seqs.find(q=>q.name==="REPLAY_X");
  assert.deepEqual(replay.audioTracks.map(t=>[t.clips.length,t.muted]),[[1,false],[1,false],[1,false]]);
});
test("Ohne Trennung und bei Einspurclips bleibt alles beim Gesamtton",()=>{
  const h=setup(),s=cutTimeline(h,1),r=fromTimeline(h,s,null);
  assert.equal(r.ok,true,r.error);assert.deepEqual(h.audio(h.p.activeSequence),[[["Schnitt",0,4,1]],[],[]]);
  assert.equal(h.seqs.length,2,"keine Tonkopien");
});
test("Weitere Quellspuren gehen nicht verloren, Stream Mix ist optional und auf Wunsch hörbar",()=>{
  let h=setup(),s=cutTimeline(h),r=fromTimeline(h,s,{voice:1,mix:null});
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(h.seqs.find(q=>q.name==="TON_X · Gameplay").audioTracks.map(t=>t.muted),[false,true,false]);
  assert.equal(h.p.activeSequence.audioTracks.length,3);
  h=setup();s=cutTimeline(h);r=fromTimeline(h,s,{...SPLIT,muteMix:false});
  assert.equal(h.p.activeSequence.audioTracks[5].muted,false);
});
for(const [name,opts] of [["Stummschalten nicht möglich",{noMute:true}],["Sequenzkopie nicht möglich",{noClone:true}],
  ["Einfügen der Stimme scheitert",{failInsert:i=>/Stimme/.test(i.name)}],["Einfügen des Stream Mix scheitert",{failInsert:i=>/Stream Mix/.test(i.name)}]])
test("Fehlerfall Timeline: "+name+" → Gesamtton bleibt genau einmal",()=>{
  const h=setup(opts),s=cutTimeline(h),r=fromTimeline(h,s,SPLIT);
  assert.equal(r.ok,true,r.error);assert.match(r.value.note,/Gesamtton verwendet/);
  assert.equal(h.p.activeSequence.name,"SHORT_X");
  assert.deepEqual(h.audio(h.p.activeSequence).filter(t=>t.length),[[["Schnitt",0,4,1]]]);
});
test("Fehlerfall Datei: Originalton wird im richtigen Quellbereich zurückgelegt",()=>{
  const h=setup({failInsert:i=>/Stimme/.test(i.name)}),r=fromFile(h,SPLIT);
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(h.audio(h.p.activeSequence).filter(t=>t.length),Array(3).fill([["obs.mkv",0,2,2]]));
});
test("Soundeinfügung lässt Stimme und stummen Stream Mix unberührt",()=>{
  const h=setup(),s=cutTimeline(h);fromTimeline(h,s,SPLIT);
  const short=h.p.activeSequence,voice=JSON.stringify(h.audio(short)[1]);
  const hit=h.file("hit.mp3",1,1),spots=[];
  for(let i=0;i<4;i++){const r=h.call("sound","A",short.sequenceID,{file:hit.getMediaPath(),at:5,duration:1,gain:0});assert.equal(r.ok,true,r.error);spots.push(r.value.trackLabel);}
  assert.deepEqual(spots,["A3","A4","A5","A7"],"A6 ist stumm und wird übersprungen");
  assert.equal(JSON.stringify(h.audio(short)[1]),voice);
});

// --- Panel ---
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{JSDOM}=require("jsdom");
async function panel(h,run){
  const root=path.join(__dirname,"../panel"),tmp=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-tone-"));
  const w=new JSDOM(fs.readFileSync(path.join(root,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"}).window;
  const finishes=[],el=id=>w.document.getElementById(id);
  w.localStorage.setItem("trippy.assets.token",tmp);
  w.cep_node={require:n=>n==="os"?{...os,homedir:()=>tmp}:require(n)};
  w.__adobe_cep__={evalScript(code,cb){
    const method=code.match(/^TrippyStudioCEP\.(\w+)/)[1],args=JSON.parse("["+code.slice(code.indexOf("(")+1,-1)+"]");
    if(method==="finish"){finishes.push(args);return cb(JSON.stringify({ok:true,value:{id:"NEW",note:""}}));}
    cb(JSON.stringify(h.call(method,...args)));
  }};
  const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
  try{
    w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));w.document.dispatchEvent(new w.Event("DOMContentLoaded"));await settle();
    const pick=async(id,v)=>{el(id).value=v;el(id).dispatchEvent(new w.Event("change"));await settle();};
    await run({el,settle,pick,finishes,w});
  }finally{w.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
test("Panel: OBS-Spuren werden angezeigt und an den Host übergeben",()=>{
  const h=setup();cutTimeline(h);
  return panel(h,async({el,settle,finishes})=>{
    el("timeline").click();await settle();
    assert.equal(el("audioTracks").hidden,false);assert.equal(el("voiceTrack").value,"2");assert.equal(el("mixTrack").value,"1");
    assert.equal(el("mixAudible").checked,false);
    el("generate").click();await settle();
    assert.equal(finishes.length,1,el("status")?.textContent);assert.deepEqual(finishes[0][12],{voice:2,mix:1,muteMix:true});
  });
});
test("Panel: Unklare Spuren stoppen das Erstellen, bis eine Wahl getroffen ist",()=>{
  const h=setup(),s=cutTimeline(h);s.audioTracks[2].clips[1].remove();
  return panel(h,async({el,settle,pick,finishes})=>{
    el("generate").click();await settle();
    assert.equal(finishes.length,0);assert.equal(el("voiceTrack").value,"");
    await pick("voiceTrack","2");await pick("mixTrack","1");
    el("generate").click();await settle();
    assert.deepEqual(finishes[0][12],{voice:2,mix:1,muteMix:true});
    await pick("voiceTrack","whole");el("generate").click();await settle();
    assert.equal(finishes[1][12],null);
  });
});
test("Panel: Einspurquelle zeigt keine Auswahl und übergibt keine Trennung",()=>{
  const h=setup();cutTimeline(h,1);
  return panel(h,async({el,settle,finishes})=>{
    el("generate").click();await settle();
    assert.equal(el("audioTracks").hidden,true);assert.equal(finishes[0][12],null);
  });
});
