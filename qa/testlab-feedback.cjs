const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await page.goto(pathToFileURL('index.html').href+'#/testlab');
    for(const width of [1280,360]){
      await page.setViewportSize({width,height:800});
      const steps = await page.locator('.lab-flow h2').evaluateAll(nodes =>
        nodes.slice(0,6).map(n=>[n.textContent.trim()[0],n.getBoundingClientRect().top]));
      assert.equal(steps.map(s=>s[0]).join(''),'123456');
      assert.ok(steps.every((s,i)=>!i || s[1]>steps[i-1][1]));
      await page.click('#open-swap');
      assert.ok(await page.evaluate(()=>document.activeElement.id==='exchange' &&
        document.querySelector('#exchange').getBoundingClientRect().top>=document.querySelector('header').getBoundingClientRect().bottom));
    }
    await page.evaluate(() => {
      const address = 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
      window.confirm = () => true;
      window.StellarSdk = {Keypair:{random:()=>({publicKey:()=>address,secret:()=>'fixture'})}};
      const hash = 'b'.repeat(64);
      window.fetch = async url => {
        const path = decodeURIComponent(String(url));
        if(path.includes('friendbot')) return Response.json({hash});
        if(path.includes(hash+'/effects')) return Response.json({_embedded:{records:[{
          type:'account_created', account:window.matchAddress ? address : 'other', starting_balance:'12345.6789000'
        }]}});
        if(path.includes(hash)) return Response.json({hash,successful:window.receiptOK});
        // Preflight must see an unfunded account until a credit is confirmed.
        if(path.includes('/accounts/')&&!window.funded) return Response.json({}, {status:404});
        if(path.includes('/accounts/')) return Response.json({account_id:address,sequence:'2',
          balances:[{asset_type:'native',balance:'9.0000001'}]},{status:window.readFailed?403:200});
        return Response.json({},{status:404});
      };
    });
    async function action(id, expected) {
      await page.locator('#'+id).click();
      await page.waitForFunction(text=>document.querySelector('#toast.show')?.textContent.includes(text),expected);
    }
    await action('gen-btn','Wallet generated');
    assert.equal(await page.inputValue('#sr-caller'),await page.inputValue('#fund-addr'));
    await page.fill('#custom-amount','0.5');
    await page.press('#custom-amount','Enter');
    await page.waitForFunction(()=>document.querySelector('#custom-result').textContent.includes('at least 1 test XLM'));
    assert.doesNotMatch(await page.innerText('#custom-send'),/Confirm/);
    await page.fill('#custom-amount','1');
    await page.click('#custom-send');
    await page.waitForFunction(()=>document.querySelector('#custom-send').textContent.includes('Confirm'));
    assert.match(await page.innerText('#custom-result'),/100 stroops/);
    await page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'liqward-network',newValue:'mainnet'})));
    assert.doesNotMatch(await page.innerText('#custom-send'),/Confirm/);
    await page.fill('#custom-amount','');
    await page.locator('#toggle-sec').click();
    assert.equal(await page.locator('#secret-val').textContent(),'fixture');
    await page.evaluate(()=>location.hash='#/home');
    await page.waitForFunction(()=>document.querySelector('#toggle-sec').getAttribute('aria-pressed')==='false');
    await page.evaluate(()=>location.hash='#/testlab');
    assert.doesNotMatch(await page.locator('#secret-val').textContent(),/fixture/);
    await action('fund-btn','Receipt pending');
    assert.doesNotMatch(await page.innerText('#fund-result'),/received/);
    await page.evaluate(()=>window.receiptOK=false);
    await action('fund-btn','Funding transaction failed');
    assert.match(await page.innerText('#fund-result'),/View failed receipt/);
    await page.evaluate(()=>window.receiptOK=true);
    await action('fund-btn','Amount unverified');
    assert.doesNotMatch(await page.innerText('#fund-result'),/received/);
    await page.evaluate(()=>window.matchAddress=true);
    await action('fund-btn','12,345.6789 test XLM received');
    assert.match(await page.innerText('#fund-result'),/12,345.6789 test XLM received/);
    await page.evaluate(()=>window.funded=true);
    const receipt = page.locator('#fund-result details');
    for (const theme of ['light','dark']) {
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      await receipt.locator('summary').click();
      await receipt.locator('.addr').waitFor({state:'visible'});
      assert.equal(await receipt.locator('.addr').innerText(),'b'.repeat(64));
      assert.ok(await receipt.evaluate(el=>{
        function lum(node,prop) {
          const rgb=getComputedStyle(node)[prop].match(/\d+/g).slice(0,3).map(n=>n/255)
            .map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
          return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];
        }
        const bg=lum(el,'backgroundColor');
        return el.scrollWidth<=el.clientWidth && ['summary','.addr'].every(sel=>{
          const fg=lum(el.querySelector(sel),'color');
          return (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05)>=4.5;
        });
      }),theme+' receipt contrast or overflow');
      await receipt.locator('summary').click();
    }
    await page.fill('#phone-addr','GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56');
    await action('phone-check','9.0000001 XLM');
    assert.match(await page.innerText('#phone-result .lab-amount'),/9.0000001 XLM/);
    assert.match(await page.innerText('#wallet-header-btn'),/Temp · F5V56/);
    await action('fund-check','9.0000001 XLM');
    await page.waitForFunction(()=>{
      const target=document.querySelector('#bal-result');
      const rect=target.getBoundingClientRect();
      return document.activeElement===target&&rect.top>=document.querySelector('header').getBoundingClientRect().bottom-1&&rect.top<innerHeight;
    });
    assert.match(await page.innerText('#bal-result .lab-amount'),/9.0000001 XLM/);
    await page.fill('#blend-amount','0');
    await page.click('#blend-check-btn');
    await page.waitForFunction(()=>document.querySelector('#blend-result').textContent.includes('Caller-ready trustline: NOT READY'));
    assert.match(await page.innerText('#blend-result'),/manual repayment check skipped/);
    await page.evaluate(()=>window.readFailed=true);
    await action('bal-btn','Balance check failed');
    assert.equal(await page.locator('#bal-result .lab-amount').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Test Lab generation, pending, confirmed, balance and stale feedback passed');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
