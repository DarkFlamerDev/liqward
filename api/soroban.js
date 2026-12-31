// Testnet reads only. Never forward caller URLs, credentials or submissions.
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0;
const ledger=v=>Number.isSafeInteger(v)&&v>0&&v<=4294967295;
function validResponse(r,b){
  if(!object(r)||r.id!==b.id||r.jsonrpc!=='2.0'||('error' in r)===('result' in r))return false;
  if('error' in r)return object(r.error)&&Number.isSafeInteger(r.error.code)&&text(r.error.message);
  const v=r.result;
  if(!object(v)||!ledger(v.latestLedger))return false;
  if(b.method==='getHealth')return ['healthy','unhealthy'].includes(v.status)&&
    ledger(v.oldestLedger)&&v.oldestLedger<=v.latestLedger&&ledger(v.ledgerRetentionWindow);
  if(b.method==='getLedgerEntries')return Array.isArray(v.entries)&&v.entries.length<=1&&
    v.entries.every(e=>object(e)&&text(e.key)&&e.key===b.params.keys[0]&&text(e.xdr)&&ledger(e.lastModifiedLedgerSeq)&&e.lastModifiedLedgerSeq<=v.latestLedger);
  if('error' in v)return text(v.error)&&v.results==null;
  if(!text(v.transactionData)||typeof v.minResourceFee!=='string'||!/^\d+$/.test(v.minResourceFee))return false;
  return Array.isArray(v.results)&&v.results.length===1&&v.results.every(x=>object(x)&&text(x.xdr)&&
    (x.auth==null||Array.isArray(x.auth)&&x.auth.every(text)));
}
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
    if(!validResponse(result,b))return fail(502,'Invalid response');
    return res.status(200).json(result);
  }catch{return fail(502,'Testnet unavailable');}
};
