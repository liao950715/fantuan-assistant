// 自動檢查：文件「先寫好的檢查清單」的 16 條，再加幾條補充。
// 用法：node tests.js　或打開 test.html
(function(){
const Core = typeof module!=='undefined' && typeof require!=='undefined' ? require('./core.js') : globalThis.Core;
const results=[];
function check(part, name, fn){
  try{ fn(); results.push({part,name,ok:true}); }
  catch(e){ results.push({part,name,ok:false,err:e&&e.message||String(e)}); }
}
function ok(c, msg){ if(!c) throw new Error(msg||'不成立'); }
function eq(a, b, msg){ if(JSON.stringify(a)!==JSON.stringify(b)) throw new Error((msg||'')+` 得到 ${JSON.stringify(a)}，應該是 ${JSON.stringify(b)}`); }
const T=(h,m=0)=>h*60+m;

// 牛肉麵故事：15:00 在宿舍，17:00 有事，所以 16:40 前要吃到
const DEMO=()=>Core.rows(Core.DEMO_STORES);
const PREFS={cap:150, avoid:['香菜'], noSpicy:false, likes:{}, stores:{}, maxEta:60};
const STORY_NEED=()=>Core.need('嗯，我其實想吃一點熱的，飯跟麵都可。',{place:'宿舍', deadline:T(16,40), now:T(15), prefs:PREFS});
const solveStory=(need, extra={})=>Core.solve(need,{data:DEMO(), now:T(15), prefs:PREFS, rules:[], orders:[], weather:{kind:''}, ...extra});
const LIU_ORDER={taskID:'T1001', store:'劉阿豪牛肉麵', items:['紅燒牛肉麵','冬瓜茶（今日加送）']};

// ── 智慧鬧鐘 ──
check('智慧鬧鐘','吃飯時間到了，100 分鐘後要上課 → 會開口，最晚吃到的時間是上課前 20 分鐘',()=>{
  const r=Core.alarm({now:T(11,30), nextEvent:T(13,10), place:'中原大學'});
  ok(r.speak,'沒有開口');
  eq(r.wake.deadline,'12:50','最晚時間');
  eq(r.wake.at,'11:30','啟動時間');
  eq(r.wake.place,'中原大學','地點');
});
check('智慧鬧鐘','這一餐已經有訂單在送 → 不再開口',()=>{
  const r=Core.alarm({now:T(11,30), place:'中原大學', active:true});
  ok(!r.speak,'不該開口');
});
check('智慧鬧鐘','（補充）預設 11:30 午餐、18:30 晚餐；下午三點不開口，同一餐只問一次',()=>{
  ok(Core.alarm({now:T(18,30), place:'x'}).speak,'18:30 應該開口');
  ok(!Core.alarm({now:T(15), place:'x'}).speak,'15:00 不該開口');
  const k=Core.alarm({now:T(11,40), place:'x'}).key;
  ok(!Core.alarm({now:T(11,50), place:'x', asked:k}).speak,'同一餐問過就不再問');
});
check('智慧鬧鐘','（補充）按「現在就叫我」→ 任何時間都開口',()=>{
  ok(Core.alarm({now:T(15), place:'宿舍', nextEvent:T(17), force:true}).speak);
  eq(Core.alarm({now:T(15), place:'宿舍', nextEvent:T(17), force:true}).wake.deadline,'16:40');
});

// ── 需求對話 ──
check('需求對話','「想吃一點熱的，飯跟麵都可」→ 記成要熱的、飯或麵',()=>{
  const n=STORY_NEED();
  eq(n.hot,true,'熱的'); eq(n.staples,['飯','麵'],'飯或麵');
  eq(n.deliverTo,'宿舍'); eq(n.deadline,'16:40'); eq(n.noEat,['香菜']);
});
check('需求對話','「150 元內」→ 記成最多花 150 元',()=>{
  const n=Core.need('150 元內',{place:'x', now:T(12), prefs:{...PREFS,cap:200}});
  eq(n.maxTotal,150);
});

// ── 解決方案 ──
check('解決方案','餐點加運費超過預算 → 不推薦，並記下原因',()=>{
  const r=solveStory({...STORY_NEED(), maxTotal:120});
  ok(!r.proposals.some(p=>p.total>120),'有超過 120 的推薦');
  const out=r.out.find(x=>x.store==='劉阿豪牛肉麵');
  ok(out&&/超過/.test(out.why),'劉阿豪 140 元應該因為超過預算被排除，原因：'+(out&&out.why));
});
check('解決方案','餐點裡有使用者不吃的東西 → 不推薦',()=>{
  const r=solveStory(STORY_NEED());
  ok(!r.proposals.some(p=>p.store==='越南河粉'),'有香菜的越南河粉被推薦了');
  ok(/香菜/.test(r.out.find(x=>x.store==='越南河粉').why));
});
check('解決方案','店沒開，或送到時已經超過最晚時間 → 不推薦',()=>{
  const r=solveStory({...STORY_NEED(), deadline:'15:12'});
  ok(!r.proposals.some(p=>p.store==='家常便當'),'沒開的店被推薦');
  ok(r.proposals.every(p=>p.etaMinutes<=12),'有趕不上的店被推薦');
  ok(/沒開|營業/.test(r.out.find(x=>x.store==='家常便當').why));
});
check('解決方案','條件太嚴，一家都不剩 → 說明原因和怎麼放寬，不出錯',()=>{
  const r=solveStory({...STORY_NEED(), maxTotal:30});
  eq(r.proposals.length,0,'應該沒有推薦');
  ok(r.relax && r.relax.length>5,'沒有說明怎麼放寬');
});
check('解決方案','輸入牛肉麵故事的條件 → 推薦有店名、餐點、總價、幾分鐘到、理由',()=>{
  const p=solveStory(STORY_NEED()).proposals[0];
  ok(p,'沒有推薦');
  for(const k of ['store','items','total','etaMinutes','reasons']) ok(p[k]!==undefined&&p[k]!==''&&p[k]!==null,'缺 '+k);
  eq(p.store,'劉阿豪牛肉麵','（全班故事是劉阿豪）');
  eq(p.total,140); eq(p.etaMinutes,15);
  ok(/冬瓜茶/.test(p.items),'今日加送的冬瓜茶要列出來');
});

// ── 代理人 ──
const CONSENT={item:'劉阿豪牛肉麵｜紅燒牛肉麵＋冬瓜茶（今日加送）', maxTotal:140};
check('代理人','結帳時價格比使用者同意的高 → 不付錢，回頭再問',()=>{
  const r=Core.place(CONSENT,{item:CONSENT.item,total:160},1);
  ok(!r.ok,'不該下單'); ok(/160/.test(r.reason)&&/140/.test(r.reason),'原因要講兩個金額');
  ok(Core.place(CONSENT,{item:'別的東西',total:100},1).ok===false,'內容不同也不該下單');
});
check('代理人','訂單進度只能照順序；每張訂單都有編號',()=>{
  let o=Core.place(CONSENT,{item:CONSENT.item,total:140},1).order;
  eq(o.taskID,'T1001'); eq(o.state,'已下單'); eq(o.total,140); eq(o.item,CONSENT.item);
  const seen=[o.state]; while(o.state!=='已送達'){o=Core.advance(o);seen.push(o.state)}
  eq(seen,['已下單','店家已接單','製作中','外送員已取餐','配送中','已送達']);
  let threw=false; try{Core.advance(o)}catch(e){threw=true} ok(threw,'送達後不能再往前');
});
check('代理人','店家開始做了才取消 → 不能取消，並說明原因',()=>{
  let o=Core.place(CONSENT,{item:CONSENT.item,total:140},1).order;
  o=Core.advance(Core.advance(o)); eq(o.state,'製作中');
  const r=Core.cancel(o); ok(!r.ok); ok(/製作/.test(r.reason));
});
check('代理人','店家接單前取消 → 取消成功，不算進這週花的錢',()=>{
  const o=Core.place(CONSENT,{item:CONSENT.item,total:140},1).order;
  const r=Core.cancel(o); ok(r.ok); eq(r.order.state,'已取消');
  eq(Core.spent([r.order,{...o,taskID:'T1002',state:'已送達',total:100}]),100);
});

// ── 智慧學習 ──
check('智慧學習','「冬瓜茶太甜」→ 一條只針對那家店冬瓜茶的規則，不影響別家',()=>{
  const r=Core.learn({taskID:'T1001',text:'這個冬瓜茶有點爛，太甜了'},LIU_ORDER);
  eq(r.rules.length,1); const x=r.rules[0];
  eq(x.store,'劉阿豪牛肉麵'); eq(x.object,'冬瓜茶'); eq(x.rule,'太甜，下次選半糖');
  const other=solveStory(STORY_NEED(),{rules:r.rules}).proposals.filter(p=>p.store!=='劉阿豪牛肉麵');
  ok(other.every(p=>!/冬瓜茶|半糖/.test(p.reasons)),'別家的理由不該提到');
});
check('智慧學習','有了規則再推薦 → 理由會提到，內容跟著調整',()=>{
  const rules=Core.learn({taskID:'T1001',text:'冬瓜茶太甜'},LIU_ORDER).rules;
  const p=solveStory(STORY_NEED(),{rules}).proposals.find(p=>p.store==='劉阿豪牛肉麵');
  ok(/冬瓜茶/.test(p.reasons)&&/半糖/.test(p.reasons),'理由：'+p.reasons);
  ok(p.notes.includes('冬瓜茶半糖'),'備註要自動加上半糖');
});
check('智慧學習','刪掉一條規則 → 下次推薦不再用它',()=>{
  const rules=Core.learn({taskID:'T1001',text:'冬瓜茶太甜'},LIU_ORDER).rules;
  const left=Core.removeRule(rules,rules[0].id); eq(left.length,0);
  const p=solveStory(STORY_NEED(),{rules:left}).proposals.find(p=>p.store==='劉阿豪牛肉麵');
  ok(!/半糖/.test(p.reasons)&&!p.notes.length);
});
check('智慧學習','（補充）認得太甜、太辣、太鹹、太慢、份量太少、很好吃',()=>{
  const k=t=>Core.learn({taskID:'T1',text:t},LIU_ORDER).rules.map(r=>r.kind);
  eq(k('太辣了'),['spicy']); eq(k('牛肉麵太鹹'),['salty']); eq(k('等好久，太慢了'),['slow']);
  eq(k('份量太少'),['small']); eq(k('很好吃'),['good']); eq(k('太甜'),['sweet']);
  eq(Core.learn({taskID:'T1',text:'牛肉麵太鹹'},LIU_ORDER).rules[0].object,'紅燒牛肉麵');
  eq(Core.learn({taskID:'T1',text:'太慢了'},LIU_ORDER).rules[0].object,'外送');
});
check('智慧學習','（補充）認不出來 → 照實說「我先記下原話」，不亂改推薦',()=>{
  const r=Core.learn({taskID:'T1',text:'包裝有點醜'},LIU_ORDER);
  eq(r.rules.length,0); ok(r.raw); ok(/我先記下原話/.test(r.say));
  ok(!/很好吃/.test(Core.learn({taskID:'T1',text:'不好吃'},LIU_ORDER).rules.map(x=>x.rule).join()),'「不好吃」不能當成很好吃');
});

// ── 輸出 ──
const pass=results.filter(r=>r.ok).length;
if(typeof module!=='undefined' && require.main===module){
  for(const r of results) console.log(`${r.ok?'通過':'不通過'}  [${r.part}] ${r.name}${r.ok?'':'\n        → '+r.err}`);
  console.log(`\n${pass}／${results.length} 通過`);
  process.exitCode = pass===results.length?0:1;
}
globalThis.TEST_RESULTS=results;
})();
