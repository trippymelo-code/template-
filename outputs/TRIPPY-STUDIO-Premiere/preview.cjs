// Standalone visual test of the built panel. No CEP, filesystem or Premiere access.
const fs=require("node:fs"),path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"panel",name),"utf8");
const out=path.resolve(process.argv[2] || path.join(__dirname,"Fokus-Vorschau.html"));
const demo={version:1,last:{...require("./src/core/model").preset(),itemOn:true,title:true,text:"1 HP & ein Traum"},entries:[],profiles:[]};
const html=read("index.html")
 .replace('src="trippy-logo.png"',()=> 'src="data:image/png;base64,'+fs.readFileSync(path.join(__dirname,"panel","trippy-logo.png")).toString("base64")+'"')
 .replace(/<link rel="stylesheet" href="(.+?\.css)" \/>/g,(_,name)=>"<style>"+read(name)+"</style>")
 .replace(/Fokus · \d+\.\d+\.\d+/,"Fokus · Offline-Vorschau")
 .replace('<script src="panel.js"></script>',()=>`
 <style>
 #status::before{content:"DEMO  ·  ";color:var(--accent);font-weight:700}
 #sSync,#mSync,#sPath,#mPath,#aPath{display:none}
 #demoResult{background:#1b1c22;color:white;border:1px solid #494950;border-radius:12px;padding:20px;text-align:center;max-width:90vw}
 #demoResult::backdrop{background:#0009}
 #demoResult .sample{position:relative;width:117px;overflow:hidden;margin:12px auto;background:#111217}
 #demoResult button{margin-top:14px;background:var(--accent);color:#171719;font-weight:600}
 </style>
 <dialog id="demoResult"><h2>Short-Vorschau</h2><div class="sample"></div>
 <small>Simulation · Keine Änderung in Premiere</small>
 <form method="dialog"><button>Zurück zum Bearbeiten</button></form></dialog>
 <noscript>Für die interaktive Vorschau die HTML-Datei in Brave öffnen und JavaScript aktivieren.</noscript>
 <script>
 (${require("./preview-host").toString()})(${JSON.stringify(demo)},function(localStorage){
 ${read("panel.js").replaceAll("globalThis.localStorage","localStorage").replace(/<\/script/gi,"<\\/script")}
 });
 </script>`);
fs.writeFileSync(out,html);
console.log(out);
