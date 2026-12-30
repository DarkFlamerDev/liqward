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
    await action('fund-btn','Receipt pending');
    assert.doesNotMatch(await page.innerText('#fund-result'),/received/);
    await page.evaluate(()=>window.receiptOK=true);
    await action('fund-btn','Amount unverified');
    assert.doesNotMatch(await page.innerText('#fund-result'),/received/);
    await page.evaluate(()=>window.matchAddress=true);
    await action('fund-btn','12,345.6789 test XLM received');
    assert.match(await page.innerText('#fund-result'),/12,345.6789 test XLM received/);
    await page.fill('#phone-addr','GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56');
    await action('phone-check','9.0000001 XLM');
    assert.match(await page.innerText('#phone-result .lab-amount'),/9.0000001 XLM/);
    assert.equal(await page.innerText('#wallet-header-btn'),'Connect Wallet');
    await action('fund-check','9.0000001 XLM');
    assert.match(await page.innerText('#bal-result .lab-amount'),/9.0000001 XLM/);
    await page.evaluate(()=>window.readFailed=true);
    await action('bal-btn','Balance check failed');
    assert.equal(await page.locator('#bal-result .lab-amount').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Test Lab generation, pending, confirmed, balance and stale feedback passed');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
