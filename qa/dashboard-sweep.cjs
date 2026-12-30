'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
const fields=new Map();
function $(selector){
  if(!fields.has(selector))fields.set(selector,{
    style:{},validity:{valid:true},_value:'',
    set value(v){this._value=String(v)}, get value(){return this._value},
    get valueAsNumber(){return this.value===''?NaN:Number(this.value)},
    addEventListener(name,fn){this[name]=fn},scrollIntoView(){},
    setAttribute(name,v){this[name]=v},removeAttribute(name){delete this[name]},
    dispatchEvent(event){this[event.type]()}
  });
  return fields.get(selector);
}
$('#sim-price').value=.42;
$('#sim-budget').value=100;
$('#radar-rate-num').value=3;
const ctx={$,document:{querySelectorAll:()=>[]},Event,tick(){},toast(){}};
ctx.window=ctx;
vm.runInNewContext(html.slice(html.indexOf('/* ---------- dashboard simulator'),html.indexOf('$("#dash-lookup").addEventListener')),ctx);
const set=(selector,v)=>{$(selector).value=v;$(selector).input()};
assert.equal($('#sim-hf').textContent,'1.197');
assert.equal($('#sim-repay').textContent,'34.034');
set('#radar-rate-num',10);
assert.equal($('#radar-time').textContent,'≈1.7 days');
assert.equal($('#radar-trigger').textContent,'$0.439');
for(const v of ['','1e-20','0.00000001','1000001','-1']){
  set('#sim-budget',v);
  assert.equal($('#sim-budget')['aria-invalid'],'true');
  assert.equal($('#sim-rescue').disabled,true);
}
let fired=0;
for(let p=300;p<=650;p++){
  $('#sim-reset').click();
  set('#sim-price',p/1000);
  const hf=p*.855/300,eligible=hf>=1&&hf<1.25;
  assert.equal($('#sim-rescue').disabled,!eligible);
  assert.equal($('#sim-scale-max').textContent,hf>1.8?'1.8+':'1.8');
  for(const drop of [10,20,30]){
    assert.equal(Number($('#scen-price-'+drop).textContent.slice(1)),p*(100-drop)/100000);
  }
  if(!eligible)continue;
  fired++;
  const target=hf<1.15?1.45:1.35;
  const need=Number($('#sim-repay').textContent);
  assert.ok(Math.abs(need-(300-p*.855/target)*1.001)<1.0001e-7);
  set('#sim-budget',(need-1e-7).toFixed(7));
  assert.equal($('#sim-rescue').disabled,true);
  set('#sim-budget',need);
  assert.equal($('#sim-rescue').disabled,false);
  $('#sim-rescue').click();
  assert.equal($('#sim-budget').valueAsNumber,0);
  assert.equal(Number($('#sim-debt').textContent),Number((300-need).toFixed(7)));
  assert.ok($('#delta').innerHTML.includes('target '+target));
  assert.ok(ctx.simHF(p/1000)>=target);
  set('#radar-rate-num',5);
  assert.equal($('#delta').hidden,false);
  set('#sim-price',.42);
  assert.equal($('#delta').hidden,true);
}
console.log('351 dashboard slider positions passed, including '+fired+' rescue boundaries');
