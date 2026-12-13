// 0.1.25: Mehrzeiliger Titel, Spurreihenfolge Facecam/Gameplay, Schriftschnitt, Outro, Einblend-Effekt.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const model=require("../src/core/model");
const art=require("../src/core/artwork");
const {plan,xml,hookStyle,videoTracks}=require("../src/core/timeline");
const {outroArt}=require("../src/core/outro");
const source={path:"C:\\Videos\\fixture.mp4",name:"fixture.mp4",w:1920,h:1080,fps:30,start:0,end:4,channels:2};
const alpha=a=>{let n=0;for(let i=21;i<a.bytes.length;i+=4)n+=a.bytes[i];return n;};
const pixel=(a,x,y)=>{const i=18+(y*a.w+x)*4;return [a.bytes[i+2],a.bytes[i+1],a.bytes[i],a.bytes[i+3]];};
test("Titeltext mit Zeilenumbruch: zwei Zeilen, höher und schmaler als eine Zeile",()=>{
  const s={...model.preset(),plate:false,stroke:0,shadow:false};
  const one=art.textArt(hookStyle({...s,text:"ERSTE ZEILE ZWEITE ZEILE"},1080));
  const two=art.textArt(hookStyle({...s,text:"ERSTE ZEILE\nZWEITE ZEILE"},1080));
  assert.ok(two.h>one.h*1.6,"zweite Zeile darunter");assert.ok(two.w<one.w*0.7,"Zeilen nebeneinander wären breiter");
  assert.equal(model.validate({...s,text:"A\r\nB"}).text,"A\nB");
  assert.throws(()=>model.validate({...s,text:"1\n2\n3\n4\n5\n6\n7"}),/6 Zeilen/);
  assert.throws(()=>model.validate({...s,handle:"A\nB"}),/Benutzername/);
});
test("Schriftschnitt: Halbfett liegt zwischen Normal und Black",()=>{
  const s={...model.preset(),plate:false,stroke:0,text:"WEIGHT"};
  const a=w=>alpha(art.textArt(hookStyle({...s,weight:w},1080)));
  assert.ok(a("Normal")<a("Halbfett")&&a("Halbfett")<a("Black"));
  assert.equal(art.cssFont({font:"Montserrat",weight:300,italic:true},40),'italic 300 40.00px "Montserrat", Arial, sans-serif');
});
test("Spuren: Facecam V2 und Items V4/V5 unter Gameplay V6, Outro auf V10 hinter dem Gameplay",()=>{
  const s={...model.preset(),fps:"30"};
  const p=plan(s,source,null,null);
  assert.equal(p.tracks[1].key,"Facecam");assert.equal(p.tracks[5].key,"Gameplay");
  assert.equal(p.tracks[7].key,"Hook");assert.deepEqual(p.tracks[7].anim,{type:"Plop",seconds:.35});
  assert.equal(p.tracks[6].anim,null,"Branding ohne Effekt");
  const o=p.tracks[9];assert.equal(o.key,"Outro");assert.equal(o.at,p.frames);assert.equal(o.frames,30);assert.equal(p.total,p.frames+30);
  assert.equal(o.motion.scale,1);
  for(const a of p.assets)a.c.path="C:\\out\\"+a.c.name;
  const x=xml("SHORT_X",p);
  assert.match(x,/<name>SHORT_X<\/name><duration>150<\/duration>/);
  assert.match(x,/<clipitem id="v10"><name>Outro<\/name>.*?<start>120<\/start><end>150<\/end>/);
  const off=plan({...s,outro:false,anim:"Aus"},source,null,null);
  assert.equal(off.tracks.length,8);assert.equal(off.tracks[7].anim,null);assert.equal(off.total,off.frames);
  assert.deepEqual(videoTracks({legacyCam:true,legacyTitles:true}),{hook:3,brand:4,game:1,face:2,faceBorder:6,items:7,itemBorder:8,outro:9});
});
test("Outro-Grafik: Spruch, Kanalname und drei Logos in ihren Farben",()=>{
  const a=outroArt(540,960,{line:"LIVE ALMOST EVERY DAY",name:"TRIPPYMELO",bg:"#000000",ink:"#FFFFFF",stroke:"#8C8C8C",font:"TRIPPY Standard",weight:900,
    logos:["YouTube","TikTok","Twitch"]});
  assert.equal(a.w,540);assert.equal(a.h,960);
  const colors=new Set();
  for(let y=0;y<a.h;y+=2)for(let x=0;x<a.w;x+=2){const [r,g,b]=pixel(a,x,y);colors.add(r+","+g+","+b);}
  assert.ok(colors.has("255,0,51"),"YouTube-Rot");assert.ok(colors.has("145,70,255"),"Twitch-Lila");
  assert.ok(colors.has("37,244,238")&&colors.has("254,44,85"),"TikTok-Türkis und -Rot");
  assert.equal(pixel(a,2,2).join(),"0,0,0,255","schwarz und deckend");
  assert.ok(colors.has("140,140,140"),"graue Kontur");
  const none=outroArt(540,960,{line:"",name:"TRIPPYMELO",bg:"#000000",ink:"#FFFFFF",stroke:"#8C8C8C",font:"TRIPPY Standard",weight:400,logos:[]});
  for(let y=0;y<none.h;y+=3)for(let x=0;x<none.w;x+=3)assert.notEqual(pixel(none,x,y).join(),"255,0,51,255");
});
test("0.1.26: Outro-Standard schwarz mit grauer Kontur und Mini-Pop",()=>{
  const s=model.preset();
  assert.equal(s.outroBg,"#000000");assert.equal(s.outroStroke,"#8C8C8C");assert.equal(s.outroAnim,"Mini-Pop");
  const p=plan({...s,fps:"30"},source,null,null);
  assert.deepEqual(p.tracks[9].anim,{type:"Mini-Pop",seconds:.3});
  assert.equal(plan({...s,fps:"30",outroAnim:"Aus"},source,null,null).tracks[9].anim,null);
  assert.ok(model.animations.includes("Mini-Pop"));
});
test("0.1.27: Enter ändert die Titelgröße nicht",()=>{
  const s={...model.preset(),size:140};
  const one=art.textBox(hookStyle({...s,text:"DAS IST EIN SEHR LANGER TITEL HIER"},1080));
  const two=art.textBox(hookStyle({...s,text:"DAS IST EIN SEHR\nLANGER TITEL HIER"},1080));
  // 0.1.28: Zu lange Zeilen werden umbrochen statt verkleinert; die Größe wirkt immer.
  assert.equal(one.px,140,"lange Zeile wird umbrochen, nicht verkleinert");assert.equal(two.px,140);
  assert.ok(one.lines.length>1);
  const small=art.textBox(hookStyle({...s,size:80,text:"DAS IST EIN SEHR LANGER TITEL HIER"},1080));
  assert.ok(one.h>small.h*1.5,"größere Schrift = größere Grafik, nicht nur größere Hinterlegung");
  assert.equal(art.textBox(hookStyle({...s,text:"KURZ\nZWEI"},1080)).px,140,"kurze Zeilen behalten die eingestellte Größe");
});
test("0.1.27: Outro-Größen und Konturfarben je Element",()=>{
  const base={line:"LIVE ALMOST EVERY DAY",name:"TRIPPYMELO",bg:"#000000",ink:"#FFFFFF",stroke:"#8C8C8C",font:"TRIPPY Standard",weight:900,logos:["YouTube","TikTok","Twitch"]};
  const count=(a,rgb)=>{let n=0;for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++)if(pixel(a,x,y).slice(0,3).join()===rgb)n++;return n;};
  const lit=a=>{let top=a.h,bottom=0;for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x+=2)if(pixel(a,x,y)[0]>40){top=Math.min(top,y);bottom=Math.max(bottom,y);}return bottom-top;};
  const plain=outroArt(540,960,base);
  const big=outroArt(540,960,{...base,lineSize:100,nameSize:200,logoSize:240});
  assert.ok(lit(big)>lit(plain)*1.2,"größer eingestellt = höher");
  const colored=outroArt(540,960,{...base,lineStroke:"#FF0000",stroke:"#00FF00",logoStroke:"#0000FF",lineStrokeWidth:6,nameStrokeWidth:10,logoBorder:12});
  assert.ok(count(colored,"255,0,0")>20,"Spruch-Kontur rot");assert.ok(count(colored,"0,255,0")>20,"Kanalname-Kontur grün");
  assert.ok(count(colored,"0,0,255")>20,"Logo-Rand blau");
  const none=outroArt(540,960,{...base,logoBorder:0,lineStrokeWidth:0,nameStrokeWidth:0});
  assert.equal(count(none,"140,140,140"),0,"ohne Kontur kein Grau");
  const s=model.preset();assert.equal(s.outroLineSize,54);assert.equal(s.outroLogoBorder,6);
  assert.throws(()=>model.validate({...s,outroLineSize:500}),/Spruch: Größe/);
});
test("0.1.28: Outro-Schrift, Branding mit einer Größe, TikTok aus dem Vektorpfad",()=>{
  const s={...model.preset(),fps:"30"};
  assert.equal(s.outroFont,"TRIPPY Standard");assert.equal(s.outroWeight,"Black");
  const {brandStyle}=require("../src/core/timeline");
  const a=brandStyle({...s,brandTextSize:20}),b=brandStyle({...s,brandTextSize:200});
  assert.deepEqual(a,b,"Branding-Schriftgröße wirkt nicht mehr, nur die Größe im Short");
  assert.equal(a.size,192);
  const art=outroArt(540,960,{line:"",name:"",bg:"#000000",ink:"#FFFFFF",stroke:"#8C8C8C",font:"TRIPPY Standard",weight:900,logos:["TikTok"]});
  const colors=new Set();for(let y=0;y<art.h;y++)for(let x=0;x<art.w;x++){const [r,g,b2]=pixel(art,x,y);colors.add(r+","+g+","+b2);}
  assert.ok(colors.has("255,255,255")&&colors.has("37,244,238")&&colors.has("254,44,85"),"Note weiß mit Türkis und Rot");
});
