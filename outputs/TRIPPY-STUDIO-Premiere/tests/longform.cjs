// Longform-Tab: echte host.jsx gegen ein kleines Premiere-Modell, dazu das Panel in jsdom.
const {test,after}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),os=require("node:os");
const TICKS=254016000000,panel=path.resolve(__dirname,"../panel");
const list=(items=[],key="numItems")=>Object.defineProperty(items,key,{get(){return this.length;}});
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<.02,(m||"")+" "+a+" ≠ "+b);
class Time{constructor(s=0){this.seconds=s;}get ticks(){return String(Math.round(this.seconds*TICKS));}}
function param(displayName,value){
  return {displayName,value,keys:[],varying:false,setValue(v){this.value=v;},getValue(){return this.value;},
    isTimeVarying(){return this.varying;},setTimeVarying(on){this.varying=on;if(!on)this.keys=[];},
    addKey(t){this.keys.push([t,null]);},setValueAtKey(t,v){this.keys.find(k=>k[0]===(t.seconds===undefined?t:t.seconds))[1]=v;},
    getKeys(){return this.keys.map(k=>new Time(k[0]));},
    getValueAtKey(t){return this.keys.find(k=>k[0]===(t.seconds===undefined?t:t.seconds))[1];}};
}
const comp=(matchName,params)=>({matchName,displayName:matchName,properties:list(params)});
let n=0;
function clipOn(tr,item,start,length,inPoint=0){
  const c={nodeId:"c"+(++n),name:item.name,projectItem:item,start:new Time(start),end:new Time(start+length),inPoint:new Time(inPoint),
    speed:1,getSpeed(){return this.speed;},isSpeedReversed:()=>false,
    components:list([comp("ADBE Opacity",[param("Opacity",100)]),comp("ADBE Motion",[param("Position",[.5,.5]),param("Scale",100)]),comp("Volume",[param("Level",Math.pow(10,-15/20))])]),
    get duration(){return new Time(this.end.seconds-this.start.seconds);},
    move(d){this.start=new Time(this.start.seconds+d.seconds);this.end=new Time(this.end.seconds+d.seconds);},
    remove(){tr.clips.splice(tr.clips.indexOf(this),1);}};
  tr.clips.push(c);tr.clips.sort((a,b)=>a.start.seconds-b.start.seconds);return c;
}
function world({name="Match 1",w=1920,h=1080,video=1,audio=2,failSound=false,noBlur=false,fps=60,stray=false}={}){
  const track=isAudio=>({clips:list(),locked:false,muted:false,isLocked(){return this.locked;},isMuted(){return this.muted;},
    overwriteClip(item,t){
      if(isAudio&&failSound)return;
      const at=t.seconds,end=at+item.length;
      for(const c of this.clips)assert.ok(c.end.seconds<=at+1e-6||c.start.seconds>=end-1e-6,"fremder Clip überschrieben");
      clipOn(this,item,at,item.length,item.in||0);
      if(stray&&!isAudio)clipOn(seq.audioTracks[0],item,at,item.length);}});
  const seq={name,pos:0,getPlayerPosition(){return new Time(this.pos);},sequenceID:"S",timebase:String(TICKS/fps),getSettings:()=>({videoFrameWidth:w,videoFrameHeight:h}),
    videoTracks:list(Array.from({length:video},()=>track(false)),"numTracks"),audioTracks:list(Array.from({length:audio},()=>track(true)),"numTracks")};
  const media=(file,length)=>({name:path.win32.basename(file),file,length,getMediaPath:()=>file,getOutPoint:()=>new Time(length),
    createSubClip(name,a,b,hard,v,au){return {...media(file,(b-a)/TICKS),name,in:a/TICKS,video:v,audio:au,moveBin(){}};}});
  const project={documentID:"P",activeSequence:seq,sequences:list([seq],"numSequences"),
    rootItem:{children:list(),createBin:name=>({name,type:2}),findItemsMatchingMediaPath:f=>[media(f,/\.wav$/.test(f)?.3:/\.mov$/.test(f)?2:5)]}};
  const ctx=vm.createContext({app:{project,enableQE(){}},Time,Folder:{},File:function(){this.exists=true;},
    qe:{project:{getVideoEffectByName:x=>noBlur?null:{x},getActiveSequence:()=>({
      addTracks(v,at,a){for(let i=0;i<v;i++)seq.videoTracks.push(track(false));for(let i=0;i<a;i++)seq.audioTracks.push(track(true));},
      getVideoTrackAt:i=>({numItems:seq.videoTracks[i].clips.length,getItemAt:k=>{const c=seq.videoTracks[i].clips[k];
        return {type:"Clip",name:c.name,start:{secs:Math.floor(c.start.seconds)},addVideoEffect(){c.components.push(comp("Gaussian Blur",[param("Blurriness",0),param("Repeat Edge Pixels",false)]));}};}})})}}});
  vm.runInContext(fs.readFileSync(path.join(panel,"jsx/host.jsx"),"utf8"),ctx);
  const run=job=>{ctx.job=JSON.stringify(job);return JSON.parse(vm.runInContext('TrippyStudioCEP.longform("P","S",JSON.parse(job))',ctx));};
  const plan=job=>{ctx.job=JSON.stringify(job);return JSON.parse(vm.runInContext('TrippyStudioCEP.longformPlan("P","S",JSON.parse(job))',ctx));};
  const host=(fn,job)=>{ctx.job=JSON.stringify(job);return JSON.parse(vm.runInContext('TrippyStudioCEP.'+fn+'("P","S",JSON.parse(job))',ctx));};
  return {seq,media,run,plan,host,project,ctx,game:(at=0,len=60,inn=0)=>clipOn(seq.videoTracks[0],media("C:/match.mp4",200),at,len,inn),
    all:()=>[...seq.videoTracks,...seq.audioTracks].flatMap(t=>[...t.clips])};
}
const P=(c,name)=>[...c.components].flatMap(x=>[...x.properties]).find(p=>p.displayName===name);
const item=(o={})=>({kind:"item",file:"C:/item.png",at:10,hold:1.4,x:300/1920,y:360/1080,width:.075,naturalWidth:288,sound:{file:"C:/pop.wav",gain:-6},...o});
const intro=(o={})=>({kind:"intro",file:"C:/tag.png",at:0,hold:1.8,x:.5,y:.5,width:.32,naturalWidth:2172,blur:40,...o});

