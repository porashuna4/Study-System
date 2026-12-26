import {runAgent,safeMarkdown,TEMPLATES,uid,MODELS} from './core.js';
import {store,LS,seal,unseal,b64,unb64} from './store.js';
import {makeHost,saveTask,settingsOf,agentsOf,tasksOf,cleanName,tellPhone,due} from './jobs.js';
import {native,info,phoneCall} from './native.js';
import qrcode from './qrcode.mjs';

/* never inside another page */
if(window.top!==window){document.documentElement.textContent='';throw new Error('framed')}

/* ---------- small tools ---------- */
const $=s=>document.querySelector(s);
function h(tag,p,...kids){const e=document.createElement(tag);for(const k in p||{}){const v=p[k];if(v==null||v===false)continue;
  if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='value'||k==='checked'||k==='disabled'||k==='srcdoc')e[k]=v;else e.setAttribute(k,v===true?'':v)}
 for(const c of kids.flat(9))if(c!=null&&c!==false)e.append(c.nodeType?c:String(c));return e}
const P={agents:'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm9 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM2 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15 13.8c3.5-.8 7 1 7 4.7',
 tasks:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3.5 2',files:'M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
 safe:'M12 3l8 3v6c0 4.5-3.3 7.8-8 9-4.7-1.2-8-4.5-8-9V6l8-3Zm-3.5 9 2.5 2.5 4.5-5',back:'M15 5l-7 7 7 7',send:'M4 12 20 4l-5 16-3.5-6.5L4 12Z',stop:'M7 7h10v10H7z',plus:'M12 5v14M5 12h14',
 mic:'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm-6-3.5a6 6 0 0 0 12 0M12 17.5V21',clip:'M20 11.5 12 19.5a5 5 0 0 1-7-7l8-8a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.6 1.6 0 0 1-2.3-2.3l7-7',
 more:'M5 12h.01M12 12h.01M19 12h.01',copy:'M9 9h10v11H9zM5 15V4h10',share:'M12 15V4m-4 4 4-4 4 4M5 13v6h14v-6',say:'M4 10v4h3.5L12 18V6L7.5 10H4Zm12-1.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12',x:'M6 6l12 12M18 6 6 18'};
function ic(n){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ic');s.setAttribute('aria-hidden','true');
 const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',P[n]);s.append(p);return s}
const btn=(t,fn,c='',o={})=>h('button',{type:'button',class:'b '+c,onclick:fn,...o},t);
const ib=(n,label,fn,c='')=>h('button',{type:'button',class:'ib '+c,'aria-label':label,title:label,onclick:fn},ic(n));
let tT=0;function toast(m){const t=$('#toast');t.textContent=m;t.className='on';clearTimeout(tT);tT=setTimeout(()=>t.className='',3600)}
const two=n=>String(n).padStart(2,'0');
const when=ts=>{const d=new Date(ts),n=new Date();const t=two(d.getHours())+':'+two(d.getMinutes());return d.toDateString()===n.toDateString()?t:d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' '+t};
const tm=t=>((+t.hour||0)%12||12)+':'+two(+t.minute||0)+(+t.hour<12?' AM':' PM');
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];const hr=x=>(x%12||12)+(x<12?' AM':' PM');
const COLORS=['#0f766e','#3b5bdb','#9c36b5','#c2410c','#b02a4c','#5c6b1f','#475569'];
const col=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:COLORS[0];
const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':n>1023?Math.round(n/1024)+' KB':(n||0)+' B';
const base=p=>String(p).split('/').pop();
async function copy(t){try{await navigator.clipboard.writeText(t);toast('Copied')}catch(e){const a=h('textarea',{value:t});document.body.append(a);a.select();try{document.execCommand('copy');toast('Copied')}catch(x){toast('Copy did not work here')}a.remove()}}

/* ---------- windows ---------- */
function sheet(title,body,foot){close();const box=h('div',{class:'sheet',role:'dialog','aria-modal':'true','aria-label':title},h('div',{class:'sh'},h('h2',{},title),ib('x','Close',close)),h('div',{class:'sb'},body),foot&&h('div',{class:'sf'},foot));
 const sc=h('div',{class:'scrim',onclick:e=>{if(e.target===sc)close()}},box);$('#layer').append(sc);return box}
function close(){$('#layer').textContent=''}
const ask=(title,text,yes,fn,danger)=>sheet(title,h('p',{},text),[btn('Cancel',close),btn(yes,()=>{close();fn()},danger?'danger':'go')]);
const field=(label,el,hint)=>h('label',{class:'fd'},h('span',{},label),el,hint&&h('small',{},hint));
function seg(opts,val,on){const w=h('div',{class:'seg'});const draw=()=>{w.textContent='';for(const [v,t] of opts)w.append(h('button',{type:'button',class:v===val?'on':'','aria-pressed':String(v===val),onclick:()=>{val=v;draw();on&&on(v)}},t))};draw();w.val=()=>val;return w}
function sw(on,fn,label){const i=h('input',{type:'checkbox',checked:on,'aria-label':label,onchange:()=>fn(i.checked)});return h('label',{class:'sw'},i,h('i'))}

/* ---------- state ---------- */
const V={tab:'agents',agent:null,locked:false,draft:{},att:{}};
const live={};      // agentId -> {steps,ctl,asks:[]}
const answered=new Set(JSON.parse(LS.get('answered')||'[]'));
const settings=()=>settingsOf(store);
const saveSettings=o=>store.put('settings.json',{...settings(),...o,updated:Date.now()});
const agents=()=>agentsOf(store);
const agent=id=>{const a=store.json('agents/'+id+'.json');return a&&!a.deleted?a:null};
const tasks=()=>tasksOf(store);
const run=id=>{const r=store.json('run/'+id+'.json');return r&&r.state==='working'&&Date.now()-r.ts<11*6e4?r:null};
const asksOf=id=>[...((live[id]||{}).asks||[]),...store.all('asks/').filter(a=>a.agentId===id&&a.state==='open'&&!answered.has(a.id))];
const waitKey=id=>'wait_'+id;           // background message sent, no answer yet
const waiting=id=>{const w=JSON.parse(LS.get(waitKey(id))||'null');if(!w)return null;if(Date.now()-w.ts>30*6e4||store.chat(id).some(m=>m.role!=='user'&&m.ts>w.ts&&m.via!=='app'&&m.ts>w.ts+1500)){LS.set(waitKey(id),null);return null}return w};
/* background jobs: on the phone itself they start at once; from the tablet they go over GitHub to the phone */
const phone=()=>!!(native()&&info().can);
function inbox(o){if(!phone()&&!store.tok)throw new Error('Connect GitHub first (Safety). The job then goes to your phone.');const r=store.put('inbox/'+Date.now()+'-'+uid().slice(0,8)+'.json',{ts:Date.now(),...o},{local:phone()});kick();return r}
function kick(){const N=native();if(N&&N.runWorker)setTimeout(()=>{try{N.runWorker(window.__agentsNonce)}catch(e){}},300)}
const lastPhone=()=>(store.json('worker.json')||{}).ts||0;
let tmT=0;const tell=()=>{if(!native())return;clearTimeout(tmT);tmT=setTimeout(()=>tellPhone(store),1500)};

