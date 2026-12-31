const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),docs=fs.readFileSync('llms.txt','utf8');
let data;
const claims=require('../claims.json');
const {probe,currencyMatch}=new Function('REPORT','liveFetch',html.slice(html.indexOf('async function probe('),html.indexOf('function initHealth('))+';return {probe,currencyMatch}')(claims,async()=>data);
(async()=>{
  const rpc={jsonrpc:'2.0',id:1,result:{status:'healthy'}};
  for(const change of [{},{id:999},{jsonrpc:'1.0'},{error:null}]){
    data={ok:true,status:200,json:async()=>({...rpc,...change})};
    const result=await probe('RPC','rpc',{method:'POST',body:'{"id":1}'});
    assert.equal(result.state==='PASS',!Object.keys(change).length);
  }
  for(const [type,body,ok] of [['text/plain; charset=utf-8',docs,true],['text/html',docs,false],['text/plain','# LiqWard',false],['text/plain','<html>'+docs,false]]){
    data={ok:true,status:200,text:async()=>body,headers:{get:()=>type}};
    assert.equal((await probe('docs','/llms.txt')).state==='PASS',ok);
  }
  console.log('RPC correlation and documentation probes passed');
})();
const toml='[[CURRENCIES]]\ncode="USDC"\nissuer="test"';
assert(currencyMatch(toml,'test'));
for(const invalid of ['<html>USDC</html>',toml+'\ncode="USD"',toml.replace('test','different'),'code="USDC"'])assert(!currencyMatch(invalid,'test'));
const check=new Function('REPORT','liveFetch',html.slice(html.indexOf('async function probe('),html.indexOf('function initHealth('))+';return probe');
(async()=>{
 for(const changed of [{},{build:'other'},{claims:[{}]},{claims:[null]},{claims:[{...claims.claims[0],source:''}]}]){
   const verify=check(claims,async()=>({ok:true,status:200,json:async()=>({...claims,...changed})}));
   assert.equal((await verify('claims','/claims.json')).state==='PASS',!Object.keys(changed).length);
 }
 const nodes={},get=id=>nodes[id]??={value:'',addEventListener(k,f){this[k]=f}};
 let storageChange,blocked=false,saved='[]',reply;
 const args={window:{lwChecks:{address:()=>true,account:a=>!!a},addEventListener:(k,f)=>{storageChange=f}},
   document:{querySelectorAll:()=>[]},$:get,esc:String,note:(_,s)=>s,pill:String,
   localStorage:{getItem:()=>saved,setItem:(_,value)=>{if(blocked)throw Error();saved=value}},liveFetch:async()=>reply};
 const init=html.slice(html.indexOf('function validHead('),html.indexOf('function liveFetch('))+html.slice(html.indexOf('function healthSources('),html.indexOf('function init(){',html.indexOf('function initHealth(')));
 const [record,sources]=new Function(...Object.keys(args),init+';initHealth();initHealthHistory();return [recordHealthRun,healthSources()]')(...Object.values(args));
 const rows=sources.map(([name,url])=>({name,url,state:'PASS',detail:'ok',ms:3}));
 const stamp=n=>new Date(n*1000).toISOString();
 saved=JSON.stringify([{at:'not-a-timestamp',rows},{at:stamp(0),rows:rows.slice(1)}]);
 record(stamp(1),rows);assert.match(get('lw-uptime-history').innerHTML,/1 recorded/);
 saved='[]';storageChange({key:'liqward-health-history-v1',newValue:null});
 assert(get('lw-uptime-export').disabled);
 blocked=true;record(stamp(2),rows);assert.match(get('lw-uptime-history').innerHTML,/not saved/);
 saved=JSON.stringify([{at:stamp(3),rows}]);
 blocked=false;record(stamp(4),rows);
 assert.deepEqual(JSON.parse(saved).map(r=>r.at),[stamp(2),stamp(3),stamp(4)]);
 const click=async id=>{get(id).click();await new Promise(resolve=>setImmediate(resolve))};
 reply={status:404};await click('lw-main-btn');assert.match(get('lw-main-out').innerHTML,/not found/);
 reply={ok:true,json:async()=>({_embedded:{records:[{sequence:123,closed_at:'2020-01-01T00:00:00Z'}]}})};
 await click('lw-main-ledger');get('lw-main-addr').input();assert.match(get('lw-main-ledger-out').innerHTML,/Stale mainnet ledger 123/);
 reply={ok:true,json:async()=>({balances:[{asset_type:'liquidity_pool_shares',liquidity_pool_id:'pool-id',balance:'3'}]})};
 await click('lw-main-btn');assert.match(get('lw-main-out').innerHTML,/Liquidity pool shares \(pool-id\): 3/);
 console.log('Claims, issuer, uptime storage, stale ledger, mainnet 404 and pool-share checks passed');
})();
