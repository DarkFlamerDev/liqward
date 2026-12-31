// Exercise pending swap recovery with a fake SDK and local responses only.
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code=part('function normalizeAddr(','window.lwChecks=')+part('function toStroops(','function validAccountData(')+
 part('function blendLineCapacity(','function capacityDescription(')+part('function swapLimits(','$("#bal-btn").addEventListener');
const addr='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',hash='c'.repeat(64);
const token={asset_type:'credit_alphanum4',asset_code:'USDC',asset_issuer:addr};
const row={source_asset_type:'native',source_amount:'10',destination_asset_type:token.asset_type,destination_asset_code:'USDC',destination_asset_issuer:addr,destination_amount:'2',path:[]};
const account={subentry_count:0,num_sponsoring:0,num_sponsored:0,balances:[{asset_type:'native',balance:'12',selling_liabilities:'0'}]};
let stored=null,submissions=0,confirmed=false;
function boot(wallet){
 const nodes={},$=id=>nodes[id]??={value:'',dataset:{},addEventListener(){},replaceChildren(){},add(){},insertAdjacentHTML(_,html){this.innerHTML+=html}};
 const globals={$,hash,document:{querySelectorAll:()=>[]},window:{__lwNet:'testnet',__lwGuardWrite:()=>true,addEventListener(){}},
  Option:class {},BLEND_USDC_ISSUER:addr,CIRCLE_USDC_ISSUER:'circle',setupBusy:false,
  HORIZON:'mock',lwInstantKp:()=>wallet,esc:String,validAccountData:()=>true,labNotice(){},
  sessionStorage:{setItem(_,v){stored=v},getItem(){return stored},removeItem(){stored=null}},
  boundedJsonRead:async()=>{submissions++;throw Error("Timeout")},
  fetchJson:async url=>{
    if(url.includes('accounts'))return {ok:true,j:account};
    if(url.includes('paths'))return {ok:true,j:{_embedded:{records:[row]}}};
    if(url.endsWith('/operations'))return {ok:true,j:{_embedded:{records:[{},{
      ...token,from:addr,to:addr,transaction_hash:hash,type:'path_payment_strict_send',source_asset_type:'native',source_amount:'10',amount:'2'
    }]}}};
    return {ok:confirmed,j:{hash,successful:true,fee_charged:'200'}};
  }};
 const sync=new Function(...Object.keys(globals),code+';buildSwap=()=>({timeBounds:{maxTime:Math.floor(Date.now()/1000)+30},sign(){},hash:()=>hash,toXDR:()=>"mock"});return swapWalletChanged;')(...Object.values(globals));
 sync();
 return $;
}
(async()=>{
 let $=boot({publicKey:()=>addr,secret:'fake-private-key'});
 $('#swap-amount').value='10';$('#swap-slip').value='50';
 await $('#swap-quote-btn').onclick();
 await $('#swap-btn').onclick();
 assert.equal(submissions,1);
 assert(stored.includes(hash)&&!stored.includes('fake-private-key'));
 $=boot(null);
 assert.equal($('#swap-quote-btn').textContent,'Check transaction');
 assert.equal($('#swap-btn').hidden,true);
 assert($('#swap-result').innerHTML.includes(hash));
 await $('#swap-quote-btn').onclick();
 assert(stored&&$('#swap-result').innerHTML.includes('Receipt pending'));
 confirmed=true;
 await $('#swap-quote-btn').onclick();
 assert.equal(submissions,1);
 assert.equal(stored,null);
 assert.match($('#swap-result').innerHTML,/2 Blend USDC received/);
 assert.equal($('#gen-btn').disabled,false);
 console.log('Swap timeout, reload, receipt-only recovery and wallet unlock passed');
})();
