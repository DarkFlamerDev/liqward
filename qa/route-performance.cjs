// Cloud Chromium diagnostic. Uses only local frontend assets and no wallet.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(pathToFileURL(resolve('index.html')).href+'#/home');
  console.log('Offline navigation ms',await page.evaluate(()=>performance.getEntriesByType('navigation')[0].duration));
  const routes=['dashboard','proof','testlab','honesty','home'];
  for(let i=0;i<=100;i++){
   if(i%25===0){
    await cdp.send('HeapProfiler.collectGarbage');
    const {metrics}=await cdp.send('Performance.getMetrics');
    console.log(i,Object.fromEntries(metrics.filter(m=>['JSHeapUsedSize','Nodes','JSEventListeners','ScriptDuration','TaskDuration'].includes(m.name)).map(m=>[m.name,m.value])));
   }
   if(i===100)break;
   const route=routes[i%routes.length];
   await page.evaluate(r=>location.hash='#/'+r,route);
   await page.locator('[data-page="'+route+'"]').waitFor({state:'visible',timeout:5000});
   await page.waitForTimeout(750);
  }
  if(errors.length)throw Error(errors.join('\n'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
