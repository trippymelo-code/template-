const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { execFileSync } = require("node:child_process");
const importer = path.resolve(__dirname,"../../07 Meme Library/import.cjs");

test("JSON-Import: nur Discord-CDN im Kanal, Zeitfenster, Duplikate und Papierkorb", {skip:!fs.existsSync(importer)}, t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(),"trippy-json-"));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const dir = path.join(home,"Downloads","DiscordExport","Community-memes Test");
  fs.mkdirSync(dir,{recursive:true});
  const channel="1245526502901284935";
  const cdn="https://cdn.discordapp.com/attachments/"+channel+"/123/";
  const data = {trippyImport:1,url:"https://discord.com/channels/1243977533133820045/"+channel,messages:[
    {id:"1",timestamp:new Date(),attachments:[cdn+"a.gif",cdn+"b.gif",cdn+"bad.exe",cdn.replace(channel,"12")+"c.gif","https://example.org/a.png"]},
    {id:"2",timestamp:new Date(0),attachments:[cdn+"old.png"]}
  ]};
  fs.writeFileSync(path.join(dir,"chat.json"),JSON.stringify(data));
  fs.copyFileSync(importer,path.join(home,"import.cjs"));
  const run = () => execFileSync(process.execPath,["-e",
    "require('os').homedir=()=>process.cwd();global.fetch=async u=>{require('fs').appendFileSync('requests',u.pathname+'\\n');return new Response('GIF89a',{headers:{'content-type':'image/gif'}})};require('./import.cjs')"
  ],{cwd:home});
  run();
  assert.equal(fs.readFileSync(path.join(home,"requests"),"utf8").trim().split("\n").length,2);
  const items = JSON.parse(fs.readFileSync(path.join(home,"Katalog.json")));
  assert.equal(items.length,1);
  assert.equal(items[0].sources[0].channel,"Community - memes");
  const file=path.join(home,items[0].file);
  fs.mkdirSync(path.join(home,"Papierkorb","Medien"),{recursive:true});
  fs.renameSync(file,path.join(home,"Papierkorb",items[0].file));
  run();
  assert.equal(fs.existsSync(file),false);
});

const exporter = path.resolve(__dirname,"../../trippy-exporter/content.js");
test("Brave: nur eine JSON ohne Chattext oder einzelne Downloads", {skip:!fs.existsSync(exporter)}, async () => {
  const script=fs.readFileSync(exporter,"utf8");
  const calls=[];
  const save = require("node:vm").runInNewContext("(function(){"+script.slice(script.indexOf("  const safe ="),script.indexOf("  function fallbackDownload"))+";return save;})()", {
    document:{title:"Discord"},location:{origin:"https://discord.com"},ui(){},
    chrome:{runtime:{sendMessage(msg,cb){calls.push(msg); cb({ok:true});}}}
  });
  await save([{id:"1",timestamp:"test",content:"privat",attachments:["https://cdn.discordapp.com/attachments/1/2/file.png"]}],
    {panelTarget:"/channels/1243977533133820045/1245526502901284935",attachments:true,formats:["html","json"]});
  assert.equal(calls.length,1);
  assert.ok(calls[0].filename.endsWith("/chat.json"));
  const body=JSON.parse(decodeURIComponent(calls[0].url.split(",")[1]));
  assert.equal(body.trippyImport,1);
  assert.equal(body.messages[0].content,undefined);
  assert.equal(body.messages[0].attachments.length,1);
});

test("Bildvergleich: neue Kodierung zusammenführen, geänderten Text behalten", {skip:process.platform!=="win32" || !fs.existsSync(importer)}, t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-images-"));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const inbox=path.join(home,"Eingang");
  fs.mkdirSync(inbox);
  fs.copyFileSync(importer,path.join(home,"import.cjs"));
  execFileSync("powershell.exe",["-NoProfile","-Command",`
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Drawing
    $b=[Drawing.Bitmap]::new(320,320)
    $g=[Drawing.Graphics]::FromImage($b)
    $g.Clear([Drawing.Color]::White)
    $g.FillRectangle([Drawing.Brushes]::Black,0,0,160,320)
    $b.Save("$pwd/image_1.png",[Drawing.Imaging.ImageFormat]::Png)
    $b.Save("$pwd/repost_2.jpg",[Drawing.Imaging.ImageFormat]::Jpeg)
    $g.DrawString('NEU',[Drawing.SystemFonts]::DefaultFont,[Drawing.Brushes]::Black,190,40)
    $b.Save("$pwd/image_3.png",[Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $b.Dispose()
  `],{cwd:inbox,windowsHide:true});
  for(let n=0;n<2;n++){
    execFileSync(process.execPath,["-e","require('os').homedir=()=>process.cwd();require('./import.cjs')"],{cwd:home});
    const items=JSON.parse(fs.readFileSync(path.join(home,"Katalog.json")));
    assert.deepEqual(items.map(i=>i.name).sort(),["image_1.png","image_3.png"]);
    assert.equal(fs.readdirSync(path.join(home,"Medien")).length,2);
  }
  assert.equal(fs.existsSync(path.join(home,".previews.json")),true);
});

