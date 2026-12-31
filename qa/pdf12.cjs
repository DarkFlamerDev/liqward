const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
for(const name of ['stellar-sdk','freighter-api']){
 const path='vendor/'+name+'.min.js';
 const hash=require('node:crypto').createHash('sha384').update(fs.readFileSync(path)).digest('base64');
 assert.ok(html.includes('loadScriptOnce("/'+path+'",test,"sha384-'+hash+'"'));
}
assert.equal(require('../manifest.json').icons.length,2);
assert.equal(fs.readFileSync('sitemap.xml','utf8').match(/<loc>/g).length,13);
const handler=require('../api/soroban');
(async()=>{
 const body={jsonrpc:'2.0',id:1,method:'sendTransaction',params:{transaction:'sample'}};
 const request={body,headers:{'content-type':'application/json'},method:'POST'};
 const res={setHeader(){},status(s){this.code=s;return this},json(data){this.data=data}};
 let calls=0;
 global.fetch=async()=>{calls++;return Response.json({jsonrpc:'2.0',id:1,result:{latestLedger:1,transactionData:'AAAA',minResourceFee:'10',results:[{xdr:'AAAA'}]}})};
 await handler(request,res);assert.equal(res.code,400);assert.equal(calls,0);
 body.method='simulateTransaction';await handler(request,res);assert.equal(res.code,200);assert.equal(calls,1);
 global.fetch=async()=>{throw Error('offline')};await handler(request,res);assert.equal(res.code,502);
 const log=[];
 class Server{
  constructor(url){this.proxy=url.endsWith('/api/soroban')}
  getAccount(){log.push(this.proxy);return Promise.resolve({})}
  async simulateTransaction(){log.push(this.proxy);if(this.proxy)throw Error('offline');return {latestLedger:1,error:'contract refusal'}}
 }
 const ctx={location:new URL('https://example.org'),window:{StellarSdk:{rpc:{Server}}},ensureSdk:async()=>true,OWNER:'test',srWithTimeout:p=>p};
 vm.runInNewContext(html.slice(html.indexOf('async function rpcCtx('),html.indexOf('/* ================= C.')),ctx);
 const {rpc}=await ctx.rpcCtx(true);
 assert.equal((await rpc.simulateTransaction({})).error,'contract refusal');
 assert.deepEqual(log,[true,true,false]);
 console.log('Pinned assets, manifest, sitemap, proxy restrictions and fallback passed');
})().catch(e=>{console.error(e);process.exitCode=1});
