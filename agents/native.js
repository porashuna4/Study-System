/* The way from the page to the Android app. In a normal browser everything here answers "not there". */
const wait=new Map();let nr=0;
export const native=()=>window.AndroidAgents&&window.__agentsNonce?window.AndroidAgents:null;
export const nonce=()=>window.__agentsNonce;
export const info=()=>{const N=native();if(!N)return {};try{return JSON.parse(N.info(nonce())||'{}')}catch(e){return {}}};
window.agentsReply=(id,json)=>{const w=wait.get(id);if(!w)return;wait.delete(id);clearTimeout(w.t);let r;try{r=typeof json==='string'?JSON.parse(json):json}catch(e){r={error:'The phone gave no clear answer.'}}w.ok(r)};
export const phoneCall=o=>new Promise(ok=>{const N=native();if(!N||!N.phone)return ok({error:'This works only in the Android app.'});const id='r'+(++nr)+Math.random().toString(36).slice(2,7);
 wait.set(id,{ok,t:setTimeout(()=>{wait.delete(id);ok({error:'The phone did not answer in time.'})},o.op==='site.show'?66e4:o.op==='perm'?12e4:6e4)});
 try{N.phone(nonce(),id,JSON.stringify(o))}catch(e){wait.delete(id);ok({error:'The phone could not do this.'})}});
export const ready=ms=>new Promise(ok=>{if(native())return ok(true);const t=setTimeout(()=>ok(!!native()),ms);addEventListener('agents-native',()=>{clearTimeout(t);ok(true)},{once:true})});
