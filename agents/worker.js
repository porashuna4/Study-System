/* Hidden page in the phone app: does background jobs and scheduled tasks while the app is closed. */
import {store,LS} from './store.js';
import {workAll,tellPhone} from './jobs.js';
import {native,nonce,ready} from './native.js';
import {uid} from './core.js';
if(window.top!==window){document.documentElement.textContent='';throw new Error('framed')}
const say=(f,...a)=>{const N=native();if(N&&N[f])try{return N[f](nonce(),...a)}catch(e){console.log(f,e)}};
function take(){let l=[];try{l=JSON.parse(say('takeJobs')||'[]')}catch(e){}
 for(const j of l){if(j.type==='log'){for(const m of j.messages||[])store.say(j.agentId,m)}else if(j.type==='answer'){const p='asks/'+j.askId+'.json',q=store.json(p);if(q&&q.state==='open')store.put(p,{...q,state:j.allow?'allowed':'denied',updated:Date.now()})}else if(j.type)store.put('inbox/'+Date.now()+'-'+uid().slice(0,8)+'.json',{ts:Date.now(),...j},{local:true})}return l.length}
/* never two of these pages at once: a message must not go out twice */
const alone=f=>navigator.locks?navigator.locks.request('agents-worker',{ifAvailable:true},l=>l?f():say('workerDone')):f();
alone(async()=>{if(!await ready(15000))return;store.always=true;await store.init();let o=null;try{const a=JSON.parse(LS.get('auth')||'null');if(a&&a.p)o=JSON.parse(a.p)}catch(e){}if(!o)try{const j=JSON.parse(say('getAuth')||'null');if(j)o={t:j.token,o:j.owner}}catch(e){}
 if(o){store.off=true;store.use(o.t,o.o);store.off=false;await Promise.race([store.sync(),new Promise(z=>setTimeout(z,20000))])}
 store.fast=true;addEventListener('agents-job',()=>{take()});
 const out={note:(k,t,x,id,why)=>say('notify',JSON.stringify({kind:k,title:t,text:String(x).slice(0,900),cut:String(x).length>900,why:why||'',ask:id||''})),result:(m,n,t)=>say('result',JSON.stringify({msgId:m,name:n,text:t})),busy:t=>say('busy',String(t).slice(0,120))};
 do{take();await workAll(store,out);if(store.tok){store.put('worker.json',{ts:Date.now(),name:'Android phone'});for(let i=0;i<4&&[...store.f.values()].some(e=>e.dirty&&!e.local);i++)await Promise.race([store.sync(),new Promise(z=>setTimeout(z,20000))])}}while(take()||store.all('inbox/').some(c=>!(c.after>Date.now())));
 tellPhone(store);store.off=true;clearTimeout(store.timer);await new Promise(z=>setTimeout(z,600));say('workerDone')}).catch(e=>{console.log('worker',e);say('workerDone')});
