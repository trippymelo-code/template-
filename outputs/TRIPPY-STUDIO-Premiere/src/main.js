const { storage, call } = require("./bridge");
const fs = storage.localFileSystem;
const host = require("./adapter"),
  model = require("./core/model"),
  store = require("./core/store");
const {drag,scrub,bounded}=require("./drag");
const { preview } = require("./core/preview");
let db,
  s,
  main,
  cam,
  audio,
  busy = false,
  initialized = false,
  chosen = "",
  open = new Set();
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
  by("applySettings").disabled = by("loadShort").disabled = by("generate").disabled = true;
  try {
    await fn();
  } catch (e) {
    status(e.message || String(e), true);
  } finally {
    busy = false;
    by("applySettings").disabled = by("loadShort").disabled = by("generate").disabled = false;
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
function refresh() {
  save();
  preview(s, main, cam);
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
function textField(parent, f) {
  const [key, label, base, options] = f,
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
    const i = input(r, s[key], label);
    if(typeof base==="number"){
      i.dataset.setting=key;
      const opposite={left:"right",right:"left",top:"bottom",bottom:"top"}[key];
      scrub(i,options,()=>opposite?Math.min(f[4],99.999-s[opposite]):f[4],key==="seconds"?0.025:0.25);
    }
    i.addEventListener("input", () => {
      s[key] =
        typeof base === "number"
          ? i.value.trim()
            ? Number(i.value.replace(",", "."))
            : NaN
          : i.value;
      try {
        refresh();
        by("status").textContent = "Im Panel gespeichert · mit Einstellungen übernehmen auf den Short anwenden";
      } catch (e) {
        by("status").textContent = e.message;
      }
    });
  }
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
function cameraCrop(body) {
  el("h3",body,"Ausschnitt aus dem Kamerabild");
  const values=[s.cx,s.cy,1-s.cx-s.cw,1-s.cy-s.ch];
  const labels=["Links","Oben","Rechts","Unten"];
  const controls=labels.map((label,i)=>{
    const text="Facecam-Crop "+label+" (%)";
    const field=input(row(body,text),Math.round(values[i]*1e8)/1e6,text);
    return field;
  });
  controls.forEach((field,i)=>scrub(field,0,()=>{
    const opposite=Number(controls[(i+2)%4].value.replace(",","."));
    return Number.isFinite(opposite)?Math.max(0,99.9-opposite):99.9;
  }));
  const applyCrop=()=>{
    const [left,top,right,bottom]=controls.map(f=>f.value.trim()?Number(f.value.replace(",","."))/100:NaN);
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
  function done(msg) {
    save();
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
    done("Kopie gespeichert.");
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
        done("Preset geladen.");
      },
      chosen === entry.name ? "active" : "",
    );
  btn(body, "JSON importieren", async () => {
    const f = await fs.getFileForOpening({ types: ["json"] });
    if (!f) return;
    s = store.unpack(await f.read());
    chosen = "";
    done("Import geladen. Mit Namen speichern.");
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
    done("Layout zurückgesetzt.");
  });
}
function render() {
  const {W,H}=model.dimensions(s);
  by("summary").textContent = (main ? main.name : "Markierter Clip") + (s.shortForm ? " · Replay + "+(chosen||s.layout)+" · "+W+" × "+H : " · Replay im Quellformat");
  by("generate").textContent=s.shortForm?"Replay + Short erstellen":"Replay erstellen";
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
  preview(s, main, cam);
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
    if(!event.target.closest(".facecam-drag")||busy)return;
    const width=screen.clientWidth,height=screen.clientHeight;
    if(!width||!height)return;
    const startX=s.camX,startY=s.camY;
    return (dx,dy)=>{
      s.camX=bounded(startX+100*dx/width,-100,200);
      s.camY=bounded(startY+100*dy/height,-100,200);
      for(const key of ["camX","camY"]){
        const field=by("settings").querySelector('[data-setting="'+key+'"]');
        if(field)field.value=String(s[key]);
      }
      try{refresh();by("status").textContent="Facecam positioniert · mit Einstellungen übernehmen auf den Short anwenden";}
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
  async function takeSource(filename="") {
      const c = await host.capture(false,filename);
      if (main?.projectId !== c.projectId) {
        cam = null;
        audio = null;
      }
      main = c;
      by("project").textContent = c.projectName + " · " + c.seqName;
      by("source").textContent = sourceInfo(c);
      render();
      status("Quellclip übernommen.");
  }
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
    const c=await require("./update").context();
    s=c.old;chosen="";refresh();render();status("Einstellungen geladen: "+c.p.seqName);
  });
  by("applySettings").onclick=()=>run(async()=>status(await require("./update").apply(model.validate(s))));
  by("generate").addEventListener("click", () =>
    run(async () => {
      if (!main) {
        status("Markierten Videoclip aus Premiere übernehmen …");
        main = await host.capture();
        by("source").textContent = sourceInfo(main);
        render();
      }
      status((chosen || s.layout) + " · Medienordner vorbereiten …");
      const settings = model.validate(s),
        target = await folder();
      status(
        await host.generate(settings, main, cam, audio, target, status, chosen),
      );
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
