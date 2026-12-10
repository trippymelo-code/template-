const { storage, call } = require("./bridge");
const fs = storage.localFileSystem;
const host = require("./adapter"),
  model = require("./core/model"),
  store = require("./core/store");
const {drag,scrub,bounded}=require("./drag");
const units = require("./units");
const { preview } = require("./core/preview");
let db,
  s,
  main,
  cam,
  audio,
  loadedSources,
  busy = false,
  initialized = false,
  chosen = "",
  open = new Set();
const update = require("./update");
const live = require("./live-sync").liveSync(update.apply, status, () =>
  status("Im Panel gespeichert. Für Live-Bearbeitung die SHORT_-Timeline öffnen und „Werte aus aktivem Short laden“ wählen."));
const by = (id) => document.getElementById(id);
function el(tag, parent, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}
function status(text, error = false) {
  by("status").textContent = text;
  by("status").style.color = error ? "#ffabb2" : "#f5f5f5";
  const log = by("history");
  log.textContent = [
    new Date().toLocaleTimeString() + "  " + text,
    ...log.textContent.split("\n"),
  ]
    .slice(0, 6)
    .join("\n");
}
async function run(fn) {
  if (busy) return;
  busy = true;
  by("loadShort").disabled = by("generate").disabled = true;
  by("panel").inert = true;
  try {
    await live.flush();
    await fn();
  } catch (e) {
    status(e.message || String(e), true);
  } finally {
    by("panel").inert = false;
    busy = false;
    by("loadShort").disabled = by("generate").disabled = false;
  }
}
function btn(parent, label, fn, cls) {
  const b = el("button", parent, label);
  if (cls) b.className = cls;
  b.addEventListener("click", () => run(fn));
  return b;
}
function save() {
  db.last = model.validate(s);
  store.persist(db);
}
function refresh(sync = true) {
  save();
  if (sync) live.edit(db.last);
  preview(s, loadedSources?.game || main, cameraSource());
}
function fold(parent, name, draw) {
  const group = el("div", parent);
  group.className = "group";
  const header = el("button", group);
  header.className = "fold";
  const body = el("div", group);
  function toggle() {
    const yes = open.has(name);
    header.textContent = (yes ? "▾  " : "▸  ") + name;
    body.style.display = yes ? "block" : "none";
  }
  header.addEventListener("click", () => {
    if (open.has(name)) open.delete(name);
    else open.add(name);
    toggle();
  });
  draw(body);
  toggle();
}
function row(parent, label) {
  const r = el("div", parent);
  r.className = "field";
  el("label", r, label);
  return r;
}
function input(parent, value, label) {
  const i = el("input", parent);
  i.type = "text";
  i.value = String(value);
  i.setAttribute("aria-label", label);
  return i;
}
// 0.1.10: Bezugsgrößen für die Pixelanzeige (Short-Leinwand und Quellvideo).
function dims(source = loadedSources?.game || main) {
  const { W, H } = model.dimensions(s);
  return { W, H, SW: (source && source.w) || 1920, SH: (source && source.h) || 1080 };
}
function cameraSource() {
  return s.camSource === "Separater Clip" ? (loadedSources?.camera || cam) : (loadedSources?.game || main);
}
function textField(parent, f) {
  if (typeof f[2] === "string" && f[2].startsWith("#")) return colorField(parent, f);
  const [key, label0, base, options] = f,
    label = units.labels[key] || label0,
    r = row(parent, label);
  if (Array.isArray(options) || typeof base === "boolean") {
    const list = Array.isArray(options) ? options : [true, false],
      show = (v) => (typeof v === "boolean" ? (v ? "Ein" : "Aus") : String(v));
    const choices = el("div", parent);
    choices.className = "choices";
    choices.style.display = "none";
    const toggle = el("button", r, show(s[key]) + " ▾");
    toggle.addEventListener("click", () => {
      choices.style.display =
        choices.style.display === "none" ? "flex" : "none";
    });
    for (const v of list)
      btn(choices, show(v), () => {
        s[key] = v;
        toggle.textContent = show(v) + " ▾";
        choices.style.display = "none";
        refresh();
      });
  } else {
    const px = typeof base === "number" && units.axes[key];
    const show = (v) => (px ? units.toDisplay(key, v, dims()) : v);
    const i = input(r, show(s[key]), label);
    if(typeof base==="number"){
      i.dataset.setting=key;
      const opposite={left:"right",right:"left",top:"bottom",bottom:"top",itemLeft:"itemRight",itemRight:"itemLeft",itemTop:"itemBottom",itemBottom:"itemTop"}[key];
      const max=()=>show(opposite?Math.min(f[4],(key.startsWith("item")?99.9:99.999)-s[opposite]):f[4]);
      scrub(i,show(options),max,px?1:key==="seconds"?0.025:0.25);
    }
    i.addEventListener("input", () => {
      const n = i.value.trim() ? Number(i.value.replace(",", ".")) : NaN;
      s[key] =
        typeof base === "number"
          ? px ? units.fromDisplay(key, n, dims()) : n
          : i.value;
      try {
        refresh();
      } catch (e) {
        by("status").textContent = e.message;
      }
    });
  }
}
// 0.1.10: Farbauswahl ohne Hex-Kenntnis: Farbfelder, R/G/B-Regler und optional Hex-Code.
const palette = ["#FFFFFF","#000000","#19191F","#8B5CF6","#6D28D9","#EC4899","#EF4444","#F97316","#FACC15","#22C55E","#06B6D4","#3B82F6"];
function colorField(parent, f) {
  const [key, label] = f,
    r = row(parent, label);
  r.classList.add("color-row");
  const swatch = el("button", r);
  swatch.className = "swatch";
  swatch.title = "Farbe wählen";
  swatch.setAttribute("aria-label", label + " wählen");
  const hex = input(r, s[key], label);
  hex.className = "hex";
  hex.maxLength = 7;
  const box = el("div", parent);
  box.className = "colorbox";
  box.hidden = true;
  const chips = el("div", box);
  chips.className = "chips";
  const sliders = ["R", "G", "B"].map((c) => {
    const line = el("label", box);
    line.className = "rgb";
    el("span", line, c);
    const range = el("input", line);
    range.type = "range";
    range.min = "0";
    range.max = "255";
    range.setAttribute("aria-label", label + " " + c);
    const num = el("output", line);
    return { range, num };
  });
  function set(v, from) {
    v = String(v).toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(v)) return false;
    s[key] = v;
    swatch.style.background = v;
    if (from !== "hex") hex.value = v;
    const rgb = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
    sliders.forEach((x, i) => {
      if (from !== "slider") x.range.value = String(rgb[i]);
      x.num.textContent = String(rgb[i]);
    });
    return true;
  }
  function commit(v, from) {
    if (!set(v, from)) return;
    try {
      refresh();
      by("status").textContent = label + ": " + s[key];
    } catch (e) {
      status(e.message, true);
    }
  }
  for (const c of palette) {
    const b = el("button", chips);
    b.className = "chip";
    b.style.background = c;
    b.title = c;
    b.setAttribute("aria-label", label + " " + c);
    b.addEventListener("click", () => commit(c));
  }
  sliders.forEach((x) =>
    x.range.addEventListener("input", () =>
      commit("#" + sliders.map((y) => Number(y.range.value).toString(16).padStart(2, "0")).join(""), "slider"),
    ),
  );
  hex.addEventListener("input", () => {
    let v = hex.value.trim();
    if (!v.startsWith("#")) v = "#" + v;
    if (/^#[0-9a-f]{6}$/i.test(v)) commit(v, "hex");
  });
  swatch.addEventListener("click", () => {
    box.hidden = !box.hidden;
  });
  set(s[key]);
}
function sourceInfo(c) {
  return (
    c.name +
    "\n" +
    (c.w ? c.w + " × " + c.h + " · " : "") +
    c.fps.toFixed(2) +
    " fps · " +
    (c.end - c.start).toFixed(2) +
    " s\nIn " +
    c.start.toFixed(2) +
    " s  /  Out " +
    c.end.toFixed(2) +
    " s"
  );
}
function sourcePicker(body, camera){
  const area=el("div",body);
  btn(body,camera?"Facecam im Quellbild markieren":"Items im Quellbild markieren",()=>{
    const source=camera?cameraSource():(loadedSources?.game||main);
    if(!source)throw Error(camera&&s.camSource==="Separater Clip"?"Zuerst „Auswahl als Facecam“ verwenden.":"Zuerst den Gameplay-Clip übernehmen.");
    if(area.firstChild){area.replaceChildren();return;}
    el("p",area,camera?"Im Quellbild ein Rechteck um die Kamera ziehen.":"Im Quellbild ein Rechteck um die gewünschten Items ziehen.");
    const stage=el("div",area);stage.className="item-source";
    stage.style.aspectRatio=source.w+" / "+source.h;
    const video=el("video",stage);
    video.muted=true;video.preload="auto";video.draggable=false;
    const mark=el("div",stage);mark.className="item-mark";
    function paint(l,t,r,b){
      Object.assign(mark.style,{left:l+"%",top:t+"%",width:(r-l)+"%",height:(b-t)+"%",borderColor:camera?s.borderColor:s.itemColor});
    }
    function original(){
      if(camera)paint(100*s.cx,100*s.cy,100*(s.cx+s.cw),100*(s.cy+s.ch));
      else paint(s.itemLeft,s.itemTop,100-s.itemRight,100-s.itemBottom);
    }
    original();
    const seek=input(row(area,"Vorschaubild wählen"),source.start||0,"Zeit im Quellclip");
    seek.type="range";seek.min=source.start||0;seek.max=source.end;seek.step=1/(source.fps||30);
    seek.value=String(source.start||0);
    seek.addEventListener("input",()=>{if(video.readyState>=1)video.currentTime=Number(seek.value);});
    video.addEventListener("loadedmetadata",()=>{video.currentTime=source.start||0;});
    video.addEventListener("error",()=>{
      area.replaceChildren();
      el("p",area,"Das Panel kann dieses Video nicht anzeigen. Den Ausschnitt über die vier Pixelwerte einstellen.");
    },{once:true});
    // 0.1.15: Bei einer Timeline-Quelle zeigt das Panel den ersten Videoclip der Timeline.
    const still=source.sequence?source.preview:source.path;
    if(!still||/^sequence:/i.test(still)){
      area.replaceChildren();
      el("p",area,"Für diese Timeline gibt es kein Vorschauvideo. Den Ausschnitt über die vier Pixelwerte einstellen.");
      return;
    }
    if(source.sequence){seek.min=source.previewStart||0;seek.max=source.previewEnd||source.end;seek.value=String(source.previewStart||0);}
    video.addEventListener("loadedmetadata",()=>{if(source.sequence)video.currentTime=source.previewStart||0;});
    video.src=require("./bridge").mediaURL(still);
    let anchor=null,pointer=null;
    const point=e=>{
      const r=stage.getBoundingClientRect();
      return [bounded(100*(e.clientX-r.left)/r.width,0,100),bounded(100*(e.clientY-r.top)/r.height,0,100)];
    };
    function rect(e){
      const [x,y]=point(e);
      return [Math.min(anchor[0],x),Math.min(anchor[1],y),Math.max(anchor[0],x),Math.max(anchor[1],y)];
    }
    stage.onpointerdown=e=>{
      if(e.button!==0||anchor||video.readyState<2)return;
      e.preventDefault();anchor=point(e);pointer=e.pointerId;stage.setPointerCapture(pointer);
    };
    stage.onpointermove=e=>{if(anchor&&pointer===e.pointerId)paint(...rect(e));};
    stage.onpointercancel=stage.onlostpointercapture=()=>{
      anchor=null;original();
    };
    stage.onpointerup=e=>{
      if(!anchor||pointer!==e.pointerId)return;
      const [l,t,r,b]=rect(e);anchor=null;
      if(r-l<0.1||b-t<0.1){original();return;}
      if(camera)Object.assign(s,{cam:true,cx:l/100,cy:t/100,cw:(r-l)/100,ch:(b-t)/100});
      else Object.assign(s,{itemOn:true,itemLeft:l,itemTop:t,itemRight:100-r,itemBottom:100-b});
      refresh();render();status(camera?"Facecam-Ausschnitt übernommen.":"Item-Bereich übernommen. Die Box in der Short-Vorschau positionieren.");
    };
  });
}

