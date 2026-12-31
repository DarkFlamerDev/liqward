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
  const closed_at='2026-12-31T00:00:00Z',ledger={sequence:12,closed_at};
  const native={asset_type:'native',balance:'10.0000000',buying_liabilities:'0',selling_liabilities:'0'};
  const account={account_id:addr,sequence:'123',balances:[native]};
  for(const [path,body] of [
    ['/',{network_passphrase:'Public Global Stellar Network ; September 2015'}],
    ['/ledgers/12',{sequence:12,closed_at:'2026-02-30T00:00:00Z'}],
    [tx,{hash,successful:true,ledger:0,created_at:closed_at}],
    [tx,{hash,successful:true,ledger:1,created_at:'invalid'}],
    ['/accounts/'+addr,{...account,sequence:'-1'}],
    ['/accounts/'+addr,{...account,balances:[{...native,selling_liabilities:'11'}]}],
    ['/accounts/'+addr,{...account,balances:[]}]
  ])await run(horizon,{path},body,200,502);
  for(const sequence of [12,13])await run(horizon,{path:'/ledgers',order:'desc'},{_embedded:{records:[ledger,{sequence,closed_at}]}},200,502);
  await run(horizon,{path:tx},{hash,successful:false,ledger:12,created_at:closed_at},200,200,true);
  await run(horizon,{path:tx+'/effects',limit:'200'},{_embedded:{records:[]}},200,200,true);
  await run(horizon,{path:'/ledgers/12'},ledger,200,200,true);
  await run(horizon,{path:'/ledgers',limit:'1',order:'desc'},{_embedded:{records:[ledger]}},200,200);
  await run(horizon,{path:'/accounts/'+addr},account,200,200);
  await run(horizon,{path:'/'},{network_passphrase:'Test SDF Network ; September 2015'},200,200);
  await run(horizon,{path:tx},{title:'not found'},404,404);
  for(const body of [null,{}, {hash}, {hash:'wrong'}, {hash,successful:false}]){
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
