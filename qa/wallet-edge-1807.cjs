async function walletRegress(s) {
 const cut=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<0)throw Error('slice');return s.slice(i,j);};
 const rows=[];function result(name,pass,detail){rows.push({name,pass,detail});}
 const expiry=s.includes('function srExpiryDeadline')?cut('function srExpiryDeadline','function srBountyHeadroom'):'';
 const guard=cut('function srGuardSign','async function srSignWithFreighter');
 const guarded=(now)=>new Function('SR','Date','srEl',expiry+guard+'return srGuardSign()')({busy:false,phase:'review',preparedTx:{timeBounds:{maxTime:'180'}},maxTime:180,expiresAt:199000},{now:()=>now},()=>({checked:true}));
 result('expired XDR blocked despite extended UI timer',!!guarded(190000),guarded(190000));
 result('fresh XDR allowed',guarded(179999)===null,guarded(179999));
 const init=cut('srEl("sr-use-generated").addEventListener','srEl("sr-caller").addEventListener');
 const pick=(busy=false)=>{const els={'sr-use-generated':{addEventListener:(type,fn)=>fn()},'sr-caller':{value:'original'},'fund-addr':{value:'walletB'},'sr-preflight':{}};new Function('srEl','myAddr','connectedAddr','SR','normalizeAddr','srInvalidate',init)(id=>els[id],'generatedA','walletB',{busy,phase:'review'},v=>v,()=>{});return els['sr-caller'].value;};
 result('connected wallet selected over generated',pick()==='walletB',pick());
 result('caller cannot mutate while signing',pick(true)==='original',pick(true));
 const handler=cut('$("#freighter-btn").addEventListener','function connectFreighter');
 let resolver,timeout,called=false;const btn={},out={};new Function('$','ensureFreighter','connectFreighter','loadingHtml','setTimeout','testSeq','walletPending','retireFreighterBalance','connectedAddr',handler)(id=>id==='#freighter-btn'?{addEventListener:(type,fn)=>fn.call(btn)}:out,()=>new Promise(r=>resolver=r),()=>called=true,x=>x,fn=>{timeout=fn;},{fund:0,blend:0,wallet:0},false,()=>{},'');if(timeout)timeout();await Promise.resolve();await Promise.resolve();const early=called;resolver(true);await Promise.resolve();await Promise.resolve();
 result('both CDN attempts allowed',!early&&called,{early,called});
 let n=0,phase,html;const el={set innerHTML(v){html=v;}};const poll=cut('async function srPoll','async function srReconcile');
 await new Function('Date','SR_POLL_MS','SR_POLL_MAX','setTimeout','srWithTimeout','srSetPhase','srEl','esc','srHashLinks',poll+'return srPoll({}, {getTransaction:()=>0}, "hash")')({now:()=>n},2000,30,(fn,ms)=>{n+=ms;fn();},async(p,ms)=>{n+=ms;throw Error('timeout');},p=>phase=p,id=>id==='sr-result'?el:null,x=>x,()=>'',);
 result('poll respects wall clock deadline',n<=60000&&phase==='unverified'&&html.includes('hash'),{n,phase});
 if(s.includes('function srBountyHeadroom')){
  const helper=cut('function srBountyHeadroom','function srSyncButtons'),decimal=cut('function toStroops','function findBalance');
  const run=(balance,limit,buying,auth=true)=>new Function('blend',decimal+helper+'return srBountyHeadroom(blend)')({balance,limit,buying_liabilities:buying,is_authorized:auth});
  for(const [name,args,want] of [['full trustline',['10','10','0'],'FAIL'],['buying liabilities',['9','10','0.95'],'WARN'],['one stroop short',['9.9','10','0.0000001'],'WARN'],['exact cap',['9.9','10','0'],'PASS'],['unknown auth',['9','10','0',null],'FAIL'],['malformed',['9','10','bad'],'FAIL'],['liabilities exhaust',['9','10','1'],'FAIL']]){const got=run(...args);result(name,got.state===want,got.detail);}
 }else {
  for(const name of ['full trustline','buying liabilities','one stroop short','exact cap','unknown auth','malformed','liabilities exhaust']){const oldAuth=({is_authorized:true});const authExpr=cut('blend.is_authorized===false?','\n        "Present');const oldPass=new Function('blend','return ('+authExpr.replace(/,\s*$/,'')+')==="PASS"')(oldAuth);result(name,name==='exact cap'&&oldPass,'baseline authorization-only PASS');}
 }
 return rows;
}
const fs=require('node:fs');const path=process.argv[2]||'index.html';walletRegress(fs.readFileSync(path,'utf8')).then(rows=>{console.log(JSON.stringify(rows,null,2));let failures=rows.filter(r=>!r.pass);console.log((rows.length-failures.length)+'/'+rows.length+' PASS');process.exitCode=failures.length?1:0;}).catch(e=>{console.error(e);process.exitCode=1;});
