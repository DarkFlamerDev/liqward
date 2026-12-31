// Testnet reads only. Never forward caller URLs, credentials or submissions.
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const fail = (status,error)=>res.status(status).json({error});
  if(req.method!=='POST') return fail(405,'Use POST');
  if(req.headers['sec-fetch-site']==='cross-site') return fail(403,'Same origin only');
  if(!/^application\/json\b/i.test(req.headers['content-type']||''))return fail(415,'Expected JSON');
  const b=req.body;
  if(!b||b.jsonrpc!=='2.0'||!['string','number'].includes(typeof b.id))return fail(400,'Invalid request');
  const p=b.params;
  const valid=b.method==='getHealth'||(b.method==='getLedgerEntries'&&Array.isArray(p?.keys)&&p.keys.length===1&&typeof p.keys[0]==='string')||
    (b.method==='simulateTransaction'&&typeof p?.transaction==='string'&&p.transaction.length>0);
  if(!valid)return fail(400,'Unsupported read');
  const body=JSON.stringify({jsonrpc:'2.0',method:b.method,id:b.id,params:p});
  if(Buffer.byteLength(body)>32768)return fail(413,'Request too large');
  try{
    const r=await fetch('https://soroban-testnet.stellar.org',{method:'POST',body,headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(6500),redirect:'error'});
    if(!r.ok)return fail(r.status===429?429:502,'Testnet unavailable');
    const result=await r.json();
    if(result.id!==b.id||result.jsonrpc!=='2.0'||(!result.result&&!result.error))return fail(502,'Invalid response');
    return res.status(200).json(result);
  }catch{return fail(502,'Testnet unavailable');}
};
