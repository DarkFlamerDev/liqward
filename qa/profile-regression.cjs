const assert=require('node:assert/strict');
const fs=require('node:fs');
const js=fs.readFileSync('profile/profile.js','utf8');
for(const file of ['index.html','profile/profile.css','profile/profile.js']){
 assert.doesNotMatch(fs.readFileSync(file,'utf8'),/ripple-surface|drawBursts|pointer ripples/i);
}
const section=(start,end)=>js.slice(js.indexOf(start),js.indexOf(end,js.indexOf(start)));
const trust=new Function(section('function trustline(','function watchBalance(')+';return trustline')();
const total={balance:'10.0000000',selling_liabilities:'2.0000001'};
for(const [auth,expected] of [
 [{is_authorized:false},/Unauthorized.*Spendable 0/s],
 [{is_authorized:false,is_authorized_to_maintain_liabilities:true},/Maintain liabilities only.*Spendable 0/s],
 [{},/Authorization unknown.*Spendable unknown/s],
 [{is_authorized:true},/Authorized.*Spendable 7.9999999/s]
])assert.match(trust({...total,...auth},'testnet'),expected);
const els={'lp-hf':{},'judge-hf':{textContent:'2.0'},'judge-pos':{},'judge-status':{},'last-snapshot':{}};
const show=new Function('$','text','setTimeout',section('let staleTimer','const live=')+';return publicPosition')(id=>els[id],()=>{},()=>0);
const sample={hf:20000,trigger:12500,target:13500,verified:true,expires:Date.now()+60000};
for(const [state,expected] of [[null,'UNKNOWN'],[sample,'SAFE'],[{...sample,verified:false},'UNKNOWN'],[{...sample,expires:1},'UNKNOWN'],[{...sample,verified:false,debtFree:true},'NO DEBT']]){
 els['judge-status'].profileSnapshot=state;show();assert.ok(els['lp-hf'].textContent.startsWith(expected));
}
console.log('Profile health, trustline availability and ripple removal passed');
// Additional QA N002–N008, N012 and N019–N023
for (const [hf,trigger,target,zone] of [
 [14000,14500,15000,'DANGER'],[12000,11500,13500,'WATCH'],
 [14000,12500,15000,'WATCH'],[9999,12500,13500,'LIQUIDATION TERRITORY'],
 [10000,12500,13500,'DANGER'],[12500,12500,13500,'WATCH'],[13500,12500,13500,'SAFE']
]){
 els['judge-status'].profileSnapshot={...sample,hf,trigger,target};
 show();assert.ok(els['lp-hf'].textContent.startsWith(zone),zone);
}
const decode=new Function('lwChecks','colors',section('function decodeProfile','function damaged')+';return decodeProfile')({address:a=>a==='valid'},['#abc']);
const fixture={name:'QA',wallets:['valid'],visible:{name:true}};
const read=changes=>decode(Buffer.from(JSON.stringify({...fixture,...changes})));
assert.deepEqual(read({}),fixture);
assert.deepEqual(read({wallets:['valid','valid']}).wallets,['valid']);
assert.throws(()=>read({visible:'false'}),/Invalid profile/);
els['judge-status'].profileSnapshot={...sample,paused:true};
show();assert.match(els['lp-hf'].textContent,/SAFE.*Rescue paused/);
for(const changes of [{wallets:undefined},{wallets:'valid'},{wallets:['invalid']},{visible:undefined},{visible:[]},{visible:{name:'false'}},{name:'  '},{image:'https://example.com'}]){
 assert.throws(()=>read(changes),/Invalid profile/);
}
const usd={...total,is_authorized:true,limit:'10.0000000',buying_liabilities:'0'};
assert.match(trust(usd,'testnet'),/Receive capacity 0 \(full\)/);
assert.match(trust({...usd,limit:'15',buying_liabilities:'1.5'},'testnet'),/Receive capacity 3.5000000/);
assert.match(trust({...usd,asset_issuer:'G1'},'mainnet'),/unverified issuer G1/);
const site=fs.readFileSync('index.html','utf8');
const available=new Function(site.slice(site.indexOf('function srAvailable('),site.indexOf('async function srPrepare('))+';return srAvailable')();
const native=new Function('lwChecks',section('function nativeSummary','function watchBalance')+';return nativeSummary')({available});
assert.match(native({subentry_count:2,num_sponsoring:1,num_sponsored:1},total),/minimum 2.0000000 XLM · Spendable before fees 5.9999999/);
assert.match(native({},total),/unknown/);
console.log('Live thresholds, liquidation, profile validation, liabilities, reserves and headroom passed');

// C04: the shortcut must not touch the separate manual watch form.
const current={wallets:[],labels:{}};
const add=new Function('lwChecks','save','key','salt',section('function watchError','function wallets(')+';return addWatch')(
 {address:a=>a.startsWith('G')},(change,k,s,done)=>{Object.assign(current,change(current));done()});
const watch={};
new Function('watch','addr','addWatch','wallets',section("watch.type='button';",'box.append(watch);'))(
 watch,'Gactive',add,()=>{});
watch.onclick().then(()=>{
 assert.deepEqual(current,{wallets:['Gactive'],labels:{Gactive:''}});
 assert.throws(()=>add('Gactive','',()=>{}),/Already/);
 assert.throws(()=>add('bad','',()=>{}),/Invalid/);
 add('Gother','Draft',()=>{});
 assert.equal(current.labels.Gother,'Draft');
 while(current.wallets.length<10)add('G'+current.wallets.length,'',()=>{});
 assert.throws(()=>add('Goverflow','',()=>{}),/Remove a wallet/);
 console.log('Watch shortcut, separate nickname, duplicate and capacity checks passed');
}).catch(e=>{console.error(e);process.exitCode=1});
