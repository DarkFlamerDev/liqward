// LiqWard judge fixture v2 on fixed WASM (testnet, 2026-12-27).
// Noah order 09:25 IST: judge position naye fixed WASM par dobara kholo.
// Purana judge fixture CCFV6D3S... untouched, historical rahega.
// Naya instance: 100 XLM / 30 USDC / reserve 10, config purani wali exact
// (phase1_demo.mjs set_config: trigger 12500 target 13500 cap100 cooldown60
//  emerg 11500/14500 floor0 bounty100bps cap0.1 maxAge1800 rolling500).
// Rescue submit NAHI hoga — sirf read-only simulation, rescue judge ke liye.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Keypair, TransactionBuilder, Networks, Operation, Address, rpc, nativeToScVal, scValToNative, hash, Asset } from '@stellar/stellar-sdk';
const RPC_URL='https://soroban-testnet.stellar.org';
const HORIZON='https://horizon-testnet.stellar.org';
const POOL='CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF';
const USDC='CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
const XLM='CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USDC_ISSUER='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
const OLD_JUDGE='CCFV6D3S6GKBO6UUSKM54KOTF6VCKMDWGWQCP2AC23C2JFXEHAO5ZYZD';
const EXPECTED_SHA='3fb50df2162c85dbfd8f8e06d2259ba5bd084f57d301971a9a5b3e5065368016';
const acct=JSON.parse(readFileSync(new URL('../.testnet-account.json',import.meta.url)));
const kp=Keypair.fromSecret(acct.secret||acct.secretKey||acct.seed);
const caller=Keypair.random();
const server=new rpc.Server(RPC_URL);
const wasm=readFileSync(new URL('./tmp-p0/liqward_keeper_p0fix.wasm',import.meta.url));
const wasmSha=createHash('sha256').update(wasm).digest('hex');
if(wasmSha!==EXPECTED_SHA) throw new Error('WASM SHA mismatch '+wasmSha);
const record={network:'stellar-testnet',phase:'judge-fixture-v2-fixed-wasm-2026-12-27',
 owner:kp.publicKey(),simCaller:caller.publicKey(),pool:POOL,usdcSac:USDC,xlmSac:XLM,
 wasmBytes:wasm.length,wasmSha256:wasmSha,wasmUploadTx:'cefc183f7ac8b8d850aa1a0541b89dff824512128a5be307bc3184df3ec48fca',
 oldJudgeFixtureHistorical:OLD_JUDGE,
 config:{triggerBps:12500,targetBps:13500,capStroops:'1000000000',cooldownSec:60,emergencyTriggerBps:11500,emergencyTargetBps:14500,reserveFloorStroops:'0',bountyBps:100,bountyCapStroops:'1000000',oracleMaxAgeSec:1800,rollingCapStroops:'50000000000'},
 position:{collateralXlm:'100',debtUsdc:'30',reserveUsdc:'10'},bindings:{},txs:{}};
const OUT=new URL('./DEPLOY_RECORD_JUDGE_V2_2026-12-27.json',import.meta.url);
const PROOF=new URL('../liqward-repo/proof/judge-fixture-v2-2026-12-27.json',import.meta.url);
const save=()=>{const s=JSON.stringify(record,null,2);writeFileSync(OUT,s);writeFileSync(PROOF,s);};
const invoke=(c,f,args)=>Operation.invokeContractFunction({contract:c,function:f,args});
const addr=a=>new Address(a).toScVal();
const i128=n=>nativeToScVal(BigInt(n),{type:'i128'});
const u32=n=>nativeToScVal(n,{type:'u32'});
const u64=n=>nativeToScVal(BigInt(n),{type:'u64'});
const ser=o=>JSON.parse(JSON.stringify(o,(k,v)=>typeof v==='bigint'?v.toString():v));
async function simTx(signerPub,op){
 const account=await server.getAccount(signerPub);
 const tx=new TransactionBuilder(account,{fee:'1000000',networkPassphrase:Networks.TESTNET})
  .addOperation(op).setTimeout(60).build();
 return server.simulateTransaction(tx);
}
async function read(contract,fn,args=[]){
 const sim=await simTx(kp.publicKey(),invoke(contract,fn,args));
 if(rpc.Api.isSimulationError(sim)) throw new Error(`${fn} sim fail: ${sim.error}`);
 return {value:scValToNative(sim.result.retval),ledger:sim.latestLedger};
}
async function send(signer,ops,label,{allowFail=false}={}){
 const account=await server.getAccount(signer.publicKey());
 let tx=new TransactionBuilder(account,{fee:'1000000',networkPassphrase:Networks.TESTNET}).addOperation(ops).setTimeout(120).build();
 const sim=await server.simulateTransaction(tx);
 if(rpc.Api.isSimulationError(sim)) throw new Error(`${label} sim fail: ${sim.error}`);
 tx=rpc.assembleTransaction(tx,sim).build(); tx.sign(signer);
 const sent=await server.sendTransaction(tx);
 if(sent.status==='ERROR') throw new Error(`${label} send fail`);
 let res; for(let i=0;i<40;i++){res=await server.getTransaction(sent.hash); if(res.status!=='NOT_FOUND')break; await new Promise(r=>setTimeout(r,2000));}
 console.log(label,res.status,sent.hash,'ledger',res.ledger);
 record.txs[label]={hash:sent.hash,ledger:res.ledger,status:res.status}; save();
 if(res.status!=='SUCCESS'&&!allowFail) throw new Error(`${label} on-chain fail ${sent.hash}`);
 return res;
}
async function classic(signer,ops,label){
 const account=await server.getAccount(signer.publicKey());
 const tx=new TransactionBuilder(account,{fee:'100000',networkPassphrase:Networks.TESTNET})
  .addOperation(ops).setTimeout(60).build();
 tx.sign(signer);
 const r=await fetch(HORIZON+'/transactions',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'tx='+encodeURIComponent(tx.toXDR())});
 const j=await r.json(); console.log(label,r.status,j.hash||'');
 const led=j.hash?await (await fetch(`${HORIZON}/transactions/${j.hash}`)).json().catch(()=>({})):{};
 record.txs[label]={hash:j.hash,ledger:led.ledger,status:r.ok?'SUCCESS':'FAILED'}; save();
 if(!r.ok) throw new Error(`${label} classic fail`);
 return j;
}
// bindings verify
const list=ser((await read(POOL,'get_reserve_list')).value);
record.bindings={reserveList:list,usdcIndex:list.indexOf(USDC),xlmIndex:list.indexOf(XLM)};
if(record.bindings.usdcIndex!==3||record.bindings.xlmIndex!==0) throw new Error('BINDING MISMATCH');
// purana judge read-only haal (untouched proof)
const oldHf=await read(OLD_JUDGE,'hf_info');
record.oldJudgeHfReadOnly={ledger:oldHf.ledger,hf:ser(oldHf.value),
 reserve:(await read(OLD_JUDGE,'get_reserve')).value.toString()};
