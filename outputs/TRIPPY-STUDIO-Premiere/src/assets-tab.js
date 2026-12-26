const remember = require("./remember");
const { bindScale } = require("./overlay-scale");
const { disk, path, nativeRequire, call, mediaURL } = require("./bridge");

const ARCHIVE = "Items-Archiv.json";
function readAssets(folder, name = "catalog.json") {
  const rows = JSON.parse(disk.readFileSync(path.join(folder, name), "utf8"));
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

// Event-Items (z. B. Weihnachten) liegen in den Spieldateien unter items/seasonal/<Event>/.
// Valve lässt sie nach dem Event oft in den Dateien, darum sind sie je Event ausblendbar.
const EVENTS = "trippy.assets.hiddenEvents", OLD_EVENTS = "trippy.assets.hideSeason";
const eventOf = a => (/\/items\/seasonal\/([^/]+)\//i.exec(a.source) || [])[1]?.toLowerCase() || "";
function hiddenEvents() {
  try { const v = JSON.parse(localStorage.getItem(EVENTS)); if (Array.isArray(v)) return v; } catch (e) {}
  return localStorage.getItem(OLD_EVENTS) === "1" ? ["christmas"] : [];
}
function toggleEvent(name) {
  const now = hiddenEvents();
  remember(EVENTS, JSON.stringify(now.includes(name) ? now.filter(e => e !== name) : [...now, name]));
  localStorage.removeItem(OLD_EVENTS);
}
function visibleAssets(rows) {
  const hidden = hiddenEvents();
  return hidden.length ? rows.filter(a => !hidden.includes(eventOf(a))) : rows;
}
const eventTitle = name => name === "christmas" ? "Weihnachts-Items" : name.replace(/_/g, " ").replace(/^./, c => c.toUpperCase()) + "-Items";

// Aus dem Spiel entfernte Items: Das Archiv merkt sich ihre Bilder für den Import älterer Matches.
function readArchive(folder) {
  try { return readAssets(folder, ARCHIVE); } catch (e) { return []; }
}
function archiveRemoved(folder, before, after) {
  const now = new Set(after.map(a => a.token)), rows = new Map();
  for (const a of [...readArchive(folder), ...before]) if (a.token && !now.has(a.token)) rows.set(a.token, a);
  const out = [...rows.values()].map(({ key, _search, ...a }) => ({ ...a, file: path.relative(folder, a.file).split("\\").join("/") }));
  if (out.length || disk.existsSync(path.join(folder, ARCHIVE))) disk.writeFileSync(path.join(folder, ARCHIVE), JSON.stringify(out, null, 1));
}

function changes(before, after) {
  const missing = (rows, from) => { const has = new Set(from.map(a => a.token)); return rows.filter(a => !has.has(a.token)).map(a => a.name); };
  const list = names => names.slice(0, 5).join(", ") + (names.length > 5 ? " …" : "");
  const added = missing(after, before), gone = missing(before, after), out = [];
  if (added.length) out.push(added.length + " neu (" + list(added) + ")");
  if (gone.length) out.push(gone.length + " entfernt (" + list(gone) + ")");
  return out.length ? "Items aktualisiert: " + out.join(", ") + "." : "Alles aktuell: " + after.length + " Items wie in den Spieldateien.";
}

function init(root, status, run) {
  const $ = id => root.querySelector("#a"+id);
  root.innerHTML = `
    <div class="a-row"><strong>Deadlock Essentials</strong><button id="aManage">Pakete</button></div>
    <div id="aLibrary">
      <div class="a-row" id="aTypes"><button>Alle</button><button>Helden</button><button>Items</button>
        <button id="aFav" aria-pressed="false" title="Nur Favoriten">☆ Favoriten</button></div>
      <div class="a-row"><button id="aItemsUpdate" title="Liest die Spieldateien neu ein, lädt neue Items und entfernt verschwundene.">↻ Items aktualisieren</button><span id="aEvents" class="a-row"></span></div>
      <div class="a-row"><input id="aSearch" type="search" placeholder="Held, Fähigkeit oder Item" aria-label="Assets suchen">
        <select id="aGroup" aria-label="Kategorie"></select></div>
      <div class="a-row"><small id="aCount"></small><label>Vorschau <input type="range" min="64" max="140" value="90" id="aSize"></label></div>
      <div id="aGrid"></div>
      <div class="a-row" id="aPages" hidden><button id="aPrev" aria-label="Zurück">‹</button><small id="aPageInfo"></small><button id="aNext" aria-label="Weiter">›</button></div>
      <section id="aDetail" hidden>
        <div class="a-row"><img id="aImage" alt=""><div><strong id="aName"></strong><small id="aMeta"></small></div>
          <button id="aStar" aria-label="Favorit umschalten"></button></div>
        <div class="field number-field">
          <label for="aDuration">Dauer (s)</label>
          <input type="number" id="aDuration" min="0.1" max="60" step="0.1" value="2">
          <input type="range" id="aDurationRange" min="0.1" max="15" step="0.1" value="2" aria-label="Asset-Dauer (s) Regler">
        </div>
        <div class="a-row">
          <label>Position<select id="aY"><option value=".25">Oben</option><option value=".5" selected>Mitte</option><option value=".75">Unten</option></select></label></div>
        <small>V12 wird auch für Flash verwendet.</small>
      </section>
    </div>
      <section id="aLive" hidden></section>
    <div id="aPackages" hidden>
      <div class="a-row"><button id="aCheck">Updates prüfen</button><button id="aAll">Alle aktualisieren</button></div>
      <p role="status" id="aInfo"></p><div id="aRows"></div>
    </div>
    <div class="a-row"><button id="aFolder">Ordner wählen…</button><button id="aReload">Neu laden</button></div>
    <small id="aPath"></small>
    <button class="primary tab-action" id="aInsert" hidden>Am Abspielkopf auf V12 einfügen</button>`;
  let folder, base, list=[], selected, type="Alle", onlyFav=false, fav=new Set(), busy=false, catalogStamp=-1, loadedFolder="", page=0, searchTimer=null;
  const PAGE=60;
  const types = Array.from($("Types").querySelectorAll("button:not(#aFav)"));
  const prefs="trippy.assets.";
  function chooseType(next) {
    type=next; page=0;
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
    // 0.2.28: Einfügen-Knopf erscheint wie bei Memes und Sounds fest unten, sobald ein Asset gewählt ist.
    $("Insert").hidden=!item;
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
    const filtered=[];
    const shown=visibleAssets(list), hidden=hiddenEvents(), events=new Map();
    for(const a of list) if(eventOf(a)) events.set(eventOf(a),(events.get(eventOf(a))||0)+1);
    $("Events").replaceChildren(...[...events].map(([name,count])=>{
      const b=document.createElement("button");
      b.textContent=eventTitle(name)+(hidden.includes(name)?" wieder zeigen (":" entfernen (")+count+")";
      b.title="Blendet sie in Assets und Longform aus. Die Bilder bleiben für ältere Matches erhalten.";
      b.onclick=()=>{toggleEvent(name);page=0;render();};
      return b;
    }));
    for(const a of shown) {
      if(type!=="Alle" && (a.kind==="item")!==(type==="Items")) continue;
      if(groupIdx>0 && a.group!==groupVal) continue;
      if(onlyFav&&!fav.has(a.key)) continue;
      const tags=a._search || [a.hero,a.group,a.name,a.slot,a.brawl?"Street Brawl":"",a.tier?"Tier "+a.tier:""].join(" ").toLowerCase();
      if(words.length && !words.every(w=>tags.includes(w))) continue;
      filtered.push(a);
    }
    const pages=Math.max(1,Math.ceil(filtered.length/PAGE));
    page=Math.max(0,Math.min(page,pages-1));
    const slice=filtered.slice(page*PAGE,(page+1)*PAGE);
    let found=false;
    for(const a of slice) {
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
      frag.append(btn);
    }
    grid.replaceChildren(frag);
    if(!found) detail(null);
    grid.scrollTop=top;
    $("Count").textContent=filtered.length?filtered.length+" von "+shown.length:"Keine Treffer";
    $("Pages").hidden=pages<=1;
    $("PageInfo").textContent="Seite "+(page+1)+" / "+pages;
    $("Prev").disabled=page<=0;
    $("Next").disabled=page>=pages-1;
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
  function sync(action,report) {
    if(busy) return;
    const say=(text,bad)=>{$("Info").textContent=text;if(report)report(text,bad);};
    const catalogItems=()=>{try{return readAssets(base).filter(a=>a.kind==="item");}catch(e){return [];}};
    if(path.resolve(folder).toLowerCase()!==path.resolve(base).toLowerCase()) {
      say("Eigene Ordner sind nur zum Lesen. Für Updates den lokalen Standardordner wählen.",true);
      return;
    }
    const script=path.join(base,"Tools","panel_sync.py");
    if(!disk.existsSync(script)) { say("Tools/panel_sync.py fehlt im lokalen Ordner.",true);return; }
    busy=true;
    const before=catalogItems();
    say(report?"Spieldateien werden gelesen …":action==="check"?"Prüfe Spieldaten …":"Aktualisiere Pakete …");
    const toggle=()=>root.querySelectorAll("#aPackages button,#aFolder,#aItemsUpdate").forEach(b=>b.disabled=busy);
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
        const after=catalogItems();
        if(action!=="check"&&after.length) archiveRemoved(base,before,after);
        if(report) report(changes(before,after));
        reload();
      } catch(e) { say(e.message,true); }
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
  $("Fav").onclick=()=>{onlyFav=!onlyFav;page=0;$("Fav").setAttribute("aria-pressed",String(onlyFav));render();};
  $("Prev").onclick=()=>{if(page>0){page--;$("Grid").scrollTop=0;render();}};
  $("Next").onclick=()=>{page++;$("Grid").scrollTop=0;render();};
  $("DurationRange").oninput=()=>{$("Duration").value=$("DurationRange").value;};
  $("Duration").oninput=()=>{const v=Number(String($("Duration").value).replace(",","."));if(v>=0.1&&v<=60)$("DurationRange").value=String(Math.min(15,v));};
  $("Star").onclick=()=>{
    if(!selected)return;
    const k=selected.key;
    if(fav.has(k)) fav.delete(k); else fav.add(k);
    require("./core/store").writeMirror(prefs+"favorites","Assets-Favoriten.json",JSON.stringify([...fav]));
    detail(selected);render();
  };
  $("Size").oninput=()=>{
    root.style.setProperty("--thumb",$("Size").value+"px");
    remember(prefs+"size",$("Size").value);
  };
  $("Group").onchange=()=>{page=0;$("Grid").scrollTop=0;render();};
  $("Search").oninput=()=>{
    clearTimeout(searchTimer);
    searchTimer=setTimeout(()=>{page=0;$("Grid").scrollTop=0;render();},120);
  };
  $("Folder").onclick=()=>{
    try {
      const picked=require("./folder-picker").pickFolder("Deadlock Essentials auswählen",folder,true);
      if(!picked)return;
      folder=picked;
      remember(prefs+"folder",folder);
      $("Rows").textContent="";$("Info").textContent="";
      reload();
    } catch(e) { status(e.message,true); }
  };
  $("ItemsUpdate").onclick=()=>sync("items",status);
  $("Reload").onclick=reload;
  $("Check").onclick=()=>sync("check");
  $("All").onclick=()=>sync("all");
  $("Manage").onclick=()=>{
    const open=$("Packages").hidden;
    $("Library").hidden=open;$("Packages").hidden=!open;$("Insert").hidden=open||!selected;
    $("Manage").textContent=open?"Bibliothek":"Pakete";
    if(open) sync("check");
  };
  const liveScale=bindScale(root,"a","assetScale","V12",status,{durationMethod:"assetDuration"});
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
module.exports={init,readAssets,readArchive,visibleAssets,hiddenEvents};
