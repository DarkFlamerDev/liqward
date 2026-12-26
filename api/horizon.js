
const hits=new Map();
const ALLOW=[/^\/transactions\/[0-9a-f]{64}$/,/^\/accounts\/G[A-Z2-7]{55}$/,/^\/ledgers$/,/^\/ledgers\/\d{1,12}$/];
module.exports=async(req,res)=>{
 if(req.method!=="GET")return res.status(405).json({error:"GET only"});
 const ip=String(req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim();
 const now=Date.now();const arr=(hits.get(ip)||[]).filter(t=>now-t<60000);arr.push(now);hits.set(ip,arr);
 if(arr.length>300)return res.status(429).json({error:"rate limited"});
 const path=String((req.query&&req.query.path)||"");
 if(!ALLOW.some(re=>re.test(path)))return res.status(400).json({error:"path not allowed"});
 const qs=new URLSearchParams();
 if(req.query.order)qs.set("order",String(req.query.order));
 if(req.query.limit)qs.set("limit",String(req.query.limit));
 const url="https://horizon-testnet.stellar.org"+path+(qs.toString()?"?"+qs:"");
 for(let a=0;a<2;a++){
  try{
   const c=new AbortController();const t=setTimeout(()=>c.abort(),8000);
   const r=await fetch(url,{headers:{accept:"application/json"},signal:c.signal});clearTimeout(t);
   if((r.status===429||r.status>=500)&&a===0){await new Promise(s=>setTimeout(s,600));continue;}
   const body=await r.text();
   res.setHeader("content-type","application/json; charset=utf-8");
   res.setHeader("cache-control","public, s-maxage=15, stale-while-revalidate=60");
   return res.status(r.status).send(body);
  }catch(e){if(a===0)await new Promise(s=>setTimeout(s,600));else return res.status(502).json({error:"horizon unreachable"});}
 }
};