console.log('old judge HF scaled',oldHf.value.hf_scaled,'reserve',record.oldJudgeHfReadOnly.reserve); save();
// naya instance fixed WASM hash se (upload pehle ho chuka)
const createRes=await send(kp,Operation.createCustomContract({address:new Address(kp.publicKey()),
 wasmHash:hash(wasm),
 constructorArgs:[addr(kp.publicKey()),addr(kp.publicKey()),addr(POOL),addr(USDC),addr(XLM),u32(3),u32(0)]}),'judgeV2Create');
const cid=Address.fromScVal(createRes.returnValue).toString();
record.contractId=cid; console.log('judgeV2 contractId',cid); save();
if(cid===OLD_JUDGE) throw new Error('collision, ruk gaya');
await send(kp,invoke(cid,'set_config',[addr(kp.publicKey()),u32(12500),u32(13500),i128(100_0000000),u64(60),u32(11500),u32(14500),i128(0),u32(100),i128(1_000000),u64(1800),i128(500_0000000)]),'judgeV2SetConfig');
await send(kp,invoke(cid,'deposit_reserve',[addr(kp.publicKey()),i128(10_0000000)]),'judgeV2DepositReserve10');
await send(kp,invoke(cid,'open_position',[addr(kp.publicKey()),i128(100_0000000),i128(30_0000000)]),'judgeV2Open100x30',{allowFail:true});
if(record.txs.judgeV2Open100x30.status!=='SUCCESS')
 await send(kp,invoke(cid,'open_position',[addr(kp.publicKey()),i128(100_0000000),i128(30_0000000)]),'judgeV2OpenRetry');
// READY verify read-only
const hf=await read(cid,'hf_info');
record.hfAtOpen={ledger:hf.ledger,...ser(hf.value)};
record.reserveAtOpen=(await read(cid,'get_reserve')).value.toString();
record.vaultUsdcAtOpen=(await read(USDC,'balance',[addr(cid)])).value.toString();
const nowSec=Math.floor(Date.now()/1000);
record.oracleAgeSecAtCheck={xlm:nowSec-Number(hf.value.xlm_price_ts),usdc:nowSec-Number(hf.value.usdc_price_ts),checkedAtUtc:new Date().toISOString()};
console.log('HF scaled',hf.value.hf_scaled,'debt',hf.value.debt_underlying.toString(),'reserve',record.reserveAtOpen,'oracleAge',record.oracleAgeSecAtCheck);
save();
// rescue simulation: fresh caller, friendbot + trustline, sirf simulate
const fb=await fetch(`https://friendbot.stellar.org/?addr=${caller.publicKey()}`);
record.friendbotStatus=fb.status; console.log('friendbot caller',fb.status); save();
await classic(caller,Operation.changeTrust({asset:new Asset('USDC',USDC_ISSUER)}),'simCallerTrustline');
const sim=await simTx(caller.publicKey(),invoke(cid,'rescue',[addr(caller.publicKey())]));
if(rpc.Api.isSimulationError(sim)){
 record.rescueSimulation={ok:false,ledger:sim.latestLedger,error:String(sim.error).slice(0,500)};
 console.log('rescue sim FAIL',record.rescueSimulation.error);
}else{
 record.rescueSimulation={ok:true,ledger:sim.latestLedger,
  returnValue:ser(scValToNative(sim.result.retval)),
  minResourceFee:sim.minResourceFee};
 console.log('rescue sim OK ledger',sim.latestLedger,'retval',JSON.stringify(record.rescueSimulation.returnValue));
}
record.note='Judge fixture v2 live on fixed WASM: HF trigger 1.25 se neeche, reserve 10 USDC prefunded, rescue judge ke liye bacha hai (simulation only, submit nahi hua). Purana fixture '+OLD_JUDGE+' historical, untouched.';
save();
console.log('JUDGE V2 DONE',cid,'HF',hf.value.hf_scaled);
