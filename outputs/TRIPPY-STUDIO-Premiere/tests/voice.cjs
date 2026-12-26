// 0.2.31 Phase 2/3: Stimmeffekte (Reverb, Demon Voice, Slow Pitch) und Live-Prüfung.
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{JSDOM}=require("jsdom");
const setup=require("./helpers/audio-host"),voice=require("../src/core/voice");

function short(opts={}){
  const h=setup(opts),s=h.sequence("SHORT_X",{v:6,a:6}),game=h.file("game.mp4");
  h.put(s.videoTracks[5],game,0,10,0);
  ["Gameplay","Stimme",0,0,0,"Stream Mix"].forEach((r,i)=>{if(!r)return;
    const q=h.sequence("TON_X · "+r,{v:1,a:3});h.put(s.audioTracks[i],q.projectItem,0,10,1);});
  h.p.activeSequence=s;s.pos=4;
  const job=(effect,more={})=>({effect,track:1,at:4,duration:2,depth:6,hall:effect==="reverb"?40:0,decay:2.5,curve:"even",whole:false,...more});
  return {h,s,job,add:(e,m)=>h.call("voiceApply","A",h.p.activeSequence.sequenceID,job(e,m)),
    remove:(e,at=4)=>h.call("voiceRemove","A",h.p.activeSequence.sequenceID,{effect:e,at})};
}
const state=(h,s)=>JSON.stringify([h.audio(s),s.audioTracks.map(t=>t.clips.map(c=>[c.name,c.components.map(x=>[x.displayName,x.properties.map(p=>p.value)])])),s.videoTracks.map(t=>t.clips.map(c=>[c._s,c._e,c._i])),s.length()]);
const part=(s,i=1)=>s.audioTracks[1].clips[i],fx=(c,n)=>c.components.find(x=>x.displayName===n);
const val=(c,n,p)=>fx(c,n).properties.find(x=>x.displayName===p);

