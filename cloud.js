// 로그인과 클라우드 저장. index.html은 claude.use('db'|'user'|'downloads')만 부르고, 실제 저장은 여기서 Supabase로 연결해요.
{
const cfg=window.APP_CONFIG||{},on=!!(cfg.url&&cfg.anonKey&&window.supabase);
const sb=on?window.supabase.createClient(cfg.url,cfg.anonKey,{auth:{flowType:'implicit'}}):null;
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v),merge=(a,b)=>{if(!obj(b))return b;const r=obj(a)?{...a}:{};for(const k in b)r[k]=merge(r[k],b[k]);return r};
const fail=e=>{throw{code:'unavailable',message:e?.message||'network'}};
let user=null,recover=false;
if(sb)sb.auth.onAuthStateChange(ev=>{if(ev==='PASSWORD_RECOVERY'){recover=true;setTimeout(()=>open('new'),0)}});
const ready=sb?sb.auth.getSession().then(async({data})=>{user=data?.session?.user||null;if(user)await adopt()}).catch(()=>{}):Promise.resolve();
// 로그인 전에 이 기기에 적은 기록은 계정이 비어 있을 때만 옮겨요.
async function adopt(){const mine=ls.get('plan27-all');if(!mine||!Object.keys(mine).length)return;
 const {count,error}=await sb.from('planner_docs').select('id',{count:'exact',head:true}).eq('user_id',user.id);
 if(!error&&count===0){const k='plan27-'+user.id+'-pend';ls.set(k,merge(mine,ls.get(k)||{}));if(ls.get(k))ls.del('plan27-all')}}
const snap=(rows,cached)=>{const docs=Object.keys(rows).sort().map(id=>({id,exists:true,data:()=>rows[id],metadata:{fromCache:cached}}));return{docs,size:docs.length,empty:!docs.length,metadata:{fromCache:cached,hasPendingWrites:false}}};
function store(){
 const uid=user.id,ck='plan27-'+uid+'-cache';let rows=ls.get(ck)||{},subs=[],gen=0;
 const isP=k=>k.startsWith('img_'),light=()=>ls.set(ck,Object.fromEntries(Object.entries(rows).filter(([k])=>!isP(k)))),T=()=>sb.from('planner_docs');
 const emit=c=>subs.forEach(f=>f(snap(rows,c)));
 // 사진은 데이터를 아끼려고 앱을 열 때 한 번만 받아요
 async function pull(){const g=gen,out={};for(let a=0;;a+=1000){const{data,error}=await T().select('id,data').eq('user_id',uid).not('id','like','img%').order('id').range(a,a+999);if(error)return false;for(const r of data)out[r.id]=r.data;if(data.length<1000)break}
  const{data:l,error:e}=await T().select('id').eq('user_id',uid).like('id','img%');if(e)return false;const need=[];for(const{id}of l)rows[id]?out[id]=rows[id]:need.push(id);
  for(let i=0;i<need.length;i+=5){const{data,error}=await T().select('id,data').eq('user_id',uid).in('id',need.slice(i,i+5));if(error)return false;for(const r of data)out[r.id]=r.data}
  if(g!==gen)return pull();rows=out;light();emit(false);return true}
 const read=async id=>{const{data,error}=await sb.from('planner_docs').select('data').eq('user_id',uid).eq('id',id).maybeSingle();if(error)fail(error);return data?.data};
 const write=async(id,data)=>{const{error}=await sb.from('planner_docs').upsert({user_id:uid,id,data,updated_at:new Date().toISOString()});if(error)fail(error);gen++;rows={...rows,[id]:data};light()};
 const again=()=>{if(!document.hidden)pull().catch(()=>{})};
 return{collection:()=>({
  onSnapshot(f){subs.push(f);if(Object.keys(rows).length)setTimeout(()=>f(snap(rows,true)),0);pull().catch(()=>{});setInterval(again,30000);addEventListener('online',again);document.addEventListener('visibilitychange',again);return()=>{subs=subs.filter(x=>x!==f)}},
  doc:id=>({get:async()=>({exists:!!(await read(id))}),set:d=>write(id,d),update:async d=>write(id,merge(await read(id)||{},d))})})}}
let db;
window.claude={use:async n=>{await ready;
 if(n==='db')return user?(db||=store()):null;
 if(n==='user')return user?{id:async()=>user.id,can:async()=>true}:null;
 if(n==='downloads')return{save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}};
 return null}};
