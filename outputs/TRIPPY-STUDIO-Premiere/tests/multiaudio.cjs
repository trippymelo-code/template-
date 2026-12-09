// 0.1.9: Reproduziert den Live-Fehler „Replay-Audio konnte nicht bestätigt werden“.
// OBS-Aufnahmen mit mehreren Tonspuren ergeben in Premiere mehrere Audioclips je Sequenz.
// Führt das echte panel/jsx/host.jsx aus; nur Premiere selbst ist nachgebildet.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

function host(streams){
  const media="C:/Videos/OBS Replay.mp4",other="C:/Videos/Fremd.wav",ticks=254016000000;
  const source={
    name:"OBS Replay.mp4",getMediaPath:()=>media,isOffline:()=>false,isSequence:()=>false,
    createSubClip(name,a,b,hard,video,audio){return {...this,video,audio};}
  };
  function list(key,items=[]){Object.defineProperty(items,key,{get(){return this.length}});return items;}
  function param(displayName){return {displayName,setValue(v){this.v=v},getValue(){return this.v}}}
  function track(){
    const clips=list("numItems");
    return {clips,overwriteClip(item){
      clips.push({projectItem:item,duration:{seconds:2},components:list("numItems",[{matchName:"ADBE Motion",properties:list("numItems",[param("Position"),param("Scale")])}])});
    }};
  }
  const seqs=list("numSequences"),imports=[];
  function sequence(name,w,h,audioTracks){
    const s={name,sequenceID:String(seqs.length+1),timebase:ticks/30,getSettings:()=>({videoFrameWidth:w,videoFrameHeight:h}),
      videoTracks:list("numTracks",[track(),track()]),audioTracks:list("numTracks",Array.from({length:audioTracks},track))};
    seqs.push(s);return s;
  }
  const p={documentID:"A",sequences:seqs,rootItem:{findItemsMatchingMediaPath:()=>imports.includes(media)?[source]:[]},
    importFiles(files){imports.push(files[0]);return true},
    createNewSequenceFromClips(name,[item]){
      // Premiere legt je Tonspur der Quelle einen eigenen Audioclip an.
      const s=sequence(name,1920,1080,Math.max(1,streams));
      s.videoTracks[0].overwriteClip(item);
      for(let i=0;i<streams;i++)s.audioTracks[i].overwriteClip(item);
      return s;
    },
    newSequence(name){
      const s=sequence(name,1080,1920,Math.max(2,streams));
      // Mehrspuriger Ton läuft beim Einfügen auf die folgenden Spuren über.
      const insert=s.audioTracks[0].overwriteClip;
      s.audioTracks[0].overwriteClip=item=>{for(let i=0;i<streams;i++)(i?s.audioTracks[i]:{overwriteClip:insert}).overwriteClip(item);};
      return s;
    },
    openSequence(id){this.activeSequence=seqs.find(s=>s.sequenceID===id)}
  };
  class File{
    constructor(name){this.fsName=name;this.parent={fsName:"C:/out"};this.exists=true}
    open(){return true}close(){} read(){return ["VideoFrameRate","VideoFrameSize","PreviewVideoFrameSize","InitialNumberOfVideoTracks"].map(k=>"<"+k+">0</"+k+">").join("")}
    write(){return true}
  }
  class Time{get ticks(){return String(this.seconds*ticks)}}
  const ctx=vm.createContext({app:{project:p},Folder:{startup:{fsName:"C:/Premiere"}},File,Time});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../panel/jsx/host.jsx"),"utf8"),ctx);
  const call=(method,...args)=>JSON.parse(vm.runInContext("TrippyStudioCEP."+method+"("+args.map(a=>JSON.stringify(a)).join(",")+")",ctx));
  const layer={path:media,start:1,frames:60,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1],label:"Gameplay"};
  const finish=()=>call("finish","A","SHORT","S.xml",[null,layer],[media],1080,1920,30,0,
    {name:"REPLAY",path:media,w:1920,h:1080,fps:30,frames:60,start:1,audio:true},[{start:1,frames:60}]);
  return {finish,seqs,p,media,other,sequence,source,call,layer};
}

for(const streams of [1,3])test("Replay + Short mit "+streams+" Tonspur(en) der Quelle",()=>{
  const h=host(streams),r=h.finish();
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(h.seqs.map(s=>s.name),["REPLAY","SHORT"]);
  assert.equal(h.p.activeSequence.name,"SHORT");
  if(streams>1)assert.match(r.value.note,/3 Tonspuren/);
});

test("Fremdes Medium im Replay-Ton wird weiterhin abgelehnt",()=>{
  const h=host(1);
  const orig=h.p.createNewSequenceFromClips;
  h.p.createNewSequenceFromClips=function(name,items){
    const s=orig.call(this,name,items);
    s.audioTracks[0].clips[0].projectItem={getMediaPath:()=>h.other};
    return s;
  };
  const r=h.finish();
  assert.equal(r.ok,false);assert.match(r.error,/Replay-Audio/);
});

// 0.1.14: Live-Fehler „Audio fehlt im Short“ bei Item-Box. Premiere importierte die XML-Timeline
// mit vollständigem Bild, aber leerer Tonspur. finish() muss den Ton selbst einfügen.
for(const streams of [1,3])test("XML-Import ohne Ton: Hauptaudio wird nachgelegt ("+streams+" Tonspur(en))",()=>{
  const h=host(streams),imported=[];
  h.p.importFiles=function(files){
    if(!/\.xml$/i.test(files[0])){this.rootItem.findItemsMatchingMediaPath=()=>[h.source];return true;}
    imported.push(files[0]);
    const s=h.sequence("SHORT",1080,1920,Math.max(1,streams));
    s.videoTracks[1].overwriteClip(h.source);
    return true;
  };
  h.p.rootItem.findItemsMatchingMediaPath=()=>[h.source];
  const cropped={...h.layer,crop:[.1,.1,.5,.5]};
  const r=h.call("finish","A","SHORT","S.xml",[null,cropped],[h.media],1080,1920,30,0,
    {name:"REPLAY",path:h.media,w:1920,h:1080,fps:30,frames:60,start:1,audio:true},[{start:1,frames:60}]);
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(imported,["S.xml"],"XML-Weg wurde benutzt");
  const short=h.seqs.find(s=>s.name==="SHORT");
  assert.equal(short.audioTracks[0].clips.length,1);
  assert.equal(short.audioTracks[0].clips[0].projectItem.audio,1);
  assert.match(r.value.note,/Ton auf A1 direkt eingefügt/);
});

test("XML-Import ohne Ton und ohne Tonspur meldet einen klaren Fehler",()=>{
  const h=host(1);
  h.p.rootItem.findItemsMatchingMediaPath=()=>[h.source];
  h.p.importFiles=function(files){
    if(!/\.xml$/i.test(files[0]))return true;
    const s=h.sequence("SHORT",1080,1920,0);
    s.videoTracks[1].overwriteClip(h.source);
    return true;
  };
  const r=h.call("finish","A","SHORT","S.xml",[null,{...h.layer,crop:[.1,.1,.5,.5]}],[h.media],1080,1920,30,0,
    {name:"REPLAY",path:h.media,w:1920,h:1080,fps:30,frames:60,start:1,audio:true},[{start:1,frames:60}]);
  assert.equal(r.ok,false);assert.match(r.error,/Tonspur A1 fehlt im Short/);
});
