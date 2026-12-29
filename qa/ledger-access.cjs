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
(async()=>{for(const test of ['ok','delay','unchecked','network','caller','unsigned','changed','bad','stale','upgrade'])await run(test);
 console.log('10 wallet flow cases passed')})().catch(e=>{console.error(e);process.exitCode=1});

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
