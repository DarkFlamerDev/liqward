// playwright checks for PDF 145–155 in the offline round3 context.
const assert=require('node:assert/strict');
module.exports=async function round7(page,go,el){
  const size=(width,height)=>page.setViewportSize({width,height});
  await size(1366,768);
  await go('home');
  assert.equal(await el('.page h1').count(),13);
  assert.equal(await el('.page:not(:has(h1))').count(),0);
  assert(await el('h2 > #judge-title[role=status]').count());
  await page.evaluate(()=>{scrollTo(0,document.body.scrollHeight);document.querySelector('.brand').click()});
  assert(await el('.page.on h1:focus').count());
  assert.equal(await page.evaluate(()=>scrollY),0);
  await el('#main-nav [data-nav=dashboard]').click();
  await el('#wallet-header-btn').click();
  await el('#wallet-choices[open]').waitFor();
  await page.goBack();
  await el('[data-page=home].on').waitFor();
  assert(await el('#wallet-choices').isHidden());
  await size(1024,768);
  await el('#menu-btn').click();
  await el('#menu-more').click();
  const first=await el('#menu-panel a:focus').getAttribute('data-nav');
  for(const w of [1366,1024]){
    await size(w,768);
    await page.waitForFunction(w=>!!document.querySelector('#menu-extra')===(w===1024),w);
    assert.equal(await el('#menu-panel a:focus').getAttribute('data-nav'),first);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await go('dashboard');
  await page.evaluate(()=>{
    const box=document.querySelector('#protection-envelope');
    box.closest('details').open=true;
    for(const input of box.querySelectorAll('input[id^=env-]')){
      input.value=input.id==='env-debt'?'999999.9999999':'0.0000001';
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
  await el('#env-zones td:nth-child(3)').first().waitFor();
  assert.match(await el('#env-zones').textContent(),/14619883040934\.2105264/);
  assert(await el('#env-zones td').evaluateAll(nodes=>nodes.every(t=>t.scrollWidth<=t.clientWidth+1)));
  await size(390,844);
  if(page.context().browser().browserType().name()==='chromium'){
    await page.emulateMedia({forcedColors:'active'});
    assert(await el('#sim-needle').evaluate(n=>getComputedStyle(n).outlineStyle==='solid'&&getComputedStyle(n.parentNode).borderTopWidth==='2px'));
    await page.emulateMedia({forcedColors:'none'});
  }
  await go('honesty');
  for(const os of ['light','dark']){
    await page.emulateMedia({colorScheme:os});
    for(const theme of ['light','dark']){
      assert(await el('#lw-xdr-input').evaluate((n,t)=>{
        document.documentElement.dataset.theme=t;
        const s=getComputedStyle(n);
        const probe=document.createElement('span');
        probe.style.color='var(--muted)';
        n.after(probe);
        const hint=getComputedStyle(probe).color;
        probe.remove();
        return getComputedStyle(document.documentElement).colorScheme===t&&s.color!==s.backgroundColor&&getComputedStyle(n,'::placeholder').color===hint;
      },theme));
    }
  }
  await go('home');
  await page.evaluate(()=>document.querySelectorAll('.page.on details').forEach(d=>d.open=true));
  // Ensure this assertion also runs when wrapping removes native overflow.
  await page.addStyleTag({content:'#refusal-receipt .note{max-height:78px;overflow:auto}'});
  await page.waitForFunction(()=>document.querySelectorAll('#refusal-receipt .note[role=region][aria-label]').length===3);
  const labels=await el('#refusal-receipt .note').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  assert.match(labels[1],/Cap \/ reserve reject/);
  assert.match(labels[2],/Stale \/ future price reject/);
  const names=await el('.page.on [role=region][data-liqward-scroll-label]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  assert.equal(names.length,new Set(names).size);
  await go('judges');
  await size(320,640);
  await page.evaluate(()=>document.querySelectorAll('.page.on details').forEach(d=>d.open=true));
  for(const px of [20,26]){
    for(const sel of ['#wallet-header-btn','.page.on td a.btn[href="https://github.com/DarkFlamerDev/liqward"]']){
      assert(await el(sel).first().evaluate((n,px)=>{
        n.style.setProperty('font-size',px+'px','important');
        return n.clientWidth>0&&n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1;
      },px),sel);
    }
  }
  console.log('Audit 145–155 passed');
};
