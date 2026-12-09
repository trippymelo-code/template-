const {preset, layout} = require("../outputs/trippy-studio/src/model");
const $ = id => document.getElementById(id);
const canvas = $("preview"), ctx = canvas.getContext("2d",{alpha:false});
const video = $("source"), form = $("controls");
const background=document.createElement("canvas");
background.width=135;background.height=240;
const backCtx=background.getContext("2d",{alpha:false});
let conf, audio, destination, inputURL, renderedURL, recorder, busy=false, frameId=0;
const number = id => $(id).valueAsNumber;
function message(text){$("status").textContent=text;}
function applyPreset(){
  conf=preset($("layout").value);
  for(const key of ["zoom","gameY","camX","camY","camSize","cx","cy","cw","ch"]) $(key).value=conf[key];
  $("cam").checked=conf.cam; $("brand").checked=conf.brand;
  draw();
}
function sourceRect(){
  return {w:video.videoWidth,h:video.videoHeight,start:0,end:video.duration,fps:60};
}
function paintLayer(layer){
  const [x,y,w,h]=layer.rect;
  ctx.drawImage(video,x*video.videoWidth,y*video.videoHeight,w*video.videoWidth,h*video.videoHeight,
    layer.x*canvas.width-layer.w/2,layer.y*canvas.height-layer.h/2,layer.w,layer.h);
}
function draw(){
  if(video.readyState<2)return;
  const s={...conf,cam:$("cam").checked,brand:$("brand").checked};
  for(const key of ["zoom","gameY","camX","camY","camSize","cx","cy","cw","ch"]) s[key]=number(key);
  const g=layout(s,sourceRect());
  ctx.fillStyle="#101014";ctx.fillRect(0,0,g.W,g.H);
  const scale=background.width/g.W,bw=g.back.w*scale,bh=g.back.h*scale;
  backCtx.fillStyle="#101014";backCtx.fillRect(0,0,background.width,background.height);
  backCtx.filter="blur(3px) brightness(65%)";backCtx.drawImage(video,(background.width-bw)/2,(background.height-bh)/2,bw,bh);
  ctx.drawImage(background,0,0,g.W,g.H);
  paintLayer(g.game);
  if(g.face)paintLayer(g.face);
  const title=$("title").value.trim();
  if(title && video.currentTime<number("start")+3){
    ctx.font="bold 74px Arial";ctx.textAlign="center";ctx.textBaseline="middle";
    const w=Math.min(g.W*.96,ctx.measureText(title).width+44),y=s.titleY*g.H/100;
    ctx.fillStyle="#6d28d9";ctx.fillRect((g.W-w)/2,y-54,w,108);
    ctx.strokeStyle="#000";ctx.lineWidth=7;ctx.lineJoin="round";
    ctx.strokeText(title,g.W/2,y,w-32);ctx.fillStyle="#fff";ctx.fillText(title,g.W/2,y,w-32);
  }
  if(s.brand){ctx.font="bold 44px Arial";ctx.textAlign="center";ctx.fillStyle="#fff";ctx.fillText("@TRIPPYMELO",g.W/2,g.H*.89);}
}
function redraw(){try{draw();}catch(e){message(e.message);}}
function interval(){
  const a=number("start"),b=number("end");
  if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a||b>video.duration+.001)throw Error("Start und Ende müssen innerhalb des Clips liegen. Das Ende muss nach dem Start liegen.");
  return [a,b];
}
async function seek(time){
  if(Math.abs(video.currentTime-time)<0.0001&&!video.seeking)return;
  await new Promise((ok,fail)=>{
    const timer=setTimeout(()=>{video.removeEventListener("seeked",done);fail(Error("Sprung zur Clipposition fehlgeschlagen."));},8000);
    function done(){clearTimeout(timer);ok();}
    video.addEventListener("seeked",done,{once:true});video.currentTime=time;
  });
}
function clearDownload(){
  $("download").hidden=true;
  if(renderedURL)URL.revokeObjectURL(renderedURL);
  renderedURL=null;
}
$("file").onchange=()=>{
  const f=$("file").files[0];if(!f)return;
  video.pause();clearDownload();$("export").disabled=true;
  if(inputURL)URL.revokeObjectURL(inputURL);
  inputURL=URL.createObjectURL(f);video.src=inputURL;message("Clip wird geöffnet …");
};
video.addEventListener("loadeddata",()=>{
  if(!Number.isFinite(video.duration)){message("Die Datei meldet keine endliche Laufzeit. Bitte eine MP4-Datei mit bekannter Dauer wählen.");return;}
  $("start").value=0;$("end").value=Math.floor(video.duration*1000)/1000;$("export").disabled=false;
  $("scrub").max=video.duration;$("scrub").value=0;
  redraw();message(video.videoWidth+" × "+video.videoHeight+" · "+video.duration.toFixed(2)+" Sekunden");
});
video.addEventListener("error",()=>{message("Chrome konnte diese Videodatei nicht lesen. Versuche eine MP4-Datei mit H.264-Video.");$("export").disabled=true;});
video.addEventListener("seeked",redraw);
$("scrub").oninput=()=>{if(!busy&&video.readyState>=2)video.currentTime=number("scrub");};
form.addEventListener("input",redraw);$("layout").onchange=applyPreset;
$("export").onclick=async()=>{
  if(busy)return;
  let stream,canceled=false,failure=null;
  try{
    const [start,end]=interval();draw();
    busy=true;form.disabled=true;$("export").disabled=true;$("cancel").hidden=false;
    $("cancel").onclick=()=>{canceled=true;if(recorder?.state==="recording")recorder.stop();};
    clearDownload();
    if(!window.MediaRecorder||!canvas.captureStream)throw Error("Diese Datei bitte in Google Chrome öffnen.");
    if(!audio){
      audio=new AudioContext();destination=audio.createMediaStreamDestination();
      audio.createMediaElementSource(video).connect(destination);
    }
    await audio.resume();await seek(start);draw();
    if(canceled)return;
    stream=canvas.captureStream(30);
    if($("sound").checked)stream.addTrack(destination.stream.getAudioTracks()[0].clone());
    const types=$("sound").checked?["video/mp4;codecs=avc1.42002a,mp4a.40.2","video/webm;codecs=vp8,opus","video/webm;codecs=vp9,opus"]:["video/mp4;codecs=avc1.42002a","video/webm;codecs=vp8","video/webm;codecs=vp9"];
    for(const mimeType of types){
      if(!MediaRecorder.isTypeSupported(mimeType))continue;
      try{const candidate=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:11000000});candidate.start(500);recorder=candidate;break;}catch(e){continue;}
    }
    if(!recorder)throw Error("Kein passender Video-Encoder in diesem Browser.");
    const chunks=[];
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    const stopped=new Promise(ok=>{recorder.onstop=ok;recorder.onerror=e=>{failure=e.error||Error("Encoderfehler");if(recorder.state!=="inactive")recorder.stop();else ok();};});
    const stop=()=>{if(recorder?.state==="recording")recorder.stop();};
    video.onended=stop;
    const tick=()=>{
      if(recorder?.state!=="recording")return;
      try{draw();message("Export läuft · "+Math.min(100,Math.round(100*(video.currentTime-start)/(end-start)))+" %");}
      catch(e){failure=e;stop();return;}
      if(video.currentTime>=end)stop();else frameId=requestAnimationFrame(tick);
    };
    await video.play();frameId=requestAnimationFrame(tick);await stopped;
    if(failure)throw failure;
    if(canceled){message("Export abgebrochen.");return;}
    const blob=new Blob(chunks,{type:recorder.mimeType});if(!blob.size)throw Error("Der Encoder hat keine Videodaten ausgegeben.");
    renderedURL=URL.createObjectURL(blob);
    const link=$("download");link.href=renderedURL;
    link.download="SHORT_"+$("file").files[0].name.replace(/\.[^.]+$/,"")+"_"+$("layout").value+(blob.type.includes("mp4")?".mp4":".webm");
    link.hidden=false;message("Fertig. Klicke auf „Video speichern“.");
  }catch(e){message(e.message||String(e));}
  finally{
    cancelAnimationFrame(frameId);video.onended=null;video.pause();
    if(recorder?.state==="recording")recorder.stop();recorder=null;
    stream?.getTracks().forEach(t=>t.stop());busy=false;form.disabled=false;$("cancel").hidden=true;$("export").disabled=video.readyState<2;
  }
};
applyPreset();
