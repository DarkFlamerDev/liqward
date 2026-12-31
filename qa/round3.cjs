// playwright integration via responsive-audit.cjs
// Exercise real controls in an isolated, offline browser context.
const assert=require('node:assert/strict');
module.exports=async function round3(browser,base){
  const page=await browser.newPage({viewport:{width:1363,height:800},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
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
  await go('dashboard');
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
  await el('#long-demo > summary').click();
  await el('[data-chapter="97"]').click();
  assert.equal(await el('[data-chapter][aria-pressed=true]').getAttribute('data-chapter'),'97');
  assert.match(await el('#demo-video-embed').getAttribute('src'),/start=97/);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Round 3 controls passed');
};
