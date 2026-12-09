const {spawn}=require("node:child_process"),path=require("node:path"),{pathToFileURL}=require("node:url");
const proc=spawn("C:/Program Files/Google/Chrome/Application/chrome.exe",["--headless=new","--remote-debugging-pipe","--disable-background-networking","--disable-component-update","--no-first-run","--no-default-browser-check","--autoplay-policy=no-user-gesture-required","--user-data-dir="+path.resolve("work/chrome-offline-test")],{stdio:["ignore","ignore","ignore","pipe","pipe"],windowsHide:true});
let id=0,buf="",sessionId;const pending=new Map();
proc.stdio[4].on("data",chunk=>{buf+=chunk.toString();let i;while((i=buf.indexOf("\0"))>=0){const data=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);if(data.id&&pending.has(data.id)){const r=pending.get(data.id);pending.delete(data.id);data.error?r.reject(data.error):r.resolve(data.result);}}});
function call(method,params={},session){return new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});proc.stdio[3].write(JSON.stringify({id,method,params,sessionId:session})+"\0");});}
async function evaluate(expression){const r=await call("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true,userGesture:true},sessionId);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
const timeout=setTimeout(()=>{console.error("Chrome test timeout");proc.kill();process.exit(2);},50000);
(async()=>{
 const {targetId}=await call("Target.createTarget",{url:pathToFileURL(path.resolve("outputs/TRIPPY-STUDIO-Offline.html")).href});
 ({sessionId}=await call("Target.attachToTarget",{targetId,flatten:true}));
 while(!(await evaluate("!!document.querySelector('#file')")))await new Promise(r=>setTimeout(r,100));
 const result=await evaluate(`(async()=>{
 const c=document.createElement("canvas");c.width=320;c.height=180;const cx=c.getContext("2d");const stream=c.captureStream(30);
 const ac=new AudioContext(),d=ac.createMediaStreamDestination(),osc=ac.createOscillator();osc.connect(d);osc.start();await ac.resume();stream.addTrack(d.stream.getAudioTracks()[0]);
 const mime=["video/mp4;codecs=avc1.42002a,mp4a.40.2","video/mp4;codecs=vp9,opus","video/webm;codecs=vp8,opus"].find(t=>MediaRecorder.isTypeSupported(t));
 const r=new MediaRecorder(stream,{mimeType:mime}),parts=[];r.ondataavailable=e=>parts.push(e.data);const stopped=new Promise(res=>r.onstop=res);r.start();
 for(let i=0;i<32;i++){cx.fillStyle=i%2?"#4288cc":"#66aa77";cx.fillRect(0,0,320,180);await new Promise(res=>setTimeout(res,40));}
 r.stop();await stopped;osc.stop();await ac.close();stream.getTracks().forEach(t=>t.stop());
 const file=new File(parts,"Probe.mp4",{type:mime}),dt=new DataTransfer();dt.items.add(file);
 const picker=document.getElementById("file");picker.files=dt.files;picker.dispatchEvent(new Event("change"));
 await new Promise(res=>setTimeout(res,800));const v=document.querySelector("video");return {mime,bytes:file.size,duration:v.duration,status:document.querySelector("#status").textContent,enabled:!document.querySelector("#export").disabled};})()`);
 console.log(result);if(!result.enabled)throw Error("Quelle abgewiesen");
 await evaluate("document.querySelector('#export').click()");
 let link;
 for(let i=0;i<70;i++){await new Promise(r=>setTimeout(r,200));link=await evaluate("({ready:!document.querySelector('#download').hidden,status:document.querySelector('#status').textContent})");if(link.ready)break;}
 console.log(link);if(!link.ready)throw Error("Kein Export");
 console.log(await evaluate(`(async()=>{const a=document.querySelector("#download"),b=await(await fetch(a.href)).blob();const v=document.createElement("video");v.src=a.href;await new Promise((ok,fail)=>{v.onloadedmetadata=ok;v.onerror=fail;});return {file:a.download,bytes:b.size,width:v.videoWidth,height:v.videoHeight};})()`));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{clearTimeout(timeout);proc.kill();});
