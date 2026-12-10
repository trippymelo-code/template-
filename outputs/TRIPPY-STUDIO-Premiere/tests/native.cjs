const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
test("Datei importieren, vorhandenen Clip wiederverwenden und nach leerem XML-Import native Timeline öffnen",()=>{
  const media="C:/Videos/Replay.mkv",ticks=254016000000;
  const source={
    name:"Replay.mkv",getMediaPath:()=>media,isOffline:()=>false,isSequence:()=>false,
    getInPoint:()=>({seconds:1}),getOutPoint:()=>({seconds:3}),
    getFootageInterpretation:()=>({frameRate:30}),getProjectColumnsMetadata:()=>"[]",
    createSubClip(name,a,b,hard,video,audio){
      assert.equal(Number(a),ticks);assert.equal(Number(b),3*ticks);
      return {...this,video,audio};
    }
  };
  function list(key,items=[]){Object.defineProperty(items,key,{get(){return this.length}});return items;}
  function param(displayName){return {displayName,setValue(v){this.v=v},getValue(){return this.v}}}
  function track(){
    const clips=list("numItems");
    return {clips,overwriteClip(item,at){
      assert.ok(at==="0"||(at&&at.seconds===0),"Startzeit 0");
      clips.push({projectItem:item,duration:{seconds:2},components:list("numItems",[{matchName:"ADBE Motion",properties:list("numItems",[param("Position"),param("Scale")])}])});
    }};
  }
  const seqs=list("numSequences"),imports=[],opened=[];
  function sequence(name,w,h){
    const s={name,sequenceID:String(seqs.length+1),timebase:ticks/30,getSettings:()=>({videoFrameWidth:w,videoFrameHeight:h}),videoTracks:list("numTracks",[track(),track()]),audioTracks:list("numTracks",[track()])};
    seqs.push(s);return s;
  }
  const p={documentID:"A",sequences:seqs,rootItem:{findItemsMatchingMediaPath:()=>imports.includes(media)?[source]:[]},
    importFiles(files){imports.push(files[0]);return true},
    createNewSequenceFromClips(name,[item]){
      const s=sequence(name,1920,1080);assert.ok(item.video&&item.audio);
      s.videoTracks[0].overwriteClip(item,"0");s.audioTracks[0].overwriteClip(item,"0");return s;
    },
    newSequence(name,preset){assert.match(preset,/Short.sqpreset$/);return sequence(name,1080,1920)},
    openSequence(id){this.activeSequence=seqs.find(s=>s.sequenceID===id);opened.push(this.activeSequence.name)}
  };
  class File{
    constructor(name){this.fsName=name;this.parent={fsName:"C:/out"};this.exists=true}
    open(){return true}close(){} read(){return ["VideoFrameRate","VideoFrameSize","PreviewVideoFrameSize","InitialNumberOfVideoTracks"].map(k=>"<"+k+">0</"+k+">").join("")}
    write(data){assert.match(data,/<VideoFrameSize>0,0,1080,1920</);return true}
  }
  class Time{get ticks(){return String(this.seconds*ticks)}}
  const ctx=vm.createContext({app:{project:p},Folder:{startup:{fsName:"C:/Premiere"}},File,Time});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../panel/jsx/host.jsx"),"utf8"),ctx);
  function call(method,...args){return JSON.parse(vm.runInContext("TrippyStudioCEP."+method+"("+args.map(a=>JSON.stringify(a)).join(",")+")",ctx))}
  assert.equal(call("capture",false,media).value.path,media);
  assert.equal(call("capture",false,media).ok,true);
  const layer={path:media,start:1,frames:60,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1],label:"Gameplay"};
  const result=call("finish","A","SHORT","S.xml",[null,layer],[media],1080,1920,30,30,{name:"REPLAY",path:media,w:1920,h:1080,fps:30,frames:60,start:1,audio:true},[{start:1,frames:60}]);
  assert.equal(result.ok,true,result.error);assert.deepEqual(imports,[media,"S.xml"]);
  assert.deepEqual(seqs.map(s=>s.name),["REPLAY","SHORT"]);assert.equal(opened.at(-1),"SHORT");
  const short=p.activeSequence;
  const edit={index:1,path:media,scale:1.75,heightScale:1.75,widthScale:1.75,free:false};
  assert.equal(call("apply","A","wrong",1080,1920,[edit]).ok,false);
  const target=short.videoTracks[1].clips[0].components[0].properties[1];
  assert.equal(call("apply","A",short.sequenceID,1080,1920,[edit,{...edit,index:0}]).ok,false);
  assert.equal(target.getValue(),100);
  assert.equal(call("apply","A",short.sequenceID,1080,1920,[edit]).ok,true);
  assert.equal(target.getValue(),175);assert.equal(seqs.length,2);
  target.setValue(100);
  assert.equal(call("apply","A",short.sequenceID,1080,1920,[{...edit,optional:{scale:true}}]).ok,true);
  assert.equal(target.getValue(),175);
  assert.equal(short.videoTracks[1].clips[0].projectItem.audio,0);
  assert.equal(short.audioTracks[0].clips[0].projectItem.video,0);
});
