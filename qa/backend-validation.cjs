const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const rpc=require('../api/soroban'),fund=require('../api/friendbot');
const html=fs.readFileSync('index.html','utf8'),js=fs.readFileSync('profile/profile.js','utf8');
const cut=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const ctx={atob,btoa,lwChecks:{address:a=>a.trim()==='addr'},colors:[]};
vm.createContext(ctx);
vm.runInContext(cut(js,'const b64=','async function derive')+cut(js,'function validRecovery','function save(')+
 cut(js,'function decodeProfile','function damaged')+cut(js,'function trustline(','function watchBalance(')+
 cut(html,'function toStroops(','function capacityDescription(')+cut(html,'function srBountyHeadroom','function srSyncButtons')+
 cut(html,'function srRescueEvent','(function srInit'),Object.assign(ctx,{TextDecoder}));
const box={iv:'A'.repeat(16),wrapped:'A'.repeat(64)};
assert.ok(ctx.validRecovery(box));
for(const bad of [null,{}, {...box,version:2},{...box,iv:'?'},{...box,wrapped:'A'.repeat(60)}])assert.equal(ctx.validRecovery(bad),false);
const read=fields=>ctx.decodeProfile(Buffer.from(JSON.stringify({name:'test',visible:{},wallets:['addr'],...fields})));
assert.throws(()=>read({wallets:[' addr']}));assert.equal(read({image:'data:image/png;base64,test'}).image,null);
assert.match(ctx.nativeSummary({},{balance:'1',selling_liabilities:'2'}),/UNKNOWN/);
const line={balance:'1',selling_liabilities:'0',buying_liabilities:'0',limit:'2',is_authorized:true};
assert.equal(ctx.srBountyHeadroom(line).state,'PASS');
for(const b of [{...line,selling_liabilities:'2'},{...line,buying_liabilities:'2'},{...line,limit:'0'}]){
 assert.match(ctx.trustline(b,'testnet'),/UNKNOWN/);
 assert.equal(ctx.srBountyHeadroom(b).state,'FAIL');
}
(async()=>{
 const out={},hash='a'.repeat(64);
 const event={contractId:()=>"contract",body:()=>({v0:()=>({topics:()=>["rescue","caller"],data:()=>[1,2,3n,100000n,4n]})})};
 const sdk={StrKey:{encodeContract:String},scValToNative:v=>v};
 ctx.SR_CONTRACT="contract";
 const receipt=events=>({resultMetaXdr:{switch:()=>3,v3:()=>({sorobanMeta:()=>({events:()=>events})})}});
 assert.equal(ctx.srRescueEvent(sdk,receipt([event]),"caller"),100000n);
 assert.equal(ctx.srRescueEvent(sdk,receipt([event,event]),"caller"),null);
 assert.equal(ctx.srRescueEvent(sdk,receipt([event]),"other"),null);
 const credit={asset_code:'USDC',asset_issuer:'issuer',type:'account_credited',account:'caller',amount:'0.01'};
 Object.assign(ctx,{HORIZON:'test',SR:{caller:'caller'},BLEND_USDC_ISSUER:'issuer',srEl:()=>out,esc:String,srFmtStroops:String});
 for(const records of [[credit],[credit,{...credit,amount:'0.02'}],[{...credit,amount:'-1'}]]){
  ctx.fetchJson=async url=>({ok:true,j:url.includes('effects')?{_embedded:{records}}:{hash,successful:true,ledger:2}});
  await ctx.srReconcile(hash,2,100000n);
  assert.match(out.innerHTML,records[0]===credit&&records.length===1?/Bounty to caller/:/UNKNOWN/);
 }
 await ctx.srReconcile(hash,2,null);
 assert.match(out.innerHTML,/UNKNOWN/);
 const res={setHeader(){},status(n){this.n=n;return this},json(){}};
 const header={jsonrpc:'2.0',id:2};
 const health={latestLedger:3,oldestLedger:1,ledgerRetentionWindow:3,status:'healthy'};
 for(const [method,data,expected] of [
  ['getHealth',{result:health},200],['getHealth',{error:{code:-1,message:'error'}},200],
  ['getHealth',{result:health,error:{code:-1,message:'error'}},502],
  ['getHealth',{result:{...health,status:'foo'}},502],
  ['getLedgerEntries',{result:{latestLedger:3,entries:{}}},502],
  ['getLedgerEntries',{result:{latestLedger:3,entries:[]}},200],
  ['simulateTransaction',{result:{latestLedger:3,results:'bad'}},502],
  ['simulateTransaction',{result:{latestLedger:3,error:'refused'}},200]
 ]){
  global.fetch=async()=>Response.json({...header,...data});
  await rpc({headers:{'content-type':'application/json'},method:'POST',body:{...header,method,params:{keys:['key'],transaction:'abc'}}},res);
  assert.equal(res.n,expected);
 }
 const addr='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
 global.fetch=async url=>Response.json(url.endsWith(hash)?{hash,successful:true,ledger:100}:{hash});
 await fund({method:'GET',headers:{},query:{addr}},res);
 assert.equal(res.n,200);
 console.log('Profile, headroom, receipt ambiguity, RPC schema and funding verification passed');
})().catch(e=>{console.error(e);process.exitCode=1});
