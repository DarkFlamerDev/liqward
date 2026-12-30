const assert=require('node:assert/strict');
const S=require('@stellar/stellar-sdk');
const html=require('node:fs').readFileSync('index.html','utf8');
const section=(a,b)=>{assert(html.includes(a),a);return html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)))};
const {parseAmount,build}=new Function(section('function toStroops(','function findBalance(')+section('function customAmount(','/* custom controls */')+';return {parseAmount:customAmount,build:customTx}')();
for(const n of ['0','-1','.5','1e3','1.12345678','9999',''])assert.equal(parseAmount(n),null);
const wallet=S.Keypair.random(),address=S.Keypair.random().publicKey();
for(const existing of [true,false]){
 const tx=build(S,wallet,'1',address,parseAmount('12.3400001'),existing);
 const verified=S.TransactionBuilder.fromXDR(tx.toXDR(),S.Networks.TESTNET);
 assert(wallet.verify(verified.hash(),verified.signatures[0].signature()));
 assert.equal(verified.operations.length,1);
 const op=verified.operations[0];
 assert.equal(op.type,existing?'payment':'createAccount');
 assert.equal(op.destination,address);
 assert.equal(op.amount||op.startingBalance,'12.3400001');
 if(existing)assert(op.asset.isNative());
}
assert.throws(()=>build(S,wallet,'1',address,'0.5',false));
console.log('Custom Testnet amounts and signed payment/createAccount XDR passed offline');
