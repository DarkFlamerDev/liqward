'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),crypto=require('node:crypto');const BASE='https://liqward.vercel.app/';const CANDIDATE=fs.readFileSync('index.html','utf8');
const headers=Object.fromEntries(JSON.parse(fs.readFileSync('vercel.json','utf8')).headers[0].headers.map(x=>[x.key.toLowerCase(),x.value]));
const checks=[];const report=(name,pass,detail)=>{checks.push({name,pass:!!pass,detail});console.log('CODEX_RACE '+JSON.stringify(checks.at(-1)))};
async function safeContext(browser){const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});await c.route('**/*',r=>r.abort());await c.route(BASE,r=>r.fulfill({status:200,headers:{...headers,'content-type':'text/html; charset=utf-8'},body:CANDIDATE}));return c;}
(async()=>{const b=await chromium.launch({headless:true});try{

// Independent new CODEX regressions; all account/faucet/receipt data below mocked, never broadcast.
{
const addrA='GBMRCWGDDTO6M6OKAMKN7ZZYSDWEKDLXOT5RGQGMOFBDLRLEHKGLGBGM',addrB='GDCM2A3N4RI4LWXHE5IHUQKMFH67RTVPZNSHEEHFO22ALYJM4MIFGLFR',issuer='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
const h='a'.repeat(64),wrong='b'.repeat(64);
const pathOf=url=>{const u=new URL(url);return (u.searchParams.get('path')||u.pathname).replace(/^\/?/,'/');};
const mockAccount=addr=>({id:addr,account_id:addr,sequence:'1',subentry_count:1,balances:[{asset_type:'native',balance:'100.0000000',selling_liabilities:'0.0000000'},{asset_type:'credit_alphanum4',asset_code:'USDC',asset_issuer:issuer,balance:'10.0000000',is_authorized:true,limit:'1000.0000000',selling_liabilities:'0.0000000',buying_liabilities:'0.0000000'}]});
const reply=(r,data,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
const gate=()=>{let open;const promise=new Promise(r=>open=r);return {promise,open};};
const ticked=(p,k)=>p.locator('[data-check="'+k+'"]').getAttribute('aria-pressed').then(v=>v==='true');
const staleRe=/PASS — exact Blend USDC confirmed|covers the 5(?:\.0+)? manual repay/i;
for(const kind of ['amount edit','address edit','older success vs newer failure']){
 const c=await safeContext(b),p=await c.newPage(),started=gate(),release=gate(); let hits=0;
 try{
 await p.route('**/*',async r=>{const path=pathOf(r.request().url());if(path==='/accounts/'+addrA){hits++;started.open();await release.promise;return reply(r,mockAccount(addrA));}if(path==='/accounts/'+addrB)return reply(r,{detail:'unfunded'},404);return r.fallback()});
 await p.goto(BASE+'#/testlab',{waitUntil:'domcontentloaded'});await p.locator('#blend-addr').fill(addrA);await p.locator('#blend-amount').fill('5');await p.locator('#blend-check-btn').click();await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('mock read not reached')),10000))]);
 if(kind==='amount edit')await p.locator('#blend-amount').fill('25');else await p.locator('#blend-addr').fill(addrB);
 if(kind==='older success vs newer failure'&&await p.locator('#blend-check-btn').isEnabled()){await p.locator('#blend-check-btn').click();await p.waitForFunction(()=>/not found|failed|unverified/i.test(document.querySelector('#blend-result')?.innerText||''),null,{timeout:10000});}
 release.open();await p.waitForFunction(()=>!document.querySelector('#blend-check-btn')?.disabled,null,{timeout:15000});await p.waitForTimeout(300);
 const first=await p.locator('#blend-result').innerText(),checked=await ticked(p,'blendusdc');
 report('MOCK new race '+kind,hits===1&&!staleRe.test(first)&&!checked,{first,checked,hits});
 if(kind==='amount edit'){await p.locator('#blend-check-btn').click();await p.waitForFunction(()=>!document.querySelector('#blend-check-btn')?.disabled,null,{timeout:15000});const next=await p.locator('#blend-result').innerText();report('MOCK new amount 25 must fail on 10 balance',/short by|not enough/i.test(next)&&!await ticked(p,'blendusdc'),next);}
 }catch(e){report('MOCK new race '+kind,false,String(e));}finally{release.open();await c.close();}
}
for(const [name,receipt,expected] of [['mismatched hash',{hash:wrong,successful:true},false],['string false',{hash:h,successful:'false'},false],['actual true and matching hash',{hash:h,successful:true},true]]){
 const c=await safeContext(b),p=await c.newPage();let fb=0,tx=0;
 try{await p.route('**/*',async r=>{const url=r.request().url();if(/friendbot/i.test(url)){fb++;return reply(r,{hash:h});}if(pathOf(url)==='/transactions/'+h){tx++;return reply(r,receipt);}return r.fallback()});
 await p.goto(BASE+'#/testlab',{waitUntil:'domcontentloaded'});await p.locator('#fund-addr').fill(addrA);await p.locator('#fund-btn').click();await p.waitForFunction(()=>!document.querySelector('#fund-btn')?.disabled,null,{timeout:20000});
 const out=await p.locator('#fund-result').innerText(),checked=await ticked(p,'fund');
 report('MOCK funding strict receipt '+name,fb===1&&tx===1&&/Funded — confirmed on Horizon/i.test(out)===expected&&checked===expected,{out,checked,fb,tx});
 }catch(e){report('MOCK funding strict receipt '+name,false,String(e));}finally{await c.close();}
}
{
const c=await safeContext(b),p=await c.newPage(),started=gate(),release=gate();let hits=0;
try{await p.route('**/*',async r=>{const url=r.request().url();if(/friendbot/i.test(url)){hits++;return reply(r,{hash:h});}if(pathOf(url)==='/transactions/'+h){started.open();await release.promise;return reply(r,{hash:h,successful:true});}return r.fallback()});
await p.goto(BASE+'#/testlab',{waitUntil:'domcontentloaded'});await p.locator('#fund-addr').fill(addrA);await p.locator('#bal-addr').fill(addrB);await p.locator('#fund-btn').click();await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('mock receipt not reached')),10000))]);await p.locator('#fund-addr').fill(addrB);release.open();await p.waitForFunction(()=>!document.querySelector('#fund-btn')?.disabled,null,{timeout:15000});await p.waitForTimeout(200);
const out=await p.locator('#fund-result').innerText(),bal=await p.locator('#bal-addr').inputValue(),checked=await ticked(p,'fund');report('MOCK old funding cannot claim new address or overwrite balance address',hits===1&&!/Funded — confirmed on Horizon/i.test(out)&&bal===addrB&&!checked,{out,bal,checked});
}catch(e){report('MOCK old funding address race',false,String(e));}finally{release.open();await c.close();}
}
for(const [route,input,button,outId] of [['testlab','#bal-addr','#bal-btn','#bal-result'],['position','#pos-addr','#pos-lookup','#pos-result'],['dashboard','#dash-addr','#dash-lookup','#dash-result']]){
const c=await safeContext(b),p=await c.newPage(),started=gate(),release=gate();try{await p.route('**/*',async r=>{if(pathOf(r.request().url())==='/accounts/'+addrA){started.open();await release.promise;return reply(r,mockAccount(addrA));}return r.fallback()});await p.goto(BASE+'#/'+route,{waitUntil:'domcontentloaded'});if(!await p.locator(input).count()){report('MOCK '+route+' stale balance input selector',false,input);continue;}
await p.locator(input).fill(addrA);await p.locator(button).click();await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('mock balance not reached')),10000))]);await p.locator(input).fill(addrB);release.open();await p.waitForFunction(sel=>!document.querySelector(sel)?.disabled,button,{timeout:15000});await p.waitForTimeout(200);
const out=await p.locator(outId).innerText(),links=await p.locator(outId+' a').evaluateAll(xs=>xs.map(x=>x.href));report('MOCK '+route+' stale balance discarded',!out.includes(addrA)&&!links.some(x=>x.includes(addrA))&&!/Live from Horizon/i.test(out),{out:out.slice(0,600),links});
}catch(e){report('MOCK '+route+' stale balance race',false,String(e));}finally{release.open();await c.close();}}
{
const c=await safeContext(b),p=await c.newPage();try{await p.goto(BASE+'#/dashboard',{waitUntil:'domcontentloaded'});const slider=p.locator('#sim-price');await slider.fill('0.38');const verdict=await p.locator('#sim-verdict').innerText(),labels=await p.locator('[data-page=dashboard] .gauge-lbls').allTextContents();report('Dashboard emergency active target gauge labels match 1.45 verdict',/1\.45/.test(verdict)&&labels.some(x=>/target\s*1\.45/i.test(x)),{verdict,labels});await slider.fill('0.42');const normal=await p.locator('[data-page=dashboard] .gauge-lbls').allTextContents();report('Dashboard gauge normal target restores 1.35',normal.some(x=>/target\s*1\.35/i.test(x)),normal);
}catch(e){report('Dashboard emergency target gauge',false,String(e));}finally{await c.close();}
}
{
const c=await safeContext(b);await c.addInitScript(a=>{let calls=0;window.freighterApi={isConnected:async()=>({isConnected:true}),getNetwork:async()=>({networkPassphrase:'Test SDF Network ; September 2015'}),requestAccess:async()=>++calls===1?{address:a}:{error:'User declined'}};},addrA);
const p=await c.newPage();
try{await p.route('**/*',async r=>pathOf(r.request().url())==='/accounts/'+addrA?reply(r,mockAccount(addrA)):r.fallback());
await p.goto(BASE+'#/testlab',{waitUntil:'domcontentloaded'});await p.locator('#freighter-btn').click();await p.waitForFunction(()=>/Connected on Stellar Testnet/i.test(document.querySelector('#freighter-result')?.innerText||''),null,{timeout:10000});
await p.locator('#freighter-btn').click();await p.waitForFunction(()=>/declined|did not return|failed/i.test(document.querySelector('#freighter-result')?.innerText||''),null,{timeout:10000});
await p.locator('#fund-addr').fill('');await p.locator('#sr-caller').fill('');await p.locator('#sr-use-generated').click();
const caller=await p.locator('#sr-caller').inputValue(),note=await p.locator('#freighter-result').innerText();report('MOCK declined reconnect must not restore stale wallet caller',caller!==addrA,{caller,note});
}catch(e){report('MOCK declined reconnect regression',false,String(e));}finally{await c.close();}
}
{
const c=await safeContext(b),p=await c.newPage();
try{await p.goto(BASE+'#/keeper',{waitUntil:'domcontentloaded'});
for(const [name,id,val] of [['trigger below minimum','#kp-trigger','1.005'],['trigger excessive precision','#kp-trigger','1.251'],['target below minimum','#kp-target','1.015'],['target excessive precision','#kp-target','1.351'],['reserve excessive precision','#kp-reserve','100.00000001'],['HF below minimum','#kp-hf','0.0005'],['HF excessive precision','#kp-hf','1.1971']]){
await p.locator('#kp-trigger').fill('1.01');await p.locator('#kp-target').fill('1.35');await p.locator('#kp-reserve').fill('100');await p.locator('#kp-hf').fill('1.197');await p.locator(id).fill(val);
const out=await p.locator('#kp-result').innerText(),cl=await p.locator('#kp-result').getAttribute('class');report('Keeper rejects '+name,/err/.test(cl||'')&&/range|precision|decimal|invalid|enter|between|step/i.test(out),{out,cl});
}
}catch(e){report('Keeper input validation harness',false,String(e));}finally{await c.close();}
}
}
}finally{await b.close()}const summary={sourceSha:crypto.createHash('sha1').update('blob '+Buffer.byteLength(CANDIDATE)).update(Buffer.from([0])).update(CANDIDATE).digest('hex'),total:checks.length,passed:checks.filter(x=>x.pass).length,failed:checks.filter(x=>!x.pass).map(x=>x.name)};console.log('CODEX_RACE_SUMMARY '+JSON.stringify(summary));fs.writeFileSync('codex-race-results.json',JSON.stringify({summary,checks},null,2));if(summary.failed.length)process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1});