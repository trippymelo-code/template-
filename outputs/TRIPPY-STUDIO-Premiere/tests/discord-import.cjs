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

const exporter = path.resolve(__dirname,"../../discord-exporter/content.js");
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
