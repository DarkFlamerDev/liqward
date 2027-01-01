// Small deterministic checks. Does not create a wallet or contact a server.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('index.html','utf8');
function section(start,end){const i=src.indexOf(start),j=src.indexOf(end,i);assert(i>=0&&j>i);return src.slice(i,j)}
const bg=section('function loop(){\n  rafId=null;', 'function setBackground(idx)');
for(const hz of [60,120]){
 let now=0,frame,paints=0,listener;
 const canvas=()=>({ctx:{},cv:{style:{}}});
 const ctx={front:canvas(),back:canvas(),document:{hidden:false,addEventListener(){}},performance:{now:()=>now},
   motionQuery:{addListener(fn){listener=fn}},requestAnimationFrame(fn){frame=fn;return 1},
   cancelAnimationFrame(){frame=null},RM:false,fading:false,lastT:0,rafId:null,
   drawFrame(t){paints++;ctx.lastT=t}};
 vm.runInNewContext(bg+';loop()',ctx);
 for(let i=1;i<=hz;i++){now=i*1000/hz;frame()}
 assert.equal(paints,30);listener({matches:true});assert.equal(frame,null);
 listener({matches:false});ctx.document.hidden=true;const previous=paints;
 const f=frame;frame=null;f();assert.equal(frame,null);assert.equal(paints,previous);
 console.log(hz+' callbacks, 30 steady paints, legacy motion listener and hidden pause passed');
}
for(const rule of ['min-height:100','max-height:55','max-height:42','max-height:90'])
 assert.ok(src.includes(rule+'vh;'+rule+'dvh'));
const timers=new Map();let id=0;
const timeout=vm.runInNewContext(section('function srWithTimeout(', '/* Read-only snapshot retry')+';srWithTimeout',{
 setTimeout(fn){timers.set(++id,fn);return id},clearTimeout(i){timers.delete(i)}
});
(async()=>{
 assert.equal(await timeout(Promise.resolve(1),100,'Wallet'),1);
 assert.equal(timers.size,0);
 await assert.rejects(timeout(Promise.reject(Error('cancelled')),100,'Wallet'),/cancelled/);
 assert.equal(timers.size,0);
 const hang=timeout(new Promise(()=>{}),6000,'Wallet detection');
 timers.get(id)();await assert.rejects(hang,/timed out/);assert.equal(timers.size,0);
 console.log('Viewport fallbacks, completion, rejection and timeout cleanup passed');
})().catch(e=>{console.error(e);process.exitCode=1});