test("Demon Voice: nur das Segment der Stimme, Original, Bild und Länge unverändert, Entfernen stellt her",()=>{
  const {h,s,add,remove}=short(),before=state(h,s),r=add("demon");
  assert.equal(r.ok,true,r.error);
  const c=h.p.activeSequence;assert.equal(c.name,"SHORT_X · Stimme");assert.equal(state(h,s),before);
  assert.deepEqual(h.audio(c)[1].map(x=>x.slice(1)),[[0,4,1],[4,6,5],[6,10,7]]);
  assert.ok(Math.abs(val(part(c),"Pitch Shifter","Transpose Ratio").value-Math.SQRT1_2)<1e-9);
  assert.equal(fx(part(c),"Studio Reverb"),undefined);
  assert.deepEqual([0,2].map(i=>part(c,i).components.length),[2,2],"Nachbarstücke ohne Effekt");
  assert.deepEqual([h.audio(c)[0].length,h.audio(c)[5].length,c.length()],[1,1,10]);assert.equal(c.pos,4);
  assert.equal(remove("demon").ok,true);assert.equal(state(h,c),before);
});
test("Slow Pitch: Keyframes gleiten in Quellzeit von 0 auf −5 Halbtöne",()=>{
  for(const [curve,mid] of [["even",-2.5],["late",-1.25]]){
    const {h,add,remove}=short(),r=add("slow",{depth:5,curve});assert.equal(r.ok,true,r.error);
    const keys=[...val(part(h.p.activeSequence),"Pitch Shifter","Transpose Ratio").keys].sort((a,b)=>a[0]-b[0]);
    assert.equal(keys.length,9);assert.deepEqual([keys[0],keys[8][0]],[[5,1],7]);
    assert.ok(Math.abs(12*Math.log2(keys[4][1])-mid)<1e-9);assert.ok(Math.abs(12*Math.log2(keys[8][1])+5)<1e-9);
    assert.equal(remove("slow").ok,true);assert.equal(h.audio(h.p.activeSequence)[1].length,1);
  }
});
test("Reverb: normierte und echte Skala werden richtig gesetzt, unbekannte abgelehnt",()=>{
  const p=(n,v)=>({displayName:n,value:v,getValue(){return this.value;},setValue(x){this.value=x;}});
  const real=d=>({"Studio-Hall":()=>[p("Abklingen",d),p("Ausgangspegel Effektsignal",25)]});
  let t=short(),r=t.add("reverb");assert.equal(r.ok,true,r.error);
  let c=part(t.h.p.activeSequence);
  assert.ok(Math.abs(val(c,"Studio Reverb","Decay").value-2300/9800)<1e-9);assert.equal(val(c,"Studio Reverb","Wet Output Level").value,.4);
  t=short({effects:real(2500)});r=t.add("reverb");assert.equal(r.ok,true,r.error);
  c=part(t.h.p.activeSequence);assert.deepEqual([val(c,"Studio-Hall","Abklingen").value,val(c,"Studio-Hall","Ausgangspegel Effektsignal").value],[2500,40]);
  t=short({effects:real(.2)});r=t.add("reverb");assert.equal(r.ok,true,r.error);
  assert.equal(val(part(t.h.p.activeSequence),"Studio-Hall","Ausgangspegel Effektsignal").value,40);
  t=short({effects:real(50)});r=t.add("reverb");assert.equal(r.ok,false);assert.match(r.error,/Skala/);
});
test("Clipanfang und Clipende: ein Bild bleibt frei, Dauer wird gekürzt, Entfernen verbindet wieder",()=>{
  let {h,s,add,remove}=short(),before=state(h,s),r=add("demon",{at:0});assert.equal(r.ok,true,r.error);
  assert.ok(Math.abs(r.value.start-1/30)<1e-9);assert.equal(remove("demon",.5).ok,true);assert.equal(state(h,h.p.activeSequence),before);
  ({h,s,add,remove}=short());r=add("demon",{at:9});assert.deepEqual([r.value.end,r.value.shortened],[10,true]);
  assert.equal(remove("demon",9.5).ok,true);assert.equal(state(h,h.p.activeSequence),before);
});
test("Mehrere Effekte teilen eine Kopie und lassen sich in beliebiger Reihenfolge entfernen",()=>{
  for(const order of [["demon","reverb"],["reverb","demon"]]){
    const {h,s,add,remove}=short(),before=state(h,s);
    assert.equal(add("demon").ok,true);const n=h.seqs.length,r=add("reverb",{at:6});assert.equal(r.ok,true,r.error);assert.equal(h.seqs.length,n);
    assert.match(add("slow",{at:5}).error,/schon ein Stimmeffekt/);
    for(const e of order){const x=remove(e,e==="demon"?5:7);assert.equal(x.ok,true,x.error);}
    assert.equal(state(h,h.p.activeSequence),before);
  }
});
test("Entfernen lässt fremde Schnitte und Pegel stehen und verlangt Eindeutigkeit",()=>{
  const {h,add,remove}=short();add("demon");const c=h.p.activeSequence;
  part(c,2).components[1].properties[0].value=.5;
  assert.equal(add("demon",{at:7}).ok,true);assert.match(remove("demon",1).error,/Abspielkopf/);
  assert.equal(remove("demon",5).ok,true);
  assert.deepEqual(h.audio(c)[1].map(x=>x.slice(1,3)),[[0,6],[6,7],[7,9],[9,10]]);
  assert.match(remove("reverb").error,/kein Effekt/);
});
for(const [name,opts,error,effect="slow"] of [
  ["Effekt fehlt",{ignoreEffects:true},/nicht auf A2 legen/],["Wert wird nicht übernommen",{stuckParams:true},/übernimmt/,"demon"],
  ["keine Keyframes",{noKeys:true},/keine Keyframes/],["zweiter Schnitt scheitert",{failRazorAt:4},/nicht schneiden/],
  ["unbekannte Pitch-Skala",{effects:{"Pitch Shifter":()=>[{displayName:"Transpose Ratio",getValue:()=>.5,setValue(){}}]}},/Skala/]])
