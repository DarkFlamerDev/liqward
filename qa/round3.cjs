// playwright integration via responsive-audit.cjs
// Exercise real controls in an isolated, offline browser context.
const assert=require('node:assert/strict');
module.exports=async function round3(browser,base){
  const context=await browser.newContext({viewport:{width:1363,height:800},reducedMotion:'reduce'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  // A same-origin fixture keeps relative /api URLs and storage usable in WebKit.
  const html=require('node:fs').readFileSync(new URL(base),'utf8');
  base='https://liqward.test/';
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin==='https://liqward.test'&&url.pathname==='/')
      return route.fulfill({contentType:'text/html',body:html});
    return route.fulfill({status:503,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{}'});
  });
  page.setDefaultTimeout(6000);
  const el=s=>page.locator(s);
  const go=async id=>{
    await page.goto(base+'#/'+id);
    await el('[data-page="'+id+'"].on').waitFor();
  };
  await go('home');
  await el('#main-nav button').click();
  assert(await el('#menu-panel a:focus').count(),'More focus');
  await page.keyboard.press('Escape');
  assert(await el('#main-nav button:focus').count(),'More restore');
  await go('judges');
  assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('.page.on td')).filter(t=>t.clientWidth&&t.scrollWidth>t.clientWidth+3).map(t=>t.textContent.slice(0,30)).join()),'');
  await go('home');
  await page.setViewportSize({width:390,height:820});
  await el('a[href="#/testlab/demo"]').click();
  await el('#demo-pool[open] #pool-check:focus').waitFor();
  await el('#fund-addr').fill('G123');
  await el('#custom-amount').fill('999999');
  await el('#custom-send').click();
  for(const id of ['fund-addr','custom-amount']){
    assert.equal(await el('#'+id).getAttribute('aria-invalid'),'true');
    assert(await el('#'+id).evaluate(e=>document.getElementById(e.getAttribute('aria-describedby').split(' ')[0]).textContent.length>0));
  }
  assert(await el('#fund-addr:focus').count());
  assert(await el('#swap-to option[value=native]').isDisabled());
  const receive=await el('#swap-to').inputValue();
  await el('#swap-flip').click();
  assert.equal(await el('#swap-from').inputValue(),receive);
  assert.equal(await el('#swap-to').inputValue(),'native');
  assert.notEqual(await el('label[for=bal-addr]').textContent(),await el('label[for=blend-addr]').textContent());
  await page.evaluate(()=>{
    sessionStorage.setItem('liqward-test-addr','GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5');
    localStorage.setItem('liqward-network','mainnet');
  });
  await page.reload();
  assert.equal(await el('#fund-addr').inputValue(),'');
  assert(await el('#restored-funding').isVisible());
  assert.equal(await el('#lw-net-select').inputValue(),'mainnet');
  assert(await el('#swap-quote-btn').isDisabled());
  await el('#lw-net-select').selectOption('testnet');
  assert(await el('#swap-quote-btn').isDisabled());
  await go('dashboard');
  await el('#sim-price').press('Home');
  assert.equal(await el('#sim-status').textContent(),'Liquidation zone');
  await el('.radar-preset[data-rate="5"]').click();
  assert.equal(await el('.radar-preset[aria-pressed=true]').getAttribute('data-rate'),'5');
  await el('#radar-rate-num').fill('4');
  assert.equal(await el('.radar-preset[aria-pressed=true]').count(),0);
  for(const id of ['sim-status','judge-title'])assert.equal(await el('#'+id).getAttribute('aria-live'),'polite');
  await go('proof');
  for(const kind of ['Verify','Explorer']){
    const labels=await el('.timeline [aria-label^="'+kind+'"]').evaluateAll(all=>all.map(e=>e.getAttribute('aria-label')));
    assert.equal(new Set(labels).size,58);
  }
  await go('video');
  assert(await el("#long-demo").evaluate(node => node.open));
  await el('[data-chapter="97"]').click();
  assert.equal(await el('[data-chapter][aria-pressed=true]').getAttribute('data-chapter'),'97');
  assert.match(await el('#demo-video-embed').getAttribute('src'),/start=97/);
  await require('./round4.cjs')(page,go,el);
  await require('./round6.cjs')(page,go,el);
  await require('./round7.cjs')(page,go,el);
  await require('./round9.cjs')(page,go,el);
  await require('./round10.cjs')(page,go,el);
  await go('home');
  assert.equal(await el('.hero .badge').count(),0);
  await go('testlab');
  assert(await el('.lab-network').isVisible());
  await page.goto(base+'#/testlab/demo');
  await page.reload();
  await el('#demo-pool[open]').waitFor();
  assert(page.url().endsWith('#/testlab/demo'));
  await page.goto(base+'#/testlab/usdc');
  await el('#blend-heading:focus').waitFor();
  await go('docs');
  await el('#docs-search').fill('wallet connect');
  await page.waitForTimeout(400);
  assert(await el('#docs-list details:visible').count());
  await go('honesty');
  await page.evaluate(()=>{
    const b=document.getElementById('lw-ev-btn');
    for(let n=b;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
    b.click();
  });
  await el('#lw-ev-out .compact-rows').waitFor();
  assert(await el('#lw-ev-out .pill').evaluateAll(ns=>ns.length>0&&ns.every(n=>n.offsetWidth>n.offsetHeight)));
  await el("#lw-ab-btn").evaluate(n=>n.click());
  await el("#lw-ab-out table.compact-rows").waitFor({state:"attached"});
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('Round 3 controls passed');
};
