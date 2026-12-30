'use strict';
const assert=require('node:assert/strict');
const horizon=require('../api/horizon.js'),friendbot=require('../api/friendbot.js');
const addr='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
const hash='a'.repeat(64),tx='/transactions/'+hash;
let checks=0, failures=0;
async function run(handler,query,payload,status,expected,cache=false){
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(j){this.data=j},send(s){this.data=JSON.parse(s)}};
  let called=false;
  global.fetch=async (_url,opts)=>{
    called=true;
    if(status===302&&opts.redirect!=="manual")return Response.json({hash,successful:true});
    return new Response(JSON.stringify(payload),{status});
  };
  await handler({headers:{},method:'GET',query},res);
  checks++;
  try{
    assert.equal(res.code,expected);
    assert.equal(res.headers['cache-control'].includes('s-maxage'),cache);
    if(expected===200)assert.deepEqual(res.data,payload);
    if(status===0)assert.equal(called,false);
  }catch(e){failures++; console.error(query.path||'Friendbot',payload,expected,res.code,e.message)}
}
(async()=>{
  for(const [path,body] of [['/',null],['/ledgers',[]],['/accounts/'+addr,{account_id:'other',balances:[]}],[tx,{hash:'b'.repeat(64),successful:true}],[tx+'/effects',{}],['/ledgers/12',{sequence:13}]]){
    await run(horizon,{path},body,200,502);
  }
  await run(horizon,{path:'/ledgers',cursor:'foo'},null,0,400);
  await run(horizon,{path:tx},{hash,successful:false},200,200,true);
  await run(horizon,{path:tx+'/effects',limit:'200'},{_embedded:{records:[]}},200,200,true);
  await run(horizon,{path:'/ledgers/12'},{sequence:12},200,200,true);
  await run(horizon,{path:'/ledgers',limit:'1',order:'desc'},{_embedded:{records:[{sequence:12}]}},200,200);
  await run(horizon,{path:'/accounts/'+addr},{account_id:addr,balances:[]},200,200);
  await run(horizon,{path:'/'},{network_passphrase:'Test SDF Network ; September 2015'},200,200);
  await run(horizon,{path:tx},{title:'not found'},404,404);
  for(const body of [null,{}, {hash:'wrong'}, {hash,successful:false}]){
    await run(friendbot,{addr},body,200,502);
    if(friendbot._addrHits.has(addr)){console.error('Malformed receipt blocks retries');friendbot._addrHits.clear();failures++}
  }
  await run(horizon,{path:tx},{},302,502);
  await run(friendbot,{addr},{},302,502);
  await run(friendbot,{addr},{hash,successful:true},200,200);
  await run(friendbot,{addr},null,0,429);
  console.log(checks+' proxy cases, '+failures+' failures');
  if(failures)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
