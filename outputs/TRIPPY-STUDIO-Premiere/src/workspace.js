const {drag,bounded}=require("./drag");
function node(tag,cls,text=""){
  const n=document.createElement(tag); n.className=cls; n.textContent=text; return n;
}
function button(cls,label,text=""){
  const b=node("button",cls,text);b.type="button";b.title=label;b.setAttribute("aria-label",label);return b;
}
// Move existing elements, preserving listeners, playback and editor values.
function moveable(handle,item,lanes,scroll,save){
  function insert(lane,before){
    if(before===item)return;
    const positions=[...item.querySelectorAll("*")].filter(n=>n.scrollTop).map(n=>[n,n.scrollTop]);
    lane.insertBefore(item,before);
    for(const [n,y] of positions)n.scrollTop=y;
    save();
  }
  handle.addEventListener("keydown",e=>{
    if(!e.key.startsWith("Arrow"))return;
    e.preventDefault();
    const lane=item.parentElement;
    if(e.key==="ArrowUp" && item.previousElementSibling)insert(lane,item.previousElementSibling);
    if(e.key==="ArrowDown" && item.nextElementSibling)insert(lane,item.nextElementSibling.nextElementSibling);
    if(lanes.length>1 && ["ArrowLeft","ArrowRight"].includes(e.key)){
      const step=e.key==="ArrowLeft"?-1:1;
      insert(lanes[(lanes.indexOf(lane)+step+lanes.length)%lanes.length],null);
    }
    handle.focus();
  });
  handle.addEventListener("pointerdown",e=>{
    if(e.button!==0||e.isPrimary===false)return;
    const id=e.pointerId;
    handle.setPointerCapture?.(id);
    let pos,frame,ghost,destination;
    const board=lanes[0].parentElement;
    function clear(){
      for(const lane of lanes){
        lane.classList.remove("dockEnd");
        for(const n of lane.children)n.classList.remove("dockBefore");
      }
    }
    function mark(){
      clear();destination=null;
      const {clientX:x,clientY:y}=pos;
      ghost.style.left=Math.max(0,Math.min(x+10,window.innerWidth-ghost.offsetWidth))+"px";
      ghost.style.top=Math.min(y+10,window.innerHeight-42)+"px";
      const r=scroll.getBoundingClientRect();
      if(y<r.top-15||y>r.bottom+15)return;
      const speed=y<r.top+32?-8:y>r.bottom-32?8:0;
      if(speed){const last=scroll.scrollTop;scroll.scrollTop+=speed;if(last!==scroll.scrollTop)frame=requestAnimationFrame(mark);}
      for(const lane of lanes){
        const rect=lane.getBoundingClientRect();
        if(x<rect.left||x>rect.right||y<rect.top-6||y>rect.bottom+6)continue;
        const before=[...lane.children].find(n=>{
          const b=n.getBoundingClientRect();
          const fromAbove=item.getBoundingClientRect().top<b.top && item.getBoundingClientRect().left===b.left;
          return n!==item&&y<b.top+(fromAbove?0:b.height/2);
        });
        (before||lane).classList.add(before?"dockBefore":"dockEnd");
        destination={lane,before:before||null};break;
      }
    }
    function move(m){
      if(m.pointerId!==id)return;
      if(!ghost){
        if(Math.hypot(m.clientX-e.clientX,m.clientY-e.clientY)<4)return;
        ghost=node("div","dockGhost",item.dataset.dock);
        document.body.append(ghost);board.classList.add("docking");item.classList.add("inTransit");
      }
      pos=m;if(frame)cancelAnimationFrame(frame);mark();
    }
    function end(m){
      if(m.pointerId!==undefined && m.pointerId!==id)return;
      if(frame)cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove",move);
      for(const type of ["pointerup","pointercancel","lostpointercapture"])handle.removeEventListener(type,end);
      window.removeEventListener("blur",end);
      ghost?.remove();clear();board.classList.remove("docking");item.classList.remove("inTransit");
      if(m.type==="pointerup"&&destination)insert(destination.lane,destination.before);
    }
    handle.addEventListener("pointermove",move);
    for(const type of ["pointerup","pointercancel","lostpointercapture"])handle.addEventListener(type,end);
    window.addEventListener("blur",end);
  });
}
function read(key){
  try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}
}
function write(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));}catch{}
}
function fineGroups(root){
  const key="trippy.focus.groups.v1",order=read(key).order;
  const save=()=>write(key,{order:[...root.children].map(n=>n.dataset.dock)});
  for(const group of [...root.children]){
    const grip=button("groupGrip",group.dataset.dock+" verschieben · ↑ ↓","⠿");
    group.prepend(grip);
    moveable(grip,group,[root],root.closest("#fine"),save);
  }
  if(Array.isArray(order))for(const name of order){
    const group=[...root.children].find(x=>x.dataset.dock===name);
    if(group)root.append(group);
  }
}
function resize(handle,read,set,save,horizontal=false){
  let dirty=false;
  const finish=()=>{if(dirty)save();dirty=false;};
  for(const type of ["pointerup","pointercancel","lostpointercapture"])handle.addEventListener(type,finish);
  window.addEventListener("blur",finish);
  drag(handle,()=>{
    const initial=read();
    return (dx,dy)=>{dirty=true;set(initial+(horizontal?dx:dy));};
  });
  handle.onkeydown=e=>{
    const keys=horizontal?["ArrowLeft","ArrowRight"]:["ArrowUp","ArrowDown"];
    if(!keys.includes(e.key))return;
    e.preventDefault();set(read()+(e.key===keys[0]?-20:20));save();
  };
}
// 0.2.28: footer = Elemente, die fest unten im Tab bleiben (z. B. Einfügen-Knopf, sticky).
function mount(root,definitions,footer=[]){
  const key="trippy.focus."+root.id+".v1";
  const board=node("div","dockBoard"),lanes=["top","left","right"].map(x=>node("div","dockLane "+x));
  const split=button("dockSplit","Spaltenbreite ändern · ← →");
  const reset=button("dockReset","Anordnung dieser Seite zurücksetzen","UI zurücksetzen");
  const tools=node("div","dockTools");
  tools.append(node("small","","⠿  Bereiche ziehen"),reset);
  board.append(lanes[0],lanes[1],split,lanes[2]);
  let ratio=54;
  const blocks=new Map();
  function save(){
    const layout=lanes.map(l=>[...l.children].map(n=>({name:n.dataset.dock,closed:n.classList.contains("shut"),height:parseInt(n.style.height,10)||null})));
    write(key,{layout,ratio});
  }
  function width(v){
    ratio=bounded(v,25,75);
    board.style.setProperty("--first",ratio+"fr");
    board.style.setProperty("--second",(100-ratio)+"fr");
  }
  resize(split,()=>lanes[1].offsetWidth,v=>{
    const total=Math.max(1,board.clientWidth-split.offsetWidth);
    width(100*bounded(v,260,total-260)/total);
  },save,true);
  for(const [name,index,contents] of definitions){
    const box=node("div","dockBlock"),title=node("div","dockTitle"),body=node("div","dockBody");
    box.dataset.dock=name;
    const grip=button("dockGrip",name+" verschieben · Pfeiltasten",name);
    const fold=button("dockFold",name+" ein- oder ausklappen"),height=button("dockHeight","Höhe ändern · ↑ ↓");
    function close(value){
      box.classList.toggle("shut",value);fold.textContent=value?"＋":"−";
      fold.setAttribute("aria-expanded",String(!value));
      body.hidden=height.hidden=value;
    }
    fold.onclick=()=>{close(!body.hidden);save();};
    title.append(grip,fold);body.append(...contents);box.append(title,body,height);
    blocks.set(name,{box,index,close});
    moveable(grip,box,lanes,root,save);
    resize(height,()=>box.offsetHeight,v=>{box.style.height=bounded(v,124,1600)+"px";},save);
  }
  function restore(data){
    width(Number.isFinite(data.ratio)?data.ratio:54);
    const rest=new Map(blocks);
    lanes.forEach((lane,i)=>{
      const list=data.layout?.[i];if(!Array.isArray(list))return;
      for(const entry of list){
        const block=rest.get(entry?.name);if(!block)continue;
        block.close(entry.closed===true);
        block.box.style.height=Number.isFinite(entry.height)?bounded(entry.height,124,1600)+"px":"";
        lane.append(block.box);rest.delete(entry.name);
      }
    });
    for(const {box,index,close} of rest.values()){
      box.style.height="";close(false);lanes[index].append(box);
    }
  }
  root.replaceChildren(tools,board,...footer.filter(Boolean));
  const saved = read(key);
  // Das frühere schmale Vorhörfeld einmalig in die breite obere Zeile verschieben.
  if (saved?.layout) {
    for (const lane of saved.layout) {
      if (!Array.isArray(lane)) continue;
      for (const e of lane) if (e && e.name === "Wellenform · A3") e.name = "Wellenform · ab A3";
    }
  }
  if (root.id==="sounds" && Array.isArray(saved.layout?.[0]) &&
      !saved.layout.some(lane=>Array.isArray(lane)&&lane.some(e=>e?.name==="Wellenform · ab A3"))) {
    saved.layout[0].unshift({name:"Wellenform · ab A3"});
  }
  restore(saved);
  reset.onclick=()=>{restore({});root.scrollTop=0;save();};
}
function libraries(){
  const q=s=>document.querySelector(s),by=id=>document.getElementById(id);
  const row=id=>by(id).parentElement;
  mount(by("preferences"),[
    ["Quelle und Sequenz",1,[by("sourceSettings")]],
    ["Ausgabe",1,[by("formatSetting"),by("outputSettings")]],
    ["Preset-Verwaltung",2,[by("presets")]]
  ]);
  const detail=(id,text)=>{
    const hint=node("small","dockHint",text);
    const update=()=>hint.hidden=!by(id).hidden;
    new MutationObserver(update).observe(by(id),{attributes:true,attributeFilter:["hidden"]});
    update();return [hint,by(id)];
  };
  mount(by("effects"),[
    ["Abspielkopf",0,[q(".effects-bar"),q(".effects-target-bar")]],
    ["Zoom",1,[q('[data-section="zoom"]')]],
    ["Effekt-Presets",1,[q('[data-section="effect-presets"]')]],
    ["Effekte",2,[q('[data-section="effect"]')]],
    ["Zeit-Effekte",2,[q('[data-section="time"]')]],
    ["Verlauf",2,[q('[data-section="zoom-history"]')]]
  ]);
  mount(by("memes"),[
    ["Import",0,[by("mFirst"),by("mSync")]],
    ["Meme-Bibliothek",1,[row("mSearch"),row("mType"),by("mQuick"),by("mGrid"),by("mEmpty"),by("mPages")]],
    ["Platzierung · V11",2,[...detail("mOptions","Wähle ein Meme aus der Bibliothek."),by("mLive")]],
    ["Discord",2,[by("mDiscordBar")]],
    ["Verwaltung",2,[row("mClean"),row("mClean").nextElementSibling,by("mPath")]],
    ["KI · Tags und ähnliche Memes",2,[by("mAi")]]
  ],[by("mInsert")]);
  mount(by("sounds"),[
    ["Wellenform · ab A3",0,detail("sOptions","Wähle einen Sound aus der Bibliothek.")],
    ["Import",0,[by("sFirst"),by("sSync")]],
    ["Sound-Bibliothek",1,[row("sSearch"),by("sQuick"),by("sList"),by("sEmpty"),by("sPages")]],
    ["Verwaltung",1,[row("sOpen"),row("sOpen").nextElementSibling,by("sPath")]]
  ],[by("sInsert")]);
  mount(by("assets"),[
    ["Deadlock Essentials",1,[by("aLibrary")]],
    ["Platzierung · V12",2,[...detail("aDetail","Wähle ein Asset aus der Bibliothek."),by("aLive")]],
    ["Verwaltung",2,[row("aManage"),by("aPackages"),row("aReload"),by("aPath")]]
  ],[by("aInsert")]);
}
module.exports={libraries,fineGroups,resetGroups:()=>write("trippy.focus.groups.v1",{})};
