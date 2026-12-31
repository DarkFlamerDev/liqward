const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');

(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:820}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>route.request().url().startsWith('file:')?route.continue():route.abort());
    await page.addInitScript(()=>{
      localStorage.setItem('liqward-health-history-v1',JSON.stringify([null,{}, {at:'sample',rows:[{name:'Sample',state:'PASS',detail:'OK',ms:1}]}]));
      window.prompts=0;
      window.freighterApi={
        isConnected:async()=>({isConnected:true}),
        getNetwork:async()=>({networkPassphrase:'Test SDF Network ; September 2015'}),
        requestAccess:async()=>{window.prompts++;return {address:'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'}}
      };
    });
    await page.goto(pathToFileURL('index.html').href+'#/testlab');
    const el=id=>page.locator('#'+id);
    assert.match(await el("lw-uptime-history").textContent(),/No probe runs recorded/);
    assert.equal(await el("lw-uptime-export").isDisabled(),true);
    assert.equal(await el('check-total').textContent(),String(await page.locator('[data-check]').count()));
    await el('lw-net-select').selectOption('mainnet');
    assert.equal(await el('fund-btn').isDisabled(),true);
    assert.equal(await el('gen-btn').isDisabled(),true);
    assert.match(await el('net-text').textContent(),/^Mainnet/);
    assert.match(await el('lw-mode-pill').textContent(),/TESTNET DEMO/);
    await el('lw-net-select').selectOption('testnet');
    assert.equal(await el('fund-btn').isEnabled(),true);
    assert.equal(await el('swap-quote-btn').isDisabled(),true);
    await el('swap-flip').click();
    await el('swap-flip').click();
    assert.equal(await el('swap-usdc').textContent(),'Blend reserve');
    assert.equal(await page.locator('[data-check="blendusdc"]').isDisabled(),true);
    assert.equal(await el('gen-btn').isEnabled(),true);
    for(const x of ['0','-5','abc']){
      await el('swap-amount').fill(x);
      assert.match(await el('swap-amount-error').textContent(),/positive amount/);
    }
    await el('swap-amount').fill('10');
    assert.equal(await el('swap-amount-error').textContent(),'');
    await el('fund-addr').fill('abc');
    assert.equal(await el('sr-use-generated').isDisabled(),true);
    assert.equal(await el('sr-caller').inputValue(),'');
    assert.equal(await el('address-help').isVisible(),true);
    await el('wallet-header-btn').click();
    await page.locator('[data-wallet-choice="extension"]').click();
    await page.waitForFunction(()=>document.querySelector('#extension-settings').open);
    await page.waitForFunction(()=>document.querySelector('#wallet-header-btn').textContent.startsWith('Connected'),null,{timeout:5000});
    await el('wallet-header-btn').click();
    await page.waitForTimeout(650);
    assert.equal(await page.evaluate(()=>window.prompts),1);
    await el('freighter-btn').click();
    assert.equal(await el('wallet-header-btn').textContent(),'Connect Wallet');
    await page.evaluate(()=>{
      delete window.freighterApi;
      const create=document.createElement.bind(document);
      document.createElement=(name,...args)=>{
        if(name==='script')throw Error('Simulated loading failure');
        return create(name,...args);
      };
    });
    await el('wallet-header-btn').click();
    await page.waitForFunction(()=>document.querySelector('#wallet-support').textContent.includes('extension unavailable'),null,{timeout:5000});
    assert(await page.locator('[data-wallet-choice="extension"]').isDisabled());
    await page.locator('[data-wallet-choice="close"]').click();
    assert.equal(await el('wallet-header-btn').isEnabled(),true);
    assert.equal(await el('wallet-header-btn').textContent(),'Connect Wallet');
    await page.goto(pathToFileURL('index.html').href+'#/proof');
    await page.evaluate(()=>{
      const original=window.fetch;
      window.proofCount=0;
      window.fetch=async(url,opts)=>{
        if(!decodeURIComponent(String(url)).includes('/transactions/'))return original(url,opts);
        window.proofCount++;
        await new Promise(resolve=>setTimeout(resolve,300));
        return new Response('{}',{status:404});
      };
      document.getElementById('verify-all').click();
      document.getElementById('verify-stop').click();
    });
    await page.waitForFunction(()=>!document.querySelector('#verify-all').disabled,null,{timeout:10000});
    assert.match(await el('verify-all-status').textContent(),/Stopped after/);
    assert.equal(await el('verify-stop').isHidden(),true);
    assert.ok(await page.evaluate(()=>window.proofCount<=3));
    await el('tx-outcome').selectOption('false');
    assert.equal(await page.locator('.timeline tr:not([hidden]) [data-expect-success=true]').count(),0);
    assert.ok(await page.locator('.timeline tr:not([hidden]) [data-expect-success=false]').count());
    await page.evaluate(()=>document.getElementById('verify-all-status').textContent='58 / 58 match Horizon · checked fixture');
    await page.waitForFunction(()=>document.getElementById('proof-state').textContent==='58/58 matched');
    await page.evaluate(()=>document.getElementById('verify-all-status').textContent='Reset');
    await page.waitForFunction(()=>document.getElementById('proof-state').textContent==='Unverified');
    // A suspended WebView can postpone requestAnimationFrame indefinitely.
    await page.evaluate(()=>{window.requestAnimationFrame=()=>0;location.hash='/home'});
    await page.waitForFunction(()=>document.querySelector('[data-page="home"]').classList.contains('on'));
    const visibleGauge=await page.evaluate(()=>{
      window.dispatchEvent(new Event('resize'));
      const c=document.getElementById('hero-canvas');
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      return pixels.some(channel=>channel!==0);
    });
    assert.equal(visibleGauge,true);
    assert.deepEqual(errors,[]);
    console.log('History, checklist, caller, wallet and loader recovery passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
