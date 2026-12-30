'use strict';
const assert=require('node:assert/strict'),S=require('@stellar/stellar-sdk');
const code=require('fs').readFileSync('index.html','utf8');
const HORIZON='https://horizon-testnet.stellar.org';
const {swapUrl,bestRoute,buildSwap}=new Function('HORIZON',
 code.slice(code.indexOf('function normalizeAddr('),code.indexOf('window.lwChecks='))+
 code.slice(code.indexOf('function toStroops('),code.indexOf('function findBalance('))+
 code.slice(code.indexOf('function swapLimits('),code.indexOf('var swapWalletChanged='))+
 'return {swapUrl,bestRoute,buildSwap}')(HORIZON);
const issuer=label=>code.match(new RegExp('var '+label+'_USDC_ISSUER="(G[A-Z2-7]+)"'))[1];
const tokens=['native','USDC:'+issuer('BLEND'),'USDC:'+issuer('CIRCLE'),code.match(/EURC:G[A-Z2-7]{55}/)[0]];
const addr=S.Keypair.random().publicKey();
let count=0;
for(const from of tokens)for(const to of tokens){
 if(from===to)continue;
 for(const addLine of to==='native'?[false]:[false,true]){
  const tx=buildSwap(S,addr,'1',{from,to,value:'1',addLine,path:[],min:'0.1',expires:Date.now()+30000});
  const parsed=S.TransactionBuilder.fromXDR(tx.toXDR(),S.Networks.TESTNET);
  const op=parsed.operations.at(-1);
  assert.equal(op.destination,addr);
  assert.equal(op.sendAsset.toString(),from);
  assert.equal(op.destAsset.toString(),to);
  assert.equal(op.destMin,'0.1000000');
  assert.equal(parsed.fee,addLine?'200':'100');
  if(addLine)assert.equal(parsed.operations[0].line.toString(),to);
  count++;
 }
}
console.log(count,'offline unsigned transaction checks passed');
if(process.argv.includes('--live'))(async()=>{
 for(const key of tokens.slice(1))for(const [from,to] of [['native',key],[key,'native']]){
  const res=await fetch(swapUrl(from,to,'1'),{signal:AbortSignal.timeout(8000)});
  assert.equal(res.status,200);
  const rows=(await res.json())._embedded.records;
  console.log(from.slice(0,11),to.slice(0,11),rows.length?bestRoute(rows,'1',from,to).destination_amount:'no route');
 }
})();
