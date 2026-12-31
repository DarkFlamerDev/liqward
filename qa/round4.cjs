// playwright checks run in the responsive audit's offline browser context.
const assert=require('node:assert/strict');
module.exports=async(page,go,el)=>{
  assert.equal(await el('#attack-evidence').textContent(),'NOT RUN');
  assert.equal(await el('#walkthrough,#play-short,#current-tour').count(),0);
  assert.match(await el('#long-demo summary').textContent(),/3:40/);
  await go('docs');
  await el('#docs-search').fill('unicornxyz');
  await page.waitForFunction(()=>document.querySelector('#docs-count').textContent.includes('No matching'));
  assert(await el('#docs-search:focus').count());
  await go('proof');
  await el('#tx-search').fill('8d1840c36c827324c440d08ed897360bf44288291fe007f925f1b4cb26f01073');
  assert.equal(await el('#new-receipts p:visible').count(),1);
  await el('#tx-outcome').selectOption('false');
  assert(await el('#new-receipts').isHidden());
  await go('testlab');
  await el('#phone-addr').fill('G123');
  await el('#phone-addr').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#phone-result').textContent.includes('valid Stellar'));
  assert.equal(await el('.step-return').count(),6);
  await el('#sr-card .step-return button').first().click();
  assert(await el('#exchange h2:focus').count());
  await el('#exchange .step-return button').last().click();
  assert(await el('#sr-card h2:focus').count());
  await el('#sr-card .step-return button').last().click();
  assert(await el('.step-links button:focus').count());
  await go('honesty');
  const result=await page.evaluate(()=>{
    const by=id=>document.getElementById(id);
    by('lw-ev-age').value='-1';by('lw-ev-btn').click();
    by('lw-bond-debt').value='30';
    return [by('lw-ev-out').textContent.includes('Future timestamp'),...[1,5,10].map(n=>{
      by('lw-bond-reserve').value=n;by('lw-bond-btn').click();
      return by('lw-bond-out').querySelector('.pill').textContent;
    })];
  });
  assert.deepEqual(result,[true,'FAIL','WARN','PASS']);
  for(const id of ['docs-count','check-score','eng-count'])assert.equal(await el('#'+id).getAttribute('role'),'status');
  console.log('Round 4 controls passed');
};