function cameraCrop(body) {
  el("h3",body,"Ausschnitt aus dem Kamerabild");
  // 0.1.10: Kanten in Pixeln des Kamera-Quellvideos statt in Prozent.
  const src=dims(cameraSource()),axis=[src.SW,src.SH,src.SW,src.SH];
  const hint=el("p",body,"Pixel im Quellvideo "+src.SW+" × "+src.SH+(cameraSource()?"":" (Annahme, bis ein Clip übernommen ist)"));
  hint.className="hint";
  const values=[s.cx,s.cy,1-s.cx-s.cw,1-s.cy-s.ch];
  const labels=["Links","Oben","Rechts","Unten"];
  const controls=labels.map((label,i)=>{
    const text="Facecam-Crop "+label+" (px)";
    return input(row(body,text),units.round(values[i]*axis[i]),text);
  });
  controls.forEach((field,i)=>scrub(field,0,()=>{
    const opposite=Number(controls[(i+2)%4].value.replace(",","."));
    return Number.isFinite(opposite)?Math.max(0,axis[i]*0.999-opposite):axis[i]*0.999;
  },1));
  const applyCrop=()=>{
    const [left,top,right,bottom]=controls.map((f,i)=>f.value.trim()?Number(f.value.replace(",","."))/axis[i]:NaN);
    Object.assign(s,{cx:left,cy:top,cw:+(1-left-right).toFixed(12),ch:+(1-top-bottom).toFixed(12)});
    try{
      if([left,top,right,bottom].some(v=>!Number.isFinite(v)||v<0)||s.cw<0.001||s.ch<0.001)
        throw Error("Je Richtung mindestens 0,1 % des Kamerabildes stehen lassen.");
      refresh();status("Facecam-Ausschnitt gespeichert.");
    }catch(e){status(e.message,true);}
  };
  controls.forEach(f=>f.addEventListener("input",applyCrop));
  btn(body,"Ganzes Kamerabild verwenden",()=>{
    Object.assign(s,{cx:0,cy:0,cw:1,ch:1});refresh();render();
  });
  el("h3",body,"Kamera im Short platzieren");
}
function pickProfile(body) {
  const r = row(body, "OBS-Profil"),
    name = input(r, "", "Profilname");
  name.placeholder = "Profilname";
  btn(body, "OBS-Bereich speichern", () => {
    if (!name.value.trim()) throw Error("Zuerst im Feld „OBS-Profil“ einen Profilnamen eingeben.");
    const n = store.nameOf(name.value);
    model.validate(s);
    const v = { name: n, rect: [s.cx, s.cy, s.cw, s.ch], ratio: s.camRatio, placement:{camX:s.camX,camY:s.camY,camSize:s.camSize} };
    const old = store.find(db.profiles, n);
    if (old) Object.assign(old, v);
    else db.profiles.push(v);
    store.persist(db);
    render();
    status("OBS-Profil gespeichert: " + n);
  });
  for (const p of db.profiles)
    btn(body, p.name, () => {
      [s.cx, s.cy, s.cw, s.ch] = p.rect;
      s.camRatio = p.ratio;
      if(p.placement)Object.assign(s,p.placement);
      refresh();
      render();
    });
}
async function pickLogo() {
  const file = await fs.getFileForOpening({ types: ["png"] });
  if (!file) return;
  const data = new DataView(
    await file.read({ format: storage.formats.binary }),
  );
  if (
    data.byteLength < 24 ||
    data.getUint32(0) !== 0x89504e47 ||
    data.getUint32(12) !== 0x49484452
  )
    throw Error("Ungültiges PNG.");
  Object.assign(s, {
    logo: file.nativePath,
    logoW: data.getUint32(16),
    logoH: data.getUint32(20),
    brandType: "PNG-Logo",
  });
  refresh();
  render();
}
function library(body) {
  const r = row(body, "Presetname"),
    name = input(r, chosen, "Presetname");
  const actions = el("div", body);
  actions.className = "tools";
  function selected() {
    const entry = store.find(db.entries, chosen);
    if (!entry) throw Error("Zuerst ein gespeichertes Preset laden.");
    return entry;
  }
  function done(msg, changed = false) {
    refresh(changed);
    render();
    status(msg);
  }
  btn(actions, "Speichern", () => {
    const n = store.nameOf(name.value),
      old = store.find(db.entries, n);
    if (old && old.name !== chosen)
      throw Error("Vorhandenes Preset zuerst laden oder anderen Namen wählen.");
    if (old) old.settings = model.validate(s);
    else store.add(db.entries, n, s);
    chosen = n;
    done("Preset gespeichert.");
  });
  btn(actions, "Umbenennen", () => {
    chosen = store.rename(db.entries, selected().name, name.value);
    done("Preset umbenannt.");
  });
  btn(actions, "Duplizieren", () => {
    const e = selected();
    chosen = store.add(
      db.entries,
      name.value === chosen ? chosen + " Kopie" : name.value,
      e.settings,
    );
    s = model.validate(e.settings);
    done("Kopie gespeichert.", true);
  });
  btn(actions, "Löschen", () => {
    const e = selected();
    db.entries.splice(db.entries.indexOf(e), 1);
    chosen = "";
    done("Preset gelöscht.");
  });
  for (const entry of db.entries)
    btn(
      body,
      entry.name,
      () => {
        chosen = entry.name;
        s = model.validate(entry.settings);
        done("Preset geladen.", true);
      },
      chosen === entry.name ? "active" : "",
    );
  btn(body, "JSON importieren", async () => {
    const f = await fs.getFileForOpening({ types: ["json"] });
    if (!f) return;
    s = store.unpack(await f.read());
    chosen = "";
    done("Import geladen. Mit Namen speichern.", true);
  });
  btn(body, "JSON exportieren", async () => {
    const raw = store.pack(s),
      f = await fs.getFileForSaving((chosen || s.layout) + ".json", {
        types: ["json"],
      });
    if (f) await f.write(raw);
  });
  btn(body, "Layout zurücksetzen", () => {
    s = model.preset(s.layout);
    chosen = "";
    done("Layout zurückgesetzt.", true);
  });
}
function render() {
  const {W,H}=model.dimensions(s);
  by("summary").textContent = (main ? main.name : "Markierter Clip") + (s.shortForm ? (main?.sequence?" · Timeline → ":" · Replay + ")+(chosen||s.layout)+" · "+W+" × "+H : " · Replay im Quellformat");
  by("generate").textContent=main?.sequence?"Short aus Timeline erstellen":s.shortForm?"Replay + Short erstellen":"Replay erstellen";
  by("shortForm").checked=s.shortForm;
  by("shortControls").hidden=!s.shortForm;
  by("settings").hidden=!s.shortForm;
  by("aspect").value=s.aspect;
  by("withTitle").checked=s.title;
  by("hookText").value=s.text;
  by("hookText").disabled=!s.title;
  by("templates").innerHTML = "";
  for (const name of Object.keys(model.layouts))
    btn(
      by("templates"),
      name,
      () => {
        if(s.layout===name)return;
        s = {...model.preset(name),aspect:s.aspect,shortForm:s.shortForm,title:s.title,text:s.text,width:s.width,fps:s.fps};
        chosen = "";
        refresh();
        render();
      },
      s.layout === name ? "active" : "",
    );
  by("settings").innerHTML = "";
  for (const [name, fields] of Object.entries(model.groups)) {
    fold(by("settings"), name, (body) => {
      if(name==="Item-Box"||name==="Facecam")sourcePicker(body,name==="Facecam");
      if(name==='Facecam')cameraCrop(body);
      fields
        .filter((f) => !["cx","cy","cw","ch","logo", "logoW", "logoH","aspect","shortForm","title","text"].includes(f[0]))
        .forEach((f) => textField(body, f));
      if (name === "Gameplay")
        btn(body, "Horizontal zentrieren", () => {
          s.gameX = 50;
          refresh();
          render();
        });
      if (name === "Gameplay")
        btn(body, "Leinwandmitte", () => {
          s.gameX = 50;
          s.gameY = 50;
          refresh();
          render();
        });
      if (name === "Facecam") {
        btn(body, "Auswahl als Facecam", async () => {
          cam = await host.capture();
          if(loadedSources)loadedSources.camera=cam;
          Object.assign(s, {
            cam: true,
            camSource: "Separater Clip",
          });
          refresh();
          render();
        });
        if (cam) el("p", body, sourceInfo(cam));
        pickProfile(body);
      }
      if (name === "Ausgabe") {
        btn(body, "Auswahl als Zusatzton A2", async () => {
          audio = await host.capture(true);
          render();
        });
        if (audio) {
          el("p", body, sourceInfo(audio));
          btn(body, "Zusatzton entfernen", () => {
            audio = null;
            render();
          });
        }
        btn(body, "Medienordner wählen", async () => {
          await folder(true);
        });
      }
      if (name === "Branding") {
        btn(body, "PNG-Logo wählen", pickLogo);
        if (s.logo) el("p", body, s.logo);
      }
      if (name === "Titel")
        btn(body, "Text & Stil im aktiven Short aktualisieren", async () =>
          status(await host.updateHook(model.validate(s))),
        );
      if (name === "Facecam" || name === "Gameplay")
        btn(body, "Bereich zurücksetzen", () => {
          const defaults = model.preset(s.layout);
          for (const [k] of fields) s[k] = defaults[k];
          refresh();
          render();
        });
    });
  }
  by("presets").innerHTML = "";
  fold(by("presets"), "Preset-Verwaltung", library);
  preview(s, loadedSources?.game || main, cameraSource());
}
async function folder(force = false) {
  const key = "trippy.assets.token",
    token = localStorage.getItem(key);
  if (token && !force) {
    try {
      return await fs.getEntryForPersistentToken(token);
    } catch (e) {
      status("Medienordner erneut auswählen.");
    }
  }
  if (!force) return host.defaultFolder(main.projectId);
  status("Ordnerauswahl geöffnet. Bitte den Ordner bestätigen oder den Dialog abbrechen.");
  const f = await fs.getFolder();
  if (!f) { status("Ordnerauswahl abgebrochen."); return null; }
  localStorage.setItem(key, await fs.createPersistentToken(f));
  status("Medienordner: " + f.nativePath);
  return f;
}
async function init() {
  if (initialized || !by("panel")) return;
  initialized = true;
  const screen=by("screen");
  drag(screen,event=>{
    const item=event.target.closest(".item-drag");
    if((!item&&!event.target.closest(".facecam-drag"))||busy)return;
    const [x,y]=item?["itemX","itemY"]:["camX","camY"];
    const width=screen.clientWidth,height=screen.clientHeight;
    if(!width||!height)return;
    const startX=s[x],startY=s[y];
    return (dx,dy)=>{
      s[x]=bounded(startX+100*dx/width,-100,200);
      s[y]=bounded(startY+100*dy/height,-100,200);
      for(const key of [x,y]){
        const field=by("settings").querySelector('[data-setting="'+key+'"]');
        if(field)field.value=String(units.toDisplay(key,s[key],dims()));
      }
      try{refresh();}
      catch(e){status(e.message,true);}
    };
  });
  for(const ratio of model.fields.find(f=>f[0]==="aspect")[3])el("option",by("aspect"),ratio);
  for(const [id,key] of [["aspect","aspect"],["shortForm","shortForm"],["withTitle","title"]]){
    by(id).onchange=()=>{s[key]=by(id).type==="checkbox"?by(id).checked:by(id).value;
      try{refresh();render();}catch(e){status(e.message,true);}};
  }
  by("hookText").oninput=()=>{s.text=by("hookText").value;try{refresh();}catch(e){status(e.message,true);}};
  try {
    db = store.read();
    s = db.last;
    render();
  } catch (e) {
    status("Startfehler: " + e.message, true);
    return;
  }
  async function takeSource(filename="",timeline=false) {
      const c = timeline ? await host.captureTimeline() : await host.capture(false,filename);
      if (c.sequence && !s.shortForm) { s.shortForm = true; save(); }
      if (main?.projectId !== c.projectId) {
        cam = null;
        audio = null;
      }
      live.bind(null);
      main = c;loadedSources=null;
      by("project").textContent = c.projectName + " · " + c.seqName;
      by("source").textContent = sourceInfo(c);
      render();
      status(c.sequence?"Timeline übernommen: "+c.name+". Die Sequenz wird verschachtelt in den Short gelegt.":"Quellclip übernommen.");
  }
  by("timeline").onclick=()=>run(()=>takeSource("",true));
  by("capture").onclick=()=>run(()=>takeSource());
  by("browseClip").onclick=()=>run(async()=>{
    status("Videodatei auf diesem Rechner auswählen …");
    const chooser=window.cep?.fs;
    let filename;
    if(chooser?.showOpenDialog){
      const result=chooser.showOpenDialog(false,false,"Gameplay-Clip auswählen","",[]);
      filename=result.err?await call("pick","video"):result.data?.[0];
    }else filename=await call("pick","video");
    if(!filename){status("Dateiauswahl abgebrochen.");return;}
    await takeSource(filename);
  });
  by("loadShort").onclick=()=>run(async()=>{
    const c=await update.context();
    loadedSources={game:c.clip("v2"),camera:c.old.camSource==="Separater Clip"?c.clip("v3"):null};
    live.bind(c.p);
    s=c.old;chosen="";refresh(false);render();status("Einstellungen geladen: "+c.p.seqName);
  });
  by("generate").addEventListener("click", () =>
    run(async () => {
      if (!main) {
        status("Aktive Timeline aus Premiere übernehmen …");
        main = await host.captureTimeline();
        if (!s.shortForm) { s.shortForm = true; save(); }
        by("source").textContent = sourceInfo(main);
        render();
      }
      status((chosen || s.layout) + " · Medienordner vorbereiten …");
      const settings = model.validate(s),
        target = await folder();
      live.bind(null);
      const result = await host.generate(settings, main, cam, audio, target, status, chosen);
      live.bind(result.target);
      loadedSources = null;
      render();
      status(result.message);
    }),
  );
  // 0.1.5: Kein automatischer Projektabruf beim Laden. Premiere lädt das Panel
  // beim Öffnen eines Projekts teils neu; ein ExtendScript-Zugriff auf
  // app.project während des Ladevorgangs steht im Verdacht, Premiere abstürzen
  // zu lassen. Das Projekt wird erst bei einer Aktion des Nutzers abgefragt.
  by("project").textContent =
    "Projekt wird beim Übernehmen des Quellclips geprüft.";
}
document.addEventListener("DOMContentLoaded", init);
if (document.readyState !== "loading") init();
