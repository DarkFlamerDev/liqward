const assert=require('node:assert/strict'),S=require('@stellar/stellar-sdk');
const source=require('node:fs').readFileSync('index.html','utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const impact=new Function(extract('function stroopsToStr(','function findBalance(')+extract('function rescueImpact(','async function srPrepare(')+'return rescueImpact')();
const contract='CD6QHCPSEUI2LKK7WWATN5COPEUDZUCIT4HRMZ4B2MLBEWQC6EYVZKQX';
const caller='GDCM2A3N4RI4LWXHE5IHUQKMFH67RTVPZNSHEEHFO22ALYJM4MIFGLFR';
const x=S.xdr;
const data=x.ScVal.scvVec([x.ScVal.scvU32(11970),x.ScVal.scvU32(13501),
  ...[34033825n,340338n,65625837n].map(v=>S.nativeToScVal(v,{type:'i128'}))]);
const event=new x.ContractEvent({ext:new x.ExtensionPoint(0),contractId:S.StrKey.decodeContract(contract),
 type:x.ContractEventType.contract(),body:new x.ContractEventBody(0,new x.ContractEventV0({
 topics:[x.ScVal.scvSymbol('rescue'),S.Address.fromString(caller).toScVal()],data}))});
const ok=new x.DiagnosticEvent({inSuccessfulContractCall:true,event});
const test=(events,c=contract,a=caller,v=65625837n)=>impact(S,{events},c,a,v);
assert.match(test([ok]),/3.4033825 Blend USDC .*0.0340338 Blend USDC .*1.1970 → 1.3501/);
for(const output of [test([ok,ok]),test([ok],'other'),test([ok],contract,'other'),test([ok],contract,caller,1n),test([]),test([{}]),test(null),test([new x.DiagnosticEvent({inSuccessfulContractCall:false,event})])])assert.match(output,/unavailable/);
console.log('9 rescue impact event checks passed');
