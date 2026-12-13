// 0.2.4: Alte Bildfassungen aufräumen.
// Premiere lädt ein geändertes Bild unter gleichem Namen nicht neu. Deshalb schreibt jede Live-Änderung
// ein neues Bild mit Zeitstempel (z. B. mxhky6zp_Hook.tga oder Hook_mxhky6zp.tga) und verknüpft den Clip
// darauf um. Die alten Fassungen blieben bisher liegen (mehrere GB). Hier werden sie gelöscht:
// Je Ebene bleiben die letzten KEEP Fassungen, damit Strg+Z in Premiere ein paar Schritte zurück noch ein
// vorhandenes Bild findet, und jede Datei, die die Timeline noch benutzt. Feste Dateien wie Hook.tga,
// Branding.tga, Flash_1080x1920.tga, Vorlagen und Einstellungen werden nie angefasst.
const KEEP=3;
const STAMP=/^([0-9a-z]{6,10})_(.+\.tga)$/,HOOK=/^Hook_([0-9a-z]{6,10})\.tga$/;
// Nur echte Zeitstempel (2020 bis 2100) gelten als Fassung, damit kein zufällig ähnlicher Name gelöscht wird.
const plausible=t=>t>=1577836800000&&t<4102444800000;
function versionOf(name){
  let m=HOOK.exec(name);
  if(m){const t=parseInt(m[1],36);return plausible(t)?{group:"Hook.tga",stamp:t}:null;}
  m=STAMP.exec(name);
  if(m){const t=parseInt(m[1],36);return plausible(t)?{group:m[2],stamp:t}:null;}
  return null;
}
const norm=p=>String(p).replace(/\//g,"\\").toLowerCase();
function canonical(disk,path,p){
  const resolved=path&&typeof path.resolve==="function"?path.resolve(String(p)):String(p);
  if(disk&&typeof disk.realpathSync==="function"){
    try{
      const real=disk.realpathSync.native?disk.realpathSync.native(resolved):disk.realpathSync(resolved);
      return norm(real);
    }catch(e){}
  }
  return norm(resolved);
}
function prune(disk,path,dir,{keep=KEEP,protect=[]}={}){
  const result={files:0,bytes:0,failed:0};
  const used=new Set();
  for(const p of protect){
    if(!p||typeof p!=="string")continue;
    used.add(norm(p));
    used.add(canonical(disk,path,p));
  }
  let names;
  try{names=disk.readdirSync(dir);}catch(e){return result;}
  const groups=new Map();
  for(const n of names){
    const v=versionOf(n);
    if(!v)continue;
    if(!groups.has(v.group))groups.set(v.group,[]);
    groups.get(v.group).push({name:n,stamp:v.stamp});
  }
  for(const list of groups.values()){
    list.sort((a,b)=>b.stamp-a.stamp);
    for(const v of list.slice(keep)){
      const file=path.join(dir,v.name);
      if(used.has(norm(file))||used.has(canonical(disk,path,file)))continue;
      try{
        const st=disk.statSync(file);
        if(!st.isFile())continue;
        disk.unlinkSync(file);
        result.files++;result.bytes+=st.size;
      }catch(e){result.failed++;}
    }
  }
  return result;
}
// Für die Live-Änderung: Aufräumen darf nie eine gelungene Änderung als Fehler melden.
function pruneSafe(disk,path,dir,protect){
  try{return prune(disk,path,dir,{protect});}catch(e){return {files:0,bytes:0,failed:0};}
}
// Ganzer Medienordner: jeder Short-Ordner eine Ebene tiefer.
function cleanTree(disk,path,root,{keep=KEEP,protect=[]}={}){
  const total={files:0,bytes:0,failed:0};
  let names;
  try{names=disk.readdirSync(root);}catch(e){return total;}
  for(const n of names){
    const dir=path.join(root,n);
    try{if(!disk.statSync(dir).isDirectory())continue;}catch(e){continue;}
    const r=prune(disk,path,dir,{keep,protect});
    total.files+=r.files;total.bytes+=r.bytes;total.failed+=r.failed;
  }
  return total;
}
function size(bytes){
  const gb=bytes/1024/1024/1024;
  return (gb>=1?gb.toFixed(1)+" GB":(bytes/1024/1024).toFixed(1)+" MB").replace(".",",");
}
function summary(r){
  const failed=r.failed?" "+r.failed+(r.failed===1?" Datei":" Dateien")+" ließ sich nicht löschen (in Benutzung?).":"";
  if(!r.files)return "Nichts aufzuräumen: Je Ebene liegen höchstens "+KEEP+" Bildfassungen im Medienordner."+failed;
  return (r.files===1?"1 alte Bildfassung gelöscht":r.files+" alte Bildfassungen gelöscht")+" ("+size(r.bytes)+" frei). "+
    "Je Ebene bleiben die letzten "+KEEP+" Fassungen und alles, was das geöffnete Projekt benutzt."+failed;
}
module.exports={KEEP,versionOf,prune,pruneSafe,cleanTree,summary};
