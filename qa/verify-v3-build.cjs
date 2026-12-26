// Read-only: recover existing V3 uploaded Wasm from public Horizon and verify the current instance.
const {xdr,Address}=require("@stellar/stellar-sdk");
const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const record=JSON.parse(fs.readFileSync("contracts/DEPLOY_RECORD_V3.json","utf8"));
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
async function getJSON(url,options={}){const r=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error("HTTP "+r.status+" "+url);return r.json()}
(async()=>{
const evidence={contractId:record.contractId,recordedWasmBytes:record.wasmBytes,checks:[]};
const txh=record.txs.uploadWasm.hash;
const tx=await getJSON("https://horizon-testnet.stellar.org/transactions/"+txh);
assert(tx.successful===true&&tx.hash===txh&&tx.ledger===record.txs.uploadWasm.ledger);
const envelope=xdr.TransactionEnvelope.fromXDR(tx.envelope_xdr,"base64");
const hf=envelope.v1().tx().operations().find(op=>op.body().switch().name==="invokeHostFunction").body().invokeHostFunctionOp().hostFunction();
assert.equal(hf.switch().name,"hostFunctionTypeUploadContractWasm");
const wasm=Buffer.from(hf.wasm());const uploadedHash=sha(wasm);
fs.mkdirSync("provenance",{recursive:true});
fs.writeFileSync("provenance/deployed-upload.wasm",wasm);
evidence.upload={txHash:txh,ledger:tx.ledger,length:wasm.length,sha256:uploadedHash};
evidence.checks.push("public Horizon upload confirmed, bytecode SHA256 extracted");
try {
 const key=xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({contract:Address.fromString(record.contractId).toScAddress(),key:xdr.ScVal.scvLedgerKeyContractInstance(),durability:xdr.ContractDataDurability.persistent()}));
 const rpc=await getJSON("https://soroban-testnet.stellar.org",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"getLedgerEntries",params:{keys:[key.toXDR("base64")]}})});
 assert(!rpc.error&&rpc.result.entries.length===1);
 const entry=xdr.LedgerEntryData.fromXDR(rpc.result.entries[0].xdr,"base64");
 const instanceHash=Buffer.from(entry.contractData().val().instance().executable().wasmHash()).toString("hex");
 evidence.currentInstance={latestLedger:rpc.result.latestLedger,wasmHash:instanceHash,matchesUpload:instanceHash===uploadedHash};
 assert.equal(instanceHash,uploadedHash);
 evidence.checks.push("current guardian contract instance points to same uploaded Wasm");
}catch(e){evidence.currentInstance={error:String(e),verified:false};}
evidence.localBuilds=process.argv.slice(2).filter(f=>fs.existsSync(f)).map(f=>{let b=fs.readFileSync(f);return {path:f,bytes:b.length,sha256:sha(b),matchesHistoricalUpload:sha(b)===uploadedHash}});

// Compare raw section payloads, distinguishing metadata from executable code.
function sections(buf){
 assert.equal(buf.subarray(0,4).toString("hex"),"0061736d");
 let pos=8, out=[];
 function varuint(limit){let v=0,shift=0;while(pos<limit){let b=buf[pos++];v+=(b&127)*2**shift;if(!(b&128))return v;shift+=7;if(shift>35)throw Error("bad leb128");}throw Error("truncated leb128");}
 while(pos<buf.length){let id=buf[pos++],len=varuint(buf.length),start=pos,end=start+len;if(end>buf.length)throw Error("truncated section");let name=null,customText=null;
  if(id===0){let n=varuint(end);name=buf.subarray(pos,pos+n).toString("utf8");pos+=n;const b=buf.subarray(pos,end);customText=b.length<=256?b.toString("utf8").replace(/[^\x20-\x7e]/g,"."):null;}
  out.push({id,name,len,offset:start,sha256:sha(buf.subarray(start,end)),...(customText!==null?{customText}: {})});pos=end;
 }return out;
}
const oldSections=sections(wasm);
evidence.sectionComparisons=evidence.localBuilds.map(b=>{
 const newSections=sections(fs.readFileSync(b.path));
 const a=oldSections.filter(x=>x.id!==0), z=newSections.filter(x=>x.id!==0);
 const rebuilt=fs.readFileSync(b.path);const delta=[];
 for(let i=0;i<a.length;i++){const f=a[i],g=z[i];if(!g||f.id!==g.id||f.sha256===g.sha256)continue;
  const x=wasm.subarray(f.offset,f.offset+f.len),y=rebuilt.subarray(g.offset,g.offset+g.len),ranges=[];let count=0,cur=null;
  for(let j=0;j<Math.min(x.length,y.length);j++){if(x[j]!==y[j]){count++;if(cur&&cur.end===j)cur.end=j+1;else{cur={start:j,end:j+1};ranges.push(cur)}}else cur=null}
  delta.push({id:f.id,oldSize:x.length,newSize:y.length,differingBytesInCommonLength:count,rangeCount:ranges.length,firstRanges:ranges.slice(0,20).map(q=>({...q,old:x.subarray(q.start,q.end).toString("hex"),new:y.subarray(q.start,q.end).toString("hex")})),...(f.id===11?{oldUniqueAscii:[...new Set(x.toString("latin1").match(/[ -~]{5,}/g)||[])].filter(t=>!y.includes(Buffer.from(t,"latin1"))).slice(0,30),newUniqueAscii:[...new Set(y.toString("latin1").match(/[ -~]{5,}/g)||[])].filter(t=>!x.includes(Buffer.from(t,"latin1"))).slice(0,30)}:{})});
 }

 return {path:b.path,delta,nonCustomSectionsEqual:JSON.stringify(a)===JSON.stringify(z),historicalSections:oldSections,rebuiltSections:newSections,
   differingNonCustom:a.filter((x,i)=>JSON.stringify(x)!==JSON.stringify(z[i])).map(x=>x.id)};
});

evidence.scope="Hash match is build identity evidence, not an independent security audit. A mismatch means historic build is not reproduced with this toolchain.";
fs.writeFileSync("provenance/comparison.json",JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
