const assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('fs').readFileSync('index.html','utf8');
const part=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)));
const addr='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',hash='b'.repeat(64);
const prior={addr,value:'25',hash,expires:Math.floor(Date.now()/1000)-120};
let receipt=null,removed=false,requests=0,wait=32,trustlines=0;
const nodes={},$=id=>nodes[id]??=( {value:'',dataset:{},querySelector:()=>null,setAttribute(){},addEventListener(k,f){this[k]=f},append(n){this.clear=n}} );
const context={$,document:{createElement:()=>({}),getElementById:id=>$('#'+id),addEventListener(k,f){this[k]=f}},
  sessionStorage:{getItem:()=>JSON.stringify(prior),removeItem:()=>removed=true},
  window:{__lwNet:'testnet',__lwGuardWrite:()=>true},FRIENDBOT:'f',HORIZON:'h',testSeq:{blend:0},
  setTimeout:()=>0,clearTimeout(){},esc:String,loadingHtml:String,labNotice(){},fundingWait:()=>wait,
  lwInstantKp:()=>kp,confirm:()=>true,ensureSdk:async()=>true,swapWalletChanged(){},tick(){},toast(){},
  setTestAddr:(id,value)=>$('#'+id).value=value,requestNewFunding:async()=>({ok:true,j:{hash}}),
  lwAddTrustline:async()=>{trustlines++;return {already:true}},
  fetchJson:async url=>{assert.equal(url,'h/transactions/'+hash);requests++;return {ok:!!receipt,j:receipt}}};
const kp={publicKey:()=>addr};
vm.runInNewContext(part('function normalizeAddr(','window.lwChecks=')+
 part('function toStroops(','function findBalance(')+part('var setupBusy=false','function setSetupBusy(')+
 part('function customAmount(','function fundingCredit(')+part('function receiptStatus(','function showFunded(')+
 part('var allBtn=document.getElementById("assets-all-btn")','/* Quotes are bound'),context);
context.setSetupBusy=v=>{context.setupBusy=v;context.syncFunding()};
(async()=>{
 const review=$('#custom-send'),out=$('#custom-result'),fixed=$('#fund-btn'),setup=$('#assets-all-btn');
 assert.equal(review.textContent,'Recheck transfer');
 assert.match(out.innerHTML,/expired/);
 for(const text of [addr,hash,prior.value])assert(out.innerHTML.includes(text));
 assert($('#fund-addr').readOnly&&$('#custom-amount').readOnly&&setup.disabled);
 await review.click();
 assert(!removed);assert.equal(requests,1);
 receipt={hash,successful:false};
 await review.click();
 assert(removed&&!$('#fund-addr').readOnly);
 assert.match(out.innerHTML,/Transfer failed/);
 assert.equal(context.receiptStatus({ok:true,j:{hash:'bad',successful:true}},hash),'unknown');
 for(const mode of ['mainnet','testnet']){
   context.window.__lwNet=mode;context.syncFunding();assert(fixed.disabled);
 }
 wait=0;context.syncFunding();assert(!fixed.disabled);
 $('#fund-addr').value='other';setup.click();
 assert(review.disabled&&fixed.disabled);
 await new Promise(setImmediate);
 assert.equal($('#fund-addr').value,addr);
 assert.equal(trustlines,0);assert.match($('#assets-all-result').innerHTML,/Funding transaction failed/);
 context.requestNewFunding=async()=>({status:409});
 setup.click();await new Promise(setImmediate);
 assert.equal(trustlines,1);
 assert.match($('#assets-all-result').innerHTML,/No trustline transaction submitted/);
 assert.doesNotMatch($('#assets-all-result').innerHTML,/Trustline added/);
 const amount=$('#custom-amount'),source='GDCM2A3N4RI4LWXHE5IHUQKMFH67RTVPZNSHEEHFO22ALYJM4MIFGLFR';
 context.window.StellarSdk={Keypair:{random:()=>({publicKey:()=>source})}};
 context.fetchJson=async url=>{assert.equal(url,'h/accounts/'+addr);return {status:404}};
 amount.value='0.5';await review.click();
 assert.match(out.innerHTML,/at least 1 test XLM/);assert.doesNotMatch(review.textContent,/Confirm/);
 amount.value='1';await review.click();
 assert.match(out.innerHTML,/100 stroops/);assert(out.innerHTML.includes(source));assert.match(review.textContent,/Confirm/);
 context.document['lw-network']();
 assert.doesNotMatch(review.textContent,/Confirm/);
 console.log('Pending recovery, recheck, failed receipts, cooldown and setup conflicts passed');
})();
