const { call, disk, path } = require("./bridge");
const { plan, xml, url, hookSrt, hookStyle, videoTracks } = require("./core/timeline");
const HOOK = videoTracks().hook;
const { pack } = require("./core/model");
const {writeTitle,nativeTextBitmap}=require("./native-text");
const { textArt } = require("./core/artwork");
async function active() {
  const p = await call("project");
  return {
    name: p.name,
    getActiveSequence: async () => (p.seqName ? { name: p.seqName } : null),
  };
}
async function defaultFolder(projectId) {
  const project = await call("project");
  if (project.id !== projectId) throw Error("Projekt hat gewechselt. Quellclip erneut übernehmen.");
  const nativePath = require("./studio-paths").media(project);
  try { disk.mkdirSync(nativePath, {recursive:true}); }
  catch(e) { throw Error("Medienordner konnte nicht angelegt werden: "+nativePath+". Unter Ausgabe einen beschreibbaren Ordner wählen."); }
  return {nativePath};
}
async function capture(audio = false, filename = "") {
  const c = await call("capture", audio, filename),
    cols = JSON.parse(c.columns || "[]");
  const info = (id) =>
    String(
      (cols.find((v) => String(v.ColumnID).endsWith(id)) || {}).ColumnValue ||
        "",
    );
  const size = info("VideoInfo").match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
  c.w = size ? +size[1] : 0;
  c.h = size ? +size[2] : 0;
  if (!audio && !size)
    throw Error(
      "Videoinformationen im Projektfenster einblenden und den Clip erneut übernehmen.",
    );
  c.fps =
    c.fps ||
    parseFloat(info("FrameRate").replace(",", ".")) ||
    (audio ? 30 : 0);
  if (!(c.fps > 0 && c.end > c.start))
    throw Error("Gültigen In-/Out-Bereich mit erkennbarer Bildrate auswählen.");
  const sound = info("AudioInfo");
  c.channels = /stereo/i.test(sound)
    ? 2
    : /mono/i.test(sound)
      ? 1
      : !sound || /^(?:-|none|keine?)$/i.test(sound)
        ? c.audioKnownAbsent
          ? 0
          : null
        : null;
  if (c.channels === null && c.channelCount !== null)
    c.channels = c.channelCount;
  // 0.2.31: Bei mehreren Tonspuren beschreibt die Spalte nicht immer eine Kanalart. Kanäle sind keine Spuren;
  // die Spurzahl liefert audioLayout. Premiere führt jede Spur im Short als Stereo.
  if (c.channels === null && c.audioLayout?.occupied.length > 1) c.channels = 2;
  delete c.columns;
  return c;
}
// 0.1.15: Die aktive Timeline (z. B. mehrere zusammengeschnittene Clips) als Quelle.
async function captureTimeline() {
  const c = await call("timeline");
  if (!(c.w > 0 && c.h > 0 && c.fps > 0 && c.end > c.start))
    throw Error("Timeline ohne gültiges Bildformat oder ohne Inhalt.");
  return c;
}
function aligned(main, c) {
  if (!c || !main.seqId || main.seqId !== c.seqId) return c;
  const start = c.start + main.timelineStart - c.timelineStart;
  if (start < c.start - 0.5 / c.fps)
    throw Error("Zusatzclip deckt den Anfang des Gameplays nicht ab.");
  return { ...c, start: Math.max(c.start, start) };
}
function nextName(main, layout, existing) {
  const clean = (s) => s.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 55);
  const base =
    "SHORT_" +
    clean(main.name.replace(/\.[^.]+$/, "")) +
    "_" +
    clean(layout) +
    "_";
  let i = 1;
  while (["SHORT_", "REPLAY_"].some(prefix =>
    existing.includes((prefix + base.slice(6) + String(i).padStart(3,"0")).toLowerCase())))
    i++;
  return base + String(i).padStart(3, "0");
}
async function generate(s, main, cam, extra, folder, progress, custom, split = null) {
  const project = await call("project"),
    camera = s.cam && s.camSource === "Separater Clip" ? cam : null;
  if (
    !main ||
    [main, camera, extra].some((c) => c && c.projectId !== project.id)
  )
    throw Error("Auswahl im aktiven Projekt neu übernehmen.");
  if (main.sequence && !s.shortForm)
    throw Error("Die Timeline ist bereits das Replay. „Zusätzlich Short mit Template erstellen“ aktivieren.");
  const tone = s.shortForm && s.audio === "Quelle" && main.channels ? split : null;
  if (tone && extra)
    throw Error("Zusatzton und getrennte Stimme brauchen beide A2. Zusatzton entfernen oder unter „Tonspuren“ den Gesamtton wählen.");
  const shortName = nextName(main, custom || s.layout, project.names);
  const replayName = "REPLAY_" + shortName.slice(6);
  const name = s.shortForm ? shortName : replayName;
  progress("Layout und Titelgrafiken berechnen …");
  const frames=Math.round((main.end-main.start)*main.fps);
  if(frames<1)throw Error("Der Replay-Ausschnitt ist kürzer als ein Quellframe.");
  if(![0,1,2].includes(main.channels))throw Error("Für die Replay-Sequenz muss Premiere die Quelle als stumm, Mono oder Stereo erkennen. Audioinformationen im Projektfenster einblenden.");
  const original={key:main.name,c:main,frames,opacity:100,motion:{rect:[0,0,1,1],position:[0.5,0.5],scale:1}};
  const replay={g:{W:main.w,H:main.h},fps:main.fps,frames,tracks:[original],audio:main.channels?[original]:[],assets:[],blur:0};
  const p = s.shortForm ? plan(s, main, aligned(main, camera), aligned(main, extra), (layer, render, ...args) =>
    // 0.1.24: Titel und Branding schalten die Premiere-Textebene getrennt.
    (layer === "hook" && s.textLayers) || (layer === "brand" && s.brandTextTextLayers) ? nativeTextBitmap(layer, render, ...args) : render(...args)) : replay;
  const dir = path.join(
    folder.nativePath,
    name + "_" + Date.now().toString(36),
  );
  disk.mkdirSync(dir);
  for (const a of p.assets) {
    a.c.path = path.join(dir, a.c.name);
    if (a.textStyle) {
      writeTitle(path.join(project.appDir,"Essential Graphics","Basic Title.mogrt"),a.c.path,a.textStyle,p.g.W,p.g.H);
      if (a.fallbackBytes) {
        a.c.fallback = a.c.path.replace(/\.mogrt$/i, ".tga");
        disk.writeFileSync(a.c.fallback, a.fallbackBytes);
      }
      a.c.text = (a.textStyle.upper ? a.textStyle.text.toUpperCase() : a.textStyle.text).replace(/\r?\n/g, "\r");
    }
    else disk.writeFileSync(a.c.path, a.bytes);
  }
  disk.writeFileSync(path.join(dir, "Einstellungen.json"), pack(s));
  if (p.tracks[HOOK])
    disk.writeFileSync(
      path.join(dir, "Hook.srt"),
      hookSrt(s.text, p.tracks[HOOK].frames, p.fps),
    );
  const document = new DOMParser().parseFromString(
    xml(name, p),
    "application/xml",
  );
  // The legacy XML importer translates supported Crop and Gaussian Blur effects.
  function effect(id, label, category, params) {
    const filter = document.createElement("filter"),
      e = document.createElement("effect");
    filter.appendChild(e);
    const tag = (parent, key, value) => {
      const n = document.createElement(key);
      n.textContent = value;
      parent.appendChild(n);
    };
    for (const [k, v] of Object.entries({
      name: label,
      effectid: id,
      effectcategory: category,
      effecttype: category === "motion" ? "motion" : "filter",
      mediatype: "video",
    }))
      tag(e, k, v);
    for (const [key, value] of Object.entries(params)) {
      const param = document.createElement("parameter");
      e.appendChild(param);
      tag(param, "parameterid", key);
      tag(param, "name", key);
      tag(param, "value", String(value));
    }
    return filter;
  }
  const videoTracks = document.querySelectorAll(
    "sequence > media > video > track",
  );
  p.tracks.forEach((l, i) => {
    if (!l) return;
    const [x, y, w, h] = l.motion.rect,
      clip = videoTracks[i].querySelector("clipitem");
    if (x || y || w < 0.999999 || h < 0.999999)
      clip.appendChild(
        effect("crop", "Crop", "motion", {
          left: x * 100,
          top: y * 100,
          right: Math.max(0, 1 - x - w) * 100,
          bottom: Math.max(0, 1 - y - h) * 100,
        }),
      );
    if (i === 0 && p.blur)
      clip.appendChild(
        effect("Gaussian Blur", "Gaussian Blur", "Blur", { radius: p.blur }),
      );
  });
  const file = path.join(dir, name+".xml");
  let partner=null;
  if(s.shortForm && !main.sequence){
    const replayFile=path.join(dir,replayName+".xml");
    disk.writeFileSync(replayFile,xml(replayName,replay));
    partner={name:replayName,file:replayFile,path:main.path,w:main.w,h:main.h,fps:main.fps,frames,start:main.start,audio:!!main.channels};
  }
  disk.writeFileSync(
    file,
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      new XMLSerializer().serializeToString(document.documentElement),
  );
  progress("Sequenzen erstellen und Clips in die Timeline einsetzen …");
  const summary = await call(
    "finish",
    project.id,
    name,
    file,
    p.tracks.map((l) =>
      l
        ? {
            path: l.c.path, nativeText: /\.mogrt$/i.test(l.c.path),
            fallback: l.c.fallback || null, text: l.c.text || null,
            pos: l.motion.position,
            scale: l.motion.scale,
            scaleY: l.motion.scaleY || 0,
            crop: l.motion.rect,
            opacity: l.opacity,
            frames: l.frames, at: l.at || 0, anim: l.anim || null,
            start:l.c.start, still:!!l.c.still, label:l.key,
            lumetri: l.lumetri || null,
            tint: l.key === "Hintergrund" && s.bg === "Gameplay Blur" && s.bgTintAmount ? {color:s.bgTint, amount:s.bgTintAmount} : null,
          }
        : null,
    ),
    p.audio.map((l) => (l ? l.c.path : null)),
    p.g.W,
    p.g.H,
    p.fps,
    p.blur,
    partner,
    p.audio.map(l=>l?{start:l.c.start,frames:l.frames}:null),
    !!main.sequence,
    tone,
  );
  if(summary.textItems)disk.writeFileSync(path.join(dir,"Textebenen.json"),JSON.stringify(summary.textItems));
  // 0.1.20: Ist eine Textebene als Bild eingesetzt worden, zeigt die gespeicherte Vorlage auf das Bild,
  // damit Live-Änderungen und „Werte aus aktivem Short laden“ weiter funktionieren.
  for (const [index, fallback] of Object.entries(summary.fallbacks || {})) {
    const layer = p.tracks[index];
    if (!layer) continue;
    const before = url(layer.c.path), after = url(fallback);
    disk.writeFileSync(file, disk.readFileSync(file, "utf8").split(before).join(after));
    layer.c.path = fallback;
  }
  if(s.shortForm)require('./update').remember(project.id,summary.id,dir);
  if (p.tracks[HOOK])
    localStorage.setItem(
      "trippy.cep.hook." + project.id + "." + summary.id,
      JSON.stringify({ path: p.tracks[HOOK].c.path, width: p.g.W }),
    );
  return {
    target: s.shortForm ? { id: project.id, seqId: summary.id } : null,
    message: "Erstellt: " + name + (partner?" und "+replayName:"") + ". " + summary.note,
  };
}
async function updateHook(s) {
  const p = await call("project"),
    key = "trippy.cep.hook." + p.id + "." + p.seqId;
  let old = null;
  try { old = JSON.parse(localStorage.getItem(key) || "null"); } catch (_) { old = null; }
  if (!old || typeof old !== "object" || typeof old.path !== "string") throw Error("Den erzeugten Short mit Hook aktivieren.");
  const W = old.width,
    native = /\.mogrt$/i.test(old.path);
  if(native) return require("./update").apply(s,{id:p.id,seqId:p.seqId});
  const a = textArt(hookStyle(s, W));
  const target = path.join(
    path.dirname(old.path),
    "Hook_" + Date.now().toString(36) + ".tga",
  );
  disk.writeFileSync(target, a.bytes);
  try {
    await call("relink", p.id, p.seqId, old.path, target);
  } catch (err) {
    try { if (disk.existsSync(target)) disk.unlinkSync(target); } catch (_) {}
    throw err;
  }
  old.path = target;
  localStorage.setItem(key, JSON.stringify(old));
  // 0.2.4: Alte Titel-Fassungen löschen (je Ebene bleiben die letzten 3 und das gerade benutzte Bild).
  require("./cleanup").pruneSafe(disk, path, path.dirname(target), [target]);
  return "Hook im aktiven Short aktualisiert.";
}
// 0.2.4: Knopf „Medienordner aufräumen“: löscht in allen Short-Ordnern alte Bildfassungen. Geschützt
// sind je Ebene die letzten 3 Fassungen und jede Datei, die das geöffnete Projekt benutzt.
async function cleanMedia() {
  const p = await call("project");
  const root = localStorage.getItem("trippy.assets.token") ||
    require("./studio-paths").media(p);
  if (!disk.existsSync(root)) return "Kein Medienordner gefunden: " + root;
  let used;
  try {
    used = await call("mediaPaths", true);
  } catch (err) {
    throw Error("Aufräumen abgebrochen: Projektmedien konnten nicht geprüft werden (" + (err.message || err) + "). Keine Dateien gelöscht.");
  }
  if (!Array.isArray(used) || used.some(f => typeof f !== "string" || !f.trim() || f.includes("\0")))
    throw Error("Aufräumen abgebrochen: Projektmedien konnten nicht zuverlässig geprüft werden. Keine Dateien gelöscht.");
  const cleanup = require("./cleanup");
  return cleanup.summary(cleanup.cleanTree(disk, path, root, { protect: used }));
}
async function exportShort(startQueue,{file:preset="",direct=false}={}) {
  const p=await call("project");
  if(!p.seqId || !/^SHORT_/i.test(p.seqName))throw Error("Zum Export die fertige SHORT_-Sequenz in Premiere öffnen.");
  const folder=require("./folder-picker").pickFolder("MP4-Ziel für "+p.seqName+" wählen","",true);
  if(!folder)return "Export abgebrochen.";
  if(preset)require("./export-presets").inspect(preset);
  const stem=p.seqName.replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").slice(0,100);
  const stamp=new Date().toISOString().replace(/[-:.]/g,"");
  const file=path.join(folder,stem+"_"+stamp+".mp4");
  if(direct){
    const rendered=await call("renderShort",p.id,p.seqId,file,preset);
    if(!rendered?.output)throw Error("Premiere hat den Export nicht bestätigt. Zielordner prüfen.");
    return "MP4 exportiert · "+rendered.output;
  }
  const job=await call("exportShort",p.id,p.seqId,file,startQueue,preset);
  if(!job?.jobId)throw Error("Keine Auftragsnummer erhalten. Warteschlange in Media Encoder prüfen.");
  const state=job.started?"Warteschlange gestartet":startQueue?
    "Auftrag eingereiht, Start nicht bestätigt. Warteschlange in Media Encoder prüfen":
    "Eingereiht. In Media Encoder die Warteschlange starten";
  return state+" · "+job.output;
}
module.exports = { exportShort, active, capture, captureTimeline, generate, updateHook, defaultFolder, cleanMedia };
