// playwright regression cases for the audit viewports. No wallet writes.
const assert=require('node:assert/strict');
module.exports=async function round6(page,go,el){
  const resize=async(width,height)=>{
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  };
  const openAndMeasure=async route=>{
    await go(route);
    const problems=await page.evaluate(()=>{
      const root=document.querySelector('.page.on');
      for(const d of root.querySelectorAll('details:not(.model-help)'))d.open=true;
      return [...root.querySelectorAll('.compact-rows,.compact-rows td,.note,.hero-glass .g')]
        .filter(t=>t.clientWidth&&t.scrollWidth>t.clientWidth+3)
        .map(t=>[t.innerText.slice(0,55),t.clientWidth,t.scrollWidth]).slice(0,5);
    });
    assert.deepEqual(problems,[],route+' overflow '+JSON.stringify(problems));
  };
  for(const [w,h] of [[320,640],[390,844]]){
    await resize(w,h);
    for(const route of ['home','dashboard','engineering','honesty','testlab'])await openAndMeasure(route);
    await openAndMeasure('dashboard');
    const overflow=await page.evaluate(()=>{
      const q=s=>document.querySelector(s);
      const set=(id,value)=>{
        const input=q('#env-'+id);
        input.value=value;
        input.dispatchEvent(new Event('input'));
      };
      set('coll','0.0000001');set('debt','1000000');set('price','0.0000001');
      const sample=q('#atk-rows td[id^=atk-out]');
      const previous=sample.textContent;
      sample.textContent='Error(Contract, #7) HfAboveTrigger · '+('A'.repeat(64));
      const issues=[...document.querySelectorAll('#env-now,#env-zones td,#dual-keeper-race .note,#atk-rows td[id^=atk-out]')]
        .filter(t=>t.clientWidth&&t.scrollWidth>t.clientWidth+3)
        .map(t=>t.textContent.slice(0,48));
      sample.textContent=previous;
      set('coll','100');set('debt','30');set('price','0.42');
      return issues;
    });
    assert.deepEqual(overflow,[],'Dashboard extreme values at '+w+'px '+JSON.stringify(overflow));
    assert.equal(await el('.card-step4 td[data-field="Repay?"]').count()>=2,true);
    for(const id of ['sim-budget','radar-rate','radar-rate-num']){
      await go('dashboard');
      assert(await el('#'+id).evaluate(n=>n.getBoundingClientRect().bottom-n.closest('.card').getBoundingClientRect().top<innerHeight));
    }
  }
  await resize(1024,768);
  await openAndMeasure('dashboard');
  assert(await el('#env-zones td:last-child').first().getAttribute('data-field'));
  await resize(1366,768);
  await openAndMeasure('honesty');
  assert.equal(await el('#lw-verify-cmd button').count(),5);
  await resize(844,390);
  await openAndMeasure('honesty');
  await page.waitForFunction(()=>{
    const traces=[...document.querySelectorAll('.page.on table.compact-rows .lw-trace[open]')];
    return traces.length>0&&traces.every(t=>t.clientWidth>innerWidth/2);
  });
  await el('#wallet-header-btn').click();
  assert(await el('#wallet-choices').evaluate(d=>{
    d.scrollTop=d.scrollHeight;
    const r=d.querySelector('[data-wallet-choice=close]').getBoundingClientRect();
    return r.top>=d.getBoundingClientRect().top-1&&r.bottom<=innerHeight;
  }));
  await el('[data-wallet-choice=close]').click();
  await resize(390,844);
  await el('#menu-btn').click();
  await el('#menu-more').click();
  await resize(844,390);
  await el('#menu-extra a').last().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{
    const last=document.querySelector('#menu-extra a:last-child').getBoundingClientRect();
    const menu=document.querySelector('#menu-panel').getBoundingClientRect();
    return last.bottom<=Math.min(menu.bottom,innerHeight)+1;
  });
  await el('#menu-btn').click();
  await resize(390,844);
  await go('proof');
  assert((await el('#tx-outcome').boundingBox()).height>=44);
  await el('#proof-back').click();
  assert(await el('#tx-search:focus').count());
  await resize(320,640);
  await go('home');
  assert((await el('.live-shortcut').boundingBox()).y<640);
  await el('.live-shortcut').click();
  assert(await el('#judge-live:focus').count());
  await el('#lw-tour-start').click();
  for(const route of ['dashboard','proof','honesty','testlab']){
    await el('#lw-tour-next').click();
    await el('[data-page="'+route+'"].on').waitFor();
    if(route==='dashboard'){
      const bar=await el('#lw-tour-bar').boundingBox();
      for(const id of ['sim-price','shock']){
        const b=await el('#'+id).boundingBox();
        assert(b.y>=-1&&b.y+b.height<=bar.y,id+' hidden under tour');
      }
    }
  }
  assert(await el('#toast').isHidden());
  await el('#lw-tour-next').click();
  assert(await el('#lw-tour-bar').isHidden());
  console.log('Round 6 controls and expanded panels passed');
};
