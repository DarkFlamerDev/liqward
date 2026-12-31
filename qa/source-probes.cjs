const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),docs=fs.readFileSync('llms.txt','utf8');
let data;
const probe=new Function('liveFetch',html.slice(html.indexOf('async function probe('),html.indexOf('function initHealth('))+';return probe')(async()=>data);
(async()=>{
  const rpc={jsonrpc:'2.0',id:1,result:{status:'healthy'}};
  for(const change of [{},{id:999},{jsonrpc:'1.0'},{error:null}]){
    data={ok:true,status:200,json:async()=>({...rpc,...change})};
    const result=await probe('RPC','rpc',{method:'POST',body:'{"id":1}'});
    assert.equal(result.state==='PASS',!Object.keys(change).length);
  }
  for(const [type,body,ok] of [['text/plain; charset=utf-8',docs,true],['text/html',docs,false],['text/plain','# LiqWard',false],['text/plain','<html>'+docs,false]]){
    data={ok:true,status:200,text:async()=>body,headers:{get:()=>type}};
    assert.equal((await probe('docs','/llms.txt')).state==='PASS',ok);
  }
  console.log('RPC correlation and documentation probes passed');
})();