/* ---------- running an agent on this device ---------- */
const taskSave=t=>{const r=saveTask(store,t);tell();return r};
const host=a=>makeHost(store,a,q=>new Promise(ok=>{const L=live[a.id];if(!L)return ok(false);const it={id:'l'+uid(),agentId:a.id,...q,local:true,done:v=>{L.asks=L.asks.filter(x=>x!==it);ok(v==='always'?v:!!v);refresh(a.id)}};L.asks.push(it);refresh(a.id)}));
async function send(a,text,files){text=text.trim();if(!text&&!files.length)return false;const s=settings();
 if(s.stopAll){toast('Everything is stopped. Switch it on again in Safety.');return false}if(a.paused){toast(a.name+' is paused.');return false}
 const bg=LS.get('bg')==='1';if(bg&&!phone()&&!store.tok){toast('Connect GitHub first (Safety). The job then goes to your phone.');return false}
 if(!bg&&live[a.id]){toast(a.name+' is still working. Stop it first, or wait.');return false}
 const full=files.length?(text||'Please look at this file.')+'\n\n[Attached: '+files.map(base).join(', ')+']':text;
 const m={id:uid(),ts:Date.now(),role:'user',text:full,via:'app'};if(files.length)m.files=files;const before=store.chat(a.id);store.say(a.id,m);
 if(bg){inbox({type:'msg',agentId:a.id,msgId:m.id,text:full,via:'app',ts:m.ts,...(files.length?{files}:{})});LS.set(waitKey(a.id),JSON.stringify({ts:m.ts}));tempo();refresh(a.id);return true}
 work(a,full,before);return true}
async function work(a,text,before){const L=live[a.id]={steps:[],ctl:new AbortController(),asks:[]};refresh(a.id);
 try{const r=await runAgent({agent:a,agents:agents(),settings:settings(),history:before.filter(x=>x.role!=='note').slice(-30),text,host:host(a),signal:L.ctl.signal,onStep:s=>{L.steps.push(String(s));refresh(a.id)}});
  if(L.ctl.signal.aborted)throw new DOMException('Stopped','AbortError');
  store.say(a.id,{id:uid(),ts:Date.now(),role:'agent',text:String(r.text||'').trim()||'I have no answer this time. Please try again.',steps:r.steps||L.steps,files:r.files||[],via:'app',...(r.warn?{warn:true}:{})})}
 catch(e){const st=L.ctl.signal.aborted;store.say(a.id,{id:uid(),ts:Date.now(),role:'note',text:st?'Stopped.':'It did not work: '+(e&&e.message||e),via:'app',...(st?{}:{warn:true})})}
 finally{for(const x of [...L.asks])x.done(false);if(live[a.id]===L)delete live[a.id];refresh(a.id)}}
function stopAgent(id){const L=live[id];if(L){L.ctl.abort();for(const x of [...L.asks])x.done(false)}}
function answer(q,v){if(q.local)return q.done(v);const p='asks/'+q.id+'.json',x=store.json(p);if(x)store.put(p,{...x,state:v==='always'?'always':v?'allowed':'denied',updated:Date.now()});answered.add(q.id);LS.set('answered',JSON.stringify([...answered].slice(-200)));if(phone())kick();else try{inbox({type:'poke'})}catch(e){}LS.set(waitKey(q.agentId),JSON.stringify({ts:Date.now()}));tempo();refresh(q.agentId)}
function tempo(){const was=store.fast;store.fast=agents().some(a=>waiting(a.id)||run(a.id));if(store.fast&&!was)store.soon(1500)}

