const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    const base = pathToFileURL('index.html').href;
    const player = page.locator('#demo-video-embed');
    async function check(id) {
      await page.locator('.page.on[data-page="'+id+'"]').waitFor({timeout:5000});
      const src = await player.getAttribute('src');
      if (id === 'video') assert.ok(src?.startsWith('https://www.youtube-nocookie.com/embed/'));
      else assert.equal(src, null);
    }
    async function go(id) {
      await page.evaluate(id => {location.hash = '/'+id}, id);
      await check(id);
    }
    for (const width of [360,1280]) {
      await page.setViewportSize({width,height:800});
      await page.goto(base+'#/video');
      await check('video');
      assert.ok(await page.locator('#demo-actions').evaluate(el => el.scrollWidth<=el.clientWidth));
      for (const id of ['dashboard','proof','testlab']) {
        await page.locator('#demo-actions a[href="#/'+id+'"]').click({timeout:5000});
        await check(id);
        await page.goBack();
        await check('video');
      }
      await go('home');
    }
    const cdp = await page.context().newCDPSession(page);
    async function snapshot() {
      await page.waitForTimeout(1000);
      await cdp.send('HeapProfiler.collectGarbage');
      return {...await cdp.send('Memory.getDOMCounters'),heap:(await cdp.send('Runtime.getHeapUsage')).usedSize};
    }
    const cycle = async () => {
      for (const id of ['video','dashboard','proof','testlab','home']) await go(id);
    };
    await cycle();
    const before = await snapshot();
    const start = Date.now();
    for(let i=0;i<10;i++) await cycle();
    const ms = Date.now()-start;
    console.log('METRICS',JSON.stringify({transitions:50,ms,before,after:await snapshot()}));
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(err => {console.error(err);process.exitCode=1});
