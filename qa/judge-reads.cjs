const assert=require('node:assert/strict'),fs=require('fs');
const src=fs.readFileSync('index.html','utf8');
function cut(a,b){let i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)}
async function judge(mode,lag=0){
 let expiry;
 const now=Math.floor(Date.now()/1000),els={};
 const doc={getElementById:id=>els[id]??={addEventListener(k,f){this.fn=f}}};
 const hf={debt_underlying:300000000n,collateral_underlying:1000000000n,coll_base:378000000n,xlm_price:4200000n,usdc_price:10000000n,xlm_price_ts:mode==='future'?now+1:now,usdc_price_ts:now,liab_base:315789474n,hf_scaled:11969};
 const cfg={cooldown_secs:60n,trigger_hf:12500,target_hf:13500,emergency_trigger_hf:11500,emergency_target_hf:14500,reserve_floor:0,max_repay:1000000000n,max_price_age_secs:1800,daily_cap:5000000000n,bounty_bps:100,max_bounty:1000000n};
 const vals={hf_info:hf,get_config:cfg,get_reserve:100000000n,rolling_spent_24h:0n,is_paused:false,get_positions:{collateral:{0:1n},liabilities:{3:1n}},rescue:65625800n};
 if(mode==='missing timestamp')hf.xlm_price_ts=null;
 if(mode==='other collateral')vals.get_positions.collateral[1]=1n;
 if(mode==='wrong XLM price')hf.xlm_price=8000000n;
 if(mode==='wrong USDC price')hf.usdc_price=8000000n;
 if(mode==='negative price')hf.xlm_price=-4200000n;
 if(mode==='bad price type')hf.usdc_price='10000000';
 if(mode==='bad config')cfg.trigger_hf=15000;
 if(mode==='bad band')cfg.emergency_trigger_hf=13000;
 if(mode==='excess reserve')vals.rescue=9990000000n;
 if(mode==='excess debit')vals.rescue=100n;
 if(mode==='bad health')hf.hf_scaled=12345;
 if(mode==='collateral remains'||mode==='closed'){
   hf.debt_underlying=0n;vals.get_positions.liabilities={};
   if(mode==='closed'){hf.collateral_underlying=0n;vals.get_positions.collateral={};}
 }
 if(mode==='conflicting debt')hf.debt_underlying=0n;
 if(mode==='unbound debt'){hf.debt_underlying=0n;vals.get_positions.liabilities={}}
 if(mode==='wrong closed collateral'){hf.debt_underlying=0n;hf.collateral_underlying=0n;vals.get_positions.liabilities={};}
 if(mode==='missing floor')delete cfg.reserve_floor;
 if(mode==='negative bounty')cfg.max_bounty=-1n;
 if(mode==='expired at check'){hf.xlm_price_ts=now-1801;hf.usdc_price_ts=now-4;}
 if(mode==='paused')vals.is_paused=true;
 if(mode==='bad reserve')vals.rescue=false;
 if(mode==='negative spend')vals.rolling_spent_24h=-1n;
 if(mode==='missing collateral')delete hf.collateral_underlying;
 if(mode==='bad liability')vals.get_positions.liabilities[3]=true;
 const S={rpc:{Server:class{async getAccount(){if(mode==="timeout")return new Promise(()=>{});return {sequenceNumber:()=>1}} async getLatestLedger(){return {sequence:123,closeTime:now+lag-(mode==="expired at check"?4:0)}} async simulateTransaction(tx){return {latestLedger:['unbound debt','missing ledger'].includes(mode)?null:123,result:{retval:{switch:()=>({name:'scvI128'}),value:tx.pool&&tx.method==='get_reserve'?{config:tx.asset==='native'?{index:0,decimals:7,c_factor:9000000}:{index:3,decimals:7,l_factor:9500000}}:vals[tx.method]}}}}},Api:{isSimulationSuccess:()=>true}},Account:class{},TransactionBuilder:class{addOperation(x){this.x=x;return this} setTimeout(){return this} build(){return this.x}},Contract:class{constructor(id){this.pool=id.startsWith('CCEB')}call(method,asset){return {method,asset,pool:this.pool}}},Asset:{native:()=>({contractId:()=> 'native'})},Address:{fromString:v=>({toScVal:()=>v})},Networks:{TESTNET:'fixture'},scValToNative:v=>v.value};
 new Function('document','window','ensureSdk','srWithTimeout','setInterval','BLEND_USDC_SAC',cut('/* Judge-ready instance live read','/* Footer commit'))(doc,{setTimeout(fn,ms){expiry={fn,ms};return 1},clearTimeout(){},StellarSdk:S,rescueRetvalOk:new Function('window',cut('window.rescueRetvalOk=', 'function simNeedStroops')+';return window.rescueRetvalOk')({})},async()=>true,(promise,ms,label)=>{
   assert.equal(ms,12000);
   return withDeadline(promise,80,label);
 },()=>{},'fixture');
 await els['judge-refresh'].fn();
 const status=els['judge-status'].textContent;
 if(mode==='expired at check')assert.match(status,/STALE PRICE/);
 const snapshot=els['judge-status'].profileSnapshot;
 if(['bad config','bad band','bad price type','wrong XLM price','wrong USDC price','negative price','future','missing timestamp','missing ledger','timeout'].includes(mode))
   assert.ok(!snapshot?.verified,mode+' must not present a verified profile health zone');
 if(mode==='closed'||mode==='collateral remains')assert.equal(snapshot.debtFree,true);
 if(mode==='conflicting debt'||mode==='unbound debt'){
  assert.equal(snapshot.debtFree,false);assert.equal(els['judge-hf'].textContent,'UNKNOWN');
  assert.match(status,/POOL DEBT UNVERIFIED/);
 }
 if(mode==='paused'){assert.equal(snapshot.paused,true);assert.equal(snapshot.verified,true);assert.match(status,/PAUSED/)}
 if(mode==='normal'&&lag===0){
   assert.equal(snapshot.verified,true);assert.equal(expiry.ms,60001);
   const before=Date.now;doc.hidden=true;
   try{Date.now=()=>before()+60001;expiry.fn();
     assert.match(els['judge-status'].textContent,/EXPIRED/);
     assert.equal(els['judge-status'].profileSnapshot,null);
   }finally{Date.now=before}
 }
 if(mode==='wrong closed collateral')assert.equal(snapshot.debtFree,false);
 if(['negative bounty','missing floor','expired at check'].includes(mode))assert.equal(snapshot.verified,false);
 assert.equal(status.startsWith('READY'),mode==='normal'&&lag<=5,mode+' '+status);
 assert.equal(els['judge-refresh'].disabled,false);
 if(mode==='missing timestamp')assert.match(status,/TIMESTAMP UNVERIFIED/);
 if(mode==='collateral remains')assert.match(status,/COLLATERAL REMAINS/);
 if(mode==='closed')assert.match(status,/CLOSED/);
 if(mode==='timeout') assert.match(els['judge-live-note'].textContent,/timed out/);
 if(lag>5)assert.match(status,/CLOCK BEHIND/);
 console.log(mode,lag,status);
}

