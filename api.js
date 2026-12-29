(function(){
'use strict';
const inflight=new Map();
let queue=Promise.resolve();
let blockedUntil=0;
const hash=value=>{let h=2166136261;for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16);};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function readCache(key,ttlMs){
 try{const raw=localStorage.getItem(key);if(!raw)return null;const item=JSON.parse(raw);if(!item||Date.now()-item.savedAt>ttlMs){localStorage.removeItem(key);return null;}return item.data;}catch(_){return null;}
}
function writeCache(key,data){
 try{localStorage.setItem(key,JSON.stringify({savedAt:Date.now(),data}));}catch(_){}
}
async function execute(url,options){
 const retries=Number.isInteger(options.retries)?options.retries:3;
 const timeoutMs=options.timeoutMs||45000;
 let lastError;
 for(let attempt=0;attempt<=retries;attempt++){
  const wait=Math.max(0,blockedUntil-Date.now());if(wait)await sleep(wait);
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   const response=await fetch(url,{headers:{Accept:'application/json'},signal:controller.signal});
   if(response.ok){
    const data=await response.json();
    if(options.cacheKey&&options.ttlMs)writeCache(options.cacheKey,data);
    return data;
   }
   const status=response.status;
   if(![429,500,502,503,504].includes(status)||attempt===retries)throw new Error('HTTP '+status);
   const header=response.headers.get('Retry-After');
   let delay=header?(Number.isFinite(Number(header))?Number(header)*1000:Math.max(0,Date.parse(header)-Date.now())):2000*Math.pow(2,attempt);
   delay=Math.min(60000,Math.max(1000,delay));
   blockedUntil=Math.max(blockedUntil,Date.now()+delay);
   if(typeof options.onRetry==='function')options.onRetry({status,attempt:attempt+1,delayMs:delay});
   lastError=new Error('HTTP '+status+' · '+Math.ceil(delay/1000)+'초 후 재시도 ('+(attempt+1)+'/'+retries+')');
  }catch(error){
   lastError=error;
   if(error&&error.name==='AbortError'&&attempt<retries){blockedUntil=Math.max(blockedUntil,Date.now()+1500*Math.pow(2,attempt));}
   else if(error&&/^HTTP /.test(error.message||'')){if(attempt>=retries)throw error;}
   else if(attempt>=retries)throw error;
   else {const delay=1000*Math.pow(2,attempt);blockedUntil=Math.max(blockedUntil,Date.now()+delay);if(typeof options.onRetry==='function')options.onRetry({status:0,attempt:attempt+1,delayMs:delay});}
  }finally{clearTimeout(timeout);}
 }
 throw lastError||new Error('데이터 요청에 실패했습니다.');
}
function fetchJson(url,options={}){
 const cacheKey=options.cacheKey||('ce_api_v1_'+hash(url));
 const ttlMs=options.ttlMs||0;
 if(ttlMs){const cached=readCache(cacheKey,ttlMs);if(cached!==null)return Promise.resolve(cached);}
 if(inflight.has(url))return inflight.get(url);
 const task=queue.then(()=>execute(url,{...options,cacheKey,ttlMs}));
 queue=task.catch(()=>{});
 inflight.set(url,task);
 task.finally(()=>{if(inflight.get(url)===task)inflight.delete(url);}).catch(()=>{});
 return task;
}
window.ClimateAPI={fetchJson,clearMemoryCache:function(){inflight.clear();}};
})();