const assert=require('node:assert/strict');
const f=require('../api/friendbot.js'),h=require('../api/horizon.js');
const addr='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
async function head(handler,query,expected,calls){
 const methods=[];
 global.fetch=async (url,opts)=>{
   methods.push(opts.method||'GET');
   return new Response(null,{status:200});
 };
 const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},end(){this.ended=true}};
 await handler({method:'HEAD',query,headers:{}},res);
 assert.equal(res.code,expected);
 assert.equal(res.ended,true);
 assert.deepEqual(methods,calls);
 if(handler===f)assert.equal(res.headers.Allow,'GET');
}
(async()=>{
 await head(f,{addr},405,[]);
 await head(h,{path:'/ledgers'},200,['HEAD']);
 console.log('Both HEAD checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
