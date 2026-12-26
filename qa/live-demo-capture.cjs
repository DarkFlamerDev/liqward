// Signed-out, read-only end-to-end screen recording. No faucet, wallet or chain writes.
const {chromium}=require("playwright");
const fs=require("node:fs");
const assert=require("node:assert/strict");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const expected=fs.readFileSync("qa/live-demo-trigger.txt","utf8").trim();
assert.match(expected,/^2026-12-26\.\d{4}-ist$/);
fs.mkdirSync("capture",{recursive:true});
const browser=await chromium.launch({headless:true});
const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,recordVideo:{dir:"capture",size:{width:1440,height:900}},colorScheme:"light"});
const page=await ctx.newPage(),video=page.video(),events=[];
const snap=async(label)=>{events.push({label,at:new Date().toISOString(),url:page.url(),stamp:await page.locator("meta[name=liqward-build]").getAttribute("content").catch(()=>null)});console.log(JSON.stringify(events.at(-1)))};
let ok=false;
try{
 const response=await page.goto("https://liqward.vercel.app/#/home",{waitUntil:"domcontentloaded",timeout:20000});assert(response.ok());
 await page.locator("main .page.on").waitFor({state:"visible",timeout:10000});
 assert.equal(await page.locator("meta[name=liqward-build]").getAttribute("content"),expected,"Wrong deployed build");
 await page.locator("#netbar.ok").waitFor({state:"visible",timeout:20000});
 await snap("Actual production homepage and functioning Horizon connection");await wait(4000);
 const guide=page.getByText("Judge it in one minute",{exact:true});
 if(await guide.isVisible()){await guide.scrollIntoViewIfNeeded();await wait(3500);}
 await page.locator("#main-nav").getByRole("link",{name:"Dashboard",exact:true}).click();
 await page.locator("#sim-price").waitFor({state:"visible"});
 await page.locator("#sim-price").scrollIntoViewIfNeeded();await wait(3000);
 await page.locator("#sim-price").focus();
 const prior=await page.locator("#sim-price").inputValue();
 for(let i=0;i<16;i++)await page.locator("#sim-price").press("ArrowLeft");
 assert.notEqual(await page.locator("#sim-price").inputValue(),prior);
 await snap("Actual slider moved; simulation only");await wait(3500);
 await page.locator("#sim-reset").click();await wait(1500);
 const hfBefore=Number(await page.locator("#sim-hf").innerText());
 await page.locator("#sim-rescue").click();
 await page.waitForFunction(v=>Number(document.querySelector("#sim-hf").textContent)>v,hfBefore,{timeout:5000});
 await snap("Simulated rescue UI updated; no real funds moved");await wait(4500);
 const runway=page.locator("#risk-runway");await runway.scrollIntoViewIfNeeded();await wait(3500);
 await page.locator("#main-nav").getByRole("link",{name:"Rescue Proof",exact:true}).click();
 await page.getByRole("heading",{name:/HF 1\.1969.*1\.3501/}).scrollIntoViewIfNeeded();await wait(4500);
 await page.locator("#verify-all").scrollIntoViewIfNeeded();await page.locator("#verify-all").click();
 await page.waitForFunction(()=>/45\s*\/\s*45 match Horizon/.test(document.querySelector("#verify-all-status")?.textContent||""),null,{timeout:65000});
 await snap(await page.locator("#verify-all-status").innerText());await wait(4500);
 // Scroll the actual receipt and transaction links into view. These historical records are checked live.
 await page.locator("#receipt-proof-text").scrollIntoViewIfNeeded();await wait(4000);
 const rescue=page.getByRole("link",{name:"Open rescue tx",exact:true});
 const url=await rescue.getAttribute("href");assert(url.includes("31c4166a4826b5a4447af28cb8139d93e256f5a0595e42444f4d9007a89735ad"));
 await snap("Actual rescue explorer link verified; recorded closed/idle receipt");
 // Show a real public balance lookup; no secret key or funding action.
 await page.locator("#main-nav").getByRole("link",{name:"Test Lab",exact:true}).click();
 await page.locator("#bal-addr").fill("GAI6TGEOPZYWSEI7NW5D7UR7XM2QMLBWMM3N7LYQ4W6XA4ODDKJSWCUK");
 await page.locator("#bal-btn").click();
 await page.waitForFunction(()=>{const t=document.querySelector("#bal-result")?.innerText||"";return /XLM|balance/i.test(t)&&!/loading|checking/i.test(t)},null,{timeout:20000});
 await snap("Actual public testnet account read");await wait(4000);
 await page.getByRole("heading",{name:/Connect Varial wallet/}).scrollIntoViewIfNeeded();await wait(3500);
 ok=true;
}finally{
 fs.writeFileSync("capture/observations.json",JSON.stringify({passed:ok,expected,events},null,2));
 await ctx.close();const file=await video.path();fs.renameSync(file,"capture/live-demo.webm");await browser.close();
}
})().catch(e=>{console.error(e);process.exitCode=1});
