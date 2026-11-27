(function(){
 'use strict';
 var $=function(i){return document.getElementById(i)};
 var key=null,pid=null,uname='',items=[],cat='All',editId=null,idle=null,fails=0,until=0,mode='login';
 var enc=new TextEncoder(),dec=new TextDecoder();
 var ICON={'Password':'key','Card':'credit_card','Note':'description','ID / Document':'badge','Other':'inventory_2'};

 function rd(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
 function wr(k,v){localStorage.setItem(k,JSON.stringify(v))}
 function ik(){return 'vaultx.items.'+pid}
 function rid(){return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)),function(b){return ('0'+b.toString(16)).slice(-2)}).join('')}
 function b64(a){var s='';new Uint8Array(a).forEach(function(c){s+=String.fromCharCode(c)});return btoa(s)}
 function ub(s){return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0)})}

 async function derive(pin,salt){
   var m=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveKey']);
   return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:250000,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }

 async function seal(o,k){
   var iv=crypto.getRandomValues(new Uint8Array(12));
   var ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},k||key,enc.encode(JSON.stringify(o)));
   return{iv:b64(iv),ct:b64(ct)};
 }

 async function open(k,r){
   return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub(r.iv)},k,ub(r.ct))));
 }

 function mk(el){
   el.innerHTML='';
   for(var i=0;i<6;i++){
     var x=document.createElement('input');
     x.type='password';
     x.inputMode='numeric';
     x.maxLength=1;
     x.autocomplete='off';
     x.oninput=function(){this.value=this.value.replace(/\D/g,'');if(this.value&&this.nextSibling)this.nextSibling.focus();chk()};
     x.onkeydown=function(e){if(e.key==='Backspace'&&!this.value&&this.previousSibling)this.previousSibling.focus();if(e.key==='Enter')go()};
     el.appendChild(x);
   }
 }

 function val(el){return Array.prototype.map.call(el.children,function(c){return c.value}).join('')}
 function clr(el){Array.prototype.forEach.call(el.children,function(c){c.value=''})}
 function chk(){var a=val($('p1'));$('aB').disabled=mode==='reg'?(a.length<4||val($('p2')).length<4):a.length<4}
 function msg(t,ok){$('am').textContent=t;$('am').className='msg'+(ok?' ok':'')}

 function setMode(m){
   var has=rd('vaultx.profiles',[]).length>0;if(!has)m='reg';mode=m;
   $('p2').classList.toggle('hidden',m!=='reg');
   $('nm').classList.toggle('hidden',m!=='reg');
   $('rst').classList.toggle('hidden',m!=='login');
   $('sw').classList.toggle('hidden',!has);
   $('sw').textContent=m==='reg'?'Already have a vault? Unlock':'New here? Create a vault';
   if(m==='reg'){
     $('aT').textContent='Create your vault';
     $('aS').textContent='Choose a 4-6 digit PIN and confirm it. Each PIN opens its own private vault.';
     $('aB').querySelector('.btn-label').textContent='Create vault';
   } else {
     $('aT').textContent='Welcome back';
     $('aS').textContent='Enter your PIN to unlock your vault.';
     $('aB').querySelector('.btn-label').textContent='Unlock';
   }
   clr($('p1'));clr($('p2'));$('nm').value='';msg('');chk();$('p1').firstChild.focus();
 }

 async function go(){
  if($('aB').disabled)return;var p=val($('p1')),ps=rd('vaultx.profiles',[]),i;
  try{
   if(mode==='reg'){
    if(p!==val($('p2'))){msg('PINs don\'t match.');return}
    $('aB').disabled=true;msg('Please wait...',true);
    for(i=0;i<ps.length;i++){try{await open(await derive(p,ub(ps[i].salt)),ps[i].check);msg('This PIN is already in use. Choose a different one.');chk();return}catch(e){}}
    var salt=crypto.getRandomValues(new Uint8Array(16)),k=await derive(p,salt),nm=$('nm').value.trim().slice(0,30);
    var pr={id:rid(),salt:b64(salt),check:await seal({ok:1,name:nm},k),created:Date.now()};
    ps.push(pr);wr('vaultx.profiles',ps);wr('vaultx.items.'+pr.id,[]);key=k;pid=pr.id;uname=nm;await enter();
   }else{
    if(Date.now()<until){msg('Too many attempts. Wait '+Math.ceil((until-Date.now())/1000)+'s.');return}
    $('aB').disabled=true;msg('Unlocking...',true);
    for(i=0;i<ps.length;i++){try{var k2=await derive(p,ub(ps[i].salt));var r=await open(k2,ps[i].check);key=k2;pid=ps[i].id;uname=r.name||'';fails=0;await enter();return}catch(e){}}
    fails++;if(fails>=5){until=Date.now()+30000;fails=0;msg('Too many wrong PINs. Locked for 30s.')}else msg('Wrong PIN. '+(5-fails)+' tries left.');
    clr($('p1'));$('p1').firstChild.focus();chk();
   }
  }catch(e){msg('Something went wrong. Please try again.');chk()}
 }

 async function load(){
  var arr=rd(ik(),[]),out=[];
  for(var i=0;i<arr.length;i++){try{var o=await open(key,arr[i].p);o._id=arr[i].id;out.push(o)}catch(e){}}
  out.sort(function(a,b){return (b.t||0)-(a.t||0)});
  items=out;
 }

 async function enter(){await load();$('auth').classList.add('hidden');$('vault').classList.remove('hidden');clr($('p1'));clr($('p2'));bump();render()}
 function lockNow(){key=null;pid=null;items=[];clearTimeout(idle);$('vault').classList.add('hidden');$('ov').classList.add('hidden');$('auth').classList.remove('hidden');$('q').value='';setMode('login')}
 function bump(){clearTimeout(idle);if(key)idle=setTimeout(lockNow,120000)}
 ['click','keydown','touchstart'].forEach(function(e){document.addEventListener(e,bump,{passive:true})});

 function esc(s){var d=document.createElement('div');d.textContent=s==null?'':s;return d.innerHTML}

 function render(){
  var cats=['All'];items.forEach(function(i){if(cats.indexOf(i.c)<0)cats.push(i.c)});if(cats.indexOf(cat)<0)cat='All';
  $('tabs').innerHTML=cats.map(function(c){return '<button class="tab'+(c===cat?' on':'')+'" data-c="'+esc(c)+'">'+esc(c)+'</button>'}).join('');
  var q=$('q').value.toLowerCase();
  var l=items.filter(function(i){return (cat==='All'||i.c===cat)&&(!q||(i.n+' '+i.u+' '+i.x).toLowerCase().indexOf(q)>=0)});
  $('stat').textContent=(uname?'Hi, '+uname+' • ':'')+items.length+' item'+(items.length===1?'':'s')+' • auto-locks after 2 min idle';
  
  $('list').innerHTML=l.length?l.map(function(i){
   var iconName=ICON[i.c]||'inventory_2';
   var updatedDateStr = i.updatedAt ? new Date(i.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
   return '<div class="it" data-id="'+i._id+'">'+
    '<div class="it-header">'+
     '<h3 class="it-title"><span class="material-symbols-outlined it-icon">'+iconName+'</span>'+esc(i.n)+'</h3>'+
     '<span class="tag">'+esc(i.c)+'</span>'+
    '</div>'+
    (i.u?'<div class="row"><b>'+esc(i.u)+'</b><button class="ib" data-a="cu"><span class="material-symbols-outlined" style="font-size:16px">content_copy</span> Copy</button></div>':'')+
    (i.s?'<div class="row"><b data-s="1">••••••••</b><button class="ib" data-a="sh"><span class="material-symbols-outlined" style="font-size:16px">visibility</span> Show</button><button class="ib" data-a="cs"><span class="material-symbols-outlined" style="font-size:16px">content_copy</span> Copy</button></div>':'')+
    (i.x?'<div class="row"><b style="font-family:inherit;white-space:pre-wrap">'+esc(i.x)+'</b></div>':'')+
    (updatedDateStr ? '<div style="font-size:11px;color:var(--g-on-surface-variant);margin-top:10px;">Last updated: '+updatedDateStr+'</div>' : '')+
    '<div class="acts"><button class="g-btn-outlined sm" data-a="ed">Edit</button><button class="g-btn-outlined sm" data-a="de">Delete</button></div></div>';
  }).join(''):'<div class="empty">'+(items.length?'No matches found.':'Your vault is empty.<br>Tap + to add your first item.')+'</div>';
 }

 $('tabs').onclick=function(e){if(e.target.dataset.c){cat=e.target.dataset.c;render()}};
 $('q').oninput=render;

 function find(id){return items.filter(function(i){return i._id===id})[0]}
 function copy(t,b){
  var o=b.innerHTML;
  try{
   navigator.clipboard.writeText(t);
   b.innerHTML='<span class="material-symbols-outlined" style="font-size:16px">check</span> Copied';
   setTimeout(function(){b.innerHTML=o},1200);
   setTimeout(function(){try{navigator.clipboard.writeText('')}catch(e){}},30000);
  }catch(e){b.textContent='Blocked'}
 }

 $('list').onclick=async function(e){
  var b=e.target.closest('button');if(!b)return;
  var a=b.dataset.a;if(!a)return;
  var card=b.closest('.it'),id=card.dataset.id,it=find(id);
  if(a==='sh'){
   var sec=card.querySelector('[data-s]');
   var vis=sec.textContent!=='••••••••';
   sec.textContent=vis?'••••••••':it.s;
   b.innerHTML='<span class="material-symbols-outlined" style="font-size:16px">'+(vis?'visibility':'visibility_off')+'</span> '+(vis?'Show':'Hide');
  }
  if(a==='cu')copy(it.u,b);
  if(a==='cs')copy(it.s,b);
  if(a==='ed')openM(it);
  if(a==='de'&&confirm('Delete '+it.n+'? This can\'t be undone.')){
   wr(ik(),rd(ik(),[]).filter(function(x){return x.id!==id}));
   await load();
   render();
  }
 };

 function openM(it){
  editId=it?it._id:null;
  $('mT').textContent=it?'Edit item':'New item';
  $('fT').value=it?it.n:'';
  $('fC').value=it?it.c:'Password';
  $('fU').value=it?it.u:'';
  $('fS').value=it?it.s:'';
  $('fN').value=it?it.x:'';
  $('mm').textContent='';
  $('ov').classList.remove('hidden');
  $('fT').focus();
 }

 $('add').onclick=function(){openM(null)};
 $('mX').onclick=function(){$('ov').classList.add('hidden')};
 $('mC').onclick=function(){$('ov').classList.add('hidden')};

 $('mS').onclick=async function(){
  var n=$('fT').value.trim();
  if(!n){$('mm').textContent='Please add a title.';return}
  try{
   var existingItem = editId ? items.find(function(x){return x._id===editId}) : null;
   var p=await seal({
     n:n,
     c:$('fC').value,
     u:$('fU').value,
     s:$('fS').value,
     x:$('fN').value,
     t: existingItem ? (existingItem.t || Date.now()) : Date.now(),
     updatedAt: Date.now()
   },key);
   var arr=rd(ik(),[]);
   if(editId)arr=arr.map(function(x){return x.id===editId?{id:editId,p:p}:x});
   else arr.push({id:rid(),p:p});
   wr(ik(),arr);await load();render();$('ov').classList.add('hidden');
  }catch(e){$('mm').textContent='Save failed. Storage may be full or blocked.'}
 };

 $('lock').onclick=lockNow;
 $('aB').onclick=go;
 $('sw').onclick=function(){setMode(mode==='reg'?'login':'reg')};

 // Reset/Erase option disabled and non-functional
 $('rst').onclick=function(e){
  e.preventDefault();
  msg('This option has been disabled.');
 };

 $('bk').onclick=function(){
  var pr=rd('vaultx.profiles',[]).filter(function(x){return x.id===pid})[0];
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'VaultX',v:1,profile:pr,items:rd(ik(),[])})],{type:'application/json'}));
  a.download='vaultx-backup-'+new Date().toISOString().slice(0,10)+'.json';
  a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href)},1000);
 };

 $('im').onclick=function(){$('imp').click()};
 $('imp').onchange=function(){
  var f=this.files[0];this.value='';if(!f)return;
  var r=new FileReader();
  r.onload=function(){
   try{
    var d=JSON.parse(r.result);
    if(d.app!=='VaultX'||!d.profile||!d.items)throw 0;
    var ps=rd('vaultx.profiles',[]);
    if(ps.some(function(x){return x.salt===d.profile.salt})){msg('This backup is already on this device.');return}
    d.profile.id=rid();ps.push(d.profile);
    wr('vaultx.profiles',ps);
    wr('vaultx.items.'+d.profile.id,d.items);
    setMode('login');
    msg('Backup restored. Unlock with its PIN.',true);
   }catch(e){msg('Invalid backup file.')}
  };
  r.readAsText(f);
 };

 mk($('p1'));
 mk($('p2'));

 if(!window.crypto||!crypto.subtle){
  $('aT').textContent='Unsupported browser';
  $('aS').textContent='Open this app in a modern browser (Chrome, Edge, Safari, Firefox).';
  $('aB').classList.add('hidden');
 }else setMode('login');
})();
