// Offline UI checks. No signing or network access.
const assert=require('node:assert/strict');
const s=require('fs').readFileSync('index.html','utf8');
const nodes={},buttons=[{},{},{}];
const $=id=>nodes[id]??={value:'',dataset:{},addEventListener(){},replaceChildren(){}};
const kp={publicKey:()=>'test'};
let ok=true,status=200;
const row={source_asset_type:'native',source_amount:'10',destination_asset_code:'USDC',destination_asset_issuer:'blend',destination_amount:'2',path:[]};
const account={subentry_count:0,balances:[{asset_type:'native',balance:'11',selling_liabilities:'0'}]};
const globals={$,document:{querySelectorAll:()=>buttons},window:{__lwNet:'testnet',addEventListener(){}},
 Option:class {},BLEND_USDC_ISSUER:'blend',CIRCLE_USDC_ISSUER:'circle',setupBusy:false,
 HORIZON:'mock',lwInstantKp:()=>kp,esc:String,validAccountData:()=>true,
 fetchJson:async url=>url.includes('accounts')?{ok,status,j:account}:{ok:true,j:{_embedded:{records:[row]}}}};
const code=s.slice(s.indexOf('function normalizeAddr('),s.indexOf('window.lwChecks='))+
 s.slice(s.indexOf('function toStroops('),s.indexOf('function validAccountData('))+
 s.slice(s.indexOf('function blendLineCapacity('),s.indexOf('function capacityDescription('))+
 s.slice(s.indexOf('function swapLimits('),s.indexOf('  sync.controls=controls;'))+
 'return sync;})();return {swapWalletChanged,bestRoute,swapLimits}';
const {swapWalletChanged,bestRoute,swapLimits}=new Function(...Object.keys(globals),code)(...Object.values(globals));
(async()=>{
 swapWalletChanged();
 assert.throws(()=>swapLimits('922337203685.4775808',50));
 assert.equal(bestRoute([null,{...row,path:[null],destination_amount:'40'},row],'10'),row);
 const hop={asset_type:'credit_alphanum4',asset_code:'USDC',asset_issuer:'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56'};
 const multi={...row,path:[hop]};
 assert.equal(bestRoute([multi],'10'),multi);
 assert.throws(()=>bestRoute([{...row,path:[{...hop,asset_issuer:'bad'}]}],'10'),/No available/);
 $('#swap-amount').value='10';$('#swap-slip').value='50';
 account.balances[0].balance='12';
 await $('#swap-quote-btn').onclick();
 assert.equal($('#swap-est').textContent,'2');
 assert.equal($('#swap-fee').textContent,'0.00002 XLM');
 $('#swap-flip').onclick();
 assert.equal($('#swap-amount').value,'2');
 assert.equal($('#swap-btn').hidden,true);
 swapWalletChanged();
 assert.equal($('#swap-from').value,'USDC:blend');
 $('#swap-flip').onclick();
 ok=false;
 await $('#swap-quote-btn').onclick();
 assert.equal($('#swap-xlm').textContent,'Balance unavailable');
 assert.ok(buttons.every(b=>b.disabled));
 assert.equal($('#swap-quote-btn').disabled,true);
 status=404;
 swapWalletChanged();
 await new Promise(resolve=>setImmediate(resolve));
 assert.match($('#temp-status').textContent,/Unfunded/);
 assert.equal($('#swap-funding').hidden,false);
 assert.equal($('#swap-quote-btn').disabled,true);
 ok=true;status=200;
 $('#swap-refresh').onclick();
 assert.equal($('#swap-quote-btn').disabled,true);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal($('#swap-quote-btn').disabled,false);
 assert.equal($('#swap-funding').hidden,true);
 globals.window.__lwNet='mainnet';
 $('#swap-amount').oninput();
 assert.equal($('#swap-quote-btn').disabled,true);
 console.log('Offline route, fee, readiness and UI checks passed');
})();
