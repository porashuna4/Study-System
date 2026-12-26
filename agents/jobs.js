/* Jobs: what an agent may use on this device, and the engine for background jobs and scheduled tasks. Used by the app and by the hidden page of the phone. */
import {runAgent,uid,dhaka} from './core.js';
import {LS,b64} from './store.js';
import {readOffice} from './office.js';
import {native,info,phoneCall} from './native.js';

export const cleanName=n=>String(n||'file').split(/[\\/]/).pop().replace(/[^\p{L}\p{M}\p{N} ._()-]/gu,'_').replace(/^\.+/,'').trim().slice(0,90)||'file';
export const set0={privateWords:[],stopAll:false,updated:0};
export const settingsOf=s=>({...set0,...(s.json('settings.json')||{})});
export const agentsOf=s=>s.all('agents/').filter(a=>a&&a.id&&!a.deleted).sort((a,b)=>(a.created||0)-(b.created||0));
export const tasksOf=s=>s.all('tasks/').filter(t=>t&&t.id&&!t.deleted);
export function runJs(code){return new Promise(ok=>{const f=document.createElement('iframe'),id=uid();f.setAttribute('sandbox','allow-scripts');f.src='./box.html';f.className='hid';f.setAttribute('aria-hidden','true');f.tabIndex=-1;let t=0;
 const end=x=>{clearTimeout(t);removeEventListener('message',on);f.remove();ok(x)};
 const on=e=>{if(e.source!==f.contentWindow||!e.data)return;if(e.data.ready)f.contentWindow.postMessage({t:'run',id,code},'*');else if(e.data.id===id)end(String(e.data.out||'(no output)').slice(0,20000))};
 addEventListener('message',on);t=setTimeout(()=>end('Stopped: the code took longer than 10 seconds.'),10000);document.body.append(f)})}
export function saveTask(store,t){const n=Date.now(),o={repeat:'daily',hour:8,minute:0,on:true,...t,id:t.id||uid(),since:n,updated:n};store.put('tasks/'+o.id+'.json',o);return o}
export function makeHost(store,a,approve){const mem=id=>{const p='mem/'+id+'.json',get=()=>(store.json(p)||{}).items||[];return{
  list:async()=>get(),add:async t=>{const o={id:uid(),ts:Date.now(),text:String(t).slice(0,1000)};store.put(p,{items:[...get().filter(x=>x.text!==o.text),o].slice(-200)});return o},del:async i=>{store.put(p,{items:get().filter(x=>x.id!==i)},{gone:[i]})}}};
 const files=id=>{const pre='files/'+id+'/',bytes=async(n,b)=>{if(b.length>5242880)throw new Error('The file is bigger than 5 MB.');return store.set(pre+cleanName(n),b64(b))};return{bytes,
  list:async()=>store.list(pre),write:async(n,t)=>bytes(n,new TextEncoder().encode(String(t))),
  read:async n=>{const p=String(n).startsWith('files/')?String(n):pre+cleanName(n);if(!p.startsWith(pre))throw new Error('This file belongs to another agent.');if(!store.info(p))throw new Error('There is no file with this name.');
   if(/\.(docx|xlsx|pdf)$/i.test(p))return readOffice(p,await store.bytes(p));if(/\.(doc|xls|pptx?|zip|apk|png|jpe?g|gif|webp|heic|mp[34]|m4a|ogg|wav)$/i.test(p))throw new Error('This kind of file cannot be read as text.');return store.text(p)}}};
 const can=(native()&&info().can)||null;
 return{where:can?'phone':'device',mem:mem(a.id),files:files(a.id),runCode:async(l,c)=>runJs(String(c)),approve,peer:async id=>store.json('agents/'+id+'.json')?{mem:mem(id),files:files(id)}:undefined,
  tasks:{list:async()=>tasksOf(store).filter(t=>t.agentId===a.id),save:async t=>saveTask(store,{...t,agentId:t.agentId||a.id}),del:async id=>{const t=store.json('tasks/'+id+'.json');if(t&&t.agentId===a.id)saveTask(store,{...t,deleted:true,on:false})}},
  ...(can?{phone:{can,call:phoneCall,always:async(k,v)=>{const p='agents/'+a.id+'.json',x=store.json(p);if(!x)return;store.put(p,{...x,...(k==='sites'?{sites:[...new Set([...(x.sites||[]),v])].slice(-60)}:{reads:!!v}),updated:Date.now()})}}}:{})}}

