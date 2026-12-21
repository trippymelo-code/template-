const {drag,bounded}=require("./drag");
const {mountPreferences}=require("./preferences");
function node(tag,cls,text=""){
  const n=document.createElement(tag); n.className=cls; n.textContent=text; return n;
}
function button(cls,label,text=""){
  const b=node("button",cls,text);b.type="button";b.title=label;b.setAttribute("aria-label",label);return b;
}
// Bearbeitungsmodus: Wahrheit ist die Klasse am <body>, damit mehrere Tabs/Module denselben Zustand sehen.
const EDIT="layoutEditing";
function editing(){
  return !!document.body?.classList.contains(EDIT);
}
function setLayoutEdit(on){
  try{
    document.body?.classList.toggle(EDIT,!!on);
    const b=document.getElementById("layoutEdit");
    if(b){b.setAttribute("aria-pressed",String(!!on));b.classList.toggle("active",!!on);}
  }catch{}
}
// Header-Knopf #layoutEdit (kommt aus Phase 1). Delegiert, damit er auch später eingefügt werden darf.
// Fehlt der Knopf beim Start ganz, bleibt der Bearbeitungsmodus an (bisheriges Verhalten, nichts geht verloren).
function bindLayoutEdit(){
  try{
    if(document.__trippyLayoutEdit)return;
    document.__trippyLayoutEdit=true;
    document.addEventListener("click",e=>{
      const b=e.target?.closest?.("#layoutEdit");
      if(!b||b.disabled)return;
      e.preventDefault();setLayoutEdit(!editing());
    });
    document.addEventListener("keydown",e=>{
      if(!e.defaultPrevented&&e.key==="Escape"&&editing()&&document.getElementById("layoutEdit")&&!document.querySelector(".dockGhost, #navRail.is-open, #mPreviewModal:not([hidden])"))setLayoutEdit(false);
    });
    setLayoutEdit(!document.getElementById("layoutEdit"));
  }catch{}
}
const LANE_LABEL={top:"Oben · ganze Breite",left:"Links",right:"Rechts"};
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
    if(!editing()||!e.key.startsWith("Arrow"))return;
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
    // Normalmodus: Bereiche bleiben fest, nur im Bearbeitungsmodus per Maus verschieben.
    if(e.button!==0||e.isPrimary===false||!editing())return;
    const id=e.pointerId;
    handle.setPointerCapture?.(id);
    let pos,frame,ghost,destination;
    const board=lanes[0].parentElement;
    function clear(){
      for(const lane of lanes){
        lane.classList.remove("dockEnd","dockTarget");
        for(const n of lane.children)n.classList.remove("dockBefore");
      }
    }
    function mark(){
      clear();destination=null;
      const {clientX:x,clientY:y}=pos;
      const r=scroll.getBoundingClientRect();
      const inside=!(y<r.top-15||y>r.bottom+15);
      if(inside){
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
          lane.classList.add("dockTarget");
          destination={lane,before:before||null};break;
        }
      }
      // Vorschau: Ziel (Links/Rechts/Oben) direkt im Zieh-Etikett anzeigen.
      const side=destination&&["top","left","right"].find(c=>destination.lane.classList.contains(c));
      ghost.textContent=item.dataset.dock+(side&&LANE_LABEL[side]?"  →  "+LANE_LABEL[side]:"");
      ghost.classList.toggle("noTarget",!destination);
      ghost.style.left=Math.max(0,Math.min(x+10,window.innerWidth-ghost.offsetWidth))+"px";
      ghost.style.top=Math.min(y+10,window.innerHeight-42)+"px";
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
  bindLayoutEdit();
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
function resize(handle,read,set,save,horizontal=false,reset=null){
  let dirty=false;
  const finish=()=>{if(dirty)save();dirty=false;};
  for(const type of ["pointerup","pointercancel","lostpointercapture"])handle.addEventListener(type,finish);
  window.addEventListener("blur",finish);
  drag(handle,()=>{
    const initial=read();
    handle.classList.add("active");
    const off=()=>{handle.classList.remove("active");window.removeEventListener("pointerup",off);window.removeEventListener("pointercancel",off);};
    window.addEventListener("pointerup",off);window.addEventListener("pointercancel",off);
    return (dx,dy)=>{dirty=true;set(initial+(horizontal?dx:dy));};
  });
  if(reset)handle.addEventListener("dblclick",e=>{e.preventDefault();reset();save();});
  handle.onkeydown=e=>{
    if(reset&&(e.key==="Home"||e.key==="Enter")){e.preventDefault();reset();save();return;}
    const keys=horizontal?["ArrowLeft","ArrowRight"]:["ArrowUp","ArrowDown"];
    if(!keys.includes(e.key))return;
    e.preventDefault();set(read()+(e.key===keys[0]?-20:20)*(e.shiftKey?3:1));save();
  };
}
const RATIO=54,MIN_H=124,STEP_H=80;
// 0.2.28: footer = Elemente, die fest unten im Tab bleiben (z. B. Einfügen-Knopf, sticky).
// Gespeichert pro Tab unter trippy.focus.<id>.v1 als {layout,ratio} – unverändertes Format, alte Stände laden weiter.
function mount(root,definitions,footer=[]){
  bindLayoutEdit();
  const key="trippy.focus."+root.id+".v1";
  const board=node("div","dockBoard"),lanes=["top","left","right"].map(x=>node("div","dockLane "+x));
  const split=button("dockSplit","Spaltenbreite ändern · ← → · Doppelklick: Standard");
  split.setAttribute("role","separator");split.setAttribute("aria-orientation","vertical");
  split.append(node("span","dockSplitGrip"));
  const reset=button("dockReset","Anordnung dieser Seite zurücksetzen","UI zurücksetzen");
  const tools=node("div","dockTools");
  tools.append(node("small","","⠿  Bereiche ziehen: links, rechts oder oben ablegen · Esc beendet"),reset);
  board.append(lanes[0],lanes[1],split,lanes[2]);
  let ratio=RATIO;
  const blocks=new Map();
  function save(){
    const layout=lanes.map(l=>[...l.children].map(n=>({name:n.dataset.dock,closed:n.classList.contains("shut"),height:parseInt(n.style.height,10)||null})));
    write(key,{layout,ratio});
  }
  // Dynamische Grenzen: jede Spalte behält mindestens ~25 % (200–300 px) der aktuellen Breite.
  function limits(){
    const total=board.clientWidth-(split.offsetWidth||16);
    if(!(total>0))return {total:0,lo:15,hi:85,single:false}; // noch nicht sichtbar: erst beim Messen eingrenzen
    const min=Math.max(200,Math.min(300,total*0.25));
    return {total,lo:Math.max(15,100*min/total),hi:Math.min(85,100-100*min/total),single:total<2*min};
  }
  function apply(){
    const l=limits();
    board.classList.toggle("single",l.single);
    const shown=l.lo<=l.hi?bounded(ratio,l.lo,l.hi):50;
    board.style.setProperty("--first",shown+"fr");
    board.style.setProperty("--second",(100-shown)+"fr");
    split.setAttribute("aria-valuenow",String(Math.round(shown)));
    split.setAttribute("aria-valuemin",String(Math.round(l.lo)));
    split.setAttribute("aria-valuemax",String(Math.round(l.hi)));
  }
  function width(v){
    const l=limits();
    ratio=bounded(Number.isFinite(v)?v:RATIO,Math.min(l.lo,l.hi),Math.max(l.lo,l.hi));
    apply();
  }
  resize(split,()=>lanes[1].getBoundingClientRect().width||lanes[1].offsetWidth,v=>{
    const {total}=limits();
    if(total>0)width(100*v/total);
  },save,true,()=>width(RATIO));
  try{
    if(typeof ResizeObserver==="function")new ResizeObserver(()=>apply()).observe(board);
    else window.addEventListener("resize",apply);
  }catch{window.addEventListener("resize",apply);}
  for(const [name,index,contents,opts] of definitions){
    const box=node("div","dockBlock"),title=node("div","dockTitle"),body=node("div","dockBody");
    box.dataset.dock=name;
    if(opts?.className)for(const cls of String(opts.className).split(/\s+/).filter(Boolean))box.classList.add(cls);
    const defaultClosed=!!opts?.closed;
    const grip=button("dockGrip",name+" ein- oder ausklappen · im Layoutmodus verschieben",name);
    const fold=button("dockFold",name+" ein- oder ausklappen"),height=button("dockHeight","Höhe ändern · ↑ ↓ · Doppelklick: automatisch");
    const sizes=node("span","dockSizes");
    const shrink=button("dockShrink",name+" kleiner","▴"),grow=button("dockGrow",name+" größer","▾"),auto=button("dockAuto",name+" Höhe automatisch","Auto");
    sizes.append(shrink,grow,auto);
    function close(value){
      box.classList.toggle("shut",value);fold.textContent=value?"＋":"−";
      fold.setAttribute("aria-expanded",String(!value));
      grip.setAttribute("aria-expanded",String(!value));
      body.hidden=height.hidden=value;
      sizes.hidden=value;
      if(opts?.action)opts.action.hidden=value;
    }
    // Natürliche Höhe (ohne feste Höhe); größer gezogen → zurück auf automatisch.
    function natural(){
      return body.scrollHeight+title.offsetHeight+height.offsetHeight+2;
    }
    function setHeight(v){
      const max=Math.max(1600,Math.round((window.innerHeight||800)*3));
      const want=bounded(v,MIN_H,max),full=natural();
      if(full>MIN_H+20&&want>=full){box.style.height="";box.classList.remove("sized");return;}
      box.style.height=want+"px";box.classList.add("sized");
    }
    function autoHeight(){box.style.height="";box.classList.remove("sized");}
    fold.onclick=()=>{close(!body.hidden);save();};
    grip.addEventListener("click",()=>{if(editing())return;close(!body.hidden);save();});
    shrink.onclick=()=>{setHeight(box.offsetHeight-STEP_H);save();};
    grow.onclick=()=>{setHeight((parseInt(box.style.height,10)||box.offsetHeight)+STEP_H);save();};
    auto.onclick=()=>{autoHeight();save();};
    title.append(grip,sizes,fold);
    if(opts?.action)title.insertBefore(opts.action,sizes);
    body.append(...contents);box.append(title,body,height);
    blocks.set(name,{box,index,close,defaultClosed});
    moveable(grip,box,lanes,root,save);
    resize(height,()=>box.offsetHeight,setHeight,save,false,autoHeight);
  }
  function restore(data){
    width(Number.isFinite(data.ratio)?data.ratio:RATIO);
    const rest=new Map(blocks);
    lanes.forEach((lane,i)=>{
      const list=data.layout?.[i];if(!Array.isArray(list))return;
      for(const entry of list){
        const block=rest.get(entry?.name);if(!block)continue;
        block.close(entry.closed===true);
        const h=Number.isFinite(entry.height)?bounded(entry.height,MIN_H,4800):0;
        block.box.style.height=h?h+"px":"";block.box.classList.toggle("sized",!!h);
        lane.append(block.box);rest.delete(entry.name);
      }
    });
    for(const {box,index,close,defaultClosed} of rest.values()){
      box.style.height="";box.classList.remove("sized");close(!!defaultClosed);lanes[index].append(box);
    }
    apply();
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
  return {lanes,blocks,save,restore};
}
function libraries(){
  const q=s=>document.querySelector(s),by=id=>document.getElementById(id);
  const row=id=>by(id).parentElement;
  mountPreferences(by("preferences"),mount);
  const detail=(id,text)=>{
    const hint=node("small","dockHint",text);
    const update=()=>hint.hidden=!by(id).hidden;
    new MutationObserver(update).observe(by(id),{attributes:true,attributeFilter:["hidden"]});
    update();return [hint,by(id)];
  };
  mount(by("effects"),[
    ["Abspielkopf",0,[q(".effects-bar"),q(".effects-target-bar")],{className:"playheadBlock"}],
    ["Zoom",1,[q('[data-section="zoom"]')]],
    ["Effekt-Presets",1,[q('[data-section="effect-presets"]')]],
    ["Effekte",2,[q('[data-section="effect"]')]],
    ["Zeit-Effekte",2,[q('[data-section="time"]')]],
    ["Stimme",2,[q('[data-section="voice"]')]],
    ["Verlauf",2,[q('[data-section="zoom-history"]')]]
  ]);
  function tools(label,...controls){
    const group=node("details","libraryTools");
    group.append(node("summary","",label),...controls);
    return group;
  }
  const filters=node("div","mFilters");
  filters.id="mFilters";
  filters.hidden=true;
  filters.append(row("mSearch"),row("mType"),by("mQuick"));
  const toggle=node("button","","Suche & Filter");
  toggle.id="mFilterToggle";
  toggle.setAttribute("aria-controls",filters.id);
  toggle.setAttribute("aria-expanded","false");
  toggle.onclick=()=>{
    filters.hidden=!filters.hidden;
    toggle.setAttribute("aria-expanded",String(!filters.hidden));
    if(!filters.hidden)by("mSearch").focus();
  };
  mount(by("memes"),[
    ["Meme-Bibliothek",1,[filters,by("mGrid"),by("mEmpty"),by("mPages")],{action:toggle}],
    ["Platzierung · V11",2,[...detail("mOptions","Wähle ein Meme aus der Bibliothek."),by("mLive")]],
    ["Discord",2,[by("mDiscordBar")]],
    ["Verwaltung",2,[
      tools("Import",by("mFirst"),by("mSync")),
      tools("KI · Tags und ähnliche Memes",by("mAi")),
      row("mClean"),row("mClean").nextElementSibling,by("mPath")
    ],{closed:true}]
  ],[by("mInsert")]);
  mount(by("sounds"),[
    ["Wellenform · ab A3",0,detail("sOptions","Wähle einen Sound aus der Bibliothek.")],
    ["Sound-Bibliothek",1,[row("sSearch"),by("sQuick"),by("sList"),by("sEmpty"),by("sPages")]],
    ["Verwaltung",2,[tools("Import",by("sFirst"),by("sSync")),row("sOpen"),row("sOpen").nextElementSibling,by("sPath")],{closed:true}]
  ],[by("sInsert")]);
  mount(by("assets"),[
    ["Deadlock Essentials",1,[by("aLibrary")]],
    ["Platzierung · V12",2,[...detail("aDetail","Wähle ein Asset aus der Bibliothek."),by("aLive")]],
    ["Verwaltung",2,[row("aManage"),by("aPackages"),row("aReload"),by("aPath")]]
  ],[by("aInsert")]);
}
module.exports={libraries,fineGroups,mount,setLayoutEdit,layoutEditing:editing,resetGroups:()=>write("trippy.focus.groups.v1",{})};
