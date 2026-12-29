// 自動檢查：文件「先寫好的檢查清單」的 16 條，再加幾條補充。
// 用法：node tests.js　或打開 test.html
(function(){
const NODE=typeof module!=='undefined' && typeof require!=='undefined';
const Core = NODE ? require('./core.js') : globalThis.Core;
const Cloud = NODE ? require('./cloud.js') : globalThis.Cloud;
const results=[],pending=[];
// 非同步的檢查（雲端）：先佔好位置，跑完再填結果
function acheck(part,name,fn){const r={part,name,ok:false,err:'還在跑'};results.push(r);
  pending.push(Promise.resolve().then(fn).then(()=>{r.ok=true;delete r.err},e=>{r.err=e&&e.message||String(e)}))}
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

// ═════ 1/1 階段 1：智慧鬧鐘升級（預測式＋決策守門員）═════
const A=(o)=>Core.alarm({place:'宿舍',...o});
check('階段1 鬧鐘','提前開口＝預估配送＋對話 5 分＋用餐 20 分，算式要講得出來',()=>{
  const r=A({now:T(11,30), nextEvent:T(13,10), eta:30});
  eq(r.lead.total,55,'30＋5＋20');
  ok(/30/.test(r.lead.text)&&/5/.test(r.lead.text)&&/20/.test(r.lead.text)&&/55/.test(r.lead.text),'算式：'+r.lead.text);
  // 12:15 有課：12:15−55＝11:20 就要開口，比 11:30 早
  ok(A({now:T(11,20), nextEvent:T(12,15), eta:30}).speak,'11:20 該開口');
  ok(!A({now:T(11,19), nextEvent:T(12,15), eta:30}).speak,'11:19 還太早');
});
check('階段1 鬧鐘','地點用下拉選單：系館比宿舍多算外送時間；下雨再多算',()=>{
  const dorm=A({now:T(11,30), nextEvent:T(13,10)}).lead.eta;
  const dept=Core.alarm({now:T(11,30), nextEvent:T(13,10), place:'系館'}).lead.eta;
  ok(dept>dorm,`系館 ${dept} 分應該比宿舍 ${dorm} 分久`);
  const rain=A({now:T(11,30), nextEvent:T(13,10), rain:true});
  ok(rain.lead.eta>dorm,'下雨要多算'); ok(/雨/.test(rain.why),'理由要提到下雨：'+rain.why);
  ok(Core.placeExtra('系館')>0 && Core.placeExtra('宿舍')===0);
});
check('階段1 鬧鐘','守門員①：空檔小於外送＋用餐 → 照樣提醒，但建議別叫外送、去超商',()=>{
  const r=A({now:T(12), nextEvent:T(12,25), eta:30});
  ok(r.speak,'要提醒'); eq(r.advice,'store'); ok(/超商/.test(r.why),r.why);
});
check('階段1 鬧鐘','守門員②：剩下的預算不夠最便宜的一餐 → 不叫外送，講兩個金額',()=>{
  const r=A({now:T(11,40), budgetLeft:60, minCost:95});
  ok(!r.speak); eq(r.advice,'skip'); ok(/60/.test(r.why)&&/95/.test(r.why),r.why);
  eq(Core.cheapest(DEMO(),T(15)),95,'展示店家最便宜一餐（不算飲料、沒開的不算）');
});
check('階段1 鬧鐘','守門員③：上一餐不到 2 小時、正在上課、已有訂單 → 靜音',()=>{
  ok(!A({now:T(12), lastMealAt:T(11,10)}).speak,'50 分鐘前才吃');
  ok(/吃過/.test(A({now:T(12), lastMealAt:T(11,10)}).why));
  ok(A({now:T(12), lastMealAt:T(9,30)}).speak,'2.5 小時前吃的，可以問');
  const c=A({now:T(11,40), schedule:[[T(10,10),T(12)]]});
  ok(!c.speak&&/上課/.test(c.why),'上課中：'+c.why);
  ok(!A({now:T(11,30), active:true}).speak);
});
check('階段1 鬧鐘','課表驅動：從課表找下一堂課，算最晚吃到的時間',()=>{
  const sch=[[T(8,10),T(10)],[T(13,10),T(15)]];
  eq(Core.nextFrom(sch,T(11)),T(13,10));
  eq(Core.nextFrom(sch,T(16)),null);
  eq(A({now:T(11,30), schedule:sch}).wake.deadline,'12:50');
});
check('階段1 鬧鐘','三個展示情境各自得到該有的判斷',()=>{
  const run=k=>{const s=Core.SCENARIOS[k];return Core.alarm({now:s.clock,place:s.place,schedule:s.schedule,rain:s.rain,
    lastMealAt:s.lastMealAt,budgetLeft:s.budgetLeft??Infinity,minCost:Core.cheapest(DEMO(),s.clock)})};
  const b=run('busy'); ok(b.speak&&b.advice==='store','滿堂趕課日要建議去超商：'+b.why);
  const r=run('rain'); ok(r.speak&&r.advice==='order'&&/雨/.test(r.why),'下雨要建議叫外送：'+r.why);
  const f=run('full'); ok(!f.speak&&/吃過/.test(f.why)&&/預算/.test(f.why),'剛吃飽又沒預算要靜音，兩個原因都講：'+f.why);
});
check('階段1 鬧鐘','系館的外送時間也用在推薦：etaMinutes 跟著變長',()=>{
  const a=solveStory(STORY_NEED()).proposals[0];
  const b=solveStory(STORY_NEED(),{extraEta:Core.placeExtra('系館')}).proposals.find(p=>p.store===a.store);
  eq(b.etaMinutes,a.etaMinutes+Core.placeExtra('系館'));
});

// ═════ 1/1 階段 3：解決方案升級（標準化評分＋模糊軟限制）═════
check('階段3 評分','標準化：最低→0、最高→1；大家一樣時都給 1（不影響排名）',()=>{
  eq(Core.minmax([10,20,30]),[0,0.5,1]); eq(Core.minmax([4.5,4.5]),[1,1]);
});
check('階段3 評分','權重：一般 35/25/20/10/10；趕時間時間拉到 50；省錢價格拉到 50；總和都是 100',()=>{
  const sum=w=>Math.round(Object.values(w).reduce((a,b)=>a+b,0));
  const n=Core.weights('normal'); eq(n,{pref:35,time:25,price:20,rating:10,variety:10}); eq(sum(n),100);
  const r=Core.weights('rush'); eq(r.time,50); eq(sum(r),100); ok(r.pref>r.price,'其他權重照原本比例縮');
  const s=Core.weights('save'); eq(s.price,50); eq(sum(s),100);
});
check('階段3 評分','自動判斷模式：說「趕」→趕時間、說「便宜」→省錢、牛肉麵故事→一般',()=>{
  eq(solveStory(STORY_NEED(),{text:'趕快，想吃熱的'}).mode,'rush');
  eq(solveStory(STORY_NEED(),{text:'便宜一點的'}).mode,'save');
  eq(solveStory(STORY_NEED(),{text:'嗯，我其實想吃一點熱的，飯跟麵都可。'}).mode,'normal');
  eq(solveStory({...STORY_NEED(),deadline:'15:40'}).mode,'rush','只剩 40 分鐘也算趕');
  const free=Core.need('想吃飯',{place:'宿舍',now:T(12),prefs:{}});
  eq(Core.solve(free,{data:DEMO(),now:T(12),text:'想吃飯'}).mode,'normal','沒有期限時 need() 填的預設時間不算趕');
});
check('階段3 評分','每個推薦都有 0~100 的分數和拆解，算得回總分',()=>{
  const ps=solveStory(STORY_NEED()).proposals; ok(ps.length>1);
  for(const p of ps){const x=p.parts;ok(x&&x.total>=-100&&x.total<=100,'分數範圍：'+JSON.stringify(x));
    const back=x.pref+x.time+x.price+x.rating+x.variety+x.penalty; ok(Math.abs(back-x.total)<0.2,`拆解加起來 ${back}≠${x.total}`)}
  for(let i=1;i<ps.length;i++)ok(ps[i-1].parts.total>=ps[i].parts.total,'要照分數排');
});
check('階段3 評分','油膩度 1~5：每道菜都有；炸的、排骨偏油，粥和沙拉不油',()=>{
  ok(DEMO().every(r=>r.oily>=1&&r.oily<=5)&&Core.rows(Core.STORES).every(r=>r.oily>=1&&r.oily<=5),'每道都要有');
  ok(Core.oily('排骨飯便當','飯')>=4); ok(Core.oily('雞排套餐','套餐')===5);
  ok(Core.oily('蔬菜粥','粥')<=2); ok(Core.oily('雞胸沙拉','沙拉')===1);
});
check('階段3 評分','「不喜歡太油但偶爾可以」：油膩度≥4 扣 15 分；近 5 餐都沒吃油的，只扣一半',()=>{
  const prefs={...PREFS,oily:'less'};
  const oilyOrder=[{status:'done',store:'老王炒飯',items:[{item:'蝦仁炒飯'}]}];
  const lightOrder=[{status:'done',store:'夏日涼麵',items:[{item:'麻醬涼麵'}]}];
  const find=r=>r.proposals.find(p=>p.store==='阿財滷肉飯');
  eq(find(solveStory(STORY_NEED(),{prefs,orders:oilyOrder})).parts.penalty,-15);
  eq(find(solveStory(STORY_NEED(),{prefs,orders:lightOrder})).parts.penalty,-7.5);
  eq(find(solveStory(STORY_NEED())).parts.penalty,0,'沒說不喜歡油就不扣');
  ok(/油/.test(find(solveStory(STORY_NEED(),{prefs,orders:oilyOrder})).reasons),'理由要講');
});
check('階段3 評分','全被濾光 → 依序放寬：預算 +15% → 冷熱不拘 → 飯麵不拘，並講出放寬了什麼',()=>{
  const nd={...STORY_NEED(),staples:['麵'],maxTotal:85};
  const r=Core.solveRelaxed(nd,{data:DEMO(),now:T(15),prefs:PREFS,rules:[],orders:[],weather:{kind:''}});
  eq(r.relaxed.length,2,'放寬預算還不夠，再放寬冷熱就夠了：'+JSON.stringify(r.relaxed));
  ok(/預算/.test(r.relaxed[0])&&/97/.test(r.relaxed[0]),r.relaxed[0]); ok(/冷熱/.test(r.relaxed[1]));
  eq(r.proposals[0].store,'夏日涼麵');
  const plain=Core.solveRelaxed(STORY_NEED(),{data:DEMO(),now:T(15),prefs:PREFS});
  eq(plain.relaxed,[],'有結果就不放寬'); eq(plain.proposals[0].store,'劉阿豪牛肉麵');
});
check('階段3 評分','放寬絕不碰不吃的食材：放到最寬也不會推有香菜的',()=>{
  const nd={...STORY_NEED(),maxTotal:300,staples:['麵'],hot:true};
  const r=Core.solveRelaxed({...nd,maxTotal:20},{data:DEMO(),now:T(15),prefs:PREFS});
  eq(r.proposals.length,0,'20 元放寬三步也不夠'); eq(r.relaxed.length,3); eq(r.need.noEat,['香菜']);
  ok(!r.relaxed.some(x=>/不吃|香菜/.test(x)));
  ok(r.relax&&r.relax.length>5,'最後還是要說怎麼辦');
  const all=Core.solveRelaxed({...nd,hot:false,staples:[]},{data:DEMO(),now:T(15),prefs:PREFS});
  ok(!all.proposals.some(p=>/香菜/.test(p.items)));
});

// ═════ 1/1 階段 5：智慧學習升級（信心度＋時間衰減）═════
const DAY=864e5,T0=Date.UTC(2027,0,1);
const learnAt=(t,at=T0)=>Core.learn({taskID:'T1001',text:t},LIU_ORDER,at).rules;
check('階段5 學習','單次抱怨 → 軟偏好，信心度 0.5，記下最後更新時間',()=>{
  const [r]=learnAt('冬瓜茶太甜');
  eq(r.confidence,0.5); eq(r.last_updated,T0); ok(!r.hard,'不是硬條件');
});
check('階段5 學習','明確指令「以後不要…」→ 硬條件，信心度 1.0，推薦直接排除',()=>{
  const [r]=learnAt('紅燒牛肉麵以後不要了');
  eq(r.confidence,1); ok(r.hard); eq(r.object,'紅燒牛肉麵'); eq(r.store,'劉阿豪牛肉麵');
  const soft=learnAt('冬瓜茶以後不要那麼甜'); ok(!soft[0].hard&&soft[0].kind==='sweet','「以後不要那麼甜」是嫌甜，不是不要');
  const res=solveStory(STORY_NEED(),{rules:[r]});
  ok(!res.proposals.some(p=>p.store==='劉阿豪牛肉麵'),'劉阿豪要被排除');
  ok(/以後不要/.test(res.out.find(x=>x.store==='劉阿豪牛肉麵').why));
});
check('階段5 學習','「以後不吃辣」→ 全部店家都適用的硬條件',()=>{
  const [r]=learnAt('以後不吃辣');
  eq(r.store,'全部'); eq(r.object,'辣'); ok(r.hard);
  const nd={...STORY_NEED(),hot:false,staples:[]};
  ok(solveStory(nd).proposals.some(p=>p.store==='麻辣燙小舖'),'沒規則時麻辣燙可以推');
  ok(!solveStory(nd,{rules:[r]}).proposals.some(p=>p.store==='麻辣燙小舖'),'有規則就不推');
});
check('階段5 學習','同一件事抱怨第 2 次 → 信心度升到 1.0，同一條規則，不會變兩條',()=>{
  let rules=Core.mergeRules([],learnAt('冬瓜茶太甜',T0));
  rules=Core.mergeRules(rules,learnAt('冬瓜茶還是太甜',T0+3*DAY));
  eq(rules.length,1); eq(rules[0].confidence,1); eq(rules[0].count,2); eq(rules[0].last_updated,T0+3*DAY);
  rules=Core.mergeRules(rules,learnAt('太慢了',T0+4*DAY));
  eq(rules.length,2,'不同的事是另一條');
});
check('階段5 學習','單次只微幅降權（還是推，備註半糖）；兩次以上加倍降權',()=>{
  const once=Core.mergeRules([],learnAt('冬瓜茶太甜'));
  const twice=Core.mergeRules(once,learnAt('冬瓜茶太甜'));
  const p1=solveStory(STORY_NEED(),{rules:once}).proposals, p2=solveStory(STORY_NEED(),{rules:twice}).proposals;
  const a=p1.find(p=>p.store==='劉阿豪牛肉麵'), b=p2.find(p=>p.store==='劉阿豪牛肉麵');
  eq(p1[0].store,'劉阿豪牛肉麵','說一次不直接封殺，還是第一名');
  ok(a.notes.includes('冬瓜茶半糖')&&b.notes.includes('冬瓜茶半糖'),'兩種都要自動填備註');
  ok(b.learned<a.learned&&a.learned<0,`兩次扣的要比一次多：${a.learned} vs ${b.learned}`);
  ok(/兩次|不只一次/.test(b.reasons),'理由要講說過不只一次：'+b.reasons);
});
check('階段5 學習','時間衰減：每過 30 天權重 ×0.8，低於 0.2 自動歸檔；硬條件不衰減',()=>{
  const [soft]=learnAt('冬瓜茶太甜'), [hard]=learnAt('以後不吃辣');
  eq(Core.decay(soft,T0+29*DAY).weight,0.5);
  eq(Core.decay(soft,T0+30*DAY).weight,0.4);
  eq(Core.decay(soft,T0+120*DAY).archived,false,'0.5×0.8⁴＝0.205 還在');
  eq(Core.decay(soft,T0+150*DAY).archived,true,'0.5×0.8⁵＝0.164 歸檔');
  eq(Core.decay({...soft,confidence:1},T0+210*DAY).archived,false);
  eq(Core.decay({...soft,confidence:1},T0+240*DAY).archived,true);
  eq(Core.decay(hard,T0+999*DAY).weight,1);
  ok(/減弱/.test(Core.decay(soft,T0+45*DAY).status)&&/歸檔/.test(Core.decay(soft,T0+150*DAY).status));
});
check('階段5 學習','歸檔的規則不再影響推薦；還在的權重變小，扣分跟著變小',()=>{
  const rules=Core.mergeRules([],learnAt('冬瓜茶太甜'));
  const act=d=>Core.activeRules(rules,T0+d*DAY);
  eq(act(150).length,0,'歸檔了');
  const p=solveStory(STORY_NEED(),{rules:act(150)}).proposals.find(p=>p.store==='劉阿豪牛肉麵');
  ok(!p.notes.length&&!/半糖/.test(p.reasons),'歸檔後不再備註');
  const fresh=solveStory(STORY_NEED(),{rules:act(0)}).proposals.find(p=>p.store==='劉阿豪牛肉麵').learned;
  const old=solveStory(STORY_NEED(),{rules:act(90)}).proposals.find(p=>p.store==='劉阿豪牛肉麵').learned;
  ok(old>fresh,`90 天後扣得比較少：${fresh} → ${old}`);
});

// ═════ 1/1 階段 4：代理人可視化＋異常狀態模擬 ═════
check('階段4 代理人','結帳預覽逐項核對：內容一致、金額沒超過，全部打勾才能付款',()=>{
  const v=Core.preview(CONSENT,{item:CONSENT.item,total:140});
  ok(v.ok); eq(v.checks.length,2); ok(v.checks.every(c=>c.ok)); ok(/140/.test(v.checks[1].text));
  const over=Core.preview(CONSENT,{item:CONSENT.item,total:160});
  ok(!over.ok&&!over.checks[1].ok&&/160/.test(over.checks[1].text)&&/140/.test(over.checks[1].text));
  ok(!Core.preview(CONSENT,{item:'別的',total:100}).ok);
  // place() 用同一套核對
  eq(Core.place(CONSENT,{item:CONSENT.item,total:160},1).ok,false);
});
check('階段4 代理人','故障：店家延遲 15 分 → 重算送達時間，講清楚還趕不趕得上',()=>{
  const a=Core.delayCheck({now:T(15,5),remaining:10,add:15,deadline:T(16,40)});
  ok(a.ok); eq(a.arrive,T(15,30)); ok(/15:30/.test(a.msg)&&/趕得上/.test(a.msg),a.msg);
  const b=Core.delayCheck({now:T(16,20),remaining:10,add:15,deadline:T(16,40)});
  ok(!b.ok); eq(b.late,5); ok(/晚 5 分/.test(b.msg),b.msg);
  ok(Core.delayCheck({now:T(12),remaining:10,add:15,deadline:null}).ok,'沒有期限就不會遲到');
});
check('階段4 代理人','故障：店家缺貨取消 → 外送員取餐前都會被取消，取消後不算錢',()=>{
  let o=Core.place(CONSENT,{item:CONSENT.item,total:140},1).order;
  for(let i=0;i<3;i++){const r=Core.storeCancel(o);ok(r.ok,o.state+' 應該能被店家取消');eq(r.order.state,'已取消');ok(/缺貨/.test(r.reason));o=Core.advance(o)}
  eq(o.state,'外送員已取餐'); ok(!Core.storeCancel(o).ok,'取餐後不會缺貨');
  eq(Core.spent([Core.storeCancel(Core.place(CONSENT,{item:CONSENT.item,total:140},1).order).order]),0);
});
check('階段4 代理人','缺貨的店暫時排除，一鍵改推原本排序的下一名',()=>{
  const r=solveStory(STORY_NEED(),{blocked:['劉阿豪牛肉麵']});
  ok(!r.proposals.some(p=>p.store==='劉阿豪牛肉麵')); ok(/缺貨/.test(r.out.find(x=>x.store==='劉阿豪牛肉麵').why));
  const ps=solveStory(STORY_NEED()).proposals;
  eq(Core.nextBest(ps,['劉阿豪牛肉麵']).store,ps[1].store,'第一名缺貨就推第二名');
  eq(Core.nextBest(ps,[ps[0].store,ps[1].store]).store,ps[2].store);
  eq(Core.nextBest(ps,ps.map(p=>p.store)),null);
});
check('階段4 代理人','工作紀錄的「過濾」步驟：排除原因分類，加起來等於排除的數量',()=>{
  const r=solveStory(STORY_NEED()); const t=Core.tally(r.out);
  eq(Object.values(t).reduce((a,b)=>a+b,0),r.out.length); ok(Object.keys(t).length>=2,JSON.stringify(t));
});

// ═════ 1/1 階段 2：需求對話接 AI（嚴格 JSON、改口合併、防編造、離線降級）═════
// AI 只負責「聽懂」和「講話」；它回的 JSON 一律先過程式檢查，挑選、算錢、算時間都還是程式做
const STORY_TEXT='嗯，我其實想吃一點熱的，飯跟麵都可。150 元內';
const AI=(o={})=>({intent:'order',constraints:{hot:null,staples:null,maxTotal:null,noEat:null,food:null,rush:null,cheap:null,light:null,...(o.constraints||{})},missing_fields:[],reply:'',...o,constraints:{hot:null,staples:null,maxTotal:null,noEat:null,food:null,rush:null,cheap:null,light:null,...(o.constraints||{})}});
check('階段2 對話','AI 回的格式不對（不是物件、缺欄位、意圖亂填、回覆太長）→ 一律不採用，改用關鍵字',()=>{
  const ctx={text:STORY_TEXT,data:DEMO()};
  for(const bad of [null,'字串',[],{intent:'order'},{...AI(),intent:'買股票'},{...AI(),reply:'好'.repeat(200)},{...AI(),missing_fields:'food'},{...AI(),constraints:[]}])
    ok(!Core.checkAI(bad,ctx).ok,'不該通過：'+JSON.stringify(bad));
  const r=Core.checkAI(AI({constraints:{hot:true,staples:['飯','麵'],maxTotal:150}}),ctx);
  ok(r.ok,r.err); eq(r.value.constraints.hot,true); eq(r.value.constraints.staples,['飯','麵']); eq(r.value.constraints.maxTotal,150);
});
check('階段2 對話','防編造：使用者沒說的預算、不吃的東西、菜名 → 丟掉；多的欄位也丟掉',()=>{
  const r=Core.checkAI(AI({constraints:{maxTotal:300,noEat:['香菜','洋蔥'],food:['龍蝦','牛肉麵'],staples:['飯','麵','披薩'],hot:true,secret:1}}),{text:'想吃牛肉麵，不要洋蔥',data:DEMO()});
  ok(r.ok,r.err); const c=r.value.constraints;
  eq(c.maxTotal,null,'沒說預算不能自己填'); eq(c.noEat,['洋蔥']); eq(c.food,['牛肉麵']); eq(c.staples,['麵'],'沒說飯就不能加飯');
  eq(c.hot,null,'沒說要熱的，不能自己推測');
  eq(Core.checkAI(AI({constraints:{hot:true}}),{text:'想喝熱湯'}).value.constraints.hot,true);
  ok(!('secret' in c)); ok(r.dropped.length>=4,'要記下丟掉了什麼：'+JSON.stringify(r.dropped));
  eq(Core.checkAI(AI({constraints:{maxTotal:150}}),{text:'一百五以內',data:DEMO()}).value.constraints.maxTotal,150,'中文數字可以');
  eq(Core.checkAI(AI({constraints:{maxTotal:122}}),{text:'一百二以內',data:DEMO()}).value.constraints.maxTotal,null,'一百二是 120，AI 說 122 不能用');
  eq(Core.cnNums('一百二以內、兩百塊、八十五元、一百零五、三百'),[120,200,85,105,300]);
  eq(Core.checkAI(AI({constraints:{maxTotal:99999}}),{text:'99999 元',data:DEMO()}).value.constraints.maxTotal,null,'不合理的金額丟掉');
});
check('階段2 對話','改口合併：「算了改吃飯」只換掉飯麵，熱的和預算留著；不吃的東西會累加；重新點就重來',()=>{
  const first=Core.mergeNeed(null,AI({constraints:{hot:true,staples:['麵'],maxTotal:150,noEat:['香菜']}}));
  const m=Core.mergeNeed(first,AI({intent:'modify',constraints:{staples:['飯'],noEat:['蔥']}}));
  eq(m.staples,['飯']); eq(m.hot,true); eq(m.maxTotal,150); eq(m.noEat,['香菜','蔥']);
  eq(Core.mergeNeed(m,AI({intent:'modify',constraints:{cheap:true,maxTotal:100}})).maxTotal,100,'新預算蓋掉舊的');
  const fresh=Core.mergeNeed(m,AI({intent:'order',constraints:{food:['粥']}}));
  eq(fresh.staples,null); eq(fresh.food,['粥']); eq(fresh.hot,null);
});
check('階段2 對話','AI 聽懂的條件 → 照全班規格的需求規格（Need），跟關鍵字版結果一樣',()=>{
  const c=Core.mergeNeed(null,Core.checkAI(AI({constraints:{hot:true,staples:['飯','麵'],maxTotal:150}}),{text:STORY_TEXT,data:DEMO()}).value);
  const opt={place:'宿舍',deadline:T(16,40),now:T(15),prefs:PREFS};
  const a=Core.needFrom(c,opt),k=Core.need(STORY_TEXT,opt);
  eq(Object.keys(a),['hot','staples','maxTotal','noEat','deliverTo','deadline']); eq(a,k);
  eq(solveStory(a,{text:Core.queryText(c)}).proposals[0].store,'劉阿豪牛肉麵','還是推劉阿豪');
});
check('階段2 對話','條件轉成給評分用的關鍵字：趕時間、省錢、清淡、菜名都帶得到',()=>{
  const q=Core.queryText({hot:null,staples:null,maxTotal:null,noEat:[],food:['雞肉飯'],rush:true,cheap:true,light:true});
  ok(/雞肉飯/.test(q)&&/快/.test(q)&&/便宜/.test(q)&&/清淡/.test(q),q);
  eq(solveStory(STORY_NEED(),{text:Core.queryText({food:[],rush:true})}).mode,'rush');
});
check('階段2 對話','什麼都沒說清楚（只說「好餓」）→ 先追問一次；問過了就直接推薦，不會一直問',()=>{
  const v=AI({missing_fields:['food'],reply:'想吃飯、麵還是粥？'});const c=Core.mergeNeed(null,v);
  ok(Core.askFirst(c,v,false),'第一次要問'); ok(!Core.askFirst(c,v,true),'問過就不問');
  ok(!Core.askFirst(Core.mergeNeed(null,AI({constraints:{food:['粥']},missing_fields:['maxTotal']})),AI({missing_fields:['maxTotal']}),false),'有說吃什麼就不用問預算');
});
check('階段2 對話','AI 的推薦口吻：只能提前三名的店和餐點、數字只能是它們的價格和分鐘；亂講就不用',()=>{
  const top=[{store:'劉阿豪牛肉麵',items:'紅燒牛肉麵',total:140,etaMinutes:25},{store:'巷口雞肉飯',items:'雞肉飯',total:95,etaMinutes:20}];
  const ctx={text:STORY_TEXT,allowed:top,data:DEMO()};
  ok(Core.safeReply('天冷，劉阿豪的紅燒牛肉麵 140 元、25 分鐘到，很暖胃。',ctx),'正常的要通過');
  eq(Core.safeReply('推薦紅燒牛肉麵，只要 99 元！',ctx),'','價格不對');
  const other=DEMO().find(r=>!top.some(t=>t.store===r.store));
  eq(Core.safeReply(`也可以試試${other.store}`,ctx),'','提到前三名以外的店');
  eq(Core.safeReply('<img src=x onerror=alert(1)>好吃',ctx),'','不能有網頁標籤');
  eq(Core.safeReply('想吃飯還是麵？',{text:'好餓',allowed:[],data:DEMO()}),'想吃飯還是麵？','追問可以');
  // 不能改順序：先講到的一定要是第一名；店名用簡稱（去掉分店名）也認得出來
  const t2=[{store:'有料食堂 中原旗艦店',items:'滷肉飯套餐',total:115,etaMinutes:10},{store:'阿伯滷肉飯 (中壢中山東店)',items:'滷肉飯',total:63,etaMinutes:15}];
  const real=Core.rows(Core.STORES),c2={text:'便宜一點',allowed:t2,data:real};
  eq(Core.safeReply('首推阿伯滷肉飯只要 63 元！',c2),'','把第二名說成首推');
  ok(Core.safeReply('推有料食堂的滷肉飯套餐，10 分鐘到；阿伯滷肉飯 63 元更便宜。',c2),'第一名先講就可以');
  const outside=real.find(r=>!t2.some(t=>t.store===r.store)&&r.store.split(/[\s(（]/)[0].length>=3);
  eq(Core.safeReply(`推有料食堂，也可以吃${outside.store.split(/[\s(（]/)[0]}`,c2),'','用簡稱提到前三名以外的店');
});
acheck('階段2 對話','連不上 AI、逾時、回的不是 JSON → 回 null，畫面標「關鍵字模式」，照樣能點',async()=>{
  for(const mode of ['fail','hang','500']){const c=mk({fetch:fakeNet(mode),chatTimeout:50});eq(await c.chat({mode:'parse',text:'好餓'}),null,mode);eq(c.aiStatus,'off',mode)}
  const f=fakeNet('ok',{ok:true,data:AI({reply:'想吃什麼？'})}),c=mk({fetch:f});
  const r=await c.chat({mode:'parse',text:'好餓'}); eq(r.reply,'想吃什麼？'); eq(c.aiStatus,'on');
  eq(f.calls[0].method,'POST'); ok(f.calls[0].url.endsWith('/api/chat')); eq(f.calls[0].body.text,'好餓');
  eq(await Cloud.create({base:'',storage:fakeStorage(),fetch:f}).chat({mode:'parse',text:'x'}),null,'沒設定雲端就不呼叫');
});

// ═════ 1/1 階段 6：雲端持久化＋個資保護＋無網路降級 ═════
// 假的網路和假的瀏覽器儲存空間，不用真的連線就能檢查
function fakeStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
function fakeNet(mode='ok',reply={}){const calls=[];
  const f=(url,opt={})=>{calls.push({url,method:opt.method,headers:opt.headers||{},body:opt.body?JSON.parse(opt.body):null});
    if(mode==='fail')return Promise.reject(new TypeError('Failed to fetch'));
    if(mode==='hang')return new Promise((_,rej)=>opt.signal&&opt.signal.addEventListener('abort',()=>rej(new Error('aborted'))));
    if(mode==='500')return Promise.resolve({ok:false,status:500,json:async()=>({error:'伺服器出錯'})});
    return Promise.resolve({ok:true,status:200,json:async()=>(typeof reply==='function'?reply(url,opt):reply)})};
  f.calls=calls;return f}
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const mk=(o={})=>Cloud.create({base:'https://api.test',storage:fakeStorage(),timeout:50,...o});
acheck('階段6 雲端','匿名 ID：第一次開啟產生隨機 UUID，存在瀏覽器，之後都用同一個',async()=>{
  const st=fakeStorage(),c=Cloud.create({base:'https://api.test',storage:st,fetch:fakeNet()});
  const a=c.id(); ok(UUID_RE.test(a),'格式：'+a); eq(c.id(),a); eq(st.getItem('fantuan-uid'),a);
  ok(Cloud.create({base:'x',storage:fakeStorage(),fetch:fakeNet()}).id()!==a,'不同瀏覽器不同 ID');
});
acheck('階段6 雲端','上傳只帶白名單欄位：不會帶姓名、電話、GPS、聊天紀錄；ID 放在標頭不放網址',async()=>{
  const f=fakeNet(),c=mk({fetch:f});
  ok(await c.push({cap:150,rules:[{store:'a'}],orders:[],name:'王小明',phone:'0912',gps:[24.9,121.2],log:[1],active:{x:1},savedAt:123}));
  const call=f.calls[0]; eq(call.method,'PUT'); ok(call.url.endsWith('/api/state')&&!call.url.includes(c.id()),'ID 不能放在網址');
  eq(call.headers['X-User-Id'],c.id()); eq(call.body.updated_at,123);
  eq(Object.keys(call.body.state).sort(),['cap','orders','rules']); eq(c.status,'online');
});
acheck('階段6 雲端','沒設定雲端網址 → 只存在這台裝置，完全不連網',async()=>{
  const f=fakeNet(),c=Cloud.create({base:'',storage:fakeStorage(),fetch:f});
  eq(await c.push({cap:1}),false); eq(await c.pull({}),null); eq(f.calls.length,0); eq(c.status,'local');
});
acheck('階段6 雲端','沒網路、連線卡住、伺服器出錯 → 降級成離線模式，不會壞掉',async()=>{
  for(const mode of ['fail','hang','500']){const c=mk({fetch:fakeNet(mode)});
    eq(await c.push({cap:1,savedAt:1}),false,mode); eq(c.status,'offline',mode); eq(await c.pull({savedAt:1}),null,mode)}
  const c=mk({fetch:fakeNet('500')});await c.push({cap:1});ok(/伺服器出錯/.test(c.lastError),'要記下錯誤原因：'+c.lastError);
});
acheck('階段6 雲端','換裝置／重開：雲端比較新就用雲端的；這台比較新就把這台的傳上去',async()=>{
  const f=fakeNet('ok',{updated_at:200,state:{cap:120,rules:[],orders:[]}}),c=mk({fetch:f});
  const r=await c.pull({cap:200,savedAt:100}); eq(r.cap,120); eq(r.savedAt,200); eq(f.calls.length,1);
  const g=fakeNet('ok',(u,o)=>o.method==='GET'?{updated_at:50,state:{cap:120}}:{ok:true}),d=mk({fetch:g});
  eq(await d.pull({cap:200,savedAt:100,rules:[],orders:[]}),null); eq(g.calls[1].method,'PUT'); eq(g.calls[1].body.state.cap,200);
  const h=fakeNet('ok',{updated_at:0,state:null}),e=mk({fetch:h});eq(await e.pull({cap:1}),null,'雲端還沒有資料');
});
acheck('階段6 雲端','一鍵清除雲端資料：送出刪除、換一個新的匿名 ID；沒網路時不假裝刪掉了',async()=>{
  const st=fakeStorage(),f=fakeNet('ok',{ok:true}),c=Cloud.create({base:'https://api.test',storage:st,fetch:f,timeout:50});
  const old=c.id(); ok(await c.clear()); eq(f.calls[0].method,'DELETE'); ok(f.calls[0].url.endsWith('/api/me')); eq(f.calls[0].headers['X-User-Id'],old);
  ok(c.id()!==old,'刪掉後要換新 ID');
  const st2=fakeStorage(),c2=Cloud.create({base:'https://api.test',storage:st2,fetch:fakeNet('fail'),timeout:50});const id2=c2.id();
  eq(await c2.clear(),false); eq(c2.id(),id2,'沒刪成功就不換 ID');
});
acheck('階段6 雲端','回饋原話上傳（最多 200 字），沒網路也不影響學習',async()=>{
  const f=fakeNet(),c=mk({fetch:f}); ok(await c.feedback({taskID:'T1001',text:'甜'.repeat(300)}));
  eq(f.calls[0].method,'POST'); ok(f.calls[0].url.endsWith('/api/feedback')); eq(f.calls[0].body.text.length,200);
  eq(await mk({fetch:fakeNet('fail')}).feedback({taskID:'T1',text:'x'}),false);
});

acheck('階段6 雲端','瀏覽器裡的 ID 被改壞 → 自動換一個新的合法 ID',async()=>{
  const st=fakeStorage();st.setItem('fantuan-uid','../../admin');const c=Cloud.create({base:'x',storage:st,fetch:fakeNet()});
  ok(UUID_RE.test(c.id()),'要換成合法 UUID'); eq(st.getItem('fantuan-uid'),c.id());
});
acheck('階段6 雲端','斷線後網路恢復 → 下一次存檔自動回到「已同步」，畫面會被通知',async()=>{
  let mode='fail';const seen=[];const f=(u,o)=>fakeNet(mode)(u,o);
  const c=mk({fetch:f,onStatus:s=>seen.push(s)}); await c.push({cap:1}); eq(c.status,'offline');
  mode='ok'; ok(await c.push({cap:2})); eq(c.status,'online'); eq(seen,['offline','online']);
});
acheck('階段6 雲端','聊天紀錄、正在跑的訂單、鬧鐘狀態都不會上傳',async()=>{
  const p=Cloud.pick({log:[{code:'Need'}],active:{o:1},pendingFb:{x:1},wake:{at:'11:30'},asked:'690',scene:'story',ff:30,blocked:['a'],lastTop:[1],cap:150});
  eq(Object.keys(p),['cap']);
});

check('階段2 AI','AI 把「熱湯」只記成要熱的 → 從原句補回「湯」，第一名要是湯',()=>{
  const D=Core.rows(Core.STORES),now=22*60+56,t='熱湯',c={hot:true,food:[]};
  const qt=[Core.queryText(c),...Core.wants(t,D).hits].join(' ');
  const r=Core.solve(Core.needFrom(c,{now,place:'宿舍'}),{data:D,now,weather:{kind:'cold'},text:qt,hits:Core.wants(qt,D).hits});
  eq(r.proposals[0].items.includes('湯')||D.find(d=>d.item===r.proposals[0].items).cat==='湯',true,'第一名不是湯：'+r.proposals[0].items);
});

check('代理人','事先授權：在上限內、點過的店、運費確定 → 直接填好結帳單；任一條不符 → 照常給你挑',()=>{
  const row={store:'劉阿豪牛肉麵',count:2,est:false},p={total:140},a={on:true,cap:150,known:true};
  eq(Core.authOK(a,p,row).ok,true);
  eq(Core.authOK(null,p,row).ok,false,'沒授權');
  eq(Core.authOK({...a,on:false},p,row).ok,false,'關掉了');
  eq(Core.authOK({...a,cap:120},p,row).ok,false,'超過上限');
  eq(Core.authOK(a,p,{...row,est:true}).ok,false,'運費是估的');
  eq(Core.authOK(a,p,{...row,count:0}).ok,false,'沒點過');
  eq(Core.authOK(a,p,{...row,count:0},[{status:'done',store:'劉阿豪牛肉麵'}]).ok,true,'這裡點過就算');
  eq(Core.authOK(a,p,{...row,count:0},[{status:'cancelled',store:'劉阿豪牛肉麵'}]).ok,false,'取消的不算點過');
  eq(Core.authOK({...a,known:false},p,{...row,count:0}).ok,true,'不限店家');
});

// ── 課表（AI 讀出來 → 程式整理、使用者確認 → 鬧鐘照課表算）──
const TT=[{day:1,start:'09:10',end:'11:00',name:'系統分析與設計',room:'管301'},{day:1,start:'14:10',end:'16:00',name:'統計學'},
  {day:3,start:'10:10',end:'12:00',name:'資料庫管理'},{day:3,start:'15:10',end:'17:00',name:'程式設計'},{day:4,start:'09:10',end:'12:00',name:'會計學'}];
check('智慧鬧鐘','課表：AI 讀出來的先整理；缺欄位的丟掉，重疊、太長、下課比上課早都標出來給使用者確認',()=>{
  const r=Core.ttClean([...TT,{day:9,start:'08:00',end:'09:00',name:'星期錯'},{day:2,start:'08:00',end:'',name:'沒下課時間'},{day:2,name:'',start:'08:00',end:'09:00'},
    {day:5,start:'14:00',end:'13:00',name:'倒過來'},{day:5,start:'08:00',end:'13:00',name:'太長'},{day:4,start:'11:00',end:'12:30',name:'撞課'}]);
  eq(r.length,8,'丟掉 3 筆缺欄位的');
  eq(r[0].start,550,'時間轉成分鐘');
  ok(/下課比上課早/.test(r.find(x=>x.name==='倒過來').warn),'倒過來');
  ok(/4 小時/.test(r.find(x=>x.name==='太長').warn),'太長');
  ok(/重疊/.test(r.find(x=>x.name==='撞課').warn)&&/重疊/.test(r.find(x=>x.name==='會計學').warn),'撞課兩邊都標');
  eq(Core.ttDay(r,4).length,0,'有問題的課鬧鐘先不算');
});
check('智慧鬧鐘','課表：用一句話改，只改說到的那一格；說不清楚就反問，不亂改',()=>{
  const rows=Core.ttClean(TT);
  const a=Core.ttEdit(rows,'週三下午是體育');
  eq(a.rows.find(x=>x.day===3&&x.start===910).name,'體育');
  eq(a.rows.filter((x,i)=>x.name!==rows[i].name).length,1,'只動一格');
  ok(Core.ttEdit(rows,'週一是體育').ask,'週一有兩堂 → 反問');
  ok(Core.ttEdit(rows,'週二下午是體育').ask,'那個時段沒課 → 反問，不自己加');
  eq(Core.ttEdit(rows,'週二 13:10-14:00 是體育').rows.length,6,'有說時間才新增');
  eq(Core.ttEdit(rows,'週一 14:10 沒課').rows.length,4,'刪掉那堂');
  ok(Core.ttEdit(rows,'改成體育').ask,'沒說星期幾 → 反問');
});
check('智慧鬧鐘','課表：午餐在第四節（12:00）下課前 30 分提醒、晚餐在傍晚最後一堂下課前 30 分提醒，下課剛好送到',()=>{
  const rows=Core.ttClean(TT),wed={schedule:Core.ttDay(rows,3),classMeals:Core.ttMeals(rows,3)};
  const at=(now,x={})=>Core.alarm({now,...wed,...x});
  eq(at(689).speak,false,'11:29 還在上課，不吵');
  const r=at(690);eq(r.speak,true,'11:30 上課中也開口');ok(/12:00 下課/.test(r.why),r.why);
  eq(at(990).speak,true,'16:30 程式設計 17:00 下課前開口');
  eq(at(680,{rain:true}).speak,true,'下雨外送多 10 分，11:20 就開口');eq(at(679,{rain:true}).speak,false,'11:19 還不吵');
  eq(at(730,{asked:'c720'}).speak,false,'問過了不再問');
  eq(at(1110,{asked:'c1020'}).speak,false,'晚餐問過了，18:30 不再問');
  eq(at(730).speak,true,'下課時沒問到（沒開網頁）→ 照一般飯點補問');
  const mon={schedule:Core.ttDay(rows,1),classMeals:Core.ttMeals(rows,1)};
  eq(Core.ttMeals(rows,1).length,0,'週一 11:00、16:00 下課，都不在飯點附近');
  ok(/午餐時間快到了/.test(Core.alarm({now:690,...mon}).why),'沒有第四節 → 照 11:30');
});
check('智慧鬧鐘','課表會跟著雲端備份（只存確認過的課表，不存照片）',()=>{
  ok(Cloud.KEEP.includes('tt'),'tt 在白名單');
});

// ── 輸出 ──
globalThis.TEST_RESULTS=results;
globalThis.TEST_DONE=Promise.all(pending).then(()=>results);
if(NODE && require.main===module) TEST_DONE.then(()=>{const pass=results.filter(r=>r.ok).length;
  for(const r of results) console.log(`${r.ok?'通過':'不通過'}  [${r.part}] ${r.name}${r.ok?'':'\n        → '+r.err}`);
  console.log(`\n${pass}／${results.length} 通過`);
  process.exitCode = pass===results.length?0:1;
});
})();