// The read-only panels must reference the simulation ledger and a fresh head.
async function snapshots(){
 const recent=cut('function srRecent(', 'function srAvailable(');
 const exit=new Function('document','rpcCtx','simCall','srWithTimeout','srSnapshotRetry','JUDGE',
   recent+cut('function fmtStroops(', 'async function rpcCtx(')+cut('function readSnapshotMeta(', 'var exitBtn=')+';return readExit()');
 const refusal=new Function('window','ensureSdk','srWithTimeout','rl',
   recent+cut('async function refusalRead()', 'document.addEventListener("DOMContentLoaded"')+';return refusalRead()');
 for(const ledger of [123,121,120,124,173,undefined,'123',100]){
   const els={},doc={getElementById:id=>els[id]??={}};
   const current=ledger===123||ledger===121,order=[];
   class Server{
     async getLatestLedger(){order.push('head');return {sequence:123,closeTime:Math.floor(Date.now()/1000)}}
     async getAccount(){return {sequenceNumber:()=>1}}
     async simulateTransaction(){order.push('simulate');return {latestLedger:ledger,error:'Error(Contract, #9)'}}
   }
   const S={rpc:{Server,Api:{isSimulationSuccess:()=>false}},Account:class{},TransactionBuilder:class{addOperation(){return this}setTimeout(){return this}build(){}},Contract:class{call(){}},Address:{fromString:()=>({toScVal(){}})},Networks:{TESTNET:'mock'}};
   const ctx=async()=>({S,rpc:new Server()});
   const sim=async(s,r,a,j,m)=>{order.push('simulate');return {ok:true,ledger,value:{hf_info:{debt_underlying:300000000n,collateral_underlying:1000000000n},is_paused:false,get_reserve:100000000n}[m]}};
   const retry=async(load,ok)=>{const b=await load();assert.equal(ok(b),current);return b};
   await exit(doc,ctx,sim,p=>p,retry,'fixture');
   assert.match(els['exit-pill'].textContent,current?/DEBT OUTSTANDING/:/UNVERIFIED/);
   const rl={};
   await refusal({StellarSdk:S},async()=>true,p=>p,rl);
   assert.match(rl.textContent,current?new RegExp('ledger '+ledger+' was refused'):/ledger unverified/);
   assert.deepEqual(order,['simulate','simulate','simulate','head','simulate','head']);
 }
 console.log('Exit and refusal ledger validation passed');
}

const withDeadline=new Function(cut('function srWithTimeout(', '/* Read-only snapshot retry')+';return srWithTimeout')();
(async()=>{
 const realNow=Date.now;
 try{
  Date.now=()=>1800000000000;
  await snapshots();
  for(const lag of [0,1,5,6])await judge('normal',lag);
  for(const mode of ['negative bounty','missing floor','expired at check','wrong closed collateral','conflicting debt','unbound debt','paused','missing timestamp','other collateral','wrong XLM price','wrong USDC price','negative price','bad price type','bad config','bad band','excess reserve','excess debit','bad health','collateral remains','closed','future','timeout','missing collateral','negative spend','bad reserve','bad liability','missing ledger'])await judge(mode);
  const context=new Function('window','ensureSdk','srWithTimeout','OWNER',cut('async function rpcCtx(useProxy)', '/* ================= C.')+';return rpcCtx')(
   {StellarSdk:{rpc:{Server:class{getAccount(){return new Promise(()=>{})}}}}},async()=>true,
   (p,ms,label)=>{assert.equal(ms,12000);return withDeadline(p,80,label)},'fixture');
  await assert.rejects(context(),/timed out/);
 }finally{Date.now=realNow}
})().catch(e=>{console.error(e);process.exitCode=1});
