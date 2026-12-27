// LiqWard owner-exit surplus P0 on-chain proof (testnet, 2026-12-27).
// Noah order: naya contract deploy + surplus proof. Judge fixture untouched.
// Do fresh contract, dono me reserve 10 / debt 30 / stranger surplus 40 (> debt):
//  A exact-debt repay, B overpay 35. Dono me debt 0, surplus untouched, close 100 XLM.
// Secret sirf .testnet-account.json se, kabhi print nahi.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Keypair, TransactionBuilder, Networks, Operation, Address, rpc, nativeToScVal, scValToNative, hash, Asset } from '@stellar/stellar-sdk';
const RPC_URL='https://soroban-testnet.stellar.org';
const HORIZON='https://horizon-testnet.stellar.org';
const POOL='CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF';
const USDC='CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
const XLM='CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USDC_ISSUER='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
const JUDGE='CCFV6D3S6GKBO6UUSKM54KOTF6VCKMDWGWQCP2AC23C2JFXEHAO5ZYZD';
const acct=JSON.parse(readFileSync(new URL('../.testnet-account.json',import.meta.url)));
const kp=Keypair.fromSecret(acct.secret||acct.secretKey||acct.seed);
const stranger=Keypair.random();
const server=new rpc.Server(RPC_URL);
const wasm=readFileSync(new URL('./tmp-p0/liqward_keeper_p0fix.wasm',import.meta.url));
const wasmSha=createHash('sha256').update(wasm).digest('hex');
const record={network:'stellar-testnet',phase:'owner-exit-surplus-proof-2026-12-27',
 sourceCommit:'c1601077131871bf2ce5ff5475590d1c87648cee',tests:'cargo test --offline --lib 31/31 PASS',
 owner:kp.publicKey(),stranger:stranger.publicKey(),pool:POOL,usdcSac:USDC,xlmSac:XLM,
 wasmBytes:wasm.length,wasmSha256:wasmSha,judgeFixtureUntouched:JUDGE,bindings:{},txs:{},cases:{}};
