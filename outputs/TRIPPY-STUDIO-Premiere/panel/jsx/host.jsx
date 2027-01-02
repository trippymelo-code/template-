/* Premiere ExtendScript, ES3. Only finish() edits a newly imported sequence. */
var TrippyStudioCEP=(function(){
 function quote(s){return '"'+String(s).replace(/[\\"\x00-\x1f\u2028\u2029]/g,function(c){return "\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4);})+'"';}
 function encode(v){
  if(v===null||typeof v==="undefined")return "null";
  if(typeof v==="number")return isFinite(v)?String(v):"null";
  if(typeof v==="string")return quote(v);
  if(typeof v==="boolean")return String(v);
  var parts=[],i,k;
  if(v instanceof Array){for(i=0;i<v.length;i++)parts.push(encode(v[i]));return "["+parts.join(",")+"]";}
  for(k in v)if(v.hasOwnProperty(k))parts.push(quote(k)+":"+encode(v[k]));
  return "{"+parts.join(",")+"}";
 }
 // ExtendScript hat nicht immer ein JSON-Objekt. jsonParse/jsonStringify decken beides ab.
 function jsonParse(s){
  if(typeof JSON!=="undefined"&&JSON.parse)return JSON.parse(s);
  if(typeof s!=="string")throw Error("Ungültiges JSON");
  var t=s.replace(/"(?:[^"\\\x00-\x1f]|\\(?:["\\\/bfnrt]|u[0-9a-fA-F]{4}))*"/g,'0').replace(/[ \t\r\n]|(?:true|false|null|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)|[\[\]{},:]/g,"");
  if(t)throw Error("Ungültiges JSON");
  return eval("("+s+")");
 }
 function jsonStringify(v){
  if(typeof JSON!=="undefined"&&JSON.stringify)return JSON.stringify(v);
  return encode(v);
 }
 // 0.1.21: Premiere-Fehler können ohne message oder als null ankommen; Zeile mit ausgeben.
 function errorText(e){if(e===null||typeof e==="undefined")return "Unbekannter Premiere-Fehler";var m=e.message?String(e.message):String(e);if(e.line)m+=" (Hostskript Zeile "+e.line+")";return m;}
 function wrap(fn){return function(){try{return encode({ok:true,value:fn.apply(null,arguments)});}catch(e){return encode({ok:false,error:errorText(e)});}};}
 function project(){var p=app.project;if(!p||!p.rootItem)throw Error("Zuerst ein Premiere-Projekt öffnen.");return p;}
 function id(p){return String(p.documentID||p.path||p.name);}
 function seconds(time){return Number(time.seconds);}
 function norm(p){return String(p).replace(/\//g,"\\").toLowerCase();}
 // 0.1.15: Die aktive Timeline kann selbst die Quelle sein. Sie wird als verschachtelte Sequenz
 // eingesetzt und intern als "sequence:<ID>" statt über einen Medienpfad geführt.
 function nested(path){return /^sequence:/i.test(String(path));}
 function findSequence(p,sid){for(var i=0;i<p.sequences.numSequences;i++)if(String(p.sequences[i].sequenceID)===String(sid))return p.sequences[i];return null;}
 function key(item){
  if(!item)return "";
  if(item.isSequence&&item.isSequence()){
   var p=app.project;
   for(var i=0;i<p.sequences.numSequences;i++){var q=p.sequences[i].projectItem;if(q&&String(q.nodeId)===String(item.nodeId))return norm("sequence:"+p.sequences[i].sequenceID);}
   return "sequence:?";
  }
  return norm(item.getMediaPath());
 }
 function metadata(p){
  var seq=p.activeSequence,names=[];
  for(var i=0;i<p.sequences.numSequences;i++)names.push(String(p.sequences[i].name).toLowerCase());
  return {id:id(p),appDir:Folder.startup.fsName,name:p.name,projectPath:String(p.path||""),documents:Folder.myDocuments.fsName,seqId:seq?String(seq.sequenceID):null,seqName:seq?seq.name:"",names:names};
 }
 // Der Dateidialog liefert C:/…, Premiere führt Medien unter C:\… und findet sie sonst nicht wieder.
 function mediaHits(p,path){
  var hits=p.rootItem.findItemsMatchingMediaPath(path,true),win=String(path).split("/").join("\\");
  if((!hits||!hits.length)&&win!==String(path))hits=p.rootItem.findItemsMatchingMediaPath(win,true);
  return hits&&hits.length?hits:null;
 }
 function sourceItem(p,path){
  if(nested(path)){
   var q=findSequence(p,String(path).slice(9));
   if(!q||!q.projectItem)throw Error("Die Quell-Timeline fehlt im Projekt. Timeline erneut übernehmen.");
   return q.projectItem;
  }
  var hits=mediaHits(p,path);
  if(hits)return hits[0];
  if(!(new File(path)).exists)throw Error("Mediendatei fehlt: "+path);
  p.importFiles([path],true,p.rootItem,false);
  hits=mediaHits(p,path);
  if(!hits)throw Error("Premiere konnte die Mediendatei nicht öffnen: "+path);
  return hits[0];
 }
 function capture(audio,filename){
  var p=project(),s=p.activeSequence,items=!filename&&s?s.getSelection():[],matches=[],i,t=null,item;
  for(i=0;i<items.length;i++)if(String(items[i].mediaType).toLowerCase()===(audio?"audio":"video"))matches.push(items[i]);
  if(matches.length>1)throw Error("Einen einzelnen Clip der gewünschten Medienart markieren.");
  if(filename)item=sourceItem(p,filename);
  else if(matches.length){t=matches[0];item=t.projectItem;}
  else{items=app.getCurrentProjectViewSelection();if(!items||items.length!==1)throw Error("Einen Clip in Timeline oder Projektfenster markieren.");item=items[0];}
  if(!item||item.isSequence()||item.isOffline()||!item.getMediaPath())throw Error("Eine verfügbare lokale Mediendatei auswählen.");
  if(t&&(t.isSpeedReversed()||Math.abs(t.getSpeed()-1)>.0001))throw Error("Für den Ausschnitt einen Clip mit normalem Tempo wählen.");
  var start=seconds(t?t.inPoint:item.getInPoint()),end=seconds(t?t.outPoint:item.getOutPoint(audio?2:1));
  var interp=item.getFootageInterpretation(),fps=interp?Number(interp.frameRate):0;
  var chan=null,absent=false,streams=0;
  try {var map=item.getAudioChannelMapping();if(map){streams=Number(map.audioClipsNumber)||0;absent=map.audioClipsNumber===0;if(absent)chan=0;}}catch(ignore){}
  // 0.2.31: Mehrspurige Datei: Premiere legt je Tonstream eine Spur an (A1, A2 …).
  var tracks=[];for(var q=0;q<streams;q++)tracks.push(q);
  return {projectId:id(p),projectName:p.name,seqName:s?s.name:"",seqId:t?String(s.sequenceID):null,timelineStart:t?seconds(t.start):null,
   path:item.getMediaPath(),name:item.name,start:start,end:end,fps:fps,columns:item.getProjectColumnsMetadata(),audioKnownAbsent:absent,channelCount:chan,audioLayout:{occupied:tracks,parallel:true}};
 }
 // 0.2.31: Belegte Tonspuren im Bereich a–b. parallel = jede Spur enthält an denselben Stellen dieselbe
 // Mediendatei. So sieht eine OBS-Mehrspuraufnahme aus, auch wenn sie geschnitten ist.
 function audioLayout(s,a,b){
  var out=[],lists=[],i,j,k,parallel=true,tol=.6*Number(s.timebase)/254016000000;
  for(i=0;i<s.audioTracks.numTracks;i++){
   var list=[],clips=s.audioTracks[i].clips;
   for(j=0;j<clips.numItems;j++){
    var c=clips[j],from=seconds(c.start),to=seconds(c.end);
    if(to<=a+.0005||from>=b-.0005)continue;
    var path="";try{path=key(c.projectItem);}catch(ignore){}
    list.push({path:path,from:from,to:to});
   }
   if(list.length){out.push(i);lists.push(list);}
  }
  for(i=0;i<lists.length&&parallel;i++){
   if(lists[i].length!==lists[0].length){parallel=false;break;}
   for(k=0;k<lists[i].length;k++){
    var x=lists[i][k],y=lists[0][k];
    if(!x.path||nested(x.path)||x.path!==y.path||Math.abs(x.from-y.from)>tol||Math.abs(x.to-y.to)>tol){parallel=false;break;}
   }
  }
  return {occupied:out,parallel:parallel};
 }
 function captureTimeline(){
  var p=project(),s=p.activeSequence,i,j;
  if(!s)throw Error("Zuerst die Timeline mit dem fertigen Schnitt öffnen.");
  if(/^SHORT_/i.test(String(s.name)))throw Error("Die aktive Timeline ist bereits ein Short. Die Schnitt-Timeline öffnen.");
  var st=s.getSettings(),fps=254016000000/Number(s.timebase),total=Number(s.end)/254016000000,a=0,b=total;
  try{a=Number(s.getInPointAsTime().seconds);b=Number(s.getOutPointAsTime().seconds);}catch(ignore){}
  if(!(a>=0&&a<total))a=0;
  if(!(b>a&&b<=total+.001))b=total;
  if(!(total>0))throw Error("Die aktive Timeline ist leer.");
  var sound=false,preview="",ps=0,pe=0;
  for(i=0;i<s.audioTracks.numTracks&&!sound;i++)if(s.audioTracks[i].clips.numItems)sound=true;
  // Für die Ausschnittwahl im Panel: erster lokaler Videoclip der Timeline als Vorschaubild.
  for(i=0;i<s.videoTracks.numTracks&&!preview;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++){
   var c=s.videoTracks[i].clips[j],it=c.projectItem;
   if(it&&!it.isSequence()&&!it.isOffline()&&/\.(mp4|mov|mkv|m4v|webm|avi)$/i.test(String(it.getMediaPath()))){preview=it.getMediaPath();ps=seconds(c.inPoint);pe=seconds(c.outPoint);break;}
  }
  return {projectId:id(p),projectName:p.name,seqName:s.name,seqId:null,timelineStart:null,sequence:true,
   path:"sequence:"+String(s.sequenceID),name:s.name,start:a,end:b,fps:fps,w:Number(st.videoFrameWidth),h:Number(st.videoFrameHeight),
   channels:sound?2:0,audioLayout:audioLayout(s,a,b),preview:preview,previewStart:ps,previewEnd:pe};
 }
 function prop(comp,re){if(!comp)return null;var props=comp.properties;for(var i=0;i<props.numItems;i++)if(re.test(String(props[i].displayName)))return props[i];return null;}
 function component(clip,re){var cs=clip.components;for(var i=0;i<cs.numItems;i++)if(re.test(String(cs[i].matchName)+" "+String(cs[i].displayName)))return cs[i];return null;}
 function setValue(param,v,label){
  if(!param)throw Error("Effektparameter fehlt: "+label);
  param.setValue(v,1);var actual=param.getValue(),ok;
  if(v instanceof Array)ok=actual&&Math.abs(actual[0]-v[0])<.011&&Math.abs(actual[1]-v[1])<.011;
  else ok=Math.abs(Number(actual)-Number(v))<.055;
  if(!ok)throw Error("Premiere übernimmt "+label+" nicht.");
 }
 function ticks(seconds){var t=new Time();t.seconds=seconds;return t.ticks;}
 function excerpt(item,name,start,duration,video,audio){
  var sub=item.createSubClip(name,ticks(start),ticks(start+duration),1,video?1:0,audio?1:0);
  if(!sub)throw Error("Premiere konnte den Quellausschnitt nicht anlegen: "+name);
  return sub;
 }
 // Verschachtelte Timeline auf den gewählten Bereich kürzen (In-/Out-Marken der Quell-Timeline).
 function trimNested(clip,start,dur,fps,label){
  if(Math.abs(seconds(clip.inPoint)-start)>.5/fps){var a=new Time();a.seconds=start;try{clip.inPoint=a;}catch(ignore){}}
  var e=new Time();e.seconds=seconds(clip.start)+dur;clip.end=e;
  if(Math.abs(seconds(clip.inPoint)-start)>.55/fps||Math.abs(seconds(clip.duration)-dur)>.55/fps)
   throw Error("Timeline-Ausschnitt auf "+label+" konnte nicht gesetzt werden. In-/Out-Marken der Quell-Timeline prüfen.");
 }
 // Fehlende Effekte (Crop, Gaußscher Weichzeichner, Transform, Lumetri) über das QE-DOM ergänzen. Liefert true bei Erfolg.
 function qeClipFor(qt,clip){
  if(!qt)return null;
  if(typeof qt.numItems!=="number")return qt.getItemAt(0);
  var first=null,byName=null,targetStart=clip&&clip.start?seconds(clip.start):NaN,targetName=clip&&clip.name?String(clip.name):"";
  for(var k=0;k<qt.numItems;k++){
   var cand=qt.getItemAt(k);
   if(!cand||String(cand.type||"")==="Empty")continue;
   if(!first)first=cand;
   if(isFinite(targetStart)&&cand.start){
    var cs=typeof cand.start.secs==="number"?cand.start.secs:(typeof cand.start.seconds==="number"?cand.start.seconds:NaN);
    if(isFinite(cs)&&Math.abs(cs-targetStart)<0.05)return cand;
   }
   if(!byName&&targetName&&String(cand.name||"")===targetName)byName=cand;
  }
  return byName||first;
 }
 function addEffect(index,names,clip){
  try{
   app.enableQE();
   var qs=qe.project.getActiveSequence(),qi=qeClipFor(qs.getVideoTrackAt(index),clip);
   if(!qi)return false;
   for(var n=0;n<names.length;n++){try{var fx=qe.project.getVideoEffectByName(names[n]);if(fx){qi.addVideoEffect(fx);return true;}}catch(missing){}}
  }catch(ignore){}
  return false;
 }
 var CROP=/ADBE Crop|\bCrop\b|Beschneiden|Zuschneiden/i,BLUR=/Gaussian[ _-]*Blur|Blur *\(Gaussian\)|Gau[ßs]+sch.*Weichzeichner|Weichzeichnen.*Gau[ßs]/i;
 var BLUR_AMOUNT=/^(blurriness|weichheit|unschärfe|weichzeichnung|weichzeichnungsgrad|blur amount|amount|radius|blur radius|weichzeichnungsradius|stärke|stärke des weichzeichners|blur strength|blur)$/i;
 function blurComponent(clip,create){
  var c=component(clip,BLUR);
  if(!c&&create&&addEffect(0,["Gaussian Blur","Gaußscher Weichzeichner","Blur (Gaussian)","Weichzeichnen (Gaußsch)","Gaußscher Weichzeichner (veraltet)","Gaussian Blur (Legacy)"],clip))c=component(clip,BLUR);
  return c;
 }
 // Both endpoints map to one RGB color. Amount blends the flat color over V1.
 function tintEdits(clip,tint,ops){
  var match=/AE.ADBE Tint|ADBE Tint|\bTint\b|Einfärben/i,c=component(clip,match);
  if(!c&&!tint.amount)return;
  if(!c&&addEffect(0,["Tint","Einfärben"],clip))c=component(clip,match);
  var black=prop(c,/map black to|schwarz abbilden auf/i),white=prop(c,/map white to|weiß abbilden auf/i),
      amount=prop(c,/amount to tint|^stärke$|stärke der färbung/i);
  if(!black||!white||!amount)throw Error("V1: Effekt Einfärben oder RGB-Parameter fehlt.");
  var hex=tint.color,rgba=[255,parseInt(hex.substr(1,2),16),parseInt(hex.substr(3,2),16),parseInt(hex.substr(5,2),16)];
  function endpoint(p){
   if(p.isTimeVarying&&p.isTimeVarying())throw Error("V1: Tönung enthält Keyframes.");
   var old=p.getColorValue();
   if(String(old)!==String(rgba))ops.push({old:old,value:rgba,write:function(v){
    if(p.setColorValue(v[0],v[1],v[2],v[3],1)!==0 && String(p.getColorValue())!==String(v))throw Error("V1: RGB-Farbe wurde nicht übernommen.");
   }});
  }
  endpoint(black);endpoint(white);
  if(amount.isTimeVarying&&amount.isTimeVarying())throw Error("V1: Tönungsstärke enthält Keyframes.");
  if(Number(amount.getValue())!==tint.amount)ops.push({old:amount.getValue(),value:tint.amount,write:function(v){setValue(amount,v,"Tönungsstärke");}});
 }
 // 0.1.16: Lumetri-Farbe. Parameternamen der Grundkorrektur bzw. „Kreativ“ auf Englisch und Deutsch;
 // der erste Treffer ist jeweils der Regler der Grundkorrektur.
 var LUMETRI=/Lumetri/i,LUMETRI_NAMES=["Lumetri Color","Lumetri-Farbe","Lumetri Farbe"];
 var LC={exposure:/^(Exposure|Belichtung)$/i,contrast:/^(Contrast|Kontrast)$/i,highlights:/^(Highlights|Lichter)$/i,
  shadows:/^(Shadows|Tiefen)$/i,temperature:/^(Temperature|Temperatur)$/i,tint:/^(Tint|Farbton)$/i,
  saturation:/^(Saturation|Sättigung)$/i,vibrance:/^(Vibrance|Dynamik)$/i,sharpen:/^(Sharpen|Schärfen|Scharfzeichnen)$/i};
 function lumetriComponent(index,clip,create){
  var comp=component(clip,LUMETRI);
  if(!comp&&create&&addEffect(index,LUMETRI_NAMES,clip))comp=component(clip,LUMETRI);
  return comp;
 }
 // Lumetri-Fehler brechen das Erstellen nicht ab; sie erscheinen als Hinweis im Panel.
 function setLumetri(index,clip,values,notes){
  var comp=lumetriComponent(index,clip,true),missed=[];
  if(!comp){notes.push("Lumetri-Farbe auf V"+(index+1)+" fehlt. Effekt manuell hinzufügen.");return;}
  for(var k in LC)if(LC.hasOwnProperty(k)&&values.hasOwnProperty(k)){
   var pr=prop(comp,LC[k]);
   if(!pr){missed.push(k);continue;}
   try{pr.setValue(values[k],1);}catch(e){missed.push(k);}
  }
  if(missed.length)notes.push("Lumetri V"+(index+1)+": "+missed.join(", ")+" nicht gesetzt.");
 }
 function openTimeline(p,s){
  p.openSequence(s.sequenceID);
  if(!p.activeSequence||String(p.activeSequence.sequenceID)!==String(s.sequenceID))throw Error("Timeline konnte nicht geöffnet werden: "+s.name);
 }
 function makeReplay(p,r){
  var src=sourceItem(p,r.path),sub=excerpt(src,r.name+" Quelle",r.start,r.frames/r.fps,true,r.audio);
  var s=p.createNewSequenceFromClips(r.name,[sub],p.rootItem);
  if(!s||!s.sequenceID)throw Error("Premiere konnte die Replay-Sequenz nicht anlegen.");
  openTimeline(p,s);
  return s;
 }
 function nativePreset(xmlFile,W,H,fps,tracks){
  var rel="/Settings/SequencePresets/Social/Social Media Portrait 9x16 30 fps.sqpreset";
  var base=new File(Folder.startup.fsName+rel);
  if(!base.exists)base=new File($.getenv("ProgramW6432")+"/Adobe/Adobe Premiere Pro 2026"+rel);
  if(!base.open("r"))throw Error("Lokale Adobe-Sequenzvorlage fehlt: "+base.fsName);
  var data;try{data=base.read();}finally{base.close();}
  function field(key,value){
   var re=new RegExp("<"+key+">[^<]*</"+key+">");
   if(!re.test(data))throw Error("Adobe-Sequenzvorlage enthält kein "+key);
   data=data.replace(re,"<"+key+">"+value+"</"+key+">");
  }
  field("VideoFrameRate",Math.round(254016000000/fps));field("VideoFrameSize","0,0,"+W+","+H);
  field("PreviewVideoFrameSize","0,0,"+W+","+H);field("InitialNumberOfVideoTracks",Math.max(6,tracks));
  var out=new File((new File(xmlFile)).parent.fsName+"/Short.sqpreset");out.encoding="UTF-8";
  if(!out.open("w"))throw Error("Sequenzvorlage kann nicht gespeichert werden.");
  try{if(!out.write(data))throw Error("Sequenzvorlage konnte nicht geschrieben werden.");}finally{out.close();}
  return out.fsName;
 }
 // 0.1.20: Premiere übernimmt InitialNumberOfVideoTracks aus der Sequenzvorlage nicht immer
 // (live: 6 statt 9 Spuren, Item-Box auf V8/V9 brach ab). Fehlende Spuren per QE anlegen.
 function ensureTracks(seq,n){
  var have=seq.videoTracks.numTracks;
  if(have>=n)return;
  try{app.enableQE();qe.project.getActiveSequence().addTracks(n-have,have,0);}catch(ignore){}
  if(seq.videoTracks.numTracks<n)throw Error("Premiere hat nur "+seq.videoTracks.numTracks+" Bildspuren angelegt, benötigt werden "+n+". Im Short Spuren bis V"+n+" hinzufügen und erneut erstellen.");
 }
 // Quelltext-Parameter einer Premiere-Textebene (JSON mit mTextParam) oder null.
 function textParam(clip){
  var comps=clip.components;
  for(var i=0;i<comps.numItems;i++){
   var props=comps[i].properties;
   for(var j=0;j<props.numItems;j++){
    var pr=props[j],raw,doc;
    try{raw=pr.getValue();if(typeof raw!=="string"||raw.indexOf("mTextParam")<0)continue;doc=jsonParse(raw);}catch(ignore){continue;}
    if(doc.mTextParam&&doc.mTextParam.mStyleSheet)return {prop:pr,doc:doc};
   }
  }
  return null;
 }
 // 0.1.26: Standbild genau auf [at, at+frames] setzen. Liegt der Clip falsch (z. B. bei 0), wird
 // zuerst das Ende und dann der Anfang gezogen; ein Standbild verliert dabei keinen Inhalt.
 function placeStill(clip,at,frames,fps,label){
  var end=new Time();end.seconds=(at+frames)/fps;clip.end=end;
  if(Math.abs(seconds(clip.start)-at/fps)>.55/fps){var st=new Time();st.seconds=at/fps;clip.start=st;clip.end=end;}
  if(Math.abs(seconds(clip.start)-at/fps)>.55/fps||Math.abs(seconds(clip.end)-(at+frames)/fps)>.55/fps)
   throw Error(label+" liegt nicht an der vorgesehenen Stelle ("+seconds(clip.start).toFixed(2)+" s statt "+(at/fps).toFixed(2)+" s).");
 }
 function stillOnTrack(p,seq,i,path,frames,fps){
  var track=seq.videoTracks[i];
  track.overwriteClip(sourceItem(p,path),"0");
  if(track.clips.numItems!==1)throw Error("Einfügen auf V"+(i+1)+" fehlgeschlagen.");
  var end=new Time();end.seconds=frames/fps;track.clips[0].end=end;
 }
 // 0.1.20: Textebene einsetzen und prüfen. Live zeigte Premiere „New Text Layer“ statt des Titels
 // und die Ebene lag nicht auf V4. Dann wird die Textebene entfernt und der Titel als Bild eingesetzt.
 function placeTitle(p,seq,i,l,fps,notes){
  var inserted=null,reason="";
  try{
   inserted=seq.importMGT(l.path,"0",i,0);
   var track=seq.videoTracks[i];
   if(!inserted)reason="Premiere hat die Textvorlage nicht eingefügt";
   else if(!track||track.clips.numItems!==1)reason="die Textebene lag nicht auf V"+(i+1);
   else{
    var t=textParam(track.clips[0]);
    if(t&&l.text&&t.doc.mTextParam.mStyleSheet.mText!==l.text){
     t.doc.mTextParam.mStyleSheet.mText=l.text;
     try{t.prop.setValue(jsonStringify(t.doc),1);}catch(ignore){}
     t=textParam(track.clips[0]);
     if(t&&t.doc.mTextParam.mStyleSheet.mText!==l.text)reason="Premiere zeigt den Vorlagentext statt des Titels";
    }
   }
  }catch(e){reason=String(e.message||e);}
  if(!reason){var te=new Time();te.seconds=l.frames/fps;seq.videoTracks[i].clips[0].end=te;return;}
  if(inserted&&inserted.remove)try{inserted.remove(false,false);}catch(ignore){}
  var left=seq.videoTracks[i];
  if(left)for(var k=left.clips.numItems-1;k>=0;k--)try{left.clips[k].remove(false,false);}catch(ignore){}
  if(!l.fallback)throw Error("Textebene auf V"+(i+1)+": "+reason+".");
  stillOnTrack(p,seq,i,l.fallback,l.frames,fps);
  l.nativeText=false;l.path=l.fallback;l.still=true;l.fellBack=true;
  notes.push("V"+(i+1)+": "+reason+". Titel als Bild eingefügt.");
 }
 function fillNative(p,name,file,layers,audio,timing,W,H,fps,notes){
  var seq=p.newSequence(name,nativePreset(file,W,H,fps,layers.length));
  if(!seq||!seq.sequenceID)throw Error("Premiere konnte die Short-Sequenz nicht anlegen.");
  openTimeline(p,seq);
  var deep=false,t,j,used=0;
  for(t=0;t<layers.length;t++)if(layers[t])used=t+1;
  ensureTracks(seq,used);
  for(var i=0;i<layers.length;i++){
   var l=layers[i];if(!l)continue;
   if(l.nativeText){placeTitle(p,seq,i,l,fps,notes||[]);continue;}
   var item=sourceItem(p,l.path),inner=nested(l.path);
   if(!l.still&&!inner)item=excerpt(item,name+" "+l.label,l.start,l.frames/fps,true,false);
   var track=seq.videoTracks[i];
   if(!track)throw Error("Bildspur V"+(i+1)+" fehlt.");
   // 0.1.26: Startzeit als Time-Objekt. 0.1.25 übergab die Sekunden als Text; Premiere liest Text
   // dort als Ticks, das Outro landete bei 0 und lag über dem ganzen Short.
   var at=new Time();at.seconds=(l.at||0)/fps;
   track.overwriteClip(item,at);
   if(track.clips.numItems!==1)throw Error(inner?"Timeline auf V"+(i+1)+" wurde nicht als Verschachtelung eingefügt. In der Premiere-Timeline „Sequenzen als Verschachtelung einfügen“ aktivieren.":"Einfügen auf V"+(i+1)+" fehlgeschlagen.");
   if(inner){deep=true;trimNested(track.clips[0],l.start,l.frames/fps,fps,"V"+(i+1));}
   if(l.still)placeStill(track.clips[0],l.at||0,l.frames,fps,"V"+(i+1));
  }
  // Jede eingesetzte Timeline bringt ihren Ton mit. Behalten wird genau ein Tonclip, falls gewünscht.
  if(deep){
   var want=-1,kt=-1,kj=-1;
   for(i=0;i<audio.length;i++)if(audio[i]&&nested(audio[i]))want=i;
   for(t=0;t<seq.audioTracks.numTracks&&kt<0&&want>=0;t++)for(j=0;j<seq.audioTracks[t].clips.numItems;j++)
    if(nested(key(seq.audioTracks[t].clips[j].projectItem))){kt=t;kj=j;break;}
   for(t=seq.audioTracks.numTracks-1;t>=0;t--)for(j=seq.audioTracks[t].clips.numItems-1;j>=0;j--){
    var ac=seq.audioTracks[t].clips[j];
    if(t===kt&&j===kj)continue;
    if(nested(key(ac.projectItem)))ac.remove(false,false);
   }
   if(kt>=0){
    var kc=seq.audioTracks[kt].clips;
    if(kc.numItems!==1)throw Error("Ton der Quell-Timeline konnte nicht eindeutig gesetzt werden.");
    trimNested(kc[0],timing[want].start,timing[want].frames/fps,fps,"A"+(kt+1));
   }
  }
  for(i=0;i<audio.length;i++)if(audio[i]&&!nested(audio[i])){
   var a=timing[i],sound=excerpt(sourceItem(p,audio[i]),name+" A"+(i+1),a.start,a.frames/fps,false,true);
   if(!seq.audioTracks[i])throw Error("Tonspur A"+(i+1)+" fehlt.");
   seq.audioTracks[i].overwriteClip(sound,"0");
  }
  return seq;
 }
 var MOTION=/ADBE Motion|\bMotion\b|\bBewegung\b/i,OPACITY=/ADBE Opacity|Deckkraft/i,SCALE=/^(Scale|Scale Height|Skalierung|Skalieren|Skalierungshöhe|Höhe skalieren)$/i;
// 0.1.25: Einblend-Effekt als Keyframes am Clipanfang. v={anim:{type,seconds}|null,pos,scale,opacity}.
// Vorhandene Keyframes auf Position, Skalierung und Deckkraft werden ersetzt.
function animate(clip,v){
 var motion=component(clip,MOTION),op=component(clip,OPACITY);
 var sc=prop(motion,SCALE),ps=prop(motion,/^Position$/i),oc=prop(op,/^(Opacity|Deckkraft)$/i);
 var base=[[sc,v.scale*100,"Skalierung"],[ps,v.pos,"Position"],[oc,v.opacity,"Deckkraft"]],i;
 for(i=0;i<base.length;i++){
  var pr=base[i][0];if(!pr)continue;
  if(pr.isTimeVarying&&pr.isTimeVarying())pr.setTimeVarying(false);
  setValue(pr,base[i][1],base[i][2]);
 }
 if(!v.anim)return;
 var t0=seconds(clip.inPoint),d=Math.min(v.anim.seconds,(clip.duration?seconds(clip.duration):seconds(clip.end)-seconds(clip.start))*0.9),s=v.scale*100,o=v.opacity,p=v.pos,type=v.anim.type;
 function keys(pr,list){
  if(!pr)throw Error("Parameter für den Einblend-Effekt fehlt.");
  pr.setTimeVarying(true);
  for(var k=0;k<list.length;k++){var t=t0+list[k][0]*d;pr.addKey(t);pr.setValueAtKey(t,list[k][1],1);}
 }
 // 0.1.26: Mini-Pop: dezentes Aufploppen (92 % -> 104 % -> 100 %), kurz eingeblendet.
 if(type==="Mini-Pop"){keys(sc,[[0,s*0.92],[0.6,s*1.04],[1,s]]);keys(oc,[[0,0],[0.3,o]]);}
 else if(type==="Plop"){keys(sc,[[0,0],[0.6,s*1.18],[0.82,s*0.95],[1,s]]);keys(oc,[[0,0],[0.25,o]]);}
 else if(type==="Einblenden")keys(oc,[[0,0],[1,o]]);
 else if(type==="Von unten"){keys(ps,[[0,[p[0],p[1]+0.08]],[0.75,[p[0],p[1]-0.008]],[1,p]]);keys(oc,[[0,0],[0.5,o]]);}
 else if(type==="Zoom"){keys(sc,[[0,s*1.6],[1,s]]);keys(oc,[[0,0],[0.6,o]]);}
}
// 0.1.21: Position, Skalierung, Crop und Farbe einer Spur; Fehler betreffen nur diese Spur.
 function styleLayer(i,l,clip,blur,notes){
  var j;
  var motion=component(clip,/ADBE Motion|\bMotion\b|\bBewegung\b/i),op=component(clip,/ADBE Opacity|Deckkraft/i);
  setValue(prop(motion,/^Position$/i),l.pos,"Position");
  if(l.scaleY){setValue(prop(motion,/uniform scale|einheitliche skalier|gleichm.*skalier|proportional skalier/i),false,"Proportionen");setValue(prop(motion,/scale width|skalierungsbreite|breite skalieren/i),l.scale*100,"Breite");}
  setValue(prop(motion,/^(Scale|Scale Height|Skalierung|Skalieren|Skalierungshöhe|Höhe skalieren)$/i),(l.scaleY||l.scale)*100,"Skalierung");
  if(l.opacity!==100)setValue(prop(op,/^(Opacity|Deckkraft)$/i),l.opacity,"Deckkraft");
  var rect=l.crop,vals=[rect[0],rect[1],1-rect[0]-rect[2],1-rect[1]-rect[3]];
  if(vals[0]>.00001||vals[1]>.00001||vals[2]>.00001||vals[3]>.00001){
   var crop=component(clip,CROP)||(addEffect(i,["Crop","Zuschneiden","Beschneiden"],clip)?component(clip,CROP):null)||motion;
   var side=[/\b(left|links)\b/i,/\b(top|oben)\b/i,/\b(right|rechts)\b/i,/\b(bottom|unten)\b/i];
   var available=true;for(j=0;j<4;j++)if(!prop(crop,side[j]))available=false;
   if(available){for(j=0;j<4;j++)setValue(prop(crop,side[j]),Math.max(0,vals[j]*100),"Crop");}
   else if(l.label==="Items"){
    // 0.1.20: Kein Abbruch mehr; der Short entsteht, die ungeschnittene Item-Spur bleibt aus.
    clip.disabled=true;
    notes.push("Item-Box auf V"+(i+1)+" deaktiviert: Premiere konnte nicht zuschneiden. Effekt „Zuschneiden“ auf V"+(i+1)+" hinzufügen und die Spur aktivieren.");
   }
   else notes.push("Crop auf V"+(i+1)+" kontrollieren (links/oben/rechts/unten in %: "+[Math.round(vals[0]*100),Math.round(vals[1]*100),Math.round(vals[2]*100),Math.round(vals[3]*100)].join("/") +").");
  }
  if(i===0&&l.tint){var colors=[];tintEdits(clip,l.tint,colors);for(var ci=0;ci<colors.length;ci++)colors[ci].write(colors[ci].value);}
  if(l.lumetri)setLumetri(i,clip,l.lumetri,notes);
  if(i===0&&blur){
   var amount=prop(blurComponent(clip,true),BLUR_AMOUNT);
   if(amount)setValue(amount,blur,"Unschärfe");else notes.push("Gaußschen Weichzeichner auf V1 prüfen, Zielwert "+blur+".");
  }
  if(l.anim){
   try{animate(clip,{anim:l.anim,pos:l.pos,scale:l.scale,opacity:l.opacity});}
   catch(ae){notes.push("V"+(i+1)+": Einblend-Effekt nicht gesetzt ("+errorText(ae)+").");}
  }
 }
 // 0.2.31: Getrennter Ton im Short. Jede Rolle ist eine Kopie der Quell-Sequenz, in der die übrigen
 // Tonspuren stumm sind. Schnitte und Pegel der Quelle bleiben so erhalten, das Original bleibt unverändert.
 var STEM=/^TON_.* · (Gameplay|Stimme|Stream Mix)$/;
 function stemRole(clip){
  var item=clip&&clip.projectItem,m=null;
  try{if(item&&item.isSequence&&item.isSequence())m=STEM.exec(String(item.name));}catch(ignore){}
  return m?m[1]:"";
 }
 function hasStem(track){for(var i=0;i<track.clips.numItems;i++)if(stemRole(track.clips[i]))return true;return false;}
 // Selbst angelegte Kopie wieder löschen. Die aktive Timeline wird nie gelöscht.
 function dropSequence(p,s){
  var sid=String(s.sequenceID),i;
  if(!p.activeSequence||String(p.activeSequence.sequenceID)===sid)return false;
  try{p.deleteSequence(s);}catch(ignore){}
  for(i=0;i<p.sequences.numSequences;i++)if(String(p.sequences[i].sequenceID)===sid)return false;
  return true;
 }
 // Tonkopien werden im Short gebraucht, sollen aber nicht stören: Tab schließen, Ordner „TRIPPY Ton“.
 function tidyStems(p,made){
  var bin=null,items=p.rootItem&&p.rootItem.children,i;
  try{
   if(items)for(i=0;i<items.numItems;i++)if(items[i].type===2&&String(items[i].name)==="TRIPPY Ton"){bin=items[i];break;}
   if(!bin)bin=p.rootItem.createBin("TRIPPY Ton");
  }catch(ignore){}
  for(i=0;i<made.length;i++){
   try{if(bin)made[i].projectItem.moveBin(bin);}catch(ignore2){}
   try{made[i].close();}catch(ignore3){}
  }
 }
 function stemClone(p,src,name,keep,made){
  var known={},i,copy=null,track,want;
  for(i=0;i<p.sequences.numSequences;i++)known[String(p.sequences[i].sequenceID)]=true;
  src.clone();
  for(i=0;i<p.sequences.numSequences;i++)if(!known[String(p.sequences[i].sequenceID)]){
   if(copy)throw Error("Tonkopie nicht eindeutig.");
   copy=p.sequences[i];
  }
  if(!copy)throw Error("Premiere konnte keine Tonkopie anlegen.");
  made.push(copy);
  copy.name=name;
  for(i=0;i<copy.audioTracks.numTracks;i++){
   track=copy.audioTracks[i];
   if(!track.clips.numItems||keep(i))continue;
   track.setMute(1);
   if(!track.isMuted())throw Error("A"+(i+1)+" ließ sich in der Tonkopie nicht stummschalten.");
  }
  if(!copy.projectItem||!STEM.test(String(copy.projectItem.name)))throw Error("Tonkopie „"+name+"“ ist nicht verwendbar.");
  return copy;
 }
 function removeAudio(seq,match){
  var t,j,clips;
  for(t=0;t<seq.audioTracks.numTracks;t++){
   clips=seq.audioTracks[t].clips;
   for(j=clips.numItems-1;j>=0;j--)if(match(clips[j]))clips[j].remove(false,false);
   for(j=0;j<clips.numItems;j++)if(match(clips[j]))throw Error("Ton auf A"+(t+1)+" ließ sich nicht ersetzen.");
  }
 }
 function splitAudio(p,seq,src,source,time,split,name,fps,notes){
  var main=norm(source),voice=Number(split.voice),mix=typeof split.mix==="number"?split.mix:-1,i,dur=time.frames/fps,started=false,made=[];
  var occupied;
  function hasClips(n){for(var k=0;k<occupied.length;k++)if(occupied[k]===n)return true;return false;}
  try{
   // Die Zuordnung gilt nur für die Spuren, die der Nutzer im Panel gesehen hat (Spuren, nicht Kanäle).
   occupied=audioLayout(src,time.start,time.start+dur).occupied;
   if(split.occupied&&split.occupied.join(",")!==occupied.join(","))
    throw Error("Die Quelle hat "+occupied.length+" belegte Tonspuren, zugeordnet waren "+split.occupied.length+".");
   if(!hasClips(voice))throw Error("Stimme fehlt auf A"+(voice+1)+" der Quelle.");
   if(mix>=0&&(mix===voice||!hasClips(mix)))throw Error("Stream Mix fehlt auf A"+(mix+1)+" der Quelle.");
   var base="TON_"+name.replace(/^SHORT_/i,"")+" · ",stems=[],game=false;
   for(i=0;i<src.audioTracks.numTracks;i++)if(i!==voice&&i!==mix&&hasClips(i))game=true;
   if(game)stems.push({track:0,seq:stemClone(p,src,base+"Gameplay",function(n){return n!==voice&&n!==mix;},made)});
   stems.push({track:1,seq:stemClone(p,src,base+"Stimme",function(n){return n===voice;},made)});
   if(mix>=0)stems.push({track:5,seq:stemClone(p,src,base+"Stream Mix",function(n){return n===mix;},made)});
   openTimeline(p,seq);
   ensureAudioTracks(seq,mix>=0?6:3);
   started=true;
   removeAudio(seq,function(c){return key(c.projectItem)===main;});
   for(i=0;i<stems.length;i++)
    insertTimeSegment(seq.audioTracks[stems[i].track],stems[i].track,true,stems[i].seq.projectItem,true,time.start,dur,
     {start:0,end:dur,duration:dur,speed:1,reverse:false},fps,"A"+(stems[i].track+1));
   for(i=0;i<stems.length;i++){
    var tr=seq.audioTracks[stems[i].track],label="A"+(stems[i].track+1);
    if(tr.clips.numItems!==1||String(tr.clips[0].projectItem.nodeId)!==String(stems[i].seq.projectItem.nodeId)||
       Math.abs(seconds(tr.clips[0].start))>.55/fps||Math.abs(seconds(tr.clips[0].inPoint)-time.start)>.55/fps)throw Error("Ton auf "+label+" stimmt nicht.");
    if(tr.isMuted())tr.setMute(0);
    if(tr.isMuted())throw Error(label+" ist stumm.");
   }
   tidyStems(p,made);
   openTimeline(p,seq);
  }catch(e){
   if(e&&e.stageCleanupFailed)throw e;
   // Lieber der bisherige Gesamtton als ein Short mit fehlendem oder doppeltem Ton.
   openTimeline(p,seq);
   if(started){
    removeAudio(seq,function(c){return !!stemRole(c)||key(c.projectItem)===main;});
    if(nested(main))insertTimeSegment(seq.audioTracks[0],0,true,src.projectItem,true,time.start,dur,{start:0,end:dur,duration:dur,speed:1,reverse:false},fps,"A1");
    else seq.audioTracks[0].overwriteClip(excerpt(sourceItem(p,source),name+" A1",time.source,dur,false,true),"0");
   }
   for(i=0;i<made.length;i++)dropSequence(p,made[i]);
   notes.push("Tonspuren nicht getrennt, Gesamtton verwendet: "+errorText(e));
   return false;
  }
  var text="Ton getrennt: "+(game?"A1 Gameplay, ":"")+"A2 Stimme";
  if(mix>=0)text+=", A6 Stream Mix";
  // Stummschaltungen der Quelle bleiben erhalten. Hinweis, damit eine stille Spur nicht erst im Export auffällt.
  var silent=[];
  for(i=0;i<occupied.length;i++)if(src.audioTracks[occupied[i]].isMuted())silent.push("A"+(occupied[i]+1));
  notes.push(text+"."+(silent.length?" In der Quelle stumm und deshalb nicht zu hören: "+silent.join(", ")+".":""));
  return true;
 }
 function finish(pid,name,file,layers,audio,W,H,fps,blur,partner,timing,fromTimeline,split){
  var p=project(),i,j,before={},seq=null,notes=[];
  if(id(p)!==pid)throw Error("Projekt hat gewechselt. Das Projekt mit dem Quellclip öffnen und erneut erstellen.");
  for(i=0;i<p.sequences.numSequences;i++){
   before["id"+p.sequences[i].sequenceID]=true;
   if(p.sequences[i].name===name||(partner&&p.sequences[i].name===partner.name))throw Error("Sequenzname "+p.sequences[i].name+" ist bereits belegt. Die vorhandene Sequenz umbenennen oder einen anderen Titel wählen.");
  }
  var replay=null;
  try{
   if(fromTimeline){
    seq=fillNative(p,name,file,layers,audio,timing,W,H,fps,notes);
    openTimeline(p,seq);
   }else if(!partner){
    var r=layers[0];
    seq=makeReplay(p,{name:name,path:r.path,start:r.start,frames:r.frames,fps:fps,audio:!!audio[0]});
   }else{
    replay=makeReplay(p,partner);
    // XML preserves translated blur/crop effects when the host importer supports them.
    // Check actual new sequence objects; the importer return value alone is insufficient.
    var needsEffects=!!blur;
    for(i=0;i<layers.length;i++)if(layers[i]&&layers[i].crop.join(",")!=="0,0,1,1")needsEffects=true;
    var nativeTitles=false;for(i=0;i<layers.length;i++)if(layers[i]&&layers[i].nativeText)nativeTitles=true;
    if(needsEffects&&!nativeTitles){try{p.importFiles([file],true,p.rootItem,false);}catch(importError){}}
    for(i=0;i<p.sequences.numSequences;i++){
     var candidate=p.sequences[i];if(candidate.name===name&&!before["id"+candidate.sequenceID]&&candidate.sequenceID!==replay.sequenceID)seq=candidate;
    }
    if(seq){
     var populated=true;
     for(i=0;i<layers.length;i++)if(layers[i]&&(!seq.videoTracks[i]||!seq.videoTracks[i].clips.numItems))populated=false;
     if(!populated){seq.name=name+" (XML-Import)";seq=null;}
    }
    if(!seq)seq=fillNative(p,name,file,layers,audio,timing,W,H,fps,notes);
    openTimeline(p,seq);
   }
   if(partner){
    if(!replay)throw Error("Replay-Sequenz fehlt: "+partner.name);
    var rs=replay.getSettings(),rc=replay.videoTracks[0].clips;
    if(rc.numItems!==1||norm(rc[0].projectItem.getMediaPath())!==norm(partner.path)||Number(rs.videoFrameWidth)!==partner.w||Number(rs.videoFrameHeight)!==partner.h||
       Math.abs(254016000000/Number(replay.timebase)-partner.fps)>.02||
       Math.abs(seconds(rc[0].duration)-partner.frames/partner.fps)>.55/partner.fps)throw Error("Replay-Format oder Ausschnitt weicht von der Quelle ab.");
    // 0.1.9: OBS-Aufnahmen haben oft mehrere Tonspuren (Spiel, Mikro, Discord). Premiere legt dann
    // je Tonspur einen Audioclip an. Erwartet wird daher mindestens ein Clip der Quelle, nicht genau einer.
    var count=0,foreign=false;
    for(i=0;i<replay.audioTracks.numTracks;i++)for(j=0;j<replay.audioTracks[i].clips.numItems;j++){
     count++;var ai=replay.audioTracks[i].clips[j].projectItem;
     if(!ai||norm(ai.getMediaPath())!==norm(partner.path))foreign=true;
    }
    if(foreign||(partner.audio?count<1:count!==0))throw Error("Replay-Audio konnte nicht bestätigt werden ("+count+" Audioclips).");
    if(count>1)notes.push("Replay enthält "+count+" Tonspuren der Quelle.");
   }
   var settings=seq.getSettings();
   if(Number(settings.videoFrameWidth)!==W||Number(settings.videoFrameHeight)!==H||Math.abs(254016000000/Number(seq.timebase)-fps)>.02)throw Error("Format der Short-Sequenz stimmt nicht ("+settings.videoFrameWidth+"×"+settings.videoFrameHeight+" statt "+W+"×"+H+"). Erneut erstellen.");
   // 0.1.21: Textebenen zuletzt einrichten. Live brach die Schleife bei V4/V5 ab, die Item-Spur V8
   // blieb dadurch unbeschnitten in voller Größe über Gameplay und Branding liegen.
   var order=[];
   for(i=0;i<layers.length;i++)if(layers[i]&&!layers[i].nativeText)order.push(i);
   for(i=0;i<layers.length;i++)if(layers[i]&&layers[i].nativeText)order.push(i);
   for(var oi=0;oi<order.length;oi++){
    i=order[oi];
    var l=layers[i];
    var track=seq.videoTracks[i],clip=null,bad="";
    if(!track||track.clips.numItems!==1)bad="Unerwartete Belegung auf V"+(i+1);
    else{
     clip=track.clips[0];
     // 0.1.22: Premiere 26 liefert für MOGRT-Textebenen kein projectItem; sie werden über die Spur geprüft.
     if(!l.nativeText&&(!clip.projectItem||clip.projectItem.isOffline()||key(clip.projectItem)!==norm(l.path)))bad="Falsches Medium auf V"+(i+1);
     // 0.1.26: Standbilder mit Startversatz (Outro) auch nach dem XML-Import auf ihre Stelle prüfen.
     else if(l.still&&l.at&&!l.nativeText&&(function(){try{placeStill(clip,l.at,l.frames,fps,"V"+(i+1));return false;}catch(pe){bad=errorText(pe);return true;}})()){}
     else if(Math.abs(seconds(clip.duration)-l.frames/fps)>.55/fps)bad="Unerwartete Dauer auf V"+(i+1);
    }
    if(bad&&!l.nativeText)throw Error(bad);
    if(l.nativeText){
     // 0.1.22: Lässt sich die Textebene nicht prüfen oder positionieren, wird der Titel als Bild eingesetzt.
     var textError=bad;
     if(!textError)try{styleLayer(i,l,clip,blur,notes);}catch(te){textError=errorText(te);}
     if(!textError)continue;
     if(!l.fallback){notes.push("V"+(i+1)+" ("+l.label+") prüfen: "+textError);continue;}
     try{
      if(track)for(var k=track.clips.numItems-1;k>=0;k--)track.clips[k].remove(false,false);
      stillOnTrack(p,seq,i,l.fallback,l.frames,fps);
      l.nativeText=false;l.path=l.fallback;l.still=true;l.fellBack=true;
      styleLayer(i,l,track.clips[0],blur,notes);
      notes.push("V"+(i+1)+" ("+l.label+") als Bild eingesetzt: "+textError+".");
     }catch(fe){notes.push("V"+(i+1)+" ("+l.label+") prüfen: "+textError+" / "+errorText(fe));}
     continue;
    }
    try{styleLayer(i,l,clip,blur,notes);}
    catch(layerError){
     var why=errorText(layerError);
     if(l.label==="Items"||l.label==="Item-Rahmen"){try{clip.disabled=true;}catch(ignore){}notes.push("V"+(i+1)+" ("+l.label+") deaktiviert: "+why);}
     else notes.push("V"+(i+1)+" ("+(l.label||"Ebene")+") prüfen: "+why);
    }
   }
   // 0.1.14: Der XML-Import von Premiere übernimmt den Ton nicht in jedem Fall. Live beobachtet bei
   // Shorts mit Item-Box (V8/V9): Bild vollständig, Tonspur leer. Fehlende Quellen werden deshalb
   // wie im Ersatzweg fillNative direkt auf ihre Tonspur gelegt.
   if(partner||fromTimeline){
    for(i=0;i<audio.length;i++)if(audio[i]){
     var present=false;
     for(var t=0;t<seq.audioTracks.numTracks&&!present;t++)for(j=0;j<seq.audioTracks[t].clips.numItems;j++){
      var pc=seq.audioTracks[t].clips[j];
      if(pc.projectItem&&key(pc.projectItem)===norm(audio[i])){present=true;break;}
     }
     if(present)continue;
     if(nested(audio[i]))throw Error("Ton der Quell-Timeline fehlt im Short.");
     var at=seq.audioTracks[i];
     if(!at)throw Error("Tonspur A"+(i+1)+" fehlt im Short.");
     if(at.clips.numItems)throw Error("Tonspur A"+(i+1)+" ist bereits belegt.");
     if(!timing||!timing[i])throw Error("Tonbereich für A"+(i+1)+" fehlt.");
     at.overwriteClip(excerpt(sourceItem(p,audio[i]),name+" A"+(i+1),timing[i].start,timing[i].frames/fps,false,true),"0");
     notes.push("Ton auf A"+(i+1)+" direkt eingefügt.");
    }
   }
   // 0.1.9: Mehrspurige Quellen belegen ab ihrer Zielspur weitere Tonspuren. Geprüft wird daher, dass
   // jede erwartete Quelle vorkommt und keine fremden Medien im Short liegen.
   var wanted={},found={};
   for(i=0;i<audio.length;i++)if(audio[i])wanted[norm(audio[i])]=true;
   for(i=0;i<seq.audioTracks.numTracks;i++)for(j=0;j<seq.audioTracks[i].clips.numItems;j++){
    var ac=seq.audioTracks[i].clips[j],ap=key(ac.projectItem);
    if(!wanted[ap])throw Error("Fremder Ton auf A"+(i+1)+". Der Short darf nur den Ton der Quelle enthalten.");
    found[ap]=true;
   }
   for(var w in wanted)if(wanted.hasOwnProperty(w)&&!found[w])throw Error("Audio fehlt im Short: "+w);
   if(split&&audio[0]){
    // Bei einer Datei ist die Replay-Sequenz die Quelle; sie beginnt bei 0.
    var toneSource=fromTimeline?findSequence(p,String(audio[0]).slice(9)):replay;
    if(!toneSource)notes.push("Tonspuren nicht getrennt: Quell-Sequenz fehlt.");
    else splitAudio(p,seq,toneSource,audio[0],{start:fromTimeline?timing[0].start:0,source:timing[0].start,frames:timing[0].frames},split,name,fps,notes);
   }
   p.openSequence(seq.sequenceID);
   if(!p.activeSequence||p.activeSequence.sequenceID!==seq.sequenceID)throw Error("Der Short wurde angelegt, ließ sich aber nicht öffnen. Im Projektfenster doppelklicken.");
   notes.push("SDR/Rec.709 in den Sequenzeinstellungen prüfen.");
   var textItems={},fallbacks={};
   for(i=0;i<layers.length;i++)if(layers[i]){
    if(layers[i].nativeText){var tt=seq.videoTracks[i];if(tt&&tt.clips.numItems===1)textItems[i]=String(tt.clips[0].nodeId);}
    if(layers[i].fellBack)fallbacks[i]=layers[i].fallback;
   }
   return {id:String(seq.sequenceID),textItems:textItems,fallbacks:fallbacks,note:notes.join(" ")};
  }catch(e){throw Error((seq?seq.name+" ist angelegt. ":replay?replay.name+" ist angelegt. ":"")+"Bearbeitung unvollständig: "+errorText(e));}
 }
 function queueText(clip,changes,ops){
  var comps=clip.components;
  for(var i=0;i<comps.numItems;i++){
   var props=comps[i].properties;
   for(var j=0;j<props.numItems;j++){
    var pr=props[j],raw,doc;
    try{raw=pr.getValue();if(typeof raw!=="string"||raw.indexOf("mTextParam")<0)continue;doc=jsonParse(raw);}catch(ignore){continue;}
    if(!doc.mTextParam||!doc.mTextParam.mStyleSheet)continue;
    var sheet=doc.mTextParam.mStyleSheet,k;
    for(k in changes.sheet)if(changes.sheet.hasOwnProperty(k)){
     if(k==="mText")sheet.mText=changes.sheet[k];
     else sheet[k]={mParamValues:[[0,changes.sheet[k]]]};
    }
    for(k in changes.paragraph)if(changes.paragraph.hasOwnProperty(k))doc.mTextParam[k]=changes.paragraph[k];
    ops.push({old:raw,value:jsonStringify(doc),write:function(v){pr.setValue(v,1);if(pr.getValue()!==v)throw Error("Premiere übernimmt den Textstil nicht. Textebene in Eigenschaften bearbeiten.");}});
    return;
   }
  }
  throw Error("Diese Premiere-Version gibt die Texteigenschaft nicht ans Panel frei. Textebene in der Timeline auswählen und in Eigenschaften bearbeiten.");
 }
 function applyEdits(pid,sid,W,H,edits){
  var p=project(),s=p.activeSequence,ops=[],notes=[],i,j;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Der aktive Short hat gewechselt.");
  var settings=s.getSettings();
  if(Number(settings.videoFrameWidth)!==W||Number(settings.videoFrameHeight)!==H)throw Error("Sequenzformat passt nicht zur Vorlage.");
  function param(comp,re,v,label,optional){
   var pr=prop(comp,re);
   if(!pr&&optional){if(Number(v)&&label.indexOf('Proportionen')<0)notes.push(label+' fehlt.');return;}
   if(!pr)throw Error("Parameter fehlt: "+label);
   if(optional&&pr.isTimeVarying&&pr.isTimeVarying()){notes.push(label+' hat Keyframes.');return;}
   if(pr.isTimeVarying&&pr.isTimeVarying())throw Error("Parameter enthält manuelle Keyframes: "+label);
   var actual=pr.getValue();
   var same=v instanceof Array?actual&&Math.abs(actual[0]-v[0])<0.000001&&Math.abs(actual[1]-v[1])<0.000001:Math.abs(Number(actual)-Number(v))<0.00001;
   if(!same)ops.push({write:function(x){setValue(pr,x,label);},old:actual,value:v});
  }
  function duration(clip,value){
   var t=new Time();t.seconds=seconds(clip.start)+value;
   ops.push({old:clip.end,value:t,write:function(v){clip.end=v;if(Math.abs(seconds(clip.end)-seconds(v))>.001)throw Error("Titeldauer nicht übernommen.");}});
  }
  function graphic(item,target){
   if(!item.canChangeMediaPath()||!(new File(target)).exists)throw Error("Grafik kann nicht ersetzt werden: Datei fehlt oder Premiere erlaubt keinen Medienwechsel. Den Medienordner des Shorts prüfen.");
   var uses=0;
   for(var q=0;q<p.sequences.numSequences;q++){
    var tracks=p.sequences[q].videoTracks;
    for(var v=0;v<tracks.numTracks;v++)for(var n=0;n<tracks[v].clips.numItems;n++){
     var other=tracks[v].clips[n].projectItem;
     if(other&&String(other.nodeId)===String(item.nodeId))uses++;
    }
   }
   if(uses!==1)throw Error("Diese Grafik wird mehrfach verwendet. Gemeinsame Grafik zuerst in Premiere lösen.");
   ops.push({old:item.getMediaPath(),value:target,write:function(x){item.changeMediaPath(x,true);if(norm(item.getMediaPath())!==norm(x))throw Error("Grafikwechsel fehlgeschlagen.");}});
  }
  for(i=0;i<edits.length;i++){
   var e=edits[i],track=s.videoTracks[e.index],clip=track&&track.clips.numItems===1?track.clips[0]:null;
   if(track&&isTrackLocked(track))throw Error("Bildspur V"+(e.index+1)+" ist gesperrt. Spur zuerst entsperren.");
   // 0.1.23: Textebenen haben in Premiere 26 kein projectItem; sie werden über ihre nodeId erkannt.
   if(!clip||(e.nativeId?String(clip.nodeId)!==e.nativeId:(!clip.projectItem||key(clip.projectItem)!==norm(e.path))))throw Error("V"+(e.index+1)+" wurde umgeschnitten oder enthält ein anderes Medium.");
   var opt=e.optional||{},motion=component(clip,/ADBE Motion|\bMotion\b|\bBewegung\b/i),label="V"+(e.index+1)+" ";
   if(e.nativeStyle){try{queueText(clip,e.nativeStyle,ops);}catch(textError){notes.push("V"+(e.index+1)+": Text und Stil der Premiere-Textebene direkt in Premiere ändern (Eigenschaften oder Textwerkzeug).");}}
   // 0.1.25: Bei Einblend-Effekt werden Position, Skalierung und Deckkraft samt Keyframes neu gesetzt.
   // 0.1.26: Outro an seine Stelle am Ende rücken (repariert Shorts aus 0.1.25).
   if(e.at){try{placeStill(clip,e.at,e.frames,e.fps,label.replace(/ $/,""));}catch(pe){notes.push(errorText(pe));}delete e.duration;}
   if(e.animBase){
    (function(c,lab){ops.push({old:e.animOld,value:e.animBase,write:function(v){try{animate(c,v);}catch(ae){throw Error(lab+"Einblend-Effekt: "+errorText(ae));}}});})(clip,label);
    delete e.position;delete e.scale;delete e.scaleY;delete e.opacity;
   }
   if(e.position)param(motion,/^Position$/i,e.position,label+"Position",opt.position);
   if("scaleY" in e)param(motion,/uniform scale|einheitliche skalier|gleichm.*skalier|proportional skalier/i,!e.scaleY,label+"Proportionen",opt.scaleY);
   if(e.free&&("scale" in e||"scaleY" in e))param(motion,/scale width|skalierungsbreite|breite skalieren/i,e.widthScale*100,label+"Breite",opt.scale);
   if("scale" in e||"scaleY" in e)param(motion,/^(Scale|Scale Height|Skalierung|Skalieren|Skalierungshöhe|Höhe skalieren)$/i,e.heightScale*100,label+"Skalierung",opt.scale);
   if("opacity" in e)param(component(clip,/ADBE Opacity|Deckkraft/i),/^(Opacity|Deckkraft)$/i,e.opacity,label+"Deckkraft",opt.opacity);
   if("blur" in e){
    var bc=blurComponent(clip,e.blur>0);
    if(bc||e.blur)param(bc,BLUR_AMOUNT,e.blur,label+"Unschärfe",opt.blur);
   }
   if(e.tint)tintEdits(clip,e.tint,ops);
   if(e.rect){
    var r=e.rect,values=[r[0],r[1],1-r[0]-r[2],1-r[1]-r[3]],side=[/\b(left|links)\b/i,/\b(top|oben)\b/i,/\b(right|rechts)\b/i,/\b(bottom|unten)\b/i];
    var crop=component(clip,/ADBE Crop|\bCrop\b|Beschneiden|Zuschneiden/i)||motion;
    for(j=0;j<4;j++)param(crop,side[j],Math.max(0,values[j]*100),label+"Crop",opt.rect);
   }
   if(e.lumetri){
    var lcomp=lumetriComponent(e.index,clip,!opt.lumetri);
    if(!lcomp){if(!opt.lumetri)notes.push(label+"Lumetri-Farbe fehlt.");}
    else for(var lk in LC)if(LC.hasOwnProperty(lk)&&e.lumetri.hasOwnProperty(lk)){
     var lp=prop(lcomp,LC[lk]);if(!lp)continue;
     if(lp.isTimeVarying&&lp.isTimeVarying()){notes.push(label+"Lumetri "+lk+" hat Keyframes.");continue;}
     (function(pr,v){var old=pr.getValue();if(Math.abs(Number(old)-Number(v))>0.00001)ops.push({old:old,value:v,write:function(x){pr.setValue(x,1);}});})(lp,e.lumetri[lk]);
    }
   }
   if(e.duration)duration(clip,e.duration);
   if(e.replace)graphic(clip.projectItem,e.replace);
  }
  try{for(i=0;i<ops.length;i++)ops[i].write(ops[i].value);}
  catch(err){
   var failed=false;
   for(j=Math.min(i,ops.length-1);j>=0;j--)try{ops[j].write(ops[j].old);}catch(rollback){failed=true;}
   throw Error(err.message+(failed?" Rücknahme unvollständig; Timeline prüfen.":""));
  }
  return {note:notes.join(' ')};
 }
 function relink(pid,sid,oldPath,newPath){
  var p=project(),seq=p.activeSequence;
  if(id(p)!==pid||!seq||String(seq.sequenceID)!==sid)throw Error("Der Short ist nicht aktiv. Den Short öffnen, der aktualisiert werden soll.");
  // 0.1.30: Der Titel liegt seit 0.1.24 auf V5 (davor V4). Gesucht wird die Spur mit der ursprünglichen
  // Titelgrafik; bisher war V4 fest vorgegeben, dort liegt inzwischen das Branding.
  var item=null,foundTrack=null,foundIndex=-1;
  for(var i=0;i<seq.videoTracks.numTracks&&!item;i++){
   var clips=seq.videoTracks[i].clips;
   if(clips.numItems===1&&clips[0].projectItem&&norm(clips[0].projectItem.getMediaPath())===norm(oldPath)){item=clips[0].projectItem;foundTrack=seq.videoTracks[i];foundIndex=i;}
  }
  if(foundTrack&&isTrackLocked(foundTrack))throw Error("Bildspur V"+(foundIndex+1)+" ist gesperrt. Spur zuerst entsperren.");
  if(!item||!item.canChangeMediaPath())throw Error("Titelgrafik nicht gefunden oder nicht neu verknüpfbar. Den Titel über die Live-Bearbeitung ändern.");
  item.changeMediaPath(newPath,true);if(norm(item.getMediaPath())!==norm(newPath))throw Error("Titeländerung fehlgeschlagen.");
  return true;
 }
 // 0.2.4: Alle Medienpfade des geöffneten Projekts (samt Unterordnern) für „Medienordner aufräumen“:
 // was hier steht, wird nie gelöscht.
 function isSyntheticItem(item){
  try{if(item.isSequence&&item.isSequence())return true;}catch(ignore){}
  try{if(typeof item.isAdjustmentLayer==="function"&&item.isAdjustmentLayer())return true;}catch(ignore){}
  try{if(typeof item.canChangeMediaPath==="function"&&!item.canChangeMediaPath())return true;}catch(ignore){}
  return false;
 }
 function mediaPaths(strict){
  var p=project(),out=[],seen={};
  function walk(item,depth){
   if(!item||depth>50){if(strict)throw Error("Projektbaum unvollständig.");return;}
   var kids=item.children,i,m="";
   if(kids&&kids.numItems>0){for(i=0;i<kids.numItems;i++)walk(kids[i],depth+1);return;}
   if(item.type===2||item.type===3){
    if(strict&&(!kids||typeof kids.numItems!=="number"))throw Error("Projektordner nicht lesbar.");
    return;
   }
   try{m=String(item.getMediaPath()||"");}catch(e){if(strict)throw Error("Medienpfad nicht lesbar.");m="";}
   if(strict&&!m&&!isSyntheticItem(item))throw Error("Medienprüfung unvollständig. Keine Dateien verändert.");
   if(m&&!nested(m)&&!seen[norm(m)]){seen[norm(m)]=true;out.push(m);}
  }
  walk(p.rootItem,0);
  return out;
 }
 function pick(mode,arg){
  var f;if(mode==="folder")f=Folder.selectDialog("Dauerhaften Medienordner auswählen");
  else if(mode==="video")f=File.openDialog("Videodatei auswählen",undefined,false);
  else if(mode==="open")f=File.openDialog("Datei auswählen","*."+arg,false);
  else f=(new File(arg)).saveDlg("Preset als JSON speichern","*.json");
  return f?f.fsName:null;
 }
 // 0.1.27: Premiere 26 gibt Schrift, Text und Stil von Textebenen nicht ans Panel frei. Ändert man sie
 // im Panel, ersetzt das Panel die Textebene durch die Bild-Fassung; danach ist alles live änderbar.
 function toImage(pid,sid,i,nativeId,file,frames,fps,l){
  var p=project(),s=p.activeSequence;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Der aktive Short hat gewechselt.");
  var track=s.videoTracks[i];
  if(!track||track.clips.numItems!==1)throw Error("V"+(i+1)+" wurde umgeschnitten.");
  if(isTrackLocked(track))throw Error("Bildspur V"+(i+1)+" ist gesperrt. Spur zuerst entsperren.");
  if(!(new File(file)).exists)throw Error("Ersatzgrafik fehlt: "+file);
  var old=track.clips[0];
  if(nativeId?String(old.nodeId)!==String(nativeId):(old.projectItem&&!/\.mogrt$/i.test(String(old.projectItem.getMediaPath()))))throw Error("V"+(i+1)+" enthält keine Textebene des Panels mehr.");
  old.remove(false,false);
  stillOnTrack(p,s,i,file,frames,fps);
  var notes=[];
  styleLayer(i,{pos:l.pos,scale:l.scale,opacity:l.opacity,crop:[0,0,1,1],anim:l.anim||null},s.videoTracks[i].clips[0],0,notes);
  return {note:notes.join(" ")};
 }
 // 0.2.0: Zoom-Bibliothek über eigenen Effekt „Transformieren“ (ADBE Geometry2) statt „Bewegung“,
 // damit applyEdits() (Live-Bearbeitung) und animate() unberührt bleiben.
 var TRANSFORM=/ADBE Geometry2|\bTransform\b|\bTransformieren\b/i,TRANSFORM_NAMES=["Transform","Transformieren"];
 // 0.2.1: Der Effekt „Transform“ hat kein „Scale“ wie „Motion“, sondern „Uniform Scale“ (Häkchen, standardmäßig aus),
 // „Scale Height“ und „Scale Width“ (live in Premiere 26 geprüft). Gezoomt wird über die Höhe bei eingeschaltetem Uniform Scale.
 var TF_SCALE=/^(Scale Height|Skalierungshöhe|Höhe skalieren|Scale|Skalierung|Skalieren)$/i,TF_UNIFORM=/^(Uniform Scale|Einheitliche Skalierung|Gleichmäßige Skalierung|Proportional skalieren)$/i;
 function isTrackLocked(track){
  try{
   if(typeof track.isLocked==="function")return !!track.isLocked();
   if(typeof track.locked==="boolean")return track.locked;
  }catch(ignore){}
  return false;
 }
 function transformComponent(index,clip,create){
  var c=component(clip,TRANSFORM);
  if(!c&&create&&addEffect(index,TRANSFORM_NAMES,clip))c=component(clip,TRANSFORM);
  return c;
 }
 function cropAnchorFromClip(clip){
  var c=component(clip,CROP);if(!c)return null;
  var side=[/\b(left|links)\b/i,/\b(top|oben)\b/i,/\b(right|rechts)\b/i,/\b(bottom|unten)\b/i],vals=[],i,pr;
  for(i=0;i<4;i++){pr=prop(c,side[i]);if(!pr)return null;vals.push(Number(pr.getValue())||0);}
  if(vals[0]<=0.01&&vals[1]<=0.01&&vals[2]<=0.01&&vals[3]<=0.01)return null;
  var l=vals[0]/100,t=vals[1]/100,r=vals[2]/100,b=vals[3]/100,w=1-l-r,h=1-t-b;
  if(w<=0.001||h<=0.001)return null;
  return [l+w/2,t+h/2];
 }
 function keySec(k){return (k&&typeof k==="object"&&typeof k.seconds!=="undefined")?Number(k.seconds):Number(k);}
 function findKeyNear(pr,t){
  if(typeof pr.getKeys!=="function")return t;
  try{
   var list=pr.getKeys(),i,best=null,bestDiff=0.003;
   if(list&&list.length){
    for(i=0;i<list.length;i++){
     var diff=Math.abs(keySec(list[i])-t);
     if(diff<bestDiff){bestDiff=diff;best=list[i];}
    }
   }
   if(best!==null)return best;
  }catch(ignore){}
  return t;
 }
 // 0.2.3: Keyframe-Zeiten eines anderen, gleichartigen Effekts (gleiche Spur, gleicher param) bleiben erhalten.
 function nearAny(t,list){
  if(!list||!list.length)return false;
  var v=Number(t),i;
  for(i=0;i<list.length;i++)if(Math.abs(keySec(list[i])-v)<0.003)return true;
  return false;
 }
 function trySetInterpolation(pr,t,mode){
  if(typeof pr.setInterpolationTypeAtKey!=="function")return false;
  var code=mode==="hold"?4:mode==="bezier"?5:0;
  try{pr.setInterpolationTypeAtKey(t,code,1);return true;}catch(ignore){return false;}
 }
 function playhead(){
  var p=project(),s=p.activeSequence;
  if(!s)return {projectId:id(p),projectName:p.name,seqId:null,seqName:"",isShort:false,playhead:0,fps:60,tracks:{}};
  if(typeof s.getPlayerPosition!=="function")throw Error("Premiere liefert keine Playhead-Position (getPlayerPosition fehlt).");
  var pos=seconds(s.getPlayerPosition());
  var fps=254016000000/Number(s.timebase);
  if(!isFinite(fps)||fps<=0)fps=60;
  var tracks={},ti,tr,c;
  for(ti=0;ti<12;ti++){
   tr=s.videoTracks[ti];
   if(!tr){tracks[ti]={exists:false};continue;}
   c=tr.clips.numItems===1?tr.clips[0]:null;
   var cap=c,ci;
   if(!cap){
    for(ci=0;ci<tr.clips.numItems;ci++){
     var cc=tr.clips[ci];
     if(seconds(cc.start)<=pos+0.002&&seconds(cc.end)>pos+0.0001){cap=cc;break;}
    }
   }
   tracks[ti]={
    exists:true,
    locked:isTrackLocked(tr),
    clipCount:tr.clips.numItems,
    clip:c?{nodeId:String(c.nodeId||""),start:seconds(c.start),end:seconds(c.end),inPoint:c.inPoint?seconds(c.inPoint):0,duration:c.duration?seconds(c.duration):(seconds(c.end)-seconds(c.start))}:null,
    clipAtPlayhead:cap?{nodeId:String(cap.nodeId||""),start:seconds(cap.start),end:seconds(cap.end),inPoint:cap.inPoint?seconds(cap.inPoint):0,duration:cap.duration?seconds(cap.duration):(seconds(cap.end)-seconds(cap.start))}:null
   };
  }
  // 0.2.2: Bildgröße für das Flash-Standbild.
  var fw=1080,fh=1920;
  try{var st=s.getSettings();if(st&&st.videoFrameWidth){fw=Number(st.videoFrameWidth);fh=Number(st.videoFrameHeight);}}catch(ignore){}
  return {projectId:id(p),projectName:p.name,seqId:String(s.sequenceID),seqName:String(s.name),isShort:/^SHORT_/i.test(String(s.name)),playhead:pos,fps:fps,frameWidth:fw,frameHeight:fh,tracks:tracks};
 }
 function zoom(pid,sid,auftrag){
  var p=project(),s=p.activeSequence,i,j;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Der aktive Short hat gewechselt. Ansicht aktualisieren und erneut versuchen.");
  var ti=auftrag.trackIndex,label="V"+(ti+1),track=s.videoTracks[ti];
  if(!track)throw Error("Bildspur "+label+" fehlt im aktiven Short.");
  if(isTrackLocked(track))throw Error("Bildspur "+label+" ist gesperrt. Spur zuerst entsperren.");
  if(track.clips.numItems!==1)throw Error("Auf "+label+" muss genau ein Clip liegen (gefunden: "+track.clips.numItems+").");
  var clip=track.clips[0];
  if(auftrag.clipNodeId&&String(clip.nodeId)!==String(auftrag.clipNodeId))throw Error("Clip auf "+label+" hat sich geändert. Ansicht aktualisieren.");
  var tf=transformComponent(ti,clip,true);
  if(!tf)throw Error("Effekt „Transformieren“ konnte auf "+label+" nicht hinzugefügt werden. Effekt „Transformieren“ manuell auf den Clip legen und erneut versuchen (kein Fallback auf Bewegung).");
  if(auftrag.param==="position")return shakeOn(tf,clip,label,auftrag);
  var sc=prop(tf,TF_SCALE);
  if(!sc)throw Error("Parameter „Scale Height“ im Effekt „Transform“ auf "+label+" fehlt.");
  var notes=[],anchorOps=[],added=[],wasVarying=!!(sc.isTimeVarying&&sc.isTimeVarying()),oldScale=sc.getValue();
  var uni=prop(tf,TF_UNIFORM),oldUni=null;
  if(uni&&!uni.getValue()){
   oldUni=uni.getValue();
   try{uni.setValue(true,1);}catch(ue){oldUni=null;}
   if(!uni.getValue())notes.push("„Uniform Scale“ in „Transform“ auf "+label+" ließ sich nicht einschalten; bitte das Häkchen setzen, sonst wird nur die Höhe gezoomt.");
  }else if(!uni)notes.push("„Uniform Scale“ in „Transform“ auf "+label+" nicht gefunden; Zoom wirkt evtl. nur auf die Höhe.");
  var targetAnchor=auftrag.anchor||(auftrag.role==="face"?cropAnchorFromClip(clip):null);
  if(targetAnchor&&targetAnchor.length===2){
   var ap=prop(tf,/^(Anchor Point|Ankerpunkt)$/i),po=prop(tf,/^Position$/i);
   if(ap&&po&&!(ap.isTimeVarying&&ap.isTimeVarying())&&!(po.isTimeVarying&&po.isTimeVarying())){
    var oldAp=ap.getValue(),oldPo=po.getValue();
    // 0.2.1: Liefert Premiere Pixel statt Anteilen (Effect Controls zeigen 960/540), auf Pixel umrechnen.
    // Der Ankerpunkt eines unveränderten „Transform“ liegt in der Clipmitte, die Bildgröße ist also 2 × Ankerpunkt.
    // Steht er schon woanders (früherer Facecam-Zoom), bleibt er dort: Ziel ist dieselbe Crop-Mitte.
    var pixels=oldAp&&oldAp.length===2&&(Number(oldAp[0])>1.5||Number(oldAp[1])>1.5),keepAnchor=false;
    if(pixels){
     var fw=Math.round(oldAp[0]*2),fh=Math.round(oldAp[1]*2),sizes=[[1920,1080],[2560,1440],[1280,720],[3840,2160],[1080,1920],[1440,2560],[2560,1080],[3440,1440],[1600,900],[1366,768]],centred=false;
     for(j=0;j<sizes.length;j++)if(sizes[j][0]===fw&&sizes[j][1]===fh)centred=true;
     if(centred)targetAnchor=[targetAnchor[0]*fw,targetAnchor[1]*fh];else keepAnchor=true;
    }
    if(!keepAnchor)try{
     anchorOps.push({pr:ap,old:oldAp,label:"Ankerpunkt"});
     setValue(ap,targetAnchor,"Transformieren-Ankerpunkt");
     anchorOps.push({pr:po,old:oldPo,label:"Position"});
     setValue(po,targetAnchor,"Transformieren-Position");
    }catch(ae){
     for(j=anchorOps.length-1;j>=0;j--)try{anchorOps[j].pr.setValue(anchorOps[j].old,1);}catch(ignore){}
     anchorOps=[];
     notes.push("Facecam-Ankerpunkt in „Transformieren“ konnte nicht gesetzt werden ("+errorText(ae)+"); Zoom skaliert um die Clipmitte.");
    }
   }else if(auftrag.role==="face"){
    notes.push("Ankerpunkt/Position in „Transformieren“ nicht verfügbar; Facecam-Zoom skaliert um die Clipmitte.");
   }
  }
  try{
   if(!wasVarying&&typeof sc.setTimeVarying==="function")sc.setTimeVarying(true);
   for(i=0;i<auftrag.keys.length;i++){
    var k=auftrag.keys[i];
    sc.addKey(k.time);
    added.push(k.time);
    sc.setValueAtKey(k.time,k.value,1);
    if(typeof sc.getValueAtKey==="function"){
     var actual=sc.getValueAtKey(k.time);
     if(Math.abs(Number(actual)-Number(k.value))>=0.055)throw Error("Premiere übernimmt Zoom-Keyframe bei "+k.time.toFixed(2)+" s nicht.");
    }
    if(k.interp)trySetInterpolation(sc,k.time,k.interp);
   }
  }catch(err){
   var failed=false;
   try{
    if(!wasVarying){
     if(typeof sc.setTimeVarying==="function")sc.setTimeVarying(false);
     sc.setValue(oldScale,1);
    }else if(typeof sc.removeKey==="function"){
     for(j=added.length-1;j>=0;j--){if(nearAny(added[j],auftrag.keepKeys))continue;try{sc.removeKey(findKeyNear(sc,added[j]));}catch(rk){failed=true;}}
    }else{failed=true;}
   }catch(rb){failed=true;}
   for(j=anchorOps.length-1;j>=0;j--)try{anchorOps[j].pr.setValue(anchorOps[j].old,1);}catch(ab){failed=true;}
   if(oldUni!==null)try{uni.setValue(oldUni,1);}catch(ub){failed=true;}
   throw Error(errorText(err)+(failed?" Rücknahme unvollständig; Timeline prüfen.":""));
  }
  return {clipNodeId:String(clip.nodeId||""),note:notes.join(" ")};
 }
 function unzoom(pid,sid,auftrag){
  var p=project(),s=p.activeSequence,i;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Der aktive Short hat gewechselt. Den passenden Short öffnen.");
  var ti=auftrag.trackIndex,label="V"+(ti+1),track=s.videoTracks[ti];
  if(!track)throw Error("Bildspur "+label+" fehlt im aktiven Short.");
  if(isTrackLocked(track))throw Error("Bildspur "+label+" ist gesperrt. Spur zuerst entsperren.");
  if(track.clips.numItems!==1)throw Error("Auf "+label+" liegt kein eindeutiger Clip mehr.");
  var clip=track.clips[0];
  if(auftrag.clipNodeId&&String(clip.nodeId)!==String(auftrag.clipNodeId))throw Error("Clip auf "+label+" hat sich geändert.");
  var tf=transformComponent(ti,clip,false);
  if(!tf)throw Error("Effekt „Transformieren“ auf "+label+" nicht gefunden.");
  if(auftrag.param==="position")return unshake(tf,label,auftrag);
  var sc=prop(tf,TF_SCALE);
  if(!sc)throw Error("Parameter „Scale Height“ in „Transform“ auf "+label+" fehlt.");
  if(typeof sc.removeKey!=="function"){
   if((auftrag.remainingCount||0)===0){
    if(sc.isTimeVarying&&sc.isTimeVarying())sc.setTimeVarying(false);
    setValue(sc,100,"Transformieren-Skalierung");
    return {cleared:true,remaining:0,note:"Premiere unterstützt removeKey nicht; Transformieren-Skalierung wurde auf 100 % zurückgesetzt."};
   }
   throw Error("Premiere unterstützt removeKey nicht. Einzelne Keyframes direkt in „Transform → Scale Height“ entfernen.");
  }
  var keys=auftrag.keys||[];
  for(i=keys.length-1;i>=0;i--){
   if(nearAny(keys[i],auftrag.keepKeys))continue;
   try{sc.removeKey(findKeyNear(sc,keys[i]));}catch(ignore){}
  }
  var leftCount=auftrag.remainingCount||0;
  if(typeof sc.getKeys==="function"){
   try{var rem=sc.getKeys();leftCount=rem?rem.length:0;}catch(ignore){}
  }
  if(leftCount===0){
   if(sc.isTimeVarying&&sc.isTimeVarying())sc.setTimeVarying(false);
   setValue(sc,100,"Transformieren-Skalierung");
  }
  return {cleared:leftCount===0,remaining:leftCount,note:""};
 }
 // 0.2.2: Shake = Keyframes auf „Transform → Position“. Der Plan liefert Versätze in Anteilen der Bildgröße;
 // ausgehend von der aktuellen Position. Liefert Premiere Pixel (Ankerpunkt 960/540), wird mit der Bildgröße
 // (2 × Ankerpunkt eines unveränderten Transform) umgerechnet.
 function positionBase(po){
  if(!(po.isTimeVarying&&po.isTimeVarying()))return po.getValue();
  try{var ks=po.getKeys();if(ks&&ks.length)return po.getValueAtKey(ks[0]);}catch(ignore){}
  return po.getValue();
 }
 function shakeOn(tf,clip,label,auftrag){
  var po=prop(tf,/^Position$/i),ap=prop(tf,/^(Anchor Point|Ankerpunkt)$/i),i,j;
  if(!po)throw Error("Parameter „Position“ im Effekt „Transform“ auf "+label+" fehlt.");
  var wasVarying=!!(po.isTimeVarying&&po.isTimeVarying()),base=positionBase(po),added=[];
  base=[Number(base[0]),Number(base[1])];
  var fx=1,fy=1;
  if(base[0]>1.5||base[1]>1.5){
   var av=ap?ap.getValue():null;
   fx=av&&Number(av[0])>1.5?Number(av[0])*2:1920;fy=av&&Number(av[1])>1.5?Number(av[1])*2:1080;
  }
  try{
   if(!wasVarying&&typeof po.setTimeVarying==="function")po.setTimeVarying(true);
   for(i=0;i<auftrag.keys.length;i++){
    var k=auftrag.keys[i],v=[base[0]+k.value[0]*fx,base[1]+k.value[1]*fy];
    po.addKey(k.time);added.push(k.time);
    po.setValueAtKey(k.time,v,1);
    if(typeof po.getValueAtKey==="function"){
     var a=po.getValueAtKey(k.time),tol=fx>1?0.6:0.0011;
     if(!a||Math.abs(Number(a[0])-v[0])>tol||Math.abs(Number(a[1])-v[1])>tol)throw Error("Premiere übernimmt Shake-Keyframe bei "+k.time.toFixed(2)+" s nicht.");
    }
    if(k.interp)trySetInterpolation(po,k.time,k.interp);
   }
  }catch(err){
   var failed=false;
   try{
    if(!wasVarying){if(typeof po.setTimeVarying==="function")po.setTimeVarying(false);po.setValue(base,1);}
    else if(typeof po.removeKey==="function"){for(j=added.length-1;j>=0;j--){if(nearAny(added[j],auftrag.keepKeys))continue;try{po.removeKey(findKeyNear(po,added[j]));}catch(rk){failed=true;}}}
    else failed=true;
   }catch(rb){failed=true;}
   throw Error(errorText(err)+(failed?" Rücknahme unvollständig; Timeline prüfen.":""));
  }
  return {clipNodeId:String(clip.nodeId||""),base:base,note:""};
 }
 function unshake(tf,label,auftrag){
  var po=prop(tf,/^Position$/i),i;
  if(!po)throw Error("Parameter „Position“ in „Transform“ auf "+label+" fehlt.");
  var base=auftrag.base||positionBase(po),keys=auftrag.keys||[];
  if(typeof po.removeKey!=="function"){
   if((auftrag.remainingCount||0)===0){if(po.isTimeVarying&&po.isTimeVarying())po.setTimeVarying(false);po.setValue(base,1);return {cleared:true,remaining:0,note:"Premiere unterstützt removeKey nicht; Position wurde zurückgesetzt."};}
   throw Error("Premiere unterstützt removeKey nicht. Shake-Keyframes direkt in „Transform → Position“ entfernen.");
  }
  for(i=keys.length-1;i>=0;i--){if(nearAny(keys[i],auftrag.keepKeys))continue;try{po.removeKey(findKeyNear(po,keys[i]));}catch(ignore){}}
  var left=auftrag.remainingCount||0;
  if(typeof po.getKeys==="function")try{var rem=po.getKeys();left=rem?rem.length:0;}catch(ignore){}
  if(left===0){if(po.isTimeVarying&&po.isTimeVarying())po.setTimeVarying(false);po.setValue(base,1);}
  return {cleared:left===0,remaining:left,note:""};
 }
 // 0.2.2: Flash = weißes Vollbild (vom Panel als TGA im Medienordner abgelegt) auf eigener Spur über allem,
 // Deckkraft per Keyframes 0 → Stärke → 0. Die Spur wird bei Bedarf angelegt.
 function flash(pid,sid,auftrag){
  var p=project(),s=p.activeSequence,i,j;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Der aktive Short hat gewechselt. Ansicht aktualisieren und erneut versuchen.");
  var fps=254016000000/Number(s.timebase);if(!isFinite(fps)||fps<=0)fps=60;
  var ti=auftrag.trackIndex,label="V"+(ti+1),at=Number(auftrag.timelineStart),dur=Number(auftrag.duration);
  ensureTracks(s,ti+1);
  var track=s.videoTracks[ti];
  if(isTrackLocked(track))throw Error("Bildspur "+label+" ist gesperrt. Spur zuerst entsperren.");
  var before=[];
  for(i=0;i<track.clips.numItems;i++){
   var c=track.clips[i],cs=seconds(c.start),ce=seconds(c.end);
   if(at<ce-0.001&&cs<at+dur-0.001)throw Error("Auf "+label+" liegt an dieser Stelle schon ein Flash oder Asset. Playhead versetzen.");
   before.push(String(c.nodeId));
  }
  var item=sourceItem(p,auftrag.file);
  // Standbilder kommen mit der Premiere-Standarddauer; vorher auf die Flash-Dauer kürzen (Ticks!), damit nichts
  // Späteres auf der Spur überschrieben wird.
  try{if(typeof item.setOutPoint==="function")item.setOutPoint(ticks(dur),4);}catch(ignore){}
  var t=new Time();t.seconds=at;
  track.overwriteClip(item,t);
  var clip=null;
  for(i=0;i<track.clips.numItems;i++)if(Math.abs(seconds(track.clips[i].start)-at)<0.6/fps){clip=track.clips[i];break;}
  if(!clip)throw Error("Flash konnte auf "+label+" nicht eingefügt werden.");
  try{
   var lost=0;
   for(j=0;j<before.length;j++){var found=false;for(i=0;i<track.clips.numItems;i++)if(String(track.clips[i].nodeId)===before[j])found=true;if(!found)lost++;}
   if(lost)throw Error("Der Flash hat "+lost+" späteren Flash auf "+label+" überschrieben. In Premiere mit Strg+Z zurücknehmen.");
   placeStill(clip,Math.round(at*fps),Math.max(1,Math.round(dur*fps)),fps,"Flash auf "+label);
   var oc=component(clip,/ADBE Opacity|Deckkraft|Opacity/i),op=prop(oc,/^(Opacity|Deckkraft)$/i);
   if(!op)throw Error("Deckkraft des Flash-Bildes nicht gefunden.");
   var t0=seconds(clip.inPoint)||0;
   if(typeof op.setTimeVarying==="function")op.setTimeVarying(true);
   for(i=0;i<auftrag.keys.length;i++){
    var k=auftrag.keys[i],kt=t0+k.time;
    op.addKey(kt);op.setValueAtKey(kt,k.value,1);
    if(typeof op.getValueAtKey==="function"&&Math.abs(Number(op.getValueAtKey(kt))-k.value)>=0.055)throw Error("Premiere übernimmt Flash-Deckkraft bei "+k.time.toFixed(2)+" s nicht.");
   }
  }catch(err){
   try{clip.remove(false,false);}catch(ignore){}
   throw err;
  }
  return {clipNodeId:String(clip.nodeId||""),note:""};
 }
 function unflash(pid,sid,auftrag){
  var p=project(),s=p.activeSequence,i;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Der aktive Short hat gewechselt. Den passenden Short öffnen.");
  var ti=auftrag.trackIndex,label="V"+(ti+1),track=s.videoTracks[ti];
  if(!track)return {cleared:true,remaining:0,note:"Spur "+label+" gibt es nicht mehr; Flash war schon entfernt."};
  if(isTrackLocked(track))throw Error("Bildspur "+label+" ist gesperrt. Spur zuerst entsperren.");
  for(i=0;i<track.clips.numItems;i++)if(String(track.clips[i].nodeId)===String(auftrag.clipNodeId)){track.clips[i].remove(false,false);return {cleared:true,remaining:0,note:""};}
  return {cleared:true,remaining:0,note:"Flash auf "+label+" war schon entfernt."};
 }
 // Erst hinter allen vorhandenen Clips platzieren, dann auf die geprüfte Lücke verschieben.
 function meme(pid,sid,job){return overlay(pid,sid,job,11);}
 function asset(pid,sid,job){
  if(!job||!/[.]png$/i.test(job.file)||nested(job.file))throw Error("PNG-Datei auswählen.");
  return overlay(pid,sid,job,12);
 }
 function overlay(pid,sid,job,number){
  var label="V"+number,kind=number===12?"Asset":"Meme";
  var p=project(),s=p.activeSequence,i;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(s.name))throw Error("Aktiven Short prüfen.");
  var fps=254016000000/Number(s.timebase),scale=Number(job.scale),y=Number(job.y);
  if(!(fps>0&&isFinite(fps)&&job.at>=0&&isFinite(job.at)&&job.duration>=0.1&&job.duration<=60&&scale>=1&&scale<=1000&&y>=0&&y<=1))
   throw Error("Ungültige Einfügewerte.");
  var start=Math.round(job.at*fps),frames=Math.max(1,Math.round(job.duration*fps)),stage=start;
  ensureTracks(s,number);
  var track=s.videoTracks[number-1];
  if(isTrackLocked(track))throw Error(label+" ist gesperrt.");
  var spans=[];
  for(i=0;i<track.clips.numItems;i++){
   var other=track.clips[i],a=Math.round(seconds(other.start)*fps),b=Math.round(seconds(other.end)*fps);
   if(!isFinite(a)||!isFinite(b)||b<=a)throw Error("Clipgrenzen auf "+label+" prüfen.");
   spans.push({a:a,b:b});
   stage=Math.max(stage,b);
  }
  spans.sort(function(x,y){return x.a-y.a;});
  for(i=0;i<spans.length;i++){
   var span=spans[i];
   if(start<span.b&&span.a<start+frames){
    if(number===11&&job.nextGap===true)start=span.b;
    else throw Error(label+" belegt von "+(span.a/fps).toFixed(2)+" bis "+(span.b/fps).toFixed(2)+" s. "+(number===11?"Nächste freie Lücke wählen oder Abspielkopf verschieben.":"Dauer kürzen oder Abspielkopf verschieben."));
   }
  }
  var item=sourceItem(p,job.file),video=/\.(mp4|mov|webm)$/i.test(job.file),animated=video||/\.gif$/i.test(job.file);
  if(video){
   var reqSec=frames/fps,srcDur=0;
   try{
    if(typeof item.getOutPoint==="function"){
     var outT=item.getOutPoint(1);
     if(outT&&isFinite(seconds(outT))&&seconds(outT)>0)srcDur=seconds(outT);
    }
   }catch(ignore){}
   var subDur=srcDur>0?Math.min(reqSec,srcDur):reqSec;
   item=excerpt(item,"Meme",0,subDur,true,false);
   try{
    if(typeof item.moveBin==="function"&&p.rootItem){
     var bin=null,rk=p.rootItem.children;
     if(rk)for(i=0;i<rk.numItems;i++)if(rk[i].type===2&&String(rk[i].name)==="TRIPPY Memes"){bin=rk[i];break;}
     if(!bin&&typeof p.rootItem.createBin==="function")bin=p.rootItem.createBin("TRIPPY Memes");
     if(bin)item.moveBin(bin);
    }
   }catch(ignore){}
  }
  var t=new Time();t.seconds=stage/fps;
  var count=track.clips.numItems;
  track.overwriteClip(item,t);
  if(track.clips.numItems!==count+1)throw Error("Einfügen auf "+label+" konnte nicht bestätigt werden. Timeline prüfen.");
  var clip=track.clips[count];
  if(Math.abs(seconds(clip.start)-t.seconds)>.55/fps)throw Error("Position auf "+label+" prüfen und bei Bedarf Strg+Z verwenden.");
  var actualFrames=frames;
  try{
   if(animated){
    var insertedDur=seconds(clip.end)-seconds(clip.start);
    if(isFinite(insertedDur)&&insertedDur>0&&insertedDur<frames/fps-0.55/fps)actualFrames=Math.max(1,Math.round(insertedDur*fps));
   }
   placeStill(clip,stage,actualFrames,fps,kind);
   var motion=component(clip,MOTION);
   setValue(prop(motion,SCALE),scale,"Skalierung");
   setValue(prop(motion,/^Position$/i),[0.5,y],"Position");
   if(stage!==start){
    var delta=new Time();delta.seconds=(start-stage)/fps;
    clip.move(delta);
    if(Math.abs(seconds(clip.start)-start/fps)>.55/fps||Math.abs(seconds(clip.end)-(start+actualFrames)/fps)>.55/fps)
     throw Error("Premiere konnte das "+kind+" nicht in die Lücke auf "+label+" verschieben.");
   }
  }catch(err){
   try{clip.remove(false,false);}catch(rollback){throw Error(errorText(err)+" Rücknahme fehlgeschlagen. "+label+" prüfen.");}
   throw err;
  }
  return {clipNodeId:String(clip.nodeId||""),scale:scale,y:y,start:start/fps,duration:actualFrames/fps};
 }
 function memeScale(pid,sid,job){return scaleOverlay(pid,sid,job,11);}
 function memeDuration(pid,sid,job){return overlayDuration(pid,sid,job,11);}
 function assetDuration(pid,sid,job){return overlayDuration(pid,sid,job,12);}
 function overlayDuration(pid,sid,job,number){
  var p=project(),s=p.activeSequence,i,label="V"+number,kind=number===12?"Asset":"Meme";
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(s.name))throw Error("Aktiven Short prüfen.");
  var fps=254016000000/Number(s.timebase),dur=Number(job&&job.duration);
  if(!(fps>0&&isFinite(fps)&&dur>=0.1&&dur<=60))throw Error("Dauer 0,1–60 s wählen.");
  var track=s.videoTracks[number-1],clip=null;
  if(track&&track.clips&&job&&job.clipNodeId){
   for(i=0;i<track.clips.numItems;i++)if(String(track.clips[i].nodeId)===String(job.clipNodeId)){clip=track.clips[i];break;}
  }
  if(!clip)throw Error("Der eingefügte Clip ist nicht mehr auf "+label+".");
  if(isTrackLocked(track))throw Error(label+" ist gesperrt.");
  var startSec=seconds(clip.start),targetEnd=startSec+dur;
  for(i=0;i<track.clips.numItems;i++){
   var other=track.clips[i];
   if(String(other.nodeId)===String(clip.nodeId))continue;
   var os=seconds(other.start),oe=seconds(other.end);
   if(os>=startSec-0.001&&os<targetEnd-0.001)throw Error(label+" ist ab "+os.toFixed(2)+" s belegt. Dauer kürzen oder Clip versetzen.");
   if(startSec<oe-0.001&&os<targetEnd-0.001)throw Error(label+" ist belegt ("+os.toFixed(2)+"–"+oe.toFixed(2)+" s).");
  }
  var endTime=new Time();endTime.seconds=targetEnd;
  clip.end=endTime;
  var actual=seconds(clip.end)-seconds(clip.start);
  if(!(actual>0&&Math.abs(actual-dur)<=.55/fps))throw Error("Premiere konnte die "+kind+"-Dauer auf "+label+" nicht ändern.");
  return {clipNodeId:String(clip.nodeId||""),duration:actual,name:String(clip.name||"")};
 }
 // 0.2.20: Soundeffekte starten auf A3 und weichen bei Belegung/Sperre automatisch auf A4, A5 ... aus
 // (bei Bedarf neue Tonspur anlegen). Nur mit strictA3=true wird bei belegtem A3 abgebrochen.
 function ensureAudioTracks(seq,n){
  var have=seq.audioTracks.numTracks;
  if(have>=n)return;
  try{app.enableQE();qe.project.getActiveSequence().addTracks(0,0,n-have,1,have);}catch(ignore){}
  if(seq.audioTracks.numTracks<n)throw Error("Der Short hat nur "+seq.audioTracks.numTracks+" Tonspuren. In Premiere eine Tonspur A"+n+" hinzufügen und erneut einfügen.");
 }
 // Premiere speichert den Clip-Pegel als Faktor: 0 dB = 10^(-15/20).
 function levelFromDb(db){return Math.pow(10,(db-15)/20);}
 function soundLevel(clip,db){
  var cs=clip.components,i,comp=null;
  for(i=0;i<cs.numItems;i++)if(/^(Volume|Lautstärke)$/i.test(String(cs[i].displayName))){comp=cs[i];break;}
  var level=prop(comp,/^(Level|Pegel)$/i);
  if(!level)throw Error("Lautstärke-Regler des Sounds nicht gefunden.");
  var want=levelFromDb(db);
  level.setValue(want,1);
  if(Math.abs(Number(level.getValue())-want)>want*.02+1e-6)throw Error("Premiere übernimmt die Lautstärke nicht.");
 }
 function sound(pid,sid,job){
  var p=project(),s=p.activeSequence,i;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(s.name))throw Error("Aktiven Short prüfen.");
  var fps=254016000000/Number(s.timebase),db=Number(job.gain);
  if(!(fps>0&&isFinite(fps)&&job.at>=0&&isFinite(job.at)&&job.duration>0&&job.duration<=600&&db>=-60&&db<=15&&/\.(mp3|wav)$/i.test(job.file)))
   throw Error("Ungültige Einfügewerte.");
  var start=Math.round(job.at*fps),frames=Math.max(1,Math.round(job.duration*fps));
  var autoTrack=job.autoTrack!==false&&job.strictA3!==true;
  var maxTrack=autoTrack?16:3,item=null;
  for(var ti=2;ti<maxTrack;ti++){
   var label="A"+(ti+1);
   ensureAudioTracks(s,ti+1);
   var track=s.audioTracks[ti];
   if(isTrackLocked(track)){
    if(autoTrack)continue;
    throw Error(label+" ist gesperrt.");
   }
   // Spuren mit getrenntem Ton (A6 Stream Mix) auch in Lücken und unter dem Outro freihalten.
   if(autoTrack&&((typeof track.isMuted==="function"&&track.isMuted())||hasStem(track)))continue;
   // Erst hinter allen vorhandenen Clips einfügen. Die tatsächliche Länge steht erst dann fest.
   var stage=start,available=Infinity,conflict=null;
   for(i=0;i<track.clips.numItems;i++){
    var other=track.clips[i],a=Math.round(seconds(other.start)*fps),b=Math.round(seconds(other.end)*fps);
    if(!isFinite(a)||!isFinite(b)||b<=a)throw Error("Clipgrenzen auf "+label+" prüfen.");
    stage=Math.max(stage,b);
    if(a>start)available=Math.min(available,a-start);
    if(start<b&&a<start+frames){conflict={a:a,b:b};break;}
   }
   if(conflict){
    if(autoTrack)continue;
    throw Error(label+" ist hier schon belegt ("+(conflict.a/fps).toFixed(2)+"–"+(conflict.b/fps).toFixed(2)+" s). Abspielkopf verschieben oder den Sound dort entfernen.");
   }
   if(!item)item=sourceItem(p,job.file);
   var t=new Time();t.seconds=stage/fps;
   var count=track.clips.numItems;
   track.overwriteClip(item,t);
   if(track.clips.numItems!==count+1)throw Error("Einfügen auf "+label+" konnte nicht bestätigt werden. Timeline prüfen.");
   var clip=track.clips[count];
   if(!clip||Math.abs(seconds(clip.start)-t.seconds)>.55/fps)throw Error("Position auf "+label+" prüfen und bei Bedarf Strg+Z verwenden.");
   var retryNext=false;
   try{
    var actual=seconds(clip.end)-seconds(clip.start);
    if(!(actual>0&&isFinite(actual)))throw Error("Premiere meldet keine gültige Sounddauer.");
    if(job.trim===true&&actual>frames/fps){
     var cut=new Time();cut.seconds=(stage+frames)/fps;clip.end=cut;
     actual=seconds(clip.end)-seconds(clip.start);
     if(!(actual>0&&Math.abs(actual-frames/fps)<=.55/fps))throw Error("Premiere konnte den Sound nicht kürzen.");
    }
    if(actual*fps>available+0.001){
     if(autoTrack){
      frames=Math.max(frames,Math.ceil(actual*fps));
      retryNext=true;
      clip.remove(false,false);
     }else{
      throw Error(label+" hat nur "+(available/fps).toFixed(2)+" s Platz. Sound kürzen.");
     }
    }
    if(!retryNext){
     if(db!==0)soundLevel(clip,db);
     if(stage!==start){
      var delta=new Time();delta.seconds=(start-stage)/fps;clip.move(delta);
      if(Math.abs(seconds(clip.start)-start/fps)>.55/fps||Math.abs(seconds(clip.end)-start/fps-actual)>.55/fps)
       throw Error("Sound konnte nicht in die Lücke auf "+label+" verschoben werden.");
     }
     return {clipNodeId:String(clip.nodeId||""),trackIndex:ti,trackLabel:label,start:seconds(clip.start),end:seconds(clip.end),gain:db};
    }
   }catch(err){
    try{clip.remove(false,false);}catch(rollback){throw Error(errorText(err)+" Rücknahme fehlgeschlagen. "+label+" prüfen.");}
    throw err;
   }
  }
  throw Error("Keine freie Tonspur zwischen A3 und A"+maxTrack+" gefunden. Abspielkopf verschieben oder Spur entsperren.");
 }
 function assetScale(pid,sid,job){return scaleOverlay(pid,sid,job,12);}
 function scaleOverlay(pid,sid,job,number){
  var p=project(),s=p.activeSequence,i,label="V"+number;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(s.name))throw Error("Aktiven Short prüfen.");
  var scale=Number(job.scale);
  if(!(scale>=1&&scale<=1000))throw Error("Größe 1–1000 % wählen.");
  var track=s.videoTracks[number-1],clip=null;
  if(track&&track.clips&&job.clipNodeId){
   for(i=0;i<track.clips.numItems;i++)if(String(track.clips[i].nodeId)===String(job.clipNodeId)){clip=track.clips[i];break;}
  }
  if(!clip)throw Error("Der eingefügte Clip ist nicht mehr auf "+label+".");
  if(isTrackLocked(track))throw Error(label+" ist gesperrt.");
  var motion=component(clip,MOTION);
  var sc=prop(motion,SCALE),pos=prop(motion,/^Position$/i);
  if(typeof job.animation==="undefined"){
   setValue(sc,scale,"Skalierung");
   return {clipNodeId:String(clip.nodeId||""),scale:scale,name:String(clip.name||"")};
  }
  var x=job.x,y=job.y,type=job.animation;
  if(typeof x!=="number"||typeof y!=="number"||!(x>=0&&x<=1&&y>=0&&y<=1))throw Error("Position zwischen 0 und 100 % wählen.");
  if(!/^(Aus|Mini-Pop|Plop|Einblenden|Von unten|Zoom)$/.test(type))throw Error("Unbekannte Animation.");
  var op=prop(component(clip,OPACITY),/^(Opacity|Deckkraft)$/i);
  if(!sc||!pos||!op)throw Error("Bewegung oder Deckkraft fehlt auf "+label+".");
  // Only replace keys that are unchanged since the last successful panel edit.
  var params=[sc,pos,op];
  function signature(){
   var list=[],a,k,pr,keys;
   for(a=0;a<params.length;a++){
    pr=params[a];
    if(!pr.isTimeVarying||!pr.isTimeVarying())continue;
    keys=pr.getKeys();
    if(keys)for(k=0;k<keys.length;k++){
     list.push(a+":"+String(keys[k].ticks||keys[k])+":"+String(pr.getValueAtKey(keys[k])));
    }
   }
   return list.join("|");
  }
  var previous=signature();
  if(previous!==(job.previousKeys||""))throw Error("Keyframes auf "+label+" wurden in Premiere verändert. Clip dort bearbeiten.");
  var before=[],a,k,keys,pr,animated=!!previous||type!=="Aus",count=animated?3:2;
  for(a=0;a<count;a++){
   pr=params[a];
   keys=pr.isTimeVarying&&pr.isTimeVarying()?pr.getKeys():null;
   var snapshot={value:keys&&keys.length?null:pr.getValue(),keys:[]};
   if(keys)for(k=0;k<keys.length;k++)snapshot.keys.push({time:keys[k],value:pr.getValueAtKey(keys[k])});
   before.push(snapshot);
  }
  try{
   if(!animated){
    // 0.2.25: Nur geänderte Werte schreiben. Jeder Schreibvorgang lässt Premiere neu zeichnen.
    var cs=Number(sc.getValue()),cp=pos.getValue();
    if(!(Math.abs(cs-scale)<.055))setValue(sc,scale,"Skalierung");
    if(!(cp&&Math.abs(cp[0]-x)<.0005&&Math.abs(cp[1]-y)<.0005))setValue(pos,[x,y],"Position");
   }else{
    animate(clip,{scale:scale/100,pos:[x,y],opacity:100,anim:type==="Aus"?null:{type:type,seconds:0.35}});
   }
   var written=signature();
   if(type!=="Aus"&&!written)throw Error("Premiere hat keine Keyframes übernommen.");
   return {clipNodeId:String(clip.nodeId),scale:scale,keys:written};
  }catch(err){
   var failed=false;
   for(a=0;a<count;a++){
    try{
     pr=params[a];keys=before[a].keys;
     if(pr.isTimeVarying&&pr.isTimeVarying())pr.setTimeVarying(false);
     if(!keys.length)setValue(pr,before[a].value,"Ausgangswert");
     else{
      pr.setTimeVarying(true);
      for(k=0;k<keys.length;k++){
       pr.addKey(keys[k].time);pr.setValueAtKey(keys[k].time,keys[k].value,1);
      }
     }
    }catch(restoreError){failed=true;}
   }
   if(failed)throw Error(errorText(err)+" Rücknahme unvollständig. "+label+" prüfen.");
   throw err;
  }
 }
 // Zeit-Effekte: Speed-Up (Zeitraffer) und Rewind (Zurückspulen) mit Mehrspur-Synchronisation.
 // Zeitcode zählt Frames: Framezahl aus der echten Bildrate (59,94 ≠ 60), Basis gerundet.
 // dropFrame: 29,97/59,94-Drop-Frame-Zählung mit ";" vor den Frames.
 function formatTC(sec,fps,dropFrame){
  var real=isFinite(fps)&&fps>0?fps:60,rate=Math.round(real);
  var total=Math.max(0,Math.round(Number(sec)*real)),sep=":";
  if(dropFrame&&(rate===30||rate===60)){
   var drop=rate/15,perMin=rate*60-drop,per10=rate*600-drop*9,d=Math.floor(total/per10),m=total%per10;
   total+=drop*9*d+(m>drop?drop*Math.floor((m-drop)/perMin):0);sep=";";
  }
  var ff=total%rate,s=Math.floor(total/rate),ss=s%60,mm=Math.floor(s/60)%60,hh=Math.floor(s/3600);
  function pad(n){return n<10?"0"+n:String(n);}
  return pad(hh)+":"+pad(mm)+":"+pad(ss)+sep+pad(ff);
 }
 // Zeitcodes für QE razor, wahrscheinlichster zuerst: mit Sequenz-Startzeit (zeroPoint), dann ohne.
 // Premiere formatiert selbst (Time.getFormatted, Anzeigeformat der Sequenz), sonst eigene Zählung.
 function razorTimecodes(seq,tSec,fps){
  var out=[],seen={},zero=0,st=null,ntsc=Math.abs(fps-Math.round(fps)*1000/1001)<0.01,k;
  try{zero=Number(seq.zeroPoint)/254016000000;if(!isFinite(zero)||zero<0)zero=0;}catch(ignore){zero=0;}
  try{st=seq.getSettings();}catch(ignore){}
  function add(tc){tc=String(tc||"");if(/^\d+[:;]\d+[:;]\d+[:;]\d+$/.test(tc)&&!seen[tc]){seen[tc]=true;out.push(tc);}}
  var offsets=zero>0.0005?[zero,0]:[0];
  for(k=0;k<offsets.length;k++){
   var frame=Math.round((tSec+offsets[k])*fps);
   try{
    var t=new Time();t.seconds=(frame+0.25)/fps;
    if(st&&st.videoFrameRate&&typeof t.getFormatted==="function"){
     // Premiere zählt hier manchmal mit 30 statt 60 Bildern. Nur übernehmen, was zur Zielzeit passt.
     var own=t.getFormatted(st.videoFrameRate,st.videoDisplayFormat);
     if(Math.abs(tcSeconds(own,fps,0)-frame/fps)<=1.01/fps)add(own);
    }
   }catch(ignore){}
   // Ein falscher Schnitt bricht ab, darum zuerst das Anzeigeformat der Sequenz: 103/107 zählt ohne, 102/106 mit Drop-Frame.
   var format=st?Number(st.videoDisplayFormat):0,plain=format===103||format===107;
   add(formatTC(frame/fps,fps,ntsc&&!plain));
   if(ntsc&&format!==102&&format!==106)add(formatTC(frame/fps,fps,plain));
  }
  return out;
 }
 function isStillClip(clip){
  if(!clip||!clip.projectItem)return true;
  try{if(clip.projectItem.isSequence&&clip.projectItem.isSequence())return false;}catch(ignore){}
  var mp="";try{mp=String(clip.projectItem.getMediaPath()||"");}catch(ignore){}
  return /\.(tga|png|jpe?g|bmp|psd|mogrt)$/i.test(mp);
 }
 function findClipAt(track,tSec,tol){
  var eps=tol||0.02,i,c;
  for(i=0;i<track.clips.numItems;i++){
   c=track.clips[i];
   if(Math.abs(seconds(c.start)-tSec)<=eps)return c;
  }
  return null;
 }
 function findClipSpanning(track,tSec,eps){
  var margin=eps||0.005,i,c;
  for(i=0;i<track.clips.numItems;i++){
   c=track.clips[i];
   if(seconds(c.start)<tSec-margin&&seconds(c.end)>tSec+margin)return c;
  }
  return null;
 }
 // Sequenz-Startzeit (zeroPoint) in Sekunden; 0, wenn Premiere sie nicht liefert.
 function seqZero(seq){
  var z=0;try{z=Number(seq.zeroPoint)/254016000000;}catch(ignore){}
  return isFinite(z)&&z>0?z:0;
 }
 // Zeitcode in Sekunden: Frames zählen (Basis gerundet, Drop-Frame bei ";"), echte Bildrate, ohne Startzeit.
 function tcSeconds(tc,fps,zero){
  var m=/^(\d+)[:;](\d+)[:;](\d+)([:;.])(\d+)$/.exec(String(tc||""));
  if(!m)return NaN;
  var rate=Math.round(fps)||60,min=Number(m[1])*60+Number(m[2]);
  var frames=(min*60+Number(m[3]))*rate+Number(m[5]);
  if(m[4]===";"&&(rate===30||rate===60))frames-=(rate/15)*(min-Math.floor(min/10));
  return frames/fps-(zero||0);
 }
 // Premiere liefert nach QE-Aufrufen nicht immer frische DOM-Listen: Spur jedes Mal neu holen.
 function trackEdges(seq,isAudio,trackIdx){
  var track=isAudio?seq.audioTracks[trackIdx]:seq.videoTracks[trackIdx],list=[],i,c;
  for(i=0;track&&i<track.clips.numItems;i++){c=track.clips[i];list.push(seconds(c.start),seconds(c.end));}
  return list;
 }
 // 0.2.27: Der QE-Playhead (CTI) einer frisch geöffneten Sequenzkopie hinkt hinterher, und bei 59,94 fps
 // oder Startzeit ≠ 00:00:00:00 stimmte die eigene Umrechnung nicht. Zeitcodes werden deshalb aus der Zeit
 // berechnet; der CTI ist nur letzte Wahl und nur, wenn er zur Zielzeit passt.
 function razorTrackAt(seq,qeSeq,isAudio,trackIdx,tSec,fps){
  var domTrack=isAudio?seq.audioTracks[trackIdx]:seq.videoTracks[trackIdx];
  var label=(isAudio?"A":"V")+(trackIdx+1);
  if(!domTrack||!findClipSpanning(domTrack,tSec,0.5/fps))return false;
  var qt=isAudio?qeSeq.getAudioTrackAt(trackIdx):qeSeq.getVideoTrackAt(trackIdx);
  if(!qt||typeof qt.razor!=="function")throw Error("Premiere gibt das Schnittwerkzeug (QE razor) auf "+label+" nicht frei.");
  var codes=razorTimecodes(seq,tSec,fps),cti="",ctiOk=false,tried=[],k,j,b,before,after,stray;
  try{
   if(typeof seq.setPlayerPosition==="function"){
    seq.setPlayerPosition(ticks(tSec));
    if(qeSeq.CTI&&qeSeq.CTI.timecode)cti=String(qeSeq.CTI.timecode);
   }
  }catch(ignore){}
  if(cti){
   ctiOk=Math.abs(tcSeconds(cti,fps,seqZero(seq))-tSec)<=1.01/fps||Math.abs(tcSeconds(cti,fps,0)-tSec)<=1.01/fps;
   if(ctiOk){for(j=0;j<codes.length&&codes[j]!==cti;j++){}if(j===codes.length)codes.push(cti);}
  }
  function cutAt(list){for(var n=0;n<list.length;n++)if(Math.abs(list[n]-tSec)<=0.6/fps)return true;return false;}
  for(k=0;k<codes.length;k++){
   before=trackEdges(seq,isAudio,trackIdx);
   try{qt.razor(codes[k]);}catch(razorErr){}
   tried.push(codes[k]);
   after=trackEdges(seq,isAudio,trackIdx);
   if(cutAt(after))return true;
   if(typeof $!=="undefined"&&$.sleep){$.sleep(80);after=trackEdges(seq,isAudio,trackIdx);if(cutAt(after))return true;}
   // Ein Schnitt an falscher Stelle würde die Kopie verfälschen: sofort abbrechen und die Stelle nennen.
   stray=null;
   for(j=0;j<after.length&&stray===null;j++){
    var known=false;
    for(b=0;b<before.length;b++)if(Math.abs(before[b]-after[j])<0.0005){known=true;break;}
    if(!known)stray=after[j];
   }
   if(stray!==null)throw Error("Premiere hat den Clip auf "+label+" bei "+stray.toFixed(3)+" s statt "+tSec.toFixed(3)+" s geschnitten (Zeitcode "+codes[k]+", "+fps.toFixed(3)+" fps).");
  }
  throw Error("Premiere konnte den Clip auf "+label+" bei "+tSec.toFixed(3)+" s nicht schneiden (Zeitcode "+tried.join(" / ")+", "+fps.toFixed(3)+" fps"+(cti&&!ctiOk?", Playhead "+cti:"")+").");
 }
 // drop: Kopie nach einem Fehlversuch löschen, statt sie als „(abgebrochen)“ stehen zu lassen.
 function timeEffectOnCopy(effect,label,drop){
  return function(pid,sid,job){
   var p=project(),original=p.activeSequence,i,known={},copy=null;
   if(id(p)!==pid||!original||String(original.sequenceID)!==sid||!/^SHORT_/i.test(original.name))
    throw Error("Zum Anwenden den richtigen Short öffnen.");
   checkTracksUnlocked(original);
   var pos=original.getPlayerPosition();
   for(i=0;i<p.sequences.numSequences;i++)known[String(p.sequences[i].sequenceID)]=true;
   try{
    original.clone();
    for(i=0;i<p.sequences.numSequences;i++){
     var candidate=p.sequences[i];
     if(!known[String(candidate.sequenceID)]){
      if(copy)throw Error("Sequenzkopie nicht eindeutig.");
      copy=candidate;
     }
    }
    if(!copy)throw Error("Premiere konnte keine Sequenzkopie anlegen.");
    var newId=String(copy.sequenceID);
    copy.name=original.name+" · "+label;
    p.openSequence(copy.sequenceID);
    if(!p.activeSequence||String(p.activeSequence.sequenceID)!==newId)throw Error("Sequenzkopie nicht aktiv.");
    copy.setPlayerPosition(pos.ticks);
    var result=effect(pid,newId,job);
    result.seqId=newId;
    result.seqName=String(copy.name);
    result.note="Sequenzkopie: "+result.seqName+". "+(result.note||"");
    return result;
   }catch(e){
    try{if(copy)copy.name=original.name+" · "+label+" (abgebrochen)";}catch(ignore){}
    try{p.openSequence(original.sequenceID);}catch(ignore){}
    if(drop&&copy&&String(copy.sequenceID)!==sid)dropSequence(p,copy);
    throw Error(label+" abgebrochen. Original unverändert. "+errorText(e));
   }
  };
 }
 // QE kann Sekunden gerundet liefern. Ticks haben Vorrang, Lücken zählen nicht als Clips.
 function timeQEClip(track,domClip,label,fps){
  var start=seconds(domClip.start),index=Number(label.substring(1))-1,audio=label.charAt(0)==="A";
  var rank=0,count=track.clips.numItems,i,pass,clips=[],diagnostic="";
  for(i=0;i<count;i++)if(seconds(track.clips[i].start)<start-0.5/fps)rank++;
  for(pass=0;pass<2;pass++){
   var active=qe.project.getActiveSequence();
   if(!active||(active.name&&String(active.name)!==String(project().activeSequence.name)))throw Error("Falsche QE-Sequenz.");
   var qt=audio?active.getAudioTrackAt(index):active.getVideoTrackAt(index);
   clips=[];
   for(i=0;qt&&i<qt.numItems;i++){
    var item=qt.getItemAt(i);
    if(!item||/empty|gap|transition/i.test(String(item.type||"")))continue;
    var at=item.start,sec=NaN,precise=false;
    if(at){
     if(at.ticks!=null&&String(at.ticks)!==""&&isFinite(Number(at.ticks))){
      sec=Number(at.ticks)/254016000000;
      precise=true;
     }else if(at.seconds!=null)sec=Number(at.seconds);
     else if(at.secs!=null)sec=Number(at.secs);
    }
    clips.push({item:item,sec:sec,precise:precise});
   }
   // Manche QE-Spuren enthalten zusätzliche Platzhalter ohne Typ.
   var exact=null,exactCount=0;
   for(i=0;i<clips.length;i++){
    if(clips[i].precise&&Math.abs(clips[i].sec-start)<0.5/fps&&clips[i].item.setSpeed!=null){
     exact=clips[i].item;exactCount++;
    }
   }
   if(exactCount===1)return exact;
   var match=clips[rank];
   diagnostic=label+" bei "+start.toFixed(3)+" s, DOM "+count+", QE "+clips.length;
   if(match)diagnostic+=", QE-Start "+match.sec;
   if(clips.length===count&&match){
    var diff=Math.abs(match.sec-start);
    if(diff<0.5/fps)return match.item;
    // Bei ganzzahligen Sekunden nur bei gleicher Reihenfolge und gleichem Namen.
    if(!match.precise&&(!isFinite(match.sec)||(diff<1&&match.sec===Math.floor(match.sec)))&&
       domClip.name&&String(match.item.name)===String(domClip.name))return match.item;
   }
   if(!pass&&typeof $!=="undefined"&&$.sleep)$.sleep(60);
  }
  throw Error("QE-Clip nicht eindeutig: "+diagnostic);
 }
 // Neue Clipdauer als Zeitcode für QE setSpeed (ohne Sequenz-Startzeit, es ist eine Dauer).
 // Premiere formatiert selbst (Anzeigeformat der Sequenz), sonst eigene Frame-Zählung.
 function durationTimecodes(seq,dur,fps){
  var out=[],seen={},st=null,frame=Math.max(1,Math.round(dur*fps)),ntsc=Math.abs(fps-Math.round(fps)*1000/1001)<0.01;
  function add(tc){tc=String(tc||"");if(/^\d+[:;]\d+[:;]\d+[:;]\d+$/.test(tc)&&!seen[tc]){seen[tc]=true;out.push(tc);}}
  try{st=seq.getSettings();}catch(ignore){}
  try{
   var t=new Time();t.seconds=(frame+0.25)/fps;
   if(st&&st.videoFrameRate&&typeof t.getFormatted==="function"){
    var own=t.getFormatted(st.videoFrameRate,st.videoDisplayFormat); // siehe razorTimecodes
    if(Math.abs(tcSeconds(own,fps,0)-frame/fps)<=1.01/fps)add(own);
   }
  }catch(ignore){}
  add(formatTC(frame/fps,fps,ntsc));
  add(formatTC(frame/fps,fps,false));
  return out;
 }
 // 0.2.28: Das zweite Argument von QE setSpeed ist die NEUE Dauer als Zeitcode. Bis 0.2.28 ging hier die
 // alte Dauer als Tick-Zahl hinein; Premiere setzte dann ein eigenes Tempo (live: 1,81 statt 3×).
 function applyClipSpeed(track,domClip,speed,reverse,maintainPitch,label,fps,targetDuration){
  var start=seconds(domClip.start),duration=seconds(domClip.end)-start;
  var codes=durationTimecodes(project().activeSequence,targetDuration,fps),tried=[],k,qeClip,clip=null,actual=NaN;
  for(k=0;k<codes.length;k++){
   qeClip=timeQEClip(track,clip||domClip,label,fps);
   if(qeClip.setSpeed==null)throw Error("QE setSpeed fehlt am Clip auf "+label+".");
   try{qeClip.setSpeed(speed,codes[k],!!reverse,!!maintainPitch,false);}
   catch(e){throw Error("QE setSpeed auf "+label+": "+errorText(e));}
   clip=findClipAt(track,start,0.5/fps);
   if(!clip||!!clip.isSpeedReversed()!==!!reverse)throw Error("Richtung auf "+label+" stimmt nicht.");
   actual=Math.abs(Number(clip.getSpeed()));
   tried.push(codes[k]+" → "+actual);
   if(actual>0&&Math.abs(duration/actual-targetDuration)<=1.05/fps)break;
  }
  if(!(actual>0)||Math.abs(duration/actual-targetDuration)>1.05/fps)
   throw Error("Tempo auf "+label+" nicht übernommen ("+actual+" statt "+speed+"×; Dauer "+duration.toFixed(3)+" → "+targetDuration.toFixed(3)+" s, versucht "+tried.join(", ")+").");
  // Bei Zeitlupe kann Premiere den alten Endpunkt beibehalten.
  if(Math.abs(seconds(clip.end)-start-targetDuration)>0.5/fps){
   var end=new Time();end.seconds=start+targetDuration;clip.end=end;
   if(Math.abs(seconds(clip.end)-end.seconds)>0.5/fps)throw Error("Dauer auf "+label+" stimmt nicht.");
  }
  return clip;
 }
 function copyClipStyle(srcClip,dstClip,trackIdx,notes){
  if(!srcClip||!dstClip)return;
  var sm=component(srcClip,MOTION),dm=component(dstClip,MOTION);
  if(sm&&dm){
   var pairs=[[/^Position$/i,"Position"],[/uniform scale|einheitliche skalier|gleichm.*skalier|proportional skalier/i,"Proportionen"],[/scale width|skalierungsbreite|breite skalieren/i,"Breite"],[SCALE,"Skalierung"]];
   for(var i=0;i<pairs.length;i++){
    var sp=prop(sm,pairs[i][0]),dp=prop(dm,pairs[i][0]);
    if(sp&&dp){try{dp.setValue(sp.getValue(),1);}catch(ignore){}}
   }
  }
  var so=prop(component(srcClip,OPACITY),/^(Opacity|Deckkraft)$/i),do_=prop(component(dstClip,OPACITY),/^(Opacity|Deckkraft)$/i);
  if(so&&do_){try{do_.setValue(so.getValue(),1);}catch(ignore){}}
  var sc=component(srcClip,CROP);
  if(sc){
   var side=[/\b(left|links)\b/i,/\b(top|oben)\b/i,/\b(right|rechts)\b/i,/\b(bottom|unten)\b/i],hasCrop=false,vals=[],j;
   for(j=0;j<4;j++){var cp=prop(sc,side[j]);var cv=cp?Number(cp.getValue())||0:0;vals.push(cv);if(cv>0.001)hasCrop=true;}
   if(hasCrop){
    var dc=component(dstClip,CROP)||(addEffect(trackIdx,["Crop","Zuschneiden","Beschneiden"],dstClip)?component(dstClip,CROP):null);
    if(dc){for(j=0;j<4;j++){var dcp=prop(dc,side[j]);if(dcp)try{dcp.setValue(vals[j],1);}catch(ignore){}}}
    else if(notes)notes.push("Crop auf V"+(trackIdx+1)+" beim eingesetzten Clip prüfen.");
   }
  }
  var sb=component(srcClip,BLUR);
  if(sb){
   var sbp=prop(sb,BLUR_AMOUNT),bv=sbp?Number(sbp.getValue())||0:0;
   if(bv>0.001){
    var db=blurComponent(dstClip,true),dbp=prop(db,BLUR_AMOUNT);
    if(dbp)try{dbp.setValue(bv,1);}catch(ignore){}
   }
  }
 }
 // Erst außerhalb des Schnitts trimmen. Eine verschachtelte Quelle kann länger als die Lücke sein.
 function insertTimeSegment(track,index,audio,item,nestedSource,srcIn,dur,seg,fps,label){
  var stage=seg.start,i,at=new Time(),dt=new Time(),before=track.clips.numItems;
  for(i=0;i<before;i++){
   var other=track.clips[i];
   if(seconds(other.start)<seg.end-0.5/fps&&seconds(other.end)>seg.start+0.5/fps)
    throw Error("Kein Platz für das Segment auf "+label+".");
   stage=Math.max(stage,seconds(other.end));
  }
  // Verschachtelte Sequenzen bringen u.U. Bild UND Ton mit. Hinter allen Spuren
  // arbeiten und nur die durch diesen Einfügevorgang entstandenen Begleitclips entfernen.
  var siblings=[],s=project().activeSequence,g,t,j,tracks,tr,counts=[];
  if(nestedSource){
   for(g=0;g<2;g++){
    tracks=g?s.audioTracks:s.videoTracks;
    counts[g]=tracks.numTracks;
    for(t=0;t<tracks.numTracks;t++){
     tr=tracks[t];
     for(j=0;j<tr.clips.numItems;j++)stage=Math.max(stage,seconds(tr.clips[j].end));
     if(g!==(audio?1:0)||t!==index)siblings.push({track:tr,count:tr.clips.numItems});
    }
   }
   stage=(Math.ceil(stage*fps)+1)/fps;
  }
  at.seconds=stage;
  try{
   track.overwriteClip(item,at);
   if(nestedSource&&(s.videoTracks.numTracks>counts[0]||s.audioTracks.numTracks>counts[1]))throw Error("Zusätzliche Spuren beim Einfügen auf "+label+".");
   for(i=0;i<siblings.length;i++){
    tr=siblings[i].track;
    for(j=tr.clips.numItems-1;j>=siblings[i].count;j--){
     var extra=tr.clips[j];
     if(Math.abs(seconds(extra.start)-stage)>0.55/fps||!extra.projectItem||
        String(extra.projectItem.nodeId)!==String(item.nodeId))throw Error("Unerwarteter Begleitclip auf "+label+".");
     extra.remove(false,false);
    }
    if(tr.clips.numItems!==siblings[i].count)throw Error("Begleitspur beim Einfügen auf "+label+" verändert.");
   }
   var clip=findClipAt(track,stage,0.5/fps);
   if(!clip||track.clips.numItems!==before+1)throw Error("Einfügen auf "+label+" fehlgeschlagen.");
   if(nestedSource)trimNested(clip,srcIn,dur,fps,label);
  }catch(insertError){
   // Die Ablage liegt hinter allen vorhandenen Clips. Nur angehängte Elemente zurücknehmen.
   if(nestedSource){
    for(g=0;g<2;g++){
     tracks=g?s.audioTracks:s.videoTracks;
     for(t=counts[g];t<tracks.numTracks;t++)siblings.push({track:tracks[t],count:0});
    }
    siblings.push({track:track,count:before});
    var cleanupFailed=false;
    for(i=0;i<siblings.length;i++){
     tr=siblings[i].track;
     for(j=tr.clips.numItems-1;j>=siblings[i].count;j--){
      try{
       if(seconds(tr.clips[j].start)>=stage-0.55/fps)tr.clips[j].remove(false,false);
      }catch(ignoreCleanup){}
     }
     if(tr.clips.numItems!==siblings[i].count)cleanupFailed=true;
    }
    if(cleanupFailed){
     var failure=Error("Einfügen auf "+label+" nicht vollständig zurückgenommen. Sequenz vor dem Export prüfen.");
     failure.stageCleanupFailed=true;throw failure;
    }
   }
   throw insertError;
  }
  if(seg.reverse||Math.abs(seg.speed-1)>0.001){
   clip=applyClipSpeed(track,clip,seg.speed,!!seg.reverse,!seg.reverse,label,fps,seg.duration);
  }
  if(Math.abs(stage-seg.start)>0.5/fps){
   dt.seconds=seg.start-seconds(clip.start);
   clip.move(dt);
  }
  clip=findClipAt(track,seg.start,0.5/fps);
  if(!clip||Math.abs(seconds(clip.end)-seg.end)>0.55/fps||track.clips.numItems!==before+1)
   throw Error("Anschluss auf "+label+" stimmt nicht.");
  return clip;
 }
 function shiftClipsFrom(track,fromSec,deltaSec){
  if(!track||Math.abs(deltaSec)<0.0005)return 0;
  var list=[],i,c;
  for(i=0;i<track.clips.numItems;i++){
   c=track.clips[i];
   if(seconds(c.start)>=fromSec-0.002)list.push(c);
  }
  list.sort(function(a,b){return deltaSec>0?(seconds(b.start)-seconds(a.start)):(seconds(a.start)-seconds(b.start));});
  var dt=new Time();dt.seconds=deltaSec;
  for(i=0;i<list.length;i++){
   var expected=seconds(list[i].start)+deltaSec;
   list[i].move(dt);
   if(Math.abs(seconds(list[i].start)-expected)>0.002)throw Error("Clip nicht synchron verschoben: "+list[i].name);
  }
  return list.length;
 }
 function checkTracksUnlocked(seq){
  var i;
  for(i=0;i<seq.videoTracks.numTracks;i++){
   if(seq.videoTracks[i].clips.numItems>0&&isTrackLocked(seq.videoTracks[i]))
    throw Error("Bildspur V"+(i+1)+" ist gesperrt. Alle belegten Spuren für Zeit-Effekte zuerst entsperren.");
  }
  for(i=0;i<seq.audioTracks.numTracks;i++){
   if(seq.audioTracks[i].clips.numItems>0&&isTrackLocked(seq.audioTracks[i]))
    throw Error("Tonspur A"+(i+1)+" ist gesperrt. Alle belegten Spuren für Zeit-Effekte zuerst entsperren.");
  }
 }
 // 0.2.28 halbautomatisch: QE setSpeed liefert in Premiere 26 kein verlässliches Tempo (live 18.12.).
 // Das Panel schneidet und markiert, das Tempo setzt Premiere selbst über Strg+R, danach liest
 // timeFinish die echten Längen aus und schließt die Lücken auf allen Spuren synchron.
 function trackOf(s,ref){return ref.audio?s.audioTracks[ref.track]:s.videoTracks[ref.track];}
 function refLabel(ref){return (ref.audio?"A":"V")+(ref.track+1);}
 function selectRefs(s,refs,fps){
  var g,t,j,tracks,n=0,missing=false,i,c;
  for(g=0;g<2;g++){
   tracks=g?s.audioTracks:s.videoTracks;
   for(t=0;t<tracks.numTracks;t++){
    if(!tracks[t])continue;
    for(j=0;j<tracks[t].clips.numItems;j++){
     c=tracks[t].clips[j];
     if(typeof c.setSelected==="function")try{c.setSelected(false,true);}catch(ignore){}
    }
   }
  }
  for(i=0;i<refs.length;i++){
   c=findClipAt(trackOf(s,refs[i]),Number(refs[i].start),0.5/fps);
   if(!c)throw Error("Clip auf "+refLabel(refs[i])+" bei "+Number(refs[i].start).toFixed(2)+" s nicht gefunden.");
   if(typeof c.setSelected!=="function"){missing=true;continue;}
   try{c.setSelected(true,true);n++;}catch(e){missing=true;}
  }
  return {selected:n,manualSelect:missing};
 }
 // Alles ab „at“ auf allen Spuren um „gap“ nach links ziehen; durchlaufende Standbilder kürzen.
 function closeGap(s,at,gap,fps){
  if(Math.abs(gap)<0.5/fps)return;
  var g,t,tracks,tr,span,e;
  for(g=0;g<2;g++){
   tracks=g?s.audioTracks:s.videoTracks;
   for(t=0;t<tracks.numTracks;t++){
    tr=tracks[t];
    if(!tr||!tr.clips.numItems)continue;
    span=findClipSpanning(tr,at,0.5/fps);
    if(span&&isStillClip(span)){e=new Time();e.seconds=Math.max(seconds(span.start)+1/fps,seconds(span.end)-gap);span.end=e;}
    shiftClipsFrom(tr,at,-gap);
   }
  }
 }
 function activeCopy(pid,sid){
  var p=project(),s=p.activeSequence;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)
   throw Error("Bitte die Arbeitskopie (Sequenz mit „· Speed-Up“ bzw. „· Rewind“) wieder öffnen und erneut auf „Fertig“ klicken.");
  var fps=254016000000/Number(s.timebase);if(!isFinite(fps)||fps<=0)fps=60;
  return {s:s,fps:fps};
 }
 // Misst die markierten Clips eines Segments (vor jeder Verschiebung). Alle müssen gleich lang sein.
 function measureSegment(s,seg,fps){
  var refs=seg.refs||[],i,c,d,first=null,firstLabel="",pct;
  if(!refs.length)return Number(seg.duration);
  for(i=0;i<refs.length;i++){
   c=findClipAt(trackOf(s,refs[i]),Number(refs[i].start),0.5/fps);
   if(!c)throw Error("Clip auf "+refLabel(refs[i])+" bei "+Number(refs[i].start).toFixed(2)+" s fehlt. Strg+R ohne „Nachfolgende Clips verschieben“ verwenden.");
   if(!refs[i].audio&&typeof c.isSpeedReversed==="function"&&!!c.isSpeedReversed()!==!!seg.reverse)
    throw Error(seg.reverse?"„Rückwärts abspielen“ ist auf "+refLabel(refs[i])+" nicht angehakt.":"„Rückwärts abspielen“ ist auf "+refLabel(refs[i])+" angehakt, sollte aber aus sein.");
   d=seconds(c.end)-seconds(c.start);
   if(first===null){first=d;firstLabel=refLabel(refs[i]);}
   else if(Math.abs(d-first)>1.05/fps){
    pct=function(x){return Math.round(Number(seg.duration)/x*100)+" %";};
    throw Error("Unterschiedliches Tempo: "+firstLabel+" "+pct(first)+", "+refLabel(refs[i])+" "+pct(d)+". Alle markierten Clips gemeinsam mit Strg+R ändern.");
   }
  }
  if(Number(seg.speed)>1&&first>Number(seg.duration)-0.5/fps)
   throw Error("Tempo wurde noch nicht geändert. Markierte Clips: Strg+R → "+Math.round(Number(seg.speed)*100)+" %"+(seg.reverse?", „Rückwärts abspielen“ an":"")+" → OK, dann „Fertig“.");
  if(first>Number(seg.slot)+0.55/fps)throw Error("Clips sind länger als vorgesehen ("+first.toFixed(2)+" s statt höchstens "+Number(seg.slot).toFixed(2)+" s).");
  return first;
 }
 // Tonspuren der Quelle: A1/A2 wie bisher, dazu getrennter Ton auf weiteren Spuren (A6 Stream Mix).
 function isSourceAudio(s,i){
  var t=s.audioTracks[i];
  return i<2||!!(t&&hasStem(t));
 }
 // Speed-Up: Standbild, das vor dem Bereich beginnt und genau an dessen Ende aufhört (Rahmen, Branding am Shortende).
 function endsWithRange(c,tStart,tEnd,fps){
  return isStillClip(c)&&seconds(c.start)<tStart+0.5/fps&&Math.abs(seconds(c.end)-tEnd)<=0.5/fps;
 }
 // Lage nach dem Schließen der Lücke vorausberechnen. Clips im Bereich bleiben liegen, spätere rutschen nach links.
 // skip: Quellspuren („V6“, „A1“), die selbst geschnitten werden.
 function checkSpeedGap(s,skip,tStart,tEnd,d,fps){
  var gap=tEnd-tStart-d,g,t,i,j,tracks,tr,label,list,c,a,b;
  if(Math.abs(gap)<0.5/fps)return;
  for(g=0;g<2;g++){
   tracks=g?s.audioTracks:s.videoTracks;
   for(t=0;t<tracks.numTracks;t++){
    tr=tracks[t];label=(g?"A":"V")+(t+1);
    if(!tr||skip[label])continue;
    list=[];
    for(i=0;i<tr.clips.numItems;i++){
     c=tr.clips[i];a=seconds(c.start);b=seconds(c.end);
     if(a>=tEnd-0.002)list.push({name:String(c.name),a:a-gap,b:b-gap,moved:true});
     else if(isStillClip(c)&&b>tEnd+0.5/fps)list.push({name:String(c.name),a:a,b:Math.max(a+1/fps,b-gap),moved:false});
     else list.push({name:String(c.name),a:a,b:endsWithRange(c,tStart,tEnd,fps)?tStart+d:b,moved:false});
    }
    for(i=0;i<list.length;i++)for(j=0;list[i].moved&&j<list.length;j++)
     if(!list[j].moved&&list[i].a<list[j].b-0.5/fps&&list[i].b>list[j].a+0.5/fps)
      throw Error("Auf "+label+" würde „"+list[i].name+"“ beim Zusammenziehen über „"+list[j].name+"“ rutschen. Einen der beiden Clips verschieben oder kürzen und erneut versuchen.");
   }
  }
 }
 function speedUp(pid,sid,job){
  var p=project(),s=p.activeSequence,i,notes=[];
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(String(s.name)))
   throw Error("Der aktive Short hat gewechselt. Eine SHORT_-Timeline öffnen.");
  checkTracksUnlocked(s);
  var fps=254016000000/Number(s.timebase);if(!isFinite(fps)||fps<=0)fps=60;
  var tStart=Number(job.timelineStart),tEnd=Number(job.timelineEnd),speed=Number(job.speed);
  if(!(tEnd>tStart&&speed>=1.5&&speed<=8))throw Error("Ungültige Speed-Up-Werte.");
  try{app.enableQE();}catch(qeErr){throw Error("QE-DOM konnte nicht aktiviert werden: "+errorText(qeErr));}
  var qeSeq=qe.project.getActiveSequence();
  if(!qeSeq||(qeSeq.name&&String(qeSeq.name)!==String(s.name)))throw Error("QE-Sequenz stimmt nicht mit der Arbeitskopie überein.");
  var prevPos=typeof s.getPlayerPosition==="function"?s.getPlayerPosition():null;
  var affected=[],refs=[],freeze=[],audioTrim=[],gameIdx=typeof job.gameIndex==="number"?job.gameIndex:5,faceIdx=typeof job.faceIndex==="number"?job.faceIndex:1,itemsIdx=typeof job.itemsIndex==="number"?job.itemsIndex:3;
  var mediaTracks={};
  mediaTracks[gameIdx]="speed";
  mediaTracks[itemsIdx]="speed";
  mediaTracks[faceIdx]=job.facecamMode==="freeze"?"freeze":"speed";
  if(s.videoTracks[0]&&s.videoTracks[0].clips.numItems>0&&!isStillClip(s.videoTracks[0].clips[0]))mediaTracks[0]="speed";
  // Vor dem ersten Schnitt prüfen, ob spätere Memes oder Sounds in den Bereich rutschen würden.
  var skip={},own;
  for(i=0;i<s.videoTracks.numTracks;i++)if(mediaTracks[i]&&s.videoTracks[i]){
   own=findClipSpanning(s.videoTracks[i],tStart+0.002,0.0001)||findClipAt(s.videoTracks[i],tStart,0.5/fps);
   if(own&&!isStillClip(own))skip["V"+(i+1)]=true;
  }
  for(i=0;i<s.audioTracks.numTracks;i++)if(s.audioTracks[i]&&isSourceAudio(s,i)&&
   (findClipSpanning(s.audioTracks[i],tStart+0.002,0.0001)||findClipAt(s.audioTracks[i],tStart,0.5/fps)))skip["A"+(i+1)]=true;
  checkSpeedGap(s,skip,tStart,tEnd,Number(job.newDuration)>0?Number(job.newDuration):(tEnd-tStart)/speed,fps);
  var sel;
  try{
   for(i=0;i<s.videoTracks.numTracks;i++){
    var vt=s.videoTracks[i];
    if(!vt||!vt.clips.numItems)continue;
    var mode=mediaTracks[i];
    var source=findClipSpanning(vt,tStart+0.002,0.0001)||findClipAt(vt,tStart,0.5/fps);
    if(i===gameIdx&&(!source||isStillClip(source)))throw Error("Gameplay am Schnitt fehlt.");
    if(mode&&source&&!isStillClip(source)){
     if(seconds(source.end)<tEnd-0.5/fps)throw Error("Bereich auf V"+(i+1)+" enthält einen Schnitt.");
     razorTrackAt(s,qeSeq,false,i,tEnd,fps);
     razorTrackAt(s,qeSeq,false,i,tStart,fps);
     if(!findClipAt(vt,tStart,0.5/fps))throw Error("Speed-Up-Segment auf V"+(i+1)+" nach dem Schnitt nicht gefunden.");
     if(mode==="freeze")freeze.push({audio:false,track:i,start:tStart});
     else refs.push({audio:false,track:i,start:tStart});
     affected.push("V"+(i+1));
    }
   }
   for(i=0;i<s.audioTracks.numTracks;i++){
    var at=s.audioTracks[i];
    if(!at||!at.clips.numItems||!isSourceAudio(s,i))continue;
    var audioSource=findClipSpanning(at,tStart+0.002,0.0001)||findClipAt(at,tStart,0.5/fps);
    if(!audioSource)continue;
    if(seconds(audioSource.end)<tEnd-0.5/fps)throw Error("Bereich auf A"+(i+1)+" enthält einen Schnitt.");
    razorTrackAt(s,qeSeq,true,i,tEnd,fps);
    razorTrackAt(s,qeSeq,true,i,tStart,fps);
    if(!findClipAt(at,tStart,0.5/fps))throw Error("Tonsegment auf A"+(i+1)+" fehlt.");
    if(job.audioMode==="pitch")refs.push({audio:true,track:i,start:tStart});
    else audioTrim.push({audio:true,track:i,start:tStart,mute:job.audioMode==="mute"});
    affected.push("A"+(i+1));
   }
   sel=selectRefs(s,refs,fps);
  }finally{
   if(prevPos&&typeof s.setPlayerPosition==="function")try{s.setPlayerPosition(prevPos.ticks);}catch(ignore){}
  }
  var segment={kind:"speed",start:tStart,duration:tEnd-tStart,slot:tEnd-tStart,speed:speed,reverse:false,refs:refs};
  return {manual:true,tracks:affected,selected:sel.selected,manualSelect:sel.manualSelect,
   steps:[{kind:"speed",speed:speed,reverse:false,refs:refs}],segments:[segment],freeze:freeze,audioTrim:audioTrim,note:notes.join(" ")};
 }
 function speedUpFinish(pid,sid,job){
  var c0=activeCopy(pid,sid),s=c0.s,fps=c0.fps,seg=job.segments&&job.segments[0],i,c,e;
  if(!seg)throw Error("Kein vorbereiteter Speed-Up gefunden.");
  var tStart=Number(seg.start),slot=Number(seg.slot);
  var d=measureSegment(s,seg,fps);
  var lists=[job.freeze||[],job.audioTrim||[]];
  for(i=0;i<lists[0].length+lists[1].length;i++){
   var r=i<lists[0].length?lists[0][i]:lists[1][i-lists[0].length];
   c=findClipAt(trackOf(s,r),Number(r.start),0.5/fps);
   if(!c)throw Error("Clip auf "+refLabel(r)+" bei "+tStart.toFixed(2)+" s fehlt.");
  }
  // Das Tempo kann vom Plan abweichen: mit der echten Länge erneut prüfen, bevor sich etwas ändert.
  var skip={},t,j;
  for(i=0;i<(seg.refs||[]).length;i++)skip[refLabel(seg.refs[i])]=true;
  for(i=0;i<lists[0].length;i++)skip[refLabel(lists[0][i])]=true;
  for(i=0;i<lists[1].length;i++)skip[refLabel(lists[1][i])]=true;
  checkSpeedGap(s,skip,tStart,tStart+slot,d,fps);
  // closeGap kürzt nur Standbilder, die über das Bereichsende hinausgehen. Genau dort endende hier kürzen.
  if(slot-d>=0.5/fps)for(t=0;t<s.videoTracks.numTracks;t++)for(j=0;s.videoTracks[t]&&j<s.videoTracks[t].clips.numItems;j++){
   c=s.videoTracks[t].clips[j];
   if(endsWithRange(c,tStart,tStart+slot,fps)){e=new Time();e.seconds=tStart+d;c.end=e;}
  }
  for(i=0;i<lists[0].length+lists[1].length;i++){
   var r2=i<lists[0].length?lists[0][i]:lists[1][i-lists[0].length];
   c=findClipAt(trackOf(s,r2),Number(r2.start),0.5/fps);
   e=new Time();e.seconds=tStart+d;c.end=e;
   if(r2.mute)c.disabled=true;
  }
  closeGap(s,tStart+slot,slot-d,fps);
  return {delta:d-slot,newDuration:d,speed:slot/d};
 }
 function rewindFinish(pid,sid,job){
  var c0=activeCopy(pid,sid),s=c0.s,fps=c0.fps,segs=job.segments||[],k,i,off=0,soundTracks=[],notes=[];
  if(!segs.length)throw Error("Kein vorbereiteter Rewind gefunden.");
  for(k=0;k<segs.length;k++)segs[k].measured=measureSegment(s,segs[k],fps);
  for(k=0;k<segs.length;k++){
   var st=Number(segs[k].start)+off,gap=Number(segs[k].slot)-segs[k].measured;
   closeGap(s,st+Number(segs[k].slot),gap,fps);
   segs[k].finalStart=st;
   off-=gap;
  }
  for(k=0;k<segs.length;k++){
   if(segs[k].kind!=="rewind")continue;
   if(job.look==="glitch"&&job.glitchKeys&&job.glitchKeys.length){
    for(i=0;i<segs[k].refs.length;i++){
     var ref=segs[k].refs[i];
     if(ref.audio)continue;
     var ins=findClipAt(s.videoTracks[ref.track],segs[k].finalStart,0.5/fps);
     var gtf=ins?transformComponent(ref.track,ins,true):null;
     if(gtf){
      var gIn=ins.inPoint?seconds(ins.inPoint):0,gKeys=[],gi;
      for(gi=0;gi<job.glitchKeys.length;gi++)gKeys.push({time:gIn+job.glitchKeys[gi].time,value:job.glitchKeys[gi].value,interp:job.glitchKeys[gi].interp});
      shakeOn(gtf,ins,"V"+(ref.track+1),{keys:gKeys});
     }else notes.push("Glitch-Look auf V"+(ref.track+1)+": Effekt „Transformieren“ fehlt.");
    }
   }
   if(job.soundFile){
    var sr=sound(pid,sid,{file:job.soundFile,at:segs[k].finalStart,duration:segs[k].measured,gain:Number(job.soundGain)||0,trim:true,autoTrack:true});
    if(sr&&sr.trackLabel)soundTracks.push(sr.trackLabel);
   }
  }
  var total=0;for(k=0;k<segs.length;k++)total+=segs[k].measured;
  return {delta:total,soundTracks:soundTracks,note:notes.join(" ")};
 }
 function timeSelect(pid,sid,job){
  var c0=activeCopy(pid,sid);
  return selectRefs(c0.s,job.refs||[],c0.fps);
 }
 // Zurück zum Original; die Arbeitskopie bleibt mit „(abgebrochen)“ im Projekt.
 function timeCancel(pid,sid,job){
  var p=project(),i,orig=null,copy=null;
  if(id(p)!==pid)throw Error("Anderes Projekt geöffnet.");
  for(i=0;i<p.sequences.numSequences;i++){
   if(String(p.sequences[i].sequenceID)===String(job.originalId))orig=p.sequences[i];
   if(String(p.sequences[i].sequenceID)===String(sid))copy=p.sequences[i];
  }
  if(!orig)throw Error("Original-Sequenz nicht gefunden.");
  if(copy&&!/\(abgebrochen\)$/.test(String(copy.name)))try{copy.name=String(copy.name)+" (abgebrochen)";}catch(ignore){}
  p.openSequence(orig.sequenceID);
  return {seqId:String(orig.sequenceID),seqName:String(orig.name)};
 }
 // Protokoll und Verlust-Prüfung: Alles hinter tEnd muss nach jedem Schritt noch da sein.
 function trackDump(s){
  var out=[],g,t,j,tracks,c,row;
  for(g=0;g<2;g++){
   tracks=g?s.audioTracks:s.videoTracks;
   for(t=0;t<tracks.numTracks;t++){
    if(!tracks[t]||!tracks[t].clips.numItems)continue;
    row=[];
    for(j=0;j<tracks[t].clips.numItems;j++){c=tracks[t].clips[j];row.push([String(c.name),seconds(c.start),seconds(c.end),c.inPoint?seconds(c.inPoint):null]);}
    out.push({track:(g?"A":"V")+(t+1),clips:row});
   }
  }
  return out;
 }
 function expectTail(s,mediaSet,tEnd,delta,fps){
  var out=[],g,t,j,tracks,c,a,b,split;
  for(g=0;g<2;g++){
   tracks=g?s.audioTracks:s.videoTracks;
   for(t=0;t<tracks.numTracks;t++){
    if(!tracks[t])continue;
    for(j=0;j<tracks[t].clips.numItems;j++){
     c=tracks[t].clips[j];a=seconds(c.start);b=seconds(c.end);
     if(b<=tEnd+0.5/fps)continue;
     split=g?isSourceAudio(s,t):!!mediaSet[t]&&!isStillClip(c);
     if(a>=tEnd-0.002)out.push({audio:!!g,track:t,start:a+delta,end:b+delta});
     else if(split)out.push({audio:!!g,track:t,start:tEnd+delta,end:b+delta});
     else out.push({audio:!!g,track:t,start:a,end:!g&&isStillClip(c)?b+delta:b});
    }
   }
  }
  return out;
 }
 function checkTail(s,want,fps,step){
  var i,j,tr,c,ok,lost=[];
  for(i=0;i<want.length;i++){
   tr=trackOf(s,want[i]);ok=false;
   for(j=0;tr&&j<tr.clips.numItems;j++){
    c=tr.clips[j];
    if(Math.abs(seconds(c.start)-want[i].start)<1.05/fps&&Math.abs(seconds(c.end)-want[i].end)<1.05/fps){ok=true;break;}
   }
   if(!ok)lost.push(refLabel(want[i])+" ("+want[i].start.toFixed(2)+"–"+want[i].end.toFixed(2)+" s)");
  }
  if(lost.length)throw Error("Hinter dem Schnitt fehlt etwas: "+lost.join(", ")+", nach „"+step+"“.");
 }
 function writeRewindLog(log){
  try{
   var f=new File(Folder.temp.fsName+"/TRIPPY-Rewind-Protokoll.json");f.encoding="UTF-8";
   if(f.open("w")){f.write(encode(log));f.close();}
  }catch(ignore){}
 }
 function rewind(pid,sid,job){
  var p=project(),s=p.activeSequence,i,k,notes=[];
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(String(s.name)))
   throw Error("Der aktive Short hat gewechselt. Eine SHORT_-Timeline öffnen.");
  checkTracksUnlocked(s);
  var fps=254016000000/Number(s.timebase);if(!isFinite(fps)||fps<=0)fps=60;
  var tStart=Number(job.timelineStart),tEnd=Number(job.timelineEnd),dur=Number(job.duration),delta=Number(job.delta),segs=job.segments||[];
  if(!(tEnd>tStart&&dur>0&&delta>0&&segs.length>0))throw Error("Ungültige Rewind-Werte.");
  // Halbautomatisch: Jedes Segment wird mit 1× eingesetzt. Platz dahinter = Länge nach dem Tempo
  // (bei Zeitlupe länger als der Clip); Strg+R ändert das Tempo, rewindFinish schließt die Lücken.
  var plan=segs,lay=[],cursor=tEnd;
  for(k=0;k<plan.length;k++){
   var sp=Number(plan[k].speed)||1,slot=sp<1?Math.ceil(dur*fps/sp-1e-6)/fps:dur;
   lay.push({kind:plan[k].kind,start:cursor,end:cursor+dur,duration:dur,slot:slot,speed:sp,reverse:!!plan[k].reverse,refs:[]});
   cursor+=slot;
  }
  segs=[];
  for(k=0;k<lay.length;k++)segs.push({kind:lay[k].kind,start:lay[k].start,end:lay[k].end,duration:dur,speed:1,reverse:false});
  delta=cursor-tEnd;
  function needsSpeed(k){return lay[k].reverse||Math.abs(lay[k].speed-1)>0.001;}
  try{app.enableQE();}catch(qeErr){throw Error("QE-DOM konnte nicht aktiviert werden: "+errorText(qeErr));}
  var qeSeq=qe.project.getActiveSequence();
  if(!qeSeq||(qeSeq.name&&String(qeSeq.name)!==String(s.name)))throw Error("QE-Sequenz stimmt nicht mit der Arbeitskopie überein.");
  var prevPos=typeof s.getPlayerPosition==="function"?s.getPlayerPosition():null;
  var gameIdx=typeof job.gameIndex==="number"?job.gameIndex:5,faceIdx=typeof job.faceIndex==="number"?job.faceIndex:1,itemsIdx=typeof job.itemsIndex==="number"?job.itemsIndex:3;
  var mediaSet={};
  mediaSet[gameIdx]=true;mediaSet[faceIdx]=true;mediaSet[itemsIdx]=true;
  if(s.videoTracks[0]&&s.videoTracks[0].clips.numItems>0&&!isStillClip(s.videoTracks[0].clips[0]))mediaSet[0]=true;
  var want=expectTail(s,mediaSet,tEnd,delta,fps),log={version:String(app.version||""),sequence:String(s.name),fps:fps,tStart:tStart,tEnd:tEnd,delta:delta,error:"",steps:[]},shifted=false;
  function mark(step,check){log.steps.push({step:step,tracks:trackDump(s)});if(check)checkTail(s,want,fps,step);}
  // Quellausschnitte vor dem Schneiden/Verschieben erfassen.
  var videoSources=[],audioSources=[],affected=[];
  for(i=0;i<s.videoTracks.numTracks;i++){
   if(!mediaSet[i])continue;
   var vt=s.videoTracks[i];
   if(!vt||!vt.clips.numItems)continue;
   var vc=findClipSpanning(vt,tStart+0.002,0.0001)||findClipAt(vt,tStart,0.5/fps);
   if(vc&&vc.projectItem&&!isStillClip(vc)){
    if(seconds(vc.end)<tEnd-0.5/fps)throw Error("Bereich auf V"+(i+1)+" enthält einen Schnitt.");
    var vIn=(vc.inPoint?seconds(vc.inPoint):0)+(tStart-seconds(vc.start));
    videoSources.push({index:i,clip:vc,item:vc.projectItem,srcIn:vIn});
   }
  }
  if(!videoSources.length)throw Error("Kein Videoclip im gewählten Rewind-Bereich gefunden.");
  // Premiere legt den Begleitton einer verschachtelten Quelle auf die gleiche Spurnummer (V6 → A6). Fehlt sie,
  // entstünde sie mitten im Umbau. Deshalb vor dem ersten Schnitt anlegen.
  var needAudio=0;
  for(i=0;i<videoSources.length;i++)if(videoSources[i].item.isSequence&&videoSources[i].item.isSequence())needAudio=Math.max(needAudio,videoSources[i].index+1);
  if(needAudio>s.audioTracks.numTracks){ensureAudioTracks(s,needAudio);qeSeq=qe.project.getActiveSequence();}
  for(i=0;i<s.audioTracks.numTracks;i++){
   var at=s.audioTracks[i];
   if(!at||!at.clips.numItems||!isSourceAudio(s,i))continue;
   var ac=findClipSpanning(at,tStart+0.002,0.0001)||findClipAt(at,tStart,0.5/fps);
   if(ac&&ac.projectItem){
    if(seconds(ac.end)<tEnd-0.5/fps)throw Error("Bereich auf A"+(i+1)+" enthält einen Schnitt.");
    var aIn=(ac.inPoint?seconds(ac.inPoint):0)+(tStart-seconds(ac.start));
    audioSources.push({index:i,clip:ac,item:ac.projectItem,srcIn:aIn});
   }
  }
  try{
   mark("Start");
   // 1) Alle nachfolgenden Clips synchron nach rechts verschieben; laufende Spuren bei tEnd teilen/verlängern.
   for(i=0;i<s.videoTracks.numTracks;i++){
    var vtr=s.videoTracks[i];
    if(!vtr||!vtr.clips.numItems)continue;
    var vSpan=findClipSpanning(vtr,tEnd,0.5/fps);
    var split=vSpan&&mediaSet[i]&&!isStillClip(vSpan);
    if(split)razorTrackAt(s,qeSeq,false,i,tEnd,fps);
    shiftClipsFrom(vtr,tEnd,delta);
    if(vSpan&&!split&&isStillClip(vSpan)){
     var ve=new Time();ve.seconds=seconds(vSpan.end)+delta;vSpan.end=ve;
    }
   }
   for(i=0;i<s.audioTracks.numTracks;i++){
    var atr=s.audioTracks[i];
    if(!atr||!atr.clips.numItems)continue;
    if(isSourceAudio(s,i)&&findClipSpanning(atr,tEnd,0.5/fps)){
     razorTrackAt(s,qeSeq,true,i,tEnd,fps);
    }
    shiftClipsFrom(atr,tEnd,delta);
   }
   shifted=true;
   mark("Verschieben",true);
   // 2) Rewind- und Replay-Segmente in die Lücke [tEnd, tEnd + delta] einsetzen.
   for(var vs=0;vs<videoSources.length;vs++){
    var src=videoSources[vs],vTrack=s.videoTracks[src.index],vLabel="V"+(src.index+1);
    var vNested=!!(src.item.isSequence&&src.item.isSequence());
    for(k=0;k<segs.length;k++){
     var seg=segs[k];
     var sub=vNested?src.item:excerpt(src.item,s.name+" "+seg.kind+" "+vLabel,src.srcIn,dur,true,false);
     var ins=insertTimeSegment(vTrack,src.index,false,sub,vNested,src.srcIn,dur,seg,fps,vLabel);
     copyClipStyle(src.clip,ins,src.index,notes);
     if(seg.kind==="rewind"&&job.look==="vhs"){
      setLumetri(src.index,ins,{saturation:65,contrast:25,sharpen:30},notes);
     }
     mark("Einsetzen "+vLabel+" "+seg.kind,true);
     if(needsSpeed(k))lay[k].refs.push({audio:false,track:src.index,start:seg.start});
    }
    affected.push(vLabel);
   }
   for(var as=0;as<audioSources.length;as++){
    var asrc=audioSources[as],aTrack=s.audioTracks[asrc.index],aLabel="A"+(asrc.index+1);
    var aNested=!!(asrc.item.isSequence&&asrc.item.isSequence());
    for(k=0;k<segs.length;k++){
     var aseg=segs[k];
     if(aseg.kind==="rewind"&&job.audioMode==="mute")continue;
     var asub=aNested?asrc.item:excerpt(asrc.item,s.name+" "+aseg.kind+" "+aLabel,asrc.srcIn,dur,false,true);
     insertTimeSegment(aTrack,asrc.index,true,asub,aNested,asrc.srcIn,dur,aseg,fps,aLabel);
     mark("Einsetzen "+aLabel+" "+aseg.kind,true);
     if(needsSpeed(k))lay[k].refs.push({audio:true,track:asrc.index,start:aseg.start});
    }
    affected.push(aLabel);
   }
   // 3) Rewind-Clips markieren. Glitch-Look und Rewind-Sound setzt rewindFinish an die echten Stellen.
   var steps=[],rwRefs=[],rpRefs=[],rpSpeed=1,rwSpeed=1;
   for(k=0;k<lay.length;k++){
    var target=lay[k].kind==="rewind"?rwRefs:rpRefs;
    for(i=0;i<lay[k].refs.length;i++)target.push(lay[k].refs[i]);
    if(lay[k].kind==="rewind")rwSpeed=lay[k].speed;else rpSpeed=lay[k].speed;
   }
   if(rwRefs.length)steps.push({kind:"rewind",speed:rwSpeed,reverse:true,refs:rwRefs});
   if(rpRefs.length)steps.push({kind:"replay",speed:rpSpeed,reverse:false,refs:rpRefs});
   if(!steps.length)throw Error("Keine Rewind-Clips eingesetzt.");
   var sel=selectRefs(s,steps[0].refs,fps);
   mark("Ende",true);
  }catch(e){
   log.error=errorText(e);log.steps.push({step:"Abbruch",tracks:trackDump(s)});
   // Bricht das Einfügen selbst ab, zusätzlich nennen, was hinten fehlt.
   if(shifted&&log.error.indexOf("Hinter dem Schnitt")<0)try{checkTail(s,want,fps,log.steps[log.steps.length-2].step);}catch(lostError){log.error+=" "+errorText(lostError);}
   throw Error(log.error);
  }finally{
   writeRewindLog(log);
   if(prevPos&&typeof s.setPlayerPosition==="function")try{s.setPlayerPosition(prevPos.ticks);}catch(ignore){}
  }
  return {manual:true,tracks:affected,delta:delta,segments:lay,steps:steps,selected:sel.selected,manualSelect:sel.manualSelect,note:notes.join(" ")};
 }
 // 0.2.31: Stimmeffekte. Das Segment wird aus dem Tonclip geschnitten und bekommt „Pitch Shifter“ und/oder
 // „Studio Reverb“. Bild, Tempo und Länge bleiben gleich. Der Clipname merkt Effekt und eigenen Schnitt am Ende (›).
 // Namen aus den Sprachdateien von Premiere 26 (en/de), Hall-Bereiche aus adm/StudioReverb.adm.
 var PITCH_FX=["Pitch Shifter","Tonhöhen-Schieber"],REVERB_FX=["Studio Reverb","Studio-Hall"];
 var VOICE_MARK=/^Stimme · (Reverb|Demon Voice|Slow Pitch)( ›)?$/,VOICE_NAMES={reverb:"Reverb",demon:"Demon Voice",slow:"Slow Pitch"};
 var P_RATIO=/^(Transpose Ratio|Verhältnis tauschen)$/i,P_DECAY=/^(Decay|Abklingen|Ausklang)$/i,P_WET=/^(Wet Output Level|Ausgangspegel Effektsignal)$/i;
 function voiceMark(clip){return VOICE_MARK.exec(String(clip&&clip.name||""));}
 function voiceSeq(pid,sid){
  var p=project(),s=p.activeSequence;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(String(s.name)))throw Error("Der aktive Short hat gewechselt. Eine SHORT_-Timeline öffnen.");
  return s;
 }
 function voiceInfo(pid,sid){
  var s=voiceSeq(pid,sid),tracks=[],segments=[],i,j;
  for(i=0;i<s.audioTracks.numTracks;i++){
   var clips=s.audioTracks[i].clips,role="";
   if(!clips.numItems)continue;
   for(j=0;j<clips.numItems;j++){
    role=role||stemRole(clips[j]);
    var m=voiceMark(clips[j]);
    if(m)segments.push({track:i,effect:m[1],start:seconds(clips[j].start),end:seconds(clips[j].end)});
   }
   tracks.push({index:i,role:role});
  }
  return {tracks:tracks,segments:segments};
 }
 function audioComponent(clip,names){
  var cs=clip.components,i,n;
  for(i=0;i<cs.numItems;i++)for(n=0;n<names.length;n++)if(String(cs[i].displayName)===names[n])return cs[i];
  return null;
 }
 function addAudioFx(track,index,at,names,fps){
  var clip=findClipAt(track,at,0.5/fps),label="A"+(index+1),n,fx;
  if(!clip)throw Error("Tonsegment auf "+label+" fehlt.");
  if(audioComponent(clip,names))throw Error("Auf dem Clip liegt schon „"+names[0]+"“. Diesen Effekt zuerst in Premiere entfernen.");
  for(n=0;n<names.length;n++){
   try{fx=qe.project.getAudioEffectByName(names[n]);if(fx)timeQEClip(track,clip,label,fps).addAudioEffect(fx);}catch(missing){}
   clip=findClipAt(track,at,0.5/fps);
   var comp=clip&&audioComponent(clip,names);
   if(comp)return comp;
  }
  throw Error("Premiere konnte „"+names[0]+"“ nicht auf "+label+" legen.");
 }
 function fxParam(comp,re,label){var pr=prop(comp,re);if(!pr)throw Error("Regler „"+label+"“ fehlt in „"+comp.displayName+"“.");return pr;}
 function setFx(pr,v,label){
  pr.setValue(v,1);
  if(Math.abs(Number(pr.getValue())-v)>Math.max(.003,Math.abs(v)*.01))throw Error("Premiere übernimmt „"+label+"“ nicht ("+pr.getValue()+" statt "+v+").");
 }
 function ratioOf(semitones){return Math.pow(2,semitones/12);}
 // Ein frischer Pitch Shifter ändert nichts, sein Startwert steht also für das Verhältnis 1.
 // Premiere 26 liefert 1/3: Der Bereich 0,5–2 (± 1 Oktave) ist auf 0–1 normiert. Alles andere ist unbekannt.
 function ratioScale(now){
  if(Math.abs(now-1)<=.001)return function(r){return r;};
  if(Math.abs(now-1/3)<=.001)return function(r){return (r-.5)/1.5;};
  throw Error("Skala von „Transpose Ratio“ unbekannt (Startwert "+now+"). Live-Prüfung auf einer Testkopie nötig.");
 }
 function applyPitch(clip,comp,job){
  var pr=fxParam(comp,P_RATIO,"Transpose Ratio"),scale=ratioScale(Number(pr.getValue())),i;
  if(job.effect==="demon"){setFx(pr,scale(ratioOf(-job.depth)),"Transpose Ratio");return;}
  if(typeof pr.areKeyframesSupported==="function"&&!pr.areKeyframesSupported())throw Error("„Transpose Ratio“ erlaubt keine Keyframes. Slow Pitch ist hier nicht möglich.");
  pr.setTimeVarying(true);
  var from=seconds(clip.inPoint),len=seconds(clip.end)-seconds(clip.start),steps=8;
  for(i=0;i<=steps;i++){
   var x=i/steps,t=from+x*len,v=scale(ratioOf(-job.depth*(job.curve==="late"?x*x:x)));
   pr.addKey(t);pr.setValueAtKey(t,v,1);
   if(!(Math.abs(Number(pr.getValueAtKey(t))-v)<=.005))throw Error("Premiere übernimmt den Pitch-Keyframe bei "+t.toFixed(2)+" s nicht.");
  }
 }
 function applyReverb(comp,hall,decay){
  var d=fxParam(comp,P_DECAY,"Decay"),w=fxParam(comp,P_WET,"Wet Output Level"),now=Number(d.getValue());
  // Decay läuft von 200 bis 10000 ms: Werte bis 1 sind also normiert, ab 200 echte Millisekunden.
  var norm01=now>=0&&now<=1;
  if(!norm01&&!(now>=200&&now<=10000))throw Error("Skala von „Decay“ unbekannt (Startwert "+now+"). Live-Prüfung auf einer Testkopie nötig.");
  setFx(d,norm01?(decay*1000-200)/9800:decay*1000,"Decay");
  var wet=Number(w.getValue());
  if(!(wet>=0&&wet<=100))throw Error("Skala von Wet Output Level unbekannt.");
  setFx(w,wet<=1?hall/100:hall,"Wet Output Level");
 }
 function clipSignature(clip){
  var out=[],cs=clip.components,i,j,v;
  for(i=0;i<cs.numItems;i++)for(j=0;j<cs[i].properties.numItems;j++){
   v="";try{v=String(cs[i].properties[j].getValue());}catch(ignore){}
   out.push(cs[i].displayName+"/"+cs[i].properties[j].displayName+"="+v);
  }
  return String(clip.name)+"|"+out.join("|");
 }
 function clipEndingAt(track,t,fps){for(var i=0;i<track.clips.numItems;i++)if(Math.abs(seconds(track.clips[i].end)-t)<0.5/fps)return track.clips[i];return null;}
 function continues(a,b,fps){
  return !!(a&&b&&a.projectItem&&b.projectItem&&String(a.projectItem.nodeId)===String(b.projectItem.nodeId)&&
   Math.abs(seconds(a.inPoint)+seconds(b.start)-seconds(a.start)-seconds(b.inPoint))<0.6/fps);
 }
 function extendTo(clip,t,fps,label){
  var e=new Time();e.seconds=t;clip.end=e;
  if(Math.abs(seconds(clip.end)-t)>0.55/fps)throw Error("Ton auf "+label+" ließ sich nicht wieder verbinden. Strg+Z verwenden.");
 }
 // Eigenen Schnitt bei t aufheben, wenn beide Seiten nahtlos und gleich eingestellt sind.
 function healCut(track,t,fps,label){
  var a=clipEndingAt(track,t,fps),b=findClipAt(track,t,0.5/fps);
  if(!continues(a,b,fps)||clipSignature(a)!==clipSignature(b))return;
  for(var i=0;i<b.components.numItems;i++){
   var props=b.components[i].properties;
   for(var j=0;j<props.numItems;j++){
    try{if(props[j].isTimeVarying&&props[j].isTimeVarying())return;}catch(ignore){return;}
   }
  }
  var end=seconds(b.end);b.remove(false,false);extendTo(a,end,fps,label);
 }
 // Effektsegment durch den unveränderten Ton links davon ersetzen.
 function clearVoice(track,seg,fps,label,cutRight){
  var start=seconds(seg.start),end=seconds(seg.end),left=clipEndingAt(track,start,fps);
  if(voiceMark(left)||!continues(left,seg,fps))throw Error("Der Ton vor dem Effekt auf "+label+" passt nicht mehr dazu. Effekt in Premiere mit Strg+Z oder im Effektfenster entfernen.");
  seg.remove(false,false);
  extendTo(left,end,fps,label);
  if(cutRight)healCut(track,end,fps,label);
 }
 function voiceAdd(pid,sid,job){
  var s=voiceSeq(pid,sid),index=Number(job.track),track=s.audioTracks[index],label="A"+(index+1),fps=254016000000/Number(s.timebase),name=VOICE_NAMES[job.effect];
  var at=Math.round(Number(job.at)*fps)/fps,dur=Number(job.duration),depth=Number(job.depth),hall=Number(job.hall),decay=Number(job.decay),pitch=job.effect!=="reverb";
  if(!name||!(at>=0)||!(dur>=.2&&dur<=20)||(pitch&&!(depth>=1&&depth<=12))||!(hall>=0&&hall<=100)||(hall>0&&!(decay>=.2&&decay<=10)))throw Error("Ungültige Werte für den Stimmeffekt.");
  if(!track||!track.clips.numItems)throw Error("Auf "+label+" liegt kein Ton.");
  if(isTrackLocked(track))throw Error(label+" ist gesperrt.");
  var clip=findClipSpanning(track,at+0.5/fps,0.0001)||findClipAt(track,at,0.5/fps);
  if(!clip)throw Error("Am Abspielkopf liegt auf "+label+" kein Ton.");
  if(voiceMark(clip))throw Error("Hier liegt schon ein Stimmeffekt. Diesen zuerst entfernen.");
  if(stemRole(clip)!=="Stimme"&&job.whole!==true)throw Error(label+" ist keine getrennte Stimme. Spur bewusst auswählen.");
  // Links bleibt immer mindestens ein Bild unveränderter Ton: Damit lässt sich der Effekt sauber entfernen.
  at=Math.max(at,seconds(clip.start)+1/fps);
  var clipEnd=seconds(clip.end),end=Math.min(Math.round((at+dur)*fps)/fps,clipEnd),cutRight=clipEnd-end>0.5/fps;
  if(!cutRight&&voiceMark(findClipAt(track,clipEnd,0.5/fps))){
   // Unbearbeiteten linken Anker des nachfolgenden Effekts erhalten.
   end=clipEnd-1/fps;cutRight=true;
  }
  if(!cutRight)end=clipEnd;
  if(end-at<.2-0.5/fps)throw Error("Bis zum Clipende bleiben weniger als 0,2 s.");
  app.enableQE();
  var qs=qe.project.getActiveSequence(),pos=s.getPlayerPosition();
  if(!qs||(qs.name&&String(qs.name)!==String(s.name)))throw Error("QE-Sequenz stimmt nicht mit dem Short überein.");
  try{
   if(cutRight)razorTrackAt(s,qs,true,index,end,fps);
   razorTrackAt(s,qs,true,index,at,fps);
   var seg=findClipAt(track,at,0.5/fps);
   if(!seg||Math.abs(seconds(seg.end)-end)>0.55/fps)throw Error("Tonsegment auf "+label+" stimmt nicht.");
   if(pitch){var pc=addAudioFx(track,index,at,PITCH_FX,fps);applyPitch(findClipAt(track,at,0.5/fps),pc,job);}
   if(hall>0)applyReverb(addAudioFx(track,index,at,REVERB_FX,fps),hall,decay);
   seg=findClipAt(track,at,0.5/fps);
   seg.name="Stimme · "+name+(cutRight?" ›":"");
   if(!voiceMark(seg))throw Error("Premiere übernimmt die Markierung des Segments nicht.");
  }catch(e){
   var undone="";
   try{
    var bad=findClipAt(track,at,0.5/fps);
    if(bad)clearVoice(track,bad,fps,label,cutRight);else if(cutRight)healCut(track,end,fps,label);
   }catch(u){undone=" Rücknahme unvollständig: "+errorText(u);}
   throw Error(errorText(e)+undone);
  }finally{try{s.setPlayerPosition(pos.ticks);}catch(ignore){}}
  return {effect:name,trackLabel:label,start:at,end:end,shortened:end-at<dur-0.6/fps};
 }
 // Erster Stimmeffekt legt eine Kopie an, weitere arbeiten in dieser Kopie. Der Ausgangs-Short bleibt unverändert.
 function voiceApply(pid,sid,job){
  var s=voiceSeq(pid,sid);
  if(/ · Stimme$/.test(String(s.name)))return voiceAdd(pid,sid,job);
  return timeEffectOnCopy(voiceAdd,"Stimme",true)(pid,sid,job);
 }
 function voiceRemove(pid,sid,job){
  var s=voiceSeq(pid,sid),fps=254016000000/Number(s.timebase),name=VOICE_NAMES[job.effect],at=Number(job.at),i,j,all=[],here=[];
  for(i=0;i<s.audioTracks.numTracks;i++)for(j=0;j<s.audioTracks[i].clips.numItems;j++){
   var c=s.audioTracks[i].clips[j],m=voiceMark(c);
   if(!m||m[1]!==name)continue;
   var hit={track:i,clip:c,cut:!!m[2]};all.push(hit);
   if(seconds(c.start)<=at+0.5/fps&&seconds(c.end)>at+0.0001)here.push(hit);
  }
  if(!all.length)throw Error("In diesem Short liegt kein Effekt „"+name+"“.");
  var pick=here.length===1?here[0]:all.length===1?all[0]:null;
  if(!pick)throw Error("Abspielkopf auf das Segment mit „"+name+"“ setzen.");
  var label="A"+(pick.track+1),track=s.audioTracks[pick.track];
  if(isTrackLocked(track))throw Error(label+" ist gesperrt.");
  var start=seconds(pick.clip.start),end=seconds(pick.clip.end);
  clearVoice(track,pick.clip,fps,label,pick.cut);
  return {effect:name,trackLabel:label,start:start,end:end};
 }
 // Phase 2: Liest auf einer Testkopie Reglernamen, Startwerte, Schreibbarkeit und Keyframes aus.
 // Läuft nur in Projekten mit „Testkopie“ im Namen und nur auf einer eigenen Sequenzkopie.
 function probeParam(pr,clip){
  var r={name:String(pr.displayName),start:null,keyframes:null,writable:null,keyWritable:null},v,t=seconds(clip.inPoint)+.1;
  try{r.start=pr.getValue();}catch(e){r.error=errorText(e);return r;}
  try{r.keyframes=!!pr.areKeyframesSupported();}catch(ignore){}
  if(typeof r.start!=="number")return r;
  v=r.start>.5?r.start*.8:r.start+.1;
  try{pr.setValue(v,1);r.writable=Math.abs(Number(pr.getValue())-v)<=Math.max(.003,Math.abs(v)*.01);r.written=v;r.readBack=pr.getValue();}catch(we){r.writable=false;r.error=errorText(we);}
  if(r.keyframes)try{pr.setTimeVarying(true);pr.addKey(t);pr.setValueAtKey(t,v,1);r.keyReadBack=pr.getValueAtKey(t);r.keyWritable=Math.abs(Number(r.keyReadBack)-v)<=Math.max(.003,Math.abs(v)*.01);}catch(ke){r.keyWritable=false;r.error=errorText(ke);}
  try{pr.setTimeVarying(false);}catch(ignore){}
  try{pr.setValue(r.start,1);}catch(ignore){}
  return r;
 }
 function voiceProbeOn(pid,sid,job){
  var s=voiceSeq(pid,sid),fps=254016000000/Number(s.timebase),index=Number(job.track),track=s.audioTracks[index],out=[],k,j;
  if(!track||!track.clips.numItems)throw Error("Auf A"+(index+1)+" liegt kein Ton.");
  app.enableQE();
  var at=seconds(track.clips[0].start),sets=[PITCH_FX,REVERB_FX],length=Number(s.end);
  for(k=0;k<sets.length;k++){
   var r={effect:sets[k][0],params:[]};
   try{
    var comp=addAudioFx(track,index,at,sets[k],fps);
    r.found=String(comp.displayName);r.matchName=String(comp.matchName);
    for(j=0;j<comp.properties.numItems;j++)r.params.push(probeParam(comp.properties[j],findClipAt(track,at,0.5/fps)));
   }catch(e){r.error=errorText(e);}
   out.push(r);
  }
  return {version:String(app.version||""),track:"A"+(index+1),effects:out,lengthUnchanged:Number(s.end)===length};
 }
 function voiceProbe(pid,sid,job){
  if(!/testkopie/i.test(String(project().name)))throw Error("Die Live-Prüfung läuft nur in einem Projekt mit „Testkopie“ im Namen.");
  var r=timeEffectOnCopy(voiceProbeOn,"Stimmprobe",true)(pid,sid,job),p=project(),i;
  for(i=0;i<p.sequences.numSequences;i++)if(String(p.sequences[i].sequenceID)===sid)openTimeline(p,p.sequences[i]);
  for(i=p.sequences.numSequences-1;i>=0;i--)if(String(p.sequences[i].sequenceID)===r.seqId&&r.seqId!==sid)dropSequence(p,p.sequences[i]);
  return r;
 }
 function renderShort(pid,sid,destination,presetPath){
  return exportShort(pid,sid,destination,false,presetPath,true);
 }
 function exportShort(pid,sid,destination,startQueue,presetPath,direct){
  var p=project(),s=p.activeSequence;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid||!/^SHORT_/i.test(s.name))throw Error("Aktiven Short prüfen. Sequenz hat gewechselt.");
  var st=s.getSettings(),w=Number(st.videoFrameWidth),h=Number(st.videoFrameHeight);
  if(!(w>0&&h>0&&16*w===9*h))throw Error("Export benötigt eine 9:16-Sequenz. Aktuell "+w+" × "+h+".");
  if(!(Number(s.end)>0))throw Error("Die aktive Sequenz ist leer.");
  var file=new File(destination);
  if(!/\.mp4$/i.test(destination)||!file.parent.exists||file.exists)throw Error("MP4-Ziel belegt oder Ordner nicht verfügbar.");
  var folder=Folder.startup.fsName+"/MediaIO/systempresets/4E49434B_48323634/";
  if(presetPath&&!/\.epr$/i.test(presetPath))throw Error("Bitte eine .epr-Datei wählen.");
  var preset=new File(presetPath||folder+"00 - Match Source - High bitrate.epr");
  if(!preset.exists)throw Error("Exportvorgabe fehlt. Bitte die Vorgabe neu auswählen.");
  if(typeof s.getExportFileExtension==="function"){
   var ext=String(s.getExportFileExtension(preset.fsName));
   if(!/^\.?mp4$/i.test(ext))throw Error("Die gewählte Vorgabe liefert keine MP4-Datei.");
  }
  if(direct===true){
   if(!s.exportAsMediaDirect)throw Error("Direktexport ist in dieser Premiere-Version nicht verfügbar.");
   var ok=s.exportAsMediaDirect(file.fsName,preset.fsName,0);
   var output=new File(destination);
   if(!ok||!output.exists||!(output.length>0))throw Error("Direktexport nicht bestätigt. MP4 im Zielordner prüfen.");
   return {output:output.fsName};
  }
  var encoder=app.encoder;
  if(!encoder||!encoder.launchEncoder||!encoder.encodeSequence)throw Error("Adobe Media Encoder fehlt. Passende Version zu Premiere installieren.");
  try{if(encoder.launchEncoder()!==0)throw Error("Start fehlgeschlagen");}
  catch(e){throw Error("Adobe Media Encoder konnte nicht gestartet werden. Installation und Version prüfen.");}
  if(!p.activeSequence||String(p.activeSequence.sequenceID)!==sid||id(project())!==pid)throw Error("Aktiver Short hat gewechselt.");
  var job=encoder.encodeSequence(s,file.fsName,preset.fsName,0,0);
  if(!job||String(job)==="0")throw Error("Media Encoder hat den Exportauftrag abgelehnt. Ziel und Preset prüfen.");
  var started=false;
  if(startQueue===true){
   try{started=encoder.startBatch()===0;}catch(ignore){}
  }
  return {jobId:String(job),output:file.fsName,started:started};
 }
 // Longform-Tab: Bausteine für 16:9-Sequenzen. Eigene Funktionen, damit SHORT_-Abläufe unverändert bleiben.
 // Vorhandene Clips werden nie verschoben oder überschrieben; bei Fehlern wird alles Eingefügte entfernt.
 var LF_TIMES={item:[0.18,0.18],like:[0.25,0.25],intro:[0.60,0.50],outro:[0.25,0.50]};
 // Item „Reinfliegen + Puls“: rein 0,3 s, raus 0,4 s (0,15 s ausholen, dann weg).
 var LF_FLY=[0.30,0.40];
 // Bewegungsplan in ganzen Frames. pos: 0 = Zielstelle, 1 = außerhalb des Bildes. scale: Anteil der eingestellten Größe.
 // Hängt nur von Länge und Bildrate ab; daran erkennt lfItemKeys später unveränderte Items.
 function lfFly(frames,fps){
  var pos=[],scale=[],end=frames-1,fin=Math.round(LF_FLY[0]*fps),last=frames-Math.round(LF_FLY[1]*fps),wind=last+Math.round(0.15*fps),step=Math.round(0.4*fps),n=6,k,f,t;
  function add(list,frame,v){if(!list.length||frame>list[list.length-1][0])list.push([frame,v]);}
  function breath(frame){return 1+0.017*Math.cos(2*Math.PI*(frame-fin)/(4.8*fps));}
  for(k=0;k<=n;k++){f=Math.round(fin*k/n);t=Math.pow(1-f/fin,3);add(pos,f,t);add(scale,f,0.88+(breath(fin)-0.88)*(1-t));}
  for(f=fin+step;f<last-step/2;f+=step)add(scale,f,breath(f));
  add(scale,last,breath(last));add(scale,wind,1.03);
  // Doppelte Keyframes an der Zielstelle: sonst zieht Premieres Bewegungspfad das stehende Item leicht mit.
  add(pos,fin+1,0);add(pos,wind-1,0);add(pos,wind,0);
  for(k=1;k<=n;k++){f=wind+Math.round((end-wind)*k/n);t=Math.pow((f-wind)/(end-wind),2);add(pos,f,t);add(scale,f,1.03-0.13*t);}
  return {pos:pos,scale:scale};
 }
 // Mittelpunkt außerhalb des Bildes, am näheren Rand; genau in der Mitte rechts.
 function lfFlyOff(x,width){var half=width*0.55+0.01;return x<0.5?-half:1+half;}
 // clip.move() ändert nur die Zeit, nicht den Platz in der Clipliste der Spur. Stimmt die Reihenfolge nicht, zeichnet Premiere Clips nicht.
 function lfSorted(track){
  for(var i=1;i<track.clips.numItems;i++)if(seconds(track.clips[i].start)<seconds(track.clips[i-1].start)-0.001)return false;
  return true;
 }
 function lfTrackFree(track,start,end,fps){
  if(isTrackLocked(track)||(typeof track.isMuted==="function"&&track.isMuted())||!lfSorted(track))return false;
  for(var i=0;i<track.clips.numItems;i++){
   var c=track.clips[i];
   if(Math.round(seconds(c.start)*fps)<end&&Math.round(seconds(c.end)*fps)>start)return false;
  }
  return true;
 }
 // Erste freie Spur oberhalb aller Bilder, die im Zeitraum liegen.
 function lfVideoTrack(s,start,end,fps){
  var n=s.videoTracks.numTracks,i,j,from=0;
  for(i=0;i<n;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++){
   var c=s.videoTracks[i].clips[j];
   if(Math.round(seconds(c.start)*fps)<end&&Math.round(seconds(c.end)*fps)>start)from=i+1;
  }
  for(i=Math.max(1,from);i<n;i++)if(lfTrackFree(s.videoTracks[i],start,end,fps))return i;
  try{app.enableQE();qe.project.getActiveSequence().addTracks(1,n,0);}catch(ignore){}
  if(s.videoTracks.numTracks<=n)throw Error("Keine freie Bildspur. In Premiere oben eine Bildspur hinzufügen und erneut einfügen.");
  return n;
 }
 // Probeweise hinter allen Clips einsetzen: zeigt Begleitclips auf anderen Spuren und die ungekürzte Länge.
 // Danach direkt an der Zielstelle einsetzen, nie dorthin schieben (siehe lfSorted), und kürzen.
 function lfPut(track,item,start,frames,fps,label,placed){
  var s=project().activeSequence,i,j,g,tracks,stage=start,ids={},clip=null,count=track.clips.numItems,stray=false,others=[],natural;
  for(g=0;g<2;g++){
   tracks=g?s.audioTracks:s.videoTracks;
   for(i=0;i<tracks.numTracks;i++)for(j=0;j<tracks[i].clips.numItems;j++){
    stage=Math.max(stage,Math.ceil(seconds(tracks[i].clips[j].end)*fps-0.001));ids[String(tracks[i].clips[j].nodeId)]=true;
    others.push({clip:tracks[i].clips[j],start:seconds(tracks[i].clips[j].start),end:seconds(tracks[i].clips[j].end)});
   }
  }
  var t=new Time();t.seconds=stage/fps;
  track.overwriteClip(item,t);
  for(i=0;i<track.clips.numItems;i++)if(!ids[String(track.clips[i].nodeId)]){clip=track.clips[i];break;}
  if(!clip||track.clips.numItems!==count+1)throw Error("Einfügen auf "+label+" konnte nicht bestätigt werden. Timeline prüfen.");
  placed.push(clip);
  for(g=0;g<2;g++){
   tracks=g?s.audioTracks:s.videoTracks;
   for(i=0;i<tracks.numTracks;i++)for(j=0;j<tracks[i].clips.numItems;j++){
    var other=tracks[i].clips[j],key=String(other.nodeId);
    if(!ids[key]&&key!==String(clip.nodeId)){placed.push(other);stray=true;}
   }
  }
  if(stray)throw Error("Unerwarteter Begleitclip beim Einfügen auf "+label+".");
  natural=Math.round((seconds(clip.end)-seconds(clip.start))*fps);
  var trim=frames>0;if(!trim)frames=natural;
  if(stage!==start){
   clip.remove(false,false);
   if(track.clips.numItems!==count)throw Error("Probeclip auf "+label+" konnte nicht entfernt werden. Timeline prüfen.");
   placed.pop();clip=null;
   if(!lfTrackFree(track,start,start+Math.max(natural,frames),fps))throw Error("Auf "+label+" ist hier zu wenig Platz.");
   t=new Time();t.seconds=start/fps;track.overwriteClip(item,t);
   for(i=0;i<track.clips.numItems;i++)if(!ids[String(track.clips[i].nodeId)]){clip=track.clips[i];break;}
   if(!clip||track.clips.numItems!==count+1)throw Error("Einfügen auf "+label+" konnte nicht bestätigt werden. Timeline prüfen.");
   placed.push(clip);
   for(i=0;i<others.length;i++)if(Math.abs(seconds(others[i].clip.start)-others[i].start)>.55/fps||Math.abs(seconds(others[i].clip.end)-others[i].end)>.55/fps)
    throw Error("Beim Einfügen auf "+label+" hat sich ein anderer Clip verändert. Mit Strg+Z zurücknehmen.");
  }
  if(trim)placeStill(clip,start,frames,fps,label);
  if(!lfSorted(track))throw Error("Premiere hat den Clip auf "+label+" falsch einsortiert; er wäre unsichtbar.");
  if(Math.abs(seconds(clip.start)-start/fps)>.55/fps||Math.abs(seconds(clip.end)-(start+frames)/fps)>.55/fps)
   throw Error("Baustein liegt auf "+label+" nicht an der vorgesehenen Stelle.");
  return clip;
 }
 // Keyframes auf ganze, voneinander verschiedene Frames legen; Premiere fasst engere Zeiten zusammen.
 function lfKeys(clip,pr,list,fps,label){
  if(!pr)throw Error("Effektparameter fehlt: "+label);
  var t0=seconds(clip.inPoint),k,t,key,got,want,ok,frame=-1;
  pr.setTimeVarying(true);
  for(k=0;k<list.length;k++){
   frame=Math.max(frame+1,Math.round(list[k][0]*fps));t=t0+frame/fps;want=list[k][1];pr.addKey(t);key=findKeyNear(pr,t);pr.setValueAtKey(key,want,1);
   got=typeof pr.getValueAtKey==="function"?pr.getValueAtKey(key):want;
   // Pegel liegen zwischen 0 und 1 und brauchen eine engere Prüfung als Prozentwerte.
   if(want instanceof Array)ok=got&&Math.abs(Number(got[0])-want[0])<0.011&&Math.abs(Number(got[1])-want[1])<0.011;
   else ok=Math.abs(Number(got)-want)<(Math.abs(want)<=1?Math.abs(want)*0.02+0.0001:0.055);
   if(!ok)throw Error("Premiere übernimmt Keyframes für "+label+" nicht.");
  }
 }
 // Weicher Verlauf von a nach b: langsam los, langsam aus, damit der Übergang nicht ruckt.
 function lfFade(list,from,to,a,b){
  var k,n=6,e;for(k=0;k<=n;k++){e=(1-Math.cos(Math.PI*k/n))/2;list.push([from+(to-from)*k/n,k===n?b:a+(b-a)*e]);}
  return list;
 }
 function lfBin(p,item){
  try{
   var kids=p.rootItem.children,bin=null,i;
   for(i=0;i<kids.numItems;i++)if(kids[i].type===2&&String(kids[i].name)==="TRIPPY Longform")bin=kids[i];
   if(!bin)bin=p.rootItem.createBin("TRIPPY Longform");
   if(bin)item.moveBin(bin);
  }catch(ignore){}
 }
 // Neu importierte Dateien in den Ordner legen; schon vorhandene bleiben, wo sie sind.
 function lfItem(p,file){
  var old=mediaHits(p,file),item=sourceItem(p,file);
  if(!old)lfBin(p,item);
  return item;
 }
 // Gameplay für das Intro: unterstes Bild am Abspielkopf. Alles prüfen, bevor etwas eingefügt wird.
 function lfGameplay(s,start,end,fps){
  var i,j,c,a,b,motion,sc,ps;
  for(i=0;i<s.videoTracks.numTracks;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++){
   c=s.videoTracks[i].clips[j];a=Math.round(seconds(c.start)*fps);b=Math.round(seconds(c.end)*fps);
   if(a>start||b<=start)continue;
   if(b<end)throw Error("Im Intro liegt nach "+((b-start)/fps).toFixed(2)+" s ein Schnitt. Intro kürzen oder den Abspielkopf versetzen.");
   if((typeof c.getSpeed==="function"&&Math.abs(Number(c.getSpeed())-1)>0.001)||(typeof c.isSpeedReversed==="function"&&c.isSpeedReversed()))
    throw Error("Das Gameplay hat ein geändertes Tempo. Intro an einer Stelle mit 100 % einfügen.");
   if(!c.projectItem||(typeof c.projectItem.isSequence==="function"&&c.projectItem.isSequence()))throw Error("Das Gameplay ist verschachtelt. Intro direkt über einer Videodatei einfügen.");
   motion=component(c,MOTION);sc=prop(motion,SCALE);ps=prop(motion,/^Position$/i);
   if(!sc||!ps)throw Error("Bewegung des Gameplays nicht lesbar.");
   if((sc.isTimeVarying&&sc.isTimeVarying())||(ps.isTimeVarying&&ps.isTimeVarying()))throw Error("Das Gameplay ist hier bereits animiert. Intro an einer anderen Stelle einfügen.");
   return {clip:c,scale:Number(sc.getValue()),pos:[Number(ps.getValue()[0]),Number(ps.getValue()[1])],from:seconds(c.inPoint)+start/fps-seconds(c.start)};
  }
  throw Error("Am Abspielkopf liegt kein Gameplay.");
 }
 function lfSound(p,s,sound,start,fps,placed){
  var item=lfItem(p,sound.file),len=0,i,n=s.audioTracks.numTracks,ti=-1;
  try{len=seconds(item.getOutPoint(2))-(typeof item.getInPoint==="function"?seconds(item.getInPoint(2)):0);}catch(ignore){}
  if(!(len>0&&len<=30))throw Error("Sound muss zwischen 0 und 30 s lang sein.");
  var end=start+Math.ceil(len*fps);
  // Aufnahmespuren haben an Schnitten Lücken. Nur leere Spuren oder Spuren mit genau diesem Sound nutzen.
  var own=String(sound.file).split(/[\\\/]/).pop(),used,j;
  for(i=1;i<n&&ti<0;i++){
   used=false;
   for(j=0;j<s.audioTracks[i].clips.numItems;j++)if(String(s.audioTracks[i].clips[j].name)!==own)used=true;
   if(!used&&lfTrackFree(s.audioTracks[i],start,end,fps))ti=i;
  }
  if(ti<0){
   try{app.enableQE();qe.project.getActiveSequence().addTracks(0,0,1,1,n);}catch(ignore2){}
   if(s.audioTracks.numTracks<=n)throw Error("Keine freie Tonspur. In Premiere eine Tonspur hinzufügen und erneut einfügen.");
   ti=n;
  }
  var clip=lfPut(s.audioTracks[ti],item,start,0,fps,"A"+(ti+1),placed);
  if(seconds(clip.end)*fps>end+1)throw Error("Sound ist länger als erwartet.");
  if(sound.gain)soundLevel(clip,Number(sound.gain));
  return "A"+(ti+1);
 }
 // Eindeutige QE-Zuordnung: addEffect() könnte bei gerundeten Zeiten einen anderen Clip treffen.
 function lfBlur(track,index,clip,fps){
  var blur=component(clip,BLUR),names=["Gaussian Blur","Gaußscher Weichzeichner","Blur (Gaussian)","Weichzeichnen (Gaußsch)"],i,fx;
  if(!blur){
   app.enableQE();
   var qc=timeQEClip(track,clip,"V"+(index+1),fps);
   for(i=0;i<names.length&&!blur;i++){
    fx=null;try{fx=qe.project.getVideoEffectByName(names[i]);}catch(ignore){}
    if(fx){qc.addVideoEffect(fx);blur=component(clip,BLUR);}
   }
  }
  if(!blur)throw Error("Gaußscher Weichzeichner konnte nicht hinzugefügt werden.");
  return blur;
 }
 function longform(pid,sid,job){
  var p=project(),s=p.activeSequence,placed=[],i,note="",soundLabel="";
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Die aktive Sequenz hat gewechselt. Erneut einfügen.");
  if(/^SHORT_/i.test(String(s.name)))throw Error("Longform-Bausteine gehören in eine 16:9-Sequenz, nicht in einen Short.");
  var st=s.getSettings(),w=Number(st.videoFrameWidth),h=Number(st.videoFrameHeight),fps=254016000000/Number(s.timebase);
  if(!(w>0&&h>0&&Math.abs(w/h-16/9)<0.01))throw Error("Longform benötigt eine 16:9-Sequenz. Aktuell "+w+" × "+h+".");
  var times=LF_TIMES[job.kind],png=/\.(png|tga)$/i.test(job.file),mov=/\.mov$/i.test(job.file);
  if(!times||!(png||mov)||!(fps>0&&isFinite(fps))||!(Number(job.at)>=0))throw Error("Ungültige Einfügewerte.");
  if(!(job.hold>=0.1&&job.hold<=30))throw Error("Dauer 0,1–30 s wählen.");
  if(!(job.x>=0&&job.x<=1&&job.y>=0&&job.y<=1&&job.width>0&&job.width<=1))throw Error("Position oder Größe ungültig.");
  if(png&&!(job.naturalWidth>0))throw Error("Bildbreite fehlt.");
  // Intro: der Verlauf ins Match (0,5–10 s) folgt auf die Standzeit.
  var fly=job.kind==="item"&&job.anim==="fly";if(fly)times=LF_FLY;
  var fin=times[0],fout=job.kind==="intro"&&job.fade>=0.5&&job.fade<=10?Number(job.fade):times[1],total=fin+Number(job.hold)+fout,start=Math.round(job.at*fps),item=lfItem(p,job.file),frames;
  if(mov){
   var src=0;try{src=seconds(item.getOutPoint(1));}catch(ignore){}
   if(src>0)total=Math.min(total,src);
  }
  frames=Math.max(1,Math.round(total*fps));total=frames/fps;
  // Bilder kommen erst in Standardlänge (meist 5 s) auf die Spur; so viel Platz muss frei sein.
  var room=frames,still=0;
  if(png){try{still=seconds(item.getOutPoint(1))-(typeof item.getInPoint==="function"?seconds(item.getInPoint(1)):0);}catch(ignore5){}room=Math.max(frames,Math.ceil((still>0&&still<=60?still:5)*fps));}
  var game=job.kind==="intro"?lfGameplay(s,start,start+frames,fps):null;
  try{
   if(game){
    var gi=lfVideoTrack(s,start,start+frames,fps),sub=excerpt(game.clip.projectItem,"Intro-Gameplay",game.from,total,true,false);
    lfBin(p,sub);
    var copy=lfPut(s.videoTracks[gi],sub,start,frames,fps,"V"+(gi+1),placed),blur=lfBlur(s.videoTracks[gi],gi,copy,fps);
    var edge=prop(blur,/Repeat Edge|Kantenpixel|Randpixel/i);if(edge)try{edge.setValue(true,1);}catch(ignore3){}
    if(!edge||!edge.getValue())note="Kantenpixel konnten nicht gesetzt werden; dunkle Ränder im Intro prüfen. ";
    var strength=Number(job.blur);if(!(strength>=0&&strength<=200))strength=40;
    var cm=component(copy,MOTION),cs=prop(cm,SCALE),turn=Math.max(0,total-fout);
    setValue(cs,game.scale*1.06,"Skalierung");setValue(prop(cm,/^Position$/i),game.pos,"Position");
    lfKeys(copy,prop(blur,BLUR_AMOUNT),lfFade(turn>0?[[0,strength]]:[],turn,total,strength,0),fps,"Weichzeichner");
    lfKeys(copy,cs,lfFade(turn>0?[[0,game.scale*1.06]]:[],turn,total,game.scale*1.06,game.scale),fps,"Zoom");
    if(game.clip.components.numItems>2)note+="Weitere Effekte des Gameplays, z. B. Farbe, sind in der Intro-Kopie nicht enthalten.";
   }
   var vi=lfVideoTrack(s,start,start+room,fps);
   if(mov){item=excerpt(item,"Longform",0,total,true,false);lfBin(p,item);}
   var clip=lfPut(s.videoTracks[vi],item,start,frames,fps,"V"+(vi+1),placed);
   if(png){
    var motion=component(clip,MOTION),sc=prop(motion,SCALE),ps=prop(motion,/^Position$/i),op=prop(component(clip,OPACITY),/^(Opacity|Deckkraft)$/i);
    var size=job.width*w/job.naturalWidth*100,last=total-fout;
    setValue(sc,size,"Skalierung");setValue(ps,[job.x,job.y],"Position");
    if(fly){
     var way=lfFly(frames,fps),off=lfFlyOff(job.x,job.width),list=[];
     for(i=0;i<way.scale.length;i++)list.push([way.scale[i][0]/fps,size*way.scale[i][1]]);
     lfKeys(clip,sc,list,fps,"Größe");list=[];
     for(i=0;i<way.pos.length;i++)list.push([way.pos[i][0]/fps,[job.x+(off-job.x)*way.pos[i][1],job.y]]);
     lfKeys(clip,ps,list,fps,"Position");
    }else if(job.kind==="item"){
     lfKeys(clip,sc,[[0,size*0.8],[0.1,size*1.1],[fin,size]],fps,"Pop");
     lfKeys(clip,op,[[0,0],[0.1,100],[last,100],[total,0]],fps,"Deckkraft");
    }else{
     if(job.kind==="outro")lfKeys(clip,sc,[[0,size*0.92],[0.15,size*1.04],[fin,size]],fps,"Mini-Pop");
     else if(job.kind==="like")lfKeys(clip,ps,[[0,[job.x,job.y+16/1080]],[fin,[job.x,job.y]]],fps,"Position");
     else lfKeys(clip,prop(lfBlur(s.videoTracks[vi],vi,clip,fps),BLUR_AMOUNT),[[0,60],[fin,0]],fps,"Text-Unschärfe");
     if(job.kind==="intro")lfKeys(clip,op,lfFade([[0,0],[fin,100]],Math.max(last,fin+1/fps),total,100,0),fps,"Deckkraft");
     else lfKeys(clip,op,[[0,0],[fin,100],[last,100],[total,0]],fps,"Deckkraft");
    }
   }
   // peak: Höhepunkt des Sounds in s; er liegt mitten im Verlauf ins Match, auch wenn eine MOV die Länge vorgibt.
   if(job.sound&&job.sound.file)soundLabel=lfSound(p,s,job.sound,start+(job.sound.peak>=0?Math.max(0,Math.round((total-Math.min(fout,total)/2-Number(job.sound.peak))*fps)):0),fps,placed);
  }catch(err){
   var failed=false;
   for(i=placed.length-1;i>=0;i--)try{placed[i].remove(false,false);}catch(ignore4){failed=true;}
   throw Error(errorText(err)+(failed?" Rücknahme unvollständig; Timeline prüfen.":""));
  }
  var clips=[];for(i=0;i<placed.length;i++)clips.push({id:String(placed[i].nodeId),name:String(placed[i].name)});
  return {label:"V"+(vi+1)+(soundLabel?" und "+soundLabel:""),duration:total,note:note,clips:clips};
 }
 // Match-Import: Spielzeiten über die Quellaufnahme in Sequenzzeiten umrechnen. Verändert nichts.
 function lfSource(c){var p="";try{p=String(c.projectItem.getMediaPath()||"");}catch(ignore){}return p||("id:"+String(c.projectItem&&c.projectItem.nodeId));}
 function lfSpeed(c){
  if(typeof c.isSpeedReversed==="function"&&c.isSpeedReversed())return 0;
  var v=typeof c.getSpeed==="function"?Math.abs(Number(c.getSpeed())):1;return v>0&&isFinite(v)?v:0;
 }
 // Bereiche der Aufnahme (Spielpausen) auf einer Sequenzkopie herausschneiden und alles dahinter aufrücken lassen.
 // job.ranges: [von,bis] in derselben Zeitrechnung wie job.clock.
 function longformCut(pid,sid,job){
  var p=project(),s=lfSequence(pid,sid),fps=254016000000/Number(s.timebase),pos=Number(job.pos),i,j,k,c,ref=null,cuts=[],known={},copy=null,removed=0,dead=job.kind==="deaths";
  checkTracksUnlocked(s);
  for(i=0;i<s.videoTracks.numTracks&&!ref;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++){
   c=s.videoTracks[i].clips[j];if(seconds(c.start)<=pos+0.002&&seconds(c.end)>pos+0.0001){ref=c;break;}
  }
  if(!ref)throw Error("An der Stelle der Spieluhr liegt kein Gameplay.");
  if(Math.abs(lfSpeed(ref)-1)>0.001)throw Error("Das Gameplay hat ein geändertes Tempo. Bitte von Hand schneiden.");
  var key=lfSource(ref),offset=seconds(ref.inPoint)+pos-seconds(ref.start)-Number(job.clock);
  for(k=0;k<job.ranges.length;k++)for(i=0;i<s.videoTracks.numTracks;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++){
   c=s.videoTracks[i].clips[j];if(lfSource(c)!==key||Math.abs(lfSpeed(c)-1)>0.001)continue;
   var shift=seconds(c.start)-seconds(c.inPoint)+offset,a=Math.ceil((Number(job.ranges[k][0])+shift)*fps-0.001),b=Math.floor((Number(job.ranges[k][1])+shift)*fps+0.001),dup=false;
   if(!(b>a&&a/fps>seconds(c.start)+0.5/fps&&b/fps<seconds(c.end)-0.5/fps))continue;
   for(var d=0;d<cuts.length;d++)if(cuts[d].a===a)dup=true;
   if(!dup)cuts.push({a:a,b:b});
  }
  if(!cuts.length)throw Error(dead?"Im Video liegt keiner der gewählten Tode am Stück. Vielleicht sind sie schon herausgeschnitten.":"Im Video liegt keine ungeschnittene Pause. Vielleicht ist sie schon herausgeschnitten.");
  cuts.sort(function(x,y){return y.a-x.a;});
  for(k=0;k<cuts.length;k++)if(pos*fps>cuts[k].a+0.5&&pos*fps<cuts[k].b-0.5)throw Error("Die Stelle der Spieluhr liegt "+(dead?"in einem Tod, der herausgeschnitten wird":"in der Pause")+". Bitte eine andere Stelle nehmen.");
  // Erst alles prüfen: In der Pause darf nur durchlaufende Aufnahme liegen. Like/Abo rückt später hinter den Schnitt.
  var likes=lfLikes(s,cuts,fps,key).count;
  for(k=0;k<cuts.length;k++)lfEach(s,function(clip,track,label){
   var from=seconds(clip.start)*fps,to=seconds(clip.end)*fps;
   if(to<=cuts[k].a+0.5||from>=cuts[k].b-0.5)return;
   if(LIKE_FILE.test(lfSource(clip)))return;
   if(MUSIC_MARK.test(String(clip.name)))throw Error("Musik erst nach dem Schneiden einfügen. Bitte im Musik-Tab „Musik entfernen“ klicken.");
   if(isStillClip(clip)||from>=cuts[k].a-0.5||to<=cuts[k].b+0.5)throw Error("Bei "+lfClock(seconds(clip.start))+" im Video liegt auf "+label+" noch „"+lfLabel(clip)+"“, mitten in "+(dead?"einem Tod":"der Pause")+". Erst entfernen, dann schneiden.");
  });
  for(i=0;i<p.sequences.numSequences;i++)known[String(p.sequences[i].sequenceID)]=true;
  try{
   s.clone();
   for(i=0;i<p.sequences.numSequences;i++)if(!known[String(p.sequences[i].sequenceID)]){if(copy)throw Error("Sequenzkopie nicht eindeutig.");copy=p.sequences[i];}
   if(!copy)throw Error("Premiere konnte keine Sequenzkopie anlegen.");
   copy.name=String(s.name)+(dead?" · ohne Tode":" · ohne Pause");
   openTimeline(p,copy);
   app.enableQE();var q=qe.project.getActiveSequence();
   if(!q||(q.name&&String(q.name)!==String(copy.name)))throw Error("Falsche QE-Sequenz.");
   lfDropMarks(copy);
   var shift=lfLikes(copy,cuts,fps,key).list;
   for(k=0;k<shift.length;k++){
    var step=new Time();step.seconds=shift[k].to-seconds(shift[k].clip.start);
    if(Math.abs(step.seconds)>0.0005)shift[k].clip.move(step);
   }
   for(k=0;k<shift.length;k++)if(Math.abs(seconds(shift[k].clip.start)-shift[k].to)>0.55/fps)throw Error("Like/Abo auf "+shift[k].label+" ließ sich nicht hinter den Schnitt verschieben.");
   for(k=0;k<cuts.length;k++){
    var ta=cuts[k].a/fps,tb=cuts[k].b/fps,before=lfCount(copy),spans=0,g,tracks;
    for(g=0;g<2;g++){
     tracks=g?copy.audioTracks:copy.videoTracks;
     for(i=0;i<tracks.numTracks;i++)if(findClipSpanning(tracks[i],ta,0.5/fps)){razorTrackAt(copy,q,g===1,i,tb,fps);razorTrackAt(copy,q,g===1,i,ta,fps);spans++;}
    }
    // Je Spur neu suchen: Premiere kann verknüpften Ton zusammen mit dem Bild entfernen.
    for(g=0;g<2;g++){
     tracks=g?copy.audioTracks:copy.videoTracks;
     for(i=0;i<tracks.numTracks;i++){c=findClipAt(tracks[i],ta,0.6/fps);if(c&&Math.abs(seconds(c.end)-tb)<=0.6/fps)c.remove(false,false);}
    }
    if(lfCount(copy)!==before+spans)throw Error((dead?"Tod":"Pause")+" konnte nicht sauber entfernt werden.");
    lfClose(copy,tb,ta-tb,fps);removed+=tb-ta;if(pos>tb-0.001)pos-=tb-ta;
   }
   lfEach(copy,function(clip,track,label){if(!lfSorted(track))throw Error("Reihenfolge auf "+label+" stimmt nicht.");});
   var show=new Time();show.seconds=pos;copy.setPlayerPosition(show.ticks);
  }catch(e){
   var left="";
   if(copy){
    try{openTimeline(p,s);}catch(ignore){}
    if(!dropSequence(p,copy))left=p.activeSequence&&String(p.activeSequence.sequenceID)===String(copy.sequenceID)
     ?" Achtung: Die Kopie „"+String(copy.name)+"“ ist noch geöffnet. Erst zur Original-Sequenz wechseln, dann die Kopie löschen."
     :" Die Kopie „"+String(copy.name)+"“ kann gelöscht werden.";
   }
   throw Error(errorText(e)+" Das Original ist unverändert."+left);
  }
  return {seqId:String(copy.sequenceID),name:String(copy.name),pos:pos,removed:removed,count:cuts.length,likes:likes};
 }
 var LIKE_FILE=/(^|[\/\\])Like-Abo[^\/\\]*$/i;
 function lfClock(t){var m=Math.floor(t/60),x=Math.floor(t%60);return m+":"+(x<10?"0":"")+x;}
 function lfLabel(c){var file=lfSource(c);return file.indexOf("id:")===0?String(c.name):file.split(/[\\\/]/).pop();}
 // Like/Abo mit Ton, das einen Schnitt berührt: neuer Platz 1 s hinter dem Schnitt. Verschoben wird hier noch nichts.
 function lfLikes(s,cuts,fps,key){
  var all=[],groups=[],out=[],end=0,count=0,i,j,k,g,m,o,hit,at,tries;
  lfEach(s,function(c,t,label){
   var x={clip:c,label:label,from:seconds(c.start),to:seconds(c.end),like:LIKE_FILE.test(lfSource(c))};
   all.push(x);if(lfSource(c)===key)end=Math.max(end,x.to);
  });
  all.sort(function(a,b){return a.from-b.from;});
  for(i=0;i<all.length;i++)if(all[i].like){
   g=groups[groups.length-1];
   if(g&&all[i].from<g.from+3){g.items.push(all[i]);g.to=Math.max(g.to,all[i].to);}
   else groups.push({from:all[i].from,to:all[i].to,items:[all[i]]});
  }
  for(i=0;i<groups.length;i++){
   g=groups[i];at=g.from;
   for(tries=0,hit=true;hit&&tries<=cuts.length;tries++){
    hit=false;
    for(k=0;k<cuts.length;k++)if(at*fps<cuts[k].b-0.5&&(at+g.to-g.from)*fps>cuts[k].a+0.5){at=(cuts[k].b+Math.round(fps))/fps;hit=true;}
   }
   if(at===g.from)continue;
   var name="Like/Abo bei "+lfClock(g.from)+" liegt im Schnitt. ";
   if(hit||at+g.to-g.from>end+0.5/fps)throw Error(name+"Dahinter ist kein Platz. Erst entfernen, dann schneiden.");
   for(j=0;j<g.items.length;j++){
    m=g.items[j];
    for(k=0;k<all.length;k++){
     o=all[k];hit=false;for(var n=0;n<g.items.length;n++)if(g.items[n]===o)hit=true;
     if(!hit&&o.label===m.label&&o.from<m.to+at-g.from-0.5/fps&&o.to>m.from+at-g.from+0.5/fps)throw Error(name+"Dahinter liegt auf "+m.label+" schon „"+lfLabel(o.clip)+"“. Erst entfernen, dann schneiden.");
    }
    out.push({clip:m.clip,label:m.label,to:m.from+at-g.from});
   }
   count++;
  }
  return {list:out,count:count};
 }
 // Schnittbereiche der Tode als Marker mit Dauer. Erkannt werden eigene Marker am Kommentar: Match, Tod nach Spieluhr, berechnete Stelle im Video.
 var MARK_TAG=/TRIPPY-TOD (\S+) (\S+) (\S+)$/;
 function lfMarkList(s){
  var out=[],m,i=0,hit;if(!s.markers)return out;
  for(m=s.markers.getFirstMarker();m;m=s.markers.getNextMarker(m),i++){hit=MARK_TAG.exec(String(m.comments||""));if(hit)out.push({marker:m,match:hit[1],at:Number(hit[2]),base:Number(hit[3])});}
  return out;
 }
 function lfDropMarks(s){var list=lfMarkList(s),i;for(i=list.length-1;i>=0;i--)s.markers.deleteMarker(list[i].marker);}
 function lfMarkIndex(s,marker){var m,i=0;for(m=s.markers.getFirstMarker();m;m=s.markers.getNextMarker(m),i++)if(String(m.comments)===String(marker.comments))return i;return 0;}
 // job.set ersetzt alle Schnitt-Marker, ohne job.set wird nur gelesen.
 function longformMarks(pid,sid,job){
  var s=lfSequence(pid,sid),fps=254016000000/Number(s.timebase),i,q,m,a,b,list,out=[];
  if(job.set){
   if(!s.markers)throw Error("Premiere gibt die Marker dieser Sequenz nicht frei.");
   lfDropMarks(s);
   try{
    for(i=0;i<job.set.length;i++){
     // Gleiche Bildrundung wie beim Schneiden.
     q=job.set[i];a=Math.ceil(Number(q.from)*fps-0.001)/fps;b=Math.floor(Number(q.to)*fps+0.001)/fps;
     m=s.markers.createMarker(a);if(!m)throw Error("Premiere hat keine Markierung angelegt.");
     m.comments="Roter Bereich = wird geschnitten. Ränder ziehen ändert den Schnitt. TRIPPY-TOD "+job.match+" "+q.at+" "+q.base;
     m.name=String(q.name);m.end=b;
     if(Math.abs(seconds(m.end)-b)>1.05/fps)throw Error("Premiere hat die Markierung nicht auf die richtige Länge gesetzt.");
     try{m.setColorByIndex(1,lfMarkIndex(s,m));}catch(ignore){}
    }
   }catch(e){lfDropMarks(s);throw e;}
  }
  list=lfMarkList(s);
  for(i=0;i<list.length;i++)if(list[i].match===String(job.match))out.push({at:list[i].at,base:list[i].base,from:seconds(list[i].marker.start),to:seconds(list[i].marker.end)});
  return {fps:fps,marks:out};
 }
 function lfCount(s){var n=0;lfEach(s,function(){n++;});return n;}
 // Alles ab „at“ verschieben. Verknüpfter Ton kann mit dem Bild mitwandern, darum zählt für jeden Clip sein Ziel.
 function lfClose(s,at,delta,fps){
  var list=[],i,d;
  lfEach(s,function(c,t,label){if(seconds(c.start)>=at-0.5/fps)list.push({clip:c,to:seconds(c.start)+delta,label:label});});
  list.sort(function(x,y){return x.to-y.to;});
  for(i=0;i<list.length;i++){
   d=new Time();d.seconds=list[i].to-seconds(list[i].clip.start);
   if(Math.abs(d.seconds)>0.0005)list[i].clip.move(d);
  }
  for(i=0;i<list.length;i++)if(Math.abs(seconds(list[i].clip.start)-list[i].to)>0.55/fps)throw Error("Clip auf "+list[i].label+" ist nicht richtig aufgerückt.");
 }
 function longformPlan(pid,sid,job){
  var s=lfSequence(pid,sid),i,j,k,c,v,ref=null,end=0,out=[],claimed={};
  // Die Uhrzeit gehört zu der Stelle, an der sie eingetippt wurde, nicht zum späteren Abspielkopf.
  var pos=typeof job.pos==="number"?job.pos:seconds(s.getPlayerPosition()),tr=s.videoTracks;
  if(!(Number(job.clock)>=0))throw Error("Spielzeit am Abspielkopf fehlt.");
  for(i=0;i<tr.numTracks;i++)for(j=0;j<tr[i].clips.numItems;j++){
   c=tr[i].clips[j];end=Math.max(end,seconds(c.end));
   if(!ref&&seconds(c.start)<=pos+0.002&&seconds(c.end)>pos+0.0001)ref=c;
  }
  if(!ref)throw Error("An der Stelle der Spieluhr liegt kein Gameplay.");
  v=lfSpeed(ref);if(!v)throw Error("Das Gameplay läuft am Abspielkopf rückwärts. Andere Stelle wählen.");
  var key=lfSource(ref),offset=seconds(ref.inPoint)+(pos-seconds(ref.start))*v-Number(job.clock);
  for(k=0;k<job.items.length;k++){
   var at=null;
   // until: Ersatzstelle, falls der Kauf in einem herausgeschnittenen Tod liegt.
   for(var pass=0;pass<2&&at===null;pass++){
   if(pass&&typeof job.items[k].until!=="number")break;
   var want=Number(pass?job.items[k].until:job.items[k].time)+offset;
   for(i=0;i<tr.numTracks&&at===null;i++)for(j=0;j<tr[i].clips.numItems;j++){
    c=tr[i].clips[j];if(lfSource(c)!==key)continue;
    v=lfSpeed(c);if(!v)continue;
    var t=seconds(c.start)+(want-seconds(c.inPoint))/v;
    if(t>=seconds(c.start)-0.0005&&t<seconds(c.end)-0.0005){at=t;break;}
   }
   }
   out.push({at:at,present:false});
  }
  // Schon eingefügt? Jeder Clip zählt nur für einen Kauf, der späteste Kauf zuerst. names: Icon, token: Anfang des Kartennamens.
  var order=[];for(k=0;k<out.length;k++)if(out[k].at!==null)order.push(k);
  order.sort(function(a,b){return out[b].at-out[a].at||b-a;});
  for(var o=0;o<order.length;o++){
   k=order[o];var q=job.items[k],best=null,names=[String(q.file||"").split(/[\\\/]/).pop(),String(q.icon||"").split(/[\\\/]/).pop()],token=q.token?String(q.token).replace(/[^\w-]/g,"_")+"-":"";
   for(i=0;i<tr.numTracks;i++)for(j=0;j<tr[i].clips.numItems;j++){
    c=tr[i].clips[j];var nm=String(c.name),from=seconds(c.start);
    if(!nm||claimed[String(c.nodeId)]||from<out[k].at-1||from>=out[k].at+30)continue;
    if(nm!==names[0]&&nm!==names[1]&&!(token&&nm.indexOf(token)===0))continue;
    if(!best||from<seconds(best.start))best=c;
   }
   if(best){claimed[String(best.nodeId)]=true;out[k].present=true;}
  }
  // Übrige Clips derselben Items liegen an einer anderen Stelle, z. B. von einem früheren Einfügen mit anderer Spieluhr.
  var misplaced=0;
  for(i=0;i<tr.numTracks;i++)for(j=0;j<tr[i].clips.numItems;j++){
   c=tr[i].clips[j];var cn=String(c.name);if(claimed[String(c.nodeId)])continue;
   for(k=0;k<job.items.length;k++){
    var it=job.items[k],tk=it.token?String(it.token).replace(/[^\w-]/g,"_")+"-":"",ic=String(it.icon||"").split(/[\\\/]/).pop();
    if((tk&&cn.indexOf(tk)===0)||(ic&&cn===ic)){misplaced++;break;}
   }
  }
  return {items:out,end:end,misplaced:misplaced};
 }
 // Videolänge, vorhandene Einblendungen derselben Datei und deren Länge. Die Timeline bleibt unverändert.
 // Zum Anhören an eine Stelle springen und abspielen; job.stop hält nur an. Ohne QE bleibt der Abspielkopf dort stehen.
 function longformPlay(pid,sid,job){
  var s=lfSequence(pid,sid),playing=false,t;
  if(job.where)return {playing:false,at:seconds(s.getPlayerPosition())};
  try{app.enableQE();if(typeof qe.stopPlayback==="function")qe.stopPlayback();}catch(ignore){}
  if(job.stop)return {playing:false,at:seconds(s.getPlayerPosition())};
  t=new Time();t.seconds=Number(job.at);s.setPlayerPosition(t.ticks);
  try{if(typeof qe.startPlayback==="function"){qe.startPlayback();playing=true;}}catch(ignore2){}
  return {playing:playing};
 }
 function longformInfo(pid,sid,job){
  var prefix=job.prefix?String(job.prefix).replace(/\\/g,"/").toLowerCase():"";
  // skip: Ordner, dessen Clips weder als Videolänge noch als vorhanden zählen (das Outro beim Verteilen von Like/Abo).
  var skip=job.skip?String(job.skip).replace(/\\/g,"/").toLowerCase():"";
  var s=lfSequence(pid,sid),want=String(job.file).replace(/\\/g,"/").toLowerCase(),end=0,present=[],i,j,c,file;
  for(i=0;i<s.videoTracks.numTracks;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++){
   c=s.videoTracks[i].clips[j];file="";try{file=String(c.projectItem.getMediaPath()||"");}catch(ignore){}
   file=file.replace(/\\/g,"/").toLowerCase();
   if(skip&&file.indexOf(skip)===0)continue;
   if(file===want||(prefix&&file.indexOf(prefix)===0))present.push(seconds(c.start));else end=Math.max(end,seconds(c.end));
  }
  var length=0;if(end>0&&/\.mov$/i.test(want))try{length=seconds(sourceItem(project(),job.file).getOutPoint(1));}catch(ignore2){}
  return {end:end,present:present,length:length};
 }
 // Schon eingefügte Items nachträglich versetzen. Erkannt werden nur Clips aus den Item-Ordnern mit einer Animation dieses Tabs.
 function lfItemKeys(clip,fps){
  var motion=component(clip,MOTION),sc=motion&&prop(motion,SCALE),ps=motion&&prop(motion,/^Position$/i),k,v;
  if(!sc||!ps||!sc.isTimeVarying())return null;
  if(ps.isTimeVarying())return lfFlyKeys(sc,ps,fps);
  k=sc.getKeys();if(!k||k.length!==3)return null;
  v=[Number(sc.getValueAtKey(k[0])),Number(sc.getValueAtKey(k[1])),Number(sc.getValueAtKey(k[2]))];
  if(!(v[2]>0)||Math.abs(v[0]/v[2]-0.8)>0.02||Math.abs(v[1]/v[2]-1.1)>0.02)return null;
  return {scale:sc,position:ps,keys:k,values:v,ratios:[0.8,1.1,1],at:[Number(ps.getValue()[0]),Number(ps.getValue()[1])]};
 }
 function lfFlyKeys(sc,ps,fps){
  var k=sc.getKeys(),pk=ps.getKeys(),way,size,i,v,values=[],spots=[],ratios=[],rest,off;
  if(!k||!pk||k.length<8||pk.length<8)return null;
  way=lfFly(Math.round((keySec(k[k.length-1])-keySec(k[0]))*fps)+1,fps);
  if(way.scale.length!==k.length||way.pos.length!==pk.length)return null;
  size=Number(sc.getValueAtKey(k[0]))/way.scale[0][1];if(!(size>0))return null;
  for(i=0;i<k.length;i++){
   v=Number(sc.getValueAtKey(k[i]));if(!(Math.abs(v/size-way.scale[i][1])<=0.006))return null;
   values.push(v);ratios.push(way.scale[i][1]);
  }
  for(i=0;i<pk.length;i++){v=ps.getValueAtKey(pk[i]);spots.push([Number(v[0]),Number(v[1])]);if(!rest&&way.pos[i][1]===0)rest=spots[i];}
  off=spots[0][0];
  for(i=0;i<pk.length;i++)if(!(Math.abs(spots[i][0]-(rest[0]+(off-rest[0])*way.pos[i][1]))<=0.004&&Math.abs(spots[i][1]-rest[1])<=0.004))return null;
  return {scale:sc,position:ps,keys:k,values:values,ratios:ratios,spotKeys:pk,spots:spots,way:way.pos,at:rest};
 }
 function lfSequence(pid,sid){
  var p=project(),s=p.activeSequence;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Die aktive Sequenz hat gewechselt. Erneut versuchen.");
  if(/^SHORT_/i.test(String(s.name)))throw Error("Longform-Bausteine gehören in eine 16:9-Sequenz, nicht in einen Short.");
  var st=s.getSettings(),w=Number(st.videoFrameWidth),h=Number(st.videoFrameHeight);
  if(!(w>0&&h>0&&Math.abs(w/h-16/9)<0.01))throw Error("Longform benötigt eine 16:9-Sequenz. Aktuell "+w+" × "+h+".");
  return s;
 }
 function longformItems(pid,sid,job){
  var s=lfSequence(pid,sid),fps=254016000000/Number(s.timebase),pos=seconds(s.getPlayerPosition()),out=[],skipped=0,i,j,k,c,file,plain,own;
  for(i=0;i<s.videoTracks.numTracks;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++){
   c=s.videoTracks[i].clips[j];
   if(job.here&&(seconds(c.start)>pos+0.002||seconds(c.end)<=pos+0.0001))continue;
   file="";try{file=String(c.projectItem.getMediaPath()||"");}catch(ignore){}
   plain=file.replace(/\\/g,"/").toLowerCase();own=false;
   for(k=0;k<job.folders.length;k++)if(plain.indexOf(String(job.folders[k]).replace(/\\/g,"/").toLowerCase()+"/")===0)own=true;
   if(!own)continue;
   if(isTrackLocked(s.videoTracks[i])||!lfItemKeys(c,fps)){skipped++;continue;}
   out.push({clipNodeId:String(c.nodeId),file:file});
  }
  return {items:out,skipped:skipped};
 }
 function lfApplyItem(m,at,values,spots){
  var k,got;
  if(!spots)setValue(m.position,at,"Position");
  else for(k=0;k<spots.length;k++){
   m.position.setValueAtKey(m.spotKeys[k],spots[k],1);got=m.position.getValueAtKey(m.spotKeys[k]);
   if(!(got&&Math.abs(Number(got[0])-spots[k][0])<0.011&&Math.abs(Number(got[1])-spots[k][1])<0.011))throw Error("Premiere übernimmt die Position nicht.");
  }
  for(k=0;k<values.length;k++){
   m.scale.setValueAtKey(m.keys[k],values[k],1);
   if(!(Math.abs(Number(m.scale.getValueAtKey(m.keys[k]))-values[k])<0.055))throw Error("Premiere übernimmt die Größe nicht.");
  }
 }
 function longformMove(pid,sid,job){
  var s=lfSequence(pid,sid),w=Number(s.getSettings().videoFrameWidth),fps=254016000000/Number(s.timebase),clips={},todo=[],i,j,k,c,m,q,size,off,values,spots;
  for(i=0;i<s.videoTracks.numTracks;i++)if(!isTrackLocked(s.videoTracks[i]))for(j=0;j<s.videoTracks[i].clips.numItems;j++){c=s.videoTracks[i].clips[j];clips[String(c.nodeId)]=c;}
  // Erst alles prüfen, dann ändern.
  for(i=0;i<job.items.length;i++){
   q=job.items[i];c=clips[String(q.clipNodeId)];m=c?lfItemKeys(c,fps):null;
   if(!m)throw Error("Die Items haben sich inzwischen geändert. Erneut versuchen.");
   if(!(q.x>=0&&q.x<=1&&q.y>=0&&q.y<=1&&q.width>0&&q.width<=1&&q.naturalWidth>0))throw Error("Position oder Größe ungültig.");
   size=q.width*w/q.naturalWidth*100;values=[];spots=null;
   for(k=0;k<m.ratios.length;k++)values.push(size*m.ratios[k]);
   if(m.way){off=lfFlyOff(Number(q.x),Number(q.width));spots=[];for(k=0;k<m.way.length;k++)spots.push([q.x+(off-q.x)*m.way[k][1],Number(q.y)]);}
   todo.push({m:m,at:[Number(q.x),Number(q.y)],values:values,spots:spots});
  }
  try{for(i=0;i<todo.length;i++)lfApplyItem(todo[i].m,todo[i].at,todo[i].values,todo[i].spots);}
  catch(err){
   var failed=false;
   for(j=Math.min(i,todo.length-1);j>=0;j--)try{lfApplyItem(todo[j].m,todo[j].m.at,todo[j].m.values,todo[j].m.spots);}catch(ignore){failed=true;}
   throw Error(errorText(err)+(failed?" Rücknahme unvollständig; Timeline prüfen.":" Nichts wurde geändert."));
  }
  return {moved:todo.length};
 }
 // Eingefügte Clips wieder entfernen. Erst alles prüfen, dann löschen; Lücken bleiben, nichts verschiebt sich.
 function lfRemove(hits){
  var i;for(i=0;i<hits.length;i++)if(isTrackLocked(hits[i].track))throw Error(hits[i].label+" ist gesperrt. Spur entsperren und erneut versuchen.");
  for(i=hits.length-1;i>=0;i--)hits[i].clip.remove(false,false);
 }
 function lfEach(s,fn){
  var g,i,j,tracks;
  for(g=0;g<2;g++){tracks=g?s.audioTracks:s.videoTracks;for(i=0;i<tracks.numTracks;i++)for(j=0;j<tracks[i].clips.numItems;j++)fn(tracks[i].clips[j],tracks[i],(g?"A":"V")+(i+1),g===1);}
 }
 // Zurück: genau die Clips eines Einfügevorgangs, erkannt an Kennung und Name.
 function longformRemove(pid,sid,job){
  var s=lfSequence(pid,sid),want={},hits=[],i;
  for(i=0;i<job.clips.length;i++)want["#"+job.clips[i].id]=String(job.clips[i].name);
  lfEach(s,function(c,t,label){if(want["#"+String(c.nodeId)]===String(c.name))hits.push({clip:c,track:t,label:label});});
  lfRemove(hits);
  return {removed:hits.length,missing:job.clips.length-hits.length};
 }
 // Alle Items dieses Tabs samt Pop-Sound. Icons zählen nur mit einer Animation dieses Tabs, sie könnten sonst von Hand eingesetzt sein.
 function longformClear(pid,sid,job){
  var s=lfSequence(pid,sid),fps=254016000000/Number(s.timebase),hits=[],images=0,flat=function(x){return String(x||"").replace(/\\/g,"/").toLowerCase();},cards=flat(job.cards)+"/",icons=flat(job.icons)+"/",pop=flat(job.pop);
  lfEach(s,function(c,t,label,audio){
   var file="";try{file=flat(c.projectItem.getMediaPath());}catch(ignore){}
   if(audio?file!==pop:!(file.indexOf(cards)===0||(file.indexOf(icons)===0&&lfItemKeys(c,fps))))return;
   if(!audio)images++;hits.push({clip:c,track:t,label:label});
  });
  if(!job.count)lfRemove(hits);
  return {images:images,sounds:hits.length-images};
 }
 // Zur Stelle springen und die eingefügten Clips nachzählen.
 function longformShow(pid,sid,job){
  var p=project(),s=lfSequence(pid,sid),want={},found=0,i;
  if(typeof job.at==="number"&&typeof s.setPlayerPosition==="function"){var t=new Time();t.seconds=job.at;s.setPlayerPosition(t.ticks);}
  for(i=0;i<job.clips.length;i++)want["#"+job.clips[i].id]=true;
  lfEach(s,function(c){if(want["#"+String(c.nodeId)])found++;});
  return {found:found};
 }
 // ---- Musik und Mischpult: Pegel aller Clips einer Tonspur gemeinsam ändern, Musik unter das ganze Video legen ----
 var MUSIC_MARK=/^Musik · /;
 function mixSequence(pid,sid){
  var p=project(),s=p.activeSequence;
  if(id(p)!==pid||!s||String(s.sequenceID)!==sid)throw Error("Die aktive Sequenz hat gewechselt. Erneut versuchen.");
  return s;
 }
 function mixLevel(clip){
  var cs=clip.components,i;
  for(i=0;i<cs.numItems;i++)if(/^(Volume|Lautstärke)$/i.test(String(cs[i].displayName)))return prop(cs[i],/^(Level|Pegel)$/i);
  return null;
 }
 // Alle Pegelwerte eines Clips: einer, oder je Keyframe einer.
 function mixValues(level){
  var out=[],keys,i;
  if(level.isTimeVarying&&level.isTimeVarying()){keys=level.getKeys();for(i=0;keys&&i<keys.length;i++)out.push({key:keys[i],value:Number(level.getValueAtKey(keys[i]))});}
  if(!out.length)out.push({key:null,value:Number(level.getValue())});
  return out;
 }
 function mixDb(v){return v>0?15+20*Math.log(v)/Math.LN10:-200;}
 function musicInfo(pid,sid){
  var s=mixSequence(pid,sid),tracks=[],end=0,i,j,k,c,t,level,list,row,top,file;
  for(i=0;i<s.videoTracks.numTracks;i++)for(j=0;j<s.videoTracks[i].clips.numItems;j++)end=Math.max(end,seconds(s.videoTracks[i].clips[j].end));
  for(i=0;i<s.audioTracks.numTracks;i++){
   t=s.audioTracks[i];if(!t.clips.numItems)continue;
   row={index:i,clips:t.clips.numItems,name:String(t.clips[0].name||""),file:"",stem:stemRole(t.clips[0])||"",from:seconds(t.clips[0].start),until:0,muted:typeof t.isMuted==="function"&&!!t.isMuted(),locked:isTrackLocked(t),music:true,db:-200,uneven:false};
   try{file=t.clips[0].projectItem.getMediaPath();row.file=String(file||"");}catch(ignore){}
   for(j=0;j<t.clips.numItems;j++){
    c=t.clips[j];if(!MUSIC_MARK.test(String(c.name)))row.music=false;
    row.from=Math.min(row.from,seconds(c.start));row.until=Math.max(row.until,seconds(c.end));
    level=mixLevel(c);if(!level)continue;
    list=mixValues(level);top=-200;for(k=0;k<list.length;k++)top=Math.max(top,mixDb(list[k].value));
    if(row.db>-200&&Math.abs(top-row.db)>0.15)row.uneven=true;
    row.db=Math.max(row.db,top);
   }
   if(!row.music)end=Math.max(end,row.until);
   tracks.push(row);
  }
  return {name:String(s.name),isShort:/^SHORT_/i.test(String(s.name)),end:end,tracks:tracks};
 }
 function mixSet(level,entry,value,draw){if(entry.key===null)level.setValue(value,draw?1:0);else level.setValueAtKey(entry.key,value,draw?1:0);}
 // Um delta dB ändern. Unterschiede zwischen Clips und Blenden bleiben erhalten. Erst alles prüfen, dann ändern.
 function musicLevels(pid,sid,job){
  var s=mixSequence(pid,sid),jobs=[],i,j,k,t,level,list,factor,done=[],delta;
  for(i=0;i<job.tracks.length;i++){
   delta=Number(job.tracks[i].delta);t=s.audioTracks[Number(job.tracks[i].index)];
   if(!t||!isFinite(delta)||Math.abs(delta)>80)throw Error("Ungültige Lautstärke.");
   if(isTrackLocked(t))throw Error("A"+(Number(job.tracks[i].index)+1)+" ist gesperrt.");
   factor=Math.pow(10,delta/20);
   for(j=0;j<t.clips.numItems;j++){
    level=mixLevel(t.clips[j]);if(!level)throw Error("Lautstärke-Regler auf A"+(Number(job.tracks[i].index)+1)+" nicht gefunden.");
    list=mixValues(level);
    for(k=0;k<list.length;k++){
     if(list[k].value*factor>1.0005)throw Error("A"+(Number(job.tracks[i].index)+1)+" lässt sich nicht so weit anheben. Premiere erlaubt höchstens +15 dB.");
     jobs.push({level:level,entry:list[k],want:Math.min(1,list[k].value*factor)});
    }
   }
  }
  try{
   for(i=0;i<jobs.length;i++){
    done.push(jobs[i]);mixSet(jobs[i].level,jobs[i].entry,jobs[i].want,i===jobs.length-1);
    var got=jobs[i].entry.key===null?Number(jobs[i].level.getValue()):Number(jobs[i].level.getValueAtKey(jobs[i].entry.key));
    if(Math.abs(got-jobs[i].want)>jobs[i].want*0.02+1e-5)throw Error("Premiere übernimmt die Lautstärke nicht.");
   }
  }catch(e){
   var failed=false;for(i=done.length-1;i>=0;i--)try{mixSet(done[i].level,done[i].entry,done[i].entry.value,i===0);}catch(ignore){failed=true;}
   throw Error(errorText(e)+(failed?" Rücknahme unvollständig; Pegel prüfen.":" Alle Pegel sind wie vorher."));
  }
  return {changed:jobs.length};
 }
 function musicAdd(pid,sid,job){
  var p=project(),s=mixSequence(pid,sid),fps=254016000000/Number(s.timebase),info=musicInfo(pid,sid),n=s.audioTracks.numTracks,from=info.isShort?6:1,ti=-1,i,j,placed=[];
  for(i=0;i<n;i++)for(j=0;j<s.audioTracks[i].clips.numItems;j++)if(MUSIC_MARK.test(String(s.audioTracks[i].clips[j].name)))throw Error("In der Sequenz liegt schon Musik auf A"+(i+1)+". Erst „Musik entfernen“ klicken.");
  var endF=Math.round(info.end*fps),pos=0,k=0,clip=null,first=null,label;
  if(!(endF>0))throw Error("Die Sequenz ist noch leer.");
  if(!job.files||!job.files.length||!(job.db>=-60&&job.db<=15))throw Error("Ungültige Musikauswahl.");
  for(i=from;i<n&&ti<0;i++)if(!s.audioTracks[i].clips.numItems&&lfTrackFree(s.audioTracks[i],0,endF,fps))ti=i;
  if(ti<0){
   ti=Math.max(n,from);
   try{app.enableQE();qe.project.getActiveSequence().addTracks(0,0,ti+1-n,1,n);}catch(ignore){}
   if(s.audioTracks.numTracks<=ti)throw Error("Keine freie Tonspur. In Premiere eine Tonspur hinzufügen und erneut einfügen.");
  }
  label="A"+(ti+1);
  try{
   while(pos<endF&&(k===0||endF-pos>2*fps)&&(k<job.files.length||job.repeat)){
    if(k>=300)throw Error("Zu viele Wiederholungen. Längere Musik wählen.");
    var item=sourceItem(p,job.files[k%job.files.length]),len=0;
    try{len=seconds(item.getOutPoint(2))-(typeof item.getInPoint==="function"?seconds(item.getInPoint(2)):0);}catch(ignore2){}
    if(!(len>=1))throw Error("Musikdatei nicht lesbar oder kürzer als 1 s: "+job.files[k%job.files.length]);
    // Nur das letzte Stück kürzen; volle Clips behalten die Länge, die Premiere ihnen gibt.
    var rest=endF-pos;
    clip=lfPut(s.audioTracks[ti],item,pos,len*fps>=rest?rest:0,fps,label,placed);
    var frames=Math.max(1,Math.ceil(seconds(clip.end)*fps-0.01)-pos);
    clip.name="Musik · "+String(item.name||"").replace(/\.[^.]+$/,"");
    soundLevel(clip,Number(job.db));if(!first)first=clip;
    pos+=frames;k++;
   }
   // Am Anfang weich ein- und am Ende ausblenden. Liegt nur ein Clip, bekommt er beide Blenden.
   var length=seconds(clip.end)-seconds(clip.start),fade=Math.min(Number(job.fade)||0,length/2),v=levelFromDb(Number(job.db));
   var fadeIn=Math.min(Number(job.fadeIn)||0,(seconds(first.end)-seconds(first.start))/2),head=fadeIn>=0.2?[[0,0],[fadeIn,v]]:[],tail=fade>=0.2?[[length-fade,v],[length,0]]:[];
   if(k===1)head=head.concat(tail);
   if(head.length)lfKeys(first,mixLevel(first),head,fps,"Musik-Blende");
   if(k>1&&tail.length)lfKeys(clip,mixLevel(clip),tail,fps,"Musik-Ausblendung");
   for(i=0;i<s.audioTracks[ti].clips.numItems;i++)if(!MUSIC_MARK.test(String(s.audioTracks[ti].clips[i].name)))throw Error("Premiere übernimmt den Clipnamen nicht.");
  }catch(e){
   var failed=false;for(i=placed.length-1;i>=0;i--)try{placed[i].remove(false,false);}catch(ignore3){failed=true;}
   throw Error(errorText(e)+(failed?" Rücknahme unvollständig; Timeline prüfen.":""));
  }
  return {index:ti,label:label,clips:k,until:pos/fps,end:info.end};
 }
 function musicRemove(pid,sid){
  var s=mixSequence(pid,sid),i,j,t,hits=[];
  for(i=0;i<s.audioTracks.numTracks;i++){t=s.audioTracks[i];for(j=0;j<t.clips.numItems;j++)if(MUSIC_MARK.test(String(t.clips[j].name))){if(isTrackLocked(t))throw Error("A"+(i+1)+" ist gesperrt.");hits.push(t.clips[j]);}}
  for(i=hits.length-1;i>=0;i--)hits[i].remove(false,false);
  return {removed:hits.length};
 }
 // Einzelne Tonspuren als kurze WAV-Ausschnitte ausgeben. Läuft auf einer Sequenzkopie, die danach gelöscht wird.
 function musicMeasure(pid,sid,job){
  var p=project(),s=mixSequence(pid,sid),known={},copy=null,out=[],i,j,k,note="",problem=null;
  var preset=new File(Folder.startup.fsName+"/MediaIO/systempresets/3F3F3F3F_57415645/Waveform Audio 48kHz 16-bit.epr");
  if(!preset.exists)throw Error("WAV-Vorgabe von Premiere fehlt. Lautstärke bitte von Hand einstellen.");
  if(typeof s.exportAsMediaDirect!=="function")throw Error("Messen ist in dieser Premiere-Version nicht verfügbar.");
  for(i=0;i<p.sequences.numSequences;i++)known[String(p.sequences[i].sequenceID)]=true;
  try{
   s.clone();
   for(i=0;i<p.sequences.numSequences;i++)if(!known[String(p.sequences[i].sequenceID)]){if(copy)throw Error("Sequenzkopie nicht eindeutig.");copy=p.sequences[i];}
   if(!copy)throw Error("Premiere konnte keine Messkopie anlegen.");
   copy.name=String(s.name)+" · Messkopie";
   openTimeline(p,copy);
   for(i=0;i<job.tracks.length;i++){
    for(j=0;j<copy.audioTracks.numTracks;j++){
     var at=copy.audioTracks[j],mute=j!==Number(job.tracks[i]);if(!at.clips.numItems)continue;at.setMute(mute?1:0);
     if(typeof at.isMuted==="function"&&!!at.isMuted()!==mute)throw Error("A"+(j+1)+" ließ sich zum Messen nicht "+(mute?"stumm":"hörbar")+" schalten.");
    }
    var files=[];
    for(k=0;k<job.ranges[i].length;k++){
     // Erst Out, dann In: sonst läge In beim nächsten Bereich kurz hinter dem alten Out.
     var from=Number(job.ranges[i][k][0]),to=Number(job.ranges[i][k][1]);
     // Out danach nochmal: Liegt der neue Bereich vor dem alten In, lehnt Premiere das erste Out ab.
     try{copy.setOutPoint(to);}catch(early){}
     copy.setInPoint(from);copy.setOutPoint(to);
     if(typeof copy.getInPointAsTime==="function"&&typeof copy.getOutPointAsTime==="function"&&(Math.abs(seconds(copy.getInPointAsTime())-from)>0.5||Math.abs(seconds(copy.getOutPointAsTime())-to)>0.5))
      throw Error("Messbereich ließ sich nicht setzen.");
     var file=new File(String(job.dir).replace(/\\/g,"/")+"/A"+(Number(job.tracks[i])+1)+"-"+k+".wav");
     var ok=copy.exportAsMediaDirect(file.fsName,preset.fsName,1),written=new File(file.fsName);
     // Je nach Version kommt true, 0, "No Error" oder "Error: …" zurück. Verlässlich ist nur eine WAV mit Inhalt.
     if(ok===false||(typeof ok==="string"&&/error/i.test(ok)&&!/^no error/i.test(ok))||!written.exists||!(written.length>44))throw Error("Premiere konnte A"+(Number(job.tracks[i])+1)+" nicht messen.");
     files.push(file.fsName);
    }
    out.push({index:Number(job.tracks[i]),files:files});
   }
  }catch(e){problem=errorText(e);}
  try{openTimeline(p,s);}catch(e2){problem=(problem?problem+" ":"")+errorText(e2);}
  if(copy){
   var copyId=String(copy.sequenceID),left=true;
   if(p.activeSequence&&String(p.activeSequence.sequenceID)!==copyId){
    try{p.deleteSequence(copy);}catch(ignore){}
    left=false;for(i=0;i<p.sequences.numSequences;i++)if(String(p.sequences[i].sequenceID)===copyId)left=true;
    if(left)note="Die Sequenz „"+String(copy.name)+"“ kann im Projekt gelöscht werden.";
   }else note="Achtung: Die Messkopie „"+String(copy.name)+"“ ist noch geöffnet. Erst zur Original-Sequenz wechseln, dann die Kopie löschen.";
  }
  if(problem)throw Error(problem+" Die Original-Sequenz ist unverändert."+(note?" "+note:""));
  return {tracks:out,note:note};
 }
 return {musicInfo:wrap(musicInfo),musicLevels:wrap(musicLevels),musicAdd:wrap(musicAdd),musicRemove:wrap(musicRemove),musicMeasure:wrap(musicMeasure),longformInfo:wrap(longformInfo),longformMarks:wrap(longformMarks),longformRemove:wrap(longformRemove),longformClear:wrap(longformClear),longformShow:wrap(longformShow),longformItems:wrap(longformItems),longformMove:wrap(longformMove),longformPlan:wrap(longformPlan),longformCut:wrap(longformCut),longformPlay:wrap(longformPlay),longform:wrap(longform),renderShort:wrap(renderShort),exportShort:wrap(exportShort),asset:wrap(asset),assetScale:wrap(assetScale),assetDuration:wrap(assetDuration),meme:wrap(meme),sound:wrap(sound),memeScale:wrap(memeScale),memeDuration:wrap(memeDuration),project:wrap(function(){return metadata(project());}),capture:wrap(capture),timeline:wrap(captureTimeline),apply:wrap(applyEdits),pick:wrap(pick),finish:wrap(finish),relink:wrap(relink),toImage:wrap(toImage),playhead:wrap(playhead),zoom:wrap(zoom),unzoom:wrap(unzoom),flash:wrap(flash),unflash:wrap(unflash),speedUp:wrap(timeEffectOnCopy(speedUp,"Speed-Up")),rewind:wrap(timeEffectOnCopy(rewind,"Rewind")),speedUpFinish:wrap(speedUpFinish),rewindFinish:wrap(rewindFinish),voiceInfo:wrap(voiceInfo),voiceApply:wrap(voiceApply),voiceRemove:wrap(voiceRemove),voiceProbe:wrap(voiceProbe),timeSelect:wrap(timeSelect),timeCancel:wrap(timeCancel),mediaPaths:wrap(mediaPaths)};
})();
