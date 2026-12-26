// Rewind: Hinter dem Schnitt darf nichts verloren gehen. Protokoll für die Live-Prüfung.
const {test}=require("node:test"),assert=require("node:assert/strict");
const setup=require("./helpers/audio-host"),speed=require("../src/core/speed");
const LOG="C:/Temp/TRIPPY-Rewind-Protokoll.json";
function short(opts={}){
  opts.sameTrack=true;const h=setup(opts),s=h.sequence("SHORT_X",{v:12,a:opts.tracks||6}),src=h.sequence("Replay",{v:1,a:3,w:1920,h:1080});
  h.put(src.videoTracks[0],h.file("obs.mkv",3,20),0,20,0);
  for(const i of [0,1,3,5])h.put(s.videoTracks[i],src.projectItem,0,20,0);
  h.put(s.videoTracks[2],h.file("Rahmen.tga"),0,20,0);
  h.put(s.videoTracks[9],h.file("Outro.tga"),20,1,0);
  ["Gameplay","Stimme",0,0,0,opts.tracks<6?0:"Stream Mix"].forEach((r,i)=>{if(!r)return;
    const q=h.sequence("TON_X · "+r,{v:1,a:3});h.put(q.videoTracks[0],h.file("obs.mkv",3,20),0,20,0);h.put(s.audioTracks[i],q.projectItem,0,20,0);});
  h.p.activeSequence=s;
  const plan=speed.planRewind({speed:3,duration:2,repeats:1,replaySpeed:1,audioMode:"reverse",look:"none",soundFile:"",playhead:5,fps:30,clip:{start:0,end:20,inPoint:0},gameIndex:5,faceIndex:1,itemsIndex:3});
  return {h,s,opts,run:()=>h.call("rewind","A",s.sequenceID,plan)};
}
const ends=s=>[0,1,2,3,5,9].map(i=>Math.max(...s.videoTracks[i].clips.map(c=>+c._e.toFixed(3))));
test("Rewind mit verschachtelter Quelle und getrenntem Ton behält alles hinter dem Schnitt",()=>{
  const {h,s,opts,run}=short(),r=run();assert.equal(r.ok,true,r.error);
  const c=h.p.activeSequence;assert.notEqual(c,s);assert.deepEqual(ends(c),[24,24,24,24,24,25]);
  assert.deepEqual([0,1,5].map(i=>Math.max(...c.audioTracks[i].clips.map(x=>+x._e.toFixed(3)))),[24,24,24]);
  const log=JSON.parse(opts.written[LOG]);assert.equal(log.error,"");assert.deepEqual([log.steps[0].step,log.steps.at(-1).step],["Start","Ende"]);
});
test("Verschwindet hinten etwas, bricht der Rewind ab, nennt Spur und Schritt und schreibt das Protokoll",()=>{
  let hit=false;
  const {h,s,opts,run}=short({beforeOverwrite(tr,item,seq){
    if(hit||!/Rewind/.test(seq.name)||tr!==seq.videoTracks[5])return;hit=true;
    const lost=seq.videoTracks[1].clips;lost.splice(lost.findIndex(c=>c._e>20),1);}}),before=ends(s),r=run();
  assert.equal(r.ok,false);assert.match(r.error,/Original unverändert/);assert.match(r.error,/Hinter dem Schnitt fehlt etwas: V2 .*nach „/);
  assert.equal(h.p.activeSequence,s);assert.deepEqual(ends(s),before);
  assert.match(JSON.parse(opts.written[LOG]).error,/V2/);
});
test("Short mit nur 5 Tonspuren: Begleitton von V6 bricht den Rewind nicht ab und bleibt nicht liegen",()=>{
  const {h,s,run}=short({tracks:5}),r=run();assert.equal(r.ok,true,r.error);
  const c=h.p.activeSequence;assert.notEqual(c,s);assert.deepEqual(ends(c),[24,24,24,24,24,25]);
  assert.equal(c.length(),25);assert.equal(s.audioTracks.length,5);
  for(const t of c.audioTracks.slice(2))assert.equal(t.clips.length,0);
});
