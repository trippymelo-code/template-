// 0.1.15: Aktive Timeline als Quelle. Führt das echte host.jsx gegen ein Premiere-Modell aus.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ticks=254016000000;
function list(key,items=[]){Object.defineProperty(items,key,{get(){return this.length}});return items;}
function param(displayName){return {displayName,keys:[],setValue(v){this.v=v},getValue(){return this.v},
  setTimeVarying(b){this.tv=b;if(!b)this.keys=[];},isTimeVarying(){return !!this.tv},addKey(){},setValueAtKey(t,v){this.keys.push([t,v]);}}}
function setup(opts={}){
  const media="C:/Videos/Teil1.mp4",seqs=list("numSequences"),opened=[],effects=[];
  function clip(projectItem,inSec,dur,owner,at=0){
    const c={projectItem,start:{seconds:at},inPoint:{seconds:inSec},nodeId:String(Math.random()),
      components:list("numItems",[{matchName:"ADBE Motion",properties:list("numItems",[param("Position"),param("Scale")])}].concat(opts.opacity?[{matchName:"ADBE Opacity",properties:list("numItems",[param("Opacity")])}]:[])),
      get duration(){return {seconds:this._end-this.start.seconds}},
      get outPoint(){return {seconds:this.inPoint.seconds+this.duration.seconds}},
      set end(t){this._end=t.seconds},get end(){return {seconds:this._end}},
      remove(){owner.splice(owner.indexOf(c),1);}};
    c._end=at+dur;return c;
  }
  function track(audioOf){
    const clips=list("numItems");
    return {clips,overwriteClip(item,time){
      // 0.1.26: Wie Premiere: Text gilt als Ticks, Zahl und Time-Objekt als Sekunden.
      let at=typeof time==="string"?Number(time)/ticks:typeof time==="number"?time:Number(time&&time.seconds);
      assert.ok(Number.isFinite(at)&&at>=0,"Startzeit "+time);if(opts.ignoreTime)at=0;clips.length=0;
      // Wie Premiere: Eine verschachtelte Sequenz bringt ihren Ton auf A1 mit und beginnt an ihrer In-Marke.
      const nested=item.isSequence(),src=nested?seqs.find(s=>s.projectItem===item):null;
      const inSec=nested?src.inMark:0,dur=nested?src.endSec-inSec:2;
      clips.push(clip(item,inSec,dur,clips,at));
      if(nested&&audioOf){const a=audioOf().audioTracks[0].clips;a.length=0;a.push(clip(item,inSec,dur,a));}
    }};
  }
  function sequence(name,w,h){
    const s={name,sequenceID:String(seqs.length+7),timebase:ticks/30,inMark:0,endSec:0,
      getSettings:()=>({videoFrameWidth:w,videoFrameHeight:h})};
    s.projectItem={name,nodeId:"node-"+name,isSequence:()=>true,isOffline:()=>false,getMediaPath:()=>""};
    s.videoTracks=list("numTracks",[0,1,2,3,4,5].map(()=>track(()=>s)));
    s.audioTracks=list("numTracks",[track(),track()]);
    seqs.push(s);return s;
  }
  // Schnitt-Timeline aus zwei Clips, In 1 s / Out 5 s, Gesamtlänge 6 s.
  const cut=sequence("Schnitt",1920,1080);
  const file={name:"Teil1.mp4",isSequence:()=>false,isOffline:()=>false,getMediaPath:()=>media};
  cut.videoTracks[0].clips.push(clip(file,0,3,cut.videoTracks[0].clips));
  cut.audioTracks[0].clips.push(clip(file,0,3,cut.audioTracks[0].clips));
  cut.end=String(6*ticks);cut.endSec=6;cut.inMark=1;
  cut.getInPointAsTime=()=>({seconds:1});cut.getOutPointAsTime=()=>({seconds:5});
  const p={documentID:"A",name:"Projekt",sequences:seqs,activeSequence:cut,rootItem:{findItemsMatchingMediaPath:()=>[]},
    newSequence(name,preset){assert.match(preset,/Short.sqpreset$/);return sequence(name,1080,1920)},
    openSequence(id){this.activeSequence=seqs.find(s=>s.sequenceID===id);opened.push(this.activeSequence.name)}};
  class File{
    constructor(name){this.fsName=name;this.parent={fsName:"C:/out"};this.exists=true}
    open(){return true}close(){} read(){return ["VideoFrameRate","VideoFrameSize","PreviewVideoFrameSize","InitialNumberOfVideoTracks"].map(k=>"<"+k+">0</"+k+">").join("")}
    write(){return true}
  }
  class Time{get ticks(){return String(this.seconds*ticks)}}
  const qe={project:{
    getVideoEffectByName:n=>(n==="Crop"&&qe.noCrop?null:1)&&["Crop","Lumetri Color","Gaußscher Weichzeichner","Einfärben"].includes(n)?{name:n}:null,
    getActiveSequence:()=>({addTracks(n){const q=p.activeSequence;for(let k=0;k<n;k++)q.videoTracks.push(track(()=>q));},getVideoTrackAt:i=>({getItemAt:()=>({addVideoEffect(fx){
      effects.push([i,fx.name]);
      const c=p.activeSequence.videoTracks[i].clips[0];
      if(fx.name==="Lumetri Color")c.components.push({matchName:"AE.ADBE Lumetri",displayName:"Lumetri Color",properties:list("numItems",["Basic Correction","Temperature","Tint","Exposure","Contrast","Highlights","Shadows","Whites","Blacks","Saturation","Vibrance"].map(param))});
      else if(fx.name==="Gaußscher Weichzeichner")c.components.push({displayName:fx.name,properties:list("numItems",[param("Weichzeichnung")])});
      else if(fx.name==="Einfärben"){
        const endpoint=displayName=>({displayName,v:[255,0,0,0],getColorValue(){return this.v},setColorValue(a,r,g,b){this.v=[a,r,g,b];return 0}});
        c.components.push({displayName:fx.name,properties:list("numItems",[endpoint("Schwarz abbilden auf"),endpoint("Weiß abbilden auf"),param("Stärke")])});
      }
      else c.components.push({matchName:"ADBE Crop",properties:list("numItems",["Left","Top","Right","Bottom"].map(param))});
    }})})})}};
  const ctx=vm.createContext({app:{project:p,enableQE(){}},qe,Folder:{startup:{fsName:"C:/Premiere"},myDocuments:{fsName:"C:/Docs"}},File,Time});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../panel/jsx/host.jsx"),"utf8"),ctx);
  const call=(method,...args)=>JSON.parse(vm.runInContext("TrippyStudioCEP."+method+"("+args.map(a=>JSON.stringify(a)).join(",")+")",ctx));
  return {p,cut,seqs,opened,effects,call,media,qe};
}
test("Timeline übernehmen liefert Format, In/Out und Vorschauclip",()=>{
  const {call,media}=setup(),r=call("timeline");
  assert.equal(r.ok,true,r.error);
  const v=r.value;
  assert.equal(v.path,"sequence:7");assert.equal(v.sequence,true);
  assert.deepEqual([v.w,v.h,v.fps,v.start,v.end,v.channels],[1920,1080,30,1,5,2]);
  assert.equal(v.preview,media);
});
test("Short aus Timeline: verschachtelt, gekürzt, ein Tonclip, Crop ergänzt",()=>{
  const {call,p,seqs,effects}=setup(),seq="sequence:7";
  const layer=(label,crop)=>({path:seq,start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop,label});
  const r=call("finish","A","SHORT_Schnitt","S.xml",[layer("Hintergrund",[0,0,1,1]),layer("Gameplay",[.1,0,.8,1])],[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(seqs.map(s=>s.name),["Schnitt","SHORT_Schnitt"],"keine zusätzliche Replay-Sequenz");
  const short=p.activeSequence;assert.equal(short.name,"SHORT_Schnitt");
  for(const i of [0,1]){
    const c=short.videoTracks[i].clips[0];
    assert.equal(c.projectItem.name,"Schnitt");assert.equal(c.duration.seconds,4);assert.equal(c.inPoint.seconds,1);
  }
  assert.equal(short.audioTracks[0].clips.length,1);assert.equal(short.audioTracks[0].clips[0].duration.seconds,4);
  assert.equal(short.audioTracks[1].clips.length,0);
  assert.deepEqual(effects,[[1,"Crop"]]);
  const crop=short.videoTracks[1].clips[0].components[1].properties;
  assert.equal(Math.round(crop[0].getValue()),10);assert.equal(Math.round(crop[2].getValue()),10);
  // Live-Bearbeitung erkennt die verschachtelte Timeline als erwartetes Medium.
  const edit={index:1,path:seq,scale:1.5,heightScale:1.5,widthScale:1.5,free:false};
  assert.equal(call("apply","A",short.sequenceID,1080,1920,[edit]).ok,true);
  assert.equal(short.videoTracks[1].clips[0].components[0].properties[1].getValue(),150);
});
test("Short-Timeline selbst wird als Quelle abgelehnt",()=>{
  const {call,p,cut}=setup();cut.name="SHORT_alt";
  const r=call("timeline");assert.equal(r.ok,false);assert.match(r.error,/bereits ein Short/);
  p.activeSequence=null;assert.match(call("timeline").error,/Timeline/);
});
test("0.1.16: Lumetri-Farbe wird angelegt, gesetzt und live angepasst",()=>{
  const {call,p,effects}=setup(),seq="sequence:7";
  const look={exposure:.5,contrast:20,highlights:-10,shadows:5,temperature:8,tint:0,saturation:110,vibrance:15,sharpen:10};
  const layer={path:seq,start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1],label:"Gameplay",lumetri:look};
  const r=call("finish","A","SHORT_Farbe","S.xml",[null,layer],[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  assert.equal(r.ok,true,r.error);
  assert.deepEqual(effects,[[1,"Lumetri Color"]]);
  // Schärfe fehlt im Modell: Hinweis statt Abbruch.
  assert.match(r.value.note,/Lumetri V2: sharpen nicht gesetzt/);
  const lc=p.activeSequence.videoTracks[1].clips[0].components[1].properties,val=n=>lc.find(x=>x.displayName===n).getValue();
  assert.deepEqual([val("Exposure"),val("Contrast"),val("Saturation"),val("Vibrance")],[.5,20,110,15]);
  const edit={index:1,path:seq,lumetri:{...look,contrast:35},optional:{lumetri:false}};
  const a=call("apply","A",p.activeSequence.sequenceID,1080,1920,[edit]);
  assert.equal(a.ok,true,a.error);assert.equal(val("Contrast"),35);assert.equal(effects.length,1);
});

test("Fehlenden V1-Weichzeichner live ergänzen und RGB-Tönung ändern",()=>{
  const {call,p,effects}=setup(),seq="sequence:7";
  const layer={path:seq,start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1],label:"Hintergrund",tint:{color:"#8040FF",amount:16}};
  const created=call("finish","A","SHORT_RGB","S.xml",[layer],[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  assert.equal(created.ok,true,created.error);
  const clip=p.activeSequence.videoTracks[0].clips[0];
  const colors=clip.components[1].properties;
  assert.deepEqual(colors[0].getColorValue(),[255,128,64,255]);
  assert.deepEqual(colors[1].getColorValue(),[255,128,64,255]);
  assert.equal(colors[2].getValue(),16);
  const edit={index:0,path:seq,blur:32,tint:{color:"#8040FF",amount:0}};
  const result=call("apply","A",p.activeSequence.sequenceID,1080,1920,[edit]);
  assert.equal(result.ok,true,result.error);
  assert.equal(clip.components[2].properties[0].getValue(),32);
  assert.equal(colors[2].getValue(),0);
  assert.deepEqual(effects,[[0,"Einfärben"],[0,"Gaußscher Weichzeichner"]]);
});
test("0.1.20: fehlende Spuren V7–V9, falscher Text in der Textvorlage, Item-Box ohne Crop",()=>{
  const {call,p,qe}=setup(),seq="sequence:7";
  const still=path=>({name:path,isSequence:()=>false,isOffline:()=>false,getMediaPath:()=>path});
  p.rootItem.findItemsMatchingMediaPath=path=>[still(path)];p.importFiles=()=>{};
  // Wie live beobachtet: Premiere legt nur 6 Bildspuren an, die Textvorlage zeigt „New Text Layer“
  // und der Crop-Effekt lässt sich nicht ergänzen.
  qe.noCrop=true;
  const create=p.newSequence;
  p.newSequence=function(name,preset){
    const s=create.call(this,name,preset);
    s.importMGT=(file,at,v)=>{
      const clips=s.videoTracks[v].clips,c={projectItem:still(file),nodeId:"mgt",start:{seconds:0},_end:10,
        set end(t){this._end=t.seconds},get end(){return {seconds:this._end}},get duration(){return {seconds:this._end}},
        remove(){clips.splice(clips.indexOf(c),1)},
        components:list("numItems",[{displayName:"Text",properties:list("numItems",[{v:JSON.stringify({mTextParam:{mStyleSheet:{mText:"New Text Layer"}}}),getValue(){return this.v},setValue(){}}])}])};
      clips.push(c);return c;
    };
    return s;
  };
  const base={start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1]};
  const layers=Array(9).fill(null);
  layers[1]={...base,path:seq,label:"Gameplay"};
  layers[3]={...base,path:"C:/out/Hook.mogrt",nativeText:true,fallback:"C:/out/Hook.tga",text:"TEST",still:true,label:"Hook"};
  layers[7]={...base,path:seq,label:"Items",crop:[.01,.87,.2,.99]};
  layers[8]={...base,path:"C:/out/Item-Rahmen.tga",still:true,label:"Item-Rahmen"};
  const r=call("finish","A","SHORT_Items","S.xml",layers,[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  assert.equal(r.ok,true,r.error);
  const short=p.activeSequence;
  assert.equal(short.videoTracks.numTracks,9,"V7–V9 nachträglich angelegt");
  assert.equal(short.videoTracks[3].clips.length,1);
  assert.equal(short.videoTracks[3].clips[0].projectItem.getMediaPath(),"C:/out/Hook.tga","Titel als Bild statt „New Text Layer“");
  assert.deepEqual(r.value.fallbacks,{3:"C:/out/Hook.tga"});
  assert.equal(short.videoTracks[7].clips[0].disabled,true);
  assert.equal(short.videoTracks[8].clips.length,1,"Item-Rahmen trotzdem vorhanden");
  assert.match(r.value.note,/Item-Box auf V8 deaktiviert/);
  assert.match(r.value.note,/V4: Premiere zeigt den Vorlagentext/);
});
test("0.1.21: Fehler auf einer Textebene lässt die Item-Box nicht unbeschnitten liegen",()=>{
  const {call,p}=setup(),seq="sequence:7";
  const still=path=>({name:path,isSequence:()=>false,isOffline:()=>false,getMediaPath:()=>path});
  p.rootItem.findItemsMatchingMediaPath=path=>[still(path)];p.importFiles=()=>{};
  const create=p.newSequence;
  p.newSequence=function(name,preset){
    const s=create.call(this,name,preset);
    // Textebene mit richtigem Text, aber ohne Bewegung-Effekt: Position lässt sich nicht setzen.
    s.importMGT=(file,at,v)=>{
      const clips=s.videoTracks[v].clips,text=file.includes("Hook")?"TEST":"@TRIPPYMELO",c={projectItem:still(file),nodeId:"mgt"+v,start:{seconds:0},_end:10,
        set end(t){this._end=t.seconds},get end(){return {seconds:this._end}},get duration(){return {seconds:this._end}},
        remove(){clips.splice(clips.indexOf(c),1)},
        components:list("numItems",[{displayName:"Text",properties:list("numItems",[{v:JSON.stringify({mTextParam:{mStyleSheet:{mText:text}}}),getValue(){return this.v},setValue(){}}])}])};
      clips.push(c);return c;
    };
    return s;
  };
  const base={start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1]};
  const layers=Array(9).fill(null);
  layers[1]={...base,path:seq,label:"Gameplay"};
  layers[3]={...base,frames:90,path:"C:/out/Hook.mogrt",nativeText:true,fallback:"C:/out/Hook.tga",text:"TEST",label:"Hook"};
  layers[4]={...base,path:"C:/out/Branding.mogrt",nativeText:true,fallback:"C:/out/Branding.tga",text:"@TRIPPYMELO",label:"Branding"};
  layers[7]={...base,path:seq,label:"Items",pos:[.5,.83],scale:.6,crop:[.01,.87,.2,.12]};
  layers[8]={...base,path:"C:/out/Item-Rahmen.tga",still:true,label:"Item-Rahmen",pos:[.5,.83]};
  const r=call("finish","A","SHORT_Text","S.xml",layers,[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  assert.equal(r.ok,true,r.error);
  const short=p.activeSequence,items=short.videoTracks[7].clips[0];
  assert.notEqual(items.disabled,true);
  assert.equal(JSON.stringify(items.components[0].properties[0].getValue()),"[0.5,0.83]","Item-Box positioniert");
  const crop=items.components.find(c=>c.matchName==="ADBE Crop").properties;
  assert.equal(Math.round(crop[1].getValue()),87,"Item-Box zugeschnitten");
  // 0.1.22: Ohne Bewegung-Effekt lässt sich die Textebene nicht positionieren -> Titel als Bild.
  assert.equal(short.videoTracks[3].clips[0].projectItem.getMediaPath(),"C:/out/Hook.tga");
  assert.equal(short.videoTracks[4].clips[0].projectItem.getMediaPath(),"C:/out/Branding.tga");
  assert.match(r.value.note,/V4 \(Hook\) als Bild eingesetzt: Effektparameter fehlt: Position/);
  assert.equal(JSON.stringify(r.value.fallbacks),JSON.stringify({3:"C:/out/Hook.tga",4:"C:/out/Branding.tga"}));
});
test("0.1.22: Textebene ohne projectItem (Premiere 26) wird positioniert und bleibt Text",()=>{
  const {call,p}=setup(),seq="sequence:7";
  const still=path=>({name:path,isSequence:()=>false,isOffline:()=>false,getMediaPath:()=>path});
  p.rootItem.findItemsMatchingMediaPath=path=>[still(path)];p.importFiles=()=>{};
  const create=p.newSequence;
  p.newSequence=function(name,preset){
    const s=create.call(this,name,preset);
    s.importMGT=(file,at,v)=>{
      const clips=s.videoTracks[v].clips,c={projectItem:null,nodeId:"mgt"+v,start:{seconds:0},_end:10,
        set end(t){this._end=t.seconds},get end(){return {seconds:this._end}},get duration(){return {seconds:this._end}},
        remove(){clips.splice(clips.indexOf(c),1)},
        components:list("numItems",[{matchName:"ADBE Motion",properties:list("numItems",[param("Position"),param("Scale")])}])};
      clips.push(c);return c;
    };
    return s;
  };
  const base={start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1]};
  const layers=Array(9).fill(null);
  layers[1]={...base,path:seq,label:"Gameplay"};
  layers[3]={...base,frames:90,pos:[.5,.2],path:"C:/out/Hook.mogrt",nativeText:true,fallback:"C:/out/Hook.tga",text:"TEST",label:"Hook"};
  layers[4]={...base,pos:[.5,.7],path:"C:/out/Branding.mogrt",nativeText:true,fallback:"C:/out/Branding.tga",text:"@TRIPPYMELO",label:"Branding"};
  const r=call("finish","A","SHORT_Text2","S.xml",layers,[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  assert.equal(r.ok,true,r.error);
  const short=p.activeSequence;
  assert.equal(JSON.stringify(short.videoTracks[3].clips[0].components[0].properties[0].getValue()),"[0.5,0.2]");
  assert.equal(JSON.stringify(short.videoTracks[4].clips[0].components[0].properties[0].getValue()),"[0.5,0.7]");
  assert.doesNotMatch(r.value.note,/Falsches Medium|als Bild/);
  assert.equal(JSON.stringify(r.value.textItems),JSON.stringify({3:"mgt3",4:"mgt4"}));
  // 0.1.23: Live-Bearbeitung erkennt die Textebene über nodeId, obwohl projectItem fehlt (live: Zeile 510).
  const live=call("apply","A",short.sequenceID,1080,1920,[{index:3,nativeId:"mgt3",optional:{},position:[.5,.3],nativeStyle:{sheet:{mText:"NEU"}}}]);
  assert.equal(live.ok,true,live.error);
  assert.equal(JSON.stringify(short.videoTracks[3].clips[0].components[0].properties[0].getValue()),"[0.5,0.3]");
  assert.match(live.value.note,/V4: Text und Stil der Premiere-Textebene direkt in Premiere ändern/);
  // 0.1.27: Schrift/Stil geändert: Textebene V5 (Branding) wird durch die Bild-Fassung ersetzt.
  const swap=call("toImage","A",short.sequenceID,4,"mgt4","C:/out/Branding2.tga",120,30,{pos:[.5,.75],scale:.8,opacity:100,anim:null});
  assert.equal(swap.ok,true,swap.error);
  const img=short.videoTracks[4].clips;assert.equal(img.length,1);
  assert.equal(img[0].projectItem.getMediaPath(),"C:/out/Branding2.tga");
  assert.equal(JSON.stringify(img[0].components[0].properties[0].getValue()),"[0.5,0.75]");
  assert.equal(img[0].end.seconds,4);
  const wrong=call("toImage","A",short.sequenceID,4,"mgt4","C:/out/Branding3.tga",120,30,{pos:[.5,.5],scale:1,opacity:100});
  assert.equal(wrong.ok,false,"zweiter Tausch erkennt fehlende Textebene");
});
test("0.1.25: Facecam unter dem Gameplay, Outro am Ende, Plop-Effekt per Keyframes",()=>{
  const {call,p}=setup({opacity:true}),seq="sequence:7";
  const still=path=>({name:path,isSequence:()=>false,isOffline:()=>false,getMediaPath:()=>path});
  p.rootItem.findItemsMatchingMediaPath=path=>[still(path)];p.importFiles=()=>{};
  const base={start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1]};
  const layers=Array(10).fill(null);
  layers[1]={...base,path:seq,label:"Facecam",crop:[0,.3,.2,.2]};
  layers[2]={...base,path:seq,label:"Gameplay"};
  layers[4]={...base,frames:90,path:"C:/out/Hook.tga",still:true,label:"Hook",pos:[.5,.25],anim:{type:"Plop",seconds:.4}};
  layers[9]={...base,frames:30,at:120,path:"C:/out/Outro.tga",still:true,label:"Outro"};
  const r=call("finish","A","SHORT_Outro","S.xml",layers,[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  assert.equal(r.ok,true,r.error);
  const short=p.activeSequence,outro=short.videoTracks[9].clips[0],hook=short.videoTracks[4].clips[0];
  assert.equal(outro.start.seconds,4,"Outro beginnt nach dem Gameplay");
  assert.equal(outro.end.seconds,5,"Outro dauert 1 s");
  const scale=hook.components[0].properties[1],opacity=hook.components[1].properties[0];
  assert.equal(scale.isTimeVarying(),true);
  assert.deepEqual(scale.keys.map(k=>Math.round(k[1])),[0,118,95,100]);
  assert.ok(Math.abs(scale.keys[3][0]-.4)<1e-9,"Effekt endet nach 0,4 s");
  assert.deepEqual(opacity.keys.map(k=>k[1]),[0,100]);
  assert.doesNotMatch(r.value.note,/Einblend-Effekt/);
});
// 0.1.26: Live lag das Outro über dem ganzen Short (Startzeit als Text = Ticks). Prüft Time-Objekt,
// Ersatzweg per Trimmen, Mini-Pop und die Reparatur bestehender Shorts über die Live-Bearbeitung.
function outroShort(opts){
  const env=setup({opacity:true,...opts}),seq="sequence:7";
  const still=path=>({name:path,isSequence:()=>false,isOffline:()=>false,getMediaPath:()=>path,nodeId:"n-"+path});
  env.p.rootItem.findItemsMatchingMediaPath=path=>[still(path)];env.p.importFiles=()=>{};
  const base={start:1,frames:120,pos:[.5,.5],scale:1,opacity:100,crop:[0,0,1,1]};
  const layers=Array(10).fill(null);
  layers[2]={...base,path:seq,label:"Gameplay"};
  layers[9]={...base,frames:30,at:120,path:"C:/out/Outro.tga",still:true,label:"Outro",anim:{type:"Mini-Pop",seconds:.3}};
  const r=env.call("finish","A","SHORT_Outro","S.xml",layers,[seq],1080,1920,30,0,null,[{start:1,frames:120}],true);
  return {...env,r,outro:()=>env.p.activeSequence.videoTracks[9].clips[0]};
}
test("0.1.26: Outro liegt nur in der letzten Sekunde, mit Mini-Pop",()=>{
  const {r,outro}=outroShort();
  assert.equal(r.ok,true,r.error);
  assert.equal(outro().start.seconds,4);assert.equal(outro().end.seconds,5);
  const scale=outro().components[0].properties[1],opacity=outro().components[1].properties[0];
  assert.deepEqual(scale.keys.map(k=>Math.round(k[1])),[92,104,100]);
  assert.deepEqual(opacity.keys.map(k=>k[1]),[0,100]);
});
test("0.1.26: Ignoriert Premiere die Startzeit, wird das Outro ans Ende getrimmt",()=>{
  const {r,outro}=outroShort({ignoreTime:true});
  assert.equal(r.ok,true,r.error);
  assert.equal(outro().start.seconds,4);assert.equal(outro().end.seconds,5);
});
test("0.1.26: Live-Bearbeitung rückt ein Outro über die ganze Länge ans Ende",()=>{
  const {r,outro,p,call}=outroShort();
  assert.equal(r.ok,true,r.error);
  outro().start={seconds:0};outro().end={seconds:5};  // Zustand eines Shorts aus 0.1.25
  const live=call("apply","A",p.activeSequence.sequenceID,1080,1920,[{index:9,path:"C:/out/Outro.tga",optional:{position:true,scale:true,opacity:true},
    position:[.5,.5],scale:1,opacity:100,at:120,frames:30,fps:30}]);
  assert.equal(live.ok,true,live.error);
  assert.equal(outro().start.seconds,4);assert.equal(outro().end.seconds,5);
});
