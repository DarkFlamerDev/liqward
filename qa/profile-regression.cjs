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
