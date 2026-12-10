const { unzipSync, zipSync, gunzipSync, gzipSync } = require("./vendor/fflate");
const { nativeRequire, disk, path } = require("./bridge");
const { textBox, weightOf } = require("./core/artwork");
const Buffer = nativeRequire("buffer").Buffer;
const crypto = nativeRequire("crypto");

function nativeTextBitmap(layer, render, ...args) {
  if (layer !== "hook" && layer !== "brand") return render(...args);
  const style = args[0];
  const box = textBox(style);
  // 0.1.20: Bild-Fassung als Ersatz, falls Premiere die Textvorlage nicht korrekt einsetzt.
  let fallback = null;
  try { fallback = render(...args); } catch (e) { fallback = null; }
  return {...box, textStyle:{...style,size:box.px}, fallbackBytes: fallback && fallback.w === box.w && fallback.h === box.h ? fallback.bytes : null};
}
function color(hex) { return parseInt(hex.slice(1),16); }
function nativeValues(style) {
  const fonts = {"TRIPPY Standard":"Roboto-Bold", "Arial Black":"Arial-Black", "The Bold Font":"THEBOLDFONT-FREEVERSION"};
  const shadow=style.shadow, weight=weightOf(style);
  // 0.1.25: Passenden Schriftschnitt über den PostScript-Namen wählen; nur ohne echten Schnitt künstlich fett/kursiv.
  let face=null;
  try { face=require("./fonts").closestFace(style.font, weight, style.italic); } catch (e) { face=null; }
  const real=face && Math.abs(face.weight-weight)<=100 && face.ps;
  return {
    sheet:{
      // Premiere trennt Zeilen in Textebenen mit \r.
      mText:(style.upper ? style.text.toUpperCase() : style.text).replace(/\r?\n/g,"\r"),
      mFontName:real ? face.ps : fonts[style.font] || style.font, mFontSize:style.size,
      mFauxBold:!real && weight>=700, mFauxItalic:!!style.italic && !(real && face.italic),
      mFillColor:color(style.ink), mStrokeVisible:style.stroke>0,
      mStrokeColor:color(style.outline), mStrokeWidth:style.stroke,
      mTracking:Math.round(1000*style.spacing/style.size)
    },
    paragraph:{
      mShadowVisible:!!shadow, mShadowColor:shadow?color(shadow.color):0,
      mShadowOpacity:shadow?100*shadow.opacity:0, mShadowBlur:shadow?.blur || 0,
      mShadowOffset:shadow?Math.hypot(shadow.x,shadow.y):0,
      mShadowAngle:shadow?(180*Math.atan2(shadow.y,shadow.x)/Math.PI+90)%360:135,
      mBackFillVisible:!!style.plate, mBackFillColor:style.plate?color(style.plate):0,
      mBackFillOpacity:100, mBackFillSize:style.size*0.18, mBackFillRoundness:style.radius
    }
  };
}
function uuid(){return crypto.randomUUID ? crypto.randomUUID() : [4,2,2,2,6].map(n=>crypto.randomBytes(n).toString("hex")).join("-");}
function writeTitle(template,filename,style,W,H) {
  const files=unzipSync(new Uint8Array(disk.readFileSync(template)));
  const definition=JSON.parse(Buffer.from(files["definition.json"]).toString());
  if(definition.authorApp!=="ppro")throw Error("Basic Title ist keine Premiere-Textvorlage.");
  const text=nativeValues(style), name=path.basename(filename,".mogrt");
  definition.capsuleID=uuid();
  definition.capsuleName=name;
  for(const entry of definition.capsuleNameLocalized.strDB)entry.str=name;
  for(const control of definition.clientControls.filter(c=>c.type===6))
    for(const entry of control.value.strDB)entry.str=text.sheet.mText;
  for(const locale of Object.keys(definition.usedFontsLocalized)) definition.usedFontsLocalized[locale]=[text.sheet.mFontName];
  files["definition.json"]=Buffer.from(JSON.stringify(definition));
  // Premiere's own Basic Title contains a zipped, gzip-compressed Premiere project.
  // Its Source Text keyframe stores an eight-byte length header and UTF-16LE JSON.
  const archive=unzipSync(files["project.prgraphic"]);
  const project=Object.keys(archive).find(n=>n.endsWith(".prproj"));
  let xml=Buffer.from(gunzipSync(archive[project])).toString();
  const pattern=/(<StartKeyframeValue Encoding="base64" BinaryHash=")([^"]+)(">)([^<]+)(<\/StartKeyframeValue>)/;
  if(!pattern.test(xml))throw Error("Format der Premiere-Textvorlage wird nicht unterstützt.");
  xml=xml.replace(pattern,(_,start,hash,end,b64,close)=>{
    const original=Buffer.from(b64,"base64"), doc=JSON.parse(original.subarray(8).toString("utf16le"));
    const paragraph=doc.mTextParam, sheet=paragraph.mStyleSheet;
    for(const [key,value] of Object.entries(text.sheet)){
      if(key==="mText")sheet.mText=value;
      else sheet[key]={mParamValues:[[0,value]]};
    }
    Object.assign(paragraph,text.paragraph);
    const data=Buffer.from(JSON.stringify(doc),"utf16le"),header=Buffer.alloc(8);
    header.writeUInt32LE(data.length);
    const bytes=Buffer.concat([header,data]);
    return start+uuid().slice(0,-8)+(bytes.length+12).toString(16).padStart(8,"0")+end+bytes.toString("base64")+close;
  }).replace(/<FrameRect>0,0,1920,1080<\/FrameRect>/g,"<FrameRect>0,0,"+W+","+H+"</FrameRect>")
    .replace("0.5,0.52731481194496155","0.5,"+(0.5+0.3*style.size/H));
  archive[project]=gzipSync(Buffer.from(xml));
  const personalized=zipSync(archive);
  for(const file of Object.keys(files))if(file.endsWith(".prgraphic"))files[file]=personalized;
  disk.writeFileSync(filename,zipSync(files,{level:0}));
}
module.exports={writeTitle,nativeTextBitmap,nativeValues};
