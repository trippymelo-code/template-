// Layout preferences never participate in the Short model or live edits.
const {drag, bounded} = require("./drag");
const navigation = require("./navigation");
const key = "trippy.focus.short.v1";
const defaults = () => ({
  split: 46, flipped: false, sections: ["Item-Box"], crops: [],
  fine: window.matchMedia?.("(min-width: 700px)").matches ?? false
});
function preferences() {
  const state = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && typeof saved === "object") {
      for (const k of ["flipped","fine"]) if (typeof saved[k] === "boolean") state[k]=saved[k];
      for (const k of ["sections","crops"]) if (Array.isArray(saved[k])) state[k]=saved[k].filter(x=>typeof x==="string");
      if (Number.isFinite(saved.split)) state.split=bounded(saved.split,25,75);
      for (const id of ["editing","finePane"]) if(Number.isFinite(saved[id])) state[id]=bounded(saved[id],180,1600);
    }
  } catch (_) { /* Private or unavailable storage */ }
  return state;
}
let state = preferences();
const sections = new Set(state.sections);
function save() {
  state.sections = [...sections];
  try { localStorage.setItem(key,JSON.stringify(state)); } catch (_) {}
}
function crop(parent,name) {
  const box=document.createElement("details");
  box.className="crop";
  box.dataset.crop=name;
  box.open=state.crops.includes(name);
  box.innerHTML="<summary>Zuschnitt <small>Crop · Pixel</small></summary>";
  box.addEventListener("toggle",()=>{
    if(!box.isConnected || box.open===state.crops.includes(name))return;
    state.crops=state.crops.filter(x=>x!==name);
    if(box.open)state.crops.push(name);
    save();
  });
  parent.appendChild(box);
  return box;
}
function mount(setFine,render) {
  const by=id=>document.getElementById(id);
  const columns=by("columns"), divider=by("divider"), panes=[by("editing"),by("finePane")];
  function paint() {
    columns.classList.toggle("flipped",state.flipped);
    columns.style.setProperty("--left",state.split+"fr");
    columns.style.setProperty("--right",(100-state.split)+"fr");
    divider.setAttribute("aria-valuenow",Math.round(state.split));
    by("finePane").hidden=!state.fine;
    divider.hidden=!state.fine;
    by("swapPanes").disabled=!state.fine;
    setFine(state.fine);
    for(const pane of panes) pane.style.height=state[pane.id]?state[pane.id]+"px":"";
  }
  function toggle() {
    state.fine=!state.fine;
    paint();
    if(state.fine && window.matchMedia?.("(max-width: 699px)").matches)
      by("finePane").scrollIntoView?.({block:"start"});
    if(!state.fine)by("fineButton").focus();
    save();
  }
  by("fineButton").onclick=toggle;
  by("closeFine").onclick=toggle;
  function flip() {state.flipped=!state.flipped;state.split=100-state.split;paint();save();}
  by("swapPanes").onclick=flip;
  by("resetLayout").onclick=()=>{
    require("./workspace").resetGroups();
    state=defaults();
    sections.clear();
    state.sections.forEach(x=>sections.add(x));
    paint(); render(); save();
  };
  function adjustable(handle,axis,read,set) {
    let dirty=false;
    function finish() { if(dirty)save(); dirty=false; }
    for(const type of ["pointerup","pointercancel","lostpointercapture"])handle.addEventListener(type,finish);
    window.addEventListener("blur",finish);
    drag(handle,()=>{
      const start=read();
      return (dx,dy)=>{
        dirty=true;
        set(start+(axis==="x"?100*dx/Math.max(1,columns.clientWidth-divider.offsetWidth):dy));
      };
    });
    handle.onkeydown=e=>{
      const keys=axis==="x"?["ArrowLeft","ArrowRight"]:["ArrowUp","ArrowDown"];
      if(!keys.includes(e.key))return;
      e.preventDefault();
      set(read()+(keys.indexOf(e.key)?1:-1)*(axis==="x"?3:20));
      save();
    };
  }
  divider.addEventListener("dblclick",()=>{state.split=defaults().split;paint();save();});
  adjustable(divider,"x",()=>state.split,n=>{
    const limit=Math.min(50,Math.max(25,27000/Math.max(1,columns.clientWidth-divider.offsetWidth)));
    state.split=bounded(n,limit,100-limit);paint();
  });
  for(const pane of panes) {
    const handle=pane.querySelector(".heightGrip"), title=pane.querySelector(".paneTitle");
    handle.addEventListener("dblclick",()=>{delete state[pane.id];paint();save();});
    adjustable(handle,"y",()=>pane.offsetHeight,n=>{
      state[pane.id]=bounded(n,180,1600);
      pane.style.height=state[pane.id]+"px";
    });
    const target=panes.find(x=>x!==pane);
    title.addEventListener("pointerdown",e=>{
      if(!require('./workspace').layoutEditing() || !state.fine || e.button!==0 || e.target.closest("button"))return;
      const id=e.pointerId;
      title.setPointerCapture?.(id);
      function over(m){
        const r=target.getBoundingClientRect();
        return m.clientX>=r.left && m.clientX<=r.right && m.clientY>=r.top && m.clientY<=r.bottom;
      }
      function move(m){if(m.pointerId===id)target.classList.toggle("dropTarget",over(m));}
      function end(m){
        if(m.pointerId!==id)return;
        target.classList.remove("dropTarget");
        title.removeEventListener("pointermove",move);
        for(const type of ["pointerup","pointercancel","lostpointercapture"])title.removeEventListener(type,end);
        if(m.type==="pointerup" && over(m))flip();
      }
      title.addEventListener("pointermove",move);
      for(const type of ["pointerup","pointercancel","lostpointercapture"])title.addEventListener(type,end);
    });
  }
  navigation.mount();
  paint();
}
module.exports={mount,crop,sections,save};
