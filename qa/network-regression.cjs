async function networkRegression(src){
 const results=[];
 function makeEnv(responses,abort=true){
  let now=Date.parse("2026-12-27T14:00:00Z"),id=0, calls=0, timers=new Map(),cache=new Map(),classes={},text={textContent:""},retry={hidden:true},notes=[];
  const env={HORIZON:"https://h",FRIENDBOT:"https://f",performance:{now:()=>now},Date:class extends Date{static now(){return now}},window:{AbortController:abort},AbortController:class{signal={};abort(){this.signal.aborted=true}},document:{hidden:false},breaker:{openUntil:0},recordLatency:()=>{},breakerNote:v=>notes.push(v),logEvent:()=>{},cacheStats:{requests:0,hits:0},cacheGet:k=>cache.get(k)?.value,cachePeek:k=>cache.get(k),cacheSet:(k,value)=>cache.set(k,{value,t:now}),fetch:()=>{let response=responses[Math.min(calls++,responses.length-1)];return Promise.resolve(response())},setTimeout:(fn,ms)=>{timers.set(++id,{fn,when:now+ms});return id},clearTimeout:i=>timers.delete(i),$:s=>s==="#netbar"?{classList:{toggle:(c,v)=>classes[c]=v}}:s==="#net-text"?text:retry};
  const a=src.slice(src.indexOf("/* Live reads: plain CORS GET"),src.indexOf("function netErrHtml("));
  const b=src.slice(src.indexOf("/* ---------- live network status"),src.indexOf("\npollNet(false);"));
  const api=Function(...Object.keys(env),a+"\n"+b+"\nreturn {fetchJson,pollNet,renderNet,netState,inflight,netInFlight:()=>netInFlight};")(...Object.values(env));
  const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
  async function advance(){await flush();if(!timers.size)return false;const [k,v]=[...timers].sort((a,b)=>a[1].when-b[1].when)[0];timers.delete(k);now=v.when;v.fn();await flush();return true}
  async function settle(p){let done=false,val,err;p.then(v=>{done=true;val=v},e=>{done=true;err=e});await flush();for(let i=0;i<20&&!done;i++){if(!await advance())break}return{done,val,err}}
  return {api,flush,advance,settle,timers,cache,classes,text,retry,notes,env,calls:()=>calls,now:()=>now};
 }
 const reply=(j,status=200)=>()=>({ok:status<400,status,json:()=>Promise.resolve(j)});
 const stall=()=>({ok:true,status:200,json:()=>new Promise(()=>{})});
 const invalid=()=>({ok:true,status:200,json:()=>Promise.reject(new SyntaxError("unexpected token"))});
 const ledger=()=>reply({_embedded:{records:[{sequence:123,closed_at:"2026-12-27T13:59:56Z"}]}})();
 async function check(name,fn){try{if(!await fn())throw Error("assertion failed");results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message})}}
 await check("fetch body timeout settles and clears inflight, max 3 attempts",async()=>{let t=makeEnv([stall]);const v=await t.settle(t.api.fetchJson("u",false,{ttl:100}));return v.done&&!!v.err&&t.calls()===3&&!t.cache.size&&!Object.keys(t.api.inflight).length});
 await check("fetch timeout without AbortController settles",async()=>{let t=makeEnv([stall],false);const v=await t.settle(t.api.fetchJson("u",false));return v.done&&!!v.err&&t.calls()===3});
 await check("malformed success JSON is rejected and not cached",async()=>{let t=makeEnv([invalid]);const v=await t.settle(t.api.fetchJson("u",false,{ttl:100}));return v.done&&!!v.err&&!t.cache.size});
 await check("null success JSON is unverified",async()=>{let t=makeEnv([reply(null)]);const v=await t.settle(t.api.fetchJson("u",false,{ttl:100}));return v.done&&!!v.err&&!t.cache.size});
 await check("successful JSON, in-flight dedupe, TTL and force remain",async()=>{let t=makeEnv([reply({x:1}),reply({x:2})]);const p=t.api.fetchJson("u",false,{ttl:100});const q=t.api.fetchJson("u",false,{ttl:100});const a=await t.settle(p);const b=await t.settle(t.api.fetchJson("u",false,{ttl:100}));const c=await t.settle(t.api.fetchJson("u",false,{ttl:100,force:true}));return p===q&&a.val.j.x===1&&b.val.fromCache&&b.val.cachedAt!==null&&c.val.j.x===2&&t.calls()===2});
 await check("HTTP 404 invalid body survives as explicit status",async()=>{let t=makeEnv([()=>({ok:false,status:404,json:()=>Promise.reject(Error("invalid"))})]);const v=await t.settle(t.api.fetchJson("u",false,{ttl:10}));return v.done&&v.val.status===404&&!v.val.ok&&!t.cache.size&&t.calls()===1});
 await check("retryable HTTP 503 has bounded 3 attempts",async()=>{let t=makeEnv([reply({},503)]);const v=await t.settle(t.api.fetchJson("u",true));return v.done&&v.val.status===503&&t.calls()===3&&!t.timers.size});
 await check("poll stalled body unlocks and schedules retry",async()=>{let t=makeEnv([stall,ledger]);t.api.pollNet(true);await t.flush();await t.advance();let first=!t.api.netInFlight()&&t.api.netState.fails===1&&t.timers.size===1;t.api.pollNet(true);await t.flush();return first&&!t.api.netInFlight()&&t.api.netState.seq===123});
 await check("poll invalid ledger cannot produce green",async()=>{let t=makeEnv([reply({_embedded:{records:[{sequence:"bogus",closed_at:"invalid"}]}})]);t.api.pollNet(true);await t.flush();return !t.api.netInFlight()&&!t.api.netState.ok&&t.api.netState.fails===1});
 await check("stale ledger is amber, retry offered, explicit stale text",async()=>{let t=makeEnv([ledger]);Object.assign(t.api.netState,{seq:123,closedAt:t.now()-31000,ok:true,fails:0});t.api.renderNet();return t.classes.ok===false&&t.classes.bad===false&&!t.retry.hidden&&t.text.textContent.includes("STALE")});
 await check("fresh green, repeated failure red",async()=>{let t=makeEnv([ledger]);Object.assign(t.api.netState,{seq:123,closedAt:t.now()-4000,ok:true,fails:0});t.api.renderNet();const green=t.classes.ok&&!t.classes.bad;Object.assign(t.api.netState,{ok:false,fails:2});t.api.renderNet();return green&&!t.classes.ok&&t.classes.bad});
 return results;
}
const fs=require("node:fs");
networkRegression(fs.readFileSync(process.argv[2]||"index.html","utf8")).then(results=>{for(const r of results)console.log((r.pass?"PASS ":"FAIL ")+r.name+(r.error?" — "+r.error:""));const pass=results.filter(r=>r.pass).length;console.log(pass+"/"+results.length+" PASS");process.exitCode=pass===results.length?0:1;}).catch(e=>{console.error(e);process.exitCode=1});
