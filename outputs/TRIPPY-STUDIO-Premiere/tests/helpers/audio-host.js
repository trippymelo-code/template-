// Premiere-Modell mit Schwerpunkt Ton: Sequenzkopien, Stummschaltung, Überschreiben, Schnitt und
// Audio-Effekte. Alle Aufrufe laufen durch das echte panel/jsx/host.jsx.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const TICKS=254016000000;
class Time{constructor(s=0){this.seconds=s;}get ticks(){return String(Math.round(this.seconds*TICKS));}}
const list=(key,items=[])=>Object.defineProperty(items,key,{get(){return this.length;}});
const sec=t=>typeof t==="string"?Number(t)/TICKS:typeof t==="number"?t:Number(t.seconds);
module.exports=function setup(opts={}){
  const fps=opts.fps||30,seqs=list("numSequences");let ids=1;
  const param=(displayName,value=0)=>({displayName,value,keys:new Map(),varying:false,
    getValue(){return this.value;},setValue(v){if(!opts.stuckParams)this.value=v;},
    isTimeVarying(){return this.varying;},setTimeVarying(b){this.varying=!!b;if(!b)this.keys.clear();},
    areKeyframesSupported(){return !opts.noKeys;},
    addKey(t){if(opts.noKeys)throw Error("keine Keyframes");this.keys.set(sec(t),this.value);},
    setValueAtKey(t,v){this.keys.set(sec(t),v);},getValueAtKey(t){return this.keys.get(sec(t));}});
  const comp=(displayName,props)=>({displayName,matchName:displayName,properties:list("numItems",props)});
  const basics=()=>[comp("ADBE Motion",[param("Position",[.5,.5]),param("Scale",100)]),comp("Volume",[param("Level",.178)])];
  const media=(file)=>({nodeId:"m"+ids++,name:path.win32.basename(file),isSequence:()=>false,isOffline:()=>false,getMediaPath:()=>file,
    createSubClip(n,a,b,hard,video,audio){const m=media(file);m.range=[sec(a),sec(b)];m.streams=audio?this.streams:0;return m;}});
  function clip(owner,item,start,end,inSec){
    const c={nodeId:"c"+ids++,name:item.name,projectItem:item,components:list("numItems",basics()),_s:start,_e:end,_i:inSec,disabled:false,
      get start(){return new Time(this._s);},set start(t){const d=t.seconds-this._s;this._s+=d;this._i+=d;},
      get end(){return new Time(this._e);},set end(t){if(!opts.stuckEnd)this._e=t.seconds;},
      get inPoint(){return new Time(this._i);},set inPoint(t){this._i=t.seconds;},
      get outPoint(){return new Time(this._i+this._e-this._s);},get duration(){return new Time(this._e-this._s);},
      getSpeed:()=>1,isSpeedReversed:()=>false,
      move(t){this._s+=t.seconds;this._e+=t.seconds;},
      remove(){const at=owner.clips.indexOf(this);if(at>=0)owner.clips.splice(at,1);}};
    return c;
  }
  function put(tr,item,at,len,inSec){
    // Überschreiben wie Premiere: belegte Stellen werden ersetzt.
    for(const c of [...tr.clips])if(c._s<at+len-1e-6&&c._e>at+1e-6)c.remove();
    tr.clips.push(clip(tr,item,at,at+len,inSec));tr.clips.sort((a,b)=>a._s-b._s);
  }
  function track(seq,kind){
    const tr={clips:list("numItems"),muted:false,isLocked:()=>!!tr.locked,isMuted:()=>tr.muted,
      setMute(v){if(!opts.noMute)tr.muted=!!v;},
      overwriteClip(item,when){
        const at=sec(when);if(opts.beforeOverwrite)opts.beforeOverwrite(tr,item,seq);
        if(item.isSequence()){
          if(opts.failInsert&&opts.failInsert(item,seq))throw Error("Einfügen verweigert");
          const src=seqs.find(s=>s.projectItem===item),len=src.length();
          // opts.sameTrack, live (Autosave 19.12.2026): Der Begleitclip landet auf der gleichen Spurnummer (V6 → A6). Fehlt sie, legt Premiere sie an.
          const own=opts.sameTrack?(kind==="v"?seq.videoTracks:seq.audioTracks).indexOf(tr):0,mate=(l,k)=>{while(!l[own])l.push(track(seq,k));return l[own];};
          put(kind==="v"?tr:mate(seq.videoTracks,"v"),opts.foreignVideo && /Stimme/.test(item.name)?file("extra.mp4"):item,at,len,0);
          put(kind==="a"?tr:mate(seq.audioTracks,"a"),item,at,len,0);
        }else{
          const [a,b]=item.range||[0,item.length||10];
          if(kind==="v")return put(tr,item,at,b-a,a);
          const first=seq.audioTracks.indexOf(tr);
          for(let i=0;i<(item.streams||1);i++){while(!seq.audioTracks[first+i])seq.audioTracks.push(track(seq,"a"));put(seq.audioTracks[first+i],item,at,b-a,a);}
        }
      }};
    return tr;
  }
  function sequence(name,{v=6,a=3,w=1080,h=1920}={}){
    const s={sequenceID:String(100+ids++),timebase:TICKS/fps,_name:name,pos:0,tab:true,
      close(){this.tab=false;if(p.activeSequence===this)p.activeSequence=seqs.find(q=>q.tab)||null;},
      get name(){return this._name;},set name(n){this._name=n;this.projectItem.name=n;},
      getSettings:()=>({videoFrameWidth:w,videoFrameHeight:h}),
      length(){let e=0;for(const g of [this.videoTracks,this.audioTracks])for(const t of g)for(const c of t.clips)e=Math.max(e,c._e);return e;},
      get end(){return String(this.length()*TICKS);},
      getPlayerPosition(){return new Time(this.pos);},setPlayerPosition(t){this.pos=Number(t)/TICKS;},
      clone(){
        if(opts.noClone)return;
        const k=sequence(name+" Copy",{v:0,a:0,w,h});
        for(const [from,to,kind] of [[this.videoTracks,k.videoTracks,"v"],[this.audioTracks,k.audioTracks,"a"]])
          for(const t of from){const n=track(k,kind);n.muted=t.muted;to.push(n);
            for(const c of t.clips){const m=clip(n,c.projectItem,c._s,c._e,c._i);m.name=c.name;
              m.components=list("numItems",c.components.map(x=>comp(x.displayName,x.properties.map(q=>{const r=param(q.displayName,q.value);r.varying=q.varying;r.keys=new Map(q.keys);return r;}))));n.clips.push(m);}}
        p.activeSequence=k;
      }};
    s.projectItem={nodeId:"s"+ids++,name,bin:"",moveBin(b){this.bin=b.name;},isSequence:()=>true,isOffline:()=>false,getMediaPath:()=>""};
    s.videoTracks=list("numTracks",Array.from({length:v},()=>track(s,"v")));
    s.audioTracks=list("numTracks",Array.from({length:a},()=>track(s,"a")));
    seqs.push(s);return s;
  }
  const known=new Map(),bins=list("numItems");
  const file=(name,streams=1,length=10)=>{const m=media("C:/Videos/"+name);m.streams=streams;m.length=length;known.set(m.getMediaPath().toLowerCase(),m);return m;};
  const p={documentID:"A",name:opts.projectName||"Projekt.prproj",path:"C:/P/"+(opts.projectName||"Projekt.prproj"),sequences:seqs,activeSequence:null,
    deleteSequence(s){if(opts.noDelete)return false;const i=seqs.indexOf(s);if(i<0)return false;seqs.splice(i,1);if(this.activeSequence===s)this.activeSequence=seqs[0]||null;return true;},
    rootItem:{children:bins,createBin(name){const b={name,type:2};bins.push(b);return b;},findItemsMatchingMediaPath:f=>known.has(String(f).toLowerCase())?[known.get(String(f).toLowerCase())]:[]},
    importFiles(files){
      if(opts.xml===undefined||!/\.xml$/i.test(files[0]))return false;
      // XML-Import von Premiere: Bild vollständig, Ton je nach Fall gar nicht, nur Spur 1 oder alle Spuren.
      const f=[...known.values()][0],s=sequence("SHORT_X",{a:3});s.fromXml=true;put(s.videoTracks[1],f,0,2,2);
      for(let i=0;i<opts.xml;i++)put(s.audioTracks[i],f,0,2,2);
      return true;
    },openSequence(id){this.activeSequence=seqs.find(s=>s.sequenceID===String(id));if(this.activeSequence)this.activeSequence.tab=true;},
    newSequence(name){return sequence(name,{a:opts.shortTracks||3});},
    createNewSequenceFromClips(name,[sub]){const s=sequence(name,{v:1,a:1,w:1920,h:1080});const r=[...sub.range];const flat=Object.assign(Object.create(sub),{range:r});
      put(s.videoTracks[0],flat,0,r[1]-r[0],r[0]);if(sub.streams)s.audioTracks[0].overwriteClip(flat,"0");return s;}};
  class File{constructor(n){this.fsName=n;this.parent={fsName:"C:/out",exists:true};this.exists=!/neu\.mp4$/.test(n);}open(){return true;}close(){}write(x){(opts.written=opts.written||{})[this.fsName]=x;return true;}
    read(){return ["VideoFrameRate","VideoFrameSize","PreviewVideoFrameSize","InitialNumberOfVideoTracks"].map(k=>"<"+k+">0</"+k+">").join("");}}
  const FX=opts.effects||{
    "Pitch Shifter":()=>[param("Transpose Ratio",1),param("Precision",1)],
    "Studio Reverb":()=>[param("Low Frequency Cut",.216),param("Room Size",.69697),param("Decay",.234694),param("Dry Output Level",.75),param("Wet Output Level",.25)]};
  const parse=tc=>{const [h,m,s,f]=tc.split(/[:;]/).map(Number);return h*3600+m*60+s+f/fps;};
  const qe={project:{getAudioEffectByName:n=>FX[n]?{name:n}:null,getVideoEffectByName:()=>null,
    getActiveSequence:()=>{const s=p.activeSequence;return {name:s.name,
      addTracks(n,x,a){for(let i=0;i<n;i++)s.videoTracks.push(track(s,"v"));for(let i=0;i<(a||0);i++)s.audioTracks.push(track(s,"a"));},
      getVideoTrackAt:i=>qtrack(s,s.videoTracks[i]),getAudioTrackAt:i=>qtrack(s,s.audioTracks[i])};}}};
  const qtrack=(s,tr)=>({get numItems(){return tr.clips.length;},
    getItemAt(i){const c=tr.clips[i];return {name:c.name,type:"Clip",start:{ticks:c.start.ticks,secs:c._s},setSpeed(){},
      addAudioEffect(fx){if(!opts.ignoreEffects)c.components.push(comp(fx.name,FX[fx.name]()));}};},
    razor(tc){const t=parse(tc);if(opts.failRazorAt&&Math.abs(opts.failRazorAt-t)<.01)return;
      for(const c of [...tr.clips])if(c._s<t-1e-6&&c._e>t+1e-6){
        const r=clip(tr,c.projectItem,t,c._e,c._i+t-c._s);r.name=c.name;c._e=t;tr.clips.splice(tr.clips.indexOf(c)+1,0,r);}}});
  const app={project:p,enableQE(){}},ctx=vm.createContext({app,qe,Folder:{temp:{fsName:"C:/Temp"},startup:{fsName:"C:/Premiere"},myDocuments:{fsName:"C:/Docs"}},File,Time});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../../panel/jsx/host.jsx"),"utf8"),ctx);
  const call=(m,...a)=>JSON.parse(vm.runInContext("TrippyStudioCEP."+m+"("+a.map(x=>JSON.stringify(x)).join(",")+")",ctx));
  const audio=s=>s.audioTracks.map(t=>t.clips.map(c=>[c.projectItem.name,+c._s.toFixed(3),+c._e.toFixed(3),+c._i.toFixed(3)]));
  return {app,p,seqs,sequence,file,put,call,audio,fps};
};
