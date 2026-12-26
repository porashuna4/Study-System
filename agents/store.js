/* Data of the Agents app: a local copy that always works + the private branch "agents" on GitHub that keeps phone and tablet the same.
   Everything on this device is stored under names that start with "agents_". */
const API='https://api.github.com',REPO='system-sync',BR='agents';
const EAGER=/^(agents|chat|tasks|mem|asks|run|inbox)\/|^(settings|worker)\.json$/;
const te=new TextEncoder(),td=new TextDecoder();
export const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
export const unb64=s=>{const b=atob(String(s).replace(/\s/g,'')),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
export const toB64=t=>b64(te.encode(t)),fromB64=s=>td.decode(unb64(s));
const enc=p=>p.split('/').map(encodeURIComponent).join('/');
const parse=t=>{try{return JSON.parse(t)}catch(e){return null}};
const LS={get(k){try{return localStorage.getItem('agents_'+k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem('agents_'+k):localStorage.setItem('agents_'+k,v)}catch(e){}}};
export {LS};

/* ---- encryption (PIN and connecting another device) ---- */
async function key(pass,salt,iter){const k=await crypto.subtle.importKey('raw',te.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export async function seal(text,pass,iter=310000){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(pass,salt,iter),te.encode(text)));
 const o=new Uint8Array(28+ct.length);o.set(salt);o.set(iv,16);o.set(ct,28);return b64(o).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
export async function unseal(s,pass,iter=310000){const u=unb64(s.replace(/-/g,'+').replace(/_/g,'/'));
 return td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.subarray(16,28)},await key(pass,u.subarray(0,16),iter),u.subarray(28)))}

/* ---- local database ---- */
let idb=null;
function open(){return new Promise(ok=>{let r;try{r=indexedDB.open('agents_db',1)}catch(e){return ok(null)}
 r.onupgradeneeded=()=>r.result.createObjectStore('f',{keyPath:'path'});r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)})}
/* the open app and the hidden page for background jobs are two pages on one phone: they tell each other every change */
const bc='BroadcastChannel' in globalThis?new BroadcastChannel('agents'):null;if(bc&&bc.unref)bc.unref();
const tell=(p,e)=>{if(bc)try{bc.postMessage({p,e:e&&{...e}})}catch(x){}};
const idbPut=e=>{tell(e.path,e);if(idb)try{idb.transaction('f','readwrite').objectStore('f').put(e)}catch(x){}};
const idbDel=p=>{tell(p,null);if(idb)try{idb.transaction('f','readwrite').objectStore('f').delete(p)}catch(x){}};
const idbAll=()=>new Promise(ok=>{if(!idb)return ok([]);const r=idb.transaction('f').objectStore('f').getAll();r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>ok([])});

/* ---- merging: two devices and GitHub may write the same file ---- */
export function merge(path,mine,theirs,gone){const a=parse(mine),b=parse(theirs);if(!a)return theirs;if(!b)return mine;
 if(path.startsWith('chat/')){const m=new Map();for(const x of [...(b.messages||[]),...(a.messages||[])])if(x&&x.id)m.set(x.id,x);
  const cut=Math.max(a.cleared||0,b.cleared||0);const o={v:1,messages:[...m.values()].filter(x=>x.ts>cut).sort((x,y)=>x.ts-y.ts).slice(-200)};if(cut)o.cleared=cut;return JSON.stringify(o)}
 if(path.startsWith('mem/')){const m=new Map();for(const x of [...(b.items||[]),...(a.items||[])])if(x&&x.id&&!(gone||[]).includes(x.id))m.set(x.id,x);return JSON.stringify({items:[...m.values()].sort((x,y)=>x.ts-y.ts)})}
 if(/^run\/|^worker\.json$/.test(path))return (a.ts||0)>=(b.ts||0)?mine:theirs;
 if(path.startsWith('asks/')){const w=a.state!=='open'?a:b;return JSON.stringify(w)}
 if(/^(agents|tasks)\/|^settings\.json$/.test(path)){if((a.updated||0)===(b.updated||0))return theirs;const w=(a.updated||0)>(b.updated||0)?a:b,l=w===a?b:a;
  if(path.startsWith('tasks/')&&(l.lastRun||0)>(w.lastRun||0))w.lastRun=l.lastRun;return JSON.stringify(w)}
 return mine}