/* ---------- list of agents ---------- */
const face=(a,c='')=>h('span',{class:'face '+c,style:'--c:'+col(a.color)},String(a.emoji||'🙂').slice(0,8));
function lastLine(a){const m=store.chat(a.id).at(-1);return m?(m.role==='user'?'You: ':'')+m.text.replace(/[*#`_>|]/g,'').replace(/\s+/g,' ').slice(0,90):a.role||'Ready'}
function agentsPane(){const L=agents(),s=settings();const w=h('div',{class:'pane'},h('header',{class:'top'},h('h1',{},'Agents'),ib('plus','New agent',()=>editAgent())));
 if(s.stopAll)w.append(h('div',{class:'bar warn'},'Everything is stopped.',btn('Start again',()=>{saveSettings({stopAll:false});render()},'sm')));
 if(!store.tok)w.append(h('button',{type:'button',class:'bar',onclick:()=>go('safe')},phone()?'Only on this phone. Connect GitHub to have the same agents on your tablet.':'Only on this device. Connect GitHub to share it with your phone.'));
 if(!L.length){w.append(h('div',{class:'hello'},h('h2',{},'Make your first agent'),h('p',{},'An agent is a helper with a name and a job.'),h('p',{},'Write to it like in a chat. It can search the web, make files and remember things.'),h('p',{},'It asks you before anything private leaves this app.')),
   h('div',{class:'starts'},TEMPLATES.slice(0,3).map(t=>h('button',{type:'button',class:'card',onclick:()=>{const a=newAgent(t);openAgent(a.id)}},face(t),h('span',{class:'ct'},h('b',{},t.name),h('span',{},t.role)),h('span',{class:'add'},'Add')))),btn('Make my own',()=>editAgent(),'wide'));return w}
 w.append(h('div',{class:'cards'},L.map(a=>{const need=asksOf(a.id).length,busy=live[a.id]||run(a.id)||waiting(a.id),m=store.chat(a.id).at(-1);
  return h('button',{type:'button',class:'card'+(V.agent===a.id?' cur':'')+(a.paused?' off':''),onclick:()=>openAgent(a.id)},face(a,busy?'busy':''),h('span',{class:'ct'},h('b',{},a.name),h('small',{},a.paused?'Paused':a.role||''),h('span',{class:need?'need':''},need?'Needs your permission':busy?'Working…':lastLine(a))),m&&h('time',{},when(m.ts)))})));return w}
function newAgent(t){const n=Date.now(),names=new Set(agents().map(a=>a.name));let nm=t.name,i=2;while(names.has(nm))nm=t.name+' '+i++;const a={web:'safe',lang:'en',...t,id:uid(),name:nm,created:n,updated:n};store.put('agents/'+a.id+'.json',a);return a}
function editAgent(a){const isNew=!a;let d={emoji:'🙂',color:COLORS[0],name:'',role:'',instructions:'',web:'safe',lang:'en',...(a||{})};d.sites=[...(d.sites||[])];
 const nm=h('input',{maxlength:'30',value:d.name,placeholder:'For example: Rafi'}),em=h('input',{maxlength:'8',value:d.emoji,class:'emo','aria-label':'Emoji'}),ro=h('input',{maxlength:'60',value:d.role,placeholder:'For example: Finds and checks facts'}),ins=h('textarea',{rows:'5',maxlength:'4000',value:d.instructions,placeholder:'What should it do, and how? Write it like you would tell a person.'});
 const cs=h('div',{class:'cols'});const dc=()=>{cs.textContent='';for(const c of COLORS)cs.append(h('button',{type:'button',class:c===d.color?'on':'',style:'--c:'+c,'aria-label':'Colour '+c,onclick:()=>{d.color=c;dc()}}))};dc();
 const lang=seg([['en','English'],['bn','বাংলা'],['auto','Same as me']],d.lang),web=seg([['safe','Safe'],['ask','Ask every time'],['off','No internet']],d.web);
 const tp=isNew&&h('div',{class:'chips'},TEMPLATES.map(t=>h('button',{type:'button',onclick:()=>{nm.value=t.name;em.value=t.emoji;ro.value=t.role;ins.value=t.instructions;d.color=col(t.color);if(!COLORS.includes(d.color))COLORS.push(d.color);dc()}},t.emoji+' '+t.name)));
 const save=()=>{const name=nm.value.trim();if(!name){nm.focus();return toast('Give it a name first.')}if(agents().some(x=>x.name.toLowerCase()===name.toLowerCase()&&x.id!==d.id))return toast('Another agent already has this name.');
  const o={...d,name,emoji:em.value.trim()||'🙂',role:ro.value.trim(),instructions:ins.value.trim(),lang:lang.val(),web:web.val()};close();if(isNew){const n=newAgent(o);openAgent(n.id)}else{store.put('agents/'+d.id+'.json',{...o,updated:Date.now()});render()}};
 sheet(isNew?'New agent':'Edit '+a.name,[tp&&h('div',{class:'fd'},h('span',{},'Start from an idea'),tp),h('div',{class:'two'},field('Emoji',em),field('Name',nm)),field('Role',ro),field('What it should do',ins),h('div',{class:'fd'},h('span',{},'Colour'),cs),h('div',{class:'fd'},h('span',{},'Answers in'),lang),
  h('div',{class:'fd'},h('span',{},'Internet'),web,h('small',{},'Safe: it searches by itself, but asks you when something private would go out.')),(d.sites.length||d.reads)&&h('div',{class:'fd'},h('span',{},'May use without asking'),h('div',{class:'chips'},[...d.sites.map(x=>{const b=h('button',{type:'button','aria-label':'Take away '+x,onclick:()=>{d.sites=d.sites.filter(y=>y!==x);b.remove()}},x+' ✕');return b}),d.reads&&(()=>{const b=h('button',{type:'button',onclick:()=>{d.reads=false;b.remove()}},'my new messages ✕');return b})()]))],[btn('Cancel',close),btn(isNew?'Make agent':'Save',save,'go')])}
function agentMenu(a){sheet(a.name,h('div',{class:'menu'},btn('Edit',()=>editAgent(a)),btn(a.paused?'Wake up':'Pause',()=>{if(!a.paused)stopAgent(a.id);store.put('agents/'+a.id+'.json',{...a,paused:!a.paused,updated:Date.now()});close();render()}),
  btn('What it remembers',()=>memSheet(a)),btn('Clear the chat',()=>ask('Clear the chat?','All messages with '+a.name+' are removed on every device. Files stay.','Clear',()=>{store.put('chat/'+a.id+'.json',{v:1,messages:[],cleared:Date.now()});render()},true)),
  btn('Delete '+a.name,()=>ask('Delete '+a.name+'?','The agent, its chat and its scheduled tasks are removed. Its files stay under Files until you delete them.','Delete',()=>{stopAgent(a.id);store.put('agents/'+a.id+'.json',{...a,deleted:true,updated:Date.now()});let n=0;for(const t of tasks().filter(t=>t.agentId===a.id)){store.put('tasks/'+t.id+'.json',{...t,deleted:true,updated:Date.now()});n++}if(n)tell();V.agent=null;render()},true),'danger')))}
function memSheet(a){const p='mem/'+a.id+'.json',it=(store.json(p)||{}).items||[];sheet('What '+a.name+' remembers',it.length?h('div',{class:'rows'},it.map(x=>h('div',{class:'row'},h('span',{class:'gr'},x.text),ib('x','Forget this',()=>{memHost(a.id).del(x.id).then(()=>memSheet(a))})))):h('p',{},'Nothing yet. Tell it "remember that…" in the chat.'))}

/* ---------- chat ---------- */
function openAgent(id){V.tab='agents';V.agent=id;render();const m=$('.msgs');if(m)m.scrollTop=m.scrollHeight}
let rec=null;
function chatPane(a){const s=settings();V.att[a.id]=V.att[a.id]||[];
 const ta=h('textarea',{rows:'1',value:V.draft[a.id]||'',placeholder:a.paused?a.name+' is paused':'Write to '+a.name,'aria-label':'Message',oninput:()=>{V.draft[a.id]=ta.value;fit()},onkeydown:e=>{if(e.key==='Enter'&&!e.shiftKey&&matchMedia('(pointer:fine)').matches){e.preventDefault();sd()}}});
 const fit=()=>{ta.style.height='auto';ta.style.height=Math.min(150,ta.scrollHeight)+'px'};
 const sd=async()=>{if(await send(a,ta.value,V.att[a.id])){ta.value='';V.draft[a.id]='';V.att[a.id]=[];fit();atts();const m=$('.msgs');m.scrollTop=m.scrollHeight}};
 const at=h('div',{class:'atts'}),atts=()=>{at.textContent='';for(const p of V.att[a.id])at.append(h('button',{type:'button',title:'Take away',onclick:()=>{V.att[a.id]=V.att[a.id].filter(x=>x!==p);atts()}},base(p)+' ✕'))};atts();
 const fi=h('input',{type:'file',class:'hid',multiple:true,'aria-hidden':'true',tabindex:'-1',onchange:async()=>{for(const f of fi.files){if(f.size>5242880){toast(f.name+' is bigger than 5 MB.');continue}const p='files/'+a.id+'/'+cleanName(f.name);store.set(p,b64(new Uint8Array(await f.arrayBuffer())));if(!V.att[a.id].includes(p))V.att[a.id].push(p)}fi.value='';atts()}});
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 const mic=SR&&ib('mic','Speak',()=>{if(rec){rec.stop();return}const r=rec=new SR();r.lang=a.lang==='bn'?'bn-BD':'en-US';r.interimResults=true;const b0=ta.value?ta.value+' ':'';mic.classList.add('hot');r.onresult=e=>{ta.value=b0+[...e.results].map(x=>x[0].transcript).join('');V.draft[a.id]=ta.value;fit()};r.onerror=e=>{if(e.error!=='aborted'&&e.error!=='no-speech')toast('The microphone did not work: '+e.error)};r.onend=()=>{rec=null;mic.classList.remove('hot')};try{r.start()}catch(e){rec=null;mic.classList.remove('hot')}});
 const bg=sw(LS.get('bg')==='1',v=>{if(v&&!phone()&&!store.tok){toast('Connect GitHub first (Safety). The job then goes to your phone.');bg.querySelector('input').checked=false;return}LS.set('bg',v?'1':null);hint.textContent=bgText()},phone()?'Work in background':'Do it on my phone');
 const bgText=()=>LS.get('bg')==='1'?phone()?'On: goes on when the app is closed.':'On: your phone does it, with its apps and sign-ins.':phone()?'Off: keep the app open while it works.':'Off: this device does it now.';const hint=h('small',{},bgText());
 const w=h('div',{class:'pane chat','data-id':a.id},h('header',{class:'top'},h('span',{class:'onlyphone'},ib('back','Back',()=>{V.agent=null;render()})),face(a),h('div',{class:'ht'},h('b',{},a.name),h('small',{},a.role||'')),ib('more','More',()=>agentMenu(agent(a.id)||a))),
  h('div',{class:'msgs','aria-live':'polite'}),h('div',{class:'comp'},at,h('div',{class:'cr'},ib('clip','Attach a file',()=>fi.click()),fi,ta,mic,h('span',{class:'sp'})),h('div',{class:'bgl'},bg,h('span',{},h('b',{},phone()?'Work in background':'Do it on my phone'),hint))));
 w.sd=sd;setTimeout(()=>{fit();drawMsgs(a.id)},0);return w}
function drawMsgs(id){const w=$('.chat');if(!w||w.dataset.id!==id)return;const a=agent(id);if(!a)return;const box=w.querySelector('.msgs'),down=box.scrollHeight-box.scrollTop-box.clientHeight<90||!box.childElementCount,open=new Set([...box.querySelectorAll('details[open]')].map(d=>d.dataset.k));
 box.textContent='';const M=store.chat(id),nq=asksOf(id).length,more=nq>(+box.dataset.q||0);box.dataset.q=nq;
 if(!M.length&&!live[id])box.append(h('div',{class:'hello'},face(a,'big'),h('h2',{},a.name),h('p',{},a.role||''),h('p',{class:'dim'},'Give it a job in your own words, for example "Find the newest dengue numbers in Bangladesh and make a short note".')));
 for(const m of M)box.append(bubble(a,m,open));
 const L=live[id],r=!L&&run(id),wt=!L&&!r&&waiting(id);
 if(L||r||wt)box.append(h('div',{class:'m work'},h('div',{class:'dots'},h('i'),h('i'),h('i')),h('div',{},h('b',{},L?(L.steps.at(-1)||'Thinking…'):r?(r.step||'Working in the background'):phone()?'Starting in the background…':'Sent. Your phone takes it within some minutes.'),L&&L.steps.length>1&&h('ol',{},L.steps.slice(-6,-1).map(s=>h('li',{},s)))),L&&btn('Stop',()=>stopAgent(id),'sm')));
 for(const q of asksOf(id))box.append(permCard(a,q));
 const sp=w.querySelector('.sp');sp.textContent='';sp.append(L?ib('stop','Stop',()=>stopAgent(id),'go'):ib('send','Send',w.sd,'go'));
 if(down||more)box.scrollTop=box.scrollHeight}
const PT={save:'wants to change this',site:'wants to use a website',press:'wants to press a button',message:'wants to send a message',read:'wants to read your messages'};
const permCard=(a,q)=>h('div',{class:'perm'},h('b',{},a.name+' '+(PT[q.kind]||'wants to send this out')),h('div',{class:'what',tabindex:'0'},String(q.what||'').slice(0,9000)),String(q.what||'').length>400&&h('p',{class:'dim'},'Long text: scroll in the box to read all of it.'),h('p',{},{save:'In: ',site:'Website: ',press:'On: ',message:'To: ',read:'From: '}[q.kind]||'To: ',h('b',{},String(q.where||'the internet').slice(0,300))),q.why&&h('p',{},String(q.why).slice(0,400)),h('div',{class:'pr'},btn("Don't allow",()=>answer(q,false)),q.always&&btn('Always allow',()=>answer(q,'always')),btn('Allow once',()=>answer(q,true),'go')));
function bubble(a,m,open){if(m.role==='note')return h('div',{class:'note'+(m.warn?' amber':'')},m.text);const me=m.role==='user';const b=h('div',{class:'m '+(me?'me':'ag')+(m.warn?' amber':'')});
 if(me)b.append(h('div',{class:'tx'},m.text));else{const t=h('div',{class:'md'});t.innerHTML=safeMarkdown(String(m.text||''));for(const l of t.querySelectorAll('a')){l.target='_blank';l.rel='noopener noreferrer nofollow'}for(const x of t.querySelectorAll('table'))x.replaceWith(h('div',{class:'tw'},x.cloneNode(true)));b.append(t)}
 const F=(m.files||[]).map(String);if(F.length)b.append(h('div',{class:'fcs'},F.map(p=>h('button',{type:'button',onclick:()=>openFile(p)},ic('files'),base(p)))));
 if(!me&&m.steps&&m.steps.length)b.append(h('details',{'data-k':m.id,open:open.has(m.id)},h('summary',{},m.steps.length+(m.steps.length===1?' step':' steps')),h('ol',{},m.steps.map(s=>h('li',{},String(s))))));
 b.append(h('div',{class:'mt'},h('time',{},when(m.ts)+(m.via==='github'||m.via==='phone'?' · background':m.via==='schedule'?' · scheduled':m.via==='voice'?' · voice':'')),!me&&[ib('copy','Copy',()=>copy(m.text)),navigator.share&&ib('share','Share',()=>navigator.share({text:m.text}).catch(()=>{})),'speechSynthesis' in window&&ib('say','Read aloud',()=>speak(m.text,a.lang))]));return b}
function speak(t,lang){const s=speechSynthesis;if(s.speaking){s.cancel();return}const c=t.replace(/https?:\/\/\S+/g,'').replace(/[*#`_>|]/g,'');for(const p of c.match(/[^.!?।\n]+[.!?।\n]*/g)||[c]){const u=new SpeechSynthesisUtterance(p);u.lang=/[\u0980-\u09ff]/.test(p)?'bn-BD':'en-US';s.speak(u)}}

/* ---------- scheduled tasks ---------- */
const plan=t=>(t.repeat==='daily'?'Every day':t.repeat==='weekly'?'Every '+(t.days||[]).map(d=>DAYS[d]).join(', '):'Once on '+(t.date||'?'))+' at '+tm(t);
function tasksPane(){const T=tasks().sort((a,b)=>a.hour*60+(a.minute||0)-b.hour*60-(b.minute||0)),A=agents();const w=h('div',{class:'pane'},h('header',{class:'top'},h('h1',{},'Tasks'),ib('plus','New task',()=>editTask())),h('p',{class:'lead'},'Your phone does these by itself at the time you set, also when it is locked. It must be on and online.'));
 if(!phone()&&!store.tok)w.append(h('button',{type:'button',class:'bar warn',onclick:()=>go('safe')},'Connect GitHub first. Your phone then gets these tasks.'));else if(phone()&&!info().battery)w.append(h('button',{type:'button',class:'bar warn',onclick:()=>go('safe')},'Allow background work first (Safety, Background). Otherwise Android may stop your tasks.'));
 if(!T.length)w.append(h('div',{class:'empty'},'No tasks yet.',btn('New task',()=>editTask(),'go')));
 w.append(h('div',{class:'rows'},T.map(t=>{const a=agent(t.agentId);return h('div',{class:'row task'+(t.on?'':' off')},h('button',{type:'button',class:'gr',onclick:()=>editTask(t)},h('b',{},t.title||'Task'),h('small',{},(a?a.emoji+' '+a.name:'Agent is gone')+' · '+plan(t)),t.lastRun&&h('small',{},'Last run: '+when(+new Date(t.lastRun)))),btn('Run now',()=>{try{inbox({type:'runtask',taskId:t.id});if(a)LS.set(waitKey(a.id),JSON.stringify({ts:Date.now()}));tempo();toast('Started. The answer comes in the chat'+(a?' with '+a.name:'')+'.')}catch(e){toast(e.message)}},'sm'),sw(!!t.on,v=>{taskSave({...t,on:v});render()},'On or off: '+t.title))})));return w}
function editTask(t){const A=agents();if(!A.length)return toast('Make an agent first.');const tom=new Date(Date.now()+864e5);const d={title:'',prompt:'',agentId:A[0].id,repeat:'daily',hour:8,minute:0,days:[0,1,2,3,4],date:tom.getFullYear()+'-'+two(tom.getMonth()+1)+'-'+two(tom.getDate()),on:true,...(t||{})};d.days=[...(d.days||[])];
 const ti=h('input',{maxlength:'60',value:d.title,placeholder:'For example: Morning health news'}),pr=h('textarea',{rows:'4',maxlength:'4000',value:d.prompt,placeholder:'What should the agent do each time?'}),ag=h('select',{},A.map(a=>h('option',{value:a.id},a.emoji+' '+a.name)));ag.value=A.some(a=>a.id===d.agentId)?d.agentId:A[0].id;
 const ho=h('input',{type:'time',value:two(d.hour)+':'+two(d.minute||0),required:true});const da=h('input',{type:'date',value:d.date});const dy=h('div',{class:'days'});const dd=()=>{dy.textContent='';DAYS.forEach((n,i)=>dy.append(h('button',{type:'button',class:d.days.includes(i)?'on':'','aria-pressed':String(d.days.includes(i)),onclick:()=>{d.days=d.days.includes(i)?d.days.filter(x=>x!==i):[...d.days,i].sort();dd()}},n)))};dd();
 const fDay=h('div',{class:'fd'},h('span',{},'Days'),dy),fDate=field('Date',da);const vis=v=>{fDay.hidden=v!=='weekly';fDate.hidden=v!=='once'};const rp=seg([['daily','Every day'],['weekly','Some days'],['once','Once']],d.repeat,vis);vis(d.repeat);
 const save=()=>{const prompt=pr.value.trim();if(!prompt){pr.focus();return toast('Write what the agent should do.')}const r=rp.val();if(r==='weekly'&&!d.days.length)return toast('Choose at least one day.');if(!/^\d\d:\d\d$/.test(ho.value))return toast('Choose a time.');if(r==='once'&&!/^\d{4}-\d\d-\d\d$/.test(da.value))return toast('Choose a date.');
  if(r==='once'&&new Date(da.value+'T'+ho.value+':00+06:00')<Date.now())return toast('That time is already over.');if(!phone()&&!store.tok)toast('Saved. Your phone gets it after you connect GitHub.');taskSave({...d,title:ti.value.trim()||prompt.slice(0,40),prompt,agentId:ag.value,repeat:r,hour:+ho.value.slice(0,2),minute:+ho.value.slice(3,5),date:da.value});close();render()};
 sheet(t?'Edit task':'New task',[field('Title',ti),field('Agent',ag),field('What to do',pr),h('div',{class:'fd'},h('span',{},'How often'),rp),fDay,fDate,field('Time',ho,'Bangladesh time.')],[t?btn('Delete',()=>ask('Delete this task?',t.title,'Delete',()=>{taskSave({...t,deleted:true});render()},true),'danger'):btn('Cancel',close),btn('Save',save,'go')])}

/* ---------- files ---------- */
function filesPane(){const all=store.list('files/'),w=h('div',{class:'pane'},h('header',{class:'top'},h('h1',{},'Files')));if(!all.length){w.append(h('div',{class:'empty'},'No files yet. Ask an agent to make one, or attach one in a chat.'));return w}
 const by={};for(const p of all)(by[p.split('/')[1]]=by[p.split('/')[1]]||[]).push(p);for(const id in by){const a=agent(id);w.append(h('h3',{},a?a.emoji+' '+a.name:'From a deleted agent'),h('div',{class:'rows'},by[id].map(p=>{const i=store.info(p)||{};return h('div',{class:'row'},h('button',{type:'button',class:'gr',onclick:()=>openFile(p)},h('b',{},base(p)),h('small',{},size(i.size)+(i.dirty&&store.tok?' · waiting to sync':''))),ib('x','Delete '+base(p),()=>ask('Delete this file?',base(p)+' is removed on every device.','Delete',()=>{store.del(p);render()},true)))})))}return w}
const MIME={txt:'text/plain',md:'text/markdown',html:'text/html',csv:'text/csv',json:'application/json',js:'text/javascript',py:'text/x-python',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',pdf:'application/pdf',svg:'image/svg+xml',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
const ext=p=>(/\.([a-z0-9]+)$/i.exec(p)||[,''])[1].toLowerCase();
async function giveFile(p,u8){const n=base(p),type=MIME[ext(p)]||'application/octet-stream';const N=native();if(N&&N.saveFile){try{N.saveFile(window.__agentsNonce,n,type,b64(u8));return}catch(e){}}
 const f=new File([u8],n,{type});if(navigator.canShare&&navigator.canShare({files:[f]})&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
 const u=URL.createObjectURL(new Blob([u8],{type:'application/octet-stream'})),l=h('a',{href:u,download:n});document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4)}
async function openFile(p){const body=h('div',{class:'view'},h('p',{class:'dim'},'Opening…'));let u8=null;sheet(base(p),body,[btn('Save or share',()=>u8&&giveFile(p,u8),'go')]);
 try{u8=await store.bytes(p)}catch(e){body.textContent=e.message;return}const x=ext(p),t=()=>new TextDecoder().decode(u8);body.textContent='';
 if(['png','jpg','jpeg','gif','webp'].includes(x))body.append(h('img',{alt:base(p),src:'data:'+MIME[x]+';base64,'+b64(u8)}));
 else if(x==='svg')body.append(h('img',{alt:base(p),src:'data:image/svg+xml;base64,'+b64(u8)}));
 else if(x==='html'||x==='htm'){const f=h('iframe',{sandbox:'',title:base(p)});f.srcdoc=t();const b=h('div',{class:'bar'},'Shown without its scripts.',btn('Run scripts',()=>{b.remove();const g=h('iframe',{sandbox:'allow-scripts',title:base(p),src:'./box.html'});const on=e=>{if(e.source===g.contentWindow&&e.data&&e.data.ready){removeEventListener('message',on);g.contentWindow.postMessage({t:'html',html:t()},'*')}};addEventListener('message',on);f.replaceWith(g)},'sm'));body.append(b,f)}
 else if(x==='md'){const d=h('div',{class:'md'});d.innerHTML=safeMarkdown(t());body.append(d)}
 else if(['txt','csv','json','js','py','css','xml','log','yml','sh',''].includes(x))body.append(h('pre',{},t().slice(0,300000)));
 else body.append(h('p',{},'This kind of file cannot be shown here. Save it and open it in another app.'))}

/* ---------- safety and settings ---------- */
const auth=()=>JSON.parse(LS.get('auth')||'null');
async function connect(tok,own){let pin=V.pin;const o=JSON.stringify({t:tok,o:own});LS.set('auth',JSON.stringify(auth()&&auth().e&&pin?{e:await seal(o,pin)}:{p:o}));store.use(tok,own);voiceAuth()}
function voiceAuth(){const N=native();if(!N||!store.tok)return;try{N.setAuth(window.__agentsNonce,store.tok,store.own)}catch(e){}}
function sysAuth(){try{const s=JSON.parse(localStorage.getItem('system_v9')||'null');return s&&s.set&&s.set.ghtok?s.set.ghtok:''}catch(e){return''}}
async function tryConnect(tok,b){if(b)b.disabled=true;try{const r=await store.check(tok);await connect(r.tok,r.own);toast('Connected to '+r.own+'/system-sync');render();return true}catch(e){toast(e.message);return false}finally{if(b)b.disabled=false}}
const ALPHA='ABCDEFGHJKMNPQRSTVWXYZ23456789';const newCode=()=>{const u=crypto.getRandomValues(new Uint32Array(8));return [...u].map(x=>ALPHA[x%ALPHA.length]).join('')};
async function pairSheet(){const code=newCode(),s=await seal(JSON.stringify({t:store.tok,o:store.own,x:Date.now()+9e5}),code),url='https://porashuna4.github.io/Study-System/agents/version.json#pair='+s;const q=qrcode(0,'L');q.addData(url);q.make();const n=q.getModuleCount(),k=Math.max(3,Math.floor(560/(n+8))),c=h('canvas',{width:String((n+8)*k),height:String((n+8)*k),class:'qr',role:'img','aria-label':'QR code'}),g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#000';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))g.fillRect((x+4)*k,(y+4)*k,k,k);
 sheet('Connect another device',[h('ol',{class:'steps'},h('li',{},'Open the camera of the other device and point it at this picture.'),h('li',{},'Open the link, then type this code there:')),h('div',{class:'code'},code.slice(0,4)+' '+code.slice(4)),c,h('p',{class:'dim'},'Works for 15 minutes. Do not send the picture and the code to anybody.')],[btn('Copy link',()=>copy(url)),btn('Done',close,'go')])}
async function pairOpen(s){const i=h('input',{maxlength:'9',autocapitalize:'characters',autocomplete:'off',spellcheck:'false',placeholder:'8 letters and numbers',class:'big'});const b=btn('Connect',async()=>{b.disabled=true;try{const o=JSON.parse(await unseal(s,i.value.toUpperCase().replace(/[^A-Z0-9]/g,'')));if(o.x<Date.now())throw new Error('old');close();await tryConnect(o.t)}catch(e){toast(e.message==='old'?'This link is too old. Make a new one on the other device.':'The code is not right.')}b.disabled=false},'go');sheet('Connect this device',[h('p',{},'Type the code that the other device shows.'),i],[btn('Cancel',close),b]);i.focus()}
function pinSheet(){const a=h('input',{type:'password',autocomplete:'new-password',minlength:'6'}),b2=h('input',{type:'password',autocomplete:'new-password'});sheet('App lock',[h('p',{},'The app then opens only with this code, and the GitHub key on this device is stored encrypted. If you forget it, you connect again. Nothing is lost.'),field('New code (6 or more numbers or letters)',a),field('Again',b2)],[btn('Cancel',close),btn('Switch on',async()=>{if(a.value.length<6)return toast('Use 6 or more.');if(a.value!==b2.value)return toast('The two are not the same.');V.pin=a.value;LS.set('auth',JSON.stringify({e:await seal(JSON.stringify({t:store.tok,o:store.own}),a.value)}));close();toast('App lock is on');render()},'go')])}
function safePane(){const s=settings(),w=h('div',{class:'pane'},h('header',{class:'top'},h('h1',{},'Safety')));const sec=(t,...k)=>h('section',{class:'sec'},h('h3',{},t),...k),line=(t,d,c)=>h('div',{class:'row'},h('div',{class:'gr'},h('b',{},t),d&&h('small',{},d)),c);
 w.append(h('section',{class:'sec stop'+(s.stopAll?' on':'')},line(s.stopAll?'Everything is stopped':'Stop everything','No agent works or goes online until you switch it back.',s.stopAll?btn('Start again',()=>{saveSettings({stopAll:false});render()},'go'):btn('STOP ALL',()=>{Object.keys(live).forEach(stopAgent);saveSettings({stopAll:true});render()},'danger'))));
 const st={ok:'Connected, everything is saved',wait:'Connecting…',offline:'No internet. It sends later.',error:'Problem'}[store.st]||'';
 if(store.tok){w.append(sec('GitHub (keeps phone and tablet the same)',line(store.own+'/system-sync',st+(store.err?': '+store.err:'')+(store.lastOk?' · '+when(store.lastOk):''),btn('Sync now',()=>{store.sync().then(()=>render())},'sm')),h('p',{class:'dim'},'Only your data is kept there. Nothing runs on GitHub, so no free minutes are used.'),
   line('Connect another device','Same agents on phone and tablet.',btn('Show code',pairSheet,'sm'))))}
 else{const i=h('input',{type:'password',autocomplete:'off',placeholder:'github_pat_…'}),b=btn('Connect',()=>tryConnect(i.value,b),'go'),sy=sysAuth();
  w.append(sec('Connect GitHub',h('p',{},phone()?'Only needed to have the same agents on your tablet. The key stays on this device and goes only to GitHub.':'Needed to share your agents with your phone. The key stays on this device and goes only to GitHub.'),sy&&h('button',{type:'button',class:'b go wide',onclick:e=>tryConnect(sysAuth(),e.currentTarget)},'Use the sign-in of The System on this device'),field('GitHub token',i),b,
   h('details',{},h('summary',{},'I have no token'),h('ol',{class:'steps'},h('li',{},h('a',{href:'https://github.com/settings/personal-access-tokens/new?name=Agents&description=Agents%20app&expires_in=366&contents=write',target:'_blank',rel:'noopener noreferrer'},'Open this page on GitHub'),' (sign in if it asks).'),h('li',{},'Under "Repository access" choose "Only select repositories", then system-sync.'),h('li',{},'Check that "Contents" says "Read and write".'),h('li',{},'Press "Generate token", copy it and paste it above.')))))}
 const pw=h('textarea',{rows:'3',value:(s.privateWords||[]).join('\n'),placeholder:'One per line: names, phone numbers, addresses…'});
 w.append(sec('Private words',h('p',{},'Agents and the free AI never see these words. If one would leave the app, you are asked first. Phone numbers, emails and keys are hidden by themselves.'),pw,btn('Save',()=>{saveSettings({privateWords:[...new Set(pw.value.split('\n').map(x=>x.trim()).filter(x=>x.length>1))].slice(0,200)});toast('Saved')},'sm')));
 const locked=!!(auth()||{}).e;w.append(sec('This device',line('App lock',locked?'On. It locks after 5 minutes in the background.':'Opens only with your own code.',store.tok?locked?btn('Switch off',()=>{LS.set('auth',JSON.stringify({p:JSON.stringify({t:store.tok,o:store.own})}));V.pin='';render()},'sm'):btn('Switch on',pinSheet,'sm'):h('small',{},'Connect first')),
  line('Forget this device','Removes the key and the copy on this device. GitHub keeps everything.',btn('Forget',()=>ask('Forget this device?',[...store.f.values()].some(e=>e.dirty)?'Some things here are not saved on GitHub yet. They would be lost.':'You can connect again at any time.','Forget',async()=>{const N=native();if(N)try{N.clearAuth(window.__agentsNonce)}catch(e){}await store.wipe();location.replace(location.pathname)},true),'danger sm'))));
 w.append(bgSec(sec,line),powerSec(sec,line),voiceSec(sec,line));
 w.append(sec('Good to know',h('ul',{},h('li',{},'The answers come from free AI models. They make mistakes, so check medical facts in your book.'),h('li',{},'What you write goes to free AI services. They may keep it and learn from it. Do not write passwords or patient names.'),h('li',{},'Agents never get your passwords and never pay. You do these steps yourself.'),h('li',{},'What an agent reads on a website or in a message also goes to the free AI service. Do not let it read bank or patient pages.'))));return w}
function bgSec(sec,line){if(!phone())return sec('Background work',h('p',{},lastPhone()?'Your phone does the background jobs and tasks. It was last here '+when(lastPhone())+'.':'Background jobs and scheduled tasks are done by the Android app on your phone. Install it there and connect it to the same GitHub.'));const i=info();
 return sec('Background work',line('Jobs and tasks when the app is closed',i.battery?'Ready. This phone does them, also for your tablet.':'Android needs your permission once. Otherwise it may stop your tasks.',i.battery?h('small',{},'Allowed'):btn('Allow',()=>{try{native().askBattery(window.__agentsNonce)}catch(e){}setTimeout(render,1500)},'sm go')),line('Notifications','For answers, reminders and permission questions.',i.notif?h('small',{},'Allowed'):btn('Allow',()=>perm('notif'),'sm')))}
const perm=async w=>{const r=await phoneCall({op:'perm',what:w});if(r.error)toast(r.error);render()};
function powerSec(sec,line){if(!phone())return sec('Phone powers',h('p',{},'Websites with your sign-in, messages, reminders and calls work on your Android phone. From here, use the switch "Do it on my phone" in a chat.'));const c=info().can||{};
 return sec('What agents may use on this phone',h('p',{},'An agent still asks you before it sends or changes anything.'),line('Browser for agents','You sign in there yourself. The agent never sees your password. Google does not allow its sign-in there.',btn('Open',()=>siteSheet(),'sm')),line('Contacts and SMS','To find a number by name and to send an SMS after your yes.',c.sms?h('small',{},'Allowed'):btn('Allow',()=>perm('sms'),'sm')),
  line('Read and answer messages','WhatsApp, Messenger and others, as they arrive.',c.messages?btn('Change',()=>perm('messages'),'sm'):btn('Allow',()=>sheet('Read and answer messages',[h('p',{},'Android opens a list. Switch on "Agents" there. New messages then stay on the phone until you ask an agent to read them.'),h('p',{},'If the switch is grey: open the phone settings, Apps, Agents, press the three dots at the top and choose "Allow restricted settings". Then try again.')],[btn('Cancel',close),btn('Open the list',()=>{close();perm('messages')},'go')]),'sm')))}
function siteSheet(){const u=h('input',{type:'url',placeholder:'For example: facebook.com',autocapitalize:'none',autocomplete:'off'});sheet('Browser for agents',[h('p',{},'Open a website and sign in there yourself. Your agents can then work on it, after your permission.'),field('Website',u)],[btn('Sign out everywhere',()=>ask('Sign out everywhere?','The browser for agents forgets all sign-ins on this phone.','Sign out',async()=>{const r=await phoneCall({op:'site.clear'});toast(r.error||'Done')},true),'danger'),btn('Open',()=>{let v=u.value.trim();if(!v)return u.focus();if(!/^https?:/i.test(v))v='https://'+v;close();phoneCall({op:'site.user',url:v}).then(r=>r.error&&toast(r.error))},'go')])}
function voiceSec(sec,line){const N=native();if(!N)return sec('Call by voice',h('p',{},'Calling "Agent" with a locked screen works only in the Android app. Here you can use the microphone button in a chat.'));let i={};try{i=JSON.parse(N.info(window.__agentsNonce)||'{}')}catch(e){}
 const call=(f,...a)=>{try{const r=N[f](window.__agentsNonce,...a);setTimeout(render,600);return r}catch(e){toast('This did not work on the phone.')}};
 return sec('Call by voice',line('Listen for "Agent"',i.wake?'On. It also listens when the screen is locked.':'Say "Agent" and then what you want.',sw(!!i.wake,v=>{call('setWake',v)},'Listen for Agent')),line('Wake word','The name you call. A clear English word works best.',btn(i.word||'agent',()=>wordSheet(i),'sm')),line('Answer when locked','Reads answers aloud although the screen is locked. Anyone near can hear them.',sw(i.lockAnswers!==false,v=>call('setVoice',JSON.stringify({lockAnswers:v})),'Answer when locked')),line('Say yes when locked','Lets you allow a message or a button by voice although the screen is locked. Anyone near could do it too.',sw(!!i.lockYes,v=>call('setVoice',JSON.stringify({lockYes:v})),'Say yes when locked')),line('Language I speak','',h('span',{class:'mini'},seg([['en-US','English'],['bn-BD','বাংলা']],i.lang||'en-US',v=>call('setVoice',JSON.stringify({lang:v}))))),line('Voice test','Say a sentence and hear the answer.',btn('Test',()=>call('testVoice'),'sm')),line('Battery','Stops the phone from switching the listening off.',i.battery?h('small',{},'Done'):btn('Allow',()=>call('askBattery'),'sm')),line('Side button','Make Agents the assistant of the phone.',btn('Open settings',()=>call('openAssistantSettings'),'sm')),i.error&&h('p',{class:'need'},String(i.error)),h('p',{class:'dim'},'Anyone near the phone can call it. Listening uses some battery.'))}

function wordSheet(i){const w=h('input',{maxlength:'20',value:i.word||'agent',autocapitalize:'none'});sheet('Wake word',[h('p',{},'One or two English words, for example "agent" or "hey agent". Very short words wake it by mistake.'),w],[btn('Cancel',close),btn('Save',()=>{const v=w.value.trim().toLowerCase();if(!/^[a-z][a-z' ]{3,}$/.test(v))return toast('Use English letters, at least 4.');try{native().setWake(window.__agentsNonce,!!i.wake,v)}catch(e){toast('This did not work on the phone.')}close();setTimeout(render,600)},'go')])}

/* ---------- frame ---------- */
const TABS=[['agents','agents','Agents'],['tasks','tasks','Tasks'],['files','files','Files'],['safe','safe','Safety']];
function go(t){V.tab=t;if(t!=='agents')V.agent=matchMedia('(min-width:860px)').matches?V.agent:null;render()}
function nav(){const need=agents().some(a=>asksOf(a.id).length);return h('nav',{class:'nav'},TABS.map(([t,i,n])=>h('button',{type:'button',class:V.tab===t?'on':'','aria-current':V.tab===t?'page':null,onclick:()=>{if(t==='agents'&&V.tab==='agents')V.agent=null;go(t)}},ic(i),h('span',{},n),t==='agents'&&need&&h('i',{class:'dot'}))))}
function render(){if(V.locked)return;const app=$('#app'),y={};for(const p of document.querySelectorAll('.pane:not(.chat)'))y[p.dataset.t]=p.scrollTop;const wide=matchMedia('(min-width:860px)').matches;
 const keep=$('.chat'),a=V.tab==='agents'&&V.agent?agent(V.agent):null;if(V.agent&&!agent(V.agent))V.agent=null;app.className='t-'+V.tab+(a?' inchat':'');
 const mk=(t,f)=>{const p=f();p.dataset.t=t;return p};const k=[];
 if(V.tab==='agents'){if(!a||wide)k.push(mk('agents',agentsPane));if(a){if(keep&&keep.dataset.id===a.id&&keep.dataset.v===String(a.updated)){k.push(keep);setTimeout(()=>drawMsgs(a.id),0)}else{const c=chatPane(a);c.dataset.v=String(a.updated);k.push(c)}}else if(wide)k.push(h('div',{class:'pane blank'},h('p',{},agents().length?'Choose an agent on the left.':'Your chat appears here.')))}
 else k.push(mk(V.tab,{tasks:tasksPane,files:filesPane,safe:safePane}[V.tab]));
 const f=document.activeElement,inChat=f&&keep&&keep.contains(f),mb=keep&&keep.querySelector('.msgs'),mt=mb?mb.scrollTop:0,end=mb&&mb.scrollHeight-mt-mb.clientHeight<90;app.replaceChildren(nav(),h('main',{},k));if(mb)mb.scrollTop=end?mb.scrollHeight:mt;if(inChat&&document.contains(f))f.focus();for(const p of document.querySelectorAll('.pane:not(.chat)'))if(y[p.dataset.t])p.scrollTop=y[p.dataset.t]}
let rT=0;function refresh(id){tempo();if(id&&V.agent===id)drawMsgs(id);clearTimeout(rT);rT=setTimeout(()=>{if(V.locked)return;const typing=document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)&&!document.activeElement.closest('.chat,.scrim');if(!typing&&V.tab!=='safe'||V.tab==='safe'&&!typing)render()},250)}
store.on(p=>{if(/^(agents|tasks|chat|mem)\/|^settings\.json$/.test(p))tell();if(p.startsWith('inbox/')&&phone()&&store.json(p))kick();const m=/^(chat|run|asks)\/([^/]+?)\.json$/.exec(p);if(p==='settings.json'&&settings().stopAll)Object.keys(live).forEach(stopAgent);refresh(m&&m[1]!=='asks'?m[2]:V.agent)});

/* ---------- lock ---------- */
let tries=+(LS.get('tries')||0),until=+(LS.get('until')||0),hidAt=0;
function lock(){V.locked=true;V.pin='';store.tok='';clearTimeout(store.timer);close();const i=h('input',{type:'password',autocomplete:'current-password',class:'big','aria-label':'Your code'});const b=btn('Open',go1,'go');
 async function go1(){const w=until-Date.now();if(w>0)return toast('Too many tries. Wait '+Math.ceil(w/1000)+' seconds.');b.disabled=true;try{const o=JSON.parse(await unseal(auth().e,i.value));V.pin=i.value;tries=0;LS.set('tries',null);LS.set('until',null);V.locked=false;store.use(o.t,o.o);voiceAuth();render()}
  catch(e){tries++;LS.set('tries',String(tries));if(tries>=5){until=Date.now()+Math.min(36e5,3e4*2**(tries-5));LS.set('until',String(until))}i.value='';toast('Not right.'+(tries>=5?' Please wait a little.':''));b.disabled=false}}
 i.addEventListener('keydown',e=>{if(e.key==='Enter')go1()});
 $('#app').className='';$('#app').replaceChildren(h('form',{class:'lock',onsubmit:e=>{e.preventDefault()}},h('img',{src:'./icon180.png',alt:'',width:'84',height:'84'}),h('h1',{},'Agents is locked'),i,b,h('button',{type:'button',class:'lk',onclick:()=>ask('Forgot the code?','This device forgets the key and its copy. Then you connect again. GitHub keeps everything.','Start new',async()=>{await store.wipe();location.replace(location.pathname)},true)},'I forgot the code')));setTimeout(()=>i.focus(),50)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')hidAt=Date.now();else if(hidAt&&Date.now()-hidAt>3e5&&!V.locked&&(auth()||{}).e&&!Object.keys(live).length)lock()});

/* ---------- start ---------- */
matchMedia('(min-width:860px)').addEventListener('change',()=>render());
addEventListener('agents-native',()=>{voiceAuth();logs();tell();if(!V.locked)render()});
/* quick talks by voice come into the chat */
function logs(){const N=native();if(!N||!N.takeLogs)return;try{for(const j of JSON.parse(N.takeLogs(window.__agentsNonce)||'[]'))for(const m of j.messages||[])store.say(j.agentId,m)}catch(e){}}
addEventListener('agents-native-change',()=>{logs();if(V.tab==='safe'&&!V.locked)render()});
addEventListener('keydown',e=>{if(e.key==='Escape')close()});
addEventListener('agents-open',e=>{const id=e.detail;if(!V.locked&&id&&agent(id))openAgent(id)});
window.agentsBack=()=>{if($('#layer').childElementCount){close();return true}if(V.agent&&!matchMedia('(min-width:860px)').matches){V.agent=null;render();return true}if(V.tab!=='agents'){go('agents');return true}return false};
(async()=>{const pm=/[#&]pair=([A-Za-z0-9_-]{40,})/.exec(location.hash);if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 await store.init();const a=auth();if(a&&a.e)lock();else{if(a&&a.p){const o=JSON.parse(a.p);store.use(o.t,o.o)}render();if(pm)pairOpen(pm[1])}voiceAuth();tempo();
 try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
 if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{})})().catch(e=>{$('#app').textContent='Agents could not start: '+e.message});
