import test from "node:test";
import assert from "node:assert/strict";
import {defaultSaaS,saasCampaign} from "../server/dist/saas.js";
import {demoStage} from "../server/dist/saasStage.js";
import {screenStates} from "../server/dist/routes/saasScan.js";

const make=()=>({...defaultSaaS(),screens:[{id:"local-only",recording:1,tick:45}]});
test("the default is one base and ten independent openings with a shared demo and CTA",()=>{
  const {plans,screens}=saasCampaign(make(),"","Show the product");
  assert.equal(plans.length,11);
  assert.equal(plans[0].variant,"Base");
  assert.equal(new Set(plans.map(p=>p.hook)).size,11);
  for(const key of ["baseOutput","body","endCard"])assert.equal(new Set(plans.map(p=>p[key])).size,1);
  assert.equal(plans[10].output,"exports/output-011.mp4");
  assert.equal(screens[0].seconds,.75);
  assert.ok(!JSON.stringify(screens).includes("local-only"));
});
test("feature groups use separate locks and sequential filenames, even without extra hooks",()=>{
  const {plans}=saasCampaign({...make(),hooks:1},"\nFirst\n\nSecond\n","About");
  assert.equal(plans.length,4);
  assert.equal(plans[2].feature,"Second");
  assert.notEqual(plans[0].body,plans[2].body);
  assert.equal(plans[2].output,plans[3].baseOutput);
  assert.equal(saasCampaign({...make(),hooks:0},"First\nSecond","").plans.length,2);
  assert.equal(saasCampaign({...make(),hooks:99},"","One").plans.length,100);
});
test("empty, oversized or untrusted settings fail before production",()=>{
  assert.throws(()=>saasCampaign(make(),""," "));
  for(const fields of [{hooks:50},{hooks:1.5},{hooks:-1},{seconds:0},{style:"fake"},{screens:[]},
    {screens:[{id:"x"},{id:"x"}]},{screens:[{id:"x",tick:-1}]},{screens:[{id:"x",focus:{x:-1,y:1}}]}]){
    assert.throws(()=>saasCampaign({...make(),...fields},"First\nSecond",""));
  }
});
test("the detector selects distinct states, rejects flashes, and suggests camera focus",()=>{
  const scan=screenStates(),a=Buffer.alloc(96*54,240),b=Buffer.from(a);
  for(let i=18;i<30;i++)b.fill(0,96*i+24,96*i+36);
  for(const [image,count] of [[a,60],[Buffer.alloc(a.length,30),2],[b,60],[a,60]]){
    for(let i=0;i<count;i++)scan.feed(image);
  }
  const result=scan.result();
  assert.equal(result.frames,182);assert.equal(result.fps,60);assert.deepEqual(result.ticks,[36,98]);
  assert.equal(result.focus[0],null);assert.ok(Math.abs(result.focus[1].x-30/96)<.001);
  assert.throws(()=>screenStates().result());
});
test("continuous motion and long walkthroughs produce bounded, ordered picks",()=>{
  const scroll=screenStates(),many=screenStates();
  for(let i=0;i<90;i++)scroll.feed(Buffer.alloc(96*54,i*2));
  for(let i=0;i<80;i++)for(let j=0;j<10;j++)many.feed(Buffer.alloc(96*54,i*3));
  assert.equal(scroll.result().ticks.length,6);
  const {ticks}=many.result();assert.equal(ticks.length,12);
  assert.ok(ticks[0]<100&&ticks[11]>690&&ticks.every((n,i)=>!i||n>ticks[i-1]));
});
test("the editable demo uses local numbered images and validated framing only",()=>{
  const stage=demoStage([{id:"secret",focus:{x:.2,y:.9}}],"9:16",20,"</style><script>secret");
  assert.match(stage,/inputs\/screen-001.png/);
  assert.ok(!stage.includes("secret"));
  assert.throws(()=>demoStage([{}],"bad",20,"#000000"));
  assert.throws(()=>demoStage([{}],"4:5",15,"#000000",["https://example.invalid/"]));
});
