'use strict';
const engine=process.env.QA_BROWSER||'chromium';
const browserType=require('playwright')[engine];
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const path=require('node:path');
const viewports=[[320,740],[360,800],[390,844],[768,1024],[1024,768],[1366,768],[1440,900]];
const pages=['home','judges','honesty','limitations','dashboard','testlab','position','keeper','proof','video','checklist','docs','engineering'];
const base=pathToFileURL(path.resolve(process.argv[2]||'index.html')).href;
(async()=>{
 const browser=await browserType.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:engine==='chromium'?['--no-sandbox']:[]});
 const results=[];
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
 let gapMetrics=null;const masonry=active.querySelector('.masonry');if(['keeper','testlab'].includes(routeName)&&width>1100&&masonry){const mb=box(masonry),items=[...masonry.querySelectorAll(':scope > .card,:scope > .note,:scope > .grid > .card,:scope > .grid > .note')].filter(shown).map(box);const cols=[mb.l+mb.w*.25,mb.l+mb.w*.75].map(x=>items.filter(c=>c.l<=x&&c.r>=x).sort((a,b)=>a.t-b.t));const ends=cols.map(c=>Math.max(0,...c.map(r=>r.b)));const maxGap=Math.max(0,...cols.flatMap(c=>c.slice(1).map((v,i)=>v.t-c[i].b)));gapMetrics={maxInternalGap:Math.round(maxGap),endGap:Math.round(Math.abs(ends[0]-ends[1]))};}
 return {route:routeName,gapMetrics,theme:document.documentElement.getAttribute('data-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'),width,height:innerHeight,cardWidths:cards.map(c=>Math.round(c.w)),issues:[...new Set(issues)]};
 },{routeName,width});const row=await measure();if(routeName==='proof'){const details=page.locator('[data-page="proof"] details:not([open]) > summary');if(await details.count()){const summary=page.locator('[data-page="proof"] details > summary').first();await summary.click();const expanded=await measure();row.issues.push(...expanded.issues.map(x=>'expanded history: '+x));await summary.click();}}if(row.gapMetrics)console.log(`${width} ${theme} ${routeName} gaps ${JSON.stringify(row.gapMetrics)}`);if(row.theme!==theme)row.issues.push('theme mismatch');if(width<=1140){const menu=page.locator(width<=760?'#lp-menu':'#menu-btn');await menu.click();const panel=page.locator('#lp-drawer');if(!await panel.isVisible())row.issues.push('mobile navigation does not open');await panel.locator('#lp-end').click();if(await panel.isVisible())row.issues.push('mobile navigation does not close');
 // Closing the drawer consumes its history entry asynchronously on WebKit.
 // Verify the original page before beginning the next navigation.
 await page.waitForFunction(route=>!history.state?.lpOpen&&document.querySelector('.page.on')?.dataset.page===route,routeName,{timeout:5000});
 }results.push(row);if(row.issues.length)console.log(`${width} ${theme} ${routeName} FAIL ${row.issues.slice(0,3).join('; ')}`);
 }
 await ctx.close();
 }
 }
 await require("./round3.cjs")(browser,base);
 }finally{await browser.close()}
 fs.writeFileSync(process.env.QA_OUTPUT||'responsive-results.json',JSON.stringify(results,null,2));
 console.log(JSON.stringify({total:results.length,pass:results.filter(r=>!r.issues.length).length,fail:results.filter(r=>r.issues.length).length}));
 process.exitCode=results.some(r=>r.issues.length)?1:0;
})().catch(e=>{console.error(e);process.exitCode=2});