test("Fehlerfall "+name+": Original aktiv und unverändert, Ton der Kopie wieder ganz",()=>{
  const {h,s,add}=short(opts),before=state(h,s),r=add(effect);
  assert.equal(r.ok,false);assert.match(r.error,error);assert.doesNotMatch(r.error,/Rücknahme unvollständig/);
  assert.equal(h.p.activeSequence,s);assert.equal(state(h,s),before);
  assert.equal(h.seqs.some(q=>/· Stimme$|abgebrochen/.test(q.name)&&!/^TON_/.test(q.name)),false,"keine Kopie bleibt zurück");
});
test("Fehlversuch: lässt sich die Kopie nicht löschen, heißt sie „(abgebrochen)“ und ihr Ton ist ganz",()=>{
  const {h,s,add}=short({noKeys:true,noDelete:true}),before=state(h,s);assert.equal(add("slow").ok,false);
  assert.equal(h.p.activeSequence,s);assert.equal(state(h,h.seqs.find(q=>/\(abgebrochen\)$/.test(q.name))),before);
});
test("Premiere 26: normierter Pitch-Regler (Start 1/3) wird auf 0,5–2 umgerechnet",()=>{
  const effects={"Pitch Shifter":()=>{const keys=new Map();return [{displayName:"Transpose Ratio",value:0.33333334326744,keys,getValue(){return this.value;},setValue(v){this.value=v;},
    isTimeVarying(){return keys.size>0;},setTimeVarying(){},areKeyframesSupported:()=>true,addKey(t){keys.set(t,this.value);},setValueAtKey(t,v){keys.set(t,v);},getValueAtKey:t=>keys.get(t)}];}};
  const semis=v=>12*Math.log2(.5+1.5*v);
  for(const depth of [3,6,12]){
    const t=short({effects}),r=t.add("demon",{depth});assert.equal(r.ok,true,r.error);
    const v=val(part(t.h.p.activeSequence),"Pitch Shifter","Transpose Ratio").value;
    assert.ok(v>=0&&Math.abs(semis(v)+depth)<1e-9,depth+" Halbtöne: "+v);
  }
  const t=short({effects}),r=t.add("slow",{depth:5});assert.equal(r.ok,true,r.error);
  const keys=[...val(part(t.h.p.activeSequence),"Pitch Shifter","Transpose Ratio").keys].sort((a,b)=>a[0]-b[0]);
  assert.equal(keys.length,9);assert.ok(Math.abs(semis(keys[0][1]))<1e-9);assert.ok(Math.abs(semis(keys[8][1])+5)<1e-9);
});
test("Schutz: Gesamtton nur bewusst, gesperrte Spur und fremde Sequenz werden abgelehnt",()=>{
  let {h,s,add}=short();assert.match(add("demon",{track:0}).error,/keine getrennte Stimme/);
  assert.equal(add("demon",{track:0,whole:true}).ok,true);
  ({h,s,add}=short());s.audioTracks[1].locked=true;assert.match(add("demon").error,/gesperrt/);
  ({h,s,add}=short());s.name="Schnitt";assert.match(add("demon").error,/SHORT_/);
});
test("Speed-Up schneidet Stimme und Stream Mix mit",()=>{
  const {h,s}=short(),r=h.call("speedUp","A",s.sequenceID,{timelineStart:2,timelineEnd:4,speed:2,audioMode:"mute"});
  assert.equal(r.ok,true,r.error);assert.deepEqual(r.value.tracks,["V6","A1","A2","A6"]);
});
test("Live-Prüfung: nur Testkopie, berichtet Regler und lässt den Short unverändert",()=>{
  let {h,s}=short();assert.match(h.call("voiceProbe","A",s.sequenceID,{track:1}).error,/Testkopie/);
  ({h,s}=short({projectName:"Stimme Testkopie.prproj"}));const before=state(h,s),r=h.call("voiceProbe","A",s.sequenceID,{track:1});
  assert.equal(r.ok,true,r.error);assert.equal(h.p.activeSequence,s);assert.equal(state(h,s),before);
  const pitch=r.value.effects[0].params[0];
  assert.deepEqual([pitch.name,pitch.start,pitch.writable,pitch.keyframes,pitch.keyWritable],["Transpose Ratio",1,true,true,true]);
  assert.equal(r.value.effects[1].params.length,5);
  assert.equal(h.seqs.some(q=>/Stimmprobe/.test(q.name)),false,"Prüfkopie wird entfernt");
});
test("Werte: Standard 2 s, −6 und −5 Halbtöne; Grenzen und kaputte Einstellungen",()=>{
  const m=new Map(),st={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
  m.set(voice.KEY,"{kaputt");const p=voice.read(st);
  assert.deepEqual([p.reverb.duration,p.demon.duration,p.demon.depth,p.slow.depth,p.slow.duration],[2,2,6,5,2]);
  assert.throws(()=>voice.clean("demon",{depth:13}),/Halbtöne nur von 3 bis 12\./);assert.equal(voice.clean("slow",{duration:"1,5"}).duration,1.5);
  const tracks=[{index:0,role:""}];
  assert.throws(()=>voice.plan("demon",{},1,tracks,""),/keine getrennte Stimme/);
  assert.equal(voice.plan("demon",{},1,tracks,"0").whole,true);
  assert.equal(voice.plan("demon",{},1,[...tracks,{index:1,role:"Stimme"}],"0").track,1);
});
test("Panel: Karten unter Effekte → Stimme fügen ein, entfernen und verlangen sonst eine Spurwahl",async()=>{
  const {h,s}=short(),root=path.join(__dirname,"../panel"),tmp=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-voice-"));
  const w=new JSDOM(fs.readFileSync(path.join(root,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"}).window;
  w.cep_node={require:n=>n==="os"?{...os,homedir:()=>tmp}:require(n)};
  w.__adobe_cep__={evalScript(code,cb){const m=code.match(/^TrippyStudioCEP\.(\w+)/)[1];
    cb(JSON.stringify(h.call(m,...JSON.parse("["+code.slice(code.indexOf("(")+1,-1)+"]"))));}};
  const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
  try{
    w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));w.document.dispatchEvent(new w.Event("DOMContentLoaded"));await settle();
    const q=x=>w.document.querySelector(x);
    assert.ok(q('#effects .dockBody [data-section="voice"]'),"Bereich ist im Arbeitsbereich eingehängt");
    assert.equal(w.document.querySelectorAll("[data-voice-add]").length,3);
    q('[data-voice-add="demon"]').click();await settle();
    assert.equal(h.p.activeSequence.name,"SHORT_X · Stimme");assert.equal(h.audio(h.p.activeSequence)[1].length,3);
    q('[data-voice-remove="demon"]').click();await settle();
    assert.equal(h.audio(h.p.activeSequence)[1].length,1);
    // Alter Short ohne getrennte Stimme
    const old=h.sequence("SHORT_ALT",{a:3});h.put(old.audioTracks[0],h.file("alt.mp4"),0,10,0);old.pos=2;h.p.activeSequence=old;
    q('[data-voice-add="demon"]').click();await settle();
    assert.equal(h.audio(old)[0].length,1);assert.equal(h.p.activeSequence,old);assert.equal(q("#voiceTarget").parentElement.hidden,false);
    q("#voiceTarget").value="0";q('[data-voice-add="demon"]').click();await settle();
    assert.equal(h.p.activeSequence.name,"SHORT_ALT · Stimme");assert.equal(h.audio(h.p.activeSequence)[0].length,3);
    const other=h.sequence("SHORT_NEXT",{a:3});h.put(other.audioTracks[0],h.file("next.mp4"),0,10,0);other.pos=2;h.p.activeSequence=other;
    q('[data-voice-add="demon"]').click();await settle();
    assert.equal(h.p.activeSequence,other);assert.equal(q("#voiceTarget").value,"");
  }finally{w.close();fs.rmSync(tmp,{recursive:true,force:true});}
});

test("Rückwärts gesetzte Stimmeffekte behalten den Anker zum Entfernen",()=>{
  for(const first of ["reverb","demon"]){
    const {h,s,add,remove}=short(),before=state(h,s);
    assert.ok(add("reverb",{at:6}).ok);
    assert.ok(add("demon",{at:4.5}).ok);
    for(const e of [first,first==="demon"?"reverb":"demon"])assert.ok(remove(e,e==="demon"?5:7).ok);
    assert.equal(state(h,h.p.activeSequence),before);
  }
});
test("Entfernen erhält Keyframes im rechten Nachbarclip",()=>{
  const {h,add,remove}=short();assert.ok(add("demon").ok);
  const c=h.p.activeSequence,right=part(c,2);right.components[1].properties[0].setTimeVarying(true);
  assert.ok(remove("demon",5).ok);assert.equal(part(c,1),right);
});
