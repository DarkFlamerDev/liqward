// Public read-only snapshot of the existing closed V3 demonstration, no signatures or submission.
const sdk=require("@stellar/stellar-sdk"),fs=require("node:fs");
const rec=JSON.parse(fs.readFileSync("contracts/DEPLOY_RECORD_V3.json","utf8"));
const server=new sdk.rpc.Server("https://soroban-testnet.stellar.org",{allowHttp:false});
const clean=(x)=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v.toString():v));
(async()=>{
 const src=await server.getAccount(rec.owner);
 const latest=await server.getLatestLedger();
 const calls=[
  {name:"hf_info",id:rec.contractId,args:[]},
  {name:"get_reserve",id:rec.contractId,args:[]},
  {name:"get_config",id:rec.contractId,args:[]},
  {name:"rolling_spent_24h",id:rec.contractId,args:[]},
  {name:"is_paused",id:rec.contractId,args:[]},
  {name:"get_owner",id:rec.contractId,args:[]},
  {name:"get_positions",id:rec.pool,args:[sdk.Address.fromString(rec.contractId).toScVal()]},
  {name:"get_reserve_usdc",method:"get_reserve",id:rec.pool,args:[sdk.Address.fromString(rec.usdcSac).toScVal()]},
  {name:"get_reserve_xlm",method:"get_reserve",id:rec.pool,args:[sdk.Address.fromString(rec.xlmSac).toScVal()]}
 ];
 let results=[];
 for(const call of calls){
  const account=new sdk.Account(rec.owner,src.sequenceNumber());
  const tx=new sdk.TransactionBuilder(account,{networkPassphrase:sdk.Networks.TESTNET,fee:"100"})
    .addOperation(new sdk.Contract(call.id) .call(call.method||call.name,...call.args)).setTimeout(45).build();
  try{
    const res=await server.simulateTransaction(tx);
    if(sdk.rpc.Api.isSimulationSuccess(res)&&res.result?.retval){
      results.push({name:call.name,contract:call.id,ok:true,ledger:res.latestLedger,value:clean(sdk.scValToNative(res.result.retval)),rawScVal:res.result.retval.toXDR("base64")});
    }else results.push({name:call.name,contract:call.id,ok:false,ledger:res.latestLedger,error:String(res.error||"No result")});
  }catch(e){results.push({name:call.name,contract:call.id,ok:false,error:String(e)});}
 }
 const create=await fetch("https://horizon-testnet.stellar.org/transactions/"+rec.txs.createContract.hash,{signal:AbortSignal.timeout(15000)}).then(r=>{if(!r.ok)throw Error("Horizon "+r.status);return r.json()});
 if(!create.successful||create.ledger!==rec.txs.createContract.ledger)throw Error("create tx mismatch");
 const tx=sdk.TransactionBuilder.fromXDR(create.envelope_xdr,sdk.Networks.TESTNET);
 const op=tx.operations.find(x=>x.type==="invokeHostFunction");
 const v=op?.func?.value();
 const args=typeof v?.constructorArgs==="function"?v.constructorArgs().map(x=>clean(sdk.scValToNative(x))):null;
 const lk=sdk.xdr.LedgerKey.contractData(new sdk.xdr.LedgerKeyContractData({contract:sdk.Address.fromString(rec.contractId).toScAddress(),key:sdk.xdr.ScVal.scvLedgerKeyContractInstance(),durability:sdk.xdr.ContractDataDurability.persistent()}));
 const instance=await server.getLedgerEntries(lk);
 const stored=instance.entries[0]?.val?.contractData()?.val()?.instance()?.storage();
 const bindings={};
 for(const entry of stored||[]){const k=clean(sdk.scValToNative(entry.key()));const name=Array.isArray(k)?k[0]:k;if(["Pool","Usdc","Xlm","UsdcReserveIndex","XlmReserveIndex"].includes(name))bindings[name]=clean(sdk.scValToNative(entry.val()));}
 const usdc=results.find(x=>x.name==="get_reserve_usdc")?.value,xlm=results.find(x=>x.name==="get_reserve_xlm")?.value;
 const bindingCheck={constructorArgs:args,currentStorage:bindings,instanceLedger:instance.latestLedger,poolUSDC:{asset:usdc?.asset,index:usdc?.config?.index},poolXLM:{asset:xlm?.asset,index:xlm?.config?.index}};
 const result={bindingCheck,capturedAt:new Date().toISOString(),network:"TESTNET",contract:rec.contractId,latestLedger:clean(latest),results,scope:"All requests were unsigned read-only simulations; no transaction submitted. Values are snapshot, use own fresh data. No-debt HF sentinel u32::MAX must be shown as closed/idle, never infinity or green active. If hf_info fails stale/missing, keep separate position/reserve reads and show unavailable."};
 fs.mkdirSync("rpc-snapshot",{recursive:true});fs.writeFileSync("rpc-snapshot/current-v3.json",JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