const OUT=new URL('./DEPLOY_RECORD_SURPLUS_PROOF_2026-12-27.json',import.meta.url);
const PROOF=new URL('../liqward-repo/proof/owner-exit-surplus-proof-2026-12-27.json',import.meta.url);
const save=()=>{const s=JSON.stringify(record,null,2);writeFileSync(OUT,s);writeFileSync(PROOF,s);};
const invoke=(c,f,args)=>Operation.invokeContractFunction({contract:c,function:f,args});
const addr=a=>new Address(a).toScVal();
const i128=n=>nativeToScVal(BigInt(n),{type:'i128'});
const u32=n=>nativeToScVal(n,{type:'u32'});
const u64=n=>nativeToScVal(BigInt(n),{type:'u64'});
const ser=o=>JSON.parse(JSON.stringify(o,(k,v)=>typeof v==='bigint'?v.toString():v));
async function read(contract,fn,args=[]){
 const account=await server.getAccount(kp.publicKey());
 const tx=new TransactionBuilder(account,{fee:'100000',networkPassphrase:Networks.TESTNET})
  .addOperation(invoke(contract,fn,args)).setTimeout(60).build();
 const sim=await server.simulateTransaction(tx);
 if(rpc.Api.isSimulationError(sim)) throw new Error(`${fn} sim fail: ${sim.error}`);
 return scValToNative(sim.result.retval);
}
const vaultUsdc=async cid=>(await read(USDC,'balance',[addr(cid)])).toString();
async function horizonBalances(a){
 const j=await (await fetch(`${HORIZON}/accounts/${a}`)).json();
 const b={}; for(const x of j.balances||[]) b[x.asset_code||'XLM']=x.balance; return b;
}
async function send(signer,ops,label,bucket,{allowFail=false}={}){
 const account=await server.getAccount(signer.publicKey());
 let tx=new TransactionBuilder(account,{fee:'1000000',networkPassphrase:Networks.TESTNET}).addOperation(ops).setTimeout(120).build();
 const sim=await server.simulateTransaction(tx);
 if(rpc.Api.isSimulationError(sim)) throw new Error(`${label} sim fail: ${sim.error}`);
 tx=rpc.assembleTransaction(tx,sim).build(); tx.sign(signer);
 const sent=await server.sendTransaction(tx);
 if(sent.status==='ERROR') throw new Error(`${label} send fail`);
 let res; for(let i=0;i<40;i++){res=await server.getTransaction(sent.hash); if(res.status!=='NOT_FOUND')break; await new Promise(r=>setTimeout(r,2000));}
 console.log(label,res.status,sent.hash,'ledger',res.ledger);
 bucket.txs[label]={hash:sent.hash,ledger:res.ledger,status:res.status}; save();
 if(res.status!=='SUCCESS'&&!allowFail) throw new Error(`${label} on-chain fail ${sent.hash}`);
 return res;
}
async function classic(signer,ops,label,bucket){
 const account=await server.getAccount(signer.publicKey());
 const tx=new TransactionBuilder(account,{fee:'100000',networkPassphrase:Networks.TESTNET})
  .addOperation(ops).setTimeout(60).build();
 tx.sign(signer);
 const r=await fetch(HORIZON+'/transactions',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'tx='+encodeURIComponent(tx.toXDR())});
 const j=await r.json(); console.log(label,r.status,j.hash||JSON.stringify(j).slice(0,200));
 const led=j.hash?await (await fetch(`${HORIZON}/transactions/${j.hash}`)).json().catch(()=>({})):{};
 bucket.txs[label]={hash:j.hash,ledger:led.ledger,status:r.ok?'SUCCESS':'FAILED'}; save();
 if(!r.ok) throw new Error(`${label} classic fail`);
 return j;
}
// bindings
const list=ser(await read(POOL,'get_reserve_list'));
record.bindings={reserveList:list,usdcIndex:list.indexOf(USDC),xlmIndex:list.indexOf(XLM)};
if(record.bindings.usdcIndex!==3||record.bindings.xlmIndex!==0) throw new Error('BINDING MISMATCH');
console.log('bindings OK USDC=3 XLM=0, wasm',wasm.length,wasmSha);
record.ownerBalancesStart=await horizonBalances(kp.publicKey()); save();
// stranger fund + trustline + owner se 85 USDC (surplus bhejne ke liye)
const fb=await fetch(`https://friendbot.stellar.org/?addr=${stranger.publicKey()}`);
console.log('friendbot stranger',fb.status); record.friendbotStatus=fb.status; save();
await classic(stranger,Operation.changeTrust({asset:new Asset('USDC',USDC_ISSUER)}),'strangerTrustline',record);
await classic(kp,Operation.payment({destination:stranger.publicKey(),asset:new Asset('USDC',USDC_ISSUER),amount:'85'}),'ownerFundStranger85Usdc',record);
// wasm upload
await send(kp,Operation.uploadContractWasm({wasm}),'uploadWasmP0Fix',record);
async function makeCase(key,label){
 const bucket={txs:{}}; record.cases[key]=bucket;
 const createRes=await send(kp,Operation.createCustomContract({address:new Address(kp.publicKey()),
  wasmHash:hash(wasm),
  constructorArgs:[addr(kp.publicKey()),addr(kp.publicKey()),addr(POOL),addr(USDC),addr(XLM),u32(3),u32(0)]}),label+'Create',bucket);
 const cid=Address.fromScVal(createRes.returnValue).toString();
 bucket.contractId=cid; console.log(label,'contractId',cid); save();
 if(cid===JUDGE) throw new Error('judge fixture collision, ruk gaya');
 await send(kp,invoke(cid,'set_config',[addr(kp.publicKey()),u32(12500),u32(13500),i128(100_0000000),u64(60),u32(11500),u32(14500),i128(0),u32(100),i128(1_000000),u64(1800),i128(500_0000000)]),label+'SetConfig',bucket);
 await send(kp,invoke(cid,'deposit_reserve',[addr(kp.publicKey()),i128(10_0000000)]),label+'DepositReserve10',bucket);
 await send(kp,invoke(cid,'open_position',[addr(kp.publicKey()),i128(100_0000000),i128(30_0000000)]),label+'Open100x30',bucket,{allowFail:true});
 if(bucket.txs[label+'Open100x30'].status!=='SUCCESS')
  await send(kp,invoke(cid,'open_position',[addr(kp.publicKey()),i128(100_0000000),i128(30_0000000)]),label+'OpenRetry',bucket);
 bucket.hfAtOpen=ser(await read(cid,'hf_info'));
 bucket.reserveAtOpen=(await read(cid,'get_reserve')).toString();
 bucket.vaultUsdcAtOpen=await vaultUsdc(cid);
 // stranger unsolicited surplus 40 USDC seedha vault me
 await send(stranger,invoke(USDC,'transfer',[addr(stranger.publicKey()),addr(cid),i128(40_0000000)]),label+'StrangerSurplus40',bucket);
 bucket.vaultUsdcAfterSurplus=await vaultUsdc(cid);
 bucket.reserveAfterSurplus=(await read(cid,'get_reserve')).toString();
 bucket.hfAfterSurplus=ser(await read(cid,'hf_info'));
 bucket.ownerBalancesBeforeRepay=await horizonBalances(kp.publicKey());
 console.log(label,'vault after surplus',bucket.vaultUsdcAfterSurplus,'reserve',bucket.reserveAfterSurplus,'debt',bucket.hfAfterSurplus.debt_underlying);
 save(); return {cid,bucket};
}
async function finishCase(key,label,cid,bucket,repayAmount,repayLabel){
 bucket.repayAmount=repayAmount.toString();
 const res=await send(kp,invoke(cid,'owner_repay',[addr(kp.publicKey()),i128(repayAmount)]),repayLabel,bucket);
 bucket.netSpent=scValToNative(res.returnValue).toString();
 bucket.hfAfterRepay=ser(await read(cid,'hf_info'));
 bucket.vaultUsdcAfterRepay=await vaultUsdc(cid);
 bucket.reserveAfterRepay=(await read(cid,'get_reserve')).toString();
 bucket.ownerBalancesAfterRepay=await horizonBalances(kp.publicKey());
 console.log(label,'netSpent',bucket.netSpent,'debtAfter',bucket.hfAfterRepay.debt_underlying,'vault',bucket.vaultUsdcAfterRepay);
 save();
 await send(kp,invoke(cid,'close_position',[addr(kp.publicKey()),i128(100_0000000)]),label+'Close100',bucket,{allowFail:true});
 if(bucket.txs[label+'Close100'].status!=='SUCCESS')
  await send(kp,invoke(cid,'close_position',[addr(kp.publicKey()),i128(100_0000000)]),label+'CloseRetry',bucket);
 bucket.hfAfterClose=ser(await read(cid,'hf_info'));
 bucket.vaultUsdcAfterClose=await vaultUsdc(cid);
 bucket.reserveAfterClose=(await read(cid,'get_reserve')).toString();
 bucket.ownerBalancesAfterClose=await horizonBalances(kp.publicKey());
 save();
}
// Case A exact-debt repay
const A=await makeCase('exactRepay','exact');
const debtA=BigInt(A.bucket.hfAfterSurplus.debt_underlying);
await finishCase('exactRepay','exact',A.cid,A.bucket,debtA+1000n,'exactOwnerRepayDebtPlusDust');
// Case B overpay 35
const B=await makeCase('overpay','overpay');
await finishCase('overpay','overpay',B.cid,B.bucket,35_0000000n,'overpayOwnerRepay35');
record.ownerBalancesEnd=await horizonBalances(kp.publicKey());
record.strangerBalancesEnd=await horizonBalances(stranger.publicKey());
save();
console.log('PROOF DONE exact',A.cid,'overpay',B.cid);
