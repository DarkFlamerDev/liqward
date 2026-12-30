const assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('fs').readFileSync('index.html','utf8');
let time=0,requests=0,existing=false;
const context={FRIENDBOT:'f',HORIZON:'h',performance,Date:{now:()=>time},cacheStats:{requests:0},inflight:{},window:{__lwNet:'testnet'},$:()=>({value:'A'}),normalizeAddr:a=>a,validAccountData:()=>true,recordLatency(){},breakerNote(){},logEvent(){},
 boundedJsonRead:async(url,o,ms,cb)=>{
   if(url.startsWith('f'))requests++;
   const status=url.startsWith('f')?429:existing?200:404;
   return cb({status,ok:status===200,json:async()=>({})});
 }};
vm.runInNewContext(src.slice(src.indexOf('async function requestNewFunding'),src.indexOf('function netErrHtml')),context);
(async()=>{
 const fund=()=>context.requestNewFunding('A');
 assert.equal((await fund()).status,429);
 assert.equal(context.fundingWait('f?addr=A'),60);
 time=59000;
 await fund();
 assert.equal(requests,1);
 time=60001;
 await fund();
 assert.equal(requests,2);
 existing=true;
 assert.equal((await fund()).status,409);
 assert.equal(requests,2);
 console.log('Funding cooldown, retry and funded-account checks passed');
})();
