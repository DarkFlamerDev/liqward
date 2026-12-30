// Run once with a fresh Testnet-only owner, never a personal key.
const S=require('@stellar/stellar-sdk'),fs=require('fs'),assert=require('node:assert/strict');
const rpc=new S.rpc.Server("https://soroban-testnet.stellar.org");
const horizon=new S.Horizon.Server("https://horizon-testnet.stellar.org");
const pool="CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF";
const usd=new S.Asset('USDC','GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56');
const networkPassphrase=S.Networks.TESTNET;
const sc=(n,type)=>S.nativeToScVal(BigInt(n),{type}),addr=a=>new S.Address(a).toScVal();
const u=n=>S.nativeToScVal(n,{type:"u32"}),i=n=>sc(n*10000000,'i128'),l=n=>sc(n,'u64');
const op=(contract,fn,args=[])=>S.Operation.invokeContractFunction({contract,function:fn,args});
const sleep=t=>new Promise(r=>setTimeout(r,t));
const key=S.Keypair.random(),owner=key.publicKey(),a=addr(owner);
const record={owner,contracts:[],transactions:[]};
function save(){fs.writeFileSync(process.argv[3],JSON.stringify(record,null,2)+'\n')}
async function run(operation,label,read=false){
 console.log("Starting",label);const src=await rpc.getAccount(owner);
 let tx=new S.TransactionBuilder(src,{fee:'100',networkPassphrase}).addOperation(operation).setTimeout(90).build();
 const sim=await rpc.simulateTransaction(tx);
 if(!S.rpc.Api.isSimulationSuccess(sim))throw Error(label+' '+(sim.error||'no simulation').slice(0,600));
 if(read)return S.scValToNative(sim.result.retval);
 tx=S.rpc.assembleTransaction(tx,sim).build();tx.sign(key);
 const submitted=await rpc.sendTransaction(tx);
 assert.ok(['PENDING','DUPLICATE'].includes(submitted.status),label+' '+submitted.status);
 for(let j=0;j<45;j++){
  await sleep(1800);let response=await fetch('https://horizon-testnet.stellar.org/transactions/'+submitted.hash);
  if(!response.ok)continue;
  let res=await response.json();assert.equal(res.hash,submitted.hash);
  res.status=res.successful?'SUCCESS':'FAILED';
  if(res.status==='NOT_FOUND')continue;
  console.log(label,res.status,submitted.hash);
  assert.equal(res.status,'SUCCESS');
  record.transactions.push({label,hash:submitted.hash,ledger:res.ledger});save();
  return S.scValToNative(sim.result.retval)
 }
 throw Error('Check '+submitted.hash);
}
async function main(){
 const wasm=fs.readFileSync(process.argv[2]);record.wasm=S.hash(wasm).toString('hex');
 assert.equal((await rpc.getNetwork()).passphrase,networkPassphrase);
 assert.equal((await (await fetch('https://horizon-testnet.stellar.org')).json()).network_passphrase,networkPassphrase);
 const fb=await fetch('https://friendbot.stellar.org/?addr='+owner);
 assert.ok(fb.ok,'Friendbot '+fb.status);
 const tx=new S.TransactionBuilder(await horizon.loadAccount(owner),{fee:'100',networkPassphrase}).addOperation(S.Operation.changeTrust({asset:usd})).setTimeout(60).build();
 tx.sign(key);assert.ok((await horizon.submitTransaction(tx)).successful);
 await sleep(2000);
 const code=await run(S.Operation.uploadContractWasm({wasm}),'upload');
 assert.equal(Buffer.from(code).toString('hex'),record.wasm);
 for(let j=0;j<3;j++){
  const id=await run(S.Operation.createCustomContract({address:new S.Address(owner),wasmHash:S.hash(wasm),constructorArgs:[a,a,addr(pool),addr(usd.contractId(networkPassphrase)),addr(S.Asset.native().contractId(networkPassphrase)),u(3),u(0)]}),'create');
  assert.ok(S.StrKey.isValidContract(id));record.contracts.push(id);save();console.log(id);
  await run(op(id,'set_config',[a,u(12500),u(13500),i(100),l(60),u(11500),u(14500),i(0),u(0),i(0),l(1800),i(500)]),'configure');
  await run(op(id,'open_position',[a,i(100),i(30)]),'open');
  await run(op(id,'deposit_reserve',[a,i(15)]),'reserve');
  console.log('HF',(await run(op(id,'hf_info'),'hf',true)).hf_scaled);
  await run(op(id,'reserve_demo',[a]),'check',true);
  if(!j){
   await run(op(id,'reserve_demo',[a]),'book');
   let [,until]=await run(op(id,'booking'),'booking',true);
   await assert.rejects(run(op(id,'rescue',[addr(S.Keypair.random().publicKey()),l(until)]),'foreign',true),/Error\(Contract, #3\)/);
   await run(op(id,'rescue',[a,l(until)]),'rescue');
   console.log('post HF',(await run(op(id,'hf_info'),'hf',true)).hf_scaled);
  }
 }
 const [,ready,now]=await run(op(record.contracts[0],'booking'),'cooldown',true);
 if(ready>=now)await sleep(Number(ready-now+8n)*1000);
 console.log("refill simulation",await run(op(record.contracts[0],'reserve_demo',[a]),'refill',true));
}
main().catch(e=>{console.error(e.stack?.split("\n").slice(0,10).join("\n"));process.exitCode=1});
