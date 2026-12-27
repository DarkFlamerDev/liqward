/* Same-origin Horizon testnet read proxy. Strict allowlist, StrKey
   checksum validation, bounded per-process rate limit (serverless
   instances each hold their own map — a soft limit, not a global one).
   Only successful reads are cacheable; every error is no-store. */
const hits=new Map();
const MAX_KEYS=5000, MAX_PER_IP=300, WINDOW_MS=60000, MAX_BODY=2000000;
const ALLOW=[/^\/$/, /^\/transactions\/[0-9a-f]{64}$/,
  /^\/transactions\/[0-9a-f]{64}\/effects$/,
  /^\/accounts\/(G[A-Z2-7]{55})$/, /^\/ledgers$/, /^\/ledgers\/\d{1,12}$/];
function crc16(buf){let crc=0;for(const b of buf){crc^=b<<8;
  for(let i=0;i<8;i++)crc=(crc&0x8000)?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}return crc;}
function validStrKey(s){
  if(!/^G[A-Z2-7]{55}$/.test(s))return false;
  const A="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";let bits=0,val=0;const out=[];
  for(const ch of s){val=(val<<5)|A.indexOf(ch);bits+=5;
    if(bits>=8){out.push((val>>(bits-8))&0xff);bits-=8;}}
  if(out.length!==35||out[0]!==0x30)return false; /* 0x30 = ed25519 public key */
  const want=out[33]|(out[34]<<8);
  return crc16(Buffer.from(out.slice(0,33)))===want;
}
/* Expired entries pruned; capacity hard-bounded — oldest keys evicted
   so the map can never grow past MAX_KEYS even under fresh-IP flood. */
function prune(map,now,windowMs){
  if(map.size<=MAX_KEYS)return;
  for(const [k,arr] of map){const keep=arr.filter(t=>now-t<windowMs);
    if(keep.length)map.set(k,keep);else map.delete(k);}
  while(map.size>MAX_KEYS)map.delete(map.keys().next().value);
}
/* Body read with a hard size cap; abort signal stays live throughout. */
async function readBody(r){
  if(!r.body||typeof r.body.getReader!=="function"){
    const body=await r.text();
    if(Buffer.byteLength(body,"utf8")>MAX_BODY)throw new Error("upstream body too large");
    return body;
  }
  const reader=r.body.getReader();const chunks=[];let total=0;
  for(;;){const {done,value}=await reader.read();if(done)break;
    total+=value.length;
    if(total>MAX_BODY){try{await reader.cancel();}catch(e){}
      throw new Error("upstream body too large");}
    chunks.push(Buffer.from(value));}
  return Buffer.concat(chunks).toString("utf8");
}
module.exports=async(req,res)=>{
  res.setHeader("cache-control","no-store");
  if(req.method!=="GET")return res.status(405).json({error:"GET only"});
  const ip=String(req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim();
  const now=Date.now();prune(hits,now,WINDOW_MS);
  const arr=(hits.get(ip)||[]).filter(t=>now-t<WINDOW_MS);
  /* Limit checked BEFORE append: rejected requests never grow the
     retained list, which therefore holds at most MAX_PER_IP stamps. */
  if(arr.length>=MAX_PER_IP){hits.set(ip,arr);
    return res.status(429).json({error:"rate limited"});}
  arr.push(now);hits.set(ip,arr);
  const path=String((req.query&&req.query.path)||"");
  let m=null;
  if(!ALLOW.some(re=>{m=re.exec(path);return !!m;}))
    return res.status(400).json({error:"path not allowed"});
  if(m&&m[1]&&!validStrKey(m[1]))
    return res.status(400).json({error:"account address fails StrKey checksum"});
  const qs=new URLSearchParams();
  const paged=/^\/ledgers$/.test(path)||/\/effects$/.test(path);
  if(!paged&&(req.query.order!==undefined||req.query.limit!==undefined))
    return res.status(400).json({error:"order/limit not supported on this path"});
  if(req.query.order!==undefined){
    if(req.query.order!=="asc"&&req.query.order!=="desc")
      return res.status(400).json({error:"order must be asc or desc"});
    qs.set("order",req.query.order);
  }
  if(req.query.limit!==undefined){
    const limit=Number(req.query.limit);
    if(!Number.isInteger(limit)||limit<1||limit>200)
      return res.status(400).json({error:"limit must be an integer 1-200"});
    qs.set("limit",String(limit));
  }
  const url="https://horizon-testnet.stellar.org"+path+(qs.toString()?"?"+qs:"");
  const timeoutMs=Math.min(Number(process.env.HORIZON_TIMEOUT_MS)||4000,5000);
  const deadline=Date.now()+timeoutMs*2+1000; /* total retry budget bound */
  for(let a=0;a<2;a++){
    const c=new AbortController();const t=setTimeout(()=>c.abort(),timeoutMs);
    try{
      const r=await fetch(url,{headers:{accept:"application/json"},signal:c.signal});
      /* Timer stays armed while the body is consumed (finally below);
         a slow-drip body is aborted, not waited on forever. */
      const body=await readBody(r);
      if((r.status===429||r.status>=500)&&a===0&&Date.now()<deadline){
        await new Promise(s=>setTimeout(s,600));continue;}
      const ct=String(r.headers.get("content-type")||"");
      if(!ct.includes("application/json")){
        res.setHeader("content-type","application/json; charset=utf-8");
        return res.status(502).json({error:"horizon returned non-JSON"});
      }
      res.setHeader("content-type","application/json; charset=utf-8");
      /* Only a finalized transaction is immutable; mutable reads
         (ledgers, accounts, root) stay no-store at the edge too. */
      if(r.status===200&&/^\/transactions\/[0-9a-f]{64}$/.test(path))
        res.setHeader("cache-control","public, s-maxage=300, stale-while-revalidate=60");
      return res.status(r.status).send(body);
    }catch(e){
      if(a===0&&Date.now()<deadline)await new Promise(s=>setTimeout(s,600));
      else return res.status(502).json({error:"horizon unreachable"});
    }finally{clearTimeout(t);}
  }
};
module.exports.validStrKey=validStrKey;
module.exports._hits=hits;
module.exports._prune=prune;
