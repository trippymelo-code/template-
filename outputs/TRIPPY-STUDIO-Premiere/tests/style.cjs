// 0.1.16: Textstil, Auto-Farbkorrektur, Stil-Presets und Lumetri-Werte im Plan.
const {test}=require("node:test"),assert=require("node:assert/strict");
const art=require("../src/core/artwork"),model=require("../src/core/model"),color=require("../src/core/color");
const {plan,hookStyle}=require("../src/core/timeline");
const source={path:"C:/test.mp4",name:"Test",w:1920,h:1080,fps:30,start:0,end:1,channels:2};
const px=(a,x,y)=>{const i=18+(y*a.w+x)*4;return [a.bytes[i+2],a.bytes[i+1],a.bytes[i],a.bytes[i+3]];};
const alpha=(a)=>{let n=0;for(let i=21;i<a.bytes.length;i+=4)n+=a.bytes[i];return n;};

test("15 Schriften plus Standard, alte Einstellungen bekommen Standardwerte",()=>{
  assert.equal(art.fonts.length,16);assert.equal(art.fonts[0],"TRIPPY Standard");
  const legacy=model.preset();for(const k of [...model.styleKeys.Textstil,...model.styleKeys.Farbkorrektur])if(!["size","ink","strokeColor","stroke","plate","plateColor"].includes(k))delete legacy[k];
  const s=model.validate(legacy);
  assert.equal(s.font,"TRIPPY Standard");assert.equal(s.weight,"Normal");assert.equal(s.lcOn,false);assert.equal(s.lcSaturation,100);
  // 0.1.25: Jede installierte Schrift ist erlaubt, Steuerzeichen nicht.
  assert.equal(model.validate({...s,font:"Comic Sans MS"}).font,"Comic Sans MS");
  assert.throws(()=>model.validate({...s,font:"Comic\nSans"}),/Schriftart/);
  // Alte Einstellungen mit „Fett“ werden zu Schriftschnitt Black.
  assert.equal(model.validate({...legacy,bold:true}).weight,"Black");assert.equal(model.validate({...legacy,bold:true}).bold,undefined);
});
test("Fett, Großbuchstaben, Zeichenabstand und Schatten verändern die Grafik",()=>{
  const s={...model.preset(),plate:false,stroke:0};
  const base=art.textArt(hookStyle(s,1080));
  const bold=art.textArt(hookStyle({...s,weight:"Black"},1080));
  assert.ok(alpha(bold)>alpha(base)*1.1,"fett deckt mehr Fläche");
  const wide=art.textArt(hookStyle({...s,spacing:20},1080));assert.ok(wide.w>base.w);
  assert.equal(hookStyle({...s,upper:true,text:"abc"},1080).upper,true);
  assert.equal(art.textBox(hookStyle({...s,upper:true,text:"abc"},1080)).w,art.textBox(hookStyle({...s,text:"ABC"},1080)).w);
  const shadow=art.textArt(hookStyle({...s,shadow:true,shadowColor:"#FF0000",shadowX:10,shadowY:10,shadowBlur:0,shadowOpacity:100},1080));
  assert.ok(shadow.w>base.w&&shadow.h>base.h);
  let red=0;for(let y=0;y<shadow.h;y++)for(let x=0;x<shadow.w;x++){const [r,g,b,a]=px(shadow,x,y);if(a>200&&r>200&&g<40&&b<40)red++;}
  assert.ok(red>50,"roter Schatten sichtbar");
});
test("Abgerundete Hinterlegung lässt die Ecken frei",()=>{
  const s={...model.preset(),plate:true,plateRadius:0};
  const square=art.textArt(hookStyle(s,1080)),round=art.textArt(hookStyle({...s,plateRadius:40},1080));
  assert.equal(px(square,0,0)[3],255);assert.equal(px(round,0,0)[3],0);
  assert.equal(px(round,Math.floor(round.w/2),2)[3],255);
});
test("Auto-Korrektur hellt dunkle, blaustichige Bilder auf und wärmt sie",()=>{
  const dark=new Uint8ClampedArray(4*1000);for(let i=0;i<1000;i++)dark.set([20+i%40,30+i%40,70+i%60,255],i*4);
  const v=color.autoLook(color.analyze([dark]));
  assert.ok(v.lcExposure>0.5);assert.ok(v.lcTemperature>0);assert.ok(v.lcContrast>0);
  assert.deepEqual(Object.keys(v).sort(),[...color.keys].sort());
  const s=model.validate({...model.preset(),...v,lcOn:true});assert.equal(s.lcExposure,v.lcExposure);
  for(const look of Object.values(color.looks))model.validate({...model.preset(),...look});
});
test("Lumetri nur auf Gameplay-Spuren, Ziel einstellbar",()=>{
  const s={...model.preset(),lcOn:true,lcContrast:20,itemOn:true};
  const p=plan(s,source,null,null),by=k=>p.tracks.find(l=>l&&l.key===k);
  assert.equal(by("Gameplay").lumetri.contrast,20);assert.equal(by("Items").lumetri.contrast,20);assert.equal(by("Hintergrund").lumetri.contrast,20);
  assert.equal(by("Facecam").lumetri,undefined);assert.equal(by("Hook").lumetri,undefined);
  const only=plan({...s,lcTarget:"Nur Gameplay"},source,null,null);assert.equal(only.tracks[0].lumetri,undefined);
  const all=plan({...s,lcTarget:"Alles inkl. Facecam"},source,null,null);assert.equal(all.tracks[5].lumetri.contrast,20);assert.equal(all.tracks[1].lumetri.contrast,20);
  assert.equal(plan({...s,lcOn:false},source,null,null).tracks[1].lumetri,undefined);
});
test("Stil-Presets: Standard wird beim Zurücksetzen angewendet",()=>{
  const memory=new Map();global.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v))};
  const store=require("../src/core/store");
  const db=store.read();
  db.styles.Textstil.push({name:"Fett",values:store.pickStyle("Textstil",{bold:true,font:"Impact",size:100})});
  db.defaults.Textstil="Fett";store.persist(db);
  const again=store.read();assert.equal(again.styles.Textstil[0].values.font,"Impact");
  const fresh=store.withDefaults(again,model.preset());assert.equal(fresh.weight,"Black");assert.equal(fresh.size,100);assert.equal(fresh.layout,"Classic");
  again.styles.Textstil.length=0;store.persist(again);assert.equal(store.read().defaults.Textstil,undefined);
  delete global.localStorage;
});
test("0.1.24: Schatten liegt auf dem Text, auch mit Hinterlegung",()=>{
  const {textArt}=require("../src/core/artwork");
  const base={text:"HI",size:80,ink:"#FFFFFF",outline:"#000000",stroke:4,plate:"#FF0000",maxWidth:800};
  const plain=textArt(base),shaded=textArt({...base,shadow:{color:"#000000",x:10,y:10,blur:4,opacity:1}});
  // Mit Schatten wird die Grafik größer; Pixel auf der roten Fläche müssen teils abgedunkelt sein.
  let darker=0;
  for(let i=18;i<shaded.bytes.length;i+=4){const r=shaded.bytes[i+2],g=shaded.bytes[i+1],a=shaded.bytes[i+3];if(a===255&&r>20&&r<200&&g<20)darker++;}
  assert.ok(darker>50,"Schatten auf der Hinterlegung sichtbar ("+darker+")");
  assert.ok(plain.w<shaded.w);
});
test("0.1.24: Kontur ist rund statt eckig",()=>{
  const {strokeMask}=require("../src/core/artwork");
  const w=41,h=41,mask=new Uint8Array(w*h);mask[20*w+20]=255;
  const e=strokeMask(mask,w,h,10);
  assert.equal(e[20*w+30],1,"Abstand 10 gerade noch Kontur");
  assert.equal(e[28*w+28],0,"Diagonale 11,3 außerhalb");
  assert.ok(e[27*w+27]>0,"Diagonale 9,9 innerhalb");
});
