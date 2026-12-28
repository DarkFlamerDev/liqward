// Regression tests exercising the exact shipped inline functions with synthetic RPC
// fixtures. No external calls, signing, submits or testnet changes.
// node tests/home-snapshot-regression.cjs [index.html]
const fs = require('node:fs');
const path = require('node:path');
async function run(h){
 const els={};const doc={getElementById:id=>els[id]??=( {textContent:"",className:"",style:{},addEventListener:(event,cb)=>els[id].cb=cb})};
 const now=Math.floor(Date.now()/1000);
 let spec={reserve:34034000n,spent:0n,cap:5000000000n,sim:true,config:true,floor:0n,maxRepay:1000000000n};
 let hv={hf_scaled:11970n,debt_underlying:300000000n,collateral_underlying:1000000000n,coll_base:359100000n,usdc_price:10000000n,xlm_price:4200000n,xlm_price_ts:now,usdc_price_ts:now};
 let cfg={trigger_hf:12500n,target_hf:13500n,emergency_trigger_hf:11500n,emergency_target_hf:14500n,bounty_bps:100n,max_bounty:1000000n,max_repay:1000000000n,reserve_floor:0n,daily_cap:spec.cap,max_price_age_secs:1800n};
 let sdk={Networks:{TESTNET:"test"},Account:class{},Address:{fromString:x=>({toScVal:()=>x})},Contract:class{constructor(c){this.c=c}call(method){return {c:this.c,method}}},TransactionBuilder:class{addOperation(op){this.op=op;return this}setTimeout(){return this}build(){return this.op}},scValToNative:x=>x,rpc:{Api:{isSimulationSuccess:r=>!r.error},Server:class{getAccount(){return {sequenceNumber:()=>1}}getLatestLedger(){return {sequence:100,closeTime:now}}async simulateTransaction(tx){let v={hf_info:hv,get_config:{...cfg,daily_cap:spec.cap,reserve_floor:spec.floor,max_repay:spec.maxRepay},is_paused:false,rolling_spent_24h:spec.spent,get_positions:{liabilities:{3:1n},collateral:{0:1000000000n}},rescue:1n,get_reserve:spec.reserve}[tx.method];if(tx.method==="get_reserve"&&tx.c.startsWith("CCEB")){if(!spec.config)return {error:"missing"};v={config:{l_factor:10000000n,decimals:7n}}}if(tx.method==="rescue"&&!spec.sim)return {error:"#8"};return {latestLedger:100,result:{retval:v}}}}}};
 // SDK retval must be truthy as ScVal object even for false values.
 let sim=sdk.rpc.Server.prototype.simulateTransaction;sdk.rpc.Server.prototype.simulateTransaction=async function(tx){let r=await sim.call(this,tx);if(r.result)r.result.retval={v:r.result.retval,switch:()=>({name:"scvI128"})};return r};sdk.scValToNative=x=>x.v;
 let i=h.indexOf('(function(){\n var cid="CD6QHC');let e=h.indexOf('\n})();',i)+6;
 const win={StellarSdk:sdk};new Function("window",h.slice(h.indexOf("window.rescueRetvalOk="),h.indexOf("function simTarget",h.indexOf("window.rescueRetvalOk="))))(win);new Function("document","window","ensureSdk","setInterval","fmtNum","BLEND_USDC_SAC",h.slice(i,e))(doc,win,async()=>true,()=>{},String,"USDC");
 const rows=[]; async function check(name,change,expected){Object.assign(spec,change);await els['judge-refresh'].cb();rows.push([name,expected(els),els['judge-status'].textContent,els['judge-bounty'].textContent])}
 await check("reserve exactly full repay, zero bounty",{},e=>e['judge-status'].textContent.startsWith("READY")&&e['judge-bounty'].textContent.includes("0 USDC"));
 await check("one stroop short",{reserve:34033999n},e=>!e['judge-status'].textContent.startsWith("READY"));
 await check("rolling cap clamps bounty",{reserve:100000000n,cap:34034000n},e=>e['judge-status'].textContent.startsWith("READY")&&e['judge-bounty'].textContent.includes("0 USDC"));
 await check("reserve floor clamps bounty to 0.005",{cap:5000000000n,reserve:35084000n,floor:1000000n},e=>e['judge-status'].textContent.startsWith("READY")&&e['judge-bounty'].textContent==="~0.005 USDC");
 await check("per rescue cap one stroop short",{maxRepay:34033999n},e=>e['judge-status'].textContent.includes("PER-RESCUE CAP"));
 await check("simulation refusal blocks",{sim:false,maxRepay:1000000000n},e=>!e['judge-status'].textContent.startsWith("READY"));
 await check("pool config missing blocks",{sim:true,config:false},e=>!e['judge-status'].textContent.startsWith("READY"));
 rows.push(["steps never dimmed",els['judge-steps']?.style.opacity!==".55"&&!h.includes('id="judge-steps" style="margin-top:12px;opacity:.55"')]);
 let s=h.indexOf('async function readExit()'),t=h.indexOf('var raceBtn=',s);let helper=h.lastIndexOf('function readSnapshotMeta(',s);if(helper>=0)s=helper;
 let reports={hf_info:{ok:true,ledger:100,value:{hf_scaled:11970n,debt_underlying:0n,collateral_underlying:1000000000n}},is_paused:{ok:true,ledger:200,value:false},get_reserve:{ok:true,ledger:300,value:100000000n},rolling_spent_24h:{ok:true,ledger:400,value:1n},get_config:{ok:true,ledger:500,value:{cooldown_secs:60,bounty_bps:100,max_bounty:1000000}}};
 let si=h.indexOf("function srWithTimeout("),sj=h.indexOf("function srFmtStroops(",si);if(si<0||sj<=si)throw Error("missing snapshot helper");let open=new Function("document","rpcCtx","simCall","JUDGE","fmtStroops",h.slice(si,sj)+h.slice(s,t)+";return {readExit,readRace}")(doc,async()=>({}),async(...a)=>reports[a[4]],"JUDGE",String);
 await open.readExit();rows.push(["mixed exit no ready",!els['exit-pill'].textContent.includes("CLOSE READY")&&els['exit-out'].textContent.includes("100")&&els['exit-out'].textContent.includes("300"),els['exit-out'].textContent]);
 await open.readRace();rows.push(["mixed race ledger range",els['race-out'].textContent.includes("100")&&els['race-out'].textContent.includes("500")&&els['race-out'].textContent.includes("not atomic"),els['race-out'].textContent]);
 reports.is_paused={ok:false};await open.readExit();rows.push(["missing paused cannot ready",!els['exit-pill'].textContent.includes("CLOSE READY")&&els['exit-pill'].textContent.includes("UNVERIFIED"),els['exit-pill'].textContent]);
 reports.is_paused={ok:true,ledger:100,value:false};reports.get_reserve.ledger=100;reports.rolling_spent_24h.ledger=100;reports.get_config.ledger=100;
 await open.readExit();rows.push(["complete zero debt review only",els['exit-pill'].textContent.includes("ZERO DEBT")&&!els['exit-pill'].textContent.includes("CLOSE READY"),els['exit-pill'].textContent]);
 await open.readRace();rows.push(["complete race snapshot",els['race-pill'].textContent==="SNAPSHOT READ"&&els['race-out'].textContent.includes("not atomic"),els['race-out'].textContent]);
 return rows
}
run(fs.readFileSync(process.argv[2] || path.join(__dirname,'..','index.html'),'utf8')).then(rows=>{
  for(const [name,pass,...details] of rows) console.log((pass?'PASS ':'FAIL ')+name+(details.length?' — '+details.join(' | '):''));
  const passes=rows.filter(row=>row[1]).length;
  console.log(passes+'/'+rows.length+' passed');
  if(passes!==rows.length) process.exitCode=1;
}).catch(error=>{console.error(error);process.exitCode=1;});