test("Bildvergleich: Rot-Kontrast ohne Grün, Papierkorb-Schutz und --dedupe-images", {skip:process.platform!=="win32" || !fs.existsSync(importer)}, t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"trippy-dedupe-"));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const inbox=path.join(home,"Eingang");
  fs.mkdirSync(inbox);
  fs.copyFileSync(importer,path.join(home,"import.cjs"));
  execFileSync("powershell.exe",["-NoProfile","-Command",`
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Drawing
    $b=[Drawing.Bitmap]::new(240,240)
    $g=[Drawing.Graphics]::FromImage($b)
    $g.Clear([Drawing.Color]::FromArgb(255,0,0,0))
    $g.FillRectangle([Drawing.Brushes]::Red,0,0,120,240)
    $b.Save("$pwd/red_1.png",[Drawing.Imaging.ImageFormat]::Png)
    $b.Save("$pwd/red_2.jpg",[Drawing.Imaging.ImageFormat]::Jpeg)
    $g.Dispose()
    $b.Dispose()
  `],{cwd:inbox,windowsHide:true});
  const runImport = () => execFileSync(process.execPath,["-e","require('os').homedir=()=>process.cwd();require('./import.cjs')"],{cwd:home});
  runImport();
  let items=JSON.parse(fs.readFileSync(path.join(home,"Katalog.json")));
  assert.equal(items.length,1);
  assert.equal(fs.readdirSync(path.join(home,"Medien")).length,1);

  // Move original to Papierkorb and re-import re-encoded JPG: must stay trashed
  const origFile=path.join(home,items[0].file);
  fs.mkdirSync(path.join(home,"Papierkorb","Medien"),{recursive:true});
  fs.renameSync(origFile,path.join(home,"Papierkorb",items[0].file));
  fs.unlinkSync(path.join(inbox,"red_1.png"));
  runImport();
  assert.equal(fs.readdirSync(path.join(home,"Medien")).length,0);

  // Restore original and seed a pre-existing duplicate directly in Medien + Katalog for --dedupe-images
  fs.renameSync(path.join(home,"Papierkorb",items[0].file),origFile);
  const jpgSrc=path.join(inbox,"red_2.jpg");
  const dupSha=require("node:crypto").createHash("sha256").update(fs.readFileSync(jpgSrc)).digest("hex");
  const dupRel="Medien/"+dupSha+".jpg";
  fs.copyFileSync(jpgSrc,path.join(home,dupRel));
  items.push({
    sha256:dupSha,file:dupRel,type:"Bild",name:"red_2.jpg",
    sources:[{channel:"Community - memes",messageId:"99",timestamp:null}],
    tags:["Clutch"],favorite:true
  });
  fs.writeFileSync(path.join(home,"Katalog.json"),JSON.stringify(items,null,2));

  // Lock protection: refuse --dedupe-images while Import.pid points to a live process
  fs.writeFileSync(path.join(home,"Import.pid"),String(process.pid));
  assert.throws(()=>execFileSync(process.execPath,["./import.cjs","--dedupe-images"],{cwd:home,stdio:"pipe"}));
  fs.unlinkSync(path.join(home,"Import.pid"));

  const protectFile=path.join(home,"protect.json");
  fs.writeFileSync(protectFile,JSON.stringify({version:1,verified:true,source:"test",paths:[]}));
  const out=JSON.parse(execFileSync(process.execPath,["./import.cjs","--dedupe-images","--local-trash","--protect-file",protectFile],{cwd:home,encoding:"utf8"}));
  assert.equal(out.moved,1);
  assert.equal(out.matches.length,1);
  assert.equal(fs.readdirSync(path.join(home,"Medien")).length,1);
  assert.equal(fs.existsSync(path.join(home,"Papierkorb",dupRel)),true);
  const after=JSON.parse(fs.readFileSync(path.join(home,"Katalog.json")));
  assert.equal(after[0].favorite,true);
  assert.ok(after[0].tags.includes("Clutch"));
  assert.ok(after[0].sources.some(s=>s.messageId==="99"));
});
