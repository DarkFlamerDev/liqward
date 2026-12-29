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
    assert.match(await el('lw-uptime-history').textContent(),/1 recorded run/);
    assert.equal(await el('check-total').textContent(),String(await page.locator('[data-check]').count()));
    await el('fund-addr').fill('abc');
    await el('sr-use-generated').click();
    assert.equal(await el('sr-caller').inputValue(),'');
    assert.match(await el('sr-preflight').textContent(),/Invalid address/);
    await el('wallet-header-btn').click();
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
    await page.waitForFunction(()=>document.querySelector('#freighter-result').textContent.includes('load failed'),null,{timeout:5000});
    assert.equal(await el('wallet-header-btn').isEnabled(),true);
    assert.equal(await el('wallet-header-btn').textContent(),'Connect Wallet');
    assert.deepEqual(errors,[]);
    console.log('History, checklist, caller, wallet and loader recovery passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
