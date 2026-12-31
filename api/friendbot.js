/* Same-origin Friendbot proxy. StrKey checksum required; per-IP rate
   limit and per-address dedup window (per-process soft limits on
   serverless — Friendbot itself also refuses existing accounts).
   Nothing here is cacheable. */
const {validStrKey}=require("./horizon.js");
const ipHits=new Map(), addrHits=new Map();
const MAX_KEYS=5000, MAX_BODY=2000000;
/* Expired entries pruned; capacity hard-bounded — oldest keys evicted
   so the maps can never grow past MAX_KEYS even under fresh-IP flood. */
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

function rollbackHit(map,key,stamp){
  const cur=map.get(key);
  if(!cur)return;
  const idx=cur.indexOf(stamp);
  if(idx>=0)cur.splice(idx,1);
  if(cur.length)map.set(key,cur);else map.delete(key);
}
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
  const rawAddr=req.query&&req.query.addr;
  if(typeof rawAddr!=="string"||!validStrKey(rawAddr))
    return res.status(400).json({error:"bad addr (StrKey checksum)"});
  const addr=rawAddr;
  const ip=String(req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim();
  const now=Date.now();prune(ipHits,now,60000,ip);prune(addrHits,now,60000,addr);
  const ipArr=(ipHits.get(ip)||[]).filter(t=>now-t<60000);
  if(ipArr.length>=10)return res.status(429).json({error:"rate limited, retry in a minute"});
  const addrArr=(addrHits.get(addr)||[]).filter(t=>now-t<60000);
  if(addrArr.length>=1)
    return res.status(429).json({error:"funding already requested for this address in the last minute"});
  ipArr.push(now);ipHits.set(ip,ipArr);
  addrArr.push(now);addrHits.set(addr,addrArr);
  const rawTimeout=Number(process.env.FRIENDBOT_TIMEOUT_MS);
  const timeoutMs=(Number.isFinite(rawTimeout)&&rawTimeout>0)?rawTimeout:9500;
  const c=new AbortController();const t=setTimeout(()=>c.abort(),timeoutMs);
  try{
    const r=await fetch("https://friendbot.stellar.org/?addr="+encodeURIComponent(addr),{redirect:"manual",signal:c.signal});
    /* Timer stays armed while the body is consumed (finally below). */
    const body=await readBody(r);
    if(r.status===429){
      const wait=r.headers?.get?.("retry-after");
      if(wait)res.setHeader("retry-after",wait);
    }
    res.setHeader("content-type","application/json; charset=utf-8");
    /* Only statuses Friendbot actually returns pass through. 201/204/3xx/
       other 2xx are invalid upstream answers -> 502 with addr-hit rollback,
       never propagated as if funding succeeded. */
    if(!(r.status===200||r.status===400||r.status===404||r.status===429||r.status>=500)){
      rollbackHit(addrHits,addr,now);
      return res.status(502).json({error:"upstream returned invalid status",status:r.status});
    }
    let payload;
    try{payload=JSON.parse(body);}catch(parseError){
      const outStatus=r.status===200?502:r.status;
      if(outStatus>=500||outStatus===429)rollbackHit(addrHits,addr,now);
      return res.status(outStatus).json({error:"upstream returned non-JSON response",status:r.status});
    }
    // Some Friendbot versions return only a hash. Confirm it without resubmitting.
    if(r.status===200&&typeof payload?.hash==="string"&&/^[a-f0-9]{64}$/.test(payload.hash)&&payload.successful===undefined){
      const check=await fetch("https://horizon-testnet.stellar.org/transactions/"+payload.hash,{redirect:"error",signal:c.signal});
      if(check.status===200){
        const tx=JSON.parse(await readBody(check));
        if(tx?.hash===payload.hash&&tx.successful===true&&Number.isSafeInteger(tx.ledger)&&tx.ledger>0)
          return res.status(200).json(tx);
      }
    }
    /* An invalid 200 cannot confirm funding or reserve the dedup slot. */
    if(r.status===200&&(!payload||typeof payload.hash!=="string"||
        !/^[a-f0-9]{64}$/i.test(payload.hash)||
        payload.successful!==true)){
      rollbackHit(addrHits,addr,now);
      return res.status(502).json({error:"invalid Friendbot transaction receipt"});
    }
    if(r.status>=500||r.status===429)rollbackHit(addrHits,addr,now);
    return res.status(r.status).send(body);
  }catch(e){
    rollbackHit(addrHits,addr,now);
    return res.status(502).json({error:"friendbot unreachable"});
  }
  finally{clearTimeout(t);}
};
module.exports._ipHits=ipHits;
module.exports._addrHits=addrHits;
