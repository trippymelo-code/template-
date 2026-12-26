// 0.2.31 Phase 1: OBS-Mehrspurton sicher in den Short übernehmen (A1 Gameplay, A2 Stimme, A6 Stream Mix).
const {test}=require("node:test"),assert=require("node:assert/strict");
const setup=require("./helpers/audio-host"),tone=require("../src/core/audio-tracks");
const SPLIT={voice:2,mix:1,occupied:[0,1,2]};

function cutTimeline(h,streams=3,count=3){
  const s=h.sequence("Schnitt",{v:1,a:count,w:1920,h:1080}),f=h.file("obs.mkv",streams);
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
function fromFile(h,split,crop=[0,0,1,1]){
  const f=h.file("obs.mkv",h.streams||3),path=f.getMediaPath();
  const layer={path,start:2,frames:60,pos:[.5,.5],scale:1,opacity:100,crop,label:"Gameplay"};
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
  assert.deepEqual(tone.validate({mode:"split",voice:1,mix:null},l),{voice:1,mix:null,occupied:[0,1,2]});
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
test("Timeline: A1 Gameplay, A2 Stimme, A6 Stream Mix, alle hörbar, A3–A5 frei, Quelle unverändert",()=>{
  const h=setup(),s=cutTimeline(h),before=snapshot(h,s),r=fromTimeline(h,s,SPLIT);
  assert.equal(r.ok,true,r.error);
  const short=h.p.activeSequence;assert.equal(short.name,"SHORT_X");
  assert.deepEqual(h.audio(short),[[["TON_X · Gameplay",0,4,1]],[["TON_X · Stimme",0,4,1]],[],[],[],[["TON_X · Stream Mix",0,4,1]]]);
  assert.deepEqual(short.audioTracks.map(t=>t.muted),Array(6).fill(false));
  // Je Rolle ist genau die passende Quellspur hörbar: kein doppelter und kein fehlender Ton.
  const open=n=>h.seqs.find(q=>q.name==="TON_X · "+n).audioTracks.map((t,i)=>t.muted?null:i).filter(i=>i!==null);
  assert.deepEqual([open("Gameplay"),open("Stimme"),open("Stream Mix")],[[0],[2],[1]]);
  assert.equal(short.videoTracks[1].clips.length,1);assert.equal(short.videoTracks[0].clips.length,0,"kein Bild der Tonkopien");
  assert.equal(snapshot(h,s),before);assert.match(r.value.note,/A2 Stimme, A6 Stream Mix\.(?! In der Quelle stumm)/);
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
test("Weitere Quellspuren gehen nicht verloren, Stream Mix ist optional",()=>{
  const h=setup(),s=cutTimeline(h),r=fromTimeline(h,s,{voice:1,mix:null});
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(h.seqs.find(q=>q.name==="TON_X · Gameplay").audioTracks.map(t=>t.muted),[false,true,false]);
  assert.equal(h.p.activeSequence.audioTracks.length,3);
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
test("Sounds nutzen A3–A5, dann A7 – nie A6, auch nicht hinter dem Stream Mix",()=>{
  const h=setup(),s=cutTimeline(h);fromTimeline(h,s,SPLIT);
  const short=h.p.activeSequence,kept=()=>JSON.stringify([0,1,5].map(i=>h.audio(short)[i])),before=kept();
  const hit=h.file("hit.mp3",1,1),spots=[];
  for(let i=0;i<4;i++){const r=h.call("sound","A",short.sequenceID,{file:hit.getMediaPath(),at:5,duration:1,gain:0});assert.equal(r.ok,true,r.error);spots.push(r.value.trackLabel);}
  assert.deepEqual(spots,["A3","A4","A5","A7"],"bei 5 s ist A6 leer und bleibt es");
  assert.equal(kept(),before);
  // „Nur A3“ bricht bei Belegung weiter ab, statt auszuweichen.
  assert.match(h.call("sound","A",short.sequenceID,{file:hit.getMediaPath(),at:5,duration:1,gain:0,strictA3:true}).error,/A3 ist hier schon belegt/);
  assert.equal(kept(),before);
});
for(const xml of [0,1,3])test("XML-Import mit "+xml+" übernommenen Tonspuren: alle drei Rollen genau einmal",()=>{
  const h=setup({xml}),r=fromFile(h,SPLIT,[.1,.1,.5,.5]);assert.equal(r.ok,true,r.error);
  const s=h.p.activeSequence;assert.equal(s.fromXml,true,"XML-Weg wurde benutzt");
  assert.deepEqual(h.audio(s),[[["TON_X · Gameplay",0,2,0]],[["TON_X · Stimme",0,2,0]],[],[],[],[["TON_X · Stream Mix",0,2,0]]]);
  assert.deepEqual(h.seqs.find(q=>q.name==="REPLAY_X").audioTracks.map(t=>[t.clips.length,t.muted]),[[1,false],[1,false],[1,false]]);
});
test("Kanalzahl ist keine Streamzahl: Stereo-Info mit drei Spuren und Stereo mit einer Spur",()=>{
  const h=setup();
  for(const [clips,want] of [[1,[0]],[3,[0,1,2]]]){
    const f=h.file("c"+clips+".mkv",clips);
    Object.assign(f,{getInPoint:()=>({seconds:0}),getOutPoint:()=>({seconds:5}),getFootageInterpretation:()=>({frameRate:60}),getProjectColumnsMetadata:()=>"[]",getAudioChannelMapping:()=>({audioClipsNumber:clips,audioChannelsType:1})});
    const r=h.call("capture",false,f.getMediaPath());assert.equal(r.ok,true,r.error);assert.deepEqual(r.value.audioLayout.occupied,want);
  }
});
test("Andere Spurzahl als angezeigt: keine Trennung, Gesamtton bleibt",()=>{
  const h=setup();h.streams=2;const r=fromFile(h,SPLIT);
  assert.equal(r.ok,true,r.error);assert.match(r.value.note,/2 belegte Tonspuren, zugeordnet waren 3/);
  assert.deepEqual(h.audio(h.p.activeSequence).map(t=>t.map(c=>c[0])),[["obs.mkv"],["obs.mkv"],[]]);
});
test("Stummgeschaltete Quellspur bleibt still, wird gemeldet und die Quelle nicht verändert",()=>{
  const h=setup(),s=cutTimeline(h);s.audioTracks[1].muted=true;const before=snapshot(h,s),r=fromTimeline(h,s,SPLIT);
  assert.match(r.value.note,/In der Quelle stumm .*: A2\./);assert.equal(snapshot(h,s),before);
  assert.deepEqual(h.seqs.find(q=>q.name==="TON_X · Stream Mix").audioTracks.map(t=>t.muted),[true,true,true]);
});
test("Export: beide Wege erhalten den Short mit A1, A2 und A6 unverändert und hörbar",()=>{
  const h=setup(),s=cutTimeline(h);fromTimeline(h,s,SPLIT);const short=h.p.activeSequence,before=snapshot(h,short),seen=[];
  h.app.encoder={launchEncoder:()=>0,encodeSequence(q){seen.push([q,snapshot(h,q)]);return "7";}};
  short.exportAsMediaDirect=function(){seen.push([this,snapshot(h,this)]);return false;};
  assert.equal(h.call("exportShort","A",short.sequenceID,"C:/out/neu.mp4",false,"").ok,true);
  h.call("renderShort","A",short.sequenceID,"C:/out/neu.mp4","");
  assert.deepEqual(seen,[[short,before],[short,before]]);
  assert.deepEqual([0,1,5].map(i=>[short.audioTracks[i].clips.length,short.audioTracks[i].muted]),Array(3).fill([1,false]));
});
test("A2 mit fremdem Zusatzton: nichts wird überschrieben",()=>{
  const h=setup(),s=cutTimeline(h),music=h.file("musik.wav"),path="sequence:"+s.sequenceID;
  const layer={path,start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1],label:"Gameplay"};
  const r=h.call("finish","A","SHORT_X","S.xml",[null,layer],[path,music.getMediaPath()],1080,1920,30,0,null,[{start:1,frames:120},{start:0,frames:120}],true,SPLIT);
  assert.equal(r.ok,true,r.error);assert.match(r.value.note,/Gesamtton verwendet: Kein Platz.*A2/);
  assert.deepEqual(h.audio(h.p.activeSequence).map(t=>t.map(c=>c[0])).slice(0,3),[["Schnitt"],["musik.wav"],[]]);
});

// --- Panel ---
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{JSDOM}=require("jsdom");
async function panel(h,run){
  const root=path.join(__dirname,"../panel"),tmp=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-tone-"));
  const w=new JSDOM(fs.readFileSync(path.join(root,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"}).window;
  const finishes=[],applies=[],el=id=>w.document.getElementById(id);
  w.localStorage.setItem("trippy.assets.token",tmp);
  w.cep_node={require:n=>n==="os"?{...os,homedir:()=>tmp}:require(n)};
  w.__adobe_cep__={evalScript(code,cb){
    const method=code.match(/^TrippyStudioCEP\.(\w+)/)[1],args=JSON.parse("["+code.slice(code.indexOf("(")+1,-1)+"]");
    if(method==="finish"){finishes.push(args);return cb(JSON.stringify({ok:true,value:{id:"NEW",note:""}}));}
    if(method==="apply"){applies.push(args);return cb(JSON.stringify({ok:true,value:{}}));}
    cb(JSON.stringify(h.call(method,...args)));
  }};
  const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
  try{
    w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));w.document.dispatchEvent(new w.Event("DOMContentLoaded"));await settle();
    const pick=async(id,v)=>{el(id).value=v;el(id).dispatchEvent(new w.Event("change"));await settle();};
    await run({el,settle,pick,finishes,applies,w});
  }finally{w.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
test("Panel: OBS-Spuren werden angezeigt und an den Host übergeben",()=>{
  const h=setup();cutTimeline(h);
  return panel(h,async({el,settle,finishes})=>{
    el("timeline").click();await settle();
    assert.equal(el("audioTracks").hidden,false);assert.equal(el("voiceTrack").value,"2");assert.equal(el("mixTrack").value,"1");
    el("generate").click();await settle();
    assert.equal(finishes.length,1,el("status")?.textContent);assert.deepEqual(finishes[0][12],{voice:2,mix:1,occupied:[0,1,2]});
  });
});
test("Panel: Unklare Spuren stoppen das Erstellen, bis eine Wahl getroffen ist",()=>{
  const h=setup(),s=cutTimeline(h);s.audioTracks[2].clips[1].remove();
  return panel(h,async({el,settle,pick,finishes})=>{
    el("generate").click();await settle();
    assert.equal(finishes.length,0);assert.equal(el("voiceTrack").value,"");
    await pick("voiceTrack","2");await pick("mixTrack","1");
    el("generate").click();await settle();
    assert.deepEqual(finishes[0][12],{voice:2,mix:1,occupied:[0,1,2]});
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
for(const kind of ["MKV","Timeline"])test("Werte laden und Live-Sync: Ton derselben Quelle ("+kind+") auf A2 gilt nicht als doppelter Zusatzton",()=>{
  const h=setup(),s=cutTimeline(h);
  return panel(h,async({el,settle,finishes,applies,w})=>{
    el("generate").click();await settle();
    const [,name,xmlFile]=finishes[0];
    let xml=fs.readFileSync(xmlFile,"utf8");
    if(kind==="MKV")xml=xml.split("sequence:"+s.sequenceID).join("file://localhost/C:/Videos/obs.mkv");
    const a1=xml.match(/<clipitem id="a1">[\s\S]*?<\/clipitem>/)[0];
    fs.writeFileSync(xmlFile,xml.replace(a1,()=>a1+a1.replace('id="a1"','id="a2"')));
    h.sequence(name).sequenceID="NEW";h.p.openSequence("NEW");
    el("loadShort").click();await settle();assert.match(el("status").textContent,/geladen/);
    const zoom=w.document.querySelector('[data-setting="bgZoom"]');
    zoom.value="185";zoom.dispatchEvent(new w.Event("input"));
    await new Promise(r=>setTimeout(r,200));await settle();
    assert.equal(applies.length,1,el("status").textContent);assert.doesNotMatch(el("status").textContent,/zweimal/);
  });
});
test("Zusatzton und getrennte Stimme zugleich: Erstellen stoppt vor jeder Änderung",()=>{
  const h=setup();cutTimeline(h);
  const f=h.file("musik.wav");
  Object.assign(f,{getInPoint:()=>({seconds:0}),getOutPoint:()=>({seconds:9}),getFootageInterpretation:()=>null,getProjectColumnsMetadata:()=>JSON.stringify([{ColumnID:"AudioInfo",ColumnValue:"Stereo"}])});
  h.app.getCurrentProjectViewSelection=()=>[f];h.p.activeSequence.getSelection=()=>[];
  return panel(h,async({el,settle,finishes,w})=>{
    el("timeline").click();await settle();el("fineButton").click();
    const button=[...w.document.querySelectorAll("button")].find(b=>b.textContent==="Auswahl als Zusatzton A2");
    button.click();await settle();const n=h.seqs.length;
    el("generate").click();await settle();
    assert.match(el("status").textContent,/brauchen beide A2/);assert.equal(finishes.length,0);assert.equal(h.seqs.length,n);
  });
});

test("In/Out: weitere Spur außerhalb des Schnitts ändert die Zuordnung nicht",()=>{
  const h=setup(),src=cutTimeline(h,3,4);
  h.put(src.audioTracks[3],h.file("other.wav"),0,.5,0);
  const r=fromTimeline(h,src,SPLIT);
  assert.equal(r.ok,true,r.error);assert.match(r.value.note,/Ton getrennt/);
  assert.equal(h.p.activeSequence.audioTracks[5].clips.length,1);
});
test("Unerwartetes Begleitvideo wird beim Rückfall auf Gesamtton entfernt",()=>{
  const h=setup({foreignVideo:true}),r=fromFile(h,SPLIT);
  assert.equal(r.ok,true,r.error);assert.match(r.value.note,/Gesamtton verwendet/);
  assert.equal(h.p.activeSequence.videoTracks[0].clips.length,0);
  assert.equal(h.p.activeSequence.length(),2);
});
test("Tonkopien liegen im Ordner „TRIPPY Ton“ und ihre Tabs sind zu, der Short ist aktiv",()=>{
  const h=setup(),s=cutTimeline(h),r=fromTimeline(h,s,SPLIT);assert.equal(r.ok,true,r.error);
  const stems=h.seqs.filter(q=>/^TON_/.test(q.name));assert.equal(stems.length,3);
  assert.deepEqual(stems.map(q=>[q.projectItem.bin,q.tab]),Array(3).fill(["TRIPPY Ton",false]));
  assert.equal(h.p.activeSequence.name,"SHORT_X");assert.equal(h.p.rootItem.children.length,1);
});
test("Gescheiterte Trennung lässt keine Tonkopien zurück",()=>{
  for(const opts of [{noMute:true},{failInsert:item=>/Stimme/.test(item.name)}]){
    const h=setup(opts),s=cutTimeline(h),r=fromTimeline(h,s,SPLIT);assert.equal(r.ok,true,r.error);
    assert.match(r.value.note,/Gesamtton verwendet/);assert.deepEqual(h.seqs.filter(q=>/^TON_|Copy/.test(q.name)).map(q=>q.name),[]);
    assert.equal(h.p.activeSequence.name,"SHORT_X");
  }
});