/* ---------- time (Dhaka) ---------- */
const at=(t,iso)=>Date.parse(iso+'T'+String(t.hour||0).padStart(2,'0')+':'+String(t.minute||0).padStart(2,'0')+':00+06:00');
const fits=(t,iso)=>t.repeat==='once'?t.date===iso:t.repeat==='weekly'?(t.days||[]).includes(new Date(iso+'T00:00:00Z').getUTCDay()):true;
const isoOf=(now,d)=>dhaka(new Date(now+d*864e5)).toISOString().slice(0,10);
/* the moment that is over but not done yet; more than 12 hours late = left out */
export function due(t,now=Date.now()){if(!t.on||t.deleted)return null;for(let d=0;d>=-1;d--){const iso=isoOf(now,d);if(!fits(t,iso))continue;const ts=at(t,iso);if(ts>now)continue;return ts>=(t.since||t.updated||0)&&now-ts<432e5&&!(t.lastRun>=iso)?iso:null}return null}
export function nextTimes(list,now=Date.now()){const o=[];for(const t of list)if(t.on&&!t.deleted)for(let d=0;d<8;d++){const iso=isoOf(now,d);if(fits(t,iso)&&at(t,iso)>now){o.push(at(t,iso));break}}return [...new Set(o)].sort((a,b)=>a-b).slice(0,20)}

