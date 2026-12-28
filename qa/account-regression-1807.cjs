// Account checks for LiqWard build 1807; run with node qa/account-regression-1807.cjs [index.html].

async function run(source) {
 const check=[];const ok=(name,v)=>check.push([name,!!v]);
 const between=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+1));
 const valid="GDCM2A3N4RI4LWXHE5IHUQKMFH67RTVPZNSHEEHFO22ALYJM4MIFGLFR";
 const issuer="GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56";
 let now=1000000, next, timers=[], ticks=[], result={}, callbacks={};
 function node(){return {innerHTML:"",value:"",id:"balance",disabled:false,querySelector(sel){let e={addEventListener(_,fn){callbacks[sel]=fn}};return e},closest(){return null},setAttribute(){},removeAttribute(){}}}
 const nodes={"#blend-addr":node(),"#blend-amount":node(),"#blend-result":node(),"#blend-check-btn":node(),"#bal-addr":node()};
 nodes["#blend-check-btn"].addEventListener=(_,fn)=>next=fn;
 nodes["#blend-addr"].value=valid;
 const env={testSeq:{blend:0,fund:0,wallet:0},window:{},document:{getElementById:id=>nodes['#'+id]||null},Date:class extends Date{constructor(v){super(v===undefined?now:v)}static now(){return now}},setInterval:(fn)=>{timers.push(fn);return timers.length},clearInterval:()=>{},esc:String,fmtNum:String,tick:(v)=>ticks.push(v),untick:()=>{},HORIZON:"https://example.test",BLEND_USDC_ISSUER:issuer,CIRCLE_USDC_ISSUER:"circle",BLEND_USDC_SAC:"sac",cachePeek:()=>null,cacheSet:()=>{},fetchJson:(url,retry,opts)=>{env.lastOpts=opts;return result instanceof Error?Promise.reject(result):Promise.resolve(result)},netErrHtml:()=>"<error>",errLinksHtml:()=>"",bindRetry:()=>{},loadingHtml:()=>"<load>",$:sel=>nodes[sel]};
 const funcs=between("function normalizeAddr","function loadingHtml")+between("function toStroops","/* ---------- dashboard simulator ---------- */")+between("function pageSlice","/* ---------- toast ---------- */")+between("function retireFund","function setAllTestAddr")+between('$("#blend-check-btn").addEventListener','$("#freighter-btn").addEventListener');
 const api=new Function(...Object.keys(env),funcs+"\nreturn {validAddr,lookupAccount,balancesHtml};")(...Object.values(env));
 const native={asset_type:"native",balance:"1000.0000000"};
 const line=(patch={})=>({asset_type:"credit_alphanum4",asset_code:"USDC",asset_issuer:issuer,balance:"10.0000000",selling_liabilities:"0.0000000",buying_liabilities:"0.0000000",limit:"100.0000000",is_authorized:true,...patch});
 const account=(l)=>({id:valid,account_id:valid,sequence:"1",balances:[native,l]});
 async function step(l,amt,resPatch={}){ticks=[];result={ok:true,status:200,j:account(l),...resPatch};nodes["#blend-amount"].value=amt;next.call(nodes["#blend-check-btn"]);await Promise.resolve();await Promise.resolve();return nodes["#blend-result"].innerHTML}
 ok("checksum rejects altered valid-shape key",api.validAddr(valid)&&!api.validAddr(valid.slice(0,-1)+"A"));
 let h=await step(line({selling_liabilities:"8.0000000"}),"5");
 ok("spendable liability shortfall",ticks.length===1&&ticks.includes("callerready")&&!ticks.includes("blendusdc")&&h.includes("short by")&&h.includes(">3<"));
 h=await step(line({balance:"5.0000000"}),"5.0000001");ok("one stroop short",ticks.length===1&&ticks.includes("callerready")&&!ticks.includes("blendusdc")&&h.includes("0.0000001"));
 h=await step(line({balance:"5.0000000"}),"5.0000000");ok("one stroop exact",ticks.length===2&&ticks.includes("callerready")&&ticks.includes("blendusdc")&&h.includes("PASS"));
 h=await step(line({balance:"0"}),"1");ok("zero balance authorized and positive headroom ticks callerready only",ticks.length===1&&ticks.includes("callerready")&&!ticks.includes("blendusdc")&&h.includes("Caller-ready trustline: PASS")&&h.includes("Manual repay coverage: NOT COVERED"));
 h=await step(line({asset_issuer:"circle",balance:"10"}),"1");ok("wrong issuer does not tick either step",!ticks.length&&h.includes("no exact Blend USDC"));
 h=await step(line({balance:"0",limit:"0.0000001"}),"1");ok("one-stroop headroom ticks callerready only",ticks.length===1&&ticks.includes("callerready")&&h.includes("0.0000001"));
 h=await step(line({limit:"0",balance:"0"}),"1");ok("zero headroom not receivable",!ticks.length&&h.includes("headroom")&&!h.includes("can receive Blend USDC"));
 h=await step(line({balance:"5",buying_liabilities:"5",limit:"10"}),"1");ok("buying liabilities consume exact receive headroom",h.includes("headroom:</strong> <span class=\"mono\">0</span>")&&h.includes("No positive bounty"));
 h=await step(line({buying_liabilities:undefined}),"1");ok("missing liabilities unverified",!ticks.length&&h.includes("UNVERIFIED"));
 h=await step(line({is_authorized:false}),"1");ok("unauthorized asset fails",!ticks.length&&h.includes("NOT AUTHORIZED"));
 h=await step(line(),"1",{fromCache:true,cachedAt:now-8000});ok("cached explicit check no tick",!ticks.length&&h.includes("Cached Horizon"));
 h=await step(line(),"1",{j:{}});ok("malformed success rejected",!ticks.length&&!h.includes("Checked live")&&h.includes("UNVERIFIED"));
 const out=node();result={ok:true,status:200,j:{}};let cb=0;await api.lookupAccount(valid,out,()=>cb++);ok("malformed lookup no tick",!cb&&!out.innerHTML.includes("Live from Horizon"));
 const many=account(line());for(let i=0;i<9;i++)many.balances.push({...line(),asset_code:"TOK"+i});result={ok:true,status:200,j:many};
 await api.lookupAccount(valid,out,()=>cb++);let stamp=new env.Date(now).toLocaleTimeString();now+=75000;callbacks["[data-bal-next]"]();ok("pagination preserves read timestamp",out.innerHTML.includes(stamp)&&out.innerHTML.includes("Page 2"));
 now+=75000;await api.lookupAccount(valid,out,null,null,true);ok("unchanged auto refresh updates stamp, preserves page",out.innerHTML.includes(new env.Date(now).toLocaleTimeString())&&out.innerHTML.includes("Page 2"));
 result=new Error("network");await api.lookupAccount(valid,out,null,null,true);ok("failed auto refresh marks stale",out.innerHTML.includes("STALE")&&!out.innerHTML.includes("Live from Horizon"));
 return check;
}
const source=require("node:fs").readFileSync(process.argv[2]||"index.html","utf8");
run(source).then(results=>{for(const [name,pass] of results)console.log((pass?"PASS":"FAIL")+" "+name);const count=results.filter(x=>x[1]).length;console.log(count+"/"+results.length+" checks passed");process.exitCode=count===results.length?0:1;}).catch(e=>{console.error(e);process.exitCode=1;});