export const store={
 f:new Map(),tok:'',own:'',st:'local',err:'',lastOk:0,fast:false,subs:new Set(),busy:null,timer:0,blocked:0,
 on(fn){this.subs.add(fn);return()=>this.subs.delete(fn)},
 emit(p){for(const s of this.subs)try{s(p||'')}catch(e){console.error(e)}},
 async init(){idb=await open();for(const e of await idbAll())this.f.set(e.path,e)},
 async wipe(){this.f.clear();this.tok='';this.own='';if(idb){idb.close();idb=null}await new Promise(ok=>{const r=indexedDB.deleteDatabase('agents_db');r.onsuccess=r.onerror=r.onblocked=ok});
  try{Object.keys(localStorage).filter(k=>k.startsWith('agents_')).forEach(k=>localStorage.removeItem(k))}catch(e){}},
 list(pre){return [...this.f.values()].filter(e=>!e.del&&e.path.startsWith(pre)).map(e=>e.path).sort()},
 json(p){const e=this.f.get(p);return e&&!e.del&&e.b64!=null?parse(fromB64(e.b64)):null},
 all(pre){return this.list(pre).map(p=>this.json(p)).filter(Boolean)},
 info(p){const e=this.f.get(p);return e&&!e.del?{size:e.size||(e.b64?Math.round(e.b64.length*.75):0),dirty:!!e.dirty,ts:e.ts||0}:null},
 set(p,b,o={}){const e=this.f.get(p)||{path:p};if(o.local)e.local=true;if(e.del)e.b64=null;Object.assign(e,{b64:b,dirty:true,del:false,ts:Date.now(),size:Math.round(b.length*.75),ver:(e.ver||0)+1});if(o.gone)e.gone=[...(e.gone||[]),...o.gone].slice(-300);
  this.f.set(p,e);idbPut(e);this.emit(p);this.soon();return p},
 put(p,obj,o){return this.set(p,toB64(JSON.stringify(obj)),o)},
 del(p){const e=this.f.get(p);if(!e)return;if(!e.sha){this.f.delete(p);idbDel(p)}else{e.del=true;e.dirty=true;e.ver=(e.ver||0)+1;e.b64=null;idbPut(e)}this.emit(p);this.soon()},
 async bytes(p){const e=this.f.get(p);if(!e||e.del)throw new Error('This file does not exist.');if(e.b64==null){if(!this.tok)throw new Error('This file is on GitHub. Connect first.');
   const j=await this.gh('/git/blobs/'+e.sha);e.b64=j.content.replace(/\s/g,'');idbPut(e)}return unb64(e.b64)},
 async text(p){return td.decode(await this.bytes(p))},
 /* chat helpers */
 chat(id){return (this.json('chat/'+id+'.json')||{}).messages||[]},
 say(id,msg){const p='chat/'+id+'.json',c=this.json(p)||{v:1,messages:[]};c.messages=[...(c.messages||[]).filter(x=>x.id!==msg.id),msg].sort((a,b)=>a.ts-b.ts).slice(-200);this.put(p,c)},
 /* GitHub */
 async raw(url,o={}){if(!this.tok)throw Object.assign(new Error('Not connected.'),{code:0});
  const c=new AbortController(),t=setTimeout(()=>c.abort(),30000);let r;
  try{r=await fetch(url,{...o,signal:c.signal,credentials:'omit',cache:o.method?'no-store':'no-cache',headers:{Authorization:'Bearer '+this.tok,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}})}
  catch(e){throw Object.assign(new Error('No internet right now. Everything is kept on this device and sent later.'),{code:0})}finally{clearTimeout(t)}
  if(r.ok)return r.status===204?null:r.json();let m='';try{m=(await r.json()).message||''}catch(e){}
  if(r.status===401)m='GitHub does not accept this token any more. Connect again.';
  else if((r.status===403||r.status===429)&&(/rate limit/i.test(m)||r.headers.get('x-ratelimit-remaining')==='0')){this.blocked=Date.now()+Math.min(9e5,Math.max(6e4,(+r.headers.get('retry-after')||0)*1000));m='GitHub asks for a short break. It goes on by itself.'}
  else if(r.status===403)m='This token may not write here. It needs "Contents: Read and write" for system-sync.';
  throw Object.assign(new Error(m||'GitHub answered '+r.status),{code:r.status})},
 gh(path,o){return this.raw(API+'/repos/'+this.own+'/'+REPO+path,o)},
 async check(tok){tok=String(tok||'').trim();if(!/^(github_pat_|ghp_)[A-Za-z0-9_]{16,}$/.test(tok))throw new Error('That does not look like a GitHub token. It starts with github_pat_');
  const o=[this.tok,this.own];this.tok=tok;try{const u=await this.raw(API+'/user');this.own=u.login;let r;
   try{r=await this.gh('')}catch(e){throw e.code===404?new Error('This token cannot open '+u.login+'/system-sync. Choose that repository when you make the token.'):e}
   if(!r.private)throw new Error('system-sync is public. It must be private before Agents may use it.');if(r.permissions&&r.permissions.push===false)throw new Error('This token can only read. It needs "Contents: Read and write".');return {tok,own:u.login}}
  catch(e){if(e.code===401)e.message='GitHub says this token is not valid. Maybe a letter is missing.';throw e}finally{[this.tok,this.own]=o}},
 use(tok,own){this.tok=tok;this.own=own;this.st=tok?'wait':'local';this.err='';this.soon(50)},
 soon(ms=700){clearTimeout(this.timer);if(!this.tok||this.off)return;this.timer=setTimeout(()=>this.sync(),ms)},
 async sync(){if(!this.tok)return;if(this.busy)return this.busy;if(Date.now()<this.blocked)return this.soon(this.blocked-Date.now()+500);
  this.busy=(async()=>{try{await this.push();await this.pull();this.st='ok';this.err='';this.lastOk=Date.now()}
   catch(e){this.st=e.code===0?'offline':'error';this.err=e.message;if(e.code===404)this.err='The agents branch is not on GitHub yet.'}})();
  await this.busy;this.busy=null;this.emit('');clearTimeout(this.timer);
  if(this.always||typeof document==='undefined'||document.visibilityState==='visible'){const d=[...this.f.values()].some(e=>e.dirty&&!e.local);this.soon(this.st==='ok'?(d?300:this.fast?4000:20000):15000)}},
 async push(){const rank=p=>p.startsWith('inbox/')?2:p.startsWith('files/')?0:1;
  for(const e of [...this.f.values()].filter(e=>e.dirty&&!e.local).sort((a,b)=>rank(a.path)-rank(b.path)||a.path.localeCompare(b.path)))await this.pushOne(e)},
 async pushOne(e){const url='/contents/'+enc(e.path);
  for(let i=0;i<5;i++){const ver=e.ver,body={message:(e.del?'remove ':'save ')+e.path.split('/')[0],branch:BR};if(e.sha)body.sha=e.sha;if(!e.del)body.content=e.b64;
   try{const r=await this.gh(url,{method:e.del?'DELETE':'PUT',body:JSON.stringify(body)});e.pushed=Date.now();
    if(e.del){if(e.ver===ver){e.tomb=Date.now();this.f.delete(e.path);idbDel(e.path);this.tombs.set(e.path,Date.now())}else e.sha=null;return}
    e.sha=r.content.sha;if(e.ver===ver)e.dirty=false;
    if(e.path.startsWith('inbox/')&&!this.always){this.f.delete(e.path);idbDel(e.path);this.tombs.set(e.path,Date.now()+3e8)}else idbPut(e);if(e.ver===ver)return}
   catch(x){if(x.code===404&&e.del){this.f.delete(e.path);idbDel(e.path);return}
    if(x.code!==409&&x.code!==422)throw x;
    let cur=null;try{cur=await this.gh(url+'?ref='+BR+'&t='+Date.now())}catch(y){if(y.code!==404)throw y}
    if(!cur){e.sha=null;if(e.del){this.f.delete(e.path);idbDel(e.path);return}}
    else{e.sha=cur.sha;if(!e.del&&cur.content){const m=merge(e.path,fromB64(e.b64),fromB64(cur.content),e.gone);if(EAGER.test(e.path)){e.b64=toB64(m);this.emit(e.path)}}}
    await new Promise(z=>setTimeout(z,150+Math.random()*400*i))}}
  throw new Error('Two devices are saving at the same time. It tries again by itself.')},
 tombs:new Map(),
 async pull(){const t=await this.gh('/git/trees/'+BR+'?recursive=1'),seen=new Set(),now=Date.now();const todo=[];
  for(const x of t.tree||[]){if(x.type!=='blob')continue;const p=x.path;if(!EAGER.test(p)&&!p.startsWith('files/'))continue;seen.add(p);
   if((this.tombs.get(p)||0)>now-30000)continue;const e=this.f.get(p);if(e&&(e.dirty||e.sha===x.sha))continue;if(e&&e.pushed>now-8000)continue;
   if(p.startsWith('files/')){const n={path:p,sha:x.sha,size:x.size,b64:null,ts:e?e.ts:now,ver:(e&&e.ver||0)+1};this.f.set(p,n);idbPut(n);this.emit(p)}else todo.push([p,x.sha])}
  for(let i=0;i<todo.length;i+=6)await Promise.all(todo.slice(i,i+6).map(async([p,sha])=>{const j=await this.gh('/git/blobs/'+sha),theirs=fromB64(j.content);const e=this.f.get(p)||{path:p,ver:0};if(e.dirty)return;
   let out=theirs;if(e.b64!=null&&/^(chat|agents|tasks)\/|^settings\.json$|^asks\//.test(p))out=merge(p,fromB64(e.b64),theirs,e.gone);
   const nw=/^(agents|tasks)\/|^settings\.json$/.test(p)&&out!==theirs&&(parse(out)||{}).updated>((parse(theirs)||{}).updated||0);
   Object.assign(e,{sha,b64:toB64(out),ts:now,dirty:nw,del:false,ver:e.ver+1});this.f.set(p,e);idbPut(e);this.emit(p)}));
  for(const [p,e] of [...this.f])if(e.sha&&!e.dirty&&!seen.has(p)&&!(e.pushed>now-30000)&&!t.truncated){this.f.delete(p);idbDel(p);this.emit(p)}}
};
if(bc)bc.onmessage=({data})=>{const {p,e}=data||{};if(!p)return;const m=store.f.get(p);
 if(!e){if(m){store.f.delete(p);store.emit(p)}return}
 if(!m||m.b64==null||e.b64==null||m.b64===e.b64||e.del||m.del){store.f.set(p,{...e,ver:Math.max(e.ver||0,m&&m.ver||0)});return store.emit(p)}
 const c=EAGER.test(p)&&!p.startsWith('inbox/')?toB64(merge(p,fromB64(m.b64),fromB64(e.b64),[...(m.gone||[]),...(e.gone||[])])):e.b64;store.f.set(p,{...e,b64:c,dirty:e.dirty||m.dirty||c!==e.b64,ver:Math.max(e.ver||0,m.ver||0)+1});store.emit(p)};
if(typeof document!=='undefined'){document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')store.soon(100);else if(!store.always)clearTimeout(store.timer),store.tok&&[...store.f.values()].some(e=>e.dirty&&!e.local)&&store.sync()});addEventListener('online',()=>store.soon(100))}
