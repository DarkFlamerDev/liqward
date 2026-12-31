/* Adapted from the supplied LiqWard profile prototype. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const btn=(id,title,cls='')=>'<button type="button" class="btn ghost '+cls+'" id="'+id+'">'+title+'</button>';
const avatar='<span class="lp-avatar" aria-hidden="true"></span>';
const entry=id=>btn(id,avatar+'Profile','lp-white lp-entry');
$('wallet-header-btn').insertAdjacentHTML('afterend',entry('lp-head'));
document.body.insertAdjacentHTML('beforeend',`
<div id="lp-bar">${entry('lp-mobile')}${btn('lp-menu','Menu')}</div>
<dialog class="lp-dialog" id="lp-drawer" aria-label="LiqWard menu">
 ${btn('lp-card',avatar+'<span class="lp-copy"><b>Profile</b><small>Create your profile</small></span>›','lp-white')}
 <div class="lp-row"><h2>Menu</h2>${btn('lp-end','×','lp-close')}</div>
 <nav aria-label="Pages"></nav>
 ${btn('lp-theme','Switch theme','lp-white')}
</dialog>
<dialog class="lp-dialog" id="lp" aria-labelledby="lp-title">
 <div class="lp-stack">
  <div class="lp-row"><h2 id="lp-title">Profile</h2>${btn('lp-close','×','lp-close')}</div>
  <div id="lp-content" class="lp-stack"></div><p role="alert" id="lp-error"></p>
 </div>
</dialog>
<dialog class="lp-dialog" id="lp-photo-dialog" aria-label="Profile picture">
 <div class="lp-stack"><div class="lp-row"><h2>Profile picture</h2>${btn('lp-back','×','lp-close')}</div>
 <span class="lp-avatar" id="lp-large"></span>
 <div id="cropStage" hidden><img id="cropImg" alt="Drag to position"></div>
 <input id="cropZoom" hidden type="range" min="1" max="4" step=".01" aria-label="Photo zoom">
 <label class="btn ghost lp-file"><span id="lp-file-label">Add image</span><input type="file" id="photoInput" accept="image/png,image/jpeg,image/webp"></label>
 ${btn('lp-apply','Crop & set')}${btn('lp-remove','Remove photo')}<p id="lp-photo-error" role="alert"></p>
 </div>
</dialog>`);
for(const x of document.querySelectorAll('.lp-close'))x.setAttribute('aria-label','Close');
const drawer=$('lp-drawer'),modal=$('lp'),content=$('lp-content'),photo=$('lp-photo-dialog');
const keyName='liqward-private-profile-v1', colors=['#69e8cc','#89bcff','#b2a0ff','#ffbda2'];
let profile=null,key=null,salt,record=readRecord(),draft,attempts=0,epoch=0;
const on=(id,fn)=>$(id).onclick=fn;
const err=message=>{$('lp-error').textContent=message;$('lp-error').scrollIntoView({block:'nearest'})};
const text=(id,v)=>$(id).textContent=v;
  var personSvg = '<svg width="55%" height="55%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
  function initials(name){
    return name.trim().split(/\s+/).slice(0,2).map(function(w){ return w[0].toUpperCase(); }).join("");
  }
  function paintAvatar(el, photo, preset, name){
    el.style.background = preset || "";
    if(photo){ el.innerHTML = '<img alt="">'; el.querySelector("img").src = photo; }
    else if(name && name.trim()){ el.textContent = initials(name); }
    else { el.innerHTML = personSvg; }
  }
  var crop = { img:null, natW:0, natH:0, zoom:1, x:0, y:0, drag:null };
  function cropLayout(){
    var stage = $("cropStage"), img = $("cropImg");
    var S = stage.clientWidth;
    var base = Math.max(S/crop.natW, S/crop.natH);
    var w = crop.natW*base*crop.zoom, h = crop.natH*base*crop.zoom;
    var maxX = Math.max(0,(w-S)/2), maxY = Math.max(0,(h-S)/2);
    crop.x = Math.min(maxX, Math.max(-maxX, crop.x));
    crop.y = Math.min(maxY, Math.max(-maxY, crop.y));
    img.style.width = w+"px"; img.style.height = h+"px";
    img.style.left = ((S-w)/2 + crop.x)+"px";
    img.style.top = ((S-h)/2 + crop.y)+"px";
    return {S:S, w:w, h:h, left:(S-w)/2 + crop.x, top:(S-h)/2 + crop.y};
  }
  $("cropZoom").addEventListener("input", function(){ crop.zoom = Number(this.value); cropLayout(); });
  $("cropStage").addEventListener("pointerdown", function(e){
    crop.drag = {id:e.pointerId, sx:e.clientX, sy:e.clientY, ox:crop.x, oy:crop.y};
    this.setPointerCapture(e.pointerId);
  });
  $("cropStage").addEventListener("pointermove", function(e){
    if(!crop.drag || e.pointerId!==crop.drag.id) return;
    crop.x = crop.drag.ox + (e.clientX - crop.drag.sx);
    crop.y = crop.drag.oy + (e.clientY - crop.drag.sy);
    cropLayout();
  });
  ["pointerup","pointercancel"].forEach(function(ev){
    $("cropStage").addEventListener(ev, function(){ crop.drag = null; });
  });
function paint(el,p){paintAvatar(el,p?.image,p?.color||colors[0],p?.name||'')}
function readRecord(){try{return localStorage.getItem(keyName)}catch{return null}}
function sync(){
 for(const x of document.querySelectorAll('.lp-entry .lp-avatar,#lp-card .lp-avatar'))paint(x,profile);
 $('lp-card').querySelector('b').textContent=profile?.name||'Profile';
 $('lp-card').querySelector('small').textContent=profile?.email||(record?'Unlock your profile':'Create your profile');
}
function menu(){
 const nav=drawer.querySelector('nav');
 const links=new Map([...document.querySelectorAll('#main-nav a,#menu-panel a')].map(a=>[a.dataset.nav,a]));
 nav.replaceChildren(...Array.from(links.values(),a=>{
   const x=a.cloneNode(true);x.className='btn ghost';x.onclick=()=>drawer.close();return x;
 }));
 const light=document.documentElement.dataset.theme==='light'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:light)').matches);
 text('lp-theme',light?'Dark theme':'Light theme');
 drawer.showModal();drawer.scrollTop=0;
}
for(const id of ['menu-btn','lp-menu']){
 $(id).setAttribute('aria-controls','lp-drawer');
 $(id).addEventListener('click',e=>{e.stopImmediatePropagation();menu();$(id).setAttribute('aria-expanded','true')},true);
}
drawer.onclose=()=>['menu-btn','lp-menu'].forEach(id=>$(id).setAttribute('aria-expanded','false'));
on('lp-theme',()=>{$('theme-btn').click();drawer.close()});
on('lp-end',()=>drawer.close());
drawer.onclick=e=>{if(e.target===drawer&&e.clientX<drawer.getBoundingClientRect().left)drawer.close()};
let touch;
drawer.addEventListener('touchstart',e=>touch=e.touches[0],{passive:true});
drawer.addEventListener('touchend',e=>{
 const t=e.changedTouches[0];if(touch&&t.clientX-touch.clientX>60&&Math.abs(t.clientY-touch.clientY)<55)drawer.close();
 touch=null;
},{passive:true});
for(const id of ['lp-head','lp-mobile','lp-card'])on(id,()=>{
 if(drawer.open)drawer.close();
 modal.showModal();home();if(profile&&!$('judge-refresh').disabled)$('judge-refresh').click();
});
on('lp-close',()=>modal.close());
modal.onclose=()=>{if(!modal.open){epoch++;content.replaceChildren();draft=null}};
function page(title,html){
 epoch++;text('lp-title',title);text('lp-error','');content.innerHTML=html;modal.scrollTop=0;
}
const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
const enc=new TextEncoder();
const b64=a=>{let s='';for(const x of new Uint8Array(a))s+=String.fromCharCode(x);return btoa(s)};
const raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(password,s){
 const k=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:s},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function lock(){key=profile=draft=null;record=readRecord();sync();if(photo.open)photo.close();if(modal.open)home()}
addEventListener('storage',e=>{if(!e.key||e.key===keyName)lock()});
async function save(next,k=key,s=salt){
 const old=record,view=epoch,iv=bytes(12);
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(JSON.stringify(next)));
 if(view!==epoch||!modal.open)return;
 if(localStorage.getItem(keyName)!==old)throw Error('Profile changed in another tab. Reopen it.');
 const value=JSON.stringify({salt:b64(s),iv:b64(iv),data:b64(data)});
 localStorage.setItem(keyName,value);record=value;profile=next;key=k;salt=s;sync();home();
}
function submit(fn){
 const form=content.querySelector('form');
 form.onsubmit=async e=>{
   e.preventDefault();const button=form.querySelector('[type=submit]');
   if(button.disabled)return;button.disabled=true;
   try{await fn()}catch(ex){if(form.isConnected)err(ex.message||'Could not save this profile.')}
   finally{button.disabled=false}
 };
}
const legal='<small>One profile per browser. Encrypted here with your profile password. No cloud sync or password recovery. Never use your wallet password or secret key.</small>';
function unlock(){
 page('Unlock profile',`<form>${legal}<label>Profile password<input type="password" autocomplete="current-password" id="lp-pass" required></label><button type=submit class="btn ghost">Unlock</button></form>`);
 submit(async()=>{
   const view=epoch,row=JSON.parse(record),s=raw(row.salt),k=await derive($('lp-pass').value,s);
   const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw(row.iv)},k,raw(row.data)).catch(()=>null);
   if(view!==epoch||!modal.open)return;
   if(!data){$('lp-pass').value='';return err('Incorrect password · Failed attempts '+(++attempts))}
   attempts=0;profile=JSON.parse(new TextDecoder().decode(data));salt=s;key=k;sync();home();
 });
}
function showPhoto(){
 paint($('lp-large'),draft);
 $('lp-large').hidden=false;$('cropStage').hidden=$('cropZoom').hidden=$('lp-apply').hidden=true;
 $('lp-remove').hidden=!draft.image;text('lp-file-label',draft.image?'Change photo':'Add image');
 text('lp-photo-error','');$('photoInput').value='';photo.showModal();
}
on('lp-back',()=>photo.close());
photo.onclose=()=>{$('cropImg').removeAttribute('src');$('lp-large').replaceChildren();$('photoInput').value=''};
$('photoInput').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>8*1024*1024)return text('lp-photo-error','Choose a JPEG, PNG or WebP up to 8 MB.');
 const img=$('cropImg'),url=URL.createObjectURL(f);
 try{
  img.src=url;await img.decode();if(!photo.open||img.src!==url)return;
  Object.assign(crop,{natW:img.naturalWidth,natH:img.naturalHeight,x:0,y:0,zoom:1,drag:null});
  $('cropZoom').value=1;$('lp-large').hidden=true;
  for(const id of ['cropStage','cropZoom','lp-apply','lp-remove'])$(id).hidden=false;
  text('lp-photo-error','');cropLayout();
 }catch{if(photo.open)text('lp-photo-error','Unable to open image. Try another file.')}
 finally{URL.revokeObjectURL(url)}
};
on('lp-apply',()=>{
 const l=cropLayout(),c=document.createElement('canvas');c.width=c.height=384;
 const r=384/l.S;c.getContext('2d').drawImage($('cropImg'),l.left*r,l.top*r,l.w*r,l.h*r);
 draft.image=c.toDataURL('image/webp',.85);photo.close();updatePhoto();
});
on('lp-remove',()=>{draft.image=null;photo.close();updatePhoto()});
function updatePhoto(){
 draft.name=$('lp-name').value.trim();paint($('lp-photo').firstElementChild,draft);
 text('lp-add-image',draft.image?'Change photo':'Add image');
 for(const x of $('lp-colors').children)x.setAttribute('aria-pressed',String(x.dataset.color===draft.color));
}
function edit(){
 draft=profile?structuredClone(profile):{color:colors[0],wallets:[],visible:{name:true,image:true}};
 page(profile?'Edit profile':'Create your profile',`<form>
 ${btn('lp-photo',avatar)}${btn('lp-add-image','Add image')}
 <div id="lp-colors"></div>
 <label>Name<input id="lp-name" maxlength="50" autocomplete="nickname" required></label>
 <label>Email<input type="email" id="lp-email" maxlength="200" autocomplete="email" required></label>
 ${profile?'':'<label>Profile password · 12+ characters<input type="password" autocomplete="new-password" id="lp-pass" minlength="12" required></label><label>Stellar public address (optional)<input id="lp-address" placeholder="G…" maxlength="56" autocomplete="off"></label>'}
 ${legal}<button type="submit" class="btn primary">${profile?'Save changes':'Create profile'}</button></form>`);
 $('lp-name').value=draft.name||'';$('lp-email').value=draft.email||'';
 $('lp-photo').setAttribute('aria-label','View profile picture');
 on('lp-photo',showPhoto);on('lp-add-image',showPhoto);
 $('lp-name').oninput=updatePhoto;
 colors.forEach((value,i)=>{
   const x=document.createElement('button');x.type='button';x.dataset.color=value;
   x.setAttribute('aria-label',['Mint','Blue','Violet','Peach'][i]);x.style.setProperty('--swatch',value);
   x.onclick=()=>{draft.color=value;updatePhoto()};$('lp-colors').append(x);
 });
 updatePhoto();
 submit(async()=>{
   const next={...draft,name:$('lp-name').value.trim(),email:$('lp-email').value.trim()};
   if(!next.name)return err('Enter your name.');
   if(profile)return save(next);
   const addr=$('lp-address').value.trim();
   if(addr&&!lwChecks.address(addr))return err('Enter a valid public Stellar address starting with G.');
   if(addr)next.wallets.push(addr);
   const view=epoch,s=bytes(16),k=await derive($('lp-pass').value,s);
   if(view===epoch)await save(next,k,s);
 });
}
const issuer='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
function publicPosition(){
 const hf=$('judge-hf').textContent, n=Number(hf);
 const zone=Number.isFinite(n)&&n>0?(n>=1.35?'SAFE':n>=1.25?'WATCH':'DANGER'):'UNKNOWN';
 const line=$('lp-hf');if(!line)return;
 line.className=zone.toLowerCase();
 line.textContent=zone+' · Health factor '+hf+(zone==='UNKNOWN'?'':' · '+Math.abs(n-1.25).toFixed(4)+(n<1.25?' below':' above')+' trigger');
 text('lp-debt',$('judge-pos').textContent);
 text('lp-time',$('last-snapshot').textContent||$('judge-title').textContent);
}
const live=new MutationObserver(publicPosition);
for(const id of ['judge-hf','judge-pos','judge-live-note','last-snapshot','judge-title'])live.observe($(id),{childList:true,subtree:true,characterData:true});
async function balance(addr,out){
 const net=window.__lwNet, controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 if(!['testnet','mainnet'].includes(net)){clearTimeout(timer);out.textContent='Network unavailable';return}
 out.textContent='Checking Horizon…';
 try{
  const url=net==='testnet'?'https://horizon-testnet.stellar.org':'https://horizon.stellar.org';
  const res=await fetch(url+'/accounts/'+addr,{cache:'no-store',signal:controller.signal});
  if(res.status===404){out.textContent='No account found on '+net;return}
  if(!res.ok)throw Error();
  const data=await res.json();
  if(net!==window.__lwNet||!lwChecks.account(data,addr))throw Error();
  const xlm=data.balances.find(x=>x.asset_type==='native');
  const usd=data.balances.filter(x=>x.asset_code==='USDC'&&(net!=='testnet'||x.asset_issuer===issuer));
  const lines=usd.map(b=>b.balance+(net==='testnet'?' Blend USDC':' USDC · issuer '+b.asset_issuer));
  out.textContent=[xlm.balance+' XLM',...(lines.length?lines:[net==='testnet'?'No Blend USDC trustline':'No USDC trustline'])].join('\n');
 }catch{out.textContent='Balance unavailable. Refresh to retry.'}
 finally{clearTimeout(timer)}
}
function wallets(preview=false){
 const active=lwChecks.profileWallet();
 const list=[...new Set([active,...profile.wallets].filter(Boolean))];
 for(const addr of list){
   const box=document.createElement('div');box.className='lp-box';
   const title=document.createElement('strong');title.textContent=preview?'Wallet':addr===active?'Active wallet':'Watch only';box.append(title);
   if(!preview||profile.visible.wallet){const label=document.createElement('small');label.textContent=addr;box.append(label)}
   if(!preview||profile.visible.balances){const out=document.createElement('output');box.append(out);balance(addr,out)}
   if(!preview&&profile.wallets.includes(addr)){
    const x=document.createElement('button');x.className='btn ghost';x.textContent='Remove from watchlist';
    x.onclick=()=>save({...profile,wallets:profile.wallets.filter(a=>a!==addr)}).catch(e=>err(e.message));box.append(x);
   }
   $('lp-wallets').append(box);
 }
 if(!list.length)text('lp-wallets','No wallets added.');
}
const position='<section class="lp-box"><h3>Public demo · Testnet</h3><strong id="lp-hf"></strong><span id="lp-debt"></span><small id="lp-time"></small><a href="#/position" class="btn ghost">View position</a></section>';
function preview(){
 const v=profile.visible;
 page('Public preview',`<div id="lp-preview" class="lp-box">
 ${v.image?avatar:''}<h3 id="lp-public"></h3><small>Preview only. Nothing is published.</small>
 <div id="lp-wallets" class="lp-stack"></div></div>${v.positions?position:''}${btn('lp-return','Back to profile')}`);
 text('lp-public',v.name?profile.name:'Private profile');
 if(v.image)paint($('lp-preview').firstElementChild,{...profile,name:v.name?profile.name:''});
 if(v.wallet||v.balances)wallets(true);
 if(v.positions)publicPosition();
 on('lp-return',home);
}
function home(){
 if(!profile)return record?unlock():edit();
 page('Your profile',`
 <section class="lp-box"><div class="lp-row">${btn('lp-photo',avatar)}${btn('lp-edit','Edit profile')}</div>
 <h3 id="lp-user"></h3><span id="lp-contact"></span><small>Local profile · Email unverified</small></section>
 <div class="lp-row"><h3>Wallets · ${window.__lwNet==='testnet'?'Testnet':window.__lwNet==='mainnet'?'Mainnet':'Offline'}</h3>${btn('lp-refresh','Refresh')}</div>
 <div id="lp-wallets" class="lp-stack"></div>
 ${btn('lp-connect',$('wallet-header-btn').textContent==='Connect Wallet'?'Connect wallet':'Wallet options')}
 <form class="lp-box"><label>Watch a public address<input id="lp-extra" placeholder="G…" maxlength="56" required></label>
 <button type="submit" class="btn ghost">Add wallet</button><small>Watch only. Adding an address cannot authorise transactions.</small></form>
 ${position}
 <details class="lp-box"><summary>Recorded Testnet rescues</summary><div id="lp-history" class="lp-stack"></div><a href="#/proof" class="btn ghost">Full rescue proof</a></details>
 <div class="lp-box"><h3>Privacy</h3><small>Choose what appears in your preview. Email is always hidden.</small><div id="lp-options" class="lp-stack"></div>${btn('lp-preview-btn','Public preview')}</div>
 ${btn('lp-lock','Lock profile')}${btn('lp-export','Download profile data')}
 <details class="lp-box"><summary>Delete local profile</summary><label>Type DELETE to confirm<input id="lp-delete-text" autocomplete="off"></label>${btn('lp-delete','Delete profile')}</details>`);
 text('lp-user',profile.name);text('lp-contact',profile.email);
 paint($('lp-photo').firstElementChild,profile);
 $('lp-photo').setAttribute('aria-label','View or edit photo');
 on('lp-photo',()=>{edit();showPhoto()});on('lp-edit',edit);
 wallets();publicPosition();
 on('lp-refresh',()=>{$('judge-refresh').click();home()});
 on('lp-connect',()=>{modal.close();$('wallet-header-btn').click()});
 submit(async()=>{
  const a=$('lp-extra').value.trim();
  if(!lwChecks.address(a))return err('Invalid public address. Use a Stellar G address.');
  if(profile.wallets.includes(a))return err('Already on your watchlist.');
  if(profile.wallets.length>=10)return err('Remove a wallet before adding another.');
  await save({...profile,wallets:[...profile.wallets,a]});
 });
 for(const row of document.querySelectorAll('table.timeline tr')){
  const hash=row.querySelector('.addr')?.textContent.trim(),title=row.cells[0]?.firstChild?.textContent;
  if(!/^[0-9a-f]{64}$/.test(hash)||!/rescue|repay/i.test(title)||!/SUCCESS/.test(row.cells[2]?.textContent))continue;
  const a=document.createElement('a');a.textContent=title+' · '+row.cells[1].textContent;
  a.href='https://stellar.expert/explorer/testnet/tx/'+hash;a.target='_blank';a.rel='noopener noreferrer';$('lp-history').append(a);
 }
 for(const [k,label] of Object.entries({name:'Name',image:'Photo',wallet:'Wallet addresses',balances:'Balances',positions:'Demo position'})){
  const l=document.createElement('label'),x=document.createElement('input');x.type='checkbox';x.checked=!!profile.visible[k];
  l.append(x,' '+label);$('lp-options').append(l);
  x.onchange=async()=>{
   const y=modal.scrollTop;
   try{await save({...profile,visible:{...profile.visible,[k]:x.checked}});modal.scrollTop=y}catch(e){err(e.message)}
  };
 }
 on('lp-preview-btn',preview);on('lp-lock',lock);
 on('lp-export',()=>{
  const a=document.createElement('a');a.download='liqward-profile.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(profile,null,2)],{type:'application/json'}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 });
 on('lp-delete',()=>{
   if($('lp-delete-text').value!=='DELETE')return err('Type DELETE to remove this profile.');
   if(localStorage.getItem(keyName)===record)localStorage.removeItem(keyName);
   lock();modal.close();
 });
}
modal.addEventListener('click',e=>{if(e.target.closest('a[href^="#/"]'))modal.close()});
addEventListener('hashchange',()=>{if(drawer.open)drawer.close();if(modal.open)modal.close()});
sync();
})();
(function(){
  var SEL = 'button,.btn,[role="button"],input[type="button"],input[type="submit"],' +
            'input[type="file"].native-file,select,summary,nav a';
  var reduceMotion = false;
  try{ reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){}
  if(reduceMotion) return;

  var surfaces = new WeakMap(); /* button -> uski leher wali parat */
  var active = new Set();       /* jin paraton me abhi leher chal rahi hai */
  var rafId = 0;
  var RINGS = 4;                /* ek leher me itne ring */
  var SPACING = 15;             /* hover trail: itne px par nayi leher */
  var TINT = [168, 85, 247];    /* halka purple rang */
  var CYAN = [56, 189, 248];
  var WHITE = [255, 255, 255];

  function clamp(v, lo, hi){ return v < lo ? lo : (v > hi ? hi : v); }
  function rgba(c, a){ return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }

  /* Button ka woh hissa jahan leher dikhegi. Aam button par poora button;
     file/selector par upar rakhi pardarshi parat, dikhai dene wale hisse
     ke barabar — bahar koi box nahi banta. */
  function surfaceBox(el){
    var r = el.getBoundingClientRect();
    var box = { left:r.left, top:r.top, width:r.width, height:r.height,
                radius:0, overlay:false };
    if(!el.closest("dialog")){
      box.overlay = true;
      box.radius = el.id === "lw-net-select" ? 11 : 14;
      if(el.id === "photoInput"){
        /* Bahar wala Add image: dikhai dene wala "Choose file" button
           input ke andar upar-bayein hai, baaki jagah khaali hai —
           leher sirf button par hi chalegi. */
        var bw = 158;
        try{
          var cs = getComputedStyle(el);
          var mctx = document.createElement("canvas").getContext("2d");
          mctx.font = "800 " + cs.fontSize + " " + cs.fontFamily;
          bw = Math.ceil(mctx.measureText("Choose file").width) + 46;
        }catch(e){}
        box.left = r.left + 20;
        box.top = r.top + 6;
        box.width = Math.min(bw, Math.max(60, r.width - 40));
        box.height = 56;
      }
      box.offX = box.left - r.left;
      box.offY = box.top - r.top;
    }
    return box;
  }

  function makeSurface(el, box){
    var dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    var canvas = document.createElement("canvas");
    canvas.className = "ripple-surface" + (box.overlay ? " overlay" : "");
    canvas.setAttribute("aria-hidden", "true");
    canvas.width = Math.max(2, Math.round(box.width * dpr));
    canvas.height = Math.max(2, Math.round(box.height * dpr));
    if(box.overlay){
      canvas.style.left = box.left + "px";
      canvas.style.top = box.top + "px";
      canvas.style.width = box.width + "px";
      canvas.style.height = box.height + "px";
      canvas.style.borderRadius = box.radius + "px";
      document.body.appendChild(canvas);
    }else{
      el.appendChild(canvas);
    }
    return {
      el:el, canvas:canvas, ctx:canvas.getContext("2d"), dpr:dpr,
      w:box.width, h:box.height, ripples:[],
      overlay:box.overlay, offX:box.offX || 0, offY:box.offY || 0
    };
  }

  function dropSurface(s){
    active.delete(s);
    if(s.canvas.parentNode) s.canvas.parentNode.removeChild(s.canvas);
    surfaces.delete(s.el);
  }

  /* Ek nayi leher: power 1 = hover wali halki, 2 = click/touch wali badi. */
  function disturb(el, clientX, clientY, power){
    if(!el || el.closest('dialog') && el.tagName==='INPUT' || el.disabled || el.getAttribute("aria-disabled") === "true") return;
    var box = surfaceBox(el);
    if(box.width < 8 || box.height < 8) return;
    var s = surfaces.get(el);
    if(s && (Math.abs(s.w - box.width) > 4 || Math.abs(s.h - box.height) > 4)){
      dropSurface(s); s = null; /* button ka aakaar badal gaya — nayi parat */
    }
    if(!s){
      if(active.size >= 6) dropSurface(active.values().next().value);
      s = makeSurface(el, box);
      surfaces.set(el, s);
    }
    s.ripples.push({
      x: clamp(clientX - box.left, 0, box.width),
      y: clamp(clientY - box.top, 0, box.height),
      born: performance.now(),
      power: power,
      seed: Math.random() * Math.PI * 2,
      dir: Math.random() < 0.5 ? 1 : -1
    });
    if(s.ripples.length > 30) s.ripples.splice(0, s.ripples.length - 30);
    active.add(s);
    if(!rafId) rafId = requestAnimationFrame(frame);
  }

  /* Ek leher ko rangna: beech me halka purple rang, 4 failte ring,
     har ring par ghoomte hue chamak wale tukde (ghumav), andar ek
     halki spiral, aur upar-bayein safed chamak. Umar badhne par
     ring failte hain, ghoomte hain aur halke padte jate hain. */
  function drawRipple(s, rp, now){
    var life = rp.power > 1 ? 2100 : 1400; /* click wali leher zyada der */
    var p = (now - rp.born) / life;
    if(p >= 1) return false;
    var ctx = s.ctx;
    var fade = Math.pow(1 - p, 1.5);
    var base = clamp(Math.hypot(s.w, s.h) * 0.58, 70, 300);
    var maxR = base * (rp.power > 1 ? 1.18 : 0.84);
    var grow = (1 - Math.exp(-2.7 * p)) / (1 - Math.exp(-2.7));
    var radius = 14 * rp.power + maxR * grow;
    var strength = rp.power > 1 ? 1 : 0.72;

    /* Halka purple rang beech me, kinare ki taraf gayab */
    var grad = ctx.createRadialGradient(rp.x, rp.y, 0, rp.x, rp.y, radius);
    grad.addColorStop(0, rgba(TINT, 0.20 * fade * strength));
    grad.addColorStop(0.55, rgba(TINT, 0.10 * fade * strength));
    grad.addColorStop(1, rgba(TINT, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
    ctx.fill();

    /* Ghumav wali spiral: failne ke saath ghoomti hai */
    ctx.save();
    ctx.strokeStyle = rgba(TINT, 0.26 * fade * strength);
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.beginPath();
    var twist = rp.seed + rp.dir * p * 2.4;
    for(var t = 0; t <= 44; t++){
      var f = t / 44;
      var ang = twist + rp.dir * f * Math.PI * 3.4;
      var rr = radius * 0.92 * f;
      var px = rp.x + Math.cos(ang) * rr;
      var py = rp.y + Math.sin(ang) * rr;
      if(t === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    /* 4 ring: bahar wala sabse saaf, andar wale halke */
    var ringGap = 11 + rp.power * 3;
    var ringColors = [WHITE, TINT, CYAN, TINT];
    for(var i = 0; i < RINGS; i++){
      var r = radius - i * ringGap;
      if(r <= 3) continue;
      var a = fade * strength * (0.55 - i * 0.11);
      if(a <= 0.004) continue;
      ctx.strokeStyle = rgba(ringColors[i], a);
      ctx.lineWidth = Math.max(1, 2.4 - i * 0.4) * (rp.power > 1 ? 1.25 : 1);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
      ctx.stroke();

      /* Ring par ghoomte chamak tukde — yahi ghumav ka ehsaas hai.
         Har ring ulta-seedha ghoomta hai aur failne par mudta hai. */
      var spin = rp.seed + rp.dir * (i % 2 ? -1 : 1) * (p * 2.8 + r * 0.014);
      ctx.strokeStyle = rgba(i % 2 ? TINT : WHITE, Math.min(0.85, a * 1.7));
      ctx.lineWidth = Math.max(1.2, 3 - i * 0.45) * (rp.power > 1 ? 1.25 : 1);
      ctx.lineCap = "round";
      for(var k = 0; k < 2; k++){
        var start = spin + k * Math.PI;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, r, start, start + 1.05);
        ctx.stroke();
      }
    }

    /* Safed chamak upar-bayein, jaise roshni leher par padi ho */
    ctx.strokeStyle = rgba(WHITE, 0.75 * fade * strength);
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, Math.max(4, radius - 2), Math.PI * 1.08, Math.PI * 1.42);
    ctx.stroke();
    return true;
  }

  function frame(){
    rafId = 0;
    var now = performance.now();
    var done = [];
    active.forEach(function(s){
      if(!s.el.isConnected || !s.canvas.isConnected || !s.el.getClientRects().length){ done.push(s); return; }
      if(s.overlay){
        var r = s.el.getBoundingClientRect();
        s.canvas.style.left = (r.left + s.offX) + "px";
        s.canvas.style.top = (r.top + s.offY) + "px";
      }
      var ctx = s.ctx;
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      ctx.clearRect(0, 0, s.w, s.h);
      s.ripples = s.ripples.filter(function(rp){ return drawRipple(s, rp, now); });
      if(!s.ripples.length) done.push(s); /* paani shaant — parat hata do */
    });
    done.forEach(dropSurface);
    if(active.size) rafId = requestAnimationFrame(frame);
  }

  function buttonAt(e){
    return e.target && e.target.closest ? e.target.closest(SEL) : null;
  }

  /* Touch / click: dugni taakat wali badi leher */
  var drag = null;
  document.addEventListener("pointerdown", function(e){
    if(e.isPrimary === false || (e.button !== undefined && e.button !== 0)) return;
    var el = buttonAt(e);
    if(!el) return;
    disturb(el, e.clientX, e.clientY, 2);
    drag = { id:e.pointerId, el:el, x:e.clientX, y:e.clientY, t:performance.now() };
  }, true);

  /* Hover / ungli ghumana: har ~15px par halki leher, peeche trail banti hai.
     Scroll ya click kahin nahi rukta, yeh sirf dekhta hai. */
  var hover = { x:-999, y:-999, t:0 };
  document.addEventListener("pointermove", function(e){
    var now = performance.now();
    if(drag && e.pointerId === drag.id){
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if(dx * dx + dy * dy >= SPACING * SPACING && now - drag.t >= 24){
        var r = drag.el.getBoundingClientRect();
        if(e.clientX >= r.left && e.clientX <= r.right &&
           e.clientY >= r.top && e.clientY <= r.bottom){
          disturb(drag.el, e.clientX, e.clientY, 1);
        }
        drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
      }
      return;
    }
    if(e.pointerType !== "mouse" || e.buttons !== 0) return;
    var hx = e.clientX - hover.x, hy = e.clientY - hover.y;
    if(hx * hx + hy * hy < SPACING * SPACING || now - hover.t < 24) return;
    var el = buttonAt(e);
    if(!el) return;
    disturb(el, e.clientX, e.clientY, 1);
    hover.x = e.clientX; hover.y = e.clientY; hover.t = now;
  }, { passive:true, capture:true });

  function endDrag(e){ if(drag && e.pointerId === drag.id) drag = null; }
  document.addEventListener("pointerup", endDrag, true);
  document.addEventListener("pointercancel", endDrag, true);

  /* Keyboard se dabane par (Enter/Space) badi leher beech se uthegi */
  document.addEventListener("click", function(e){
    if(e.detail !== 0) return;
    var el = buttonAt(e);
    if(!el) return;
    var r = el.getBoundingClientRect();
    disturb(el, r.left + r.width / 2, r.top + r.height / 2, 2);
  }, true);
})();