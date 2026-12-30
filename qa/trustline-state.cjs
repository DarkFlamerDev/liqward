'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync('index.html','utf8');
const part=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)+1));
const key={publicKey:()=> 'wallet'};
let kp=key,reads=0,writes=0,reply;
const account={balances:[]};
const hash='a'.repeat(64);
const tx={sign(){},hash:()=>Buffer.from(hash,'hex')};
const sdk={
  Horizon:{Server:class {
    async loadAccount(){reads++;return account;}
    async submitTransaction(){writes++;return reply;}
  }},
  Networks:{},Operation:{changeTrust(){}},Asset:class {},
  TransactionBuilder:class {addOperation(){return this}setTimeout(){return this}build(){return tx}}
};
const ctx=vm.createContext({window:{StellarSdk:sdk,__lwNet:'testnet',__lwGuardWrite:()=>true},
  BLEND_USDC_ISSUER:'blend',HORIZON:'mock',ensureSdk:async()=>true,lwInstantKp:()=>kp,
  setTimeout,clearTimeout});
vm.runInContext(part('function toStroops(','/* Account JSON')+
 part('function blendLineCapacity(','function capacityDescription(')+
 part('function srWithTimeout(','\n}')+'}\n'+
 part('function lwAddTrustline(','function lwTrustlineDone('),ctx);
(async()=>{
  const line={asset_code:'USDC',asset_issuer:'blend',is_authorized:false,balance:'5',limit:'5',selling_liabilities:'0',buying_liabilities:'0'};
  account.balances=[line];
  await assert.rejects(ctx.lwAddTrustline(key),/capacity/);
  line.is_authorized=true;
  await assert.rejects(ctx.lwAddTrustline(key),/capacity/);
  line.limit='6';
  assert.equal((await ctx.lwAddTrustline(key)).already,true);
  account.balances=[];
  kp=null;
  await assert.rejects(ctx.lwAddTrustline(key),/changed/);
  assert.equal(reads,3);assert.equal(writes,0);
  kp=key;
  reply={successful:true,hash:'wrong'};
  await assert.rejects(ctx.lwAddTrustline(key,3),/Unverified/);
  assert.equal(writes,1);
  reply={successful:true,hash};
  assert.equal((await ctx.lwAddTrustline(key)).hash,hash);
  console.log('6 offline trustline cases passed');
})().catch(e=>{console.error(e);process.exitCode=1});
