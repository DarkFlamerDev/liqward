'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),{pathToFileURL}=require('node:url');
const bytes=fs.readFileSync('index.html');const sourceSha=crypto.createHash('sha1').update('blob '+bytes.length).update(Buffer.from([0])).update(bytes).digest('hex');
const rows=[];
function check(name,pass,detail){rows.push({name,pass:!!pass,detail});console.log('RADAR_CHECK '+JSON.stringify(rows.at(-1)))}
(async()=>{const browser=await chromium.launch({headless:true});try{
for(const width of [320,390,1366])for(const theme of ['light','dark']){
  const prefix=width+' '+theme+' ';
  const c=await browser.newContext({viewport:{width,height:900},colorScheme:theme,reducedMotion:'reduce',bypassCSP:true});
  await c.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  const p=await c.newPage();let errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto(pathToFileURL(path.resolve('index.html')).href+'#/dashboard',{waitUntil:'domcontentloaded'});
  await p.locator('[data-page=dashboard].on').waitFor({state:'visible'});
  async function read(){return p.evaluate(()=>{let t=id=>document.getElementById(id)?.textContent.trim(),v=id=>document.getElementById(id)?.value;return {zone:t('radar-zone'),note:t('radar-zone-note'),trigger:t('radar-trigger'),triggerNote:t('radar-trigger-note'),distance:t('radar-distance'),time:t('radar-time'),timeNote:t('radar-time-note'),rateLabel:t('radar-rate-val'),rateNote:t('radar-rate-note'),slider:v('radar-rate'),number:v('radar-rate-num'),valid:document.getElementById('radar-rate-num').validity.valid,invalid:document.getElementById('radar-rate-num').getAttribute('aria-invalid'),hf:t('sim-hf'),liq:t('risk-liq'),debt:t('sim-debt'),rescueDisabled:document.getElementById('sim-rescue').disabled,verdict:t('sim-verdict'),overflow:document.documentElement.scrollWidth>innerWidth}})}
  async function setp(value){await p.locator('#sim-price').fill(String(value));return read()}
  async function setr(value){await p.locator('#radar-rate-num').fill(String(value));return read()}
  let d=await read();check(prefix+'initial independent formula',d.zone==='DANGER'&&d.trigger==='$0.439'&&d.distance==='16.5%'&&d.time==='≈5.9 days',d);
  for(const [price,zone,phrase] of [[.65,'SAFE','at or above'],[.474,'SAFE','at or above'],[.473,'WATCH','below'],[.439,'WATCH','not callable'],[.438,'DANGER','callable'],[.404,'DANGER','callable'],[.403,'DANGER','emergency'],[.351,'DANGER','emergency'],[.350,'DANGER','liquidation'],[.30,'DANGER','liquidation']]){
    d=await setp(price);check(prefix+'price boundary '+price,d.zone===zone&&d.note.includes(phrase),d);
  }
  check(prefix+'already below liquidation has honest trigger note',d.rescueDisabled&&d.time==='Already there'&&!/anyone may call|rescue callable/i.test(d.triggerNote),d);
  await setp(.42);
  for(const r of [1,3,5,10]){await p.locator('.radar-preset[data-rate="'+r+'"]').click();d=await read();let days=Math.log((300/(.95*1000*.90))/.42)/Math.log(1-r/100);let expected=days<1?'≈'+(days*24).toFixed(1)+' hours':days<30?'≈'+days.toFixed(1)+' days':'≈'+Math.round(days)+' days';check(prefix+'preset '+r,+d.slider===r&&+d.number===r&&d.time===expected&&d.invalid===null,d)}
  await p.locator('#radar-rate').fill('0.5');d=await read();check(prefix+'slider to field sync',+d.slider===.5&&+d.number===.5&&d.rateLabel==='0.5%/day'&&d.invalid===null,d);
  d=await setr('2.3');check(prefix+'typed in-range rate aligns visible slider',+d.slider===+d.number&&d.rateLabel==='2.3%/day',d);
  d=await setr('25');check(prefix+'typed outside slider range explains slider mismatch',+d.number===25&&/25\.0%/.test(d.timeNote)&&(+d.slider===25||/outside|range|typed|custom/i.test(d.timeNote+' '+d.rateLabel+' '+d.rateNote)),d);
  for(const r of ['','0','-1','100','101','1e-18','99.99']){d=await setr(r);check(prefix+'invalid rate '+JSON.stringify(r),d.time==='—'&&d.invalid==='true'&&d.zone==='DANGER',d)}
  d=await setr('0.01');check(prefix+'rate below input min fails validation or is displayed accurately',d.time==='—'||(d.rateLabel.includes('0.01')&&d.timeNote.includes('0.01')),d);
  d=await setr('99.95');check(prefix+'near 100 not displayed as rounded 100',d.time==='—'||!(/100\.0%/.test(d.rateLabel)||/100\.0%/.test(d.timeNote)),d);
  await p.locator('.radar-preset[data-rate="3"]').click();d=await read();check(prefix+'recover invalid then preset',d.invalid===null&&d.valid&&d.time==='≈5.9 days',d);
  await p.locator('#sim-budget').fill('0');d=await read();check(prefix+'reserve insufficient honest callability',d.rescueDisabled&&!/would be callable|anyone may call/i.test(d.note+' '+d.triggerNote),d);
  await p.locator('#sim-budget').fill('100');await p.locator('#sim-rescue').click();d=await read();check(prefix+'simulated rescue updates debt and trigger',Number(d.debt)<300&&d.zone==='SAFE'&&d.trigger!=='$0.439'&&d.rescueDisabled,d);
  await p.locator('#sim-reset').click();d=await read();check(prefix+'reset recomputes radar',d.zone==='DANGER'&&d.debt==='300.00'&&d.trigger==='$0.439'&&d.time==='≈5.9 days',d);
  await p.locator('#sim-reset').click();
  for(const [price,want] of [[.350,'0 rescues — too late'],[.351,'1 rescue'],[.420,'2 rescues']]){
    d=await setp(price);const result=await p.locator('#risk-runway').innerText();
    check(prefix+'runway eligible count at price '+price,result===want&&(price!==.350||d.rescueDisabled),{result,want,disabled:d.rescueDisabled,zone:d.zone,verdict:d.verdict});
  }
  // Real user actions reach threshold-rounding cases after rescue; no synthetic state.
  const edges=[[.354,.305,1.25,'DANGER'],[.359,.334,1.35,'WATCH'],[.381,.302,1.15,'DANGER'],[.412,.305,1,'DANGER']];
  for(const [first,next,threshold,zone] of edges){
    await p.locator('#sim-reset').click();await setp(first);
    await p.locator('#sim-rescue').click();d=await setp(next);
    const target=(1000*first*.9)/(300/.95)<1.15?1.45:1.35; const repay=Math.ceil((300-1000*first*.9*.95/target)*1.001*1e7-1e-6)/1e7; const debt=Math.round((300-repay)*1e7)/1e7;const exact=1000*next*.9/(debt/.95);
    check(prefix+'reachable threshold display '+threshold,Number.isFinite(exact)&&Math.abs(Number(d.debt)-debt)<.005001&&exact<threshold&&d.zone===zone&&(Number(d.hf)<threshold||d.hf.includes('<'+threshold.toFixed(3)))&&!d.note.includes('HF '+threshold.toFixed(3)+' is'),{exact,shown:d.hf,zone:d.zone,note:d.note,first,next});
  }
  await p.locator('#sim-reset').click();await setp(.405);await p.locator('#sim-rescue').click();await setp(.30);d=await setr('99.9');
  check(prefix+'under-one-minute and positive distance accurately labelled',!/^≈1 min$/.test(d.time)&&d.distance!=='0.0%'&&d.zone==='DANGER',{actualApproxSeconds:2.12136556699,actualDistancePercent:.016959064327,d});
  await p.locator('#sim-reset').click();await p.locator('.radar-preset[data-rate="3"]').click();await p.locator('#sim-rescue').click();d=await read();
  let intro=await p.locator('#predictive-radar p').first().innerText();
  check(prefix+'after rescue intro reflects new debt or explicitly labels initial position',+d.debt<300&&(!/1,000 XLM \/ 300 USDC/.test(intro)||/initial|starting|recorded|before rescue/i.test(intro)),{debt:d.debt,intro});
  await p.locator('#sim-reset').click();d=await read();
  check(prefix+'no document overflow or runtime errors',!d.overflow&&errors.length===0,{errors,overflow:d.overflow});
  await c.close();
}
}finally{await browser.close()}
const summary={sourceSha,total:rows.length,passed:rows.filter(x=>x.pass).length,failed:rows.filter(x=>!x.pass).map(x=>x.name)};console.log('RADAR_SUMMARY '+JSON.stringify(summary));fs.writeFileSync('radar-regression.json',JSON.stringify({summary,rows},null,2));if(summary.failed.length)process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1});
