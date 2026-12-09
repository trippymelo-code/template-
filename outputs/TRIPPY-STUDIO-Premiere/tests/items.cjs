const {test}=require("node:test"),assert=require("node:assert/strict");
const model=require("../src/core/model"),{plan}=require("../src/core/timeline");
test("Altpreset, Rahmenfarbe und unabhängige Item-Position",()=>{
  const legacy=model.preset();for(const key of Object.keys(legacy))if(key.startsWith("item"))delete legacy[key];
  const s=model.validate(legacy);assert.equal(s.itemOn,false);
  Object.assign(s,{itemOn:true,itemColor:"#12ABEF",itemX:20,itemY:55,itemSize:50});
  const c={path:"C:/test.mp4",name:"Test",w:1920,h:1080,fps:30,start:0,end:1,channels:2};
  const layout=plan(s,c,null,null);
  assert.equal(layout.g.item.x,.2);assert.equal(layout.g.item.y,.55);assert.equal(layout.g.item.w,layout.g.W*.5);
  assert.deepEqual([...layout.assets.find(a=>a.c.name==="Item-Rahmen.tga").bytes.slice(18,22)],[239,171,18,255]);
  assert.throws(()=>model.validate({...s,itemLeft:99,itemRight:10}),/Item-Ausschnitt/);
});
test("Item-Skalierung vergrößert Ausschnitt und Rahmen am gleichen Mittelpunkt",()=>{
  const s={...model.preset(),itemOn:true};
  const source={path:"C:/test.mp4",name:"Test",w:1920,h:1080,fps:30,start:0,end:1,channels:2};
  const previous={...s};delete previous.itemScale;
  assert.equal(model.validate(previous).itemScale,100);
  const a=plan(s,source,null,null),b=plan({...s,itemScale:150},source,null,null);
  assert.deepEqual(b.g.item.rect,a.g.item.rect);
  assert.deepEqual([b.g.item.x,b.g.item.y],[a.g.item.x,a.g.item.y]);
  assert.equal(b.g.item.w,1.5*a.g.item.w);
  assert.equal(b.tracks[8].motion.scale,a.tracks[8].motion.scale*1.5);
  assert.deepEqual(a.g.game,b.g.game);assert.deepEqual(a.g.face,b.g.face);
});
