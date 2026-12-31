// Offline UI checks. No signing or network access.
const assert=require('node:assert/strict');
const s=require('fs').readFileSync('index.html','utf8');
const nodes={},buttons=[{},{},{}];
const $=id=>nodes[id]??={value:'',dataset:{},addEventListener(){},replaceChildren(){},add(){}};
let kp={publicKey:()=>'test'};
let ok=true,status=200,delay=0,clock=1000;
const row={source_asset_type:'native',source_amount:'10',destination_asset_type:'credit_alphanum4',destination_asset_code:'USDC',destination_asset_issuer:'blend',destination_amount:'2',path:[]};
const account={subentry_count:0,num_sponsoring:0,num_sponsored:0,balances:[{asset_type:'native',balance:'11',selling_liabilities:'0'}]};
const listeners={};
const globals={$,Date:class extends Date{static now(){return clock}},document:{addEventListener:(name,fn)=>listeners[name]=fn,querySelectorAll:()=>buttons},window:{__lwNet:'testnet',addEventListener(){}},
 Option:class {},BLEND_USDC_ISSUER:'blend',CIRCLE_USDC_ISSUER:'circle',setupBusy:false,
 HORIZON:'mock',lwInstantKp:()=>kp,esc:String,validAccountData:()=>true,
 fetchJson:async url=>{
   if(!url.includes('accounts'))return {ok:true,j:{_embedded:{records:[row]}}};
   if(delay){await new Promise(resolve=>setImmediate(resolve));clock+=delay;}
   return {ok,status,j:account}
 }};
const code=s.slice(s.indexOf('function normalizeAddr('),s.indexOf('window.lwChecks='))+
 s.slice(s.indexOf('function toStroops('),s.indexOf('function validAccountData('))+
 s.slice(s.indexOf('function blendLineCapacity('),s.indexOf('function capacityDescription('))+
 s.slice(s.indexOf('function swapLimits('),s.indexOf('  sync.controls=controls;'))+
 'return sync;})();return {swapWalletChanged,bestRoute,swapLimits}';
const {swapWalletChanged,bestRoute,swapLimits}=new Function(...Object.keys(globals),code)(...Object.values(globals));
(async()=>{
 const wallet=kp;
 kp=null;
 swapWalletChanged();
 assert.equal($('#swap-start').hidden,false);
 assert.equal($('#swap-quote-btn').disabled,true);
 assert.equal($('#swap-quote-btn').textContent,'Review swap');
 kp=wallet;
 swapWalletChanged();
 assert.equal($('#swap-start').hidden,true);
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
 assert.equal($('#swap-amount').value,'');
 $('#swap-amount').value='10';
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
 assert.equal($('#swap-funding').hidden,false);
 assert.throws(()=>bestRoute({},'10'),/Invalid quote response/);
 delete account.balances[0].selling_liabilities;
 swapWalletChanged();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal($('#swap-xlm').textContent,'Balance unavailable');
 assert.equal($('#swap-funding').hidden,false);
 account.balances[0].selling_liabilities='0';
 const updated={...account,balances:[{...account.balances[0],balance:'50'}]};
 swapWalletChanged.observe('test',updated);
 assert.equal($('#swap-xlm').textContent,'48.49998 spendable');
 swapWalletChanged.observe('test',{...updated,balances:[{...updated.balances[0],balance:'1.5000201'}]});
 assert.deepEqual(buttons.map(b=>b.disabled),[true,true,false]);
 buttons[2].onclick();
 assert.equal($('#swap-amount').value,'0.0000001');
 const token={...hop,asset_code:'ZZZZ',balance:'2'};
 swapWalletChanged.observe('test',{...updated,balances:updated.balances.concat(token)});
 $('#swap-from').value='ZZZZ:'+token.asset_issuer;
 $('#swap-from').onchange();
 swapWalletChanged.observe('test',updated);
 assert.equal($('#swap-from').value,'');
 assert.equal($('#swap-amount').value,'');
 assert.match($('#swap-result').innerHTML,/Trustline removed for ZZZZ/);
 $('#swap-from').value='native';$('#swap-from').onchange();
 $('#swap-amount').value='10';delay=8000;
 await $('#swap-quote-btn').onclick();
 assert.equal($('#swap-ttl').textContent,'22s');
 globals.window.__lwNet='mainnet';listeners['lw-network']();
 globals.window.__lwNet='testnet';listeners['lw-network']();
 assert.equal($('#swap-btn').hidden,true);
 assert.equal($('#swap-info').hidden,true);
 delay=31000;
 await $('#swap-quote-btn').onclick();
 assert.match($('#swap-result').innerHTML,/Quote expired/);
 assert.equal($('#swap-btn').hidden,true);
 globals.window.__lwNet='mainnet';
 $('#swap-amount').oninput();
 assert.equal($('#swap-quote-btn').disabled,true);
 console.log('Offline route, fee, readiness and UI checks passed');
})();