// 계정 창
const d=document.createElement('dialog');document.body.append(d);const q=s=>d.querySelector(s);
const err=e=>({invalid_credentials:'이메일이나 비밀번호가 맞지 않아요.',email_not_confirmed:'메일함에서 확인 링크를 먼저 눌러 주세요.',weak_password:'비밀번호를 8자 이상으로 더 어렵게 정해 주세요.',user_already_exists:'이미 가입한 이메일이에요. 로그인해 주세요.',over_email_send_rate_limit:'메일을 너무 자주 보냈어요. 잠시 뒤에 다시 해 주세요.'}[e?.code]||'잠시 문제가 생겼어요. 인터넷 연결을 확인하고 다시 해 주세요.');
function open(kind){
 const pw=(l,a)=>`<label for="pw">${l}</label><input type="password" id="pw" minlength="8" autocomplete="${a}" required>`,em='<label for="em">이메일</label><input type="email" id="em" autocomplete="email" required>';
 const F={in:['로그인',em+pw('비밀번호','current-password'),'로그인'],up:['회원가입',em+pw('비밀번호 (8자 이상)','new-password')+'<p><a href="privacy.html" target="_blank">개인정보 처리방침</a>을 확인했고 동의해요.</p>','동의하고 가입하기'],re:['비밀번호 찾기',em,'재설정 메일 받기'],new:['새 비밀번호',pw('새 비밀번호 (8자 이상)','new-password'),'바꾸기'],me:['내 계정','<p id="who"></p>','로그아웃'],del:['계정을 삭제할까요?','<p>계정과 모든 계획, 회고, 일기가 지워지고 되돌릴 수 없어요. 필요하면 설정에서 먼저 백업해 주세요.</p>','영구 삭제하기']}[kind];
 const L={in:[['up','회원가입'],['re','비밀번호 찾기']],up:[['in','이미 계정이 있어요']],re:[['in','로그인으로']],me:[['del','계정 삭제']],new:[],del:[['me','취소']]}[kind];
 d.innerHTML=`<form><h2>${F[0]}</h2>${F[1]}<p id="ms" role="status"></p><div class="acts"><button class="btn dark">${F[2]}</button>${L.map(([k,l])=>`<button type="button" class="btn" data-o="${k}">${l}</button>`).join('')}<button type="button" class="btn" data-o="">닫기</button></div></form>`;
 if(q('#who'))q('#who').textContent=user?.email||'';
 d.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>b.dataset.o?open(b.dataset.o):d.close());
 q('form').onsubmit=async e=>{e.preventDefault();const b=q('.dark'),ms=t=>{if(q('#ms'))q('#ms').textContent=t},email=q('#em')?.value.trim(),password=q('#pw')?.value,back=location.origin+location.pathname;b.disabled=true;ms('');
  const done=()=>{history.replaceState(null,'',location.pathname);location.reload()};
  try{let r;
   if(kind==='in'){r=await sb.auth.signInWithPassword({email,password});if(!r.error)return done()}
   if(kind==='up'){r=await sb.auth.signUp({email,password,options:{emailRedirectTo:back}});if(!r.error){if(r.data.session)return done();ms('메일을 보냈어요. 메일 안의 링크를 누르면 가입이 끝나요.')}}
   if(kind==='re'){r=await sb.auth.resetPasswordForEmail(email,{redirectTo:back});if(!r.error)ms('메일을 보냈어요. 링크를 누르고 새 비밀번호를 정해 주세요.')}
   if(kind==='new'){r=await sb.auth.updateUser({password});if(!r.error)return done()}
   if(kind==='me'||kind==='del'){const id=user.id,k='plan27-'+id;if(kind==='me'&&Object.keys(ls.get(k+'-pend')||{}).length){ms('아직 저장 중인 기록이 있어요. 인터넷에 연결하고 잠시 뒤에 다시 눌러 주세요.');b.disabled=false;return}
    if(kind==='del')r=await sb.rpc('delete_my_account');if(!r?.error){await sb.auth.signOut({scope:'local'});ls.del(k+'-cache');ls.del(k+'-pend');ls.del('plan27-next');return done()}}
   if(r?.error)ms(err(r.error))}catch(x){ms(err(x))}b.disabled=false};
 if(!d.open)d.showModal()}
if(on)window.openAccount=()=>open(user?'me':'in');
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
