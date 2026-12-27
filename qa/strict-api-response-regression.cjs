'use strict';
const H=require('../api/horizon.js'), F=require('../api/friendbot.js'), fs=require('node:fs'), crypto=require('node:crypto');
const checks=[], addr='GBMRCWGDDTO6M6OKAMKN7ZZYSDWEKDLXOT5RGQGMOFBDLRLEHKGLGBGM', hash='a'.repeat(64);
function record(name,pass,detail){checks.push({name,pass:!!pass,detail});console.log('STRICT_API_CHECK '+JSON.stringify(checks.at(-1)))}
function wrap(){return {headers:{},code:0,body:null,setHeader(k,v){this.headers[k.toLowerCase()]=v},status(c){this.code=c;return this},json(b){this.body=JSON.stringify(b);return this},send(b){this.body=b;return this}}}
function response(status,body,type='application/json'){return new Response(body,{status,headers:{'content-type':type}})}
let calls=0;function upstream(fn){calls=0;global.fetch=async(url,opt)=>{++calls;return fn(url,opt,calls)}}
async function req(handler,query){const res=wrap();await handler({method:'GET',headers:{'x-forwarded-for':'198.51.100.51'},query},res);return res}
function reset(){H._hits.clear();F._ipHits.clear();F._addrHits.clear()}
function seed(map,list){const now=Date.now();for(let i=0;i<5000;i++)map.set('fixture-'+i,list?[now]:now)}
(async()=>{
for(const path of ['api/horizon.js','api/friendbot.js']) console.log('STRICT_API_SOURCE '+path+' '+crypto.createHash('md5').update(fs.readFileSync(path)).digest('hex'));
for(const [status,body,type] of [[201,'<html>unexpected</html>','text/html'],[204,null,'application/json'],[302,'{"location":"elsewhere"}','application/json']]){
 reset();upstream(()=>response(status,body,type));const a=await req(H,{path:'/ledgers'});record('Horizon rejects unexpected '+status,a.code===502&&a.headers['cache-control']==='no-store',{status:a.code,cache:a.headers['cache-control'],calls});
 reset();upstream((u,o,n)=>n===1?response(status,body,type):response(200,JSON.stringify({hash})));const b=await req(F,{addr});const c=await req(F,{addr});record('Friendbot rejects unexpected '+status+' and permits valid retry',b.code===502&&b.headers['cache-control']==='no-store'&&c.code===200&&calls===2,{first:b.code,retry:c.code,calls});
}
reset();seed(H._hits,true);upstream(()=>response(200,'{"_embedded":{"records":[]}}'));let r=await req(H,{path:'/ledgers'});record('Horizon limiter capped at 5000 with valid request control',H._hits.size<=5000&&r.code===200,{size:H._hits.size,status:r.code});
reset();seed(F._ipHits,true);seed(F._addrHits,true);upstream(()=>response(200,JSON.stringify({hash})));r=await req(F,{addr});record('Friendbot IP limiter capped at 5000',F._ipHits.size<=5000&&r.code===200,{size:F._ipHits.size,status:r.code});record('Friendbot address limiter capped at 5000',F._addrHits.size<=5000&&r.code===200,{size:F._addrHits.size,status:r.code});
reset();upstream(()=>response(200,'{"successful":true}'));r=await req(H,{path:'/transactions/'+hash});record('Horizon valid immutable 200 still works',r.code===200&&/s-maxage=15/.test(r.headers['cache-control']),r);
console.log('STRICT_API_SUMMARY '+JSON.stringify({total:checks.length,passed:checks.filter(x=>x.pass).length,failed:checks.filter(x=>!x.pass).map(x=>x.name)}));if(checks.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
