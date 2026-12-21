const {call,disk,path}=require("./bridge");
const {pack,unpack,fields,neutralLumetri}=require("./core/model");
const {artworkCache,plan,hookSrt,videoTracks}=require("./core/timeline");

const sequenceKey=p=>"trippy.short."+p.id+"."+p.seqId;
function parseJson(raw,fallback){
  if(!raw)return fallback;
  try{
    const parsed=JSON.parse(raw);
    return parsed&&typeof parsed==="object"?parsed:fallback;
  }catch(_){return fallback;}
}
function remember(projectId,seqId,dir){
  localStorage.setItem(sequenceKey({id:projectId,seqId}),dir);
}
async function context(expected){
  const p=await call("project");
  if(expected && (p.id !== expected.id || p.seqId !== expected.seqId))
    throw Error("Der aktive Short hat gewechselt. Zum Bearbeiten den gewünschten Short öffnen und seine Werte laden.");
  if(!p.seqId)throw Error("Zuerst die erzeugte Short-Timeline öffnen.");
  const hook=parseJson(localStorage.getItem("trippy.cep.hook."+p.id+"."+p.seqId),null);
  let dir=localStorage.getItem(sequenceKey(p))||(hook&&path.dirname(hook.path));
  if(!dir){
    if(!p.seqName.startsWith("SHORT_"))throw Error("Bitte die erzeugte SHORT_-Timeline öffnen.");
    const legacy=path.join(p.projectPath?path.dirname(p.projectPath):p.documents,"TRIPPY STUDIO Medien");
    const chosen=localStorage.getItem("trippy.assets.token");
    const roots=chosen?[chosen]:[require("./studio-paths").media(p),legacy];
    // 0.1.9: Abgebrochene Erstellversuche hinterlassen Ordner mit demselben Sequenznamen
    // (z. B. drei Mal „…_Classic_002_…“). Statt abzubrechen wird der jüngste passende Ordner
    // gewählt und für diese Timeline gemerkt.
    for (const root of roots) {
      const dirs=disk.existsSync(root)?disk.readdirSync(root)
      .filter(n=>n.startsWith(p.seqName+"_")&&disk.existsSync(path.join(root,n,"Einstellungen.json")))
      .map(n=>({n,t:disk.statSync(path.join(root,n,"Einstellungen.json")).mtimeMs}))
      .sort((a,b)=>b.t-a.t).map(d=>d.n):[];
    if(dirs.length){dir=path.join(root,dirs[0]);break;}
    }
    if(!dir)throw Error("Medienordner dieses Shorts nicht gefunden. Unter Ausgabe den ursprünglichen Medienordner wählen.");
  }
  const settingsPath=path.join(dir,"Einstellungen.json");
  if(!disk.existsSync(settingsPath))throw Error("Einstellungen.json dieses Shorts fehlt im Medienordner.");
  let saved;
  try{saved=disk.readFileSync(settingsPath,"utf8");}catch(_){throw Error("Einstellungen.json dieses Shorts ist nicht lesbar.");}
  const old=unpack(saved);
  // 0.1.25: Shorts aus älteren Versionen haben weder Outro noch Einblend-Effekt.
  const known=parseJson(saved,{}).settings||{};
  if(!("outro" in known))old.outro=false;
  if(!("anim" in known))old.anim="Aus";
  // 0.1.26: Shorts aus 0.1.25 haben ein Outro ohne Pop-Effekt.
  if(!("outroAnim" in known))old.outroAnim="Aus";
  const xmlName=disk.readdirSync(dir).find(n=>/^SHORT_.*\.xml$/i.test(n))||"Timeline.xml";
  const xmlPath=path.join(dir,xmlName);
  if(!disk.existsSync(xmlPath))throw Error("Vorlage ("+xmlName+") dieses Shorts fehlt im Medienordner.");
  const xml=new DOMParser().parseFromString(disk.readFileSync(xmlPath,"utf8"),"application/xml");
  if(xml.querySelector("parsererror"))throw Error("Vorlage ("+xmlName+") dieses Shorts ist beschädigt (XML-Fehler).");
  if(!localStorage.getItem(sequenceKey(p))){
    if(xml.querySelector("sequence > name")?.textContent!==p.seqName)throw Error("Sequenzname und gespeicherter Short stimmen nicht überein.");
    remember(p.id,p.seqId,dir);
  }
  const files=new Map(Array.from(xml.querySelectorAll("file")).filter(f=>f.querySelector("pathurl")).map(f=>[f.id||f.getAttribute("id"),f]));
  function clip(id){
    const l=xml.querySelector('clipitem[id="'+id+'"]');
    if(!l)return null;
    const f=files.get(l.querySelector("file").getAttribute("id"));
    const val=k=>f.querySelector(k)?.textContent;
    const fps=Number(val("rate > timebase"))*(val("rate > ntsc")==="TRUE"?1000/1001:1);
    const raw=decodeURIComponent(val("pathurl"));
    const media=raw.startsWith("sequence:")?raw:(raw.startsWith("file://localhost/")?raw.slice(17):raw.replace(/^file:/,"")).replace(/\//g,"\\");
    return {path:media,name:val("name"),w:Number(val("width")),h:Number(val("height")),fps,
      start:Number(l.querySelector("in").textContent)/fps,end:Number(l.querySelector("out").textContent)/fps,
      channels:Number(val("channelcount"))||0};
  }
  // 0.1.25: Shorts bis 0.1.24 haben das Gameplay auf V2 und die Facecam auf V3 (legacyCam).
  // 0.2.20: Neue Shorts haben Gameplay auf V6 (Items darunter auf V4/V5). Ältere Shorts bis 0.2.19 haben Gameplay auf V3 (legacyItems).
  const itemName=id=>xml.querySelector('clipitem[id="'+id+'"] > name')?.textContent||"";
  const legacyCam=itemName("v2")==="Gameplay";
  const legacyItems=legacyCam||itemName("v3")==="Gameplay";
  const idsFile=path.join(dir,"Textebenen.json");
  const textItems=disk.existsSync(idsFile)?parseJson(disk.readFileSync(idsFile,"utf8"),{}):{};
  // 0.1.24: Shorts bis 0.1.23 haben den Titel auf V4 und das Branding auf V5.
  const named=(id,re)=>{const v=clip(id);return !!v&&re.test(String(v.name||"")+" "+path.basename(String(v.path||"")));};
  const legacy=legacyItems&&(clip("v5")?!named("v5",/hook/i):named("v4",/hook/i));
  const opts={legacyTitles:legacy,legacyCam,legacyItems};
  const T=videoTracks(opts);
  if(!clip("v"+(T.game+1)))throw Error("Die gespeicherte Vorlage enthält keine Gameplay-Spur.");
  // 0.1.27: Spuren, deren Premiere-Textebene durch die Bild-Fassung ersetzt wurde (Index -> Bildpfad).
  const images=parseJson(localStorage.getItem(sequenceKey(p)+".images"),{});
  return {p,dir,old,clip,hook,textItems,images,legacy,legacyCam,legacyItems,opts,T};
}
const bitmap = artworkCache();
// 0.2.31: Liegt auf A2 der Ton derselben Datei (OBS-Mehrspur), ist das kein Zusatzton.
function extraAudio(source,a2){
  return a2&&a2.path.toLowerCase()!==source.path.toLowerCase()?a2:null;
}
function activePlan(settings,c){
  const source=c.clip("v"+(c.T.game+1)),cam=settings.camSource==="Separater Clip"?c.clip("v"+(c.T.face+1)):null;
  const {nativeTextBitmap}=require("./native-text");
  return plan(settings,source,cam,extraAudio(source,c.clip("a2")),(layer,render,...args)=>{
    const index=layer==="hook"?c.T.hook:layer==="brand"?c.T.brand:null;
    if(index!==null && !c.images[index] && /\.mogrt$/i.test(c.clip("v"+(index+1))?.path||""))return nativeTextBitmap(layer,render,...args);
    return bitmap(layer,render,...args);
  },c.opts);
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// 0.1.25: Mit Einblend-Effekt setzt das Hostskript Position, Skalierung und Deckkraft samt Keyframes neu.
function animEdit(edit,a,b){
  if(!a.anim&&!b.anim)return;
  delete edit.position;delete edit.scale;delete edit.scaleY;delete edit.heightScale;delete edit.widthScale;delete edit.opacity;
  const base=l=>({anim:l.anim||null,pos:l.motion.position,scale:l.motion.scale,opacity:l.opacity});
  if(!equal(base(a),base(b))){edit.animBase=base(b);edit.animOld=base(a);}
}
async function apply(settings, target){
  const c=await context(target),old=c.old;
  // 0.1.25: Das Outro gehört zum Spuraufbau. Ein- oder Ausschalten wirkt erst beim nächsten Erstellen,
  // blockiert aber nicht die übrigen Live-Änderungen (z. B. an Shorts ohne Outro aus älteren Versionen).
  let outroNote="";
  if(old.outro!==settings.outro){settings={...settings,outro:old.outro};outroNote=" Outro an/aus gilt erst beim nächsten Erstellen.";}
  const structural=["itemOn","width","aspect","fps","audio","shortForm","cam","camSource","title","brand","brandType","logo"];
  const blocked=structural.filter(k=>old[k]!==settings[k]);
  if(old.bg!==settings.bg)blocked.push("bg");
  if(Boolean(old.border)!==Boolean(settings.border))blocked.push("border");
  if(blocked.length)throw Error("Für Änderungen am Spuraufbau oder Format bitte neu erstellen. Betroffen: "+fields.filter(f=>blocked.includes(f[0])).map(f=>f[1]).join(", ")+". Einzelne Regler nach „Werte aus Short laden“ ändern.");
  const before=activePlan(old,c),after=activePlan(settings,c),edits=[],graphics=[];
  const oldPaths=parseJson(localStorage.getItem(sequenceKey(c.p)+".graphics"),{});
  let hostResult;
  const swapNotes=[];
  for(let i=0;i<after.tracks.length;i++){
    const a=before.tracks[i],b=after.tracks[i];if(!b)continue;
    const source=c.clip("v"+(i+1));
    if(!source)throw Error("Vorlage für Spur V"+(i+1)+" fehlt.");
    if(/\.mogrt$/i.test(source.path)&&!c.images[i]){
      const {nativeValues}=require("./native-text");
      const oldText=nativeValues(before.assets.find(x=>x.c===a.c).textStyle);
      const newText=nativeValues(after.assets.find(x=>x.c===b.c).textStyle);
      const change={};
      for(const group of ["sheet","paragraph"]){
        const diff=Object.fromEntries(Object.entries(newText[group]).filter(([k,v])=>v!==oldText[group][k]));
        if(Object.keys(diff).length)change[group]=diff;
      }
      const edit={index:i,nativeId:c.textItems[i],optional:{}};
      if(!equal(a.motion.position,b.motion.position))edit.position=b.motion.position;
      if(a.motion.scale!==b.motion.scale)edit.scale=edit.heightScale=b.motion.scale;
      if(a.frames!==b.frames)edit.duration=b.frames/after.fps;
      if(a.opacity!==b.opacity)edit.opacity=b.opacity;
      animEdit(edit,a,b);
      // 0.1.27: Text, Schrift oder Stil geändert: Premiere gibt das an Textebenen nicht frei. Die Textebene
      // wird deshalb durch die Bild-Fassung ersetzt; danach wirken alle Regler wie beim Bild-Titel.
      if(Object.keys(change).length){
        const images={...c.images,[i]:true},plain=activePlan(settings,{...c,images}),l=plain.tracks[i];
        const asset=plain.assets.find(x=>x.c===l.c);
        const file=path.join(c.dir,Date.now().toString(36)+"_"+asset.c.name);
        disk.writeFileSync(file,asset.bytes);
        const r=await call("toImage",c.p.id,c.p.seqId,i,c.textItems[i]||null,file,l.frames,after.fps,
          {pos:l.motion.position,scale:l.motion.scale,opacity:l.opacity,anim:l.anim||null});
        c.images[i]=file;oldPaths[i]=file;
        localStorage.setItem(sequenceKey(c.p)+".images",JSON.stringify(c.images));
        localStorage.setItem(sequenceKey(c.p)+".graphics",JSON.stringify(oldPaths));
        if(i===c.T.hook)localStorage.setItem("trippy.cep.hook."+c.p.id+"."+c.p.seqId,JSON.stringify({path:file,width:after.g.W}));
        swapNotes.push("V"+(i+1)+": Premiere-Textebene durch Bild ersetzt, Schrift und Stil sind jetzt im Panel änderbar."+(r?.note?" "+r.note:""));
        continue;
      }
      if(Object.keys(edit).length>3){
        if(!edit.nativeId)throw Error("Kennung der Premiere-Textebene fehlt. Text direkt in Premiere bearbeiten.");
        edits.push(edit);
      }
      continue;
    }
    const expected=(i===c.T.hook&&c.hook?c.hook.path:oldPaths[i])||source.path;
    const edit={index:i,path:expected,optional:{}};
    for(const k of ["position","scale","scaleY","rect"]){
      edit[k]=b.motion[k]??null;
      edit.optional[k]=equal(a.motion[k],b.motion[k]);
    }
    if('scale' in edit||'scaleY' in edit){edit.widthScale=b.motion.scale;edit.heightScale=b.motion.scaleY||b.motion.scale;edit.free=!!b.motion.scaleY;}
    edit.opacity=b.opacity;edit.optional.opacity=a.opacity===b.opacity;
    // 0.1.16: Farbkorrektur live; beim Ausschalten werden neutrale Werte geschrieben.
    if(b.lumetri||a?.lumetri){edit.lumetri=b.lumetri||neutralLumetri;edit.optional.lumetri=equal(a?.lumetri||null,b.lumetri||null);}
    if(i===0&&settings.bg==='Gameplay Blur'){edit.blur=after.blur;edit.optional.blur=before.blur===after.blur;}
    if(i===0 && settings.bg==="Gameplay Blur" && (settings.bgTintAmount || old.bgTintAmount))
      edit.tint={color:settings.bgTint, amount:settings.bgTintAmount};
    if(a.frames!==b.frames)edit.duration=b.frames/after.fps;
    // 0.1.26: Standbilder mit Startversatz (Outro) werden bei jeder Live-Änderung an ihre Stelle gerückt.
    // Shorts aus 0.1.25 hatten das Outro über die ganze Länge; das wird so repariert.
    if(b.at){edit.at=b.at;edit.frames=b.frames;edit.fps=after.fps;delete edit.duration;}
    animEdit(edit,a,b);
    const left=before.assets.find(x=>x.c===a.c),right=after.assets.find(x=>x.c===b.c);
    if(right&&left&&left.bytes!==right.bytes&&(left.bytes.length!==right.bytes.length||!left.bytes.every((v,n)=>v===right.bytes[n]))){
      const filename=path.join(c.dir,Date.now().toString(36)+"_"+right.c.name);
      graphics.push({filename,bytes:right.bytes});edit.replace=filename;
    }
    edits.push(edit);
  }
  if(edits.length){
    const written=[];
    try{
      for(const g of graphics){disk.writeFileSync(g.filename,g.bytes);written.push(g.filename);}
      hostResult=await call("apply",c.p.id,c.p.seqId,after.g.W,after.g.H,edits);
    }catch(err){
      for(const f of written){try{disk.unlinkSync(f);}catch(_){}}
      throw err;
    }
    for(const e of edits)if(e.replace){
      oldPaths[e.index]=e.replace;
      if(e.index===c.T.hook)localStorage.setItem("trippy.cep.hook."+c.p.id+"."+c.p.seqId,JSON.stringify({path:e.replace,width:after.g.W}));
    }
    localStorage.setItem(sequenceKey(c.p)+".graphics",JSON.stringify(oldPaths));
    const H=c.T.hook;
    if(after.tracks[H]&&(old.text!==settings.text||before.tracks[H]?.frames!==after.tracks[H].frames))disk.writeFileSync(path.join(c.dir,"Hook.srt"),hookSrt(settings.text,after.tracks[H].frames,after.fps));
  }
  if(!equal(old,settings)){
    const file=path.join(c.dir,"Einstellungen.json"),tmp=file+"."+Date.now()+".tmp";
    disk.writeFileSync(tmp,pack(settings));disk.renameSync(tmp,file);
  }
  // 0.2.4: Alte Bildfassungen dieses Shorts löschen. Es bleiben je Ebene die letzten 3 und alle Bilder,
  // die die Timeline gerade benutzt. Ein Fehler beim Aufräumen bricht die Änderung nie ab.
  const hookNow=parseJson(localStorage.getItem("trippy.cep.hook."+c.p.id+"."+c.p.seqId),null);
  require("./cleanup").pruneSafe(disk,path,c.dir,[...Object.values(oldPaths),...Object.values(c.images),c.hook&&c.hook.path,hookNow&&hookNow.path]);
  return "Einstellungen in "+c.p.seqName+" übernommen."+(swapNotes.length?" "+swapNotes.join(" "):"")+(hostResult?.note?" "+hostResult.note:"")+outroNote;
}
module.exports={apply,context,remember};
