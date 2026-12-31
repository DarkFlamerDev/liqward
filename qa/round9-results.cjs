// Execute UI result handlers with a local unsigned fee bump and synthetic ledger times.
const assert=require('node:assert/strict'),S=require('@stellar/stellar-sdk');
const s=require('fs').readFileSync('index.html','utf8');
const fields={},get=id=>fields[id]??={addEventListener(k,fn){this[k]=fn}};
const src=S.StrKey.encodeEd25519PublicKey(Buffer.alloc(32,1)),payer=S.StrKey.encodeEd25519PublicKey(Buffer.alloc(32,2));
const inner=new S.TransactionBuilder(new S.Account(src,'5'),{fee:'100',networkPassphrase:S.Networks.TESTNET})
 .addOperation(S.Operation.payment({destination:payer,asset:S.Asset.native(),amount:'1'})).setTimeout(60).build();
get('lw-xdr-input').value=S.TransactionBuilder.buildFeeBumpTransaction(payer,'1000',inner,S.Networks.TESTNET).toXDR();
new Function('$','window','note','pill','esc',s.slice(s.indexOf('function initXdr()'),s.indexOf('function validHead('))+';initXdr()')(get,{StellarSdk:S},(_,v)=>v,String,String);
get('lw-xdr-btn').click();
const result=get('lw-xdr-out').innerHTML;
for(const value of [src,payer,'inner fee 100 stroops','total fee cap 2000 stroops'])assert(result.includes(value),result);
const net={ok:true,seq:123,fails:0,closedAt:Date.now()+3600000};
get('#netbar').classList={toggle(k,v){this[k]=v}};
new Function('$','window','netState',s.slice(s.indexOf('function renderNet()'),s.indexOf('var netInFlight='))+';renderNet()')(get,{},net);
assert(!get('#netbar').classList.ok);
assert.match(get('#net-text').textContent,/timestamp unverified/);
console.log('Fee bump payer, fee caps and future head checks passed');
