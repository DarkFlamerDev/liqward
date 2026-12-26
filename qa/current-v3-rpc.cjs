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
  {name:"get_positions",id:rec.pool,args:[sdk.Address.fromString(rec.contractId).toScVal()]}
 ];
 let results=[];
 for(const call of calls){
  const account=new sdk.Account(rec.owner,src.sequenceNumber());
  const tx=new sdk.TransactionBuilder(account,{networkPassphrase:sdk.Networks.TESTNET,fee:"100"})
    .addOperation(new sdk.Contract(call.id).call(call.name,...call.args)).setTimeout(45).build();
  try{
    const res=await server.simulateTransaction(tx);
    if(sdk.rpc.Api.isSimulationSuccess(res)&&res.result?.retval){
      results.push({name:call.name,contract:call.id,ok:true,ledger:res.latestLedger,value:clean(sdk.scValToNative(res.result.retval)),rawScVal:res.result.retval.toXDR("base64")});
    }else results.push({name:call.name,contract:call.id,ok:false,ledger:res.latestLedger,error:String(res.error||"No result")});
  }catch(e){results.push({name:call.name,contract:call.id,ok:false,error:String(e)});}
 }
 const result={capturedAt:new Date().toISOString(),network:"TESTNET",contract:rec.contractId,latestLedger:clean(latest),results,scope:"All requests were unsigned read-only simulations; no transaction submitted. Values are snapshot, use own fresh data. No-debt HF sentinel u32::MAX must be shown as closed/idle, never infinity or green active. If hf_info fails stale/missing, keep separate position/reserve reads and show unavailable."};
 fs.mkdirSync("rpc-snapshot",{recursive:true});fs.writeFileSync("rpc-snapshot/current-v3.json",JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
