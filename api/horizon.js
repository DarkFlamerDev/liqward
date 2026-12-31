/* Same-origin Horizon testnet read proxy. Strict allowlist, StrKey
   checksum validation, bounded per-process rate limit (serverless
   instances each hold their own map — a soft limit, not a global one).
   Only successful reads are cacheable; every error is no-store. */
const hits=new Map();
const MAX_KEYS=5000, MAX_PER_IP=300, WINDOW_MS=60000, MAX_BODY=2000000;
const ALLOW=[/^\/$/, /^\/transactions\/[0-9a-f]{64}$/,
  /^\/transactions\/[0-9a-f]{64}\/effects$/,
  /^\/accounts\/(G[A-Z2-7]{55})$/, /^\/ledgers$/, /^\/ledgers\/\d{1,12}$/];
const IMMUTABLE=[/^\/transactions\/[0-9a-f]{64}$/,
  /^\/transactions\/[0-9a-f]{64}\/effects$/, /^\/ledgers\/\d{1,12}$/];
const PAGINATED=[/^\/ledgers$/, /^\/transactions\/[0-9a-f]{64}\/effects$/];
/* Match success data to the requested resource before it can be cached.
   A failed transaction is itself a valid receipt. */
const ledgerId=n=>Number.isSafeInteger(n)&&n>0&&n<=4294967295;
function timestamp(v){
  if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(v))return false;
  const t=Date.parse(v);
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,19)===v.slice(0,19);
}
function amount(v){
  if(typeof v!=='string'||!/^\d{1,12}(?:\.\d{1,7})?$/.test(v))return null;
  const [w,f='']=v.split('.'),n=BigInt(w+f.padEnd(7,'0'));
  return n<=9223372036854775807n?n:null;
}
function account(data,key){
  if(data.account_id!==key||typeof data.sequence!=='string'||!/^\d{1,19}$/.test(data.sequence)||
     BigInt(data.sequence)>9223372036854775807n||!Array.isArray(data.balances))return false;
  const seen=new Set();
  for(const row of data.balances){
    const total=amount(row?.balance);
    if(total===null)return false;
    let id=row.asset_type;
    if(id==='liquidity_pool_shares'){
      if(typeof row.liquidity_pool_id!=='string'||!/^[a-f0-9]{64}$/.test(row.liquidity_pool_id))return false;
      id=row.liquidity_pool_id;
    }else{
      const sell=amount(row.selling_liabilities),buy=amount(row.buying_liabilities);
      if(sell===null||buy===null||sell>total)return false;
      if(id!=='native'){
        const code=row.asset_code,limit=amount(row.limit);
        if(typeof code!=='string'||!/^[a-zA-Z0-9]{1,12}$/.test(code)||
           id!==(code.length<=4?'credit_alphanum4':'credit_alphanum12')||
           typeof row.asset_issuer!=='string'||!validStrKey(row.asset_issuer)||
           limit===null||total+buy>limit)return false;
        id=code+':'+row.asset_issuer;
      }
    }
    if(seen.has(id))return false;
    seen.add(id);
  }
  return seen.has('native');
}
function matchesRead(path,data,limit,order='asc'){
  if(!data||typeof data!=="object"||Array.isArray(data))return false;
  if(path==="/")return data.network_passphrase==="Test SDF Network ; September 2015";
  if(PAGINATED.some(re=>re.test(path))){
    const rows=data._embedded?.records;
    if(!Array.isArray(rows)||rows.length>limit)return false;
    return rows.every((row,i)=>path==="/ledgers"
      ? ledgerId(row?.sequence)&&timestamp(row.closed_at)&&(!i||(order==="desc"?row.sequence<rows[i-1].sequence:row.sequence>rows[i-1].sequence))
      : typeof row?.type==="string"&&row.type.trim().length>0);
  }
  const [,kind,key]=path.split("/");
  if(kind==="transactions")return data.hash===key&&typeof data.successful==="boolean"&&ledgerId(data.ledger)&&timestamp(data.created_at);
  if(kind==="accounts")return account(data,key);
  return kind==="ledgers"&&ledgerId(data.sequence)&&data.sequence===Number(key)&&timestamp(data.closed_at);
}
function readTimeoutMs(envVal,fallback){
  const n=Number(envVal);
  return Number.isFinite(n)&&n>0?n:fallback;
}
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
function prune(map,now,windowMs,forKey){
  /* Room is made BEFORE inserting a new key: at exactly MAX_KEYS the old
     early-return let the next insert reach MAX_KEYS+1 (5001). */
  const needRoom=forKey!==undefined&&!map.has(forKey);
  if(map.size<MAX_KEYS||(!needRoom&&map.size<=MAX_KEYS))return;
  for(const [k,arr] of map){const keep=arr.filter(t=>now-t<windowMs);
    if(keep.length)map.set(k,keep);else map.delete(k);}
  const cap=needRoom?MAX_KEYS-1:MAX_KEYS;
  while(map.size>cap)map.delete(map.keys().next().value);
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
  if(req.method!=="GET"){
    res.setHeader("Allow","GET");
    if(req.method==="HEAD")return res.status(405).end();
    return res.status(405).json({error:"GET only"});
  }
  const ip=String(req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim();
  const now=Date.now();prune(hits,now,WINDOW_MS,ip);
  const arr=(hits.get(ip)||[]).filter(t=>now-t<WINDOW_MS);
  /* Limit checked BEFORE append: rejected requests never grow the
     retained list, which therefore holds at most MAX_PER_IP stamps. */
  if(arr.length>=MAX_PER_IP){hits.set(ip,arr);
    return res.status(429).json({error:"rate limited"});}
  arr.push(now);hits.set(ip,arr);
  const rawPath=req.query&&req.query.path;
  if(typeof rawPath!=="string")
    return res.status(400).json({error:"path not allowed"});
  if(Object.keys(req.query).some(name=>!["path","order","limit"].includes(name)))
    return res.status(400).json({error:"unsupported query parameter"});
  const path=rawPath;
  let m=null;
  if(!ALLOW.some(re=>{m=re.exec(path);return !!m;}))
    return res.status(400).json({error:"path not allowed"});
  if(m&&m[1]&&!validStrKey(m[1]))
    return res.status(400).json({error:"account address fails StrKey checksum"});
  const hasOrder=req.query.order!==undefined;
  const hasLimit=req.query.limit!==undefined;
  if((hasOrder||hasLimit)&&!PAGINATED.some(re=>re.test(path)))
    return res.status(400).json({error:"order and limit are only allowed on paginated endpoints"});
  const qs=new URLSearchParams();
  if(hasOrder){
    if(req.query.order!=="asc"&&req.query.order!=="desc")
      return res.status(400).json({error:"order must be asc or desc"});
    qs.set("order",req.query.order);
  }
  if(hasLimit){
    const rawLimit=req.query.limit;
    if(typeof rawLimit!=="string"||!/^\d{1,3}$/.test(rawLimit))
      return res.status(400).json({error:"limit must be an integer 1-200"});
    const limit=Number(rawLimit);
    if(limit<1||limit>200)
      return res.status(400).json({error:"limit must be an integer 1-200"});
    qs.set("limit",String(limit));
  }
  const url="https://horizon-testnet.stellar.org"+path+(qs.toString()?"?"+qs:"");
  const timeoutMs=readTimeoutMs(process.env.HORIZON_TIMEOUT_MS,5000);
  const deadline=Date.now()+timeoutMs*2+1000; /* total retry budget bound (<=11.6s < 12s browser abort) */
  for(let a=0;a<2;a++){
    const c=new AbortController();const t=setTimeout(()=>c.abort(),timeoutMs);
    try{
      const r=await fetch(url,{method:req.method,headers:{accept:"application/json"},redirect:"manual",signal:c.signal});
      /* Timer stays armed while the body is consumed (finally below);
         a slow-drip body is aborted, not waited on forever. */
      const body=await readBody(r);
      if(r.status===429){
        const wait=r.headers?.get?.("retry-after");
        if(wait)res.setHeader("retry-after",wait);
      }
      if(r.status>=500&&a===0&&Date.now()<deadline){
        await new Promise(s=>setTimeout(s,600));continue;}
      res.setHeader("content-type","application/json; charset=utf-8");
      /* Only statuses Horizon actually returns for these reads pass through.
         201/204/3xx/other 2xx are invalid upstream answers -> 502, never
         propagated as if the read succeeded. */
      if(!(r.status===200||r.status===400||r.status===404||r.status===406||r.status===429||r.status>=500))
        return res.status(502).json({error:"upstream returned invalid status",status:r.status});
      let payload;
      try{payload=JSON.parse(body);}catch(parseError){
        const outStatus=r.status===200?502:r.status;
        return res.status(outStatus).json({error:"upstream returned non-JSON response",status:r.status});
      }
      if(r.status===200&&!matchesRead(path,payload,Number(req.query.limit||200),req.query.order))
        return res.status(502).json({error:"unexpected Horizon response for requested resource"});
      if(r.status===200&&IMMUTABLE.some(re=>re.test(path)))
        res.setHeader("cache-control","public, s-maxage=15, stale-while-revalidate=60");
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
