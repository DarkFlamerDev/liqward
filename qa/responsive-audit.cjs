'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const path=require('node:path');
const viewports=[[320,700],[360,800],[390,844],[412,915],[768,1024],[980,850],[1024,768],[1180,900],[1280,2400],[1366,768],[1440,900]];
const pages=['home','judges','dashboard','testlab','position','keeper','proof','video','checklist','docs','engineering'];
const base=pathToFileURL(path.resolve(process.argv[2]||'index.html')).href;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const results=[];fs.mkdirSync('qa-screens',{recursive:true});
 try{
 for(const [width,height] of viewports){
 for(const theme of ['light','dark']){
 const ctx=await browser.newContext({viewport:{width,height},colorScheme:theme,reducedMotion:'reduce'});
 // An isolated offline copy tests layout, not live RPC/asset availability.
 await ctx.route('**/*',route=>route.request().url().startsWith('file:')?route.continue():route.abort());
 const page=await ctx.newPage();await page.goto(base+'#/home',{waitUntil:'domcontentloaded'});
 for(const routeName of pages){
 await page.goto(base+'#/'+routeName,{waitUntil:'domcontentloaded'});
 await page.locator(`[data-page="${routeName}"]`).waitFor({state:'visible',timeout:6000});
 await page.waitForTimeout(220); // layout debounce/route transition settle
 const measure=()=>page.evaluate(({routeName,width})=>{
 const active=document.querySelector(`[data-page="${routeName}"]`),root=document.documentElement;
 const box=el=>{const r=el.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 const header=box(document.querySelector('header.site'));
 // Chromium exposes layout rects even inside closed <details>; only summary is visible.
 const shown=el=>{for(let p=el;p&&p!==active;p=p.parentElement){if(p.tagName==='DETAILS'&&!p.open&&p!==el){const summary=p.querySelector(':scope > summary');if(!summary||!summary.contains(el))return false;}}return el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'};
 const cards=[...active.querySelectorAll('.card')].filter(el=>shown(el)&&el.getBoundingClientRect().height>0).map(el=>({el,...box(el),name:el.querySelector('h2,h3')?.textContent?.trim()||el.textContent.trim().slice(0,40)}));
 const issues=[];const maxW=root.clientWidth;
 if(root.scrollWidth>maxW+2)issues.push(`document overflow ${root.scrollWidth-maxW}px`);
 // A reserved scrollbar gutter can make the header 15px narrower than root.clientWidth.
 const body=box(document.body);
 if(Math.abs(header.l-body.l)>2||Math.abs(header.r-body.r)>3)issues.push(`header bounds ${header.l.toFixed(1)}–${header.r.toFixed(1)} vs body ${body.l.toFixed(1)}–${body.r.toFixed(1)}`);
 // Check descendant geometry, even if the page uses overflow-x:clip.
 const withinLocalScroller=el=>{for(let p=el.parentElement;p&&p!==active;p=p.parentElement){const x=getComputedStyle(p).overflowX;const b=box(p);if((x==='auto'||x==='scroll')&&b.l>=-2&&b.r<=maxW+2)return true;}return false};
 const escapes=el=>{const b=box(el);return b.w>0&&b.h>0&&(b.l<-2||b.r>maxW+2)};
 const out=[...active.querySelectorAll('*')].filter(el=>shown(el)&&!withinLocalScroller(el)&&!el.closest('svg')&&escapes(el));
 if(out.length)issues.push('uncontained content outside viewport: '+out.slice(0,3).map(el=>el.tagName+'.'+String(el.className).slice(0,25)).join(', '));
 const tw=document.createTreeWalker(active,NodeFilter.SHOW_TEXT);let tn;const textOverflow=[];
 while(tn=tw.nextNode()){const p=tn.parentElement;if(!tn.textContent.trim()||!p||withinLocalScroller(p)||p.closest('svg,script,style')||!shown(p))continue;const rg=document.createRange();rg.selectNodeContents(tn);if([...rg.getClientRects()].some(r=>r.width>0&&r.height>0&&(r.left<-2||r.right>maxW+2)))textOverflow.push(tn.textContent.trim().slice(0,40));}
 if(textOverflow.length)issues.push('text outside viewport: '+textOverflow.slice(0,3).join(' / '));
 for(const c of cards){if(c.w<Math.min(150,maxW*.42))issues.push(`narrow card ${c.name}: ${Math.round(c.w)}px`);if(c.l<-2||c.r>maxW+2)issues.push(`out-of-viewport card ${c.name}`);}
 for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
 const a=cards[i],b=cards[j];if(a.el.contains(b.el)||b.el.contains(a.el))continue;
 if(Math.min(a.r,b.r)-Math.max(a.l,b.l)>3&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>3)issues.push(`overlap ${a.name} / ${b.name}`);
 }

 // Visual readability: measure actual line fragments of ordinary words and
 // short numeric/time tokens in every visible table heading/cell/button/pill.
 // Long contract IDs/hashes and explicitly marked address data may wrap.
 const broken=[];let testedTokens=0,visibleTables=0;
 for(const table of active.querySelectorAll('table')){
   if(!shown(table)||!table.getBoundingClientRect().height)continue;
   visibleTables++;
   const title=table.closest('.card')?.querySelector('h2,h3,h4')?.textContent?.trim()||table.querySelector('th')?.textContent?.trim()||'Table '+visibleTables;
   const scan=document.createTreeWalker(table,NodeFilter.SHOW_TEXT);let n;
   while(n=scan.nextNode()){
     const p=n.parentElement;if(!p||!shown(p)||p.closest('.addr,svg,script,style'))continue;
     const value=n.textContent;
     for(const m of value.matchAll(/(?<![A-Za-z0-9])[A-Za-z]{3,24}(?![A-Za-z0-9])|(?<![A-Za-z0-9])\d{1,8}(?:[.,:]\d{1,8})+(?![A-Za-z0-9])/g)){
       const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);
       const rects=[...r.getClientRects()].filter(q=>q.width>0.5&&q.height>0.5);
       if(!rects.length)continue;testedTokens++;
       const lineTops=[...new Set(rects.map(q=>Math.round(q.top)))];
       if(lineTops.length>1)broken.push({table:title,word:m[0],lines:lineTops.length,cell:Math.round(p.closest('td,th')?.getBoundingClientRect().width||p.getBoundingClientRect().width)});
     }
   }
 }
 if(broken.length)issues.push('mid-word/numeric wrapping: '+broken.length+' tokens; '+broken.slice(0,6).map(x=>x.table+': '+x.word+' ('+x.lines+' lines, '+x.cell+'px cell)').join(' | '));
 let gapMetrics=null;const masonry=active.querySelector('.masonry');if(['keeper','testlab'].includes(routeName)&&width>1100&&masonry){const mb=box(masonry),items=[...masonry.querySelectorAll(':scope > .card,:scope > .note,:scope > .grid > .card,:scope > .grid > .note')].filter(shown).map(box);const cols=[mb.l+mb.w*.25,mb.l+mb.w*.75].map(x=>items.filter(c=>c.l<=x&&c.r>=x).sort((a,b)=>a.t-b.t));const ends=cols.map(c=>Math.max(0,...c.map(r=>r.b)));const maxGap=Math.max(0,...cols.flatMap(c=>c.slice(1).map((v,i)=>v.t-c[i].b)));gapMetrics={maxInternalGap:Math.round(maxGap),endGap:Math.round(Math.abs(ends[0]-ends[1]))};}

 let visualLayout=null;
 if(['dashboard','position','engineering'].includes(routeName)){
  const f=box(document.querySelector('footer'));const pageB=box(active);
  const main=box(document.querySelector('#app'));
  visualLayout={footerBottom:Math.round(f.b),viewportHeight:innerHeight,mainWidth:Math.round(main.w),tables:[],gaps:[]};
  if(f.b<innerHeight-3)issues.push('footer floating above viewport bottom '+Math.round(innerHeight-f.b)+'px');
  if(routeName==='dashboard'){
   const grid=active.querySelector('.masonry');const items=[...grid.querySelectorAll(':scope>.card,:scope>.grid>.card,:scope>.grid>.grid.g2s')].filter(shown).map(el=>({id:el.id||el.className,...box(el)})).sort((a,b)=>a.t-b.t);
   const gb=box(grid);const gap=Math.max(0,...items.slice(1).map((v,i)=>v.t-items[i].b));
   visualLayout.gaps.push({name:'dashboard long-card rows',maxGap:Math.round(gap),widths:items.map(x=>({id:x.id,w:Math.round(x.w)}))});
   if(gap>24)issues.push('dashboard large row gap '+Math.round(gap)+'px');
   if(items.some(x=>Math.abs(x.w-gb.w)>3))issues.push('dashboard long card squeezed into a partial-width column');
   if(!items[0]?.id.includes('card-sim'))issues.push('dashboard simulator not first');
   const risk=active.querySelector('.risk-grid'),sc=active.querySelector('.risk-scen');if(risk&&sc&&Math.abs(box(risk).w-box(sc).w)>3)issues.push('risk scenario squeezed into narrow column');
  }
  if(width>1100 && (routeName==='position'||routeName==='engineering')){
   const pair=routeName==='position'?[active.querySelector('.card-pool'),active.querySelector('.card-lookup')]:[...active.querySelectorAll(':scope>.grid.g2>.card')];
   if(pair.length===2&&pair.every(Boolean)){const [x,y]=pair.map(box),gap=Math.round(Math.abs(x.b-y.b));visualLayout.gaps.push({name:'side-by-side card bottom mismatch',gap});if(gap>3)issues.push('unequal side-by-side cards '+gap+'px');}
  }
  if(width>1100)for(const table of active.querySelectorAll('table')){
   if(!shown(table)||!box(table).h)continue;const card=table.closest('.card'),tb=box(table),cb=card&&box(card);
   const over=Math.max(0,table.scrollWidth-table.clientWidth,cb?tb.r-cb.r+10:0,...[...table.querySelectorAll('td,th')].filter(shown).map(x=>box(x).r-tb.r));
   const label=card?.querySelector('h3')?.innerText||table.querySelector('th')?.innerText||'table';
   visualLayout.tables.push({label,width:Math.round(tb.w),overflow:Math.round(over)});
   if(over>3)issues.push('desktop table clipped/overflow '+label+' '+Math.round(over)+'px');
  }
 }
 return {route:routeName,visualLayout,gapMetrics,readability:{visibleTables,testedTokens,brokenTokens:broken.length,examples:broken.slice(0,12)},theme:document.documentElement.getAttribute('data-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'),width,height:innerHeight,cardWidths:cards.map(c=>Math.round(c.w)),issues:[...new Set(issues)]};
 },{routeName,width});const row=await measure();if(routeName==='dashboard'){
   // Populate synthetic long RPC results in the offline copy, matching the actual UI shape.
   // No live simulation or transactions here; this reproduces the post-action layout.
   await page.evaluate(()=>{const rows=[...document.querySelectorAll('#atk-rows tr')];rows.forEach((r,i)=>{const cells=r.querySelectorAll('td');if(cells.length!==4)return;cells[2].textContent=i===1?'simulation SUCCESS · would leave reserve 6.5930623 USDC · ledger 6469060 · not submitted':('refused: HostError: Error(Contract, #'+(i===0?9:10)+') — #'+(i===0?'9 NoDebt':'10 OwnerMismatch')+' · ledger 6469060'+(i===rows.length-1?' · Error(Contract, #10) · diagnostic: token transfer cannot receive bounty because the account trustline does not exist; transaction simulation refused; no funds moved; XDR validation did not complete.':''));
   const badge=cells[3].querySelector('.pill');if(badge)badge.textContent=i===1?'CONTROL OK':'VERIFIED REFUSAL';});});
   const dyn=await measure();row.issues.push(...dyn.issues.map(x=>'populated Attack Lab: '+x));row.readability.dynamic=dyn.readability;
   const overflow=await page.evaluate(()=>{const t=document.querySelector('#attack-lab table');return Math.round(t.parentElement.scrollWidth-t.parentElement.clientWidth);});
   console.log('DYNAMIC_ATTACK_TABLE',width,theme,overflow);if(width>1100&&overflow>3)row.issues.push('populated Attack Lab wrapper overflow '+overflow+'px');
 }if(routeName==='proof'){const details=page.locator('[data-page="proof"] details:not([open]) > summary');if(await details.count()){const summary=page.locator('[data-page="proof"] details > summary').first();await summary.click();const expanded=await measure();row.issues.push(...expanded.issues.map(x=>'expanded history: '+x));row.readability.expanded=expanded.readability;await summary.click();}}if(row.visualLayout&&width>1100)console.log(`${width} ${theme} ${routeName} VISUAL ${JSON.stringify(row.visualLayout)}`);if(row.gapMetrics)console.log(`${width} ${theme} ${routeName} gaps ${JSON.stringify(row.gapMetrics)}`);if(row.theme!==theme)row.issues.push('theme mismatch');if(width<=1140){const menu=page.locator('#menu-btn');await menu.click();const panel=page.locator('#menu-panel');if(!await panel.isVisible())row.issues.push('mobile navigation does not open');await menu.click();if(await panel.isVisible())row.issues.push('mobile navigation does not close');}results.push(row);if([1180,1280,1366,1440].includes(width)&&['dashboard','position','engineering'].includes(routeName)){try{await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`qa-screens/${width}-${theme}-${routeName}-full.png`,fullPage:true,animations:'disabled'});if(routeName==='dashboard'){for(const id of ['protection-envelope','attack-lab','dual-keeper-race'])await page.locator('#'+id).screenshot({path:`qa-screens/${width}-${theme}-${id}.png`,animations:'disabled'});}}catch(e){console.log('VISUAL_SCREENSHOT_ERROR',String(e))}}if([390,768,1366].includes(width)&&['judges','dashboard','engineering','proof','testlab','keeper'].includes(routeName)){try{const t=page.locator(`[data-page="${routeName}"] table`).first();if(await t.count()){await t.evaluate(e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:`qa-screens/${width}-${theme}-${routeName}.png`,animations:'disabled'});await page.evaluate(()=>window.scrollTo(0,0));}}catch(e){console.log('SCREENSHOT_UNAVAILABLE',width,theme,routeName,String(e));}}if(row.issues.length)console.log(`${width} ${theme} ${routeName} FAIL ${row.issues.slice(0,3).join('; ')}`);
 }
 await ctx.close();
 }
 }
 }finally{await browser.close()}
 fs.writeFileSync(process.env.QA_OUTPUT||'responsive-results.json',JSON.stringify(results,null,2));
 console.log(JSON.stringify({total:results.length,pass:results.filter(r=>!r.issues.length).length,fail:results.filter(r=>r.issues.length).length,readabilityFailures:results.filter(r=>r.readability.brokenTokens||r.readability.expanded?.brokenTokens||r.readability.dynamic?.brokenTokens).length,brokenTokens:results.reduce((s,r)=>s+r.readability.brokenTokens+(r.readability.expanded?.brokenTokens||0)+(r.readability.dynamic?.brokenTokens||0),0),testedTokens:results.reduce((s,r)=>s+r.readability.testedTokens+(r.readability.expanded?.testedTokens||0)+(r.readability.dynamic?.testedTokens||0),0)}));
 process.exitCode=results.some(r=>r.issues.length)?1:0;
})().catch(e=>{console.error(e);process.exitCode=2});
