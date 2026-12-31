const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin==='http://localhost'&&['/','/profile/profile.js','/profile/profile.css'].includes(u.pathname))
    return route.fulfill({path:u.pathname==='/'?'index.html':u.pathname.slice(1)});
   return route.abort();
  });
  await page.goto('http://localhost/');
  const click=id=>page.click('#lp-'+id),fill=(id,v)=>page.fill('#lp-'+id,v);
  const pw='synthetic-qa-profile',submit=()=>page.click('#lp form button[type=submit]');
  await click('mobile');await click('create');await fill('name','QA');await fill('pass',pw);await fill('confirm',pw);await submit();
  await page.waitForSelector('#lp-setup');
  await page.evaluate(()=>{
   document.querySelector('#lp-options input').click();
   document.querySelector('#lp a[href="#/docs"]').click();
  });
  assert.equal(await page.isVisible('#lp'),true);
  assert.ok(!page.url().includes('docs'));
  await page.evaluate(()=>{localStorage.setItem('liqward-network','mainnet');window.dispatchEvent(new StorageEvent('storage',{key:'liqward-network'}))});
  assert.match(await page.innerText('#lp-wallet-network'),/Mainnet/);
  const salt=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('liqward-private-profile-v1')).salt);
  let previous=await salt(),code;
  for(let i=0;i<2;i++){
   await click('setup');await fill('current',pw);await submit();
   code=await page.innerText('#lp-code');
   assert.equal(await salt(),previous);
   await click('saved');await click('activate');await page.waitForSelector('#lp-setup');
   assert.notEqual(await salt(),previous);previous=await salt();
   assert.match(await page.innerText('#lp-recovery-note'),/active/);
  }
  await click('lock');await click('login');await fill('pass',pw);await submit();
  await click('lock');await click('login');await click('forgot');await fill('recovery',code);
  await fill('pass',pw+'2');await fill('confirm',pw+'2');await submit();
  await page.waitForSelector('#lp-setup');
  assert.doesNotMatch(await page.innerText('#lp-recovery-note'),/active/);
  assert.deepEqual(errors,[]);
  console.log('Profile save navigation guard, network switch, two rotations, login and reset passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
