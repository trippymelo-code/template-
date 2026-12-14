const { bindScale } = require("./overlay-scale");
const { disk, path, nativeRequire, call, mediaURL } = require("./bridge");

function readAssets(folder) {
  const rows = JSON.parse(disk.readFileSync(path.join(folder, "catalog.json"), "utf8"));
  if (!Array.isArray(rows)) throw Error("Ungültiger Asset-Katalog.");
  return rows.filter(a => a && typeof a.file === "string" &&
    /^(Helden|Items)\/(?:[^/\\:]+\/)+[^/\\:]+\.png$/i.test(a.file) &&
    !a.file.split("/").some(part => /^\.+ *$/.test(part)) &&
    [a.name,a.hero,a.id,a.group,a.source].every(v => typeof v === "string"))
    .map(a => ({
      ...a,
      key: a.token || a.id + ":" + a.source,
      file: path.join(folder, a.file),
      _search: [a.hero, a.group, a.name, a.slot, a.brawl ? "Street Brawl" : "", a.tier ? "Tier " + a.tier : ""].join(" ").toLowerCase()
    }));
}

function init(root, status, run) {
  const $ = id => root.querySelector("#a"+id);
  root.innerHTML = `
    <div class="a-row"><strong>Deadlock Essentials</strong><button id="aManage">Pakete</button></div>
    <div id="aLibrary">
      <div class="a-row" id="aTypes"><button>Alle</button><button>Helden</button><button>Items</button>
        <button id="aFav" aria-pressed="false" title="Nur Favoriten">☆ Favoriten</button></div>
      <div class="a-row"><input id="aSearch" type="search" placeholder="Held, Fähigkeit oder Item" aria-label="Assets suchen">
        <select id="aGroup" aria-label="Kategorie"></select></div>
      <div class="a-row"><small id="aCount"></small><label>Vorschau <input type="range" min="64" max="140" value="90" id="aSize"></label></div>
      <div id="aGrid"></div>
      <section id="aDetail" hidden>
        <div class="a-row"><img id="aImage" alt=""><div><strong id="aName"></strong><small id="aMeta"></small></div>
          <button id="aStar" aria-label="Favorit umschalten"></button></div>
        <div class="a-row">
          <label>Dauer (s)<input type="number" id="aDuration" min="0.1" max="60" step="0.1" value="2"></label>
          <label>Position<select id="aY"><option value=".25">Oben</option><option value=".5" selected>Mitte</option><option value=".75">Unten</option></select></label></div>
        <button class="primary" id="aInsert">Am Abspielkopf auf V12 einfügen</button>
        <small>V12 wird auch für Flash verwendet.</small>
      </section>
    </div>
      <section id="aLive" hidden></section>
    <div id="aPackages" hidden>
      <div class="a-row"><button id="aCheck">Updates prüfen</button><button id="aAll">Alle aktualisieren</button></div>
      <p role="status" id="aInfo"></p><div id="aRows"></div>
    </div>
    <div class="a-row"><button id="aFolder">Ordner wählen…</button><button id="aReload">Neu laden</button></div>
    <small id="aPath"></small>`;
  let folder, base, list=[], selected, type="Alle", onlyFav=false, fav=new Set(), busy=false, catalogStamp=-1, loadedFolder="";
  const types = Array.from($("Types").querySelectorAll("button:not(#aFav)"));
  const prefs="trippy.assets.";
  function chooseType(next) {
    type=next;
    $("Grid").scrollTop=0;
    types.forEach(b=>b.setAttribute("aria-pressed",String(b.textContent===type)));
    const groups=["Alle Kategorien"];
    if(type!=="Items") groups.push("Porträts","Minimap","Fähigkeiten");
    if(type!=="Helden") groups.push("Weapon","Vitality","Spirit","Legendary");
    $("Group").textContent="";
    for(const text of groups) $("Group").add(new Option(text,text));
    render();
  }
  function detail(item) {
    selected=item;
    $("Detail").hidden=!item;
    if(!item) return;
    $("Image").src=mediaURL(item.file);
    $("Name").textContent=item.hero+" · "+item.name;
    $("Meta").textContent=[item.slot,item.brawl?"Street Brawl":null,item.width+" × "+item.height+" px"].filter(Boolean).join(" · ");
    $("Star").textContent=fav.has(item.key)?"★":"☆";
    $("Star").setAttribute("aria-pressed",String(fav.has(item.key)));
  }
  function render() {
    const grid=$("Grid"), words=$("Search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const top=grid.scrollTop;
    const frag=document.createDocumentFragment();
    const groupIdx=$("Group").selectedIndex, groupVal=$("Group").value;
    let count=0, found=false;
    for(const a of list) {
      if(type!=="Alle" && (a.kind==="item")!==(type==="Items")) continue;
      if(groupIdx>0 && a.group!==groupVal) continue;
      if(onlyFav&&!fav.has(a.key)) continue;
      const tags=a._search || [a.hero,a.group,a.name,a.slot,a.brawl?"Street Brawl":"",a.tier?"Tier "+a.tier:""].join(" ").toLowerCase();
      if(words.length && !words.every(w=>tags.includes(w))) continue;
      const btn=document.createElement("button"), img=new Image(), label=document.createElement("span");
      btn.title=a.hero+" · "+a.name;
      img.alt=""; img.loading="lazy";
      img.onerror=()=>{btn.title="PNG fehlt – Pakete prüfen";btn.disabled=true;};
      img.src=mediaURL(a.file);
      label.textContent=(fav.has(a.key)?"★ ":"")+(a.kind==="item"?a.name:btn.title);
      btn.append(img,label);
      btn.setAttribute("aria-pressed",String(selected===a));
      if(selected===a) found=true;
      btn.onclick=()=>{
        const prev=grid.querySelector('[aria-pressed="true"]');
        if(prev) prev.setAttribute("aria-pressed","false");
        btn.setAttribute("aria-pressed","true");
        detail(a);
      };
      frag.append(btn); count++;
    }
    grid.replaceChildren(frag);
    if(!found) detail(null);
    grid.scrollTop=top;
    $("Count").textContent=count?count+" von "+list.length:"Keine Treffer";
  }
  function reload(force=true) {
    const catFile=path.join(folder,"catalog.json");
    const updated=disk.existsSync(catFile)?disk.statSync(catFile).mtimeMs:0;
    if(!force && loadedFolder===folder && updated===catalogStamp) return;
    detail(null);
    $("Path").textContent=folder;
    try { list=readAssets(folder); loadedFolder=folder; catalogStamp=updated; }
    catch(e) { list=[]; loadedFolder=""; catalogStamp=-1; status("Katalog fehlt oder ist ungültig. Ordner mit catalog.json auswählen oder Pakete prüfen.",true); }
    render();
  }
  function sync(action) {
    if(busy) return;
    if(path.resolve(folder).toLowerCase()!==path.resolve(base).toLowerCase()) {
      $("Info").textContent="Eigene Ordner sind nur zum Lesen. Für Updates den lokalen Standardordner wählen.";
      return;
    }
    const script=path.join(base,"Tools","panel_sync.py");
    if(!disk.existsSync(script)) { $("Info").textContent="Tools/panel_sync.py fehlt im lokalen Ordner.";return; }
    busy=true;
    $("Info").textContent=action==="check"?"Prüfe Spieldaten …":"Aktualisiere Pakete …";
    const toggle=()=>root.querySelectorAll("#aPackages button,#aFolder").forEach(b=>b.disabled=busy);
    toggle();
    function finish(err,out) {
      try {
        if(err && err.noPython) throw err;
        if(err) throw Error("Paketabgleich fehlgeschlagen. Python, Steam und Source 2 Viewer CLI prüfen.");
        const data=JSON.parse(out);
        $("Rows").textContent="";
        let pending=0;
        for(const [key,p] of Object.entries(data.packages)) {
          const row=document.createElement("div"),btn=document.createElement("button");
          row.className="a-row";
          row.append((key.startsWith("items_")?"Items · ":"")+p.hero+" · "+p.count+"/"+p.total);
          if(p.count<p.total||p.updates) {
            pending++;
            btn.textContent=p.count?"Aktualisieren":"Installieren";
            btn.onclick=()=>sync(key);
            row.append(btn);
          } else row.append(" ✓");
          $("Rows").append(row);
        }
        $("All").textContent=pending?"Alle installieren / aktualisieren":"Alle prüfen";
        $("Info").textContent=(data.changed?data.changed+" PNGs exportiert. ":"")+(pending?pending+" Pakete offen.":"Alle Pakete aktuell.");
        reload();
      } catch(e) { $("Info").textContent=e.message; }
      finally { busy=false;toggle(); }
    }
    // Nur die Versionsprüfung wiederholen, niemals einen begonnenen Paketabgleich.
    const candidates=[["py.exe","-3"],["python.exe"]];
    function probe() {
      if(!candidates.length) {
        finish(Object.assign(Error("Python 3.10+ installieren und Python Launcher oder PATH aktivieren."),{noPython:true}));
        return;
      }
      const [exe,...args]=candidates.shift();
      const options={windowsHide:true,timeout:10000,encoding:"utf8"};
      const cp=nativeRequire("child_process");
      cp.execFile(exe,[...args,"-I","-c","import sys; sys.exit(sys.version_info < (3,10))"],options,err=>{
        if(err) return probe();
        cp.execFile(exe,[...args,"-I",script,action],{...options,timeout:300000},finish);
      });
    }
    probe();
  }
  types.forEach(b=>b.onclick=()=>chooseType(b.textContent));
  $("Fav").onclick=()=>{onlyFav=!onlyFav;$("Fav").setAttribute("aria-pressed",String(onlyFav));render();};
  $("Star").onclick=()=>{
    if(!selected)return;
    const k=selected.key;
    if(fav.has(k)) fav.delete(k); else fav.add(k);
    require("./core/store").writeMirror(prefs+"favorites","Assets-Favoriten.json",JSON.stringify([...fav]));
    detail(selected);render();
  };
  $("Size").oninput=()=>{
    root.style.setProperty("--thumb",$("Size").value+"px");
    localStorage.setItem(prefs+"size",$("Size").value);
  };
  $("Group").onchange=$("Search").oninput=()=>{$("Grid").scrollTop=0;render();};
  $("Folder").onclick=()=>{
    const chooser=window.cep&&window.cep.fs;
    if(!chooser||typeof chooser.showOpenDialog!=="function"){
      status("Ordnerwahl in dieser CEP-Sitzung nicht verfügbar.",true);
      return;
    }
    const choice=chooser.showOpenDialog(false,true,"Deadlock Essentials auswählen",folder,[]);
    if(choice.err){status("CEP-Ordnerdialog meldet Fehler "+choice.err,true);return;}
    if(!choice.data?.[0])return;
    folder=path.normalize(choice.data[0]);
    localStorage.setItem(prefs+"folder",folder);
    $("Rows").textContent="";$("Info").textContent="";
    reload();
  };
  $("Reload").onclick=reload;
  $("Check").onclick=()=>sync("check");
  $("All").onclick=()=>sync("all");
  $("Manage").onclick=()=>{
    const open=$("Packages").hidden;
    $("Library").hidden=open;$("Packages").hidden=!open;
    $("Manage").textContent=open?"Bibliothek":"Pakete";
    if(open) sync("check");
  };
  const liveScale=bindScale(root,"a","assetScale","V12",status);
  $("Insert").onclick=()=>run(async()=>{
    const a=selected, duration=Number($("Duration").value);
    if(!a||!disk.existsSync(a.file)) throw Error("PNG fehlt. Pakete prüfen.");
    if(!(duration>=.1&&duration<=60)) throw Error("Dauer 0,1–60 s wählen.");
    const info=await call("playhead");
    if(!info.isShort)throw Error("Zuerst eine SHORT_-Sequenz öffnen.");
    await liveScale.flush();
    const placed=await call("asset",info.projectId,info.seqId,{file:a.file,at:info.playhead,scale:100,duration,y:Number($("Y").value)});
    liveScale.attach(info,placed,a.hero+" · "+a.name);
    status(a.name+" auf V12 eingefügt.");
  });
  return {flush:liveScale.flush,show(){
    if(!base){
      base=require("./studio-paths").studio("08 Deadlock Essentials");
      folder=localStorage.getItem(prefs+"folder")||base;
      try{fav=new Set(JSON.parse(require("./core/store").readMirror(prefs+"favorites","Assets-Favoriten.json")||"[]"));}catch(e){}
      $("Size").value=localStorage.getItem(prefs+"size")||90;
      $("Size").oninput();chooseType("Alle");
    }
    reload(false);
  }};
}
module.exports={init,readAssets};
