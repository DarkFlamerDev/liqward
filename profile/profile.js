/* Adapted from the supplied LiqWard profile prototype. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const btn=(id,title,cls='')=>'<button type="button" class="btn ghost '+cls+'" id="'+id+'">'+title+'</button>';
const avatar='<span class="lp-avatar" aria-hidden="true"></span>';
const entry=id=>btn(id,avatar+'<span>Profile</span>','lp-white lp-entry');
$('wallet-header-btn').insertAdjacentHTML('afterend',entry('lp-head'));
document.body.insertAdjacentHTML('beforeend',`
<div id="lp-bar">${entry('lp-mobile')}${btn('lp-menu','Menu')}</div>
<dialog class="lp-dialog" id="lp-drawer" aria-label="LiqWard menu">
 ${btn('lp-card',avatar+'<span class="lp-copy"><b>Profile</b><small>Create your profile</small></span>›','lp-white')}
 <div class="lp-row"><h2>Menu</h2>${btn('lp-end','×','lp-close')}</div>
 <nav aria-label="Pages"></nav>
 ${btn('lp-fast-lock','Log out')}
 ${btn('lp-theme','Switch theme','lp-white')}
</dialog>
<dialog class="lp-dialog" id="lp" aria-labelledby="lp-title">
 <div class="lp-stack">
  <div class="lp-row lp-sticky"><h2 id="lp-title" tabindex="-1">Profile</h2>${btn('lp-close','×','lp-close')}</div>
  <p id="lp-conflict" role="alert"></p><div id="lp-content" class="lp-stack"></div><p role="alert" id="lp-error"></p>
 </div>
</dialog>
<dialog class="lp-dialog" id="lp-photo-dialog" aria-label="Profile picture">
 <div class="lp-stack"><div class="lp-row lp-sticky"><h2>Profile picture</h2>${btn('lp-back','×','lp-close')}</div>
 <span class="lp-avatar" id="lp-large"></span>
 <small>JPEG, PNG or WebP · up to 8 MB</small>
 <small id="lp-pan" hidden>Drag or use arrow keys to position the photo.</small>
 <div id="cropStage" hidden tabindex="0" role="group" aria-label="Crop photo" aria-describedby="lp-pan"><img id="cropImg" alt=""></div>
 <output id="lp-scale" hidden></output>${btn('lp-reset','Reset crop')}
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
    return name.trim().split(/\s+/).slice(0,2).map(function(w){ return (Intl.Segmenter ? new Intl.Segmenter().segment(w)[Symbol.iterator]().next().value.segment : Array.from(w)[0]).toUpperCase(); }).join("");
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
    if(!S||!crop.natW||!crop.natH)return;
    if(crop.size&&crop.size!==S){crop.x*=S/crop.size;crop.y*=S/crop.size;crop.drag=null}
    crop.size=S;text('lp-scale','Zoom '+Math.round(crop.zoom*100)+'%');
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
function readRecord(){try{return localStorage.getItem(keyName)}catch{return undefined}}
function sync(){
 $('lp-fast-lock').hidden=!profile;
 for(const x of document.querySelectorAll('.lp-entry>span:last-child'))x.textContent=record&&!profile?'Sign in':'Profile';
 for(const x of document.querySelectorAll('.lp-entry .lp-avatar,#lp-card .lp-avatar'))paint(x,profile);
 $('lp-card').querySelector('b').textContent=profile?.name||'Profile';
 $('lp-card').querySelector('small').textContent=profile?'Signed in on this device':record===undefined?'Storage unavailable':(record?'Sign in to your profile':'Create your profile');
}
on('lp-fast-lock',()=>{lock();$('lp-card').focus()});
function expanded(value){
 for(const id of ['menu-btn','lp-menu'])$(id).setAttribute('aria-expanded',String(value));
}
expanded(false);
function focusRoute(){
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const h=document.querySelector('.page.on h1,.page.on h2')||document.querySelector('.page.on');
  if(h){h.tabIndex=-1;h.focus({preventScroll:true})}
 }));
}
// One history entry covers the drawer and its profile. No private data enters history.
let afterOverlay=null,leavingOverlay=false;
function markOverlay(kind='profile'){
 const state={...history.state,lpOpen:true,lpKind:kind};
 if(!history.state?.lpOpen)history.pushState(state,'');
 else if(history.state.lpKind!==kind)history.replaceState(state,'');
}
function releaseOverlay(){
 if(!drawer.open&&!modal.open&&history.state?.lpOpen&&!leavingOverlay){
  leavingOverlay=true;
  history.back();
 }
}
function navigateFromOverlay(e,link){
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 e.preventDefault();
 const hash=link.hash;
 const move=()=>{
  if(location.hash===hash)window.scrollTo({top:0,behavior:'instant'});
  else location.hash=hash;
  focusRoute();
 };
 if(history.state?.lpOpen)afterOverlay=move;
 if(drawer.open)drawer.close();
 if(modal.open)modal.close();
 if(!afterOverlay)move();else releaseOverlay();
}
addEventListener('popstate',()=>{
 leavingOverlay=false;
 if(history.state?.lpOpen){
  if(!drawer.open&&!modal.open){
   if(history.state.lpKind==='profile')openProfile();
   else{menu();expanded(true)}
  }
  return;
 }
 if(modal.open){
  if(photo.open){photo.close();markOverlay();return}
  if(!canLeave()){markOverlay();return}
  modal.close();
 }
 if(drawer.open)drawer.close();
 const move=afterOverlay;afterOverlay=null;
 if(move)move();
});
if(history.state?.lpOpen)history.replaceState({...history.state,lpOpen:false},'');
function menu(){
 markOverlay('menu');
 const nav=drawer.querySelector('nav');
 const links=new Map([...document.querySelectorAll('#main-nav a,#menu-panel a')].map(a=>[a.dataset.nav,a]));
 nav.replaceChildren(...Array.from(links.values(),a=>{
   const x=a.cloneNode(true);x.className='btn ghost';x.onclick=e=>navigateFromOverlay(e,x);return x;
 }));
 const light=document.documentElement.dataset.theme==='light'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:light)').matches);
 text('lp-theme',light?'Dark theme':'Light theme');
 drawer.showModal();drawer.scrollTop=0;
}
for(const id of ['menu-btn','lp-menu']){
 $(id).setAttribute('aria-controls','lp-drawer');
 $(id).addEventListener('click',e=>{e.stopImmediatePropagation();menu();expanded(true)},true);
}
// A WebView may defer dialog close events until a later animation frame.
const overlayObserver=new MutationObserver(()=>{
 if(!modal.open)stopBalances();
 expanded(drawer.open);
 releaseOverlay();
});
for(const dialog of [drawer,modal])overlayObserver.observe(dialog,{attributes:true,attributeFilter:['open']});
on('lp-theme',()=>{
 $('theme-btn').click();
 text('lp-theme',document.documentElement.dataset.theme==='light'?'Dark theme':'Light theme');
});
on('lp-end',()=>drawer.close());
drawer.onclick=e=>{if(e.target===drawer&&e.clientX<drawer.getBoundingClientRect().left)drawer.close()};
let touch;
drawer.addEventListener('touchstart',e=>touch=e.touches[0],{passive:true});
drawer.addEventListener('touchend',e=>{
 const t=e.changedTouches[0];if(touch&&t.clientX-touch.clientX>60&&Math.abs(t.clientY-touch.clientY)<55)drawer.close();
 touch=null;
},{passive:true});
function openProfile(){
 if(drawer.open)drawer.close();
 if(!profile){record=readRecord();sync()}
 markOverlay();modal.showModal();home();if(profile&&!$('judge-refresh').disabled)$('judge-refresh').click();
}
for(const id of ['lp-head','lp-mobile','lp-card'])on(id,openProfile);
const nickDrafts=new Map(),balanceStops=new Set();
function pendingEdits(){
 return dirty||nickDrafts.size||watchDraft?.some(Boolean)||$('lp-extra')?.value||$('lp-nick')?.value;
}
function stopBalances(rebuilding=false){
 for(const stop of balanceStops)stop();
 balanceStops.clear();
 if(!rebuilding)clearTimeout(staleTimer);
}
let dirty=false, conflict=false, saving=0;
function canLeave(editOnly=false){
 if(saving){err('Saving profile. Please wait.');return false}
 if($('lp-code'))return confirm('Discard this unsaved recovery code? Your existing sign-in settings will stay unchanged.');
 return !(editOnly?dirty:pendingEdits())||confirm('Discard unsaved profile changes? Cancel to continue editing.');
}
on('lp-close',()=>{if(canLeave())modal.close()});
modal.oncancel=e=>{if(!canLeave())e.preventDefault()};
modal.onclose=()=>{if(!modal.open){
 epoch++;stopBalances();nickDrafts.clear();content.replaceChildren();draft=null;dirty=false;watchDraft=null;
 if(conflict)lock();
}};
function page(title,html){
 stopBalances();
 if(profile&&$('lp-extra'))watchDraft=[$('lp-extra').value,$('lp-nick').value];
 dirty=false;epoch++;text('lp-title',title);text('lp-error','');content.innerHTML=html;modal.scrollTop=0;
 $('lp-title').focus({preventScroll:true});
}
const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
const enc=new TextEncoder();
const b64=a=>{let s='';for(const x of new Uint8Array(a))s+=String.fromCharCode(x);return btoa(s)};
const raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(password,s,exportable=false){
 const k=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:s},k,{name:'AES-GCM',length:256},exportable,['encrypt','decrypt']);
}
function lock(){
 nickDrafts.clear();$('lp-resume')?.remove();
 watchDraft=null;activeRecovery=null;conflict=false;text('lp-conflict','');key=profile=draft=null;record=readRecord();sync();
 if(photo.open)photo.close();if(modal.open)home();
}
function external(){
 if(modal.open&&$('lp-code')){
  lock();
  text('lp-error','Another tab changed your profile. The pending recovery code was never activated. Discard it, then log in again to generate a new code.');
  return;
 }
 if(modal.open&&(pendingEdits()||photo.open)){
   conflict=true;
   text('lp-conflict','Profile changed in another tab. Your draft is still here. Copy your edits before closing and reopening the latest version.');
   $('lp-conflict').scrollIntoView({block:'nearest'});
 }else lock();
}
addEventListener('storage',e=>{if((!e.key||e.key===keyName)&&readRecord()!==record)external()});
function failure(e){
 return ['QuotaExceededError','SecurityError'].includes(e.name)
  ?'Browser storage is full or blocked. Keep this window open, enable storage or free space and retry.'
  :e.message||'Could not save profile.';
}
let queue=Promise.resolve(),activeRecovery=null;
function validRecovery(box){
 if(!box||typeof box!=='object'||Array.isArray(box))return false;
 const shape=Object.keys(box).sort().join(',');
 if(shape!=='iv,wrapped'&&!(shape==='algorithm,iv,version,wrapped'&&box.version===1&&box.algorithm==='AES-GCM'))return false;
 const exact=(v,n)=>typeof v==='string'&&v.length===n*4/3&&b64(raw(v))===v;
 try{return exact(box.iv,12)&&exact(box.wrapped,48)}catch{return false}
}
function save(change,k=key,s=salt,done=home,recoveryBox=undefined){
 const view=epoch;
 saving++;
 const run=async()=>{
   if(view!==epoch||!modal.open)return;
   const next=typeof change==='function'?change(profile):change;
   const iv=bytes(12);
   // Bind the public wrapper to an authenticated copy inside the record.
   const rescue=recoveryBox===undefined&&k===key?activeRecovery:recoveryBox;
   const recovery=validRecovery(rescue)?rescue:null;
   const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(JSON.stringify({...next,_recovery:recovery})));
   if(view!==epoch||!modal.open)return;
   if(conflict||localStorage.getItem(keyName)!==record){external();throw Error('Changes not saved. Another tab changed the profile.')}
   const value=JSON.stringify({salt:b64(s),iv:b64(iv),data:b64(data),recovery});
   localStorage.setItem(keyName,value);record=value;activeRecovery=recovery;profile=next;key=k;salt=s;sync();text('lp-error','');done();
 };
 const result=queue.then(()=>navigator.locks?navigator.locks.request(keyName,run):run()).finally(()=>saving--);
 queue=result.catch(()=>{});
 return result;
}
function returnHome(id){
 home();$(id)?.focus();
}
function download(data,file){
 const a=document.createElement('a');a.download=file;
 a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function recovery(){
 content.insertAdjacentHTML('beforeend',`<details class="lp-box"><summary>Reset local profile</summary>
 <small>Permanently deletes the encrypted profile, photo and watchlist from this browser. No cloud recovery. Wallet funds are unaffected. Save the encrypted record first if needed. Protect it separately from the password and any matching recovery code. Either can unlock the corresponding backup when recovery was enabled.</small>
 ${btn('lp-backup','Download encrypted record')}
 <label>Type DELETE to confirm<input id="lp-delete-text" autocomplete="off"></label>${btn('lp-delete','Delete profile')}</details>`);
 on('lp-backup',async()=>{
  const view=epoch;while(saving)await queue;
  if(view===epoch&&modal.open)download(record,'liqward-encrypted.json');
 });
 const del=$('lp-delete'),input=$('lp-delete-text');
 del.disabled=true;input.oninput=()=>del.disabled=input.value!=='DELETE';
 del.onclick=()=>{
   if(input.value!=='DELETE'||saving)return;
   try{
    if(localStorage.getItem(keyName)!==record)return external();
    localStorage.removeItem(keyName);lock();modal.close();
   }catch(e){err('Deletion failed. Your profile was not removed. Enable browser storage and retry.')}
 };
}
function fieldError(id,msg){
 const x=$(id),out=$(id+'-error');
 x.disabled=false;x.setAttribute('aria-invalid','true');out.textContent=msg;x.focus();
}
function validateField(id){
 const x=$(id);x.insertAdjacentHTML('afterend','<small role="alert" id="'+id+'-error"></small>');
 x.setAttribute('aria-describedby',id+'-error');
 x.addEventListener('input',()=>{x.removeAttribute('aria-invalid');text(id+'-error','')});
}
function submit(fn){
 const form=content.querySelector(':scope > form');
 form.onsubmit=async e=>{
   e.preventDefault();const button=form.querySelector('[type=submit]');
   if(button.disabled)return;button.disabled=true;
   const controls=[...form.querySelectorAll('input,button[type=button]')].filter(x=>!x.disabled);
   controls.forEach(x=>x.disabled=true);
   try{await fn()}catch(ex){if(form.isConnected)err(failure(ex))}
   finally{button.disabled=false;controls.forEach(x=>x.disabled=false);form.querySelector('[aria-invalid=true]')?.focus()}
 };
}
const legal='<small>One profile per browser. Encrypted here with your profile password. No cloud sync or email reset. Set up a recovery code after signing in. Never use your wallet password or secret key.</small>';
const passwords=`<label>New profile password · Use a unique passphrase of 12+ characters<input type="password" autocomplete="new-password" id="lp-pass" minlength="12" pattern=".*\\S.*" title="Include a non-space character" required></label>
<label>Confirm password<input type="password" autocomplete="new-password" id="lp-confirm" required></label>`;
function passwordUI(){
 const fields=[...content.querySelectorAll('input[type=password]')];
 for(const field of fields){
  validateField(field.id);
  const id=field.id==='lp-pass'?'lp-reveal':field.id+'-reveal';
  const label=field.id==='lp-recovery'?'recovery code':field.id==='lp-current'?'current password':
    field.id==='lp-confirm'?'confirmation':$('lp-confirm')?'new password':'password';
  const caption=field.parentElement,group=document.createElement('div');
  caption.htmlFor=field.id;
  caption.replaceWith(group);
  group.append(caption);
  const row=document.createElement('div');
  row.className='lp-password';
  group.append(row,$(field.id+'-error'));
  row.append(field);
  row.insertAdjacentHTML('beforeend','<button type="button" class="lp-eye" id="'+id+'" aria-controls="'+field.id+'" aria-label="Show '+label+'"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="lp-slash" d="M3 3L21 21"/></svg></button>');
  on(id,()=>{
   const show=field.type==='password';
   field.type=show?'text':'password';
   $(id).setAttribute('aria-label',(show?'Hide ':'Show ')+label);
  });
 }
 const confirmInput=$('lp-confirm');
 if(confirmInput){
  const check=()=>{
   const msg=confirmInput.value&&$('lp-pass').value!==confirmInput.value?'Passwords do not match.':'';
   confirmInput.setCustomValidity(msg);
   confirmInput.setAttribute('aria-invalid',String(!!msg));text('lp-confirm-error',msg);
  };
  for(const el of [confirmInput,$('lp-pass')])el.addEventListener('input',check);
 }
}
// A user-held random code wraps only the local data key. The code is never persisted.
async function recoveryKey(code,usage){
 return crypto.subtle.importKey('raw',code,'AES-GCM',false,[usage]);
}
function setupRecovery(){
 page('Recovery code',`<form><p>Keep the code outside this browser. Anyone with the code and your stored profile can reset your password.</p>
 <small>Activating a code replaces any previous code. Changing your password also revokes it.</small>
 <label>Current password<input type="password" id="lp-current" autocomplete="current-password" required></label>
 <button type="submit" class="btn primary">Generate recovery code</button></form>${btn('lp-return','Cancel')}`);
 passwordUI();on('lp-return',()=>returnHome('lp-setup'));
 submit(async()=>{
   const view=epoch,row=JSON.parse(record);
   const password=$('lp-current').value,current=await derive(password,salt);
   const valid=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw(row.iv)},current,raw(row.data)).catch(()=>null);
   if(view!==epoch||!modal.open)return;
   if(!valid)return fieldError('lp-current','Incorrect password.');
   const code=bytes(32),iv=bytes(12),wrapping=await recoveryKey(code,'wrapKey');
   const nextSalt=bytes(16),next=await derive(password,nextSalt,true);
   const wrapped=await crypto.subtle.wrapKey('raw',next,wrapping,{name:'AES-GCM',iv});
   if(view!==epoch||!modal.open)return;
   page('Save your code',`<p>Save this code privately. It will only work after activation. Until then, your existing sign-in settings stay unchanged.</p>
    <code id="lp-code" class="lp-box"></code>${btn('lp-copy-code','Copy recovery code')}<label><input type="checkbox" id="lp-saved"> I saved this code privately</label>
    ${btn('lp-activate','Activate code')}${btn('lp-return','Cancel')}`);
    text('lp-code',Array.from(code,b=>b.toString(16).padStart(2,'0')).join('').match(/.{8}/g).join('-'));
    on('lp-copy-code',async e=>{
      const button=e.currentTarget;
      try{await navigator.clipboard.writeText($('lp-code').textContent);button.textContent='Copied'}
      catch{button.textContent='Select the code above to copy'}
    });
    const activate=$('lp-activate'),ack=$('lp-saved');
    activate.disabled=true;
    ack.onchange=()=>activate.disabled=!ack.checked;
    on('lp-return',()=>{if(canLeave())returnHome('lp-setup')});
    activate.onclick=async()=>{
     if(!ack.checked||saving)return;
     activate.disabled=ack.disabled=true;
     try{
      await save(profile,next,nextSalt,()=>returnHome('lp-setup'),{version:1,algorithm:'AES-GCM',iv:b64(iv),wrapped:b64(wrapped)});
     }catch(e){activate.disabled=ack.disabled=false;err(failure(e))}
    };
 });
}
function forgot(row){
 const box=validRecovery(row.recovery)?row.recovery:null;
 page('Forgot password?',box?`<form><p>Use your saved code to set a new password. The code expires after a successful reset.</p>
 <label>Recovery code<input type="password" id="lp-recovery" autocomplete="off" required></label>
 ${passwords}<button type="submit" class="btn primary">Reset password</button></form>`:
 '<p>No recovery code was set up. Try signing in again, or delete this local profile to start over. Deletion cannot be undone.</p>');
 content.insertAdjacentHTML('beforeend',btn('lp-return','Back to sign in'));
 on('lp-return',unlock);recovery();
 if(!box)return;
 passwordUI();
 submit(async()=>{
   const view=epoch,code=$('lp-recovery').value.replace(/[-\s]/g,'');
   if(!/^[0-9a-f]{64}$/i.test(code))return fieldError('lp-recovery','Enter your complete recovery code.');
   let data;
   try{
    const wrapping=await recoveryKey(Uint8Array.from(code.match(/../g),x=>parseInt(x,16)),'unwrapKey');
    const old=await crypto.subtle.unwrapKey('raw',raw(box.wrapped),wrapping,{name:'AES-GCM',iv:raw(box.iv)},'AES-GCM',false,['decrypt']);
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw(row.iv)},old,raw(row.data));
    data=await checkedProfile(clear);
    if(Object.hasOwn(data,'_recovery')&&JSON.stringify(data._recovery)!==JSON.stringify(box))throw Error('Recovery mismatch');
    delete data._recovery;
   }catch{if(view===epoch)fieldError('lp-recovery','Code or profile data could not be verified. No changes made.');return}
   if(view!==epoch||!modal.open)return;
   const s=bytes(16),next=await derive($('lp-pass').value,s);
   if(view===epoch)await save(data,next,s,()=>{home();$('lp-recovery-note').textContent='Password reset. Generate a new recovery code.'},null);
 });
}
function rotate(){
 page('Change password',`<form><small>Changing your password revokes the old recovery code.</small>${legal}<label>Current profile password<input type="password" id="lp-current" autocomplete="current-password" required></label>${passwords}<button type="submit" class="btn ghost">Change password</button></form>${btn('lp-return','Cancel')}`);
 passwordUI();on('lp-return',()=>returnHome('lp-rotate'));
 submit(async()=>{
   const view=epoch,row=JSON.parse(record),k=await derive($('lp-current').value,salt);
   const ok=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw(row.iv)},k,raw(row.data)).catch(()=>null);
   if(view!==epoch)return;
   if(!ok)return fieldError('lp-current','Incorrect current password.');
   if($('lp-current').value===$('lp-pass').value)return fieldError('lp-pass','Choose a different password. Your recovery settings are unchanged.');
   const s=bytes(16),next=await derive($('lp-pass').value,s);
   if(view===epoch)await save(profile,next,s,()=>returnHome('lp-rotate'));
 });
}
function decodeProfile(data){
 const p=JSON.parse(new TextDecoder().decode(data));
 const map=v=>v&&typeof v==='object'&&!Array.isArray(v);
 if(!map(p)||typeof p.name!=='string'||!p.name.trim()||p.name.length>50||
    !map(p.visible)||!Object.values(p.visible).every(x=>typeof x==='boolean')||
    !Array.isArray(p.wallets)||new Set(p.wallets).size>10||
    !p.wallets.every(a=>typeof a==='string'&&a===a.trim()&&lwChecks.address(a))||
    (p.labels!=null&&(!map(p.labels)||!Object.keys(p.labels).every(a=>a===a.trim()&&lwChecks.address(a))||!Object.values(p.labels).every(x=>typeof x==='string')))||
    (p.email!=null&&typeof p.email!=='string')||(p.color!=null&&!colors.includes(p.color))||
    (p.image!=null&&(typeof p.image!=='string'||!/^data:image\/(webp|png|jpeg);base64,/.test(p.image))))throw Error('Invalid profile');
 if(p.image){
  const encoded=p.image.split(',')[1];
  if(p.image.length>1000000||!encoded||!(/^(?:UklGR|iVBORw0KGgo|\/9j\/)/.test(encoded)))p.image=null;
 }
 p.wallets=[...new Set(p.wallets)];
 return p;
}
async function checkedProfile(data){
 const p=decodeProfile(data);
 if(p.image){
  const img=new Image();
  try{
   const [prefix,encoded]=p.image.split(',');
   const binary=atob(encoded);
   const type=binary.startsWith('RIFF')&&binary.slice(8,12)==='WEBP'?'webp':binary.startsWith('\x89PNG')?'png':binary.startsWith('\xff\xd8\xff')?'jpeg':null;
   if(!type||prefix!=='data:image/'+type+';base64'||btoa(binary)!==encoded)throw Error('Invalid image');
   img.src=p.image;await img.decode();
   if(img.naturalWidth!==384||img.naturalHeight!==384)p.image=null;
  }catch{p.image=null}
 }
 return p;
}
function damaged(){
 page('Profile unavailable','<p>This browser’s profile record is damaged. Save a copy before resetting it.</p>');recovery();
}
function unlock(){
 let row;
 try{
  row=JSON.parse(record);
  if(raw(row.salt).length!==16||raw(row.iv).length!==12||raw(row.data).length<17)return damaged();
 }catch{return damaged()}
 page('Sign in',`<form><img class="lp-sign-logo" src="/icon-192.png" width="48" height="48" alt="LiqWard">${legal}<label>Profile password<input type="password" autocomplete="current-password" id="lp-pass" required></label><button type=submit class="btn ghost">Sign in</button></form>${btn('lp-forgot','Forgot password?')}`);
 content.insertAdjacentHTML('beforeend',btn('lp-options-back','Back to profile options'));
 on('lp-options-back',()=>returnHome('lp-login'));
 passwordUI();on('lp-forgot',()=>forgot(row));
 submit(async()=>{
   const view=epoch,s=raw(row.salt),k=await derive($('lp-pass').value,s);
   const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw(row.iv)},k,raw(row.data)).catch(()=>null);
   if(view!==epoch||!modal.open)return;
   if(!data){$('lp-pass').value='';return fieldError('lp-pass','Incorrect password or damaged profile · Attempts since sign-in or page load (no lockout) '+(++attempts))}
   let p;
   try{
    p=await checkedProfile(data);
   }catch{return damaged()}
   if(view!==epoch||!modal.open)return;
   const bound=Object.hasOwn(p,'_recovery')?JSON.stringify(p._recovery)===JSON.stringify(row.recovery):row.recovery?.version===undefined;
   activeRecovery=bound&&validRecovery(row.recovery)?row.recovery:null;
   delete p._recovery;
   attempts=0;profile=p;salt=s;key=k;sync();home();
 });
}
new ResizeObserver(()=>{if(crop.ready)cropLayout()}).observe($('cropStage'));
$('cropStage').onkeydown=e=>{
 const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
 if(!d||!crop.ready)return;
 e.preventDefault();crop.x+=d[0]*5;crop.y+=d[1]*5;cropLayout();
};
on('lp-reset',()=>{crop.x=crop.y=0;crop.zoom=1;$('cropZoom').value=1;cropLayout()});
let selection=0;
function clearCrop(){
 selection++;crop.ready=false;crop.drag=null;crop.size=0;
 $('cropImg').removeAttribute('src');$('lp-large').hidden=false;$('lp-apply').disabled=true;
 for(const id of ['cropStage','cropZoom','lp-apply','lp-pan','lp-scale','lp-reset'])$(id).hidden=true;
}
let photoOpener;
function showPhoto(e){
 photoOpener=e?.currentTarget||$('lp-photo');
 clearCrop();
 paint($('lp-large'),draft);
 $('lp-large').hidden=false;$('cropStage').hidden=$('cropZoom').hidden=$('lp-apply').hidden=true;
 $('lp-remove').hidden=!draft.image;text('lp-file-label',draft.image?'Change photo':'Add image');
 text('lp-photo-error','');$('photoInput').value='';photo.showModal();photo.scrollTop=0;$('lp-back').focus();
}
on('lp-back',()=>photo.close());
new MutationObserver(()=>{
 if(photo.open)return;
 if(modal.open&&photoOpener?.isConnected)photoOpener.focus();
 photoOpener=null;clearCrop();$('lp-large').replaceChildren();$('photoInput').value='';
}).observe(photo,{attributes:true,attributeFilter:['open']});
$('photoInput').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;clearCrop();const seq=selection;e.target.value='';
 if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>8*1024*1024)return text('lp-photo-error','Choose a JPEG, PNG or WebP up to 8 MB.');
 const img=$('cropImg'),url=URL.createObjectURL(f);
 try{
  img.src=url;await img.decode();if(!photo.open||seq!==selection)return;
  if(!img.naturalWidth||!img.naturalHeight)throw Error();
  crop.ready=true;$('lp-apply').disabled=false;
  Object.assign(crop,{natW:img.naturalWidth,natH:img.naturalHeight,x:0,y:0,zoom:1,drag:null});
  $('cropZoom').value=1;$('lp-large').hidden=true;
  for(const id of ['cropStage','cropZoom','lp-apply','lp-pan','lp-scale','lp-reset'])$(id).hidden=false;
  text('lp-photo-error','');cropLayout();
 }catch{if(photo.open&&seq===selection){clearCrop();text('lp-photo-error','Unable to open image. Try another file.')}}
 finally{URL.revokeObjectURL(url)}
};
on('lp-apply',()=>{
 if(!crop.ready||!$('cropImg').naturalWidth)return;
 try{
 const l=cropLayout(),c=document.createElement('canvas');c.width=c.height=384;
 const r=384/l.S;c.getContext('2d').drawImage($('cropImg'),l.left*r,l.top*r,l.w*r,l.h*r);
 draft.image=c.toDataURL('image/webp',.85);dirty=true;photo.close();updatePhoto();
 }catch{clearCrop();text('lp-photo-error','Unable to crop image. Try another file.')}
});
on('lp-remove',()=>{dirty=true;draft.image=null;photo.close();updatePhoto()});
function updatePhoto(){
 draft.name=$('lp-name').value.trim();$('lp-photo').firstElementChild.setAttribute('aria-hidden','true');paint($('lp-photo').firstElementChild,draft);
 $('lp-photo').setAttribute('aria-label','View profile picture'+(draft.name&&!draft.image?' · '+initials(draft.name):''));
 text('lp-add-image',draft.image?'Change photo':'Add image');
 for(const x of $('lp-colors').children)x.setAttribute('aria-pressed',String(x.dataset.color===draft.color));
}
let editOpener;
function edit(){
 editOpener=document.activeElement?.id==='lp-photo'?'lp-photo':'lp-edit';
 draft=profile?structuredClone(profile):{color:colors[0],wallets:[],visible:{name:true,image:true}};
 page(profile?'Edit profile':'Create your profile',`<form>
 ${btn('lp-photo',avatar)}${btn('lp-add-image','Add image')}
 <small>Initials color · visible when there is no photo</small><div id="lp-colors"></div>
 <label>Name<input id="lp-name" maxlength="50" autocomplete="nickname" required></label>
 <label>Email (optional)<input type="email" id="lp-email" maxlength="200" autocomplete="email"></label>
 ${profile?'':passwords+'<label>Stellar public address (optional)<input id="lp-address" autocapitalize="off" spellcheck="false" placeholder="G…" maxlength="56" autocomplete="off"></label>'}
 ${legal}<button type="submit" class="btn primary">${profile?'Save changes':'Create profile'}</button></form>`);
 if(!profile){passwordUI();validateField('lp-address')}
 content.querySelector('form').oninput=()=>dirty=true;
 content.insertAdjacentHTML('beforeend',btn('lp-cancel','Cancel'));
 on('lp-cancel',()=>{if(canLeave(true)){dirty=false;if(conflict)lock();else if(profile)returnHome(editOpener);else{draft=null;returnHome('lp-create')}}});
 $('lp-name').value=draft.name||'';$('lp-email').value=draft.email||'';
 $('lp-photo').setAttribute('aria-label','View profile picture');
 on('lp-photo',showPhoto);on('lp-add-image',showPhoto);
 validateField('lp-name');
 $('lp-name').oninput=()=>{updatePhoto();if(!draft.name&&$('lp-name').value)fieldError('lp-name','Enter a name with at least one non-space character.')};
 colors.forEach((value,i)=>{
   const x=document.createElement('button');x.type='button';x.dataset.color=value;
   x.setAttribute('aria-label',['Mint','Blue','Violet','Peach'][i]);x.title=x.getAttribute('aria-label');x.style.setProperty('--swatch',value);
   x.onclick=()=>{dirty=true;draft.color=value;updatePhoto()};$('lp-colors').append(x);
 });
 updatePhoto();
 submit(async()=>{
   const next={...draft,name:$('lp-name').value.trim(),email:$('lp-email').value.trim()};
   if(!next.name)return fieldError('lp-name','Enter a name with at least one non-space character.');
   if(profile)return save(next,key,salt,()=>returnHome(editOpener));
   const addr=$('lp-address').value.trim();
   if(addr&&!lwChecks.address(addr))return fieldError('lp-address','Enter a valid public Stellar address starting with G.');
   if(addr)next.wallets.push(addr);
   const view=epoch,s=bytes(16),k=await derive($('lp-pass').value,s);
   if(view===epoch)await save(next,k,s);
 });
}
const issuer='GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
let staleTimer;
function publicPosition(){
 clearTimeout(staleTimer);
 const line=$('lp-hf');if(!line)return;
 const source=$('judge-status'),s=source.profileSnapshot;
 const remaining=s?.expires-Date.now();
 const valid=s?.verified&&remaining>0;
 const zone=s?.debtFree&&remaining>0?'NO DEBT':!valid?'UNKNOWN':s.hf<10000?'LIQUIDATION TERRITORY':s.hf>=s.target?'SAFE':s.hf>=s.trigger?'WATCH':'DANGER';
 line.className=zone.startsWith('LIQUIDATION')?'danger':zone.toLowerCase();
 line.textContent=zone+(valid?' · Health factor '+(s.hf/10000).toFixed(4)+' · Trigger '+s.trigger/10000+' · Target '+s.target/10000+(s.hf<s.trigger?' · Rescue is not guaranteed.':'')+(s.paused?' · Rescue paused':''):'');
 text('lp-debt',$('judge-pos').textContent);
 text('lp-time',zone==='UNKNOWN'?(s?.verified?'Stale snapshot. Refresh to check again.':source.textContent):$('last-snapshot').textContent);
 if(remaining>0)staleTimer=setTimeout(publicPosition,remaining+1);
}
const live=new MutationObserver(publicPosition);
for(const id of ['judge-status','judge-hf','judge-pos','judge-live-note','last-snapshot','judge-title'])live.observe($(id),{childList:true,subtree:true,characterData:true});
function trustline(b,net){
 const units=v=>{const [w,f='']=v.split('.');return BigInt(w)*10000000n+BigInt(f.padEnd(7,'0'))};
 const format=n=>n/10000000n+'.'+String(n%10000000n).padStart(7,'0');
 const name=net==='testnet'?'Blend USDC':'USDC · unverified issuer '+b.asset_issuer;
 const state=b.is_authorized===true?'Authorized':b.is_authorized_to_maintain_liabilities===true?'Maintain liabilities only':b.is_authorized===false?'Unauthorized':'Authorization unknown';
 if((b.selling_liabilities&&units(b.selling_liabilities)>units(b.balance))||
    (b.limit&&units(b.balance)+units(b.buying_liabilities||'0')>units(b.limit)))
  return name+' · UNKNOWN · Inconsistent trustline balances. Refresh to verify.';
 let available='unknown';
 if(b.is_authorized===true&&/^\d+(?:\.\d{1,7})?$/.test(b.selling_liabilities)){
  const diff=units(b.balance)-units(b.selling_liabilities);
  if(diff>=0n)available=diff/10000000n+'.'+String(diff%10000000n).padStart(7,'0');
 }else if(b.is_authorized===false)available='0';
 let room='unknown';
 if(b.is_authorized===false||b.limit===b.balance)room=b.limit===b.balance?'0 (full)':'0';
 else if(b.is_authorized===true&&b.limit&&b.buying_liabilities){
  const free=units(b.limit)-units(b.balance)-units(b.buying_liabilities);
  room=free>0n?format(free):'0 (full)';
 }
 return name+' · '+state+'\nTotal '+b.balance+' · Spendable '+available+
  '\nSelling liabilities '+(b.selling_liabilities??'unknown')+' · Receive capacity '+room;
}
function nativeSummary(data,x){
 const total=x.balance+' XLM total',selling=x.selling_liabilities;
 if(!selling)return total+' · Spendable unknown';
 const amount=v=>{const [whole,fraction='']=v.split('.');return BigInt(whole)*10000000n+BigInt(fraction.padEnd(7,'0'))};
 if(amount(selling)>amount(x.balance))return "XLM · UNKNOWN · Selling liabilities exceed balance.";
 const free=lwChecks.available(data,amount(x.balance),amount(selling));
 if(free===null)return total+' · Minimum and spendable unknown';
 const show=n=>n/10000000n+'.'+String(n%10000000n).padStart(7,'0');
 return total+' · Selling liabilities '+selling+'\nEstimated minimum '+show(amount(x.balance)-amount(selling)-free)+
  ' XLM · Spendable before fees '+show(free>0n?free:0n)+' XLM';
}
function watchBalance(addr,box){
 const net=window.__lwNet,out=document.createElement('output'),retry=document.createElement('button');
 retry.className='btn ghost';retry.textContent='Retry balance';retry.hidden=true;
 box.append(out,retry);
 let controller,stale,last='';
 balanceStops.add(()=>{
  const old=controller;controller=null;
  old?.abort();clearTimeout(stale);
 });
 async function refresh(){
  controller?.abort();clearTimeout(stale);
  const request=controller=new AbortController(),timer=setTimeout(()=>request.abort(),12000);
  retry.disabled=true;out.textContent='Checking Horizon…';
  try{
   if(!['testnet','mainnet'].includes(net)||net!==window.__lwNet)throw Error('Network changed. Reopen profile.');
   const url=net==='testnet'?'https://horizon-testnet.stellar.org':'https://horizon.stellar.org';
   const res=await fetch(url+'/accounts/'+addr,{cache:'no-store',signal:request.signal});
   if(res.status===404)throw Error('Account not found. Confirm the network and address. This account may be unfunded on this network.');
   if(!res.ok)throw Error('HTTP '+res.status);
   const data=await res.json();
   if(controller!==request||!out.isConnected)return;
   if(net!==window.__lwNet||!lwChecks.account(data,addr))throw Error('Unverified account response');
   const xlm=data.balances.find(x=>x.asset_type==='native');
   const lines=data.balances.filter(x=>x.asset_code==='USDC'&&(net!=='testnet'||x.asset_issuer===issuer)).map(b=>trustline(b,net));
   const others=data.balances.filter(x=>net==='testnet'&&x.asset_code==='USDC'&&x.asset_issuer!==issuer);
   last=['XLM and USDC only · Other assets and pool shares excluded',nativeSummary(data,xlm),...(lines.length?lines:[net==='testnet'?'No Blend USDC trustline':'No USDC trustline']),
    ...others.map(x=>'Other USDC (not Blend) · '+x.balance+' · issuer '+x.asset_issuer),
    'Horizon · '+net+' · '+new Date().toISOString()].join('\n');
   out.textContent=last;retry.hidden=true;
   stale=setTimeout(()=>{out.textContent='Stale · '+last;retry.hidden=false},60000);
  }catch(e){
   if(controller!==request)return;
   out.textContent='Horizon · '+net+' · UNKNOWN · '+(request.signal.aborted?'Timed out':e instanceof TypeError?'Network unavailable':e.message)+(last?'\nLast known · '+last:'');
   retry.hidden=false;
  }finally{clearTimeout(timer);if(controller===request)retry.disabled=false}
 }
 retry.onclick=refresh;out.refresh=refresh;refresh();
}
// Validate against the latest queued profile so concurrent clicks cannot
// duplicate an address or exceed the ten-wallet limit.
function watchError(p,addr){
 if(!lwChecks.address(addr))return 'Invalid public address. Use a Stellar G address.';
 if(p.wallets.includes(addr))return 'Already on your watchlist.';
 if(p.wallets.length>=10)return 'Remove a wallet before adding another.';
}
function addWatch(addr,label,done){
 return save(p=>{
  const message=watchError(p,addr);
  if(message)throw Error(message);
  return {...p,labels:{...p.labels,[addr]:label},wallets:[...p.wallets,addr]};
 },key,salt,done);
}
function wallets(preview=false,focusAddr){
 const active=lwChecks.profileWallet(),root=$('lp-wallets');
 stopBalances(true);root.replaceChildren();
 for(const link of modal.querySelectorAll('[data-testlink]'))link.hidden=window.__lwNet!=='testnet';
 if(!preview)text('lp-count',profile.wallets.length+'/10 watched · '+(10-profile.wallets.length)+' slots left');
 const list=[...new Set([active,...profile.wallets].filter(Boolean))];
 for(const [i,addr] of list.entries()){
   const box=document.createElement('div');box.className='lp-box';
   const title=document.createElement('strong');title.textContent=preview?'Wallet '+(i+1):(profile.labels?.[addr]||'Wallet '+(i+1))+' · '+(addr===active?(profile.wallets.includes(addr)?'Active · Watched':'Active wallet'):'Watch only');box.append(title);
   if(!preview||profile.visible.wallet){const label=document.createElement('small');label.textContent=addr;box.append(label)}
   if(!preview||profile.visible.balances)watchBalance(addr,box);
   if(!preview){
    const copy=document.createElement('button');copy.className='btn ghost';copy.textContent='Copy address';
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(addr);copy.textContent='Address copied'}catch{copy.textContent='Copy failed. Select address above.'}};
    box.append(copy);
    if(['mainnet','testnet'].includes(window.__lwNet)){
     const a=document.createElement('a');a.target='_blank';a.rel='noopener noreferrer';a.textContent='All assets and issuers on Stellar Expert';
     a.href='https://stellar.expert/explorer/'+(window.__lwNet==='testnet'?'testnet':'public')+'/account/'+addr;box.append(a);
    }
   }
   if(!preview&&addr===active&&!profile.wallets.includes(addr)){
    const watch=document.createElement('button');watch.className='btn ghost';watch.textContent='Watch this address';
    watch.type='button';
    watch.onclick=async()=>{
     if(watch.disabled)return;
     watch.disabled=true;
     try{
      await addWatch(addr,'',()=>wallets(false,addr));
     }catch(e){
      if(watch.isConnected){watch.disabled=false;err(failure(e))}
     }
    };
    box.append(watch);
   }
   if(!preview&&profile.wallets.includes(addr)){
    const rename=document.createElement('button');rename.className='btn ghost';rename.textContent='Edit nickname';
    rename.onclick=event=>{
     const form=document.createElement('form');
     form.innerHTML='<label>Wallet nickname<input maxlength="32" autocomplete="off"></label><button class="btn ghost" type="submit">Save nickname</button><button class="btn ghost" type="button">Cancel</button>';
     const input=form.querySelector('input');const initial=profile.labels?.[addr]||'';
     input.value=nickDrafts.get(addr)??initial;
     input.oninput=()=>{if(input.value===initial)nickDrafts.delete(addr);else nickDrafts.set(addr,input.value)};
     const finish=()=>{nickDrafts.delete(addr);form.remove();rename.hidden=false;rename.focus()};
     form.querySelector('[type=button]').onclick=finish;
     form.onsubmit=async e=>{
      e.preventDefault();if(saving)return;
      const name=input.value.trim();
      const controls=[...form.elements];controls.forEach(x=>x.disabled=true);
      try{
       await save(p=>({...p,labels:{...p.labels,[addr]:name}}),key,salt,()=>{
        title.textContent=(name||'Wallet '+(i+1))+' · '+(addr===active?'Active · Watched':'Watch only');finish();
       });
      }catch(ex){controls.forEach(x=>x.disabled=false);err(failure(ex))}
     };
     rename.hidden=true;rename.after(form);if(event)input.focus();
    };box.append(rename);if(nickDrafts.has(addr))rename.onclick();
    const x=document.createElement('button');x.className='btn ghost';x.textContent='Remove from watchlist';
    x.onclick=()=>{
     if(saving||!confirm('Remove this address from the watchlist? The wallet itself is unchanged.'))return;
     save(p=>{
      const labels={...p.labels};delete labels[addr];
      return {...p,labels,wallets:p.wallets.filter(a=>a!==addr)};
     },key,salt,()=>{nickDrafts.delete(addr);wallets();text('lp-count', $('lp-count').textContent+' · Removed from watchlist.'+(addr===active?' Wallet remains active.':''));$('lp-extra').focus()}).catch(e=>err(failure(e)));
    };box.append(x);
   }
   root.append(box);
   if(addr===focusAddr){title.tabIndex=-1;title.focus()}
 }
 if(!list.length)text('lp-wallets','No wallets added.');
}
const position='<section class="lp-box"><h3>Public demo · Testnet</h3><strong id="lp-hf"></strong><span id="lp-debt"></span><small id="lp-time"></small><a href="#/position" class="btn ghost">View position</a></section>';
let previewScroll=0,watchDraft=null;
function preview(){
 previewScroll=modal.scrollTop;
 const v=profile.visible;
 page('Public preview',`<div id="lp-preview" class="lp-box">
 ${v.image?avatar:''}<h3 id="lp-public"></h3><small>Preview only. Nothing is published.</small>
 <div id="lp-wallets" class="lp-stack"></div></div>${v.positions?position:''}${btn('lp-privacy','Edit privacy')}${btn('lp-return','Back to profile')}`);
 text('lp-public',v.name?profile.name:'Private profile');
 if(v.image)paint($('lp-preview').firstElementChild,{...profile,name:v.name?profile.name:''});
 if(v.wallet||v.balances)wallets(true);
 if(v.positions)publicPosition();
 on('lp-privacy',()=>{home();$('lp-options').querySelector('input').focus();$('lp-options').scrollIntoView({block:'center'})});
 on('lp-return',()=>{home();modal.scrollTop=previewScroll;$('lp-preview-btn').focus({preventScroll:true})});
}
function home(){
 if(!profile&&record===undefined){
  page('Storage unavailable',`<p>Browser storage is blocked. Enable site storage for LiqWard in this browser, then retry. Your saved profile cannot be checked yet.</p>${btn('lp-retry','Retry storage')}`);
  on('lp-retry',lock);return;
 }
 if(!profile){
  page('Profile',`
   <img class="lp-sign-logo" src="/icon-192.png" width="48" height="48" alt="LiqWard">
   ${btn('lp-login','Login',record===null?'':'primary')}
   ${btn('lp-create','Create Profile',record===null?'primary':'')}
   <small id="lp-choice-note" role="status">Profiles are saved in this browser only.</small>`);
  on('lp-login',()=>{
   if(record===null)return text('lp-choice-note','No profile saved here. Choose Create Profile or log in from the browser where you created it.');
   unlock();
  });
  on('lp-create',()=>{
   if(record!==null)return text('lp-choice-note','This browser already has a profile. Choose Login to sign in or reset your password.');
   edit();
  });
  return;
 }
 page('Your profile',`
 <section class="lp-box"><div class="lp-row">${btn('lp-photo',avatar)}${btn('lp-edit','Edit profile')}</div>
 <h3 id="lp-user"></h3><span id="lp-contact"></span><small>Local profile · Signed in</small></section>
 <div class="lp-row"><h3 id="lp-wallet-network">Wallets · ${window.__lwNet==='testnet'?'Testnet':window.__lwNet==='mainnet'?'Mainnet':'Offline'}</h3>${btn('lp-refresh','Refresh')}</div>
 <div id="lp-wallets" class="lp-stack"></div>
 <a href="#/docs">Account troubleshooting</a>
 <a data-testlink href="#/testlab/usdc">Compare USDC issuers</a><a data-testlink href="#/testlab/rescue">Check bounty readiness</a>
 ${btn('lp-connect',$('wallet-header-btn').textContent==='Connect Wallet'?'Connect wallet':'Wallet options')}
 <form class="lp-box"><small role="status" id="lp-count"></small><label>Nickname (optional)<input id="lp-nick" maxlength="32"></label><label>Watch a public address<input id="lp-extra" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="G…" maxlength="56" required></label>
 <button type="submit" class="btn ghost">Add wallet</button><small>Watch only. Adding an address cannot authorise transactions.</small></form>
 ${position}
 <div class="lp-box"><h3>Privacy</h3><small>Choose what appears in your preview. Email is always hidden.</small><div id="lp-options" class="lp-stack"></div>${btn('lp-preview-btn','Public preview')}</div>
 <section class="lp-box"><h3>Sign-in settings</h3>
 <small id="lp-recovery-note" role="status">${activeRecovery?'Recovery code active.':JSON.parse(record).recovery?'Recovery data damaged. Generate a replacement code.':'Set up a code now to recover a forgotten password.'}</small>
 ${btn('lp-setup','Manage recovery code')}${btn('lp-rotate','Change password')}${btn('lp-lock','Log out')}
 <small>Logging out locks this profile only. Manage your wallet separately.</small></section>
 <section class="lp-box"><small>Exports include saved watchlist addresses. An active wallet is included only if watched. This app cannot import them. Plaintext includes contact information and watched addresses.</small>
 ${btn('lp-export','Download unencrypted JSON')}</section>`);
 recovery();on('lp-rotate',rotate);on('lp-setup',setupRecovery);
 validateField('lp-extra');
 if(watchDraft){[$('lp-extra').value,$('lp-nick').value]=watchDraft;watchDraft=null}
 text('lp-user',profile.name);text('lp-contact',profile.email);
 $('lp-photo').firstElementChild.setAttribute('aria-hidden','true');paint($('lp-photo').firstElementChild,profile);
 $('lp-photo').setAttribute('aria-label','View or edit photo'+(profile.image?'':' · '+initials(profile.name)));
 on('lp-photo',()=>{edit();showPhoto()});on('lp-edit',edit);
 wallets();publicPosition();
 on('lp-refresh',()=>{$('judge-refresh').click();for(const out of $('lp-wallets').querySelectorAll('output'))out.refresh()});
 on('lp-connect',()=>{$('wallet-header-btn').click()});
 submit(async()=>{
  const a=$('lp-extra').value.trim();
  const problem=watchError(profile,a);
  if(problem)return fieldError('lp-extra',problem);
  await addWatch(a,$('lp-nick').value.trim(),()=>{
   $('lp-extra').value=$('lp-nick').value='';wallets(false,a);
  });
 });
 for(const [k,label] of Object.entries({name:'Name',image:'Photo',wallet:'Wallet addresses',balances:'Balances',positions:'Demo position'})){
  const l=document.createElement('label'),x=document.createElement('input');x.type='checkbox';x.checked=!!profile.visible[k];
  l.append(x,' '+label);$('lp-options').append(l);
  x.onchange=async()=>{
   const checked=x.checked;
   try{
    await save(p=>({...p,visible:{...p.visible,[k]:checked}}),key,salt,()=>{});
   }catch(e){x.checked=!!profile?.visible[k];err(failure(e))}
  };
 }
 on('lp-preview-btn',preview);on('lp-lock',()=>{if(canLeave())lock()});
 for(const id of ['lp-preview-btn','lp-lock','lp-rotate','lp-setup','lp-photo','lp-edit','lp-connect']){
  const action=$(id).onclick;
  $(id).onclick=async()=>{const view=epoch;if(saving)await queue;if(view===epoch&&modal.open)action()};
 }
 on('lp-export',async()=>{
  const view=epoch;while(saving)await queue;
  if(view!==epoch||!modal.open||!profile)return;
  if(confirm('Save an unencrypted file? Anyone with the file can read your profile data.'))download(JSON.stringify(profile,null,2),'liqward-profile.json');
 });
}
document.addEventListener('lw-network',()=>{
 if(!modal.open||!profile||!$('lp-wallets'))return;
 const previewing=!!$('lp-preview');
 if(!previewing)text('lp-wallet-network','Wallets · '+(window.__lwNet==='mainnet'?'Mainnet':'Testnet'));
 if(!previewing||profile.visible.wallet||profile.visible.balances)wallets(previewing);
});
$('wallet-choices').addEventListener('click',e=>{
 if(!modal.open||!e.target.closest('[data-wallet-choice]:not([data-wallet-choice=close])'))return;
 if(!canLeave()){e.preventDefault();e.stopImmediatePropagation();return}
 modal.close();
},true);
modal.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#/"]');if(!link)return;
 if(!canLeave()){e.preventDefault();e.stopImmediatePropagation();return}
 if($('lp-preview')){
  const host=document.querySelector('.page[data-page="position"]');
  if(host&&!$('lp-resume')){
   host.insertAdjacentHTML('afterbegin',btn('lp-resume','Return to profile preview'));
   on('lp-resume',()=>{markOverlay();modal.showModal();if(profile)preview();else home()});
  }
 }
 navigateFromOverlay(e,link);
});
addEventListener('hashchange',()=>{if(drawer.open)drawer.close();if(modal.open&&!pendingEdits()&&!saving)modal.close()});
new ResizeObserver(([entry])=>{
 document.documentElement.style.setProperty('--lp-height',entry.target.offsetHeight+'px');
}).observe($('lp-bar'));
sync();
document.body.classList.add('lp-ready');
})();