/* ---------- the engine for background jobs. out = {note(kind,title,text,askId), result(msgId,agentName,text), busy(text)} ---------- */
export async function workAll(store,out){const active=new Map(),seen=new Set(JSON.parse(LS.get('done')||'[]')),mark=id=>{seen.add(id);LS.set('done',JSON.stringify([...seen].slice(-300)))};let wake=()=>{};const off=store.on(()=>wake());
 const pause=ms=>new Promise(ok=>{const t=setTimeout(ok,ms);wake=()=>{clearTimeout(t);ok()}});
 const start=(id,f)=>{const p=(active.get(id)||Promise.resolve()).then(f).catch(e=>console.log('job',e)).finally(()=>{if(active.get(id)===p)active.delete(id);wake()});active.set(id,p)};
 const chat=id=>store.chat(id);
 async function job(a,{msgId,ts,text,files,via='app',trusted=true,resume,tries=0,locked}){const S=settingsOf(store),n=()=>Date.now(),ctl=new AbortController(),lim=setTimeout(()=>ctl.abort(),25*6e4),stop=store.on(p=>{if(p==='settings.json'&&settingsOf(store).stopAll)ctl.abort()});
  if(!resume&&!chat(a.id).some(m=>m.id===msgId))store.say(a.id,{id:msgId,ts:ts||n(),role:'user',text,...(files?{files}:{}),via});
  store.put('now/'+msgId+'.json',{agentId:a.id,text:String(text).slice(0,120)},{local:true});let last=0;const show=(o,force)=>{out.busy(a.name+': '+(o.step||'works'));if(force||n()-last>5000){last=n();store.put('run/'+a.id+'.json',{state:'working',ts:n(),...o})}};show({step:'Starts'},true);
  const approve=q=>new Promise((ok,no)=>{const id=uid(),p='asks/'+id+'.json';store.put(p,{id,ts:n(),agentId:a.id,...q,state:'open',updated:n()});show({step:'Waits for your permission'},true);out.note('ask',a.name+' needs your permission',(q.kind==='save'?'Change in ':q.kind==='press'?'On ':q.kind==='message'?'':'To ')+q.where+': '+q.what,id,q.why);
    const end=v=>{clearTimeout(t);un();ctl.signal.removeEventListener('abort',ab);v instanceof Error?no(v):ok(v)},ab=()=>end(false),look=()=>{const x=store.json(p);if(!x)return end(false);if(x.state!=='open'){end(x.state==='always'?'always':x.state==='allowed');store.del(p)}};
    const un=store.on(x=>{if(x===p)look()}),t=setTimeout(()=>{if(q.kind==='press'||q.kind==='site'||q.kind==='message'){un();store.del(p);store.say(a.id,{id:uid(),ts:n(),role:'note',text:'You did not answer in 10 minutes, so I did not do it: '+String(q.what).slice(0,200)});end(false)}else end(Object.assign(new Error('waits'),{suspend:true,ask:id}))},6e5);ctl.signal.addEventListener('abort',ab,{once:true})});
  try{const ag=store.json('agents/'+a.id+'.json')||a;const r=await runAgent({agent:ag,agents:agentsOf(store),settings:S,history:via==='schedule'?[]:chat(a.id).filter(m=>m.id!==msgId&&m.role!=='note'&&m.ts<(ts||Infinity)).slice(-30),text,trusted:trusted&&!locked,locked:!!locked,host:makeHost(store,ag,approve),signal:ctl.signal,onStep:s=>show({step:String(s).slice(0,200)}),...(resume?{resume:resume.state,decisions:resume.decisions}:{})});
   const t=String(r.text||'').trim()||'Done.';store.say(a.id,{id:uid(),ts:n(),role:'agent',text:t,steps:r.steps,files:r.files,via:via==='schedule'?'schedule':via==='voice'?'voice':'phone',...(r.warn?{warn:true}:{})});out.result(msgId,a.name,t);out.note('done',(a.emoji||'')+' '+a.name,t)}
  catch(e){if(e.suspend){const {state,key}=e;store.put('resume/'+e.ask+'.json',{agentId:a.id,msgId,ts,text,via,trusted,key,state},{local:true});return}
   if(e.limit&&!ctl.signal.aborted&&!resume&&tries<4){const after=n()+9e5;store.put('inbox/'+n()+'-'+uid().slice(0,8)+'.json',{type:'msg',ts,agentId:a.id,msgId,text,files,via,trusted,locked,tries:tries+1,after},{local:true});store.say(a.id,{id:uid(),ts:n(),role:'note',text:'The free AI is used up for the moment. I try again by myself in 15 minutes.',via:'phone'});return}
   const t=ctl.signal.aborted?(settingsOf(store).stopAll?'Stopped.':'Stopped: the job took too long.'):'It did not work: '+(e.message||e);store.say(a.id,{id:uid(),ts:n(),role:'note',text:t,via:'phone',warn:!ctl.signal.aborted});out.result(msgId,a.name,t);out.note('done',a.name,t)}
  finally{clearTimeout(lim);stop();store.del('now/'+msgId+'.json');store.put('run/'+a.id+'.json',{state:'done',step:'',ts:n()})}}
 const get=id=>{const a=store.json('agents/'+id+'.json');return a&&!a.deleted&&!a.paused?a:null};
 const task=(t,iso,updated=Date.now())=>{store.put('tasks/'+t.id+'.json',{...t,lastRun:iso,...(t.repeat==='once'?{on:false}:{}),updated});const a=get(t.agentId);if(a)start(a.id,()=>job(a,{msgId:uid(),ts:Date.now(),text:t.prompt,via:'schedule',trusted:t.by!=='agent'}))};
 const find=()=>{const stop=settingsOf(store).stopAll;let k=0;
  for(const p of store.list('inbox/')){const c=store.json(p);if(c&&c.after>Date.now())continue;store.del(p);if(!c||seen.has(p))continue;mark(p);k++;if(stop||(c.ts||0)<Date.now()-864e5&&!c.tries)continue;const a=c.agentId&&get(c.agentId);
   if(c.type==='msg'&&a&&/^[\w-]{1,40}$/.test(c.msgId||'')){if(!seen.has(c.msgId)||c.tries){mark(c.msgId);start(a.id,()=>job(a,c))}}else if(c.type==='runtask'){const t=store.json('tasks/'+String(c.taskId)+'.json');const b=t&&!t.deleted&&get(t.agentId);if(b)start(b.id,()=>job(b,{msgId:uid(),ts:Date.now(),text:t.prompt,via:'schedule',trusted:t.by!=='agent'}))}}
  if(stop)return k;
  for(const t of tasksOf(store)){const iso=due(t);if(iso){k++;task(t,iso)}}
  for(const p of store.list('resume/')){const r=store.json(p),id=p.slice(7,-5),q=store.json('asks/'+id+'.json');if(!r){store.del(p);continue}if(q&&q.state==='open'){if(q.ts<Date.now()-2592e5){store.del(p);store.del('asks/'+id+'.json')}continue}store.del(p);if(q)store.del('asks/'+id+'.json');const a=get(r.agentId);if(!q||!a)continue;k++;start(a.id,()=>job(a,{...r,resume:{state:r.state,decisions:{[r.key]:q.state!=='denied'}}}))}
  for(const q of store.all('asks/'))if(!active.size&&!store.json('resume/'+q.id+'.json')&&(q.state!=='open'||q.ts<Date.now()-6e5))store.del('asks/'+q.id+'.json');
  return k};
 /* a job that was cut off (phone off, app stopped) is not done again by itself: it could have sent something already */
 for(const p of store.list('now/')){const j=store.json(p);store.del(p);if(j&&get(j.agentId)){store.say(j.agentId,{id:uid(),ts:Date.now(),role:'note',text:'The phone stopped this job in the middle: "'+j.text+'". Please look what is done already, then send it again if you need it.',via:'phone',warn:true});store.put('run/'+j.agentId+'.json',{state:'done',step:'',ts:Date.now()})}}
 try{for(;;){const k=find();if(!active.size&&!k)break;await pause(4000)}}finally{off()}}

/* what the phone itself must know: when to wake up, and the agents for quick questions by voice */
export function tellPhone(store){const N=native();if(!N||!N.setPlan)return;const S=settingsOf(store);try{N.setPlan(window.__agentsNonce,JSON.stringify([...nextTimes(tasksOf(store)),...store.all('inbox/').map(c=>c.after).filter(t=>t>Date.now())]));
 N.setAgents(window.__agentsNonce,JSON.stringify({settings:{privateWords:S.privateWords,stopAll:S.stopAll},agents:agentsOf(store).map(a=>({id:a.id,name:a.name,role:a.role,instructions:a.instructions,web:a.web,lang:a.lang,paused:!!a.paused,mem:((store.json('mem/'+a.id+'.json')||{}).items||[]).slice(-30).map(x=>x.text),tail:store.chat(a.id).filter(m=>m.role!=='note').slice(-8).map(m=>({role:m.role,text:String(m.text).slice(0,900)}))}))}))}catch(e){console.log('tellPhone',e)}}
