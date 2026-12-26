
module.exports=async(req,res)=>{
 if(req.method!=="GET")return res.status(405).json({error:"GET only"});
 const addr=String((req.query&&req.query.addr)||"");
 if(!/^G[A-Z2-7]{55}$/.test(addr))return res.status(400).json({error:"bad addr"});
 try{
  const c=new AbortController();const t=setTimeout(()=>c.abort(),15000);
  const r=await fetch("https://friendbot.stellar.org/?addr="+encodeURIComponent(addr),{signal:c.signal});clearTimeout(t);
  const body=await r.text();
  res.setHeader("content-type","application/json; charset=utf-8");
  return res.status(r.status).send(body);
 }catch(e){return res.status(502).json({error:"friendbot unreachable"});}
};
