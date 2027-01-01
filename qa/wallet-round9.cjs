// Read-only fixtures for wallet approval, balance validation and page return.
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
const part=(start,end)=>{
  const a=html.indexOf(start),b=html.indexOf(end,a);
  assert(a>=0&&b>a,start);return html.slice(a,b);
};
const nodes={};
const $=selector=>nodes[selector]??={value:'',addEventListener(name,fn){this[name]=fn},
  setAttribute(key,value){this[key]=value},removeAttribute(key){delete this[key]}};
const target='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
const document={getElementById:id=>$('#'+id),addEventListener(){},querySelectorAll:()=>[$('#bal-result')]};
const testnet='Test SDF Network ; September 2015';
let pass=testnet,connected=true,calls=0,reads=0,retired=false;
const api={isConnected:async()=>({isConnected:connected}),getNetwork:async()=>({networkPassphrase:pass}),
  getAddress:async()=>({address:target}),requestAccess:async()=>{calls++;pass='other';return {address:target}}};
const env={window:{freighterApi:api,addEventListener(){}},document,$,esc:String,testSeq:{wallet:1},
  setTimeout(){},setInterval(){},srWithTimeout:p=>p,loadingHtml:String,setHeaderWalletBtn(){},
  validAmount:()=>true,retireFund(){},retireBlend(){},retireBalance(){},retireWalletShortcut(){retired=true},
  balancesHtml:()=>'',bindBalances(){},lookupAccount(){reads++}};
const code=part('function normalizeAddr(','window.lwChecks=')+
  part('function toStroops(','function blendLineCapacity(')+
  part('async function verifyApprovedWallet(','/* === TASKAB-JS-START')+
  part('function redrawBalances(','function bindBalances(')+
  part('function resumeBalances(','function lookupAccount(')+
  part('var balManual=false;','var loadScriptCache=')+
  'var walletPending=false,connectedAddr="other";return {validAccountData,connectFreighter,resumeBalances,setTestAddr}';
const {validAccountData,connectFreighter,resumeBalances,setTestAddr}=new Function(...Object.keys(env),code)(...Object.values(env));
const native={asset_type:'native',balance:'10'},line={asset_code:'TEST',asset_type:'credit_alphanum4',asset_issuer:target,balance:'5'};
const valid=row=>validAccountData({account_id:target,sequence:'1',balances:[native,row]},target);
assert(valid(line));
assert(!valid({...line,asset_issuer:'not-an-issuer'}));
assert(!valid({...line,asset_code:'invalid-code'}));
assert(!valid({...line,asset_type:'credit_alphanum12'}));
assert(!valid({asset_type:'liquidity_pool_shares',balance:'1',liquidity_pool_id:'short'}));
for(const id of ['bal-addr','blend-addr']){
  $('#'+id)['aria-invalid']='true';
  setTestAddr(id,target);
  assert.equal($('#'+id)['aria-invalid'],'false');
}
$('#bal-addr').input();
assert(!retired);
const result=$('#bal-result');
result.contains=()=>false;
result._balSnapshot={addr:target,readAt:Date.now()-120000};
resumeBalances();
assert(result._balSnapshot.stale);
assert.equal(reads,1);
(async()=>{
 const out={},btn={};
 connected='false';
 connectFreighter(out,btn,1);
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(out.innerHTML,/not detected/);
 assert.equal(calls,0);
 connected=true;
 connectFreighter(out,btn,1);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,1);
 assert.match(out.innerHTML,/network changed/);
 assert(!out.innerHTML.includes('Connected on Stellar Testnet'));
 pass=testnet;
 api.requestAccess=()=>Promise.reject(null);
 connectFreighter(out,btn,1);await new Promise(resolve=>setImmediate(resolve));
 assert.match(out.innerHTML,/Wallet request cancelled/);assert.equal(btn.disabled,false);
 api.isConnected=()=>{throw Error('locked')};
 connectFreighter(out,btn,1);await new Promise(resolve=>setImmediate(resolve));
 assert.match(out.innerHTML,/locked/);assert.equal(btn.disabled,false);
 console.log('Wallet approval, asset identities, address autofill, independent lookup and stale balances passed');
})().catch(e=>{console.error(e);process.exitCode=1});
for(const key of ['balance','buying_liabilities','selling_liabilities','limit']){
  assert(valid({...line,[key]:'922337203685.4775807'}));
  for(const value of ['922337203685.4775808','-1','1.00000001',null,1]){
    assert(!valid({...line,[key]:value}));
    assert(!validAccountData({account_id:target,sequence:'1',balances:[{...native,[key]:value}]},target));
  }
}
assert(!valid({...line,asset_code:'USDC',asset_type:'credit_alphanum12'}));
const render=new Function('BLEND_USDC_ISSUER','CIRCLE_USDC_ISSUER','pageSlice','esc',
  part('function toStroops(','function bindBalances(')+';return balancesHtml')(target,'circle',items=>({items,pages:1}),String);
const response={sequence:'5',balances:[native,{...line,asset_code:'USDC',limit:'50',is_authorized:true,selling_liabilities:'0',buying_liabilities:'0'}]};
for(const snapshot of [{cached:true},{stale:true}]){
  const output=render(response,target,false,1,{...snapshot,readAt:Date.now()});
  assert.match(output,/balance and capacity/);
  assert.doesNotMatch(output,/note ok|pill live|Spendable:|Live from Horizon/);
}
