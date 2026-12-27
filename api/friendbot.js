/* Same-origin Friendbot proxy. StrKey checksum required; per-IP rate
   limit and per-address dedup window (per-process soft limits on
   serverless — Friendbot itself also refuses existing accounts).
   Nothing here is cacheable. */
const {validStrKey}=require("./horizon.js");
const ipHits=new Map(), addrHits=new Map();
function prune(map,now,windowMs){
  if(map.size<=5000)return;
  for(const [k,arr] of map){const keep=arr.filter(t=>now-t<windowMs);
    if(keep.length)map.set(k,keep);else map.delete(k);}
}
module.exports=async(req,res)=>{
  res.setHeader("cache-control","no-store");
  if(req.method!=="GET")return res.status(405).json({error:"GET only"});
  const addr=String((req.query&&req.query.addr)||"");
  if(!validStrKey(addr))
    return res.status(400).json({error:"bad addr (StrKey checksum)"});
  const ip=String(req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim();
  const now=Date.now();prune(ipHits,now,60000);prune(addrHits,now,60000);
  const ipArr=(ipHits.get(ip)||[]).filter(t=>now-t<60000);
  if(ipArr.length>=10)return res.status(429).json({error:"rate limited, retry in a minute"});
  const addrArr=(addrHits.get(addr)||[]).filter(t=>now-t<60000);
  if(addrArr.length>=1)
    return res.status(429).json({error:"funding already requested for this address in the last minute"});
  ipArr.push(now);ipHits.set(ip,ipArr);
  addrArr.push(now);addrHits.set(addr,addrArr);
  try{
    const c=new AbortController();const t=setTimeout(()=>c.abort(),15000);
    const r=await fetch("https://friendbot.stellar.org/?addr="+encodeURIComponent(addr),{signal:c.signal});clearTimeout(t);
    const body=await r.text();
    res.setHeader("content-type","application/json; charset=utf-8");
    return res.status(r.status).send(body);
  }catch(e){return res.status(502).json({error:"friendbot unreachable"});}
};
