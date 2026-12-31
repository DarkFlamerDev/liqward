// Read-only regression test for the Testnet rescue review step.
const assert=require("node:assert/strict");
const s=require("node:fs").readFileSync("index.html","utf8");
const begin=s.indexOf("function srAccess("),end=s.indexOf("async function srPrepare(",begin);
assert(begin>0&&end>begin);
const {srCovers,srAccess}=new Function(s.slice(begin,end)+"return {srCovers,srAccess}")();
const key=k=>({toXDR:format=>{assert.equal(format,"base64");return k}});
function sample(ro,rw){
 const footprint=()=>({readOnly:()=>ro.map(key),readWrite:()=>rw.map(key)});
 return srAccess({transactionData:{build:()=>({resources:()=>({footprint})})}});
}
const approved=sample(["oracle","EmisData6"],["reserve"]);
assert(srCovers(approved,sample(["oracle"],["reserve"])));
assert(srCovers(approved,sample(["reserve"],[])));
assert(!srCovers(approved,sample(["oracle"],["reserve","EmisData6"])));
assert(!srCovers(approved,sample(["unknown"],["reserve"])));
assert(!srCovers(approved,sample([],["new"])));
assert.throws(()=>sample([],[]));
assert.throws(()=>sample(["dup"],["dup"]));
assert.throws(()=>srAccess({}));
assert(s.indexOf("if(!srCovers(SR.access")>0&&s.indexOf("if(!srCovers(SR.access")<s.indexOf("await srSubmit(S,tx)"));
console.log("9 ledger footprint checks passed");
// Exercise orchestration with stubbed wallet and RPC. No network or private keys.
const vm=require('node:vm');
async function run(mode){
 const sr={phase:'review',caller:'test',access:approved,reviewLedger:10,preparedTx:{},preparedXdr:'prepared'};
 let submits=0,signs=0,reads=0,invalid=false;
 const state={};
 const api={
 isConnected:async()=>({isConnected:true}),
 getNetwork:async()=>({networkPassphrase:mode==='network'?'wrong':'test'}),
 requestAccess:async()=>({address:mode==='caller'?'wrong':'test'}),
 signTransaction:async()=>{signs++;if(mode==='changed')ctx.window.__lwNet='mainnet';return {signedTxXdr:'signed'}}
 };
 const sdk={Networks:{TESTNET:'test'},TransactionBuilder:{fromXDR:()=>({signatures:mode==='unsigned'?[]:[1]})},
 scValToNative:v=>v,rpc:{Api:{isSimulationSuccess:f=>!!f.result},Server:class{
 async getLatestLedger(){return {sequence:mode==="far"?100:11,closeTime:Math.floor(Date.now()/1000)}}
 async simulateTransaction(){
 reads++;
 let write=mode==='upgrade'?['reserve','EmisData6']:['reserve'];
 return {latestLedger:mode==='stale'?9:(mode==='delay'&&reads===1?10:11),result:{retval:mode==='bad'?null:{}},transactionData:{resources:()=>({footprint:()=>({readOnly:()=>[],readWrite:()=>write.map(key)})})}}
 }}}};
 const ctx={SR:sr,window:{freighterApi:api,StellarSdk:sdk,rescueRetvalOk:()=>true},
 SR_PASSPHRASE:'test',SR_RPC_URL:'offline',srIsExpired:()=>false,srEl:id=>id==='sr-confirm'?{checked:mode!=='unchecked'}:state,
 srWithTimeout:p=>p,ensureFreighter:async()=>true,srSyncButtons(){},srInvalidate(){invalid=true},srSubmit:async()=>{submits++},
 srAssertSignedMatchesPrepared(){},srAssertAllowlist(){},loadingHtml:String,esc:String,setTimeout:f=>f()};
 vm.createContext(ctx);
 vm.runInContext(s.slice(begin,end)+s.slice(s.indexOf('function srGuardSign()'),s.indexOf('async function srSubmit(')),ctx);
 await Promise.all([ctx.srSignWithFreighter(),ctx.srSignWithFreighter()]);
 assert.equal(submits,['ok','delay'].includes(mode)?1:0,mode+' '+state.innerHTML);
 assert.equal(signs,['network','caller','unchecked'].includes(mode)?0:1,mode);
 if(!submits&&mode!=='unchecked')assert(invalid);
 if(mode==='delay')assert.equal(reads,2);
}
(async()=>{for(const test of ['ok','delay','unchecked','network','caller','unsigned','changed','bad','stale','far','upgrade'])await run(test);
 console.log('11 wallet flow cases passed')})().catch(e=>{console.error(e);process.exitCode=1});

// Verify receipt fallback without accepting undecodable transaction metadata.
async function receiptCases(){
 const hash='b'.repeat(64);
 const reader=s.slice(s.indexOf('async function srReceipt('),s.indexOf('async function srPoll('));
 const bad={getTransaction:async()=>{throw Error('Bad union switch: 4')}};
 const result={status:'SUCCESS',ledger:17,txHash:hash};
 const body={jsonrpc:'2.0',id:1,result};
 let requests=0;
 function read(reply,rpc=bad){
  return new Function('fetch','SR_RPC_URL',reader+';return srReceipt')(async(url,o)=>{
   requests++;
   assert.deepEqual(JSON.parse(o.body),{jsonrpc:'2.0',id:1,method:'getTransaction',params:{hash}});
   return {ok:true,json:async()=>reply};
  },'test')(rpc,hash,1000);
 }
 assert.deepEqual(await read(body),result);
 await assert.rejects(read({...body,id:2}));
 await assert.rejects(read({...body,error:{}}));
 await assert.rejects(read(body,{getTransaction:async()=>{throw Error('timeout')}}));
 assert.equal(requests,3);
 console.log('Receipt fallback checks passed');
}
receiptCases().catch(e=>{console.error(e);process.exitCode=1});

// PDF 177, 185 and 186. Read-only fixtures use the same gates as the UI.
const {srRecent,srAvailable}=new Function(s.slice(begin,end)+"return {srRecent,srAvailable}")();
const head={sequence:1234567,closeTime:String(Math.floor(Date.now()/1000))};
assert(srRecent(head,[1234567,1234565]));
for(const n of [0,undefined,null,'1234567',1234568,1000])assert(!srRecent(head,[1234567,n]));
assert(!srRecent({...head,closeTime:1},[1234567]));
const a={num_sponsoring:4,num_sponsored:0,subentry_count:1};
assert.equal(srAvailable(a,20000000n,0n),-15000000n);
assert.equal(srAvailable({...a,num_sponsored:1},20000000n,0n),-10000000n);
assert.equal(srAvailable({...a,num_sponsoring:undefined},20000000n,0n),null);
const w={};
new Function('window',s.slice(s.indexOf('window.rescueRetvalOk='),s.indexOf('function simNeedStroops')))(w);
const classify=new Function('window',s.slice(s.indexOf('function atkClassify('),s.indexOf('async function runAttackLab('))+';return atkClassify')(w);
const control=(name,value,ledger=123)=>classify({expect:{control:true}},{ok:true,retval:{switch:()=>({name})},value,ledger},false).controlOk;
assert(control('scvI128',0n));
assert(!control('scvBool',true));
assert(!control('scvI128',-1n));
assert(!control('scvI128',1n,Number.MAX_SAFE_INTEGER+1));
console.log('Ledger freshness, sponsorship and control result checks passed');
