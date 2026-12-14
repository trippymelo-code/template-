// Run with Node.js and jsdom. Exercises the shipped panel and JSX through a test host.
const test=require("node:test"),assert=require("node:assert/strict");
const {JSDOM}=require("jsdom"),fs=require("fs"),path=require("path"),vm=require("vm"),os=require("os");
const root=path.resolve(__dirname,"../panel"),sourcePath="C:\\Videos\\fixture.mp4";
for(const variant of ["Laden Gameplay Only","Laden Separater Clip","Facecam aus OBS","Facecam aus Kameraclip","Item-Auswahl","Maussteuerung","Bestehenden Short aktualisieren","Videodatei","Projektordner","Ungespeichert","Eigener Ordner","Dialog abbrechen","Nur Replay","19:8 mit Titel","19:16 ohne Titel","Timeline","Textstil & Farbe","Preset aktualisieren","Native Textebenen"]){
 test(variant,async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-cep-"));
  const doc=new JSDOM(fs.readFileSync(path.join(root,"index.html"),"utf8"),{url:"https://test.invalid",runScripts:"outside-only"});
  const w=doc.window,el=id=>w.document.getElementById(id);
  const calls=[],writes=[],imports=[];let selectedPath=sourcePath;
  const project={name:"Test",documentID:"A",path:variant==="Ungespeichert"?"":path.join(tmp,"film.prproj"),sequences:{numSequences:0},rootItem:{}};
  const sandbox=vm.createContext({app:{project},Folder:{startup:{fsName:process.env.TRIPPY_PREMIERE_DIR || "C:/Program Files/Adobe/Adobe Premiere Pro 2026"},myDocuments:{fsName:tmp}}});
  vm.runInContext(fs.readFileSync(path.join(root,"jsx/host.jsx"),"utf8"),sandbox);
  const timeline=require("./helpers/premiere")(sandbox,()=>selectedPath);
  const native=variant==="Bestehenden Short aktualisieren"||variant.startsWith("Laden ");
  if(variant==="Timeline"||variant==="Native Textebenen")timeline();
  w.cep_node={require:n=>n==="os"?{...os,homedir:()=>tmp}:require(n)};
  w.cep={fs:{showOpenDialog(){calls.push("dialog");return {err:0,data:variant==="Videodatei"?[sourcePath]:[]};}}};
  w.__adobe_cep__={evalScript(code,cb){
   const method=code.match(/^TrippyStudioCEP\.(\w+)/)[1];calls.push(method);
   if(method==="pick")throw Error("Unerwarteter modaler Hostdialog");
   if(method==="capture"&&variant==="Videodatei")assert.equal(JSON.parse("["+code.slice(code.indexOf("(")+1,-1)+"]")[1],sourcePath);
   if(method==="apply"){
     const args=JSON.parse("["+code.slice(code.indexOf("(")+1,-1)+"]");
     assert.equal(args[1],"NEW");assert.ok(args[4].length>=3);assert.equal(args[4][0].index,0);
     assert.equal(args[4][0].path,sourcePath);assert.ok(args[4][0].heightScale>2);
     const reply=vm.runInContext(code,sandbox);
     const scale=project.activeSequence.videoTracks[0].clips[0].components[0].properties[1];
     assert.equal(scale.getValue(),args[4][0].heightScale*100,reply);
     return cb(reply);
   }
   if(method==="finish"){
    const args=JSON.parse("["+code.slice(code.indexOf("(")+1,-1)+"]");writes.push(args[2]);imports.push(args);
    if(!native)return cb(JSON.stringify({ok:true,value:{id:"NEW",note:""}}));
    const reply=vm.runInContext(code,sandbox);
    assert.ok(JSON.parse(reply).ok,reply);
    const tracks=project.activeSequence.videoTracks;
    assert.equal(tracks[5].clips[0].projectItem.getMediaPath(),args[3][5].path);
    assert.equal(tracks[5].clips[0].components[0].properties[1].getValue(),args[3][5].scale*100);
    for(const [index,layer] of args[3].entries()){
      if(layer?.anim)assert.ok(tracks[index].clips[0].components[1].properties[0].keys.size>=2);
    }
    return cb(reply);
   }
   cb(vm.runInContext(code,sandbox));
  }};
  if(variant==="Eigener Ordner")w.localStorage.setItem("trippy.assets.token",tmp);
  try{
   w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
   const settle=()=>new Promise(r=>setImmediate(r));await settle();
   assert.deepEqual(calls, [], "Kein Premiere-Zugriff beim Panelstart");
   assert.equal(el("editor").hidden,false);
   assert.equal(el("fine").hidden,true);
   el("fineButton").click();assert.equal(el("fine").hidden,false);
   async function chooseGameplay(){
     el("look").value="layout:Gameplay Only";
     el("confirmLook").click();await settle();
   }
   if(variant==="Preset aktualisieren"){
     el("hudName").value="Mein Preset";el("saveHud").click();await settle();
     const active=()=>w.document.querySelector('select[aria-label="Aktives Preset"]');
     assert.equal(active().value,"Mein Preset");assert.equal(el("look").value,"preset:Mein Preset");
     el("hookText").value="Geänderte Fassung";el("hookText").dispatchEvent(new w.Event("input"));
     el("saveHud").click();await settle();
     const db=JSON.parse(w.localStorage.getItem("trippy.library.v1"));
     assert.equal(db.entries.length,1);assert.equal(db.entries[0].settings.text,"Geänderte Fassung");
     assert.equal(db.activePreset,"Mein Preset");
     el("hudName").value="Zweites Preset";el("saveHud").click();await settle();
     active().value="Mein Preset";active().dispatchEvent(new w.Event("change"));await settle();
     assert.equal(active().value,"Mein Preset");assert.equal(el("look").value,"preset:Mein Preset");
     w.eval(fs.readFileSync(path.join(root,"panel.js"),"utf8"));await settle();
     assert.equal(active().value,"Mein Preset");return;
   }
   if(variant==="Native Textebenen"){
     const {unzipSync,gunzipSync}=require("../src/vendor/fflate");
     // 0.1.23: Standard ist der Bild-Titel; die Premiere-Textebene ist eine Option.
     el("generate").click();await settle();
     assert.ok(imports[0],el("status").textContent);
     for(const index of [6,7]){const layer=imports[0][3][index];assert.equal(layer.nativeText,false);assert.match(layer.path,/\.tga$/);}
     imports.length=0;
     // Titel und Branding haben je einen eigenen Schalter.
     const natives=[...w.document.querySelectorAll('input[aria-label="Als Premiere-Textebene einfügen"]')];
     assert.equal(natives.length,2);for(const n of natives){assert.equal(n.checked,false);n.click();}
     const toggle=w.document.querySelector('input[aria-label="Kontur aktivieren"]');
     assert.equal(toggle.checked,true);toggle.click();
     el("hookText").value="l · Grüße!";el("hookText").dispatchEvent(new w.Event("input"));
     el("generate").click();await settle();
     assert.ok(imports[0],el("status").textContent);
     for(const index of [6,7]){
       const layer=imports[0][3][index];assert.equal(layer.nativeText,true);assert.match(layer.path,/\.mogrt$/);
       const outer=unzipSync(fs.readFileSync(layer.path)), inner=unzipSync(outer["project.prgraphic"]);
       const xml=Buffer.from(gunzipSync(inner[Object.keys(inner).find(n=>n.endsWith(".prproj"))])).toString();
       const encoded=xml.match(/<StartKeyframeValue Encoding="base64"[^>]*>([^<]+)/)[1];
       const blob=Buffer.from(encoded,"base64");assert.equal(blob.readUInt32LE(0),blob.length-8);
       const sheet=JSON.parse(blob.subarray(8).toString("utf16le")).mTextParam.mStyleSheet;
       // 0.2.20: Branding V7 (Kontur an), Titel V8 obenauf (Kontur aus).
       assert.equal(sheet.mStrokeVisible.mParamValues[0][1],index===6);
       if(index===7)assert.equal(sheet.mText,"l · Grüße!");
     }
     return;
   }
   if(variant==="Timeline"){
     // 0.1.15: Ohne übernommene Quelle nimmt „Generate“ die aktive Timeline und schaltet den Short ein.
     await chooseGameplay();
     el("shortForm").click();assert.equal(el("shortForm").checked,false);
     el("generate").click();await settle();
     const args=imports[0];assert.ok(args,el("status").textContent);
     assert.ok(calls.includes("timeline"));assert.ok(!calls.includes("capture"));
     assert.equal(args[1],"SHORT_Schnitt_Gameplay Only_001");assert.equal(args[9],null);assert.equal(args[11],true);
     assert.ok(args[3].filter(Boolean).some(l=>l.path==="sequence:7"&&l.start===1&&l.frames/args[7]===2));
     assert.deepEqual(args[4],["sequence:7"]);
     assert.match(fs.readFileSync(args[2],"utf8"),/<pathurl>sequence:7<\/pathurl>/);
     assert.match(el("status").textContent,/Erstellt: SHORT_Schnitt_Gameplay Only_001\. /);
     return;
   }
   if(variant==="Textstil & Farbe"){
     // 0.1.16: Look wählen, Schrift ändern, Textstil als Standard speichern, Layout zurücksetzen.
     el("capture").click();await settle();
     const button=t=>Array.from(w.document.querySelectorAll("button")).find(b=>b.textContent===t);
     const font=()=>w.document.querySelector('select[aria-label="Schriftart"]');
     const featured=font().querySelector('optgroup[label="Empfohlen"]')||font();
     assert.equal(featured.querySelectorAll("option").length,16);
     // 0.2.5: Gruppe „Deadlock“ steht ganz oben, Namen alphabetisch.
     const deadlock=font().querySelector("optgroup");assert.equal(deadlock.label,"Deadlock");
     const names=Array.from(deadlock.querySelectorAll("option"),o=>o.value);
     assert.deepEqual(names,require("../src/assets/deadlock-fonts.json"));assert.ok(names.includes("Reaver")&&names.includes("VALVE Oracle"));
     button("Gaming kräftig").click();await settle();
     font().value="Impact";font().dispatchEvent(new w.Event("change"));
     w.document.querySelector('input[aria-label="Textstil-Presetname"]').value="Mein Stil";
     Array.from(w.document.querySelectorAll("button")).find(b=>b.textContent==="Als Preset speichern (wird Standard)").click();await settle();
     let lib=JSON.parse(w.localStorage.getItem("trippy.library.v1"));
     assert.equal(lib.defaults.Textstil,"Mein Stil");assert.equal(lib.styles.Textstil[0].values.font,"Impact");assert.ok(button("★ Mein Stil"));
     font().value="Montserrat";font().dispatchEvent(new w.Event("change"));
     button("Layout zurücksetzen").click();await settle();
     lib=JSON.parse(w.localStorage.getItem("trippy.library.v1"));
     assert.equal(lib.last.font,"Impact");assert.equal(lib.last.lcOn,false);
     button("Gaming kräftig").click();await settle();
     el("generate").click();await settle();
     const args=imports[0];assert.ok(args,el("status").textContent);
     assert.equal(args[3][5].lumetri.contrast,15);assert.equal(args[3][1].lumetri,null);assert.equal(args[3][0].lumetri.saturation,110);assert.equal(args[3][6].lumetri,null);
     assert.equal(JSON.parse(fs.readFileSync(path.join(path.dirname(args[2]),"Einstellungen.json"))).settings.font,"Impact");
     return;
   }
   if(!["Item-Auswahl","Videodatei"].includes(variant)&&!variant.startsWith("Facecam aus")){el("capture").click();await settle();}
   if(variant.startsWith("Laden ")){
     const button=text=>Array.from(w.document.querySelectorAll("button")).find(b=>b.textContent===text);
     const separate=variant==="Laden Separater Clip";
     if(separate){
       selectedPath="C:\\Videos\\kamera.mp4";button("Auswahl als Facecam").click();await settle();
     } else await chooseGameplay();
     el("generate").click();await settle();
     assert.match(el("status").textContent,/Erstellt/);
     // Die aktuelle Auswahl darf einen fehlenden XML-Clip nicht verdecken.
     selectedPath="C:\\Videos\\andere.mp4";el("capture").click();await settle();
     el("loadShort").click();await settle();
     assert.match(el("status").textContent,/geladen/);
     button("Items im Quellbild markieren").click();await settle();
     assert.match(w.document.querySelector(".item-source video")?.src||"",/fixture\.mp4/);
     if(separate){
       button("Facecam im Quellbild markieren").click();await settle();
       assert.ok([...w.document.querySelectorAll(".item-source video")].some(v=>v.src.includes("kamera.mp4")));
     }
     return;
   }
   if(variant==="Item-Auswahl"||variant.startsWith("Facecam aus")){
     el("capture").click();await settle();
     const button=text=>Array.from(w.document.querySelectorAll("button")).find(b=>b.textContent===text);
     const camera=variant.startsWith("Facecam aus");
     if(variant==="Facecam aus Kameraclip"){
       selectedPath="C:\\Videos\\kamera.mp4";button("Auswahl als Facecam").click();await settle();
     }
     button(camera?"Facecam im Quellbild markieren":"Items im Quellbild markieren").click();await settle();
     const stage=w.document.querySelector(".item-source"),video=stage.querySelector("video");
     assert.ok(video.src.includes(selectedPath.split("\\").pop()));
     Object.defineProperty(video,"readyState",{value:2});
     stage.setPointerCapture=()=>{};
     stage.getBoundingClientRect=()=>({left:0,top:0,width:200,height:100});
     const event=(type,x,y)=>({type,clientX:x,clientY:y,button:0,pointerId:1,preventDefault(){}});
     stage.onpointerdown(event("pointerdown",160,80));stage.onpointermove(event("pointermove",120,70));stage.onpointerup(event("pointerup",120,70));
     if(camera){
       const config=JSON.parse(w.localStorage.getItem("trippy.library.v1")).last;
       assert.deepEqual([config.cx,config.cy,config.cw,config.ch],[.6,.7,.2,.1]);
       el("generate").click();await settle();assert.ok(imports[0],el("status").textContent);
       // 0.2.20: Facecam auf V2, Items auf V4/V5, Gameplay darüber auf V6.
       assert.equal(imports[0][3][1].path,selectedPath);assert.equal(imports[0][3][5].label,"Gameplay");
       return;
     }
     el("hudName").value="Mein HUD";el("saveHud").click();await settle();
     const entry=JSON.parse(w.localStorage.getItem("trippy.library.v1")).entries.find(e=>e.name==="Mein HUD");
     assert.deepEqual([entry.settings.itemLeft,entry.settings.itemTop,entry.settings.itemRight,entry.settings.itemBottom],[60,70,20,20]);
     assert.ok(w.document.querySelector(".item-drag"));
     el("generate").click();await settle();const call=imports[0];assert.ok(call,el("status").textContent);
     assert.equal(call[3][3].path,sourcePath);assert.deepEqual(call[3][3].crop,[.6,.7,.2,.1]);
     assert.equal(call[3][4].label,"Item-Rahmen");assert.equal(call[4].length,1);
     const bytes=fs.readFileSync(call[3][4].path);assert.deepEqual([...bytes.subarray(18,22)],[255,255,255,255]);
     const saved=JSON.parse(fs.readFileSync(path.join(path.dirname(call[2]),"Einstellungen.json"))).settings;
     assert.equal(saved.itemOn,true);return;
   }
   if(variant==="Maussteuerung"){
     const field=k=>w.document.querySelector('[data-setting="'+k+'"]');
     const pointer=(target,type,x,y)=>target.dispatchEvent(new w.MouseEvent(type,{bubbles:true,clientX:x,clientY:y,button:0}));
     const zoom=field("bgZoom");
     pointer(zoom,"pointerdown",20,0);pointer(w,"pointermove",60,0);assert.equal(zoom.value,"190");
     pointer(w,"pointermove",0,0);pointer(w,"pointerup",0,0);assert.equal(zoom.value,"175");
     pointer(w,"pointermove",80,0);assert.equal(zoom.value,"175");
     zoom.value="180";zoom.dispatchEvent(new w.Event("input"));
     const screen=el("screen");
     Object.defineProperties(screen,{clientWidth:{value:200},clientHeight:{value:400}});
     pointer(screen.querySelector(".facecam-drag"),"pointerdown",20,20);
     pointer(w,"pointermove",40,60);pointer(w,"pointermove",60,100);pointer(w,"pointerup",60,100);
     // 0.1.10: Anzeige in Pixeln (1080 × 1920); Standard 49 % / 10 % plus 20 % / 20 % Zug.
     assert.equal(field("camX").value,"745.2");assert.equal(field("camY").value,"576");
     assert.equal(JSON.parse(w.localStorage.getItem("trippy.library.v1")).last.camY,30);
     el("generate").click();await settle();
     const saved=JSON.parse(fs.readFileSync(path.join(path.dirname(writes[0]),"Einstellungen.json"))).settings;
     assert.deepEqual([saved.bgZoom,saved.camX,saved.camY],[180,69,30]);return;
   }
   if(variant==="Dialog abbrechen"){
    Array.from(w.document.querySelectorAll("button")).find(b=>b.textContent==="Medienordner wählen").click();
    await settle();assert.match(el("status").textContent,/abgebrochen/);assert.equal(el("generate").disabled,false);
    assert.equal(calls.filter(v=>v==="dialog").length,1);return;
   }
   if(variant==="Videodatei"){el("browseClip").click();await settle();assert.match(el("status").textContent,/Quellclip/);}
   if(variant.startsWith("19:")){
     el("aspect").value=variant.split(" ")[0];el("aspect").dispatchEvent(new w.Event("change"));
     el("hookText").value="Mein Hook";el("hookText").dispatchEvent(new w.Event("input"));
     if(variant.includes("ohne"))el("withTitle").click();
   }
   if(variant!=="Bestehenden Short aktualisieren")await chooseGameplay();
   if(variant==="Nur Replay")el("shortForm").click();
   el("generate").click();await settle();
   if(variant==="Bestehenden Short aktualisieren"){
     const args=imports[0];assert.ok(args);assert.equal(project.activeSequence?.sequenceID,"NEW",el("status").textContent);
     // 0.2.4: Liegengebliebene Bildfassungen werden bei der nächsten Live-Änderung aufgeräumt (letzte 3 bleiben).
     const shortDir=path.dirname(args[2]),stale=[1,2,3,4,5].map(n=>(Date.now()-n*60000).toString(36)+"_Branding.tga");
     for(const n of stale)fs.writeFileSync(path.join(shortDir,n),"x");
     const generatedZoom=w.document.querySelector('[data-setting="bgZoom"]');
     generatedZoom.value="185";generatedZoom.dispatchEvent(new w.Event("input"));
     await new Promise(r=>setTimeout(r,120));
     assert.equal(JSON.parse(fs.readFileSync(path.join(path.dirname(args[2]),"Einstellungen.json"))).settings.bgZoom,185);
     assert.deepEqual(fs.readdirSync(shortDir).filter(n=>n.endsWith("_Branding.tga")).sort(),stale.slice(0,3).sort(),"nur die letzten 3 Fassungen bleiben");
     assert.ok(fs.existsSync(path.join(shortDir,"Branding.tga")),"Grundbild bleibt");
     el("loadShort").click();await settle();assert.match(el("status").textContent,/geladen/);
     const zoom=w.document.querySelector('input[aria-label="Füllzoom (%)"]');
     const field=label=>w.document.querySelector('input[aria-label="'+label+'"]');
     const crop=field("Facecam-Crop Rechts (px)"),size=field("Facecam-Breite (px im Short)");
     // Quelle 1920 px breit: 85 % rechts = 1632 px, neu 60 % = 1152 px.
     assert.equal(crop.value,"1632");crop.value="1152";crop.dispatchEvent(new w.Event("input"));
     size.value="864";size.dispatchEvent(new w.Event("input"));
     zoom.value="180";zoom.dispatchEvent(new w.Event("input"));
     assert.equal(el("applySettings"),null);await new Promise(r=>setTimeout(r,120));assert.match(el("status").textContent,/übernommen/);
     assert.equal(calls.filter(v=>v==="finish").length,1);assert.equal(calls.filter(v=>v==="apply").length,2);
     assert.equal(JSON.parse(fs.readFileSync(path.join(path.dirname(args[2]),"Einstellungen.json"))).settings.bgZoom,180);
     el("loadShort").click();await settle();
     assert.equal(field("Facecam-Crop Rechts (px)").value,"1152");assert.equal(field("Facecam-Breite (px im Short)").value,"864");
     const value=w.document.querySelector('[data-setting="bgZoom"]');
     const pointer=(target,type,x)=>target.dispatchEvent(new w.MouseEvent(type,{bubbles:true,clientX:x,button:0}));
     pointer(value,"pointerdown",40);pointer(w,"pointermove",20);
     await new Promise(r=>setTimeout(r,120));
     assert.equal(calls.filter(v=>v==="apply").length,3);
     const settingsFile=path.join(path.dirname(args[2]),"Einstellungen.json");
     assert.equal(JSON.parse(fs.readFileSync(settingsFile)).settings.bgZoom,175);
     pointer(w,"pointermove",40);pointer(w,"pointerup",40);
     await new Promise(r=>setTimeout(r,120));
     assert.equal(JSON.parse(fs.readFileSync(settingsFile)).settings.bgZoom,180);
     project.activeSequence={sequenceID:"OTHER",name:"SHORT_Anderer"};
     value.value="200";value.dispatchEvent(new w.Event("input"));
     await new Promise(r=>setTimeout(r,120));
     assert.match(el("status").textContent,/gewechselt/);
     assert.equal(JSON.parse(fs.readFileSync(settingsFile)).settings.bgZoom,180);
     project.openSequence("NEW");
     el("loadShort").click();await settle();
     selectedPath="C:\\Videos\\zweites-video.mp4";
     el("capture").click();await settle();
     el("generate").click();await settle();assert.equal(imports.length,2);assert.equal(imports[1][3][1].path,selectedPath);
     const saved=JSON.parse(fs.readFileSync(path.join(path.dirname(imports[1][2]),"Einstellungen.json"))).settings;
     assert.equal(saved.bgZoom,180);assert.equal(saved.cw,.4);assert.equal(saved.camSize,80);return;
   }
   assert.match(el("status").textContent,variant==="Nur Replay"?/Erstellt: REPLAY_fixture_Gameplay Only_001/:/Erstellt: SHORT_fixture_Gameplay Only_001/);
   assert.equal(calls.includes("dialog"),variant==="Videodatei");assert.ok(!calls.includes("pick"));assert.equal(writes.length,1);
   const base=variant==="Eigener Ordner"?tmp:path.join(tmp,"Desktop","TRIPPY STUDIO - Lokale Daten","01 Studio","Short-Medien","Projekt-c40bf6cc");
   assert.equal(path.dirname(path.dirname(writes[0])),base);
   const xml=new w.DOMParser().parseFromString(fs.readFileSync(writes[0],"utf8"),"application/xml");
   assert.equal(xml.querySelector("sequence > name").textContent,(variant==="Nur Replay"?"REPLAY":"SHORT")+"_fixture_Gameplay Only_001");
   const partner=imports[0][9];
   const replay=partner?new w.DOMParser().parseFromString(fs.readFileSync(partner.file,"utf8"),"application/xml"):xml;
   assert.equal(!!partner,variant!=="Nur Replay");
   assert.equal(replay.querySelector("sequence > name").textContent,"REPLAY_fixture_Gameplay Only_001");
   assert.equal(replay.querySelector("sequence > media > video > format width").textContent,"1920");
   assert.equal(replay.querySelector("sequence > rate > timebase").textContent,"30");
   assert.equal(replay.querySelectorAll("sequence > media > video > track > clipitem").length,1);
   if(variant.startsWith("19:")){
     const [a,b]=variant.split(" ")[0].split(":").map(Number);
     assert.equal(imports[0][5]*b,imports[0][6]*a);
     assert.equal(el("aspect").value,variant.split(" ")[0]);
     assert.equal(!!imports[0][3][7],!variant.includes("ohne"),"Titel auf V8 über dem Branding");
     if(!variant.includes("ohne"))assert.match(fs.readFileSync(path.join(path.dirname(writes[0]),"Hook.srt"),"utf8"),/Mein Hook/);
   }
   assert.equal(xml.querySelectorAll("sequence > media > audio clipitem").length,1);
   assert.equal(el("generate").disabled,false);
  }finally{doc.window.close();fs.rmSync(tmp,{recursive:true,force:true});}
 });
}
