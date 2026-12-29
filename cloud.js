// 雲端備份（Cloudflare Worker + D1）。連不上就降級：資料照樣存在這台裝置，下次再傳。
// 沒有登入：第一次開啟時產生隨機的匿名 ID，放在 X-User-Id 標頭（不放網址）。
// 只上傳白名單欄位：不存姓名、電話、精確位置，也不存聊天紀錄。
(function(){
'use strict';
// 上傳哪些欄位（其他一律不送）
const KEEP=['cap','weekly','maxEta','avoid','noSpicy','oily','likes','stores','spent','n','week','last','seq','place','next','tt','rules','orders'];
const UID_KEY='fantuan-uid';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function uuid(){
  if(globalThis.crypto&&crypto.randomUUID)return crypto.randomUUID();
  const b=new Uint8Array(16);(globalThis.crypto||require('crypto').webcrypto).getRandomValues(b);
  b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`}
const pick=S=>{const o={};for(const k of KEEP)if(S&&S[k]!==undefined)o[k]=S[k];return o};

function create({base='',fetch:f=globalThis.fetch&&globalThis.fetch.bind(globalThis),storage,timeout=4000,chatTimeout=Math.max(timeout*2,10000),onStatus=()=>{},onAi=()=>{}}){
  // status：local＝沒設定雲端、online＝已同步、offline＝連不上（降級）
  let status=base?'connecting':'local',lastError='',aiStatus=base?'unknown':'off';
  const setAi=s=>{if(s!==aiStatus){aiStatus=s;onAi(s)}};
  const set=s=>{if(s!==status){status=s;onStatus(s)}};
  function id(){let u=storage.getItem(UID_KEY);if(!u||!UUID.test(u)){u=uuid();storage.setItem(UID_KEY,u)}return u}
  async function call(method,path,body,ms=timeout){
    const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
    try{const r=await f(base+path,{method,headers:{'Content-Type':'application/json','X-User-Id':id()},body:body?JSON.stringify(body):undefined,signal:c.signal});
      const j=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(j.error||'HTTP '+r.status);return j}
    finally{clearTimeout(t)}}
  // 失敗一律降級，不丟錯給畫面
  async function safe(fn){if(!base){set('local');return false}
    try{const r=await fn();set('online');lastError='';return r}catch(e){lastError=e&&e.message||String(e);set('offline');return false}}
  // 上傳這台的狀態（updated_at＝這台最後存檔時間）
  const push=S=>safe(async()=>{await call('PUT','/api/state',{updated_at:S.savedAt||Date.now(),state:pick(S)});return true});
  // 開啟時：雲端比較新 → 回傳雲端的；這台比較新 → 傳上去，回傳 null
  async function pull(local){const r=await safe(()=>call('GET','/api/state'));
    if(!r)return null;
    if(r.state&&r.updated_at>(local.savedAt||0))return {...pick(r.state),savedAt:r.updated_at};
    if(local.savedAt)await push(local);
    return null}
  const feedback=fb=>safe(async()=>{await call('POST','/api/feedback',{taskID:String(fb.taskID||''),text:String(fb.text||'').slice(0,200)});return true});
  // 一鍵清除：雲端刪成功才換新 ID；沒網路就照實回報沒刪掉
  async function clear(){const ok=await safe(async()=>{await call('DELETE','/api/me');return true});
    if(ok)storage.removeItem(UID_KEY);return ok}
  // 問 AI（需求對話）：連不上、逾時、格式不對 → 回 null，畫面改用關鍵字比對
  async function chat(payload){if(!base)return null;
    try{const j=await call('POST','/api/chat',payload,chatTimeout);
      if(!j||!j.ok||!j.data||typeof j.data!=='object')throw new Error(j&&j.error||'AI 沒有回 JSON');
      setAi('on');return j.data}
    catch(e){lastError=e&&e.name==='AbortError'||/abort/i.test(e&&e.message)?`AI 超過 ${chatTimeout/1000} 秒沒回應`:e&&e.message||String(e);setAi('off');return null}}
  // 讀課表：上傳圖片（base64）或 .xlsx，回 {rows} 或 {error}；不會拋錯
  async function timetable(payload){if(!base)return {error:'沒有連上雲端，沒辦法用 AI 讀課表；可以先手動填下一堂課'};
    try{const j=await call('POST','/api/timetable',payload,60000);
      if(!j||!j.ok||!Array.isArray(j.rows))throw new Error(j&&j.error||'AI 沒有回課表');return {rows:j.rows,model:j.model}}
    catch(e){return {error:e&&e.name==='AbortError'||/abort/i.test(e&&e.message)?'AI 超過 60 秒沒回應，等一下再試':e&&e.message||String(e)}}}
  return {id,push,pull,feedback,clear,chat,timetable,get status(){return status},get aiStatus(){return aiStatus},get lastError(){return lastError}}}

const Cloud={create,pick,KEEP};
if(typeof module!=='undefined')module.exports=Cloud;
globalThis.Cloud=Cloud;
})();
