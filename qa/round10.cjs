// playwright checks in the existing offline context
const assert=require('node:assert/strict');
module.exports=async function(page,go,el){
  await go('checklist');
  await page.evaluate(()=>document.querySelector('#check-reset').click());
  assert.equal(await el('.tx-result:not(:empty)').count(),0);
  const other=await page.context().newPage();
  await other.route('**/*',route=>route.request().resourceType()==='document'?
    route.fulfill({contentType:'text/html',body:require('fs').readFileSync('index.html','utf8')}):route.abort());
  await other.goto(page.url());
  const sim='[data-check=sim]',keeper='[data-check=keeper]';
  await Promise.all([el(sim).evaluate(n=>n.click()),other.locator(keeper).evaluate(n=>n.click())]);
  await other.close();
  await page.reload();
  for(const selector of [sim,keeper])assert.equal(await el(selector).getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>{
    for(const [id,value] of [['env-coll',0],['kp-target',1.1],['lw-ev-debt',0]]){
      const input=document.getElementById(id);
      input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    document.getElementById('lw-ev-btn').click();
  });
  for(const id of ['env-coll','kp-target','lw-ev-debt']){
    await page.waitForFunction(id=>document.getElementById(id).getAttribute('aria-invalid')==='true',id);
    assert.match(await el('#'+id).getAttribute('aria-describedby'),/issue/);
  }
  await page.evaluate(()=>{
    const set=(id,value)=>document.getElementById('lw-'+id).value=value;
    set('ev-debt',30);set('ev-hf',0.9);set('ev-reserve',100);
    document.getElementById('lw-ev-btn').click();
    set('bond-reserve','0.0000001');set('bond-debt',100000000);
    document.getElementById('lw-bond-btn').click();
  });
  assert.match(await el('#lw-ev-out').textContent(),/Liquidation risk/);
  assert.match(await el('#lw-bond-out').textContent(),/<0.1% of debt \(0\.0000001/);
};
