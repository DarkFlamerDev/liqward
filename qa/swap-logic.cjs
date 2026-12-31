const assert=require('node:assert/strict');
const s=require('fs').readFileSync('index.html','utf8');
const {bestRoute,swapLimits,swapAvailable}=new Function('BLEND_USDC_ISSUER',
 s.slice(s.indexOf('function normalizeAddr('),s.indexOf('window.lwChecks='))+
 s.slice(s.indexOf('function toStroops('),s.indexOf('function findBalance('))+
 s.slice(s.indexOf('function swapLimits('),s.indexOf('var swapWalletChanged='))+
 'return {bestRoute,swapLimits,swapAvailable}')('blend');
const row={source_asset_type:'native',source_amount:'10.0000000',destination_asset_type:'credit_alphanum4',destination_asset_code:'USDC',destination_asset_issuer:'blend',destination_amount:'2',path:[]};
const good={...row,destination_amount:'2.0000001'};
assert.equal(bestRoute([row,good,{...row,destination_asset_issuer:'circle',destination_amount:'99'}],'10'),good);
assert.throws(()=>bestRoute([row],'1'));
assert.throws(()=>bestRoute([],'10'));
assert.equal(swapLimits('0.0000001',200),'0.0000001');
assert.equal(swapLimits('10',50),'9.95');
assert.equal(swapLimits('1.0000001',100),'0.9900001');
assert.throws(()=>swapLimits('1',500));
assert.equal(swapAvailable({subentry_count:1,num_sponsoring:0,num_sponsored:0,balances:[{asset_type:'native',balance:'10',selling_liabilities:'2'}]}),64999900n);
for(const type of ['liquidity_pool_shares',undefined,'credit_alphanum12','native']){
 assert.throws(()=>bestRoute([{...row,destination_asset_type:type}],'10'),/No available/);
 assert.throws(()=>bestRoute([{...row,source_asset_type:type,source_asset_code:'USDC',source_asset_issuer:'circle'}],'10','USDC:circle'),/No available/);
}
console.log('16 swap checks passed');
