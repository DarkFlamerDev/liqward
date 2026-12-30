const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
let calls=0;
const ctx={document:{createElement(){return {}},head:{appendChild(sc){
  if(++calls===1)throw Error('blocked');
  queueMicrotask(()=>sc.onload());
}}},setTimeout,clearTimeout};
require('node:vm').runInNewContext(html.slice(html.indexOf('var loadScriptCache='),html.indexOf('function ensureSdk()')),ctx);
(async()=>{
  let ready=false;
  const load=()=>ctx.loadScriptOnce('test',()=>ready);
  await assert.rejects(load(),/blocked/);
  const next=load();
  assert.equal(next,load());
  ready=true;
  assert.equal(await next,true);
  assert.equal(calls,2);
  console.log('Script retry and in-flight sharing passed');
})().catch(e=>{console.error(e);process.exitCode=1});