test("Item-Kauf: Pop, Position, Sound und unverändertes Gameplay",()=>{
  const w=world(),g=w.game();clipOn(w.seq.audioTracks[0],w.media("C:/match.mp4",200),0,60);
  const r=w.run(item());assert.equal(r.ok,true,r.error);
  const c=w.seq.videoTracks[1].clips[0];
  near(c.start.seconds,10);near(c.end.seconds,11.76);
  assert.deepEqual([...P(c,"Position").value],[300/1920,360/1080]);
  const s=P(c,"Scale").keys;near(s[0][1],40);near(s[1][0],.1);near(s[1][1],55);near(s[2][1],50);
  assert.equal(P(c,"Opacity").keys.at(-1)[1],0);
  const a=w.seq.audioTracks[1].clips[0];near(a.start.seconds,10);near(P(a,"Level").value,Math.pow(10,-21/20));
  near(g.start.seconds,0);near(g.end.seconds,60);assert.equal(g.components.length,3);
});
test("Freie Lücke wird genutzt, belegte, gesperrte und stumme Spuren werden übersprungen",()=>{
  const w=world({video:4,audio:3});w.game();
  const later=clipOn(w.seq.videoTracks[1],w.media("C:/x.png",5),20,5);
  assert.equal(w.run(item()).ok,true);assert.equal(w.seq.videoTracks[1].clips.length,2);near(later.start.seconds,20);
  w.seq.videoTracks[2].locked=true;w.seq.videoTracks[3].muted=true;
  assert.equal(w.run(item({at:21})).ok,true);
  assert.equal(w.seq.videoTracks[2].clips.length+w.seq.videoTracks[3].clips.length,0);assert.equal(w.seq.videoTracks[4].clips.length,1);
});
test("Like/Abo gleitet hoch; MOV bleibt ohne Zusatzanimation und in Quelllänge",()=>{
  const w=world();w.game();
  assert.equal(w.run({kind:"like",file:"C:/like.png",at:5,hold:2.5,x:.5,y:800/1080,width:.18,naturalWidth:2172}).ok,true);
  const c=w.seq.videoTracks[1].clips[0],pos=P(c,"Position").keys;near(c.end.seconds,8);near(pos[0][1][1],816/1080);near(pos[1][1][1],800/1080);
  assert.equal(w.run({kind:"like",file:"C:/like.mov",at:30,hold:2.5,x:.5,y:.7,width:.18}).ok,true);
  const m=w.seq.videoTracks[1].clips[1];near(m.duration.seconds,2);assert.equal(m.projectItem.audio,0);assert.equal(P(m,"Opacity").keys.length,0);assert.equal(P(m,"Scale").value,100);
});
test("Intro: Gameplay-Kopie mit Blur und Zoom, Tag darüber, Original unberührt",()=>{
  const w=world(),g=w.game(0,60,12);P(g,"Scale").value=50;
  const r=w.run(intro());assert.equal(r.ok,true,r.error);
  const copy=w.seq.videoTracks[1].clips[0],tag=w.seq.videoTracks[2].clips[0];
  near(copy.projectItem.in,12);assert.equal(copy.projectItem.audio,0);near(copy.end.seconds,2.9);near(tag.end.seconds,2.9);
  // Der Text blendet aus der Unschärfe ein und steht danach scharf.
  const tb=P(tag,"Blurriness").keys;assert.equal(tb[0][1],60);near(tb[1][0],.6);assert.equal(tb.at(-1)[1],0);assert.equal(P(tag,"Opacity").keys[0][1],0);
  const b=P(copy,"Blurriness").keys;assert.equal(b[0][1],40);near(b.at(-1)[1],0);
  const s=P(copy,"Scale").keys;near(s[0][1],53);near(s.at(-1)[1],50); // endet genau wie das Gameplay darunter
  assert.equal(P(g,"Scale").value,50);assert.equal(g.components.length,3);near(g.duration.seconds,60);
});
test("Ablehnen vor dem Einfügen",()=>{
  for(const [o,job,re] of [[{name:"SHORT_a"},item(),/Longform/],[{w:1080,h:1920},item(),/16:9/],[{},item({hold:0}),/Dauer/]]){
    const w=world(o);w.game();const r=w.run(job);assert.equal(r.ok,false);assert.match(r.error,re);assert.equal(w.all().length,1);}
  for(const [prep,re] of [[g=>{g.speed=2;},/Tempo/],[g=>{P(g,"Scale").varying=true;},/animiert/],[g=>{g.end=new Time(1);},/Schnitt/],[g=>{g.projectItem.isSequence=()=>true;},/verschachtelt/]]){
    const w=world();prep(w.game());const r=w.run(intro());assert.equal(r.ok,false);assert.match(r.error,re);assert.equal(w.all().length,1);}
});
test("Fehler nimmt alle eingefügten Teile zurück",()=>{
  let w=world({failSound:true});w.game();let r=w.run(item());assert.equal(r.ok,false);assert.equal(w.all().length,1);
  w=world({noBlur:true});w.game();r=w.run(intro());assert.equal(r.ok,false);assert.match(r.error,/Weichzeichner/);assert.equal(w.all().length,1);
});
test("Zweites Intro: Weichzeichner landet trotz gerundeter QE-Zeiten auf der neuen Kopie",()=>{
  const w=world();w.game();
  assert.equal(w.run(intro()).ok,true);const r=w.run(intro({at:10.3}));assert.equal(r.ok,true,r.error);
  for(const c of w.seq.videoTracks[1].clips)assert.equal([...c.components].filter(x=>x.matchName==="Gaussian Blur").length,1);
});
test("Keyframes liegen bei jeder Bildrate auf eigenen ganzen Frames",()=>{
  for(const fps of [24,25,30000/1001,30,60000/1001,60]){
    const w=world({fps});w.game();const r=w.run(item({hold:.1}));assert.equal(r.ok,true,r.error);
    for(const name of ["Scale","Opacity"]){
      const f=P(w.seq.videoTracks[1].clips[0],name).keys.map(k=>k[0]*fps);
      f.forEach((x,i)=>{assert.ok(Math.abs(x-Math.round(x))<1e-4,fps+": "+x);if(i)assert.ok(x-f[i-1]>.9);});
    }
  }
});
test("Pop-Sound meidet Lücken auf Aufnahmespuren und nutzt seine eigene Spur wieder",()=>{
  const w=world({audio:3});w.game();
  for(const i of [0,1,2]){clipOn(w.seq.audioTracks[i],w.media("C:/mic.wav",9),0,9);clipOn(w.seq.audioTracks[i],w.media("C:/mic.wav",9),20,9);}
  assert.equal(w.run(item()).ok,true);assert.equal(w.run(item({at:14})).ok,true);
  assert.deepEqual([...w.seq.audioTracks].map(t=>t.clips.length),[2,2,2,2]);
});
test("Unerwarteter Begleitclip: Abbruch und vollständige Rücknahme",()=>{
  const w=world({stray:true});w.game();const r=w.run(item({sound:null}));
  assert.equal(r.ok,false);assert.match(r.error,/Begleitclip/);assert.equal(w.all().length,1);
});
test("Items vor späteren Clips: Reihenfolge der Spur stimmt, sonst zeichnet Premiere sie nicht",()=>{
  // Wie Premiere: move() ändert nur die Zeit, der Clip behält seinen Platz in der Liste der Spur.
  const w=world({audio:3});w.game(0,3000);const order=t=>[...t.clips].map(c=>c.start.seconds),sorted=t=>assert.deepEqual(order(t),order(t).sort((a,b)=>a-b));
  for(const at of [45,944,2586])assert.equal(w.run({kind:"like",file:"C:/like.mov",at,hold:2.5,x:.5,y:.7,width:.18}).ok,true);
  for(const at of [59,243,675,678.4,1039]){const r=w.run(item({at,hold:3}));assert.equal(r.ok,true,r.error);}
  for(const t of [...w.seq.videoTracks,...w.seq.audioTracks])sorted(t);
  assert.equal(w.seq.videoTracks[1].clips.length,8);
  // Kurz vor einem fremden Clip reicht der Platz für das ungekürzte Bild nicht: andere Spur, nichts überschreiben.
  const like=w.seq.videoTracks[1].clips.find(c=>c.start.seconds===944);
  assert.equal(w.run(item({at:940,hold:3})).ok,true);near(like.start.seconds,944);near(like.duration.seconds,2);
  assert.equal(w.seq.videoTracks[2].clips.length,1);near(w.seq.videoTracks[2].clips[0].duration.seconds,3.36);
  // Eine schon durcheinandergeratene Spur bekommt nichts Neues.
  const v2=w.seq.videoTracks[1].clips;v2.push(v2.shift());
  assert.equal(w.run(item({at:1500})).ok,true);assert.equal(v2.length,8);assert.equal(w.seq.videoTracks[2].clips.length,2);
});
test("Match-Zeiten: Schnitte, Lücken, Tempo und vorhandene Items",()=>{
  const w=world();
  // Aufnahme: Spielzeit 0:00 bei Quellsekunde 30. Teil 60–100 s liegt ab 0, Teil 160–200 s ab 40.
  w.game(0,40,60);w.game(40,40,160);w.seq.pos=10;
  const times=[45,75,100,150],file="C:/Popgun.png",ask=()=>w.plan({clock:40,items:times.map(time=>({time,file}))});
  let r=ask();assert.equal(r.ok,true,r.error);
  near(r.value.items[0].at,15);assert.equal(r.value.items[1].at,null);assert.equal(r.value.items[2].at,null);near(r.value.items[3].at,60);near(r.value.end,80);
  clipOn(w.seq.videoTracks[0],w.media("C:/andere.mp4",200),90,20,40);
  assert.equal(ask().value.items[1].at,null);
  assert.equal(w.run(item({at:15.4,file})).ok,true);
  r=ask();assert.equal(r.value.items[0].present,true);assert.equal(r.value.items[3].present,false);
  const f=world(),g=f.game(0,30,60);g.speed=2;f.seq.pos=10;
  near(f.plan({clock:50,items:[{time:60,file}]}).value.items[0].at,15);
  g.isSpeedReversed=()=>true;assert.match(f.plan({clock:50,items:[]}).error,/rückwärts/);
  f.seq.pos=99;assert.match(f.plan({clock:50,items:[]}).error,/Gameplay/);
});
test("Panel: Longform-Tab sucht Items, merkt Datei und sendet Aufträge",async t=>{
  const {JSDOM}=require("jsdom"),home=fs.mkdtempSync(path.join(os.tmpdir(),"longform-"));
  const base=path.join(home,"Desktop","TRIPPY STUDIO - Lokale Daten","01 Studio","08 Deadlock Essentials");
  fs.mkdirSync(path.join(base,"Items","Weapon"),{recursive:true});
  const png=fs.readFileSync(path.join(panel,"longform/Like-Abo.png"));
  const row=name=>({kind:"item",token:"upgrade_"+name.toLowerCase().replace(" ","_"),hero:"Weapon",id:"w",name,source:name==="Popgun"?"panorama/images/items/seasonal/christmas/popgun_psd.vtex_c":name,group:"Weapon",width:288,file:"Items/Weapon/"+name+".png"});
  for(const x of ["Popgun","Close Quarters"])fs.writeFileSync(path.join(base,"Items/Weapon",x+".png"),png);
  fs.writeFileSync(path.join(base,"catalog.json"),JSON.stringify([row("Popgun"),row("Close Quarters")]));
  const dom=new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{url:"https://panel.invalid",runScripts:"outside-only"});
  const w=dom.window,by=id=>w.document.getElementById(id),jobs=[],plans=[],urls=[],moves=[],tools=[];let marks=[];let head=3,laid=()=>({end:600,present:[570],length:8}),broken="";let found=[];t.after(()=>{w.close();fs.rmSync(home,{recursive:true,force:true});});
  const localMatches={},py=[];let pyError="",offline=false,misplaced=0;
  const execFile=(exe,args,o,cb)=>{const s=args.find(a=>/match_lokal\.py$/.test(a));if(s){assert.equal(path.dirname(s),path.join(panel,"longform"));py.push(args.at(-1));if(pyError)return cb(Error("exit 1"),"",pyError);return cb(null,JSON.stringify(localMatches[args.at(-1)]||{missing:true}),"");}cb(args.includes("-c")?null:Error("kein Spiel"),"","");};
  w.cep_node={require:x=>x==="os"?{...os,homedir:()=>home}:x==="child_process"?{execFile}:require(x)};
  const own=path.join(home,"eigenes.mov");fs.writeFileSync(own,"x");
  w.cep={fs:{showOpenDialog:()=>({err:0,data:[own]})}};
  w.__adobe_cep__={getSystemPath:k=>k==="extension"?"file:///"+encodeURI(panel.replace(/\\/g,"/")):"",evalScript(code,cb){const m=/\.longform\("P","S",(.*)\)$/.exec(code);if(m)jobs.push(JSON.parse(m[1]));if(m&&jobs.at(-1).kind===broken)return cb(JSON.stringify({ok:false,error:"Im Intro liegt ein Schnitt."}));
    const play=/\.longformPlay\("P","S",(.*)\)$/.exec(code);if(play){tools.push(["Play",JSON.parse(play[1])]);return cb(JSON.stringify({ok:true,value:{playing:!(JSON.parse(play[1]).stop||JSON.parse(play[1]).where),at:head}}));}
    const mk=/\.longformMarks\("P","S",(.*)\)$/.exec(code);if(mk){const j=JSON.parse(mk[1]);if(j.set){marks=j.set;tools.push(["Marks",j]);}return cb(JSON.stringify({ok:true,value:{fps:60,marks}}));}
    if(/\.longformPlan\(/.test(code)){plans.push(JSON.parse(/"P","S",(.*)\)$/.exec(code)[1]));return cb(JSON.stringify({ok:true,value:{end:100,misplaced,items:plans.at(-1).items.map(x=>({at:x.time===65?20:x.time===66?20.5:x.time>200&&x.time<260?x.time:null,present:false}))}}));}
    const rm=/\.longform(Remove|Clear|Show)\("P","S",(.*)\)$/.exec(code);if(rm){const j=JSON.parse(rm[2]);tools.push([rm[1],j]);return cb(JSON.stringify({ok:true,value:rm[1]==="Remove"?{removed:j.clips.length,missing:0}:rm[1]==="Show"?{found:j.clips.length}:{images:2,sounds:1}}));}
    if(/\.longformCut\(/.test(code)){tools.push(["Cut",JSON.parse(/"P","S",(.*)\)$/.exec(code)[1])]);return cb(JSON.stringify({ok:true,value:{seqId:"S",name:"Match · ohne Pause",pos:2,removed:31,count:1}}));}
    if(/\.longformInfo\(/.test(code))return cb(JSON.stringify({ok:true,value:laid(JSON.parse(/"P","S",(.*)\)$/.exec(code)[1]))}));
    const mv=/\.longform(Items|Move)\("P","S",(.*)\)$/.exec(code);if(mv){moves.push([mv[1],JSON.parse(mv[2])]);return cb(JSON.stringify({ok:true,value:mv[1]==="Items"?{items:found,skipped:1}:{moved:found.length}}));}
    cb(JSON.stringify({ok:true,value:m?{label:"V2",note:"",clips:[{id:"n"+jobs.length,name:"x.png"}]}:{projectId:"P",seqId:"S",seqName:"Match",isShort:false,playhead:head}}));}};
  const ctx=new Proxy({},{get:(o,k)=>k==="measureText"?s=>({width:s.length*10}):o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
  w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=>"data:image/png;base64,"+png.toString("base64");
  const reply=(status,body)=>({ok:status===200,status,json:async()=>body});
  w.fetch=async url=>{urls.push(url);if(offline)throw Error("offline");
    if(/heroes$/.test(url))return reply(200,[{id:1,name:"Infernus"},{id:2,name:"Seven"}]);
    if(/upgrade$/.test(url))return reply(200,[{id:11,class_name:"upgrade_popgun",name:"Popgun",item_tier:2},{id:12,class_name:"upgrade_close_quarters",name:"Close Quarters",item_tier:1}]);
    if(/upgrade\?language=english$/.test(url))return reply(200,[{class_name:"upgrade_popgun",name:"Popgun",shopable:true,cost:800,item_slot_type:"weapon",properties:{},tooltip_sections:[]}]);
    if(/404404/.test(url))return reply(404,{});
    const buy=(t,i)=>({game_time_s:t,item_id:i});
    return reply(200,{match_info:{match_id:777777,match_pauses:[],players:[
      {account_id:5,hero_id:1,team:0,kills:1,deaths:2,assists:3,items:[buy(9,11)]},
      {account_id:6,hero_id:2,team:1,kills:4,deaths:5,assists:6,items:[buy(300,12),buy(65,11),buy(66,11),buy(400,11),buy(10,99)]}]}});};
  w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  await new Promise(r=>w.addEventListener("load",r,{once:true}));
  by("tabLongform").click();assert.equal(by("longform").hidden,false);assert.equal(by("lGrid").children.length,2);
  by("lSearch").value="popg";by("lSearch").oninput();assert.equal(by("lGrid").children.length,1);
  const click=async id=>{by(id).click();await new Promise(r=>setTimeout(r,30));};
  by("lItemView").value="icon";by("lItemView").onchange();await new Promise(r=>setTimeout(r,30));
  by("lGrid").firstChild.click();await new Promise(r=>setTimeout(r,30));await click("lItemInsert");
  assert.equal(jobs[0].kind,"item");assert.equal(jobs[0].at,3);assert.equal(jobs[0].naturalWidth,1400);assert.equal(jobs[0].hold,1.4);assert.equal(jobs[0].anim,"fly");assert.match(jobs[0].sound.file,/pop\.wav$/);assert.ok(fs.existsSync(jobs[0].sound.file));
  await click("lIntroInsert");assert.equal(jobs[1].kind,"intro");assert.match(jobs[1].file,/Longform-Medien.*Intro.Intro-[0-9a-f]+\.png$/);assert.equal(jobs[1].width,1);
  assert.match(jobs[1].sound.file,/Whoosh-2-soft-3_0s\.wav$/);const leise=jobs[1].sound.peak;by("lWhooshKind").value="riser";by("lWhooshKind").onchange();
  await click("lIntroInsert");const aufbau=jobs.splice(2,1)[0];assert.match(aufbau.sound.file,/Whoosh-2-riser-3_0s\.wav$/);assert.ok(fs.existsSync(aufbau.sound.file)&&aufbau.sound.peak>leise);
  assert.equal(w.localStorage.getItem("trippy.longform.intro.WhooshKind"),"riser");
  // Texteditor: Twitch-Link als Vorgabe, Änderungen bleiben gespeichert und ergeben eine neue Datei.
  assert.equal(by("lIlink").value,"twitch.tv/trippymelo");assert.equal(by("lIlogo").checked,true);
  w.document.querySelector('[data-look="Kontur"]').click();assert.equal(by("lIstroke").value,"12");assert.equal(by("lItitle").value,"TRIPPYMELO");
  by("lItitle").value="HALLO";by("lItitle").oninput();await click("lIntroInsert");
  const second=jobs.pop();assert.notEqual(second.file,jobs[1].file);assert.ok(fs.existsSync(second.file));
  assert.equal(JSON.parse(w.localStorage.getItem("trippy.longform.introtext.v1")).title,"HALLO");
  by("lItitle").value="";by("lIlink").value=" ";by("lItitle").oninput();await click("lIntroInsert");assert.equal(jobs.length,2);assert.match(w.document.body.textContent,/Introtext ist leer/);
  by("lItitle").value="HALLO";by("lItitle").oninput();
  await click("lLikePick");await click("lLikeInsert");assert.equal(jobs[2].file,own);assert.equal(jobs[2].hold,30);
  // Eigene Like-Animation im Studio-Ordner wird zum Standard, samt Klick-Ton.
  const anim=path.join(home,"Desktop","TRIPPY STUDIO - Lokale Daten","01 Studio","Longform-Medien","Like-Abo-Glocke");
  fs.writeFileSync(anim+".mov","x");fs.writeFileSync(anim+".wav","x");
  by("lLikeReset").click();await click("lLikeInsert");assert.equal(jobs[3].file,anim+".mov");assert.equal(jobs[3].sound.file,anim+".wav");
  await click("lLikePick");
  // Item ohne Beschreibung (nicht mehr im Spiel): Icon statt Abbruch, und nur ein Abruf der Liste.
  const lists=()=>urls.filter(u=>/upgrade\?language=english$/.test(u)).length;
  const until=async re=>{for(let k=0;k<100&&!re.test(by("status").textContent);k++)await new Promise(r=>setTimeout(r,20));assert.match(by("status").textContent,re);await new Promise(r=>setTimeout(r,20));};
  const view=v=>{by("status").textContent="";by("lItemView").value=v;by("lItemView").onchange();},term=by("lSearch").value;
  by("lSearch").value="";by("lSearch").oninput();by("status").textContent="";
  [...by("lGrid").children].find(b=>b.title==="Close Quarters").click();await until(/Close Quarters ausgewählt/);
  for(let i=0;i<2;i++){view("card");await until(/Close Quarters.*nur als Icon/);view("icon");await until(/Close Quarters ausgewählt/);}
  assert.equal(lists(),1);by("lSearch").value=term;by("lSearch").oninput();by("lGrid").firstChild.click();await new Promise(r=>setTimeout(r,30));
  // Animation: Reinfliegen ist Standard, Pop bleibt wählbar und wird gemerkt.
  assert.equal(by("lItemAnim").value,"fly");by("lItemAnim").value="pop";by("lItemAnim").onchange();await click("lItemInsert");
  assert.equal(jobs.pop().anim,"pop");assert.equal(JSON.parse(w.localStorage.getItem("trippy.longform.itemview.v1")).anim,"pop");
  by("lItemAnim").value="fly";by("lItemAnim").onchange();
  // Match-Import
  by("lMatchId").value="https://statlocker.gg/match/404404";await click("lMatchLoad");
  // Unbekannte ID: zuerst ohne Steam, Steam nur nach Bestätigung und nie mit einer inzwischen geänderten ID.
  const asks=()=>urls.filter(u=>/404404/.test(u));assert.equal(asks().length,1);assert.match(asks()[0],/disable_steam=true$/);
  assert.equal(by("lMatchAsk").hidden,false);assert.match(by("lMatchAskText").textContent,/404404.*noch nicht gespeichert/);
  by("lMatchId").value="4044041";by("lMatchId").oninput();assert.equal(by("lMatchAsk").hidden,true);await click("lMatchSteam");assert.equal(asks().length,1);
  by("lMatchId").value="404404";await click("lMatchLoad");assert.equal(asks().length,2);await click("lMatchSteam");
  assert.equal(asks().length,3);assert.match(asks()[2],/404404\/metadata$/);assert.equal(by("lMatchAsk").hidden,true);assert.match(by("status").textContent,/nicht gefunden/);
  // Liegt das Match lokal bei Steam, wird der Dienst nicht nach dem Match gefragt.
  localMatches["555555"]={match_info:{match_id:555555,match_pauses:[],players:[{account_id:5,hero_id:1,team:0,kills:1,deaths:2,assists:3,items:[{game_time_s:9,item_id:11}]}]}};
  by("lMatchId").value="555555";await click("lMatchLoad");assert.equal(py.at(-1),"555555");assert.ok(!urls.some(u=>/555555/.test(u)));
  assert.match(by("status").textContent,/von deinem PC geladen/);assert.equal(by("lMatchList").querySelectorAll("button").length,1);
  by("lMatchId").value="https://statlocker.gg/match/777777";await click("lMatchLoad");
  assert.ok(urls.some(u=>/\/v1\/matches\/777777\/metadata\?disable_steam=true$/.test(u)));
  by("lMatchPlayer").value="6";by("lMatchPlayer").onchange();
  const rows=[...by("lMatchList").children];
  assert.deepEqual(rows.map(r=>[r.textContent.trim().replace(/\s+/g," "),r.querySelector("input").checked]),[["1:05 Popgun",true],["1:06 Popgun",true],["5:00 Close Quarters",false],["6:40 Popgun",true]]);
  assert.equal(w.localStorage.getItem("trippy.longform.account"),"6");
  jobs.length=0;by("lMatchClock").value="abc";await click("lMatchInsert");assert.equal(jobs.length,0);
  by("lMatchClock").value="5:00";by("lMatchInsert").click();await new Promise(r=>setTimeout(r,120));
  // Erst Vorschau der Zeiten für alle Käufe, dann der Plan für die Auswahl; beide mit der Stelle vom Eintippen.
  assert.deepEqual(plans.map(p=>[p.clock,p.pos,p.items.map(x=>x.time)]),[[300,3,[65,66,300,400]],[300,3,[65,66,400]]]);
  assert.deepEqual([...by("lMatchList").querySelectorAll("output")].map(o=>o.textContent),["→ 0:20","→ 0:20","nicht im Video","nicht im Video"]);
  const jump=tools.filter(x=>x[0]==="Show").at(-1)[1];assert.equal(jump.at,20.6);assert.equal(jump.clips.length,2);
  assert.equal(jobs.length,2);assert.equal(jobs[0].at,20);near(jobs[1].at,22.14);assert.equal(jobs[1].kind,"item");
  assert.match(w.document.body.textContent,/2 Items eingefügt.*1 nicht im Video/);
  // Abspielkopf danach bewegt: die Stelle vom Eintippen gilt weiter, bis sie neu übernommen wird.
  head=50;plans.length=0;by("lMatchTier").value="1";by("lMatchTier").onchange();await new Promise(r=>setTimeout(r,30));assert.equal(plans[0].pos,3);
  await click("lMatchAnchor");assert.equal(plans.at(-1).pos,50);assert.match(by("lMatchHint").textContent,/5:00 gehört zu 0:50/);head=3;
  by("lMatchTier").value="2";by("lMatchTier").onchange();await new Promise(r=>setTimeout(r,30));
  // Items liegen schon woanders: erst warnen, beim zweiten Klick trotzdem einfügen.
  assert.equal(by("lMatchPauseRow").hidden,true);misplaced=2;jobs.length=0;await click("lMatchInsert");
  assert.equal(jobs.length,0);assert.match(by("status").textContent,/2 Items.*anderer Stelle.*Alle Items entfernen/);misplaced=0;
  // Zurück nimmt genau den letzten Import heraus, danach das Einzel-Item davor.
  tools.length=0;assert.equal(by("lItemUndo").textContent,"Zurück (2 Items)");await click("lItemUndo");
  assert.equal(tools[0][0],"Remove");assert.deepEqual(tools[0][1].clips.map(c=>c.id),["n1","n2"]);assert.equal(by("lItemUndo").textContent,"Zurück (1 Item)");
  // Link mit Spieler-ID dahinter, Match ohne Item-Liste, ohne Netz: der gemerkte Stand reicht.
  const typed=by("lMatchId").value,cache=JSON.parse(w.localStorage.getItem("trippy.longform.gamedata.v1"));
  w.localStorage.setItem("trippy.longform.gamedata.v1",JSON.stringify({...cache,at:0}));offline=true;
  localMatches["666666"]={match_info:{match_id:666666,players:[{account_id:5,hero_id:1,team:0,kills:1,deaths:2,assists:3},{account_id:6,hero_id:77,team:1,kills:0,deaths:0,assists:0,items:[{game_time_s:9,item_id:11}]}]}};
  by("lMatchId").value="https://tracklock.gg/matches/666666/player/987654321";await click("lMatchLoad");
  assert.equal(py.at(-1),"666666");assert.match(by("status").textContent,/von deinem PC geladen.*Neue Items oder Helden fehlen/);
  // Match mit Pause: Käufe danach rücken nach hinten, abschaltbar; die Uhr während der Pause ist keine Bezugsstelle.
  offline=false;localMatches["888888"]={match_info:{match_id:888888,duration_s:900,match_pauses:[{game_time_s:100,pause_duration_s:0},{game_time_s:100,pause_duration_s:33}],players:[{account_id:6,hero_id:1,team:0,kills:1,deaths:3,assists:3,death_details:[{game_time_s:200,death_duration_s:20},{game_time_s:295,death_duration_s:15},{game_time_s:880,death_duration_s:60}],items:[{game_time_s:65,item_id:11},{game_time_s:300,item_id:11}]}]}};
  by("lMatchId").value="888888";await click("lMatchLoad");assert.equal(by("lMatchPauseRow").hidden,false);assert.match(by("lMatchPauseText").textContent,/1:40/);
  // Eigene Tode: Liste ohne den Tod am Spielende, Vorschau, Auswahl und Schnitt in Aufnahmezeit (Pause +33,5 s).
  const reihen=()=>[...by("lMatchDeathList").children];assert.equal(by("lMatchDeaths").hidden,false);assert.deepEqual(reihen().map(r=>r.querySelector("span").textContent),["3:20 · 20 s tot","4:55 · 15 s tot"]);
  assert.match(by("lMatchDeathCut").textContent,/^2 Tode rausschneiden \(25 s\)$/);
  by("lMatchClock").value="6:40";by("lMatchClock").onchange();await new Promise(r=>setTimeout(r,60));
  assert.ok(Math.abs(plans.at(-1).items.find(x=>x.time===333.5).until-341.52)<.001);assert.equal(plans.at(-1).items.find(x=>x.time===65).until,undefined); // Kauf im zweiten Tod
  tools.length=0;const sehen=reihen()[0].querySelector("button");sehen.click();await new Promise(r=>setTimeout(r,40));assert.deepEqual(tools,[["Play",{at:231.5}]]);assert.equal(sehen.textContent,"Stopp");
  sehen.click();await new Promise(r=>setTimeout(r,40));assert.deepEqual(tools[1],["Play",{stop:true}]);assert.equal(sehen.textContent,"Ansehen");
  // Pro Tod anpassen: eintippen oder Stelle vom Abspielkopf nehmen. Tod 1 liegt im Video bei 233,5 bis 253,5 s.
  const werte=i=>[...reihen()[i].querySelectorAll("input[type=text]")],rest=i=>reihen()[i].querySelector("output").textContent,knopf=(i,n)=>[...reihen()[i].querySelectorAll("button")].find(x=>x.textContent===["","Bis hier","Ab hier","Anpassen"][n]),warte=()=>new Promise(r=>setTimeout(r,60));
  assert.deepEqual(werte(0).map(x=>x.value),["3","2"]);assert.equal(rest(0),"15 s weg");
  // Anpassen ist zugeklappt, immer nur ein Tod ist offen; die Regler setzen dieselben Werte.
  const offen=()=>reihen().map(r=>!r.querySelector(".l-death-edit").hidden),regler=i=>[...reihen()[i].querySelectorAll("input[type=range]")];
  assert.deepEqual(offen(),[true,false]);knopf(1,3).onclick();assert.deepEqual(offen(),[false,true]);knopf(1,3).onclick();assert.deepEqual(offen(),[false,false]);
  {const [a,b]=regler(0);assert.deepEqual([a.value,b.value,a.max],["3","18","20"]);a.value="5";a.oninput();assert.equal(rest(0),"13 s weg");a.onchange();assert.equal(werte(0)[0].value,"5");
   b.value="16";b.oninput();b.onchange();assert.equal(werte(0)[1].value,"4");assert.equal(rest(0),"11 s weg");a.value="3";a.oninput();a.onchange();b.value="18";b.oninput();b.onchange();}
  tools.length=0;head=240;knopf(0,1).click();await warte();assert.deepEqual(tools,[["Play",{stop:true}]]);assert.equal(werte(0)[0].value,"6,5");assert.match(by("lMatchDeathCut").textContent,/\(22 s\)$/);
  head=249;knopf(0,2).click();await warte();assert.equal(werte(0)[1].value,"4,5");assert.equal(rest(0),"9 s weg");
  head=258;knopf(0,1).click();await warte();assert.match(by("status").textContent,/Abspielkopf steht nicht in diesem Tod/);assert.equal(werte(0)[0].value,"6,5");
  const tippe=(i,n,v)=>{const x=werte(i)[n];x.value=v;x.onchange();};
  tippe(0,0,"abc");assert.equal(werte(0)[0].value,"6,5");tippe(0,0,"-1");assert.equal(werte(0)[0].value,"6,5");
  tippe(0,0,"99");assert.equal(werte(0)[0].value,"20");assert.equal(rest(0),"bleibt drin");assert.match(by("lMatchDeathCut").textContent,/^1 Tod rausschneiden \(10 s\)$/);
  // Käufe richten sich nach dem eigenen Schnitt; die Werte bleiben beim erneuten Laden erhalten.
  tippe(1,1,"4,5");await warte();assert.ok(Math.abs(plans.at(-1).items.find(x=>x.time===333.5).until-339.02)<.001);
  await click("lMatchLoad");await warte();assert.deepEqual([werte(0).map(x=>x.value),werte(1).map(x=>x.value)],[["20","4,5"],["3","4,5"]]);
  tippe(0,0,"3");tippe(0,1,"2");tippe(1,1,"2");
  // „Bis hier“ hält zuerst an und liest dann; auch knapp neben dem berechneten Tod gilt der Abspielkopf.
  tools.length=0;head=233;knopf(0,1).click();await warte();assert.deepEqual(tools[0],["Play",{stop:true}]);assert.equal(werte(0)[0].value,"-0,5");assert.equal(rest(0),"18,5 s weg");tippe(0,0,"3");
  // Markierungen: zeigen, in Premiere ziehen, zurücklesen, löschen, wieder entfernen. Tod 2 liegt hier nicht im Video.
  tools.length=0;await click("lMatchDeathShow");await warte();
  assert.deepEqual(tools[0][1].set.map(m=>[m.at,m.base,m.from,m.to]),[[200,233.5,236.5,251.5]]);assert.match(by("lMatchDeathShow").textContent,/entfernen/);assert.equal(by("lMatchDeathMarks").hidden,false);
  marks=[{...marks[0],from:238.25,to:254}];by("lMatchDeaths").onmouseenter();await warte();assert.deepEqual(werte(0).map(x=>x.value),["4,8","-0,5"]);assert.equal(rest(0),"15,8 s weg");
  tippe(0,1,"2");await warte();assert.deepEqual([marks[0].from,marks[0].to],[238.25,251.5]);
  // Kleine Korrektur der Spieluhr lässt die Markierung stehen, eine große zeichnet neu.
  marks=[{...marks[0],base:marks[0].base-.5}];by("lMatchDeaths").onmouseenter();await warte();assert.equal(marks[0].from,238.25);
  marks=[{...marks[0],base:100,from:110,to:115}];by("lMatchDeaths").onmouseenter();await warte();assert.deepEqual([marks[0].base,marks[0].from],[233.5,238.25]);
  // Schnitt testen: 2 s davor, am Schnitt Sprung dahinter, zweiter Klick hält an.
  const probe=[...reihen()[0].querySelectorAll("button")].find(x=>x.textContent==="Schnitt testen");tools.length=0;head=236.25;probe.click();await warte();assert.equal(probe.textContent,"Stopp");
  head=238.3;await new Promise(r=>setTimeout(r,200));assert.deepEqual(tools.filter(x=>x[1].at!==undefined).map(x=>x[1].at),[236.25,251.5]);
  probe.click();await warte();assert.equal(probe.textContent,"Schnitt testen");assert.deepEqual(tools.at(-1),["Play",{stop:true}]);
  // In Premiere gelöscht = Häkchen weg; ohne jede Markierung bleibt die Auswahl.
  tippe(0,0,"3");await warte();const nur=marks;marks=[{...nur[0],at:999}];by("lMatchDeaths").onmouseenter();await warte();assert.equal(reihen()[0].querySelector("input").checked,false);
  {const b=reihen()[0].querySelector("input");b.checked=true;b.onchange();await warte();assert.equal(marks[0].at,200);}
  await click("lMatchDeathShow");await warte();assert.equal(marks.length,0);assert.match(by("lMatchDeathShow").textContent,/zeigen/);assert.equal(reihen()[0].querySelector("input").checked,true);
  head=3;by("lMatchClock").onchange();await warte();
  const haken=reihen()[0].querySelector("input");haken.checked=false;haken.onchange();assert.equal(rest(0),"bleibt drin");assert.match(by("lMatchDeathCut").textContent,/^1 Tod rausschneiden \(10 s\)$/);
  tools.length=0;await click("lMatchDeathCut");await new Promise(r=>setTimeout(r,40));assert.deepEqual(tools.find(x=>x[0]==="Cut")[1],{kind:"deaths",clock:433.5,pos:3,ranges:[[331.5,341.5]]});
  assert.match(by("status").textContent,/1 Tod herausgeschnitten.*Original ist unverändert/);
  plans.length=0;by("lMatchClock").value="5:00";by("lMatchClock").onchange();await new Promise(r=>setTimeout(r,60));
  assert.deepEqual([plans.at(-1).clock,plans.at(-1).items.map(x=>x.time)],[333.5,[65,333.5]]);
  assert.equal(by("lMatchCut").hidden,false);tools.length=0;await click("lMatchCut");await new Promise(r=>setTimeout(r,30));
  assert.deepEqual(tools[0],["Cut",{clock:333.5,pos:3,ranges:[[102,133]]}]);assert.match(by("status").textContent,/31 s Pause.*Original ist unverändert/);assert.equal(plans.at(-1).pos,2);
  by("lMatchPause").checked=false;by("lMatchPause").onchange();await new Promise(r=>setTimeout(r,60));assert.deepEqual([plans.at(-1).clock,plans.at(-1).items.map(x=>x.time)],[300,[65,300]]);
  by("lMatchPause").checked=true;by("lMatchPause").onchange();plans.length=0;by("lMatchClock").value="1:40";by("lMatchClock").onchange();await new Promise(r=>setTimeout(r,60));
  assert.equal(plans.length,0);assert.match(by("lMatchHint").textContent,/Pause/);
  // Ohne Häkchen auf der Pause eingetippt: Anhaken und Schneiden lehnen die Stelle ebenfalls ab.
  by("lMatchPause").checked=false;by("lMatchPause").onchange();by("lMatchClock").value="1:40";by("lMatchClock").onchange();await new Promise(r=>setTimeout(r,60));assert.equal(plans.at(-1).clock,100);
  tools.length=0;await click("lMatchCut");await new Promise(r=>setTimeout(r,30));assert.equal(tools.length,0);assert.match(by("status").textContent,/war eine Pause/);
  by("lMatchPause").checked=false;by("lMatchClock").onchange();await new Promise(r=>setTimeout(r,60));plans.length=0;
  by("lMatchPause").checked=true;by("lMatchPause").onchange();await new Promise(r=>setTimeout(r,60));assert.equal(plans.length,0);assert.match(by("lMatchHint").textContent,/war eine Pause/);
  // Aus dem Verlauf geöffnet gelten die Pausen weiter; alte Einträge ohne Zeiten werden neu geladen.
  py.length=0;await click("lMatchLoad");assert.equal(py.length,0);assert.equal(by("lMatchPauseRow").hidden,false);
  const hist=JSON.parse(w.localStorage.getItem("trippy.longform.matches.v1"));hist.find(m=>m.id==="888888").info.match_pauses=[{},{}];w.localStorage.setItem("trippy.longform.matches.v1",JSON.stringify(hist));
  await click("lMatchLoad");assert.equal(py.at(-1),"888888");by("lMatchClock").value="5:00";
  pyError="ModuleNotFoundError: No module named 'compression'";by("lMatchId").value="404404";await click("lMatchLoad");
  assert.match(by("lMatchAskText").textContent,/Python 3\.14/);pyError="";
  w.localStorage.setItem("trippy.longform.gamedata.v1",JSON.stringify(cache));by("lMatchId").value=typed;await click("lMatchLoad");by("lMatchPlayer").value="6";by("lMatchPlayer").onchange();await new Promise(r=>setTimeout(r,30));
  // Alle entfernen: erster Klick zählt nur, zweiter löscht.
  tools.length=0;await click("lItemClear");assert.equal(tools[0][1].count,true);assert.match(by("lItemClear").textContent,/Wirklich entfernen: 2 Items und 1 Sound/);
  await click("lItemClear");assert.equal(tools[1][1].count,false);assert.match(tools[1][1].cards,/Karten$/);assert.equal(by("lItemUndo").disabled,true);assert.equal(by("lItemClear").textContent,"Alle Items entfernen");
  // Umschalter: Vorschau und Position gehören zu beiden Wegen.
  const mode=m=>w.document.querySelector('[data-mode="'+m+'"]').click();
  mode("match");assert.equal(by("lModeOne").hidden,true);assert.equal(by("lItemInsert").hidden,true);assert.equal(by("lModeEnd").hidden,false);
  by("lMatchList").children[3].querySelector("button").click();assert.equal(by("lMatchList").children[3].querySelector("button").getAttribute("aria-pressed"),"true");
  mode("one");assert.equal(by("lModeMatch").hidden,true);assert.equal(by("lItemInsert").hidden,false);await new Promise(r=>setTimeout(r,30));
  // Karte: wird erzeugt, als Datei abgelegt, mittig gesetzt und bleibt im Bild.
  Object.defineProperty(w.Image.prototype,"src",{set(v){this.setAttribute("src",v);setTimeout(()=>this.onload&&this.onload(),0);},get(){return this.getAttribute("src");}});
  by("lItemView").value="card";by("lItemView").onchange();await new Promise(r=>setTimeout(r,80));
  w.document.querySelector('[data-spot="Mitte"]').click();jobs.length=0;await click("lItemInsert");await new Promise(r=>setTimeout(r,50));
  assert.match(jobs[0].file,/Karten.*upgrade_popgun-english-[0-9a-f]+\.png$/);assert.ok(fs.existsSync(jobs[0].file));
  assert.deepEqual([jobs[0].x,jobs[0].y,jobs[0].hold],[.5,.5,3]);assert.equal(urls.filter(u=>/language=/.test(u)).length,1);
  // Offline und Beschreibung unbekannt (z. B. altes Item): Icon statt Abbruch.
  offline=true;by("lSearch").value="close";by("lSearch").oninput();by("lGrid").firstChild.click();await new Promise(r=>setTimeout(r,50));jobs.length=0;await click("lItemInsert");await new Promise(r=>setTimeout(r,50));
  assert.match((jobs[0]||{}).file||by("status").textContent,/Close Quarters\.png$/);
  offline=false;by("lSearch").value="popg";by("lSearch").oninput();by("lGrid").firstChild.click();await new Promise(r=>setTimeout(r,80));
  // Like/Abo verteilen: drei Zeiten bei 10 Minuten, die letzte liegt schon da.
  jobs.length=0;await click("lLikeSpread");await new Promise(r=>setTimeout(r,60));assert.deepEqual(jobs.map(j=>[j.kind,Math.round(j.at)]),[["like",36]]);
  assert.match(by("status").textContent,/0:36.*1 war schon da/);await click("lItemInsert");await new Promise(r=>setTimeout(r,50));jobs.splice(0,1);
  // Eingefügte Items anpassen: Karte und Icon bekommen ihre eigene Breite, Position wie in der Vorschau.
  const cardFile=jobs[0].file,iconFile=path.join(base,"Items/Weapon/Popgun.png");
  await click("lMoveHere");assert.equal(moves.length,1);assert.equal(moves[0][1].here,true);assert.match(w.document.body.textContent,/Kein passendes Item am Abspielkopf/);
  found=[{clipNodeId:"k",file:cardFile},{clipNodeId:"i",file:iconFile}];moves.length=0;await click("lMoveAll");
  assert.equal(moves[0][1].here,false);assert.equal(moves[0][1].folders.length,2);assert.equal(moves[1][0],"Move");
  assert.deepEqual(moves[1][1].items.map(m=>[m.clipNodeId,m.x,m.y,+m.width.toFixed(6),m.naturalWidth]),[["k",.5,.5,0.224,1400],["i",.5,.5,.075,1400]]);
  assert.match(by("status").textContent,/2 Items angepasst.*1 übersprungen/);
  by("lStage").getBoundingClientRect=()=>({left:0,top:0,width:160,height:90});
  by("lStage").onpointerdown({clientX:159,clientY:46});by("lStage").onpointerup();jobs.length=0;await click("lItemInsert");await new Promise(r=>setTimeout(r,50));
  assert.equal(jobs[0].y,.5);near(jobs[0].x,.99-jobs[0].width/2);
  // Weihnachts-Items mit einem Klick ausblenden: in Assets und Longform, Match-Import behält die Icons.
  by("lSearch").value="";by("lSearch").oninput();assert.equal(by("lGrid").children.length,2);
  const season=()=>by("aEvents").querySelector("button");
  by("tabAssets").click();assert.match(season().textContent,/Weihnachts-Items entfernen \(1\)/);assert.equal(by("aGrid").children.length,2);
  season().click();assert.equal(by("aGrid").children.length,1);assert.match(season().textContent,/wieder zeigen/);
  assert.ok(fs.existsSync(path.join(base,"Items/Weapon/Popgun.png")));
  by("tabLongform").click();assert.equal(by("lGrid").children.length,1);assert.equal(by("lGrid").textContent,"Close Quarters");
  assert.equal(by("lMatchList").querySelector("input").disabled,false);
  by("tabAssets").click();season().click();by("tabLongform").click();assert.equal(by("lGrid").children.length,2);
  assert.equal(w.localStorage.getItem("trippy.longform.like.file"),own);
  // Ein Klick für Intro, Like/Abo und Outro, unabhängig vom Abspielkopf. Items sind nicht dabei.
  const create=async()=>{jobs.length=0;by("lVideoCreate").click();await new Promise(r=>setTimeout(r,900));return jobs.map(j=>[j.kind,Math.round(j.at)]);};
  laid=()=>({end:600,present:[],length:8});assert.deepEqual(await create(),[["intro",0],["like",36],["like",556],["outro",600]]);
  assert.match(by("status").textContent,/Intro eingefügt.*Like\/Abo eingefügt bei 0:36, 9:16.*Outro eingefügt bei 10:00/);assert.equal(by("lVideoUndo").textContent,"Zurück (4 Bausteine)");
  tools.length=0;await click("lVideoUndo");assert.equal(tools[0][0],"Remove");assert.equal(tools[0][1].clips.length,4);
  laid=j=>({end:600,present:j.skip?[36,556]:[0],length:8});assert.deepEqual(await create(),[]);assert.match(by("status").textContent,/Intro war schon da.*2 waren schon da.*Outro war schon da/);
  laid=()=>({end:600,present:[],length:8});broken="intro";by("lWithLike").checked=false;by("lWithLike").onchange();
  assert.deepEqual(await create(),[["intro",0],["outro",600]]);assert.match(by("status").textContent,/Intro fehlt: Im Intro liegt ein Schnitt.*Outro eingefügt/);assert.equal(w.localStorage.getItem("trippy.longform.WithLike"),"false");
});
test("Item-Karte: Werte, Vorzeichen, Einheiten und Hervorhebungen",()=>{
  const {parse}=require("../src/item-card");
  const m=parse({name:"Close Quarters",cost:800,item_slot_type:"weapon",properties:{
    A:{value:"20",prefix:"{s:sign}",postfix:"%",label:"Weapon Damage"},B:{value:"15m",postfix:"m",label:"Close Range"},
    C:{value:"-32",prefix:"{s:sign}",postfix:"%",label:"Move Speed"},D:{value:"0",label:"Leer"}},
    tooltip_sections:[{section_type:"passive",section_attributes:[{loc_string:'Deal\n <span class="highlight">Damage</span> <svg><path/></svg>&amp; more',important_properties:["A"],properties:["A","B","C","D","fehlt"]}]}]});
  const b=m.sections[0].blocks[0];
  assert.deepEqual(b.main,[{value:"+20%",label:"Weapon Damage",css:""}]);
  assert.deepEqual(b.more.map(x=>x.value),["15m","-32%"]);
  assert.equal(b.text.map(x=>x.t).join("").replace(/ +/g," "),"Deal Damage & more");
  assert.deepEqual(b.text.filter(x=>x.hi).map(x=>x.t),["Damage"]);
});
test("Introtext: ungültige gespeicherte Werte werden auf sichere Werte gesetzt",()=>{
  const {clean,DEFAULTS}=require("../src/intro-text");
  const s=clean({size:9999,stroke:"x",color:"rot",spacing:-5,title:"a".repeat(200)});
  assert.equal(s.size,200);assert.equal(s.stroke,0);assert.equal(s.color,DEFAULTS.color);assert.equal(s.spacing,0);assert.equal(s.title.length,60);
});
test("Eingefügte Items verschieben: nur eigene, am Abspielkopf oder alle, Handarbeit bleibt",()=>{
  const w=world(),dir="C:\\Studio\\Karten",f=n=>dir+"\\"+n+".png";w.game();
  for(const [name,at] of [["a",5],["b",10],["c",20]]){const r=w.run(item({file:f(name),at,sound:null}));assert.equal(r.ok,true,r.error);}
  assert.equal(w.run(item({file:"C:/fremd.png",at:30,sound:null})).ok,true);
  const [a,b,c,other]=w.seq.videoTracks[1].clips;
  P(c,"Scale").keys[2][1]=77; // von Hand geändert
  w.seq.pos=10.5;const ask=here=>w.host("longformItems",{folders:["c:/studio/karten"],here});
  let r=ask(true);assert.equal(r.ok,true,r.error);assert.deepEqual(r.value.items.map(i=>i.clipNodeId),[b.nodeId]);
  r=ask(false);assert.deepEqual(r.value.items.map(i=>i.clipNodeId),[a.nodeId,b.nodeId]);assert.equal(r.value.skipped,1);
  const move=(clip,o={})=>({clipNodeId:clip.nodeId,x:.84,y:.4,width:.15,naturalWidth:288,...o});
  r=w.host("longformMove",{items:[move(b)]});assert.equal(r.ok,true,r.error);assert.equal(r.value.moved,1);
  assert.deepEqual([...P(b,"Position").value],[.84,.4]);
  const k=P(b,"Scale").keys;near(k[0][1],80);near(k[1][1],110);near(k[2][1],100);near(b.start.seconds,10);
  near(P(a,"Position").value[0],300/1920);near(P(other,"Position").value[0],300/1920);
  assert.equal(ask(false).value.items.length,2); // bleibt danach wieder verschiebbar
  // Ein Clip fehlt inzwischen: nichts wird verändert.
  r=w.host("longformMove",{items:[move(a),move({nodeId:"weg"})]});assert.equal(r.ok,false);near(P(a,"Position").value[0],300/1920);
  // Fehler mitten im Ändern: alte Werte zurück.
  const old=P(b,"Position").setValue;let bad=true;P(b,"Position").setValue=function(v){if(bad){bad=false;return;}old.call(this,v);};
  r=w.host("longformMove",{items:[move(a),move(b,{x:.2})]});assert.equal(r.ok,false);near(P(a,"Position").value[0],300/1920);near(P(a,"Scale").keys[2][1],50);near(P(b,"Position").value[0],.84);
  w.seq.name="SHORT_x";assert.equal(ask(true).ok,false);
});
test("Intro-Verlauf: Text und Unschärfe werden stetig schwächer, Übergang ohne Sprung",()=>{
  for(const fps of [25,60]){
    const w=world({fps}),g=w.game();const r=w.run(intro({fade:10,hold:1.8}));assert.equal(r.ok,true,r.error);
    const copy=w.seq.videoTracks[1].clips[0],tag=w.seq.videoTracks[2].clips[0],total=tag.duration.seconds;
    for(const [c,name,first] of [[copy,"Blurriness",40],[tag,"Opacity",100]]){
      const keys=P(c,name).keys.filter(k=>name!=="Opacity"||k[0]>=.6);
      assert.equal(keys[0][1],first);near(keys.at(-1)[1],0);assert.ok(Math.abs(keys.at(-1)[0]-total)<.03);
      keys.forEach((k,i)=>{if(i)assert.ok(k[1]<=keys[i-1][1]+1e-9&&k[0]>keys[i-1][0]);});
      const start=keys.findIndex(k=>k[1]<first)-1;assert.ok(Math.abs(keys[start][0]-2.4)<.06,fps+" "+name);
    }
    near(P(copy,"Scale").keys.at(-1)[1],P(g,"Scale").value);
  }
  // Ganz langer Verlauf und sehr kurzes Intro bleiben gültig.
  for(const o of [{fade:.5},{fade:10,hold:.1},{fade:11}]){const w=world();w.game();const r=w.run(intro(o));assert.equal(r.ok,true,r.error);}
});
test("Originalkarte: Teileliste, Abklingzeit im Kopf, Zustände und Zeichnen ohne fehlende Symbole",()=>{
  const {parse}=require("../src/item-card"),{draw,files}=require("../src/item-original");
  const m=parse({name:"X",cost:3200,item_slot_type:"spirit",properties:{AbilityCooldown:{value:"30",postfix:"s",label:"Cooldown",css_class:"cooldown"},D:{value:"3",postfix:"s",label:"Duration",css_class:"duration"}},
    tooltip_sections:[{section_type:"active",section_attributes:[{loc_string:"Silence",properties:["AbilityCooldown","D"],important_properties_with_icon:[{name:"StatusEffectEMP",localized_name:"Silenced"}]}]}]});
  assert.equal(m.sections[0].cooldown,"30s");const b=m.sections[0].blocks[0];assert.deepEqual(b.more.map(x=>x.label),["Duration"]);assert.deepEqual(b.main.map(x=>[x.label,x.css]),[["Silenced","silenced"]]);
  assert.ok(files(m).includes("condition_silence.svg")&&files(m).includes("backer_spirit.png"));
  const texts=[],make=()=>{const ctx=new Proxy({},{get:(o,k)=>k==="measureText"?s=>({width:s.length*9}):k==="fillText"?s=>texts.push(s):o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});return {width:0,height:0,getContext:()=>ctx};};
  global.document={createElement:make};try{const c=make();draw(c,m,null,"german",{});assert.equal(c.width,960);assert.ok(c.height>300);}finally{delete global.document;}
  // Langes Einzelwort in drei Spalten: Schrift wird kleiner, bis es passt.
  let font=16,least=99;const small=()=>{const ctx=new Proxy({},{get:(o,k)=>k==="measureText"?s=>({width:s.length*font*.56}):k==="fillText"?s=>{if(s==="Bewegungsgeschwindigkeit")least=Math.min(least,s.length*font*.56);}:o[k]||(()=>{}),set:(o,k,v)=>{if(k==="font")font=Number(/([\d.]+)px/.exec(v)[1]);o[k]=v;return true;}});return {width:0,height:0,getContext:()=>ctx};};
  const wide=JSON.parse(JSON.stringify(m));wide.sections[0].blocks[0].main=[1,2,3].map(()=>({value:"5",label:"Bewegungsgeschwindigkeit",css:""}));wide.sections[0].blocks[0].more=[];
  global.document={createElement:small};try{draw(small(),wide,null,"german",{});}finally{delete global.document;}
  assert.ok(least<=(450-40-6)/3-12+.01,"Breite "+least);
  assert.ok(texts.includes("Aktiv")&&texts.includes("30s")&&texts.includes("3.200"));
});
test("Like/Abo-Automatik: Anfang und Ende immer, Mitte ab 15 Minuten, nichts doppelt",()=>{
  const {spread,missing,clock}=require("../src/longform-likes");
  for(const [min,count] of [[.7,1],[3,2],[8,2],[14.9,2],[15,3],[25,3],[45,3]]){
    const end=min*60,t=spread(end,8,0);assert.equal(t.length,count,min+" min");assert.ok(t[0]>=8&&t[0]<=45);
    if(count>1)assert.ok(end-t.at(-1)-8>=8&&end-t.at(-1)-8<=45.01);
    t.forEach((x,i)=>{if(i>1)near(x-t[i-1],t[1]-t[0]);});
  }
  near(spread(600,8,3)[1],300-4);assert.equal(spread(600,8,2).length,2);
  assert.throws(()=>spread(12,8,0),/zu kurz/);assert.throws(()=>spread(60,8,4),/zu kurz/);
  assert.deepEqual(missing([20,300,580],[25,900]),[300,580]);assert.equal(clock(305.4),"5:05");
  const w=world();w.game(0,600);clipOn(w.seq.videoTracks[0],w.media("C:\\M\\Like.mov",8),600,8);
  const r=w.host("longformInfo",{file:"c:/m/like.mov"});assert.equal(r.ok,true,r.error);assert.equal(r.value.end,600);assert.deepEqual(r.value.present,[600]);
});
test("Lokales Match: Steam-Datei wird gelesen, fremde und kaputte Dateien nicht",t=>{
  const cp=require("child_process"),exe=[["py.exe","-3"],["python.exe"]].find(c=>cp.spawnSync(c[0],[...c.slice(1),"-I","-c","0"]).status===0);
  if(!exe)return t.skip("Python fehlt");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"steamcache-")),run=(...a)=>cp.spawnSync(exe[0],[...exe.slice(1),"-I",...a],{encoding:"utf8"});t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const v=n=>{const o=[];while(n>127){o.push(n%128+128);n=Math.floor(n/128);}return Buffer.from([...o,n]);};
  const num=(f,n)=>Buffer.concat([v(f*8),v(n)]),sub=(f,b)=>Buffer.concat([v(f*8+2),v(b.length),b]);
  const player=Buffer.concat([num(1,5),num(12,2),num(6,1),num(8,3),num(9,4),num(10,300),sub(3,Buffer.concat([num(1,775),num(12,39)])),sub(4,Buffer.concat([num(1,65),num(2,3000000000)]))]);
  const body=id=>num(1,1).length&&Buffer.concat([num(1,1),sub(2,sub(2,Buffer.concat([num(1,2253),sub(4,player),num(6,id),sub(14,Buffer.concat([num(1,9),num(2,33)]))]))),num(3,id)]);
  const store=(name,url,data)=>{fs.mkdirSync(path.join(dir,"aa"),{recursive:true});fs.writeFileSync(path.join(dir,"raw"),data);const f=path.join(dir,"aa",name);
    const r=run("-c","import bz2,sys;open(sys.argv[2],'wb').write(sys.argv[3].encode()+b'\\0'+bz2.compress(open(sys.argv[1],'rb').read()))",path.join(dir,"raw"),f,url);assert.equal(r.status,0,r.stderr);};
  store("a","/1422450/777777_1.meta.bz2",body(777777));store("b","/1422450/888888_1.meta.bz2",body(777777));
  const script=path.join(panel,"longform/match_lokal.py"),read=id=>run(script,String(id),dir);
  assert.deepEqual(JSON.parse(read(777777).stdout),{match_info:{match_id:777777,duration_s:2253,players:[{account_id:5,hero_id:2,team:1,kills:3,deaths:4,assists:300,death_details:[{game_time_s:775,death_duration_s:39}],items:[{game_time_s:65,item_id:3000000000}]}],match_pauses:[{game_time_s:9,pause_duration_s:33}]}});
  assert.deepEqual(JSON.parse(read(77777).stdout),{missing:true});
  const bad=read(888888);assert.notEqual(bad.status,0);assert.match(bad.stderr,/nicht lesbar/);
});
test("Whoosh: Höhepunkt im Verlauf, kein Übersteuern, Ton sitzt versetzt im Intro",()=>{
  const {whoosh,shape,KINDS}=require("../src/whoosh"),{decode}=require("../src/wav");
  assert.equal(Object.keys(KINDS).length,4);const laut=[];
  for(const kind of Object.keys(KINDS))for(const fade of [.5,3,10]){
    const {rate,channels}=decode(whoosh(fade,kind)),s=shape(fade,kind);assert.equal(rate,48000);near(channels[0].length/rate,s.length);
    const step=4800,rms=[];for(let i=0;i+step<=channels[0].length;i+=step){let e=0;for(const c of channels)for(let k=0;k<step;k++)e+=c[i+k]**2;rms.push(Math.sqrt(e/step/2));}
    const top=rms.indexOf(Math.max(...rms))/10;assert.ok(Math.abs(top-s.peak)<Math.max(.45,s.length*.12),kind+" "+fade+": "+top+" / "+s.peak);
    assert.ok(channels[1].every(v=>Math.abs(v)<=.71));assert.ok(rms[0]<rms[Math.round(s.peak*10)-1]/20&&Math.abs(channels[0].at(-1))<.01);laut.push(Math.max(...rms));
  }
  assert.ok(Math.max(...laut)/Math.min(...laut)<1.6,"Varianten etwa gleich laut "+laut);
  assert.deepEqual(shape(3,"gibtsnicht"),shape(3,"soft"));
  const w=world();w.game();const r=w.run(intro({fade:3,sound:{file:"C:/Whoosh.wav",gain:-10,peak:2.4}}));assert.equal(r.ok,true,r.error);
  near(w.all().find(c=>c.name==="Whoosh.wav").start.seconds,1.5); // 0,6 + 1,8 + 3/2 − 2,4
  // Eigene MOV (2 s): Mitte des Verlaufs ab dem echten Ende gerechnet.
  const v=world();v.game();const q=v.run({...intro({fade:1,hold:30,sound:{file:"C:/Whoosh.wav",gain:-10,peak:.5}}),file:"C:/eigen.mov"});assert.equal(q.ok,true,q.error);
  near(v.all().find(c=>c.name==="Whoosh.wav").start.seconds,1);
});
test("Lautheit: Sinus nach BS.1770, Stille wird ausgeblendet",()=>{
  const {loudness,encode,decode}=require("../src/wav"),n=48000*3,sine=a=>Float32Array.from({length:n},(_,i)=>a*Math.sin(2*Math.PI*997*i/48000)),hush=new Float32Array(n);
  const read=(...c)=>decode(encode(c,48000)),is=(a,b)=>assert.ok(Math.abs(a-b)<.1,a+" ≠ "+b);
  is(loudness([read(sine(1),sine(1))]).lufs,0);is(loudness([read(sine(1),hush)]).lufs,-3.01);is(loudness([read(sine(.1),hush)]).lufs,-23.01);
  is(loudness([read(sine(.1),hush),read(hush,hush)]).lufs,-23.01);is(loudness([read(sine(.1),hush)]).peak,-20);assert.equal(loudness([read(hush,hush)]),null);
  assert.throws(()=>decode(new Uint8Array(60)),/keine WAV/);
});
test("Outro: volle Fläche, Mini-Pop, Texte aus den Short-Einstellungen",()=>{
  const w=world();w.game(0,60);const r=w.run({kind:"outro",file:"C:/L/Outro/Outro-1.tga",at:60,hold:4.25,x:.5,y:.5,width:1,naturalWidth:1920});assert.equal(r.ok,true,r.error);
  const c=w.seq.videoTracks[1].clips[0];near(c.start.seconds,60);near(c.end.seconds,65);near(P(c,"Scale").keys[0][1],92);near(P(c,"Scale").keys.at(-1)[1],100);near(P(c,"Opacity").keys.at(-1)[1],0);
  const i=w.host("longformInfo",{file:"C:/L/Outro/Outro-2.tga",prefix:"C:\\L\\Outro\\Outro-"});assert.equal(i.value.end,60);assert.deepEqual(i.value.present,[60]);
  const k=w.host("longformInfo",{file:"C:/like.mov",skip:"C:\\L\\Outro\\"});assert.equal(k.value.end,60);assert.deepEqual(k.value.present,[]);
  if(!global.window){global.window={cep_node:{require}};after(()=>{delete global.window;});}
  const model=require("../src/core/model"),{options}=require("../src/longform-outro"),{outroArt}=require("../src/core/outro"),s=Object.fromEntries(model.groups.Outro.map(f=>[f[0],f[2]]));
  const o=options(s);assert.equal(o.line,"LIVE ALMOST EVERY DAY");assert.deepEqual(o.logos,["YouTube","TikTok","Twitch"]);
  const a=outroArt(480,270,o),row=y=>{let n=0;for(let x=0;x<480;x++)if(a.bytes[18+(y*480+x)*4]>40)n++;return n;};assert.equal(a.bytes.length,18+480*270*4);
  assert.ok(row(5)===0&&row(264)===0,"Rand bleibt frei");assert.ok([...Array(270).keys()].some(y=>row(y)>50));
});
test("Musik: füllt das Video, wiederholt, blendet aus und lässt sich entfernen",()=>{
  const w=world({audio:3}),lvl=c=>P(c,"Level"),add=(o={})=>w.host("musicAdd",{files:["C:/a.mp3","C:/b.mp3"],db:-18,fade:3,repeat:true,...o});
  assert.match(add().error,/noch leer/);
  w.game(0,23);const voice=clipOn(w.seq.audioTracks[2],w.media("C:/m.mkv",200),0,23);
  let r=add();assert.equal(r.ok,true,r.error);assert.equal(r.value.label,"A2");
  const m=[...w.seq.audioTracks[1].clips];assert.deepEqual(m.map(c=>Math.round(c.start.seconds)),[0,5,10,15,20]);near(m.at(-1).end.seconds,23);assert.ok(m.every(c=>/^Musik · /.test(c.name)));
  near(lvl(m[0]).value,Math.pow(10,-33/20));near(lvl(m[4]).keys.at(-1)[1],0);assert.match(add().error,/schon Musik/);
  const info=w.host("musicInfo",{}).value;assert.equal(info.end,23);assert.deepEqual([info.tracks[0].from,Math.round(info.tracks[0].until)],[0,23]);assert.deepEqual([...info.tracks].map(t=>[t.index,t.music,Math.round(t.db)]),[[1,true,-18],[2,false,0]]);
  // Pegel: Keyframes wandern mit, zu viel Anhebung ändert nichts.
  r=w.host("musicLevels",{tracks:[{index:1,delta:-6},{index:2,delta:3}]});assert.equal(r.ok,true,r.error);
  assert.ok(Math.abs(15+20*Math.log10(lvl(m[4]).keys[0][1])+24)<.01);assert.equal(lvl(m[4]).keys.at(-1)[1],0);assert.ok(Math.abs(15+20*Math.log10(lvl(voice).value)-3)<.01);
  const before=lvl(m[0]).value;r=w.host("musicLevels",{tracks:[{index:1,delta:1},{index:2,delta:14}]});assert.match(r.error,/höchstens \+15 dB/);assert.equal(lvl(m[0]).value,before);
  const old=lvl(voice).setValue;let bad=true;lvl(voice).setValue=function(v){if(bad){bad=false;return;}old.call(this,v);};
  r=w.host("musicLevels",{tracks:[{index:1,delta:1},{index:2,delta:1}]});assert.match(r.error,/wie vorher/);assert.ok(Math.abs(lvl(m[0]).value-before)<1e-9);
  assert.equal(w.host("musicRemove",{}).value.removed,5);assert.equal(w.seq.audioTracks[1].clips.length,0);assert.equal(w.seq.audioTracks[2].clips.length,1);
  r=add({repeat:false});assert.equal(r.value.clips,2);assert.equal(r.value.until,10);
  // Kein Platz: neue Spur. Im Short bleiben A1 bis A6 frei.
  const full=world({audio:1});full.game(0,10);assert.equal(full.host("musicAdd",{files:["C:/a.mp3"],db:-18,fade:0,repeat:true}).value.label,"A2");
  const short=world({name:"SHORT_x",audio:3});short.game(0,10);assert.equal(short.host("musicAdd",{files:["C:/a.mp3"],db:-18,fade:0,repeat:true}).value.label,"A7");
});
test("Musik einblenden: nur der erste Clip, auch zusammen mit dem Ausblenden",()=>{
  const go=(len,o={})=>{const w=world({audio:2});w.game(0,len);const r=w.host("musicAdd",{files:["C:/a.mp3"],db:-18,fade:3,fadeIn:1,repeat:true,...o});assert.equal(r.ok,true,r.error);
    return {w,keys:[...w.seq.audioTracks[1].clips].map(c=>P(c,"Level").keys.map(k=>[+k[0].toFixed(2),+(k[1]/Math.pow(10,-33/20)).toFixed(2)]))};};
  assert.deepEqual(go(15).keys,[[[0,0],[1,1]],[],[[2.5,1],[5,0]]]);
  assert.deepEqual(go(5).keys,[[[0,0],[1,1],[2.5,1],[5,0]]]); // ein Clip: beide Blenden, je höchstens halb so lang wie der Clip
  const kurz=go(2).keys[0];assert.deepEqual([kurz[0],kurz.at(-1)],[[0,0],[2,0]]);assert.equal(Math.max(...kurz.map(k=>k[1])),1);
  assert.deepEqual(go(15,{fadeIn:0}).keys[0],[]);assert.deepEqual(go(15,{fadeIn:undefined}).keys[0],[]);
  assert.equal(Math.round(go(15).w.host("musicInfo",{}).value.tracks.at(-1).db),-18);
});
test("Messen: eigene Kopie, eine Spur hörbar, Original bleibt unberührt",()=>{
  for(const fail of [false,true]){
    const w=world({audio:3}),log=[];w.game(0,60);w.ctx.Folder.startup={fsName:"C:/P"};w.ctx.File=function(f){this.fsName=f;this.exists=true;this.length=9999;};
    w.seq.exportAsMediaDirect=()=>assert.fail("Original exportiert");w.project.openSequence=i=>{w.project.activeSequence=[...w.project.sequences].find(s=>s.sequenceID===i);};
    w.project.deleteSequence=s=>w.project.sequences.splice(w.project.sequences.indexOf(s),1);
    w.seq.clone=()=>{const c={name:"Kopie",sequenceID:"K",range:[],setInPoint(v){this.range[0]=v;},setOutPoint(v){this.range[1]=v;},audioTracks:list([0,1,2].map(()=>({clips:{numItems:1},m:0,setMute(v){this.m=v;}})),"numTracks"),
      exportAsMediaDirect(f,p,area){log.push([f.split("/").pop(),this.audioTracks.map(t=>t.m).join(""),this.range.join("-"),area]);return !fail;}};w.project.sequences.push(c);};
    const r=w.host("musicMeasure",{dir:"C:\\t",tracks:[0,2],ranges:[[[0,20],[30,50]],[[0,20],[30,50]]]});
    assert.equal(w.project.activeSequence,w.seq);assert.equal(w.project.sequences.length,1);
    if(fail){assert.match(r.error,/nicht messen.*unverändert/);continue;}
    assert.equal(r.ok,true,r.error);assert.deepEqual(log,[["A1-0.wav","011","0-20",1],["A1-1.wav","011","30-50",1],["A3-0.wav","110","0-20",1],["A3-1.wav","110","30-50",1]]);
    assert.deepEqual([...r.value.tracks].map(t=>t.index),[0,2]);
  }
});
test("Messen: Fehlertext, leere WAV, falscher Bereich und hängende Stummschaltung brechen ab",()=>{
  const go=({result=true,length=9999,shift=0,stuck=false,stay=false,start=0,empty=false})=>{
    const w=world({audio:3});w.game(0,60);w.ctx.Folder.startup={fsName:"C:/P"};w.ctx.File=function(f){this.fsName=f;this.exists=true;this.length=length;};
    w.seq.exportAsMediaDirect=()=>assert.fail("Original exportiert");
    w.project.openSequence=i=>{if(stay&&i==="S"&&w.project.activeSequence.sequenceID==="K")throw Error("bleibt");w.project.activeSequence=[...w.project.sequences].find(s=>s.sequenceID===i);};
    w.project.deleteSequence=s=>w.project.sequences.splice(w.project.sequences.indexOf(s),1);
    // Wie Premiere: In hinter Out wird abgelehnt.
    w.seq.clone=()=>w.project.sequences.push({name:"Kopie",sequenceID:"K",a:start,b:60,setInPoint(v){if(v<this.b)this.a=v+shift;},setOutPoint(v){if(v>this.a)this.b=v;},getInPointAsTime(){return new Time(this.a);},getOutPointAsTime(){return new Time(this.b);},
      audioTracks:list([0,1,2].map(i=>({clips:{numItems:empty&&i===1?0:1},m:0,setMute(v){if(!stuck&&!(empty&&i===1))this.m=v;},isMuted(){return !!this.m;}})),"numTracks"),exportAsMediaDirect:()=>result});
    return w.host("musicMeasure",{dir:"C:\\t",tracks:[0,2],ranges:[[[0,20],[30,50]],[[0,20],[30,50]]]});
  };
  for(const o of [{result:true},{result:0},{result:"No Error"},{start:55},{empty:true}]){const r=go(o);assert.equal(r.ok,true,JSON.stringify(o)+" "+r.error);}
  assert.match(go({result:"Error: disk"}).error,/nicht messen/);assert.match(go({length:44}).error,/nicht messen/);
  assert.match(go({shift:3}).error,/Messbereich/);assert.match(go({stuck:true}).error,/stumm schalten/);
  assert.match(go({stay:true}).error,/noch geöffnet/);
});
test("Keyframes: falscher Musikpegel und falsche Position fallen auf",()=>{
  const spoil=(w,name,bad)=>{for(const t of [...w.seq.videoTracks,...w.seq.audioTracks]){const put=t.overwriteClip;t.overwriteClip=function(...a){put.apply(this,a);for(const c of this.clips){const p=P(c,name);p.setValueAtKey=function(k){this.keys.at(-1)[1]=bad;};}};}};
  let w=world({audio:2});w.game(0,20);spoil(w,"Level",0);
  assert.match(w.host("musicAdd",{files:["C:/a.mp3"],db:-18,fade:3,repeat:true}).error,/Keyframes für Musik/);
  w=world({video:2});w.game();spoil(w,"Position",[.1,.1]);
  assert.match(w.run({kind:"like",file:"C:/like.png",at:5,hold:2.5,x:.5,y:.7,width:.18,naturalWidth:2172}).error,/Keyframes für Position/);assert.equal(w.all().length,1);
});
test("Automatik: Abstände, Spitzen und Grenzen",()=>{
  const {balance,guess,ranges}=require("../src/music-balance"),q={game:8,music:14},run=(...t)=>balance(t,q).map(x=>x.delta);
  const t=(role,lufs,peak=-20,db=0)=>({index:0,role,lufs,peak,db});
  assert.deepEqual(run(t("mic",-26),t("game",-20),t("music",-12)),[10,-4,-18]);
  assert.deepEqual(run(t("mic",-26,-5),t("game",-20),t("music",-12)),[2,-12,-26]); // Stimme durch Spitzen begrenzt, Rest rückt mit
  assert.deepEqual(run(t("mic",-40,-30,5)),[10]);assert.deepEqual(run(t("mix",-20),t("game",-24)),[0]);
  assert.deepEqual(run(t("mic",-65,0),t("music",0)),[-3,-79]); // extreme Pegel bleiben im erlaubten Bereich
  // Twitch-VOD: Das Video bleibt, wie es ist; nur die Musik richtet sich danach.
  assert.deepEqual(balance([{...t("vod",-22,-1),index:0},{...t("music",-12,-1,-18),index:3}],q),[{index:3,delta:-24}]);
  // Like/Abo-Sound: eigener Abstand zur Stimme oder zum VOD, Premiere erlaubt höchstens +15 dB.
  const fx={...q,sfx:14};assert.deepEqual(balance([t("mic",-26),t("sfx",-30.6,-13,6)],fx).map(x=>x.delta),[10,.6]);
  assert.deepEqual(balance([t("vod",-22),t("sfx",-30.6,-13,6)],fx).map(x=>x.delta),[-5.4]);
  assert.deepEqual(balance([t("mic",-26),t("sfx",-30.6,-13,6)],{...q,sfx:0}).map(x=>x.delta),[10,9]);
  assert.deepEqual(ranges(0,60),[[0,60]]);assert.deepEqual(ranges(0,1000)[0],[90,110]);assert.equal(ranges(0,2700).length,5);
  assert.ok(ranges(100,280).every(([a,b])=>a>=100&&b<=280)); // kurzer Song in langem Video
  const k=(index,file,music=false)=>({index,file,music});
  assert.deepEqual(guess({tracks:[k(0,"a"),k(1,"a"),k(2,"a"),k(3,"m",true)]}),{0:"game",1:"mix",2:"mic",3:"music"});
  assert.deepEqual(guess({tracks:[k(0,"a"),k(1,"b")]}),{});assert.deepEqual(guess({isShort:true,tracks:[k(0,"a"),k(1,"b")]}),{});
  // Eine Tonspur mit Video = VOD; Pop- und Like-Sounds daneben stören nicht. Gleiche Datei auf zwei Spuren ist kein VOD.
  assert.deepEqual(guess({tracks:[k(0,"C:/vod.mp4"),k(1,"C:/pop.wav"),k(2,"C:/Like.mov"),k(3,"m.mp3",true)]}),{0:"vod",3:"music"});
  assert.deepEqual(guess({tracks:[k(0,"C:/vod.mp4"),k(2,"C:\\Longform-Medien\\Like-Abo-Glocke.wav")]}),{0:"vod",2:"sfx"});
  assert.deepEqual(guess({tracks:[k(0,"C:/a.mkv"),k(1,"C:/a.mkv")]}),{});assert.deepEqual(guess({isShort:true,tracks:[k(0,"C:/a.mp4")]}),{});
  assert.deepEqual(guess({isShort:true,tracks:["Gameplay","Stimme","","","","Stream Mix"].map((stem,i)=>({...k(i,"a"),stem}))}),{0:"game",1:"mic",5:"mix"});
});
test("Musik mit krummer Länge: volle Clips bleiben ganz, nichts überlappt",()=>{
  const w=world({audio:2,fps:30000/1001});w.game(0,31);w.project.rootItem.findItemsMatchingMediaPath=f=>[w.media(f,7.013)];
  const r=w.host("musicAdd",{files:["C:/a.mp3"],db:-18,fade:2,repeat:true});assert.equal(r.ok,true,r.error);
  const m=[...w.seq.audioTracks[1].clips];assert.equal(m.length,5);near(m.at(-1).end.seconds,31);
  m.slice(0,-1).forEach((c,i)=>{near(c.duration.seconds,7.013);const gap=m[i+1].start.seconds-c.end.seconds;assert.ok(gap>-1e-3&&gap<.04,"Lücke "+gap);});
});
test("Dateidialog liefert C:/…, Premiere findet Medien nur unter C:\\…: Datei wird einmal importiert und eingefügt",()=>{
  const w=world({audio:2}),known={},imports=[];w.game(0,20);
  w.project.rootItem.findItemsMatchingMediaPath=f=>known[f]?[known[f]]:[];
  w.project.importFiles=([f])=>{imports.push(f);const win=f.replace(/\//g,"\\");known[win]=w.media(win,60);return true;};
  const job={files:["C:/Users/A/Downloads/jazz.mp3"],db:-18,fade:2,repeat:true};
  const r=w.host("musicAdd",job);assert.equal(r.ok,true,r.error);assert.equal(w.seq.audioTracks[1].clips.length,1);
  w.seq.audioTracks[1].clips.splice(0);
  const again=w.host("musicAdd",job);assert.equal(again.ok,true,again.error);assert.equal(imports.length,1);
});
test("Match: vorhandene Items trotz Ansichtswechsel und Stau erkannt, jeder Clip nur einmal",()=>{
  const w=world({video:2});w.game(0,200);w.seq.pos=0;
  const buys=[["upgrade_a",300],["upgrade_b",300],["upgrade_c",300],["upgrade_d",300],["upgrade_a",320]];
  const ask=(view)=>[...w.plan({clock:290,items:buys.map(([token,time])=>({time,token,icon:"C:/I/"+token+".png",file:view==="icon"?"C:/I/"+token+".png":"C:/K/"+token+"-german-ff.png"}))}).value.items].map(x=>x.present);
  assert.deepEqual(ask("card"),[false,false,false,false,false]);
  ["a","b","c","d"].forEach((x,i)=>assert.equal(w.run(item({at:10+i*3.5,hold:3,file:"C:/K/upgrade_"+x+"-english-12.png"})).ok,true));
  assert.deepEqual(ask("card"),[true,true,true,true,false]);assert.deepEqual(ask("icon"),[true,true,true,true,false]);
  assert.equal(w.run(item({at:30,hold:3,file:"C:/I/upgrade_a.png"})).ok,true);assert.deepEqual(ask("card"),[true,true,true,true,true]);
});
test("Pausen: Aufnahme läuft weiter, während die Spieluhr steht",()=>{
  const {pauses,real}=require("../src/longform-pauses");
  // Echtes Match: bei 6:58 dreimal Pause (64, 33, 12 s). Im Video gemessen: vorher 3,6 s Versatz, danach 114 bis 115 s.
  const raw=[[0],[64],[0],[33],[0],[12]].map(([d])=>({game_time_s:418,pause_duration_s:d})),p=pauses({match_pauses:raw});
  assert.deepEqual(p.map(x=>[x.at,x.length]),[[418,110.5]]);
  assert.equal(real(355,p),355);assert.equal(real(418,p),418);near(real(583,p),693.5);near(real(670,p)+3.6,784.1);
  assert.equal(real(583,[]),583);assert.deepEqual(pauses({}),[]);assert.equal(pauses({match_pauses:[{}]}),null); // alter Verlauf ohne Zeiten
  // Verschiedene Zeitpunkte bleiben getrennt.
  const two=pauses({match_pauses:[{game_time_s:800,pause_duration_s:7},{game_time_s:484,pause_duration_s:33}]});assert.deepEqual(two.map(x=>x.at),[484,800]);near(real(600,two),633.5);near(real(900,two),941);
});
test("Pause rausschneiden: nur die Kopie, alle Spuren synchron, Items landen danach richtig",()=>{
  const {pauses,real,cuts}=require("../src/longform-pauses"),p=pauses({match_pauses:[{game_time_s:418,pause_duration_s:64},{game_time_s:418,pause_duration_s:33},{game_time_s:418,pause_duration_s:12},{game_time_s:600,pause_duration_s:1}]});
  assert.deepEqual(cuts(p),[[420,527]]); // 1-s-Pause bleibt stehen
  const build=(o={})=>{
    const fps=o.fps||60,w=world({video:2,audio:2,fps}),fill=(q,x)=>{for(const t of [q.seq.videoTracks[0],q.seq.audioTracks[0]])clipOn(t,w.media("C:/match.mp4",4000),0,2590,59.62);clipOn(q.seq.videoTracks[1],w.media("C:/like.mov",8),45,8);clipOn(q.seq.videoTracks[1],w.media("C:/like.mov",8),1292,8);if(x)clipOn(...x(q));};fill(w,o.extra);
    w.project.openSequence=id=>{w.project.activeSequence=[...w.project.sequences].find(s=>s.sequenceID===id);};
    w.project.deleteSequence=s=>w.project.sequences.splice(w.project.sequences.indexOf(s),1);
    w.seq.clone=()=>{const k=world({video:2,audio:2,fps});fill(k,o.extra);if(o.format)k.seq.getSettings=w.seq.getSettings;k.seq.sequenceID="K";k.seq.setPlayerPosition=function(t){this.pos=Number(t)/TICKS;};w.project.sequences.push(k.seq);};
    // Schnittwerkzeug: teilt nur auf dieser Spur. linked: Bild entfernen oder verschieben nimmt den Ton mit.
    const qt=t=>({numItems:t.clips.length,getItemAt:()=>null,razor(tc){if(o.broken)return;const [h,m,s,f]=tc.split(/[:;]/).map(Number),at=(((h*60+m)*60+s)*60+f)/fps,c=t.clips.find(c=>c.start.seconds<at-.001&&c.end.seconds>at+.001);if(!c)return;const end=c.end.seconds;c.end=new Time(at);const r=clipOn(t,c.projectItem,at,end-at,c.inPoint.seconds+at-c.start.seconds);r.name=c.name;
      const sq=w.project.activeSequence;if(o.linked&&[...sq.videoTracks].includes(t)){const mate=()=>sq.audioTracks[0].clips.find(x=>Math.abs(x.start.seconds-r.start.seconds)<.001),move=r.move,remove=r.remove;
        r.move=function(d){const m=mate();move.call(this,d);if(m)m.move(d);};r.remove=function(){const m=mate();remove.call(this);if(m)m.remove();};}}});
    w.ctx.qe.project.getActiveSequence=()=>{const s=w.project.activeSequence;return {name:s.name,getVideoTrackAt:i=>qt(s.videoTracks[i]),getAudioTrackAt:i=>qt(s.audioTracks[i])};};
    return w;};
  const job={clock:355,pos:358.6,ranges:cuts(p)},l=build({linked:true}),lr=l.host("longformCut",job);assert.equal(lr.ok,true,lr.error);
  for(const t of [l.project.activeSequence.videoTracks[0],l.project.activeSequence.audioTracks[0]])assert.deepEqual([...t.clips].map(c=>[c.start.seconds.toFixed(1),c.end.seconds.toFixed(1)]),[["0.0","423.6"],["423.6","2483.0"]]);
  const w=build(),r=w.host("longformCut",job);assert.equal(r.ok,true,r.error);
  assert.equal(r.value.seqId,"K");near(r.value.removed,107);near(r.value.pos,358.6);assert.match(r.value.name,/ohne Pause/);
  assert.equal(w.seq.videoTracks[0].clips.length,1);near(w.seq.videoTracks[0].clips[0].end.seconds,2590); // Original
  const k=w.project.activeSequence;for(const t of [k.videoTracks[0],k.audioTracks[0]]){assert.equal(t.clips.length,2);near(t.clips[0].end.seconds,423.6);near(t.clips[1].start.seconds,423.6);near(t.clips[1].inPoint.seconds,59.62+530.6);near(t.clips[1].end.seconds,2483);}
  assert.deepEqual([...k.videoTracks[1].clips].map(c=>Math.round(c.start.seconds)),[45,1185]);
  // Item-Kauf nach der Pause (Spieluhr 9:43) liegt in der Kopie 107 s früher als im Original.
  const plan=id=>{w.ctx.job=JSON.stringify({clock:355,pos:358.6,items:[{time:real(355,p)},{time:real(583,p)}]});return JSON.parse(vm.runInContext('TrippyStudioCEP.longformPlan("P","'+id+'",JSON.parse(job))',w.ctx)).value.items.map(x=>x.at);};
  const cut=plan("K");near(cut[0],358.6);near(cut[1],583+110.5+3.6-107);
  w.ctx.job=JSON.stringify(job);assert.match(JSON.parse(vm.runInContext('TrippyStudioCEP.longformCut("P","K",JSON.parse(job))',w.ctx)).error,/schon herausgeschnitten/);
  // Live am 26.12.: Premiere formatiert die Zeit einer 60er-Sequenz mit 30 Bildern (00:17:42:17 statt 00:08:51:17).
  const two=n=>String(n).padStart(2,"0");Time.prototype.getFormatted=function(){const n=Math.floor(this.seconds*60),s=Math.floor(n/30);return "00:"+two(Math.floor(s/60))+":"+two(s%60)+":"+two(n%30);};
  try{const x=build();x.seq.getSettings=()=>({videoFrameWidth:1920,videoFrameHeight:1080,videoFrameRate:{},videoDisplayFormat:1});const clone=x.seq.clone;x.seq.clone=()=>{clone();x.project.sequences.at(-1).getSettings=x.seq.getSettings;};
    const y=x.host("longformCut",job);assert.equal(y.ok,true,y.error);near(x.project.activeSequence.videoTracks[0].clips[1].start.seconds,423.6);}finally{delete Time.prototype.getFormatted;}
  // 59,94 fps ohne Drop-Frame: Der Zeitcode zählt jedes Bild, ein Drop-Frame-Code läge hier fast eine halbe Sekunde daneben.
  {const o={fps:60000/1001,format:true},x=build(o);x.seq.getSettings=()=>({videoFrameWidth:1920,videoFrameHeight:1080,videoDisplayFormat:107});
    const y=x.host("longformCut",job);assert.equal(y.ok,true,y.error);near(x.project.activeSequence.videoTracks[0].clips[1].start.seconds,423.6);}
  // Bezugsstelle mitten in der Pause: nicht schneiden.
  {const x=build(),y=x.host("longformCut",{clock:460,pos:463.6,ranges:job.ranges});assert.match(y.error||"",/in der Pause/);assert.equal(x.project.sequences.length,1);}
  // Rückweg zum Original scheitert: deutlich vor der offenen Kopie warnen.
  {const x=build({broken:true}),open=x.project.openSequence;x.project.openSequence=id=>{if(id==="S")throw Error("bleibt");open(id);};
    const y=x.host("longformCut",job);assert.match(y.error,/ohne Pause.*noch geöffnet/);}
  // Fremdes in der Pause oder misslungener Schnitt: Original aktiv, keine Kopie übrig.
  for(const [o,re] of [[{extra:q=>[q.seq.videoTracks[1],w.media("C:/item.png",5),450,3]},/V2 noch „item\.png“/],[{extra:q=>[q.seq.audioTracks[1],{...w.media("C:/x.mp3",900),name:"Musik · x"},0,900]},/Musik erst nach/],[{broken:true},/nicht schneiden.*Original ist unverändert/]]){
    const x=build(o),y=x.host("longformCut",job);assert.equal(y.ok,false);assert.match(y.error,re);assert.equal(x.project.activeSequence,x.seq);assert.equal(x.project.sequences.length,1);assert.equal(x.seq.videoTracks[0].clips.length,1);}
});
test("Tode: Bereiche, Käufe im Tod und Schnitt mehrerer Stellen",()=>{
  const {deaths,span,rescue,complete}=require("../src/longform-deaths"),id=t=>t;
  const list=deaths({death_details:[{game_time_s:300,death_duration_s:20},{game_time_s:100,death_duration_s:39},{game_time_s:580,death_duration_s:60},{}]},600);
  assert.deepEqual(list,[{at:100,until:139},{at:300,until:320}]);assert.deepEqual(span(list[0],id),[103,137]);assert.equal(span({at:1,until:6},id),null);
  near(rescue(120,list,id),137.02);assert.equal(rescue(101,list,id),undefined);assert.equal(rescue(138,list,id),undefined);assert.deepEqual(deaths(undefined,600),[]);
  assert.equal(complete({players:[{deaths:2}]}),false);assert.equal(complete({players:[{deaths:0},{deaths:1,death_details:[]}]}),true);
  // Eigene Werte pro Tod: 0 ist erlaubt, unter 1 s Rest bleibt der Tod ganz drin.
  assert.deepEqual(deaths({death_details:[{game_time_s:100,death_duration_s:39,before:0,after:7.5}]},600),[{at:100,until:139,before:0,after:7.5}]);
  assert.deepEqual(span({at:100,until:139,before:0,after:7.5},id),[100,131.5]);assert.equal(span({at:100,until:139,before:30,after:8.5},id),null);
  near(rescue(100.5,[{at:100,until:139,before:0,after:0}],id),139.02);
  // Zwei Tode in einem Durchgang: 34 s und 15 s weg, Ton bleibt synchron, Bezugsstelle dahinter rückt mit.
  const w=world({video:2,audio:2,fps:60}),fill=q=>{for(const t of [q.seq.videoTracks[0],q.seq.audioTracks[0]])clipOn(t,w.media("C:/vod.mp4",700),0,600,10);};fill(w);
  w.project.openSequence=i=>{w.project.activeSequence=[...w.project.sequences].find(s=>s.sequenceID===i);};
  w.seq.clone=()=>{const k=world({video:2,audio:2,fps:60});fill(k);k.seq.sequenceID="K";k.seq.setPlayerPosition=function(t){this.pos=Number(t)/TICKS;};w.project.sequences.push(k.seq);};
  const qt=t=>({razor(tc){const [h,m,s,f]=tc.split(":").map(Number),at=h*3600+m*60+s+f/60,c=t.clips.find(c=>c.start.seconds<at-.001&&c.end.seconds>at+.001);if(!c)return;const end=c.end.seconds;c.end=new Time(at);clipOn(t,c.projectItem,at,end-at,c.inPoint.seconds+at-c.start.seconds);}});
  w.ctx.qe.project.getActiveSequence=()=>{const s=w.project.activeSequence;return {name:s.name,getVideoTrackAt:i=>qt(s.videoTracks[i]),getAudioTrackAt:i=>qt(s.audioTracks[i])};};
  const r=w.host("longformCut",{kind:"deaths",clock:400,pos:405,ranges:list.map(d=>span(d,id))});assert.equal(r.ok,true,r.error);
  assert.equal(r.value.count,2);near(r.value.removed,49);near(r.value.pos,356);assert.match(r.value.name,/ohne Tode$/);assert.equal(w.seq.videoTracks[0].clips.length,1);
  const k=w.project.activeSequence;for(const t of [k.videoTracks[0],k.audioTracks[0]])assert.deepEqual([...t.clips].map(c=>[Math.round(c.start.seconds),Math.round(c.end.seconds),Math.round(c.inPoint.seconds)]),[[0,108,10],[108,274,152],[274,551,333]]);
  // Kauf bei 120 liegt im Schnitt: mit Ersatzstelle direkt dahinter, ohne sie nicht im Video.
  w.ctx.job=JSON.stringify({clock:400,pos:r.value.pos,items:[{time:120,until:rescue(120,list,id)},{time:120},{time:50}]});
  const at=JSON.parse(vm.runInContext('TrippyStudioCEP.longformPlan("P","K",JSON.parse(job))',w.ctx)).value.items.map(x=>x.at);near(at[0],108.02);assert.equal(at[1],null);near(at[2],55);
  w.ctx.job=JSON.stringify({kind:"deaths",clock:400,pos:r.value.pos,ranges:[[103,137]]});assert.match(JSON.parse(vm.runInContext('TrippyStudioCEP.longformCut("P","K",JSON.parse(job))',w.ctx)).error,/keiner der gewählten Tode/);
  // Vorschau: springt hin und spielt ab, ohne QE nur springen.
  const log=[];w.project.activeSequence=w.seq;w.seq.setPlayerPosition=t=>log.push(Number(t)/TICKS);w.ctx.qe.stopPlayback=()=>log.push("stop");w.ctx.qe.startPlayback=()=>log.push("play");
  assert.equal(w.host("longformPlay",{at:105}).value.playing,true);assert.deepEqual(log,["stop",105,"play"]);assert.equal(w.host("longformPlay",{stop:true}).value.playing,false);assert.equal(log.length,4);
  delete w.ctx.qe.startPlayback;assert.equal(w.host("longformPlay",{at:105}).value.playing,false);
});
test("Plan meldet Items dieses Matches, die an anderer Stelle liegen",()=>{
  const w=world({video:2});w.game(0,300);w.seq.pos=0;
  const ask=time=>w.plan({clock:0,items:[{time,token:"upgrade_a",icon:"C:/I/A.png",file:"C:/K/upgrade_a-german-1.png"}]}).value;
  assert.equal(ask(20).misplaced,0);assert.equal(w.run(item({at:20,file:"C:/K/upgrade_a-english-1.png"})).ok,true);
  assert.equal(ask(20).misplaced,0);assert.equal(ask(20).items[0].present,true);
  assert.equal(ask(130).items[0].present,false);assert.equal(ask(130).misplaced,1);
});
test("Nur 16:9: Plan, Info und Anpassen lehnen ab, ohne etwas zu importieren",()=>{
  const w=world({w:1440});w.game();w.project.rootItem.findItemsMatchingMediaPath=()=>assert.fail("importiert");
  for(const r of [w.plan({clock:0,items:[]}),w.host("longformInfo",{file:"C:/like.mov"}),w.host("longformMove",{items:[]}),w.host("longformItems",{folders:[]})])assert.match(r.error,/16:9-Sequenz\. Aktuell 1440/);
  const leer=world();leer.project.rootItem.findItemsMatchingMediaPath=()=>assert.fail("importiert");assert.equal(leer.host("longformInfo",{file:"C:/like.mov"}).value.end,0);
});
test("Neue Importe landen im Ordner, vorhandene bleiben liegen",()=>{
  for(const known of [false,true]){
    const w=world(),moved=[],seen={};w.game();w.project.importFiles=f=>{seen[f[0]]=true;return true;};
    w.project.rootItem.findItemsMatchingMediaPath=f=>known||seen[f]?[{...w.media(f,/wav/.test(f)?.3:5),moveBin(){moved.push(this.name);}}]:[];
    const r=w.run(item());assert.equal(r.ok,true,r.error);assert.deepEqual(moved,known?[]:["item.png","pop.wav"]);
  }
});
test("Panel: Musik-Tab fügt ein, misst, stellt ein und nimmt zurück",async t=>{
  const {JSDOM}=require("jsdom"),{encode}=require("../src/wav"),home=fs.mkdtempSync(path.join(os.tmpdir(),"musik-")),song=path.join(home,"Lied.mp3");fs.writeFileSync(song,"x");
  const dom=new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{url:"https://panel.invalid",runScripts:"outside-only"}),w=dom.window,by=id=>w.document.getElementById(id);
  t.after(()=>{w.close();fs.rmSync(home,{recursive:true,force:true});});
  const db={0:0,1:0,2:0},calls=[];let music=false,dir="",vod=false,quiet=false;
  w.cep_node={require:x=>x==="os"?{...os,homedir:()=>home,tmpdir:()=>home}:require(x)};w.cep={fs:{showOpenDialog:()=>({err:0,data:[song,path.join(home,"bild.png")]})}};
  w.__adobe_cep__={getSystemPath:()=>"",evalScript(code,cb){
    const m=/TrippyStudioCEP\.(\w+)\((.*)\)$/s.exec(code),args=JSON.parse("["+m[2]+"]"),job=args[2],ok=value=>cb(JSON.stringify({ok:true,value}));if(m[1]!=="playhead")calls.push([m[1],job]);
    if(m[1]==="musicInfo"&&vod)return ok({name:"V",isShort:false,end:300,tracks:[["C:/vod.mp4",300],["C:/pop.wav",20]].map(([file,until],index)=>({index,clips:1,name:"V",file,from:0,until,muted:false,locked:false,music:false,db:db[index],uneven:false})).concat(music?[{index:3,clips:1,name:"Musik · Lied",file:song,from:0,until:300,muted:false,locked:false,music:true,db:db[3],uneven:false}]:[])});
    if(m[1]==="musicInfo")return ok({name:"M",isShort:false,end:300,tracks:[0,1,2].map(index=>({index,clips:1,name:"R",file:"C:/r.mkv",from:0,until:300,muted:index===1,locked:false,music:false,db:db[index],uneven:false})).concat(music?[{index:3,clips:2,name:"Musik · Lied",file:song,from:0,until:180,muted:false,locked:false,music:true,db:db[3],uneven:false}]:[])});
    if(m[1]==="musicAdd"){assert.equal(job.fadeIn,1);assert.equal(job.fade,3);music=true;db[3]=job.db;return ok({index:3,label:"A4",clips:2,until:300,end:300});}
    if(m[1]==="musicLevels"){for(const x of job.tracks)db[x.index]+=x.delta;return ok({changed:1});}
    if(m[1]==="musicMeasure"){dir=job.dir;const amp={0:quiet?0:.1,2:.05,3:.02};return ok({note:"",tracks:job.tracks.map(index=>({index,files:job.ranges[job.tracks.indexOf(index)].slice(0,2).map((r,k)=>{const f=path.join(dir,index+"-"+k+".wav"),d=Float32Array.from({length:48000},(_,i)=>amp[index]*Math.sin(2*Math.PI*997*i/48000));fs.writeFileSync(f,encode([d,d],48000));return f;})}))});}
    ok({projectId:"P",seqId:"S",seqName:"M",isShort:false,playhead:0});}};
  w.HTMLCanvasElement.prototype.getContext=()=>null;w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  const click=async id=>{by(id).click();await new Promise(r=>setTimeout(r,250));},said=()=>by("status").textContent;
  by("tabMusic").click();assert.equal(by("music").hidden,false);assert.equal(by("uInsert").disabled,true);
  await click("uPick");assert.equal(by("uFiles").children.length,1);await click("uInsert");
  assert.match(said(),/Musik liegt auf A4.*Mikrofon.*Musik/);assert.equal(dir!==""&&fs.existsSync(dir),false,"Messdateien aufgeräumt");
  assert.deepEqual(calls.find(c=>c[0]==="musicMeasure")[1].tracks,[0,2,3]); // stummer Stream Mix wird nicht gemessen
  // Sinus 0,1/0,05/0,02 stereo = -20/-26/-34 LUFS, Ziele -16/-24/-30
  const is=(i,v)=>assert.ok(Math.abs(db[i]-v)<=.15,"A"+(i+1)+" "+db[i]+" ≠ "+v);is(2,10);is(0,-4);is(3,-14);is(1,0);
  const slider=by("uTracks").querySelectorAll("input")[0];slider.value=-9;slider.onchange();await new Promise(r=>setTimeout(r,60));is(0,-9);assert.match(said(),/A1 steht auf -9,0 dB/);
  assert.ok(calls.find(c=>c[0]==="musicMeasure")[1].ranges[2].every(r=>r[1]<=180)); // Musik nur dort messen, wo sie liegt
  await click("uUndo");is(2,0);is(3,-18);is(0,-9);assert.equal(by("uUndo").disabled,true);
  assert.equal(by("uGameRow").hidden,false);assert.match(by("uMusicLabel").textContent,/Stimme/);
  // Twitch-VOD mit einer Tonspur: kein Game-Regler, nur die Musik wird eingestellt (VOD -20, Ziel -34, Musik misst -34).
  vod=true;music=false;db[0]=0;calls.length=0;await click("uBalance");assert.match(said(),/Zuerst Musik einfügen/);assert.equal(calls.some(c=>c[0]==="musicMeasure"),false);
  await click("uInsert");assert.deepEqual(calls.find(c=>c[0]==="musicMeasure")[1].tracks,[0,3]);is(0,0);is(3,-18);
  assert.equal(by("uGameRow").hidden,true);assert.match(by("uMusicLabel").textContent,/Video/);assert.match(by("uHint").textContent,/A1.*Twitch-VOD/);
  const vorher=db[3];by("uMusic").value=20;by("uMusic").onchange();await click("uBalance");is(0,0);is(3,vorher-6);assert.match(said(),/Eingestellt: Musik -6,\d dB\./);
  const stand=db[3];quiet=true;await click("uBalance");assert.match(said(),/VOD-Spur.*kein Ton/);assert.equal(db[3],stand);
});
test("Panel: Like/Abo-Sound im Mischpult auswählen, einstellen und mit der Automatik abstimmen",async t=>{
  const {JSDOM}=require("jsdom"),{encode}=require("../src/wav"),home=fs.mkdtempSync(path.join(os.tmpdir(),"glocke-")),bell=path.join(home,"Like-Abo-Glocke.wav"),short=path.join(home,"pop.wav");
  const wav=(amp,n)=>{const d=Float32Array.from({length:n},(_,i)=>amp*Math.sin(2*Math.PI*997*i/48000));return encode([d,d],48000);};
  fs.writeFileSync(bell,wav(.01,96000));fs.writeFileSync(short,wav(.1,4800)); // -40 LUFS; Pop zu kurz zum Messen
  const dom=new JSDOM(fs.readFileSync(path.join(panel,"index.html"),"utf8"),{url:"https://panel.invalid",runScripts:"outside-only"}),w=dom.window,by=id=>w.document.getElementById(id);
  t.after(()=>{w.close();fs.rmSync(home,{recursive:true,force:true});});
  const db=[0,0,6,-6],files=["C:/match.mp4","C:/match.mp4",bell,short],calls=[];
  w.cep_node={require:x=>x==="os"?{...os,homedir:()=>home,tmpdir:()=>home}:require(x)};
  w.__adobe_cep__={getSystemPath:()=>"",evalScript(code,cb){
    const m=/TrippyStudioCEP\.(\w+)\((.*)\)$/s.exec(code),job=JSON.parse("["+m[2]+"]")[2],ok=value=>cb(JSON.stringify({ok:true,value}));if(m[1]!=="playhead")calls.push([m[1],job]);
    if(m[1]==="musicInfo")return ok({name:"M",isShort:false,end:300,tracks:files.map((file,index)=>({index,clips:1,name:"R",file,from:0,until:index>1?20:300,muted:false,locked:false,music:false,db:db[index],uneven:false}))});
    if(m[1]==="musicLevels"){for(const x of job.tracks)db[x.index]+=x.delta;return ok({changed:1});}
    if(m[1]==="musicMeasure")return ok({note:"",tracks:job.tracks.map(index=>{const f=path.join(job.dir,index+".wav");fs.writeFileSync(f,wav(index?.05:.1,48000));return {index,files:[f]};})});
    ok({projectId:"P",seqId:"S",seqName:"M",isShort:false,playhead:0});}};
  // Vor diesem Update gespeichert: A3 stand mangels Auswahl auf „Sonstiges“.
  w.localStorage.setItem("trippy.music.roles.S",JSON.stringify({0:"game",1:"mic",2:"",3:""}));
  w.HTMLCanvasElement.prototype.getContext=()=>null;w.eval(fs.readFileSync(path.join(panel,"panel.js"),"utf8"));
  const click=async id=>{by(id).click();await new Promise(r=>setTimeout(r,250));},said=()=>by("status").textContent,role=i=>by("uTracks").querySelectorAll("select")[i],is=(i,v)=>assert.ok(Math.abs(db[i]-v)<=.15,"A"+(i+1)+" "+db[i]+" ≠ "+v);
  by("tabMusic").click();assert.equal(by("uSfxRow").hidden,true);await click("uLoad");
  assert.equal(role(2).value,"sfx");assert.equal(role(2).selectedOptions[0].textContent,"Soundeffekt");assert.equal(role(3).value,"");assert.equal(by("uSfxRow").hidden,false);
  const slider=by("uTracks").querySelectorAll("input")[2];assert.equal(slider.disabled,false);slider.value=3;slider.onchange();await new Promise(r=>setTimeout(r,60));is(2,3);
  // Ziel -16 - 14 = -30 LUFS, die Datei hat -40: +10 dB. Premiere misst nur Stimme und Game.
  await click("uBalance");assert.deepEqual(calls.find(c=>c[0]==="musicMeasure")[1].tracks,[0,1]);is(2,10);is(1,10);is(0,-4);is(3,-6);assert.match(said(),/Soundeffekt \+7,0 dB/);
  await click("uUndo");is(2,3);is(1,0);
  by("uSfx").value=20;by("uSfx").onchange();await click("uBalance");is(2,4);
  // Kurzer Ton lässt sich nicht messen: bleibt stehen, Hinweis statt Abbruch.
  role(3).value="sfx";role(3).onchange();await click("uBalance");is(3,-6);assert.match(said(),/A4.*von Hand/);
  // Bewusst „Sonstiges“ gewählt: bleibt nach dem Laden so.
  role(2).value="";role(2).onchange();role(3).value="";role(3).onchange();assert.equal(by("uSfxRow").hidden,true);await click("uLoad");assert.equal(role(2).value,"");
});
test("Zurück, alle Items entfernen und Nachzählen treffen nur eigene Clips",()=>{
  const w=world({audio:2}),card=n=>"C:\\S\\Karten\\"+n+".png";w.game(0,100);w.project.openSequence=()=>{};w.seq.setPlayerPosition=function(t){this.pos=Number(t)/TICKS;};
  const a=w.run(item({at:10,file:card("a")})),b=w.run(item({at:20,file:"C:/Icons/Weapon/b.png"})),c=w.run(item({at:30,file:card("c")}));
  for(const r of [a,b,c]){assert.equal(r.ok,true,r.error);assert.equal(r.value.clips.length,2);}
  const icon=clipOn(w.seq.videoTracks[1],w.media("C:/Icons/Weapon/hand.png",5),40,2),other=clipOn(w.seq.audioTracks[1],w.media("C:/anderer.wav",1),50,1);
  let r=w.host("longformShow",{at:10.6,clips:[...a.value.clips,...c.value.clips]});assert.equal(r.value.found,4);near(w.seq.pos,10.6);
  r=w.host("longformRemove",{clips:c.value.clips});assert.deepEqual({...r.value},{removed:2,missing:0});
  r=w.host("longformRemove",{clips:c.value.clips});assert.deepEqual({...r.value},{removed:0,missing:2});
  assert.equal(w.host("longformRemove",{clips:[{id:icon.nodeId,name:"anders.png"}]}).value.removed,0);
  const job={cards:"C:/S/Karten",icons:"C:/Icons",pop:"C:\\pop.wav"},before=w.all().length;
  w.seq.audioTracks[1].locked=true;assert.match(w.host("longformClear",job).error,/A2 ist gesperrt/);assert.equal(w.all().length,before);w.seq.audioTracks[1].locked=false;
  // Bild von Hand gelöscht: der übrig gebliebene Sound geht mit weg.
  w.seq.videoTracks[1].clips.find(x=>x.name==="a.png").remove();
  assert.deepEqual({...w.host("longformClear",{...job,count:true}).value},{images:1,sounds:2});assert.equal(w.all().length,before-1);
  assert.equal(w.host("longformClear",job).ok,true);const rest=w.all();assert.equal(rest.length,3);assert.ok(rest.includes(icon)&&rest.includes(other));
});
test("Spieluhr: gilt für die festgehaltene Stelle, nicht für den späteren Abspielkopf",()=>{
  const w=world();w.game(0,100,60);w.seq.pos=80;const items=[{time:45,file:""}];
  near(w.plan({clock:40,pos:10,items}).value.items[0].at,15);near(w.plan({clock:40,items}).value.items[0].at,85);
  near(w.plan({clock:40,pos:0,items}).value.items[0].at,5);
});
test("Item „Reinfliegen + Puls“: vom näheren Rand rein, ruhig stehen, atmen, wieder raus",()=>{
  for(const fps of [24,30000/1001,60])for(const [x,side] of [[.16,-1],[.5,1],[.84,1]])for(const hold of [.1,1.4,5]){
    const w=world({fps});w.game();const r=w.run(item({anim:"fly",x,hold,width:.224,naturalWidth:760}));assert.equal(r.ok,true,r.error);
    const c=w.seq.videoTracks[1].clips[0],len=c.duration.seconds,tag=[fps,x,hold].join(" ");
    assert.ok(Math.abs(len-(hold+.7))<=1/fps,tag);
    const pos=P(c,"Position").keys,sc=P(c,"Scale").keys,size=.224*1920/760*100;
    for(const keys of [pos,sc])keys.forEach((k,i)=>{const f=k[0]*fps;assert.ok(Math.abs(f-Math.round(f))<1e-6,tag);if(i)assert.ok(k[0]>keys[i-1][0],tag);assert.ok(k[0]<len,tag);});
    // Anfang und letztes sichtbares Bild liegen ganz außerhalb, auf derselben Seite.
    for(const [p,s] of [[pos[0],sc[0]],[pos.at(-1),sc.at(-1)]]){const half=s[1]/size*.224/2;assert.ok(side<0?p[1][0]+half<0:p[1][0]-half>1,tag);}
    near(pos.at(-1)[0],len-1/fps,tag);
    const at=(keys,t)=>{const i=keys.findIndex(k=>k[0]>=t-1e-9);if(i<=0)return keys[0][1];const [a,b]=[keys[i-1],keys[i]],q=(t-a[0])/(b[0]-a[0]);return [].concat(a[1]).map((v,n)=>v+([].concat(b[1])[n]-v)*q);};
    for(const k of pos)near(k[1][1],360/1080,tag);
    for(let t=.32;t<.3+hold;t+=.05)near(at(pos,t)[0],x,tag);
    // Puls: dezent, aber sichtbar, sobald die Standzeit reicht.
    const breath=sc.filter(k=>k[0]>=.31&&k[0]<=.3+hold+1/fps).map(k=>k[1]/size);
    assert.ok(breath.every(v=>v>.98&&v<1.02),tag);
    if(hold===5)assert.ok(Math.max(...breath)>1.015&&Math.min(...breath)<.985,tag);
    assert.equal(P(c,"Opacity").keys.length,0);
  }
});
test("Fliegende Items: anpassen, Seite wechseln, Handarbeit und Fehler lassen alles stehen, entfernen",()=>{
  for(const fps of [30000/1001,60]){
    const w=world({fps}),dir="C:\\Studio\\Items",f=n=>dir+"\\"+n+".png";w.game();
    for(const [name,at,anim] of [["a",5,"fly"],["b",10,"fly"],["c",20,"fly"],["d",30,"pop"]]){const r=w.run(item({file:f(name),at,sound:null,anim}));assert.equal(r.ok,true,r.error);}
    const [a,b,c,d]=w.seq.videoTracks[1].clips,ask=()=>w.host("longformItems",{folders:["c:/studio/items"]}).value;
    assert.deepEqual(ask().items.map(i=>i.clipNodeId),[a,b,c,d].map(x=>x.nodeId));
    P(c,"Position").keys[8][1]=[.4,.4]; // von Hand geändert
    assert.deepEqual([ask().items.length,ask().skipped],[3,1]);
    const move=(clip,o={})=>({clipNodeId:clip.nodeId,x:.84,y:.4,width:.15,naturalWidth:288,...o}),shot=x=>JSON.stringify([P(x,"Position").keys,P(x,"Scale").keys]);
    const times=P(a,"Scale").keys.map(k=>k[0]),before=[shot(b),shot(c)];
    assert.ok(P(a,"Position").keys[0][1][0]<0);
    let r=w.host("longformMove",{items:[move(a),move(d)]});assert.equal(r.ok,true,r.error);assert.equal(r.value.moved,2);
    const p=P(a,"Position").keys;assert.ok(p[0][1][0]>1&&p.at(-1)[1][0]>1);near(p[8][1][0],.84);near(p[8][1][1],.4);
    near(P(a,"Scale").keys[0][1],88);assert.deepEqual(P(a,"Scale").keys.map(k=>k[0]),times);
    assert.deepEqual([...P(d,"Position").value],[.84,.4]);near(P(d,"Scale").keys[2][1],100);
    assert.deepEqual([shot(b),shot(c)],before);assert.equal(ask().items.length,3);
    // Fehler mitten im Ändern: alte Werte zurück.
    const old=P(b,"Scale").setValueAtKey,was=[shot(a),shot(b)];let bad=true;
    P(b,"Scale").setValueAtKey=function(t,v){if(bad){bad=false;return;}old.call(this,t,v);};
    r=w.host("longformMove",{items:[move(a,{x:.2}),move(b,{x:.3})]});assert.equal(r.ok,false);assert.match(r.error,/Nichts wurde geändert/);assert.deepEqual([shot(a),shot(b)],was);
    r=w.host("longformClear",{cards:"C:/Studio/Karten",icons:dir,pop:"C:/pop.wav",count:true});assert.equal(r.value.images,3);
  }
});

// Gemeldet am 02.01.2027: Like/Abo (Clipname „Longform“) lag in einem Tod, der Schnitt brach ab.
function likeWorld(extra){
  const w=world({video:3,audio:3,fps:60}),fill=q=>{for(const t of [q.seq.videoTracks[0],q.seq.audioTracks[0]])clipOn(t,w.media("C:/vod.mp4",700),0,600,0);
    for(const at of [45,110,500]){clipOn(q.seq.videoTracks[1],w.media("C:/Longform-Medien/Like-Abo-Glocke.mov",8),at,8).name="Longform";clipOn(q.seq.audioTracks[1],w.media("C:/Longform-Medien/Like-Abo-Glocke.wav",8.02),at,8.02);}if(extra)extra(q,w);};fill(w);
  w.project.openSequence=i=>{w.project.activeSequence=[...w.project.sequences].find(s=>s.sequenceID===i);};
  w.seq.clone=()=>{const k=world({video:3,audio:3,fps:60});fill(k);k.seq.sequenceID="K";k.seq.setPlayerPosition=function(t){this.pos=Number(t)/TICKS;};w.project.sequences.push(k.seq);};
  const qt=t=>({razor(tc){const [h,m,s,f]=tc.split(":").map(Number),at=h*3600+m*60+s+f/60,c=t.clips.find(c=>c.start.seconds<at-.001&&c.end.seconds>at+.001);if(!c)return;const end=c.end.seconds;c.end=new Time(at);clipOn(t,c.projectItem,at,end-at,c.inPoint.seconds+at-c.start.seconds);}});
  w.ctx.qe.project.getActiveSequence=()=>{const s=w.project.activeSequence;return {name:s.name,getVideoTrackAt:i=>qt(s.videoTracks[i]),getAudioTrackAt:i=>qt(s.audioTracks[i])};};
  w.cut=ranges=>w.host("longformCut",{kind:"deaths",clock:400,pos:400,ranges});w.starts=(g,i)=>[...w.project.activeSequence[g][i].clips].map(c=>Math.round(c.start.seconds*100)/100);return w;
}
test("Tode: Like/Abo im Schnitt rückt mit Ton dahinter, das Original bleibt",()=>{
  const w=likeWorld(),r=w.cut([[103,137]]);assert.equal(r.ok,true,r.error);assert.equal(r.value.likes,1);
  assert.deepEqual(w.starts("videoTracks",1),[45,104,466]);assert.deepEqual(w.starts("audioTracks",1),[45,104,466]);
  assert.deepEqual([...w.seq.videoTracks[1].clips].map(c=>c.start.seconds),[45,110,500]);
  // Ragt Like/Abo nur in den Schnitt hinein oder folgt gleich der nächste Tod, gilt dasselbe.
  const a=likeWorld(),q=a.cut([[115,137],[140,160]]);assert.equal(q.ok,true,q.error);assert.deepEqual(a.starts("videoTracks",1),[45,119,458]);assert.equal(q.value.count,2);
  const b=likeWorld(),n=b.cut([[200,220]]);assert.equal(n.value.likes,0);assert.deepEqual(b.starts("videoTracks",1),[45,110,480]);
});
test("Tode: Belegter Platz und fremde Clips brechen mit Zeit und Dateiname ab",()=>{
  const w=likeWorld((q,x)=>clipOn(q.seq.videoTracks[1],x.media("C:/meme.mp4",5),140,5)),r=w.cut([[103,137]]);
  assert.equal(r.ok,false);assert.match(r.error,/Like\/Abo bei 1:50.*V2.*meme\.mp4/);assert.equal(w.project.sequences.length,1);
  const v=likeWorld((q,x)=>{clipOn(q.seq.videoTracks[2],x.media("C:/Items/popgun.png",5),120,2).name="Longform";}),e=v.cut([[103,137]]);
  assert.match(e.error,/2:00.*V3.*popgun\.png/);assert.equal(v.project.sequences.length,1);
});

test("Tode: Markierungen setzen, ersetzen, lesen; eigene Marker des Nutzers bleiben",()=>{
  const marker=(list,t)=>{const m={start:new Time(t),_e:t,name:"",comments:"",get end(){return new Time(this._e);},set end(v){this._e=Number(v);},setColorByIndex(c,i){this.color=c;this.index=i;}};list.push(m);list.sort((a,b)=>a.start.seconds-b.start.seconds);return m;};
  const collection=()=>{const l=[];return {l,createMarker:t=>marker(l,t),deleteMarker:m=>{l.splice(l.indexOf(m),1);return true;},getFirstMarker:()=>l[0],getNextMarker:m=>l[l.indexOf(m)+1]};};
  const w=world({fps:60});w.game();const c=w.seq.markers=collection();c.createMarker(5).comments="meiner";
  const set=[{at:200,base:20,from:23.004,to:30,name:"Schnitt · Tod 3:20"},{at:300,base:40,from:43,to:50,name:"b"}];
  let r=w.host("longformMarks",{match:"77",set});assert.equal(r.ok,true,r.error);assert.equal(c.l.length,3);assert.equal(r.value.fps,60);
  assert.deepEqual(r.value.marks.map(m=>[m.at,m.base,Math.round(m.from*60),Math.round(m.to*60)]),[[200,20,1381,1800],[300,40,2580,3000]]);assert.equal(c.l[1].color,1);
  c.l[1].end=28;r=w.host("longformMarks",{match:"77"});near(r.value.marks[0].to,28);assert.equal(w.host("longformMarks",{match:"78"}).value.marks.length,0);
  r=w.host("longformMarks",{match:"77",set:set.slice(1)});assert.equal(c.l.length,2);r=w.host("longformMarks",{match:"77",set:[]});assert.deepEqual(c.l.map(m=>m.comments),["meiner"]);
  // Lässt Premiere kein Ende zu, bleibt nichts Halbes zurück.
  c.createMarker=t=>{const m=marker(c.l,t);Object.defineProperty(m,"end",{get:()=>new Time(t),set(){}});return m;};
  r=w.host("longformMarks",{match:"77",set});assert.equal(r.ok,false);assert.match(r.error,/Markierung/);assert.equal(c.l.length,1);
});
test("Tode: Die Schnittkopie behält keine Schnitt-Markierungen",()=>{
  const gone=[],own={comments:"x TRIPPY-TOD 77 100 105",start:new Time(108),end:new Time(140)},mine={comments:"meiner",start:new Time(1),end:new Time(1)};
  const w=likeWorld((q)=>{const l=[mine,own];q.seq.markers={getFirstMarker:()=>l[0],getNextMarker:m=>l[l.indexOf(m)+1],deleteMarker:m=>{gone.push([q.seq,m]);l.splice(l.indexOf(m),1);return true;}};});
  const r=w.cut([[103,137]]);assert.equal(r.ok,true,r.error);assert.equal(gone.length,1);assert.equal(gone[0][0].sequenceID,"K");assert.equal(gone[0][1],own);
});
