/* Exact-source offline regression for Proof + Attack Lab. No real traffic.
   Run: node qa/proof-attack-regression.cjs index.html */
function codeBetween(s,start,end) {
  let a=s.indexOf(start),b=s.indexOf(end,a);
  if(a<0||b<0)throw Error("Can't locate "+start+" / "+end);
  return s.slice(a,b);
}
const H1="a".repeat(64), H2="b".repeat(64);
const good=(hash=H1,successful=true,ledger=6452102)=>({status:200,ok:true,j:{hash,successful,ledger,created_at:"2026-12-27",operation_count:1,source_account:"fixture"}});
const bad={status:503,ok:false,j:{}};
const defer=()=>{let resolve;let promise=new Promise(r=>resolve=r);return {promise,resolve}};
const flush=async()=>{for(let i=0;i<40;i++)await Promise.resolve()};
function proofEnv(source,requests,settings={}){
 const checks=new Set(settings.ticked||["proof","contract"]);
 let status={textContent:settings.status||"Prior 2 / 2 match Horizon"},all={disabled:false,addEventListener(n,fn){this[n]=fn}};
 const make=(h,success=true)=>{
  let out={innerHTML:""};return {out,disabled:false,attrs:{"data-verify-tx":h,"data-expect-ledger":"6452102","data-expect-success":String(success)},getAttribute(k){return this.attrs[k]},closest(){return null},parentElement:{querySelector(){return out}},addEventListener(n,fn){this[n]=fn}};
 };
 let buttons=[make(H1,settings.expectSuccess!==false),make(H2)];
 let calls=[],bystate=Object.create(null);
 const win={verifyAllGen:0};
 const $=sel=>sel==="#verify-all"?all:sel==="#verify-all-status"?status:null;
 const $$=()=>buttons;
 const document={getElementById:()=>status};
 const fetchJson=(url,unused,options)=>{
  let h=url.split("/").pop(),i=(bystate[h]||0);bystate[h]=i+1;calls.push({h,options});
  let r=(requests[h]||[])[i];
  if(!r)return Promise.reject(Error("unexpected extra call "+h+"/"+i));
  return Promise.resolve(r);
 };
 let esc=x=>String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 let tick=x=>checks.add(x),untick=x=>checks.delete(x);
 let code=codeBetween(source,"function runQueue(","function pageSlice(")+codeBetween(source,"function verifySummary(","/* Legacy demo audio UI removed");
 let api=new Function("$","$$","document","window","fetchJson","tick","untick","esc","HORIZON","loadingHtml","errLinksHtml","bindRetry","cachePeek","netErrHtml","logEvent","toast",code+";return {verifyTx,verifyTxInner};")($,$$,document,win,fetchJson,tick,untick,esc,"mock",()=>"<div>loading</div>",()=>"",()=>{},()=>null,()=>"<div>network unavailable</div>",()=>{},()=>{});
 return {api,checks,status,all,buttons,calls,win};
}
function attackEnv(source,options={}){
 let ATK=[{key:"one",expect:{code:9},args(){return []}},{key:"two",expect:{code:9},args(){return []}}];
 let nodes={};for(let id of ["atk-run","atk-summary","atk-out-one","atk-out-two","atk-pill-one","atk-pill-two"])nodes[id]={textContent:"",className:"",disabled:false,addEventListener(){}};
 for(let key of ["one","two"]){nodes["atk-pill-"+key].className="pill live";nodes["atk-pill-"+key].textContent="VERIFIED REFUSAL";nodes["atk-out-"+key].textContent="refused ledger 6470000";}
 let document={getElementById:id=>nodes[id]||null};
 let rpcCtx=options.offline?()=>Promise.reject(Error("offline")):options.deferred?()=>options.deferred.promise:async()=>({S:{Keypair:{random:()=>({publicKey:()=>"fixture"})}}});
 let simCall=async()=>({ok:false,ledger:6471000,error:"Error(Contract, #9)"});
 let code=codeBetween(source,"var atkSeq=0;","/* ================= E. Emergency exit readiness");
 let api=new Function("document","ATK","rpcCtx","simCall","errCode","atkClassify","ERR_NAMES","fmtStroops",code+";return runAttackLab;")(document,ATK,rpcCtx,simCall,()=>9,()=>({verdict:"VERIFIED REFUSAL",verified:true,refused:true,controlOk:false}),{9:"expected"},String);
 return {api,nodes};
}
async function audit(source) {
 let results=[];
 const test=async(name,fn)=>{try{let r=await fn();let pass=!!r.pass;results.push({name,...r,pass});}catch(e){results.push({name,pass:false,error:String(e)});}};
 await test("1a wrong hash cannot pass",async()=>{let e=proofEnv(source,{[H1]:[good(H2)]});let r=await e.api.verifyTx(e.buttons[0]);return {pass:r===false&&!e.checks.size&&!e.buttons[0].out.innerHTML.includes("Verified live"),result:r,html:e.buttons[0].out.innerHTML}});
 await test("1b missing hash cannot pass",async()=>{let g=good();delete g.j.hash;let e=proofEnv(source,{[H1]:[g]});let r=await e.api.verifyTx(e.buttons[0]);return {pass:r===false&&!e.checks.size,result:r}});
 await test("1c matching identity works, force fresh, no new automatic ticks",async()=>{let e=proofEnv(source,{[H1]:[good()]},{ticked:[]});let r=await e.api.verifyTx(e.buttons[0]);return {pass:r===true&&e.checks.size===0&&e.calls[0].options.force&&e.buttons[0].out.innerHTML.includes("Verified live"),result:r}});
 await test("1d expected unsuccessful historical tx matches",async()=>{let e=proofEnv(source,{[H1]:[good(H1,false)]},{expectSuccess:false});let r=await e.api.verifyTx(e.buttons[0]);return {pass:r===true,result:r}});
 await test("1e wrong ledger flagged",async()=>{let e=proofEnv(source,{[H1]:[good(H1,true,6452103)]});let r=await e.api.verifyTx(e.buttons[0]);return {pass:r===false&&!e.checks.size,result:r}});
 await test("2a completed A recheck fails while batch B pending",async()=>{let b=defer(),e=proofEnv(source,{[H1]:[good(H1),bad],[H2]:[b.promise]});e.all.click();await flush();let first=e.status.textContent;if(!first.includes("1 / 2"))throw Error("A did not finish: "+first);await e.api.verifyTx(e.buttons[0]);b.resolve(good(H2));await flush();return {pass:!e.checks.size&&!e.status.textContent.startsWith("2 / 2 match"),status:e.status.textContent,ticks:[...e.checks],first}});
 await test("2b manual recheck pending at end prevents all-pass",async()=>{let b=defer(),a=defer(),e=proofEnv(source,{[H1]:[good(H1),a.promise],[H2]:[b.promise]});e.all.click();await flush();let pr=e.api.verifyTx(e.buttons[0]);await flush();b.resolve(good(H2));await flush();let before=e.status.textContent,early=[...e.checks];a.resolve(bad);await pr;await flush();return {pass:early.length===0&&!before.startsWith("2 / 2 match")&&!e.checks.size,before,early,after:e.status.textContent}});
 await test("2c normal matched batch retains full count and two ticks",async()=>{let e=proofEnv(source,{[H1]:[good(H1)],[H2]:[good(H2)]});e.all.click();await flush();return {pass:e.checks.size===2&&e.status.textContent.startsWith("2 / 2 match")&&!e.all.disabled,status:e.status.textContent}});
 await test("2d ordinary partial mismatch still counts one/two",async()=>{let e=proofEnv(source,{[H1]:[good(H1)],[H2]:[bad]});e.all.click();await flush();return {pass:e.checks.size===0&&e.status.textContent.startsWith("1 / 2 match"),status:e.status.textContent}});
 await test("2e reset generation while checking prevents auto ticks",async()=>{let b=defer(),e=proofEnv(source,{[H1]:[good(H1)],[H2]:[b.promise]});e.all.click();await flush();e.win.verifyAllGen++;b.resolve(good(H2));await flush();return {pass:e.checks.size===0&&e.status.textContent.includes("Reset during check"),status:e.status.textContent}});
 await test("2f concurrent duplicate same hash deduplicates in-flight",async()=>{let a=defer(),e=proofEnv(source,{[H1]:[a.promise]});let x=e.api.verifyTx(e.buttons[0]),y=e.api.verifyTx(e.buttons[0]);a.resolve(good());await Promise.all([x,y]);return {pass:x===y&&e.calls.length===1,calls:e.calls.length}});
 await test("7a failed rerun clears every old verified badge + ledger",async()=>{let e=attackEnv(source,{offline:true});await e.api();let badges=["one","two"].map(k=>e.nodes["atk-pill-"+k].textContent);let outs=["one","two"].map(k=>e.nodes["atk-out-"+k].textContent);return {pass:badges.every(x=>x==="UNVERIFIED THIS RUN")&&outs.every(x=>!x.includes("6470000"))&&!e.nodes["atk-run"].disabled,badges,outs}});
 await test("7b before RPC resolves, old outcomes not green/visible",async()=>{let d=defer(),e=attackEnv(source,{deferred:d});let r=e.api();let inFlight=["one","two"].map(k=>[e.nodes["atk-pill-"+k].textContent,e.nodes["atk-out-"+k].textContent]);d.resolve({S:{Keypair:{random:()=>({publicKey:()=>"fixture"})}}});await r;return {pass:inFlight.every(([pill,out])=>pill!=="VERIFIED REFUSAL"&&!out.includes("6470000")),inFlight}});
 await test("7c successful rerun still shows fresh verified results",async()=>{let e=attackEnv(source);await e.api();let badges=["one","two"].map(k=>e.nodes["atk-pill-"+k].textContent);let outs=["one","two"].map(k=>e.nodes["atk-out-"+k].textContent);return {pass:badges.every(x=>x==="VERIFIED REFUSAL")&&outs.every(x=>x.includes("6471000"))&&e.nodes["atk-summary"].textContent.includes("2/2"),badges,outs}});
 return results;
}
if(typeof module!=="undefined"){module.exports=audit;if(require.main===module){audit(require("node:fs").readFileSync(process.argv[2]||"index.html","utf8")).then(results=>{for(let r of results)console.log(JSON.stringify(r));let failed=results.filter(r=>!r.pass);console.log(JSON.stringify({summary:{passed:results.length-failed.length,failed:failed.length,total:results.length}}));process.exitCode=failed.length?1:0;});}}
