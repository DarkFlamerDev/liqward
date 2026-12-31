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
    let playerChecked=false;
    async function check(id) {
      await page.locator('.page.on[data-page="'+id+'"]').waitFor({timeout:5000});
      const src = await player.getAttribute('src');
      if (id === 'video' && !playerChecked) {
        playerChecked=true;
        assert.equal(src,null);
        assert.equal(await page.locator('[data-page=video] video,#current-tour,#play-short').count(),0);
        await page.locator('#long-demo summary').click();
        await page.waitForFunction(()=>document.getElementById('demo-video-embed').src.startsWith('https://www.youtube-nocookie.com/embed/'));
        await page.locator('#long-demo summary').click();
        await page.waitForFunction(()=>!document.getElementById('demo-video-embed').hasAttribute('src'));
      }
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
      if (!await page.locator('#demo-actions').isVisible()) await page.locator('details:has(#demo-actions) > summary').click();
      assert.ok(await page.locator('#demo-actions').evaluate(el => el.scrollWidth<=el.clientWidth));
      for (const id of ['dashboard','proof','testlab']) {
        await page.locator('#demo-actions a[href="#/'+id+'"]').click({timeout:5000});
        await check(id);
        await page.goBack();
        await check('video');
      }
      await go('proof');
      const offset=await page.evaluate(()=>{
        scrollTo({top:document.body.scrollHeight,behavior:'instant'});
        return scrollY;
      });
      assert.ok(offset>0);
      await go('position');
      await page.goBack();
      await check('proof');
      assert.ok(Math.abs(await page.evaluate(()=>scrollY)-offset)<2);
      await go('position');
      await page.locator('.page.on[data-page="position"] [data-jump="judge-live"]').click();
      await check('home');
      await page.waitForFunction(()=>{
        const y=document.querySelector('#judge-live').getBoundingClientRect().top;
        return y>=document.querySelector('header.site').offsetHeight-1 && y<innerHeight;
      });
      await page.locator('#lw-tour-start').click();
      await page.locator('#lw-tour-close').click();
      await page.locator('#judge-live > a.btn[href="#/testlab"]').click();
      await check('testlab');
      await go('home');
    }
    const gauge=page.locator('#hero-canvas');
    await gauge.scrollIntoViewIfNeeded();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.waitForTimeout(300);
    const capture=()=>gauge.evaluate(c=>c.toDataURL());
    const startFrame=await capture();
    await page.waitForTimeout(350);
    assert.notEqual(await capture()===startFrame,true,'gauge should animate');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForTimeout(300);
    const still=await capture();
    await page.waitForTimeout(350);
    assert.ok(await capture()===still,'gauge should pause');
    console.log('Gauge animation and reduced motion passed');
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
    await page.evaluate(()=>{
      window.failedSdk=[];
      const append=document.head.appendChild.bind(document.head);
      document.head.appendChild=el=>{
        if(el.tagName==='SCRIPT')window.failedSdk.push(new WeakRef(el));
        return append(el);
      };
    });
    const start = Date.now();
    for(let i=0;i<10;i++) await cycle();
    const ms = Date.now()-start;
    console.log('METRICS',JSON.stringify({transitions:50,ms,before,after:await snapshot()}));
    await page.evaluate(()=>window.lwLoadSdk());
    const retained=await page.evaluate(()=>window.failedSdk.filter(ref=>ref.deref()?.onerror||ref.deref()?.onload).length);
    console.log('SDK handlers retained after load failure',retained);
    assert.equal(retained,0);
    // Isolate frame navigation from the app and locator polling.
    for(const mode of ['routes','video','blank-frame','blocked-frame']){
      const control=mode.endsWith('frame');
      if(control)await page.setContent('<iframe></iframe>');
      const run=()=>page.evaluate(async mode=>{
        for(let n=0;n<10;n++){
          if(mode.endsWith('frame')){
            for(const active of [true,false]){
              const f=document.createElement('iframe');
              if(active)f.src=mode==='blank-frame'?'about:blank':'https://example.invalid/embed';
              document.querySelector('iframe').replaceWith(f);
              await new Promise(done=>setTimeout(done,30));
            }
          }else{
            for(const id of [mode==='video'?'video':'checklist','dashboard','proof','testlab','home']){
              await new Promise(resolve=>{
                window.addEventListener('hashchange',resolve,{once:true});
                location.hash='/'+id;
              });
              await new Promise(done=>setTimeout(done,12));
            }
          }
        }
      },mode);
      const initial=await snapshot();
      await run();
      const end=await snapshot();
      console.log('MEMORY',mode,JSON.stringify({initial,end}));
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(err => {console.error(err);process.exitCode=1});
