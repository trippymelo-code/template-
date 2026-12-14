// Premiere objects only. All CEP calls still execute panel/jsx/host.jsx.
const path=require("node:path");
const ticks=254016000000;
class Time {
  constructor(seconds=0){ this.seconds=seconds; }
  get ticks(){ return String(Math.round(this.seconds*ticks)); }
}
function collection(items,key="numItems"){
  return Object.defineProperty(items,key,{get(){return this.length;}});
}
function component(matchName,names){
  return {matchName,properties:collection(names.map(displayName=>({
    displayName,value:0,keys:new Map(),
    setValue(v){this.value=v;},getValue(){return this.value;},
    setTimeVarying(on){this.varying=on;if(!on)this.keys.clear();},
    isTimeVarying(){return !!this.varying;},
    addKey(t){this.keys.set(t,null);},
    setValueAtKey(t,v){if(!this.keys.has(t))throw Error("missing key");this.keys.set(t,v);}
  })))};
}
function item(file,start=0,end=2){
  return {name:path.win32.basename(file),isSequence:()=>false,isOffline:()=>false,
    getMediaPath:()=>file,getInPoint:()=>new Time(start),getOutPoint:()=>new Time(end),
    getFootageInterpretation:()=>({frameRate:30}),
    getProjectColumnsMetadata:()=>JSON.stringify([{ColumnID:"VideoInfo",ColumnValue:"1920 x 1080"},{ColumnID:"AudioInfo",ColumnValue:"Stereo"}]),
    createSubClip(name,a,b,hard,video,audio){return {...item(file,a/ticks,b/ticks),audio};}};
}
function track(){
  return {clips:collection([]),isLocked:()=>false,overwriteClip(projectItem,at){
    const start=at instanceof Time?at:new Time(Number(at)/ticks);
    const inPoint=projectItem.getInPoint(),outPoint=projectItem.getOutPoint();
    this.clips.push({projectItem,start,inPoint,outPoint,end:new Time(start.seconds+outPoint.seconds-inPoint.seconds),
      get duration(){return new Time(this.end.seconds-this.start.seconds);},
      components:collection([
        component("ADBE Motion",["Position","Scale","Scale Width","Uniform Scale"]),
        component("ADBE Opacity",["Opacity"]),component("ADBE Crop",["Left","Top","Right","Bottom"]),
        component("Gaussian Blur",["Blurriness"])
      ])});
  }};
}
module.exports=function install(sandbox,selection){
  const {app}=sandbox,p=app.project;
  app.getCurrentProjectViewSelection=()=>[item(selection())];
  p.rootItem.findItemsMatchingMediaPath=file=>[item(file)];
  p.sequences=collection([],"numSequences");
  p.importFiles=()=>false; // Exercise the native fallback after XML import fails.
  const presets=new Map();
  sandbox.Time=Time;
  sandbox.File=class {
    constructor(file){this.fsName=file;this.parent={fsName:path.dirname(file)};this.exists=true;}
    open(){return true;}
    read(){return ["VideoFrameRate","VideoFrameSize","PreviewVideoFrameSize","InitialNumberOfVideoTracks"].map(k=>"<"+k+">0</"+k+">").join("");}
    write(data){presets.set(this.fsName,data);return true;}
    close(){}
  };
  function sequence(name,sequenceID,width,height,n=1,rate=ticks/30){
    const s={name,sequenceID,timebase:rate,getSelection:()=>[],
      getSettings:()=>({videoFrameWidth:width,videoFrameHeight:height}),
      videoTracks:collection(Array.from({length:n},track),"numTracks"),
      audioTracks:collection([track(),track()],"numTracks")};
    p.sequences.push(s);
    return s;
  }
  p.openSequence=id=>{p.activeSequence=p.sequences.find(s=>s.sequenceID===id);};
  p.createNewSequenceFromClips=(name,[sub])=>{
    const s=sequence(name,"R"+p.sequences.length,1920,1080);
    s.videoTracks[0].overwriteClip(sub,"0");
    if(sub.audio)s.audioTracks[0].overwriteClip(sub,"0");
    return s;
  };
  p.newSequence=(name,file)=>{
    const data=presets.get(file);
    const size=data.match(/<VideoFrameSize>0,0,(\d+),(\d+)/);
    return sequence(name,p.sequences.length===1?"NEW":"S"+p.sequences.length,+size[1],+size[2],
      +data.match(/<InitialNumberOfVideoTracks>(\d+)/)[1],+data.match(/<VideoFrameRate>(\d+)/)[1]);
  };
  return function timeline(){
    const s=p.activeSequence=sequence("Schnitt","7",1920,1080);
    s.end=4*ticks;s.getInPointAsTime=()=>new Time(1);s.getOutPointAsTime=()=>new Time(3);
    for(const t of [s.videoTracks[0],s.audioTracks[0]])t.overwriteClip(item(selection()),"0");
  };
};
