'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8');
async function main(){
 let results=[];
 const keeper=html.slice(html.indexOf('<div id="kp-result"'),html.indexOf('</p>',html.indexOf('<div id="kp-result"')));
 const copy=keeper.includes('models the V3 emergency band') && !keeper.includes('does not model V3 emergency band');
 results.push({name:'Keeper preview acknowledges implemented emergency/buffer',pass:copy});
 const src=html.slice(html.indexOf('function pollNet(manual){'),html.indexOf('pollNet(false);',html.indexOf('function pollNet(manual){')));
 const run=new Function("return (async()=>{let performance={now:()=>0},netInFlight=false,window={},breaker={openUntil:0},document={hidden:false},HORIZON='https://example.invalid',netState={seq:200,closedAt:200000,ok:true,fails:0},reply={_embedded:{records:[{sequence:199,closed_at:'1970-01-01T00:03:19Z'}]}},fetch=async()=>({ok:true,json:async()=>reply}),boundedJsonRead=async()=>reply,scheduleNet=()=>{},renderNet=()=>{},recordLatency=()=>{},breakerNote=()=>{};"+src+";pollNet(true);for(let i=0;i<12;i++)await Promise.resolve();return {seq:netState.seq,closedAt:netState.closedAt,ok:netState.ok,netInFlight};})()");
 const observed=await run();
 results.push({name:'Delayed older Horizon result cannot regress latest confirmed ledger',pass:observed.seq===200&&observed.closedAt===200000&&observed.ok===false&&observed.netInFlight===false,observed});
 let scriptIssues=[];for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/ig)){if(!/\bsrc=/.test(m[1]))try{new Function(m[2])}catch(e){scriptIssues.push(String(e))}}
 results.push({name:'All inline application JS parses',pass:scriptIssues.length===0,scriptIssues});
 const step5=html.slice(html.indexOf("async function srPrepare(){"),html.indexOf("/* Signed-vs-prepared",html.indexOf("async function srPrepare(){")));
 const schema=html.slice(html.indexOf("function validAccountData("),html.indexOf("function blendLineCapacity(",html.indexOf("function validAccountData(")));
 const runMalformed=new Function("return (async()=>{let rows=[],els={},SR={busy:false,phase:'idle',attempt:0},SR_PASSPHRASE='TEST',srEl=id=>els[id]||(els[id]={value:'GTEST',innerHTML:''}),normalizeAddr=x=>x,validAddr=()=>true,srInvalidate=()=>{},srSetPhase=phase=>SR.phase=phase,srSyncButtons=()=>{},loadingHtml=x=>x,srRow=(name,state,detail)=>({name,state,detail}),esc=String,srRenderPreflight=rs=>rows=rs.slice(),srWithTimeout=p=>p,ensureSdk=async()=>true,window={StellarSdk:{StrKey:{isValidEd25519PublicKey:()=>true},rpc:{Server:class{async getNetwork(){return {passphrase:'TEST'}}}}}},HORIZON='TESTHORIZON',SR_RPC_URL='testrpc',BLEND_USDC_ISSUER='B',fetchJson=async u=>u.endsWith('/')?{ok:true,j:{network_passphrase:'TEST'}}:{ok:true,status:200,j:{}},findBalance=()=>null,errLinksHtml=()=>'';"+schema+step5+";await srPrepare();return {rows,phase:SR.phase};})()");
 const m=await runMalformed();results.push({name:'Step 5 malformed HTTP 200 cannot confirm account existence',pass:m.phase==='idle'&&m.rows.some(x=>x.name==='Account exists on testnet'&&x.state==='FAIL')&&!m.rows.some(x=>x.name==='Account exists on testnet'&&x.state==='PASS'),observed:m});
 results.push({name:'Insufficient manual repay copy retains reserve-funded rescue explanation',pass:html.includes('Calling rescue(caller) does not need this balance; the reserve pays. Bounty receive headroom')});
 for(const x of results)console.log('ROOT_REGRESSION '+JSON.stringify(x));let fail=results.filter(x=>!x.pass);console.log('ROOT_REGRESSION_SUMMARY '+JSON.stringify({total:results.length,pass:results.length-fail.length,failed:fail}));assert.equal(fail.length,0);
}
main().catch(e=>{console.error(e);process.exitCode=1});
