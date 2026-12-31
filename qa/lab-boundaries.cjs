const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
const elements = {};
function get(id){
  id=id.replace(/^#/,'');
  return elements[id] ||= {validity:{valid:true},addEventListener(type,fn){this[type]=fn;}};
}
const ctx = {$:get,document:{getElementById:get},esc:String,hfFmt:String};
function load(start,end){
  const first=html.indexOf(start), last=html.indexOf(end,first);
  assert.ok(first>=0 && last>first,start);
  require('node:vm').runInNewContext(html.slice(first,last),ctx);
}
load('function fmtStroops(', 'async function rpcCtx');
load('function bufferedRepay(', 'function simRepayStroops(');
load('/*ENV-CORE-START*/','["env-coll","env-debt"');
load('function num(id)','/* ---------- lookalike');
load('function renderKeeper()', '$("#kp-reset")');
for(let h=1000;h<1250;h++){
  const target=h<1150?14500n:13500n;
  for(const d of [1n,300000000n,3000000000n,1371234567n]){
    const expected=ctx.envRepayAtHfEdge(d,BigInt(h)*10n,target);
    assert.equal(ctx.reserveNeeded(Number(d)/1e7,h/1000,Number(target)/1e4),Number(expected)/1e7);
  }
}
function populate(prefix,values){
  for(const [key,value] of Object.entries(values))get(prefix+key).value=String(value);
}
populate('kp-',{trigger:1.25,target:1.35,hf:0.999,reserve:500});
for(const value of ['0.001','0.990','0.999']){
 get('kp-hf').value=value;
 assert.equal(ctx.renderKeeper(),false);
 assert.match(get('kp-result').innerHTML,/Liquidation zone/);
 assert.doesNotMatch(get('kp-result').innerHTML,/minimum repay/i);
}
for(const [value,expected] of [['1.000','1.45'],['1.149','1.45'],['1.150','1.35'],['1.249','1.35'],['1.250','No fire']]){
 get('kp-hf').value=value;
 assert.equal(ctx.renderKeeper(),true);
 assert.ok(get('kp-result').innerHTML.includes(expected));
}
populate('kp-',{trigger:1.25,target:1.35,hf:1.2,reserve:'33.3666667'});
assert.equal(ctx.renderKeeper(),false);
get('kp-reserve').value='33.3666668';
assert.equal(ctx.renderKeeper(),true);
populate('env-',{coll:100,debt:30,reserve:1,price:0.42});
ctx.renderEnvelope();
assert.match(get('env-now').innerHTML,/Reserve too low/);
assert.doesNotMatch(get('env-now').innerHTML,/rescue callable/);
get('env-reserve').value='3.4034';
ctx.renderEnvelope();
assert.match(get('env-now').innerHTML,/reduced bounty/);
ctx.initEval();
for(const field of ['ev-hf','ab-hf','bond-debt','look-input','signer-input','xdr-input']){
  const out=get('lw-'+field.split('-')[0]+'-out');
  get('lw-'+field).input();
  assert.equal(out.textContent,'Ready to check.');
  out.textContent='PASS';
  get('lw-'+field).input();
  assert.match(out.textContent,/Input changed/);
}
console.log('Lab passed 1,000 repayment comparisons, Keeper boundaries, reserve messages and six edit resets');
