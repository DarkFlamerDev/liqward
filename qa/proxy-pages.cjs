const assert=require('node:assert/strict');
const horizon=require('../api/horizon.js'),friendbot=require('../api/friendbot.js');
const addr='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
const effects='/transactions/'+'a'.repeat(64)+'/effects';
let failures=0,checks=0;
async function test(handler,query,records,status,expected){
 let calls=0;
 global.fetch=async()=>{calls++;return Response.json({_embedded:{records}},{status,headers:{'Retry-After':'30'}})};
 const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},send(){},json(){}};
 await handler({headers:{},method:'GET',query},res);
 checks++;
 try {
  assert.equal(res.code,expected);
  if(expected!==200)assert.equal(res.headers['cache-control'],'no-store');
  if(status===429){assert.equal(calls,1);assert.equal(res.headers['retry-after'],'30')}
 }catch(e){failures++;console.error(query.path||'fund',records,e.message)}
}
(async()=>{
 for(const records of [[null],[{}],[{sequence:-1}],[{sequence:1.1}],[{sequence:1},{sequence:2}]])
  await test(horizon,{path:'/ledgers',limit:'1'},records,200,502);
 await test(horizon,{path:effects},[null],200,502);
 await test(horizon,{path:effects},[{sequence:12}],200,502);
 await test(horizon,{path:effects},[{type:'account_created'}],200,200);
 await test(horizon,{path:'/ledgers'},[],429,429);
 await test(friendbot,{addr},[],429,429);
 console.log(checks+' page and backoff cases, '+failures+' failed');
 if(failures)process.exitCode=1;
})();
