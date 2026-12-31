// Execute the shipped panel against an isolated Testnet RPC fixture. No live submissions.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const src=html.slice(html.indexOf('/* Reserved demo pool.'),html.indexOf('/* ---------- boot ---------- */'));
const slots=require('../contracts/demo/testnet.json').contracts;
let alice='G'+'A'.repeat(55),bob='G'+'B'.repeat(55),who=alice,observe,storage,reads=0,sent=0,fail=false,fee=100,expiry;
let secondType='scvU64';
let statuses=slots.map(()=>[null,0n,100n]);
const hash='a'.repeat(64),elements={};
const $=id=>elements[id]??={hidden:true,addEventListener(type,fn){this[type]=fn}};
const network='testnet';
const rpc={
 getNetwork:async()=>({passphrase:network}),getAccount:async()=>({sequenceNumber:()=>1}),
 simulateTransaction:async tx=>{
   reads++;
   const {id,method}=tx;
   const value=method==='booking'?statuses[slots.indexOf(id)]:method==='rescue'?100000000n:1000n;
   const retval={value,vec:()=>[value[0]===null?"scvVoid":"scvAddress",secondType,"scvU64"].map(name=>({switch:()=>({name})}))};
   return {result:{retval},ok:!fail||method==='booking'};
 },
 sendTransaction:async tx=>{if(tx.method==='reserve_demo')statuses[slots.indexOf(tx.id)]=[who,1000n,100n];sent++;return {status:'PENDING',hash}}
};
let prepared;
class Builder{
 constructor(account){this.source=account.who;this.fee=fee;this.timeBounds={maxTime:2000000000}}
 addOperation(op){Object.assign(this,op);this.operations=[{auth:[],func:{toXDR:()=>op.id}}];return this}
 setTimeout(){return this}
 build(){return this}
 toXDR(){prepared=this;return 'xdr'}
 sign(){}
 hash(){return Buffer.from(hash,'hex')}
 static fromXDR(){return prepared}
}
const SDK={rpc:{Server:class{constructor(){return rpc}},Api:{isSimulationSuccess:s=>s.ok},assembleTransaction:t=>t},
 Networks:{TESTNET:network},Account:class{constructor(who){this.who=who}},TransactionBuilder:Builder,
 Contract:class{constructor(id){this.id=id}call(method,...args){return {method,args,id:this.id}}},
 Address:class{toScVal(){return who}},nativeToScVal:x=>x,scValToNative:x=>x.value};
const window={__lwNet:network,__lwGuardWrite:()=>true,StellarSdk:SDK,addEventListener(){}};
const ctx={OWNER:bob,window,srCheckBudget(){},validAddr:a=>a===alice||a===bob,$,document:{addEventListener(){}},MutationObserver:class{constructor(fn){observe=fn}observe(){}},
 connectedAddr:'',walletPending:false,lwInstantKp:()=>who?{publicKey:()=>who,sign:()=>{}}:null,
 ensureSdk:async()=>true,srWithTimeout:p=>p,SR_RPC_URL:'mock',HORIZON:'mock',queueMicrotask,
 sessionStorage:{getItem:()=>storage,setItem:(k,v)=>storage=v,removeItem:()=>storage=null},
 setTimeout:(fn,t)=>{if(t===2100)queueMicrotask(fn);else expiry=fn},clearTimeout:()=>{},
 fetchJson:async()=>({ok:true,j:{hash,ledger:1,successful:true,fee_charged:'100',created_at:new Date().toISOString()}})};
vm.runInNewContext(src,ctx);
const btn=$('#pool-check'),sign=$('#pool-sign'),state=$('#pool-state');
(async()=>{
 window.__lwNet='mainnet';await btn.onclick();assert.equal(reads,0);
 window.__lwNet=network;who=null;await btn.onclick();assert.equal(reads,3);
 assert.match(state.textContent,/3 \/ 3 demo positions available/);assert.equal(sent,0);
 statuses[0]=[bob,150n,100n];await btn.onclick();assert.match(state.textContent,/2 \/ 3/);
 statuses[0]=[null,0n,100n];
 who=alice;
 for(const malformed of [[null,'oops','oops'],[null,0n,-1n],[null,0n,2n**64n],[null,2n**64n,100n],[null,161n,100n],['G'+'X'.repeat(55),200n,100n],[alice,1001n,100n],[alice,100n,100n]]){
   statuses[1]=malformed;await btn.onclick();assert.equal(sign.hidden,true);assert.match(state.textContent,/Pool status unavailable/);
 }
 statuses[1]=[null,160n,100n];secondType="scvI128";await btn.onclick();assert.ok(sign.hidden);
 secondType="scvU64";await btn.onclick();assert.equal(sign.hidden,false);statuses[1]=[null,0n,100n];
 who=bob;observe();assert.equal(sign.hidden,true);await sign.onclick();assert.equal(sent,0);
 await btn.onclick();expiry();assert.ok(sign.hidden);
 statuses=slots.map(()=>[alice,1000n,100n]);await btn.onclick();assert.match(state.textContent,/No eligible/);
 statuses[2]=[null,0n,100n];fee=10000001;await btn.onclick();assert.match(state.textContent,/Unexpected fee/);
 fee=100;await btn.onclick();assert.match(state.textContent,/Demo 3/);
 fail=true;await sign.onclick();assert.equal(sent,0);
 fail=false;await btn.onclick();await Promise.all([sign.onclick(),sign.onclick()]);assert.equal(sent,1);
 assert.match(btn.textContent,/Review my rescue/);
 statuses[2]=[bob,1000n,100n];await btn.onclick();assert.match(sign.textContent,/Confirm my rescue/);
 statuses[2]=[bob,105n,100n];await btn.onclick();assert.ok(sign.hidden);
 who=alice;observe();statuses=slots.map(()=>[null,0n,100n]);await btn.onclick();assert.match(state.textContent,/different wallet/);
 who=bob;observe();statuses[2]=[bob,1000n,100n];await btn.onclick();await sign.onclick();
 assert.equal(sent,2);assert.match(state.textContent,/Rescue confirmed/);assert.equal(storage,null);
 statuses=slots.map(()=>[null,0n,100n]);
 const success=ctx.fetchJson;
 ctx.fetchJson=async()=>({status:429});
 await btn.onclick();await sign.onclick();assert.equal(sent,3);
 assert.match(btn.textContent,/Check transaction/);
 ctx.fetchJson=async()=>({ok:true,j:{hash:'b'.repeat(64),ledger:8,successful:true}});
 await btn.onclick();assert.equal(sent,3);assert.match(state.textContent,/unverified/);
 ctx.fetchJson=success;await btn.onclick();assert.equal(sent,3);assert.match(state.textContent,/Reserved/);
 statuses=slots.map(()=>[null,0n,100n]);ctx.fetchJson=async()=>({ok:true,j:{hash,ledger:8,successful:true,created_at:new Date(Date.now()-3600000).toISOString()}});await btn.onclick();await sign.onclick();assert.match(state.textContent,/expired/);assert.doesNotMatch(btn.textContent,/Review my rescue/);
 rpc.sendTransaction=async()=>{sent++;return {status:"TRY_AGAIN_LATER",hash}};
 ctx.fetchJson=async()=>({status:429});
 await btn.onclick();await sign.onclick();assert.match(btn.textContent,/Check transaction/);
 await btn.onclick();assert.equal(sent,5);
 console.log('Demo panel passed network, identity, expiry, capacity, fee, stale review, double click, receipt and session checks');
})().catch(e=>{console.error(e);process.exitCode=1});
