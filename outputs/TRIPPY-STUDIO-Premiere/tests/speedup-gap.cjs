// Speed-Up: Beim Schließen der Lücke dürfen Standbilder nicht überstehen und Clips sich nicht überlappen.
const {test}=require("node:test"),assert=require("node:assert/strict");
const setup=require("./helpers/audio-host"),speed=require("../src/core/speed");
function short(playhead,extra){
  const h=setup({sameTrack:true}),s=h.sequence("SHORT_X",{v:12,a:5}),src=h.sequence("Replay",{v:1,a:3,w:1920,h:1080});
  h.put(src.videoTracks[0],h.file("obs.mkv",3,20),0,20,0);
  for(const i of [0,1,3,5])h.put(s.videoTracks[i],src.projectItem,0,20,0);
  h.put(s.videoTracks[4],h.file("Item-Rahmen.tga"),0,20,0);h.put(s.videoTracks[6],h.file("Branding.tga"),0,20,0);
  h.put(s.videoTracks[9],h.file("Outro.tga"),20,1,0);h.put(s.audioTracks[0],src.projectItem,0,20,0);
  if(extra)extra(h,s);
  h.p.activeSequence=s;
  const plan=speed.planSpeedUp({speed:3,duration:3,facecamMode:"sync",audioMode:"mute",playhead,fps:30,clip:{start:0,end:20,inPoint:0},gameIndex:5,faceIndex:1,itemsIndex:3});
  return {h,s,plan,prepare:()=>h.call("speedUp","A",s.sequenceID,plan)};
}
function finish(h,v,d){
  const c=h.p.activeSequence;
  for(const r of v.steps[0].refs){const x=(r.audio?c.audioTracks:c.videoTracks)[r.track].clips.find(k=>Math.abs(k._s-r.start)<.02);x._e=x._s+d;} // Strg+R
  return h.call("speedUpFinish","A",v.seqId,{segments:v.segments,freeze:v.freeze,audioTrim:v.audioTrim});
}
const pos=t=>t.clips.map(c=>[c.name,+c._s.toFixed(2),+c._e.toFixed(2)]);
test("Speed-Up bis zum Clipende kürzt Item-Rahmen und Branding mit",()=>{
  const {h,plan,prepare}=short(18),r=prepare();assert.equal(r.ok,true,r.error);
  const f=finish(h,r.value,plan.newDuration),c=h.p.activeSequence;assert.equal(f.ok,true,f.error);
  for(const i of [0,1,3,4,5,6])assert.equal(+Math.max(...c.videoTracks[i].clips.map(x=>x._e)).toFixed(2),18.67,"V"+(i+1));
  assert.deepEqual(pos(c.videoTracks[9]),[["Outro.tga",18.67,19.67]]);
});
const audio=(h,s,n,at,len)=>h.put(s.audioTracks[2],h.file(n,1,len),at,len,0),meme=(h,s,n,at,len)=>h.put(s.videoTracks[10],h.file(n,1,len),at,len,0);
for(const [name,label,add] of [
  ["Sound im Bereich","A3",(h,s)=>{audio(h,s,"a.wav",6.5,1.4);audio(h,s,"b.wav",8.2,1);}],
  ["Sound über das Bereichsende","A3",(h,s)=>{audio(h,s,"a.wav",7,2);audio(h,s,"b.wav",9.5,1);}],
  ["Meme-Video","V11",(h,s)=>{meme(h,s,"a.mp4",7,1.5);meme(h,s,"b.mp4",9,1);}],
  ["Meme-Bild","V11",(h,s)=>{meme(h,s,"a.png",7,1.5);meme(h,s,"b.png",9,1);}]])
test("Speed-Up bricht vor dem Schnitt ab, wenn sich Clips überlappen würden: "+name,()=>{
  const {h,s,prepare}=short(5,add),before=JSON.stringify([s.videoTracks.map(pos),s.audioTracks.map(pos)]),r=prepare();
  assert.equal(r.ok,false);assert.ok(r.error.includes(label),r.error);assert.match(r.error,/„b\.\w+“.*„a\.\w+“/);
  assert.equal(h.p.activeSequence,s);assert.equal(JSON.stringify([s.videoTracks.map(pos),s.audioTracks.map(pos)]),before);
  for(const q of h.seqs)if(/Speed-Up/.test(q.name))assert.equal(q.videoTracks[5].clips.length,1,"Kopie nicht geschnitten");
});
test("Einzelner Sound im Bereich und Clips mit genug Abstand bleiben erlaubt",()=>{
  const {h,plan,prepare}=short(5,(h,s)=>{audio(h,s,"a.wav",5.5,1);audio(h,s,"b.wav",9,1);}),r=prepare();assert.equal(r.ok,true,r.error);
  const f=finish(h,r.value,plan.newDuration);assert.equal(f.ok,true,f.error);
  assert.deepEqual(pos(h.p.activeSequence.audioTracks[2]),[["a.wav",5.5,6.5],["b.wav",7,8]]);
});
test("Höheres Tempo als geplant: „Fertig“ prüft erneut und ändert bei Überlappung nichts",()=>{
  const {h,prepare}=short(5,(h,s)=>{audio(h,s,"a.wav",5.5,1);audio(h,s,"b.wav",9,1);}),r=prepare();assert.equal(r.ok,true,r.error);
  const c=h.p.activeSequence,f=finish(h,r.value,.3);assert.equal(f.ok,false);assert.match(f.error,/A3/);
  assert.deepEqual(pos(c.audioTracks[2]),[["a.wav",5.5,6.5],["b.wav",9,10]]);assert.equal(c.videoTracks[9].clips[0]._s,20);
});
