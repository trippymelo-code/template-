// Browser-only demo. Loaded by preview.cjs, never by the CEP panel.
function startDemo(seed, startPanel) {
  const memory=new Map();
  const storage={
    getItem(k){try{return window.localStorage.getItem("demo."+k)}catch{return memory.get(k)??null}},
    setItem(k,v){memory.set(k,String(v));try{window.localStorage.setItem("demo."+k,v)}catch{}},
    removeItem(k){memory.delete(k);try{window.localStorage.removeItem("demo."+k)}catch{}}
  };
  if(!storage.getItem("trippy.library.v1"))storage.setItem("trippy.library.v1",JSON.stringify(seed));
  // A fresh simulated timeline starts on every preview launch.
  storage.removeItem("trippy.zooms.v1");
  const channels=["Community - memes","Community - general","Deadlock - deadlock-chat"];
  const labels=["GG","Knapp daneben","Clutch","1 HP","Plot Twist","No Way"];
  const memes=Array.from({length:96},(_,i)=>labels[i%labels.length]+" · "+(i+1));
  const sounds=["Bass Drop","Pop","Level Up","Ping","Bounce","Countdown"];
  const assets=["Haze","Ivy","Seven","Wraith","Lucky Shot","Extra Health","Extra Spirit","Glass Cannon"];
  function catalog(list,ext){
    return list.map((name,i)=>{
      const sha256=String(i%6+1)+i.toString(16).padStart(63,"0");
      return {sha256,name,file:"Medien/"+sha256+"."+ext,duration:1,
        sources:[{channel:channels[i%3]}],categories:[["Viral","TikTok Trends","Sound Effects","Eigene"][i%4]]};
    });
  }
  const idOf=file=>Number(file.split("/").pop()[0])-1;
  function tone(i){
    const rate=22050,bytes=new Uint8Array(44+2*rate),v=new DataView(bytes.buffer);
    const str=(at,s)=>bytes.set(new TextEncoder().encode(s),at);
    str(0,"RIFF");v.setUint32(4,bytes.length-8,true);str(8,"WAVEfmt ");
    v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
    v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);
    v.setUint16(34,16,true);str(36,"data");v.setUint32(40,2*rate,true);
    for(let n=0;n<rate;n++){
      const t=n/rate, beat=t*(1+i%3)%1;
      const hz=[85,450,330,880,230,550][i];
      const phase=t*hz+(i===2?120:-hz*.28)*t*t;
      v.setInt16(44+2*n,Math.sin(2*Math.PI*phase)*6500*Math.min(1,beat*90)*Math.exp(-5*beat),true);
    }
    return bytes;
  }
  const urls=new Map();
  const added={s:[],m:[]},blobs=new Map();
  const filename=path=>path.split("/").pop();
  function media(file){
    if(blobs.has(filename(file)))return blobs.get(filename(file)).url;
    if(urls.has(file))return urls.get(file);
    const i=idOf(file);
    let href;
    if(file.endsWith(".wav"))href=URL.createObjectURL(new Blob([tone(i)],{type:"audio/wav"}));
    else {
      const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
      canvas.width=canvas.height=256;
      const fill=ctx.createLinearGradient(0,0,180,256);
      fill.addColorStop(0,["#8055cd","#217870","#ca6537","#526ac1","#975479","#986321","#704ec6","#277487"][i]);
      fill.addColorStop(1,"#171926");ctx.fillStyle=fill;ctx.fillRect(0,0,256,256);
      ctx.fillStyle="#ffffff19";ctx.beginPath();ctx.arc(190,44,106,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="white";ctx.textAlign="center";ctx.font="bold 80px Segoe UI";
      ctx.fillText(file.includes("/Medien/")?["👏","😅","🏆","❤️","🎬","😳"][i]:assets[i].slice(0,2).toUpperCase(),128,152);
      href=canvas.toDataURL();
    }
    urls.set(file,href);return href;
  }
  const disk={
    existsSync:file=>file.endsWith("/Medien")||blobs.has(filename(file))||/Katalog.json$|\.(png|wav)$/.test(file),
    statSync:()=>({mtimeMs:1}),readdirSync:dir=>dir.endsWith("/Medien") ?
      [...catalog(memes,"png"),...catalog(sounds,"wav"),...added.m,...added.s].map(row=>filename(row.file)) : [],
    readFileSync(file){
      if(blobs.has(filename(file)))return blobs.get(filename(file)).bytes;
      if(file.endsWith(".wav"))return tone(idOf(file));
      if(file.endsWith("catalog.json"))return JSON.stringify(assets.map((name,i)=>({
        id:String(i),source:"Demo",kind:i<4?"hero":"item",hero:i<4?name:"Item",
        name:i<4?"Porträt":name,group:i<4?"Porträts":["Weapon","Vitality","Spirit","Legendary"][i-4],
        file:(i<4?"Helden":"Items")+"/Demo/"+(i+1)+".png",width:256,height:256
      })));
      if(file.endsWith("Katalog.json"))return JSON.stringify(file.includes("Sound Library")?[...added.s,...catalog(sounds,"wav")]:[...catalog(memes,"png"),...added.m]);
      throw Error("Nur Beispieldaten verfügbar");
    }
  };
  window.cep_node={require(name){
    if(name==="path")return {isAbsolute:()=>false,dirname:p=>p.slice(0,p.lastIndexOf("/")),join:(...a)=>a.join("/"),basename:s=>s.split("/").pop(),extname:()=>""};
    if(name==="fs")return disk;
    if(name==="os")return {homedir:()=>"Demo"};
    if(name==="url")return {pathToFileURL:f=>({href:media(f)})};
    return {};
  }};
  const sequence={projectId:"demo",seqId:"short",seqName:"SHORT_Demo",isShort:true,playhead:4,fps:60,
    tracks:Array.from({length:12},(_,i)=>({exists:true,clipCount:1,clip:{start:0,end:600,inPoint:0,nodeId:"clip"+i}}))};
  window.__adobe_cep__={evalScript(cmd,done){
    const method=cmd.split("(")[0].split(".").pop();
    const simulated=["asset","sound","meme","memeScale","assetScale","zoom","unzoom"];
    if(method==="playhead")done(JSON.stringify({ok:true,value:sequence}));
    else if(simulated.includes(method)){
      const args=JSON.parse("["+cmd.slice(cmd.indexOf("(")+1,-1)+"]");
      const start=sequence.playhead,end=start+(args[2]?.duration||1);
      if(method==="zoom")sequence.playhead=Math.ceil(end)+1;
      done(JSON.stringify({ok:true,value:{clipNodeId:"demo-"+method,start,end}}));
    }else done(JSON.stringify({ok:false,error:"Diese Aktion benötigt ein geöffnetes Projekt in Premiere."}));
  }};
  startPanel(storage);
  window.addEventListener("load",()=>{
    const by=id=>document.getElementById(id);
    const notify=msg=>{by("status").textContent=msg;by("status").classList.remove("error")};
    notify("Wähle links oder oben einen Tab. Alle Änderungen bleiben in der Demo.");
    const [page,mode]=location.hash.slice(1).split("-");
    const tabs={short:"tabShort",effekte:"tabEffects",memes:"tabMemes",sounds:"tabSounds",assets:"tabAssets",einstellungen:"tabPreferences"};
    if(Object.hasOwn(tabs,page))by(tabs[page]).click();
    if(mode==="kompakt" && by("compactUI").getAttribute("aria-pressed")!=="true")by("compactUI").click();
    const external=new Set("mFolder mDiscord mClean mDedupe mRestore sFolder sOpen sStart aFolder aAll aCheck timeline capture browseClip loadShort".split(" "));
    // Files stay in this document. Never follow URLs from an export in the browser demo.
    async function previewFiles(prefix,files){
      const report=[];
      let focus;
      for(const file of files){
        const ext=file.name.split(".").pop().toLowerCase();
        if(file.size>50*1024*1024||!file.size)throw Error("Bitte eine Datei bis 50 MB auswählen.");
        if(ext==="json"){
          const data=JSON.parse(await file.text());
          const entries=prefix==="s"?(data.format==="trippy-sounds"&&data.sounds):data.messages;
          if(!Array.isArray(entries))throw Error("Die Exportdatei passt nicht zu diesem Tab.");
          report.push(file.name+" · "+entries.length+(prefix==="s"?(entries.length===1?" Sound":" Sounds"):(entries.length===1?" Nachricht":" Nachrichten"))+" erkannt. Kein Download in der Demo.");
          continue;
        }
        if(!(prefix==="s"?["mp3","wav"]:["png","jpg","jpeg","webp","gif","mp4","webm","mov"]).includes(ext))
          throw Error("Dieses Dateiformat passt nicht zum Tab.");
        const bytes=new Uint8Array(await file.arrayBuffer());
        const sha256=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
        const key=sha256+"."+ext;
        focus=sha256;
        if(blobs.has(key)){report.push(file.name+" ist schon vorhanden.");continue;}
        let duration=1;
        if(prefix==="s"){
          const ctx=new AudioContext();
          try{duration=(await ctx.decodeAudioData(bytes.buffer.slice(0))).duration;}finally{await ctx.close();}
        }
        blobs.set(key,{bytes,url:URL.createObjectURL(file)});
        added[prefix].unshift({sha256,name:file.name,file:"Medien/"+key,duration,categories:["Eigene"],tags:[],sources:[{channel:"Panel"}]});
        report.push(file.name+" · bis zum Neuladen verfügbar");
      }
      by(prefix+"Reload").click();
      if(focus){
        const search=by(prefix+"Search");
        search.value="";search.dispatchEvent(new Event("input"));
        if(by(prefix+"Fav").getAttribute("aria-pressed")==="true")by(prefix+"Fav").click();
        if(prefix==="m")by("mType").value="";
        by(prefix+"Quick").firstElementChild.click();
        by(prefix==="m"?"mGrid":"sList").querySelector('[data-id="'+focus+'"]')?.click();
      }
      notify(report.join(" · "));
    }
    for(const prefix of ["m","s"]){
      const input=by(prefix+"Files");
      input.onchange=()=>{
        const files=Array.from(input.files);input.value="";
        if(files.length)previewFiles(prefix,files).catch(e=>notify(e.message));
      };
      const root=by(prefix==="m"?"memes":"sounds");
      root.ondragover=e=>e.preventDefault();
      root.ondrop=e=>{e.preventDefault();previewFiles(prefix,e.dataTransfer.files).catch(err=>notify(err.message));};
    }
    document.addEventListener("click",event=>{
      const b=event.target.closest("button");if(!b)return;
      if(b.id==="generate"||external.has(b.id)){
        event.preventDefault();event.stopImmediatePropagation();
        if(b.id==="generate"){
          const result=by("screen").cloneNode(true);
          result.removeAttribute("id");
          const dialog=by("demoResult");
          dialog.querySelector(".sample").replaceChildren(...result.childNodes);
          dialog.querySelector(".sample").style.height=by("screen").style.height;
          dialog.showModal();
          notify("Short-Vorschau erstellt. Die Timeline bleibt unverändert.");
        }else notify(b.textContent.trim()+" ist nur im installierten Panel verfügbar.");
      }else if(b.matches("#tabs button"))notify(b.textContent.trim()+" · Beispieldaten ausgewählt");
      else if(b.id==="resetLayout")notify("Die Anordnung wurde zurückgesetzt.");
      else if(b.id==="swapPanes")notify("Short-Setup und Feintuning getauscht.");
      else if(b.id==="aManage")setTimeout(()=>{by("aInfo").textContent="Demo · Paketverwaltung benötigt die lokale Installation.";},0);
    },true);
  });
}
module.exports=startDemo;
