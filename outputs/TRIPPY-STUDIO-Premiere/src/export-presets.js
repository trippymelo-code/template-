const {disk, path, nativeRequire}=require("./bridge");
const {readMirror,writeMirror}=require("./core/store");
const storageKey="trippy.export.presets.v1", mirror="Exportvorgaben.json";

function documentsFolder(){
  try {
    const raw=window.__adobe_cep__?.getSystemPath?.("myDocuments");
    const dir=/^file:/i.test(raw)?decodeURIComponent(raw.replace(/^file:\/\/\/?/i,"")):raw;
    if(dir && path.isAbsolute(dir))return dir;
  } catch(_) {}
  return path.join(nativeRequire("os").homedir(),"Documents");
}

// Adobe Premiere Pro 26: only match the saved file-export ID, never rewrite Adobe preferences.
function preferredId(adobe){
  try {
    const root=path.join(adobe,"Premiere Pro","26.0");
    const profiles=disk.readdirSync(root).filter(n=>/^Profile-/i.test(n));
    const profile=profiles.length===1?profiles[0]:"Profile-"+path.basename(nativeRequire("os").homedir());
    const prefs=path.join(root,profile,"Adobe Premiere Pro Prefs");
    if(disk.statSync(prefs).size>8*1024*1024)return "";
    const text=disk.readFileSync(prefs,"utf8");
    const saved=text.match(/<ExportSettings\.ExportedPreset\.SaveAsFile>([\s\S]*?)<\/ExportSettings\.ExportedPreset\.SaveAsFile>/);
    return saved?.[1].match(/&lt;PresetID&gt;([\da-f-]+)&lt;\/PresetID&gt;/i)?.[1].toLowerCase() || "";
  } catch(_) { return ""; }
}

function inspect(file){
  if(!path.isAbsolute(file)||!(/\.epr$/i.test(file))||!disk.existsSync(file))
    throw Error("Exportvorgabe fehlt. Bitte die .epr-Datei neu wählen.");
  const stat=disk.statSync(file);
  if(!stat.isFile()||stat.size>8*1024*1024)throw Error("Ungültige oder zu große Adobe-Vorgabe.");
  const raw=disk.readFileSync(file,"utf8");
  if(/<!DOCTYPE/i.test(raw))throw Error("Ungültige Adobe-Vorgabe.");
  const doc=new DOMParser().parseFromString(raw,"application/xml");
  const value=(key,root=doc)=>root.getElementsByTagName(key)[0]?.textContent.trim();
  if(doc.documentElement.nodeName!=="PremiereData"||doc.getElementsByTagName("parsererror").length)
    throw Error("Die .epr-Datei ist keine lesbare Adobe-Vorgabe.");
  // Adobe H.264 exporter and MP4 multiplexer, as stored in Premiere 26 EPR files.
  if(value("ExporterClassID")!=="1313424203"||value("ExporterFileType")!=="1211250228"||value("DoVideo")!=="true")
    throw Error("Bitte eine H.264-Videovorgabe für MP4 wählen.");
  const params=new Map();
  for(const param of doc.getElementsByTagName("ExporterParam")){
    if(value("ParamIsDisabled",param)!=="true")params.set(value("ParamIdentifier",param),value("ParamValue",param));
  }
  const mux=params.get("ADBEMPEGMultiplexer");
  if(mux && mux!=="1297101856")throw Error("Diese Vorgabe erzeugt keine einzelne MP4-Datei.");
  const w=Number(params.get("ADBEVideoWidth")), h=Number(params.get("ADBEVideoHeight"));
  if(w&&h&&w*16!==h*9)throw Error("Diese Vorgabe hat kein 9:16-Format ("+w+" × "+h+").");
  const size=w&&h?w+" × "+h:"Quellformat";
  return {file,id:value("PresetID")?.toLowerCase(),name:value("PresetName")||path.basename(file),
    detail:size+" · H.264"+(value("DoAudio")==="false"?" · ohne Ton":"")};
}

function init(by,status){
  const select=by("exportPreset"), route=by("exportRoute"), detail=by("exportDetails");
  let saved={};
  try {saved=JSON.parse(readMirror(storageKey,mirror)||"{}")||{};} catch(_) {}
  let extras=Array.isArray(saved.extra)?saved.extra.filter(f=>typeof f==="string"&&path.isAbsolute(f)):[];
  let selected=typeof saved.file==="string"?saved.file:null;
  const entries=new Map();
  const adobe=path.join(documentsFolder(),"Adobe");
  const folder=path.join(adobe,"Adobe Media Encoder","26.0","Presets");
  route.value=saved.direct?"direct":"encoder";
  function save(){
    writeMirror(storageKey,mirror,JSON.stringify({file:selected,extra:extras,direct:route.value==="direct"}));
  }
  function show(){
    const direct=route.value==="direct";
    by("queueOption").hidden=direct;
    if(direct)by("startQueue").checked=false;
    const entry=entries.get(select.value);
    detail.textContent=(entry?.detail||"Quellformat · H.264")+" · "+(direct?"Premiere rendert im Vordergrund":"Gesamte Sequenz");
    select.title=select.value||"Adobe · Match Source - High bitrate";
  }
  function refresh(){
    entries.clear();
    select.replaceChildren(new Option("Adobe · Match Source – High bitrate",""));
    let names=[];
    try {names=disk.readdirSync(folder).filter(n=>/\.epr$/i.test(n)).sort();} catch(_) {}
    const preferred=selected===null?preferredId(adobe):"";
    let first="";
    for(const file of new Set([...names.map(n=>path.join(folder,n)),...extras,...(selected?[selected]:[])])){
      let item;
      try {item=inspect(file);} catch(err){
        if(file!==selected)continue;
        item={file,name:path.basename(file),detail:err.message};
      }
      entries.set(file,item);
      if(preferred && item.id===preferred)first=file;
      const option=new Option(item.name,file);
      option.title=file;
      select.add(option);
    }
    select.value=selected??first;
    show();
  }
  select.onchange=route.onchange=()=>{selected=select.value;show();save();};
  by("refreshPresets").onclick=refresh;
  by("browsePreset").onclick=()=>{
    try {
      const fs=window.cep?.fs;
      if(!fs?.showOpenDialog)throw Error("Dateiauswahl nur in Premiere verfügbar.");
      const result=fs.showOpenDialog(false,false,"Adobe-Exportvorgabe auswählen",disk.existsSync(folder)?folder:"",["epr"]);
      if(result.err)throw Error("Dateiauswahl fehlgeschlagen.");
      const file=result.data?.[0];
      if(!file)return;
      inspect(file);
      selected=file;
      extras=Array.from(new Set([file,...extras])).slice(0,20);
      refresh();save();
    } catch(err){status(err.message,true);}
  };
  refresh();
  return ()=>{
    const file=select.value;
    if(file)inspect(file);
    return {file,direct:route.value==="direct"};
  };
}
module.exports={init,inspect};
