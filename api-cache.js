(function(){
"use strict";
if(window.ClimateDataManager)return;
const memory=new Map(),inflight=new Map(),queue=[];
let active=0;
const MAX_CONCURRENT=2,RETRYABLE=new Set([429,500,502,503,504]);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function readCache(key){
 if(!key)return null;
 const hit=memory.get(key);if(hit&&hit.expires>Date.now())return hit.value;
 try{
  const raw=localStorage.getItem("ce_shared_api_v1_"+key);
  if(!raw)return null;
  const item=JSON.parse(raw);
  if(!item||item.expires<=Date.now()){localStorage.removeItem("ce_shared_api_v1_"+key);return null;}
  memory.set(key,item);return item.value;
 }catch(e){return null;}
}
function writeCache(key,value,ttlMs){
 if(!key||!ttlMs)return;
 const item={value,expires:Date.now()+ttlMs};memory.set(key,item);
 try{localStorage.setItem("ce_shared_api_v1_"+key,JSON.stringify(item));}catch(e){}
}
function enqueue(task){
 return new Promise((resolve,reject)=>{
  queue.push({task,resolve,reject});pump();
 });
}
function pump(){
 while(active<MAX_CONCURRENT&&queue.length){
  const job=queue.shift();active++;
  Promise.resolve().then(job.task).then(job.resolve,job.reject).finally(()=>{active--;pump();});
 }
}
async function perform(url,options,label){
 let lastError;
 for(let attempt=0;attempt<4;attempt++){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),60000);
  let response;
  try{response=await fetch(url,{...options,signal:controller.signal});}
  catch(error){lastError=error;}
  finally{clearTimeout(timeout);}
  if(response&&response.ok)return response;
  const status=response&&response.status;
  if(status&&!RETRYABLE.has(status))throw new Error(label+" HTTP "+status);
  if(attempt===3)throw new Error(status?label+" HTTP "+status:(lastError&&lastError.name==="AbortError"?label+" 응답 시간 초과":label+" 네트워크 연결 실패"));
  let retryAfter=0;
  if(response){
   const header=response.headers.get("Retry-After");
   if(header){const seconds=Number(header);retryAfter=Number.isFinite(seconds)?seconds*1000:Math.max(0,Date.parse(header)-Date.now());}
  }
  const backoff=[3000,7000,15000][attempt];
  const wait=Math.min(60000,Math.max(retryAfter,backoff)+Math.floor(Math.random()*900));
  await sleep(wait);
 }
 throw lastError||new Error(label+" 요청 실패");
}
async function json(url,config={}){
 const key=config.cacheKey||null,cached=readCache(key);
 if(cached!==null)return cached;
 const requestKey=key||url;
 if(inflight.has(requestKey))return inflight.get(requestKey);
 const promise=enqueue(async()=>{
  const secondCheck=readCache(key);if(secondCheck!==null)return secondCheck;
  const response=await perform(url,config.options||{},config.label||"외부 데이터 API");
  const data=await response.json();
  writeCache(key,data,config.ttlMs||0);
  return data;
 });
 inflight.set(requestKey,promise);
 try{return await promise;}finally{if(inflight.get(requestKey)===promise)inflight.delete(requestKey);}
}
window.ClimateDataManager={json,limits:{maxConcurrent:MAX_CONCURRENT},clearMemory:function(){memory.clear();}};
})();