// 飯糰助理的五個部分（不碰畫面，方便自動檢查）
// 每個部分只收上一步的資料、交出下一步的資料，格式照全班規格 SPEC.md：
//   01 智慧鬧鐘 alarm()  → 啟動需求對話 Wake
//   02 需求對話 need() / consent() / feedback() → Need、Consent、Feedback
//   03 解決方案 solve()  → Proposal
//   04 代理人   place() / advance() / cancel() → Order
//   05 智慧學習 learn()  → Rule
// 時間一律用「一天中的分鐘數」（>=1440 表示明天），交接資料裡才寫成 HH:MM。
(function(){
'use strict';

// ── 店家資料 ──
// [平台, 店名, 外送費(null=未登入看不到), 分鐘, 評分, [[餐點, 類型, 價格, 辣]], 其他]
// 真實快照：2026-12-17 晚上以「中原大學（中壢區中北路200號）」為外送地址，未登入瀏覽兩個平台取得
const FP='foodpanda',UE='Uber Eats';
const STORES=[
[FP,'公路便當',9,25,4.8,[['排骨飯便當','飯',140],['雞腿飯便當','飯',160],['焢肉飯便當','飯',140],['牛腩飯便當','飯',160],['苦瓜排骨湯','湯',80],['金針排骨湯','湯',80],['蘿蔔排骨湯','湯',80]]],
[FP,'阿伯滷肉飯 (中壢中山東店)',9,15,4.5,[['滷肉飯','飯',54],['滷肉飯加蛋','飯',66],['香菇肉羹飯','飯',85],['魷魚羹飯','飯',85],['雞絲飯','飯',105],['蛋炒飯','飯',90],['1號套餐 魯肉飯、鱈魚丸湯','飯',102],['2號套餐 魯肉飯、蛋、貢丸湯','飯',116],['3號套餐 炒麵、可口魚丸湯','麵',102]]],
[FP,'郝記廣東粥',9,10,4.6,[['皮蛋瘦肉粥','粥',134],['香菇瘦肉粥','粥',134],['蔬菜粥','粥',134],['地瓜粥','粥',114],['雞肉粥','粥',134],['鮮魚粥','粥',154],['蕃茄牛肉粥','粥',154],['泡菜牛肉粥','粥',154,1]]],
[FP,'平價水餃麵食館',9,15,4.8,[['10顆高麗菜水餃套餐','水餃',92],['10顆韭菜水餃套餐','水餃',92],['10顆高麗菜煎餃套餐','水餃',100],['家常牛肉麵（6塊牛肉）','麵',118],['家常牛肉湯麵（無牛肉）','麵',71],['豬豬咖喱飯','飯',103],['溫潤藥膳排骨','湯',111]]],
[FP,'すき家 Sukiya (桃園中壢中原店)',9,10,4.8,[['牛肉鹽醬蔬菜丼','丼',168],['溫玉牛肉鹽醬蔬菜丼','丼',193],['香辣牛肉鹽醬蔬菜丼','丼',178,1],['燒烤雞肉鹽醬蔬菜丼','丼',218],['牛肉壽喜燒鍋 套餐','鍋',249]]],
[FP,'柯小弟日式炒烏龍',9,10,4.8,[['日式豬肉炒烏龍','麵',168],['日式牛肉炒烏龍','麵',178],['日式德腸炒烏龍','麵',168],['椒麻豬肉炒烏龍','麵',178,1],['日式豬肉炒麵','麵',168]]],
[FP,'粥大福 (中壢中山東店)',23,10,4.9,[['皮蛋瘦肉粥','粥',130],['青青菜菜粥','粥',130],['吻仔魚瘦肉粥','粥',130],['花菇燉雞粥','粥',145],['滑蛋牛肉粥','粥',145],['台式肉燥竹筍鹹粥','粥',145],['台式肉燥炒烏龍','麵',170],['蛤蜊絲瓜粥','粥',180]]],
[UE,'麥味登 中壢中原大學店',null,13,4.8,[['巧達濃湯','湯',60],['鮪魚蛋餅','早餐',70],['薯餅蛋塔','早餐',60],['嫩雞沙拉','沙拉',140],['椒麻雞塊','早餐',70,1],['香檸雞柳','早餐',60]],{hours:[[390,810]]}],
[UE,'馥香蛋包飯 炒飯 炒麵 專賣店',null,10,4.8,[['蝦仁炒飯','飯',135],['牛肉蛋包飯','飯',135],['雞肉蛋包飯','飯',135],['什錦蛋包飯','飯',135],['海鮮湯麵','麵',135],['超值選1:香腸叉燒蛋炒飯＋貢丸湯','飯',175]]],
[UE,'咖丼咖丼 中原總店',null,10,4.8,[['日式豬肉丼飯','丼',169],['日式牛肉丼飯','丼',179],['日式豬肉咖哩飯','飯',179],['日式牛肉咖哩飯','飯',189],['日式豬肉炒烏龍','麵',169],['日式牛肉咖哩烏龍麵','麵',199]]],
[UE,'有料食堂 中原旗艦店',null,10,4.8,[['滷肉飯套餐','飯',85],['高麗菜水餃套餐','水餃',99],['韭菜水餃套餐','水餃',99],['湯包套餐','水餃',110],['皮蛋拌麵套餐','麵',110],['抄手拌麵套餐','麵',119],['大腸麵線','麵',88],['膠Ｑ爌豬飯套餐','飯',149],['麻辣滷肉飯套餐','飯',100,1]]],
[UE,'匾十堂 手作餛飩專賣 中壢總店',null,16,4.7,[['鮮肉扁食麵','麵',133],['梅干肉燥飯','飯',158],['鮮蝦大餛飩麵','麵',188],['鮮蝦大餛飩湯(大)','湯',202],['漁村紫菜蛋花湯','湯',67],['香辣．鮮蝦大餛飩麵','麵',215,1]]],
[UE,'粥大福 中壢中山店',null,10,4.8,[['皮蛋瘦肉粥','粥',130],['吻仔魚瘦肉粥','粥',130],['花菇燉雞粥','粥',145],['滑蛋牛肉粥','粥',145],['蛤蜊絲瓜粥','粥',180],['肉絲雞湯麵','麵',160],['川味麻辣麵','麵',185,1]]],
[UE,'牛丁次郎坊x內壢支店 燒肉丼專科',null,20,4.8,[['京都次郎豚肉丼','丼',149],['炙燒牛後腹肉丼','丼',168],['南蠻椒麻地雞丼','丼',218,1],['奈良極上炭燒雞腿丼','丼',228]]]
];
// 展示模式：全班範例（meal-secretary-sample）的示意店家，用來跑牛肉麵故事
// 分鐘＝準備時間＋距離×4；count＝點過幾次；lastDays＝幾天前吃過
const DM='示意店家';
const DEMO_STORES=[
[DM,'劉阿豪牛肉麵',25,15,4.5,[['紅燒牛肉麵','麵',115]],{count:2,lastDays:10,gift:'冬瓜茶（今日加送）'}],
[DM,'巷口雞肉飯',25,11,4.5,[['雞肉飯＋燙青菜','飯',70]],{count:4,lastDays:1}],
[DM,'夏日涼麵',25,12,4.5,[['麻醬涼麵','麵',70]],{count:5,lastDays:4}],
[DM,'阿財滷肉飯',25,18,4.5,[['滷肉飯套餐','飯',85]],{count:1,lastDays:6}],
[DM,'老王炒飯',30,20,4.5,[['蝦仁炒飯','飯',90]]],
[DM,'越南河粉',25,15,4.5,[['香菜牛肉河粉','麵',110]],{contains:'香菜'}],
[DM,'鍋燒意麵屋',25,21,4.5,[['鍋燒意麵','麵',95]]],
[DM,'一蘭風拉麵',30,24,4.5,[['豚骨拉麵','麵',160]]],
[DM,'印度咖哩',30,24,4.5,[['雞肉咖哩飯','飯',120]]],
[DM,'麻辣燙小舖',25,18,4.5,[['麻辣燙','鍋',120,1]],{count:1,lastDays:12}],
[DM,'家常便當',25,12,4.5,[['排骨便當','飯',90]],{count:2,lastDays:8,hours:[]}],
[DM,'晨光早午餐',25,10,4.5,[['總匯三明治','早餐',80]],{count:1,lastDays:9}],
[DM,'好喝手搖',25,7,4.5,[['珍珠奶茶','飲料',60]],{count:3,lastDays:2}],
[DM,'平價牛排',30,27,4.5,[['雞排套餐','套餐',140]]],
[DM,'老街牛肉麵',20,46,4.5,[['清燉牛肉麵','麵',130]]],
[DM,'手工水餃',25,16,4.5,[['韭菜水餃 15 顆','水餃',75]],{count:1,lastDays:7}],
[DM,'輕食沙拉',25,13,4.5,[['雞胸沙拉','沙拉',130]]],
[DM,'蔬食便當',25,16,4.5,[['三寶飯','飯',95]],{hours:[]}]
];
// Uber Eats 未登入看不到運費：先用估計值算預算，畫面標「估」
const EST_FEE=30;
// 營業時間：快照沒抓到，是估計（一天中的分鐘數，[開, 關)）；為了晚上也能展示，預設開到半夜 12 點
const DEF_HOURS=[[630,1440]];

// 油膩度 1~5：先用菜名估（畫面標「估」），組員查過可以寫進 OILY 蓋掉，例如 '排骨飯便當':4
const OILY={};
function oily(item,cat){if(OILY[item])return OILY[item];
  if(/炸|酥|雞排|焢肉|豚骨|牛排/.test(item)||cat==='套餐')return 5;
  if(/排骨|雞腿|牛腩|滷肉|魯肉|炒|咖[哩喱]|燒肉|豚|德腸|壽喜燒|椒麻|麻辣|蛋餅|薯餅|雞塊|丼/.test(item)||cat==='丼')return 4;
  if(/沙拉|蔬菜|青菜|涼麵|茶|奶|濃湯/.test(item)||['沙拉','飲料'].includes(cat))return 1;
  if(/粥|湯|雞肉飯|水餃|三寶|河粉/.test(item)||['粥','湯'].includes(cat))return 2;
  return 3}
const HOT_FOOD=r=>!(['沙拉','飲料'].includes(r.cat)||/涼|沙拉|三明治|奶茶/.test(r.item));
const STAPLE=cat=>/飯|丼/.test(cat)?'飯':cat==='麵'?'麵':'其他';
function rows(stores){
  return stores.flatMap(([p,store,fee,eta,rating,items,x={}])=>items.map(([item,cat,price,spicy])=>{
    const r={p,store,item,cat,price,fee:fee??EST_FEE,est:fee==null,eta,rating,spicy:spicy||0,
      hours:x.hours||DEF_HOURS,count:x.count||0,lastDays:x.lastDays??null,gift:x.gift||'',contains:x.contains||''};
    r.hot=HOT_FOOD(r);r.staple=STAPLE(cat);r.oily=oily(item,cat);return r})).map((r,id)=>({id,...r}));
}

// ── 時間 ──
const hm=m=>(m>=1440?'明天 ':'')+String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const parseHM=s=>{if(s==null||s==='')return null;const m=String(s).match(/(明天\s*)?(\d{1,2}):(\d{2})/);return m?(m[1]?1440:0)+(+m[2])*60+(+m[3]):null};
const openAt=(r,m)=>(r.hours||DEF_HOURS).some(([a,b])=>m%1440>=a&&m%1440<b);

// ═════ 01 智慧鬧鐘 ═════
// 兩段判斷：①快到吃飯時間了嗎（課表驅動）②這一餐該不該叫外送（守門員）。
// 有課表或下一件事：最晚吃到＝那件事前 20 分（用餐時間），
//   提前開口＝預估配送＋對話 5 分＋用餐 20 分。
// 沒有課表：退回 11:30 午餐、18:30 晚餐。
// 地點不用 GPS，手動選宿舍或系館；系館離店家比較遠，外送多算幾分；下雨再多算 10 分。
const MEALS=[690,1110],BUFFER=5,EAT=20,TYPICAL_ETA=30,RAIN_ETA=10,FULL_GAP=120,CLASS_LEAD=30;
const PLACES={'宿舍':0,'系館':8};
const placeExtra=p=>PLACES[p]||0;
const lead=eta=>({eta,buffer:BUFFER,eat:EAT,total:eta+BUFFER+EAT,
  text:`預估配送 ${eta} 分＋對話 ${BUFFER} 分＋用餐 ${EAT} 分＝提前 ${eta+BUFFER+EAT} 分開口`});
// 課表：[[上課, 下課], …]（一天中的分鐘數）
const nextFrom=(schedule,now)=>{const n=(schedule||[]).map(c=>c[0]).filter(s=>s>now).sort((a,b)=>a-b);return n.length?n[0]:null};
const inClass=(schedule,now)=>(schedule||[]).find(([a,b])=>now>=a&&now<b)||null;
// 最便宜的一餐（含運費；飲料不算一餐，沒開的不算）
const cheapest=(data,now)=>Math.min(...data.filter(r=>r.cat!=='飲料'&&openAt(r,now)).map(r=>r.price+r.fee));
function alarm({now,meals=MEALS,nextEvent=null,schedule=null,classMeals=null,place='',asked='',active=false,force=false,
  budgetLeft=Infinity,minCost=80,lastMealAt=null,rain=false,eta=TYPICAL_ETA}){
  if(nextEvent==null&&schedule)nextEvent=nextFrom(schedule,now);
  const hasEv=nextEvent!=null&&nextEvent>now;
  const L=lead(eta+placeExtra(place)+(rain?RAIN_ETA:0));
  const dl=base=>hasEv?nextEvent-EAT:base+60;
  const wake=deadline=>({at:hm(now),place,deadline:hm(deadline)});
  const ev=hasEv?`，${hm(nextEvent)} 有事，${hm(nextEvent-EAT)} 前要吃到`:'';
  const wet=rain?'；下雨了，叫外送就不用出門':'';
  // 守門員①：空檔連外送加吃飯都不夠 → 照樣提醒，但建議別叫外送
  const tight=()=>hasEv&&nextEvent-now<L.eta+EAT?
    `；離 ${hm(nextEvent)} 只剩 ${nextEvent-now} 分，外送 ${L.eta} 分＋吃 ${EAT} 分來不及，建議去超商買現成的`:'';
  const say=(key,why,deadline)=>{const t=tight();return {speak:true,key,why:why+ev+(t||wet),wake:wake(deadline),advice:t?'store':'order',lead:L}};
  const quiet=(why,advice='')=>({speak:false,why,advice,lead:L});
  if(force)return say('now'+now,'你按了「現在就叫我」',dl(now));
  if(active)return quiet('這一餐已經有訂單在送');
  // 守門員②③：剛吃過、預算不夠 → 靜音，原因全部講
  const guard=()=>{const why=[];
    if(lastMealAt!=null&&now-lastMealAt<FULL_GAP)why.push(`${now-lastMealAt} 分鐘前才吃過，2 小時內不打擾`);
    if(budgetLeft<minCost)why.push(`本週預算剩 ${budgetLeft} 元，最便宜一餐也要 ${minCost} 元，先不叫外送`);
    return why.length?quiet(why.join('；'),budgetLeft<minCost?'skip':''):null};
  // 有課表：午餐看早上最後一堂（例如第四節）、晚餐看傍晚最後一堂，下課前 30 分開口（下雨、在系館外送比較久就再早一點），下課剛好送到。
  // 這個提醒在上課中也會出聲；這一餐就不再照 11:30／18:30 問。
  const covered=new Set();
  for(const c of classMeals||[]){
    const from=c.end-Math.max(CLASS_LEAD,L.eta),key='c'+c.end;
    // 已經下課：問過了就這餐不再問；還沒問過（例如那時沒開網頁）→ 交給下面一般的飯點提醒
    if(now>=c.end){if(asked===key){covered.add(c.meal);if(now<c.end+90)return quiet('這一餐已經問過了')}continue}
    covered.add(c.meal);
    if(now<from)continue;
    if(asked===key)return quiet('這一餐已經問過了');
    const g=guard();if(g)return g;
    return say(key,`${c.label}：${c.name} ${hm(c.end)} 下課，現在叫，下課剛好送到`,dl(c.end));
  }
  const cls=schedule&&inClass(schedule,now);
  if(cls)return quiet(`正在上課（到 ${hm(cls[1])}），先不吵你`);
  for(const meal of meals){
    if(covered.has(meal))continue;
    const from=Math.min(meal,hasEv?nextEvent-L.total:meal),key=String(meal);
    if(now<from||now>=meal+90)continue;
    if(asked===key)return quiet('這一餐已經問過了');
    const g=guard();if(g)return g;
    return say(key,`${meal<900?'午餐':'晚餐'}時間快到了`,dl(meal));
  }
  return quiet('現在不是吃飯時間');
}
// 展示控制列的情境（用展示店家）：clock＝開始時間；lines＝展示時按 Tab 填入的台詞［點餐, 回饋］
const SCENARIOS={
  story:{name:'牛肉麵故事',clock:900,place:'宿舍',schedule:[[1020,1140]],rain:false,lastMealAt:null,budgetLeft:null,
    intro:'現在是 15:00，你在宿舍，17:00 有事。按「叫我」開始。',
    lines:['想吃熱的牛肉麵，150 元內','冬瓜茶太甜']},
  busy:{name:'滿堂趕課日',clock:720,place:'系館',schedule:[[490,720],[745,900]],rain:false,lastMealAt:null,budgetLeft:null,
    intro:'現在是 12:00，剛在系館下課，12:25 又有課，中間只有 25 分鐘。',
    lines:['最快送到的就好','太慢']},
  rain:{name:'下雨懶得出門',clock:690,place:'宿舍',schedule:[[810,960]],rain:true,lastMealAt:null,budgetLeft:null,
    intro:'現在是 11:30，外面下雨，你在宿舍，13:30 才有課。',
    lines:['想吃熱的','很好吃']},
  full:{name:'剛吃飽／預算見底',clock:1110,place:'宿舍',schedule:[],rain:false,lastMealAt:1070,budgetLeft:60,
    intro:'現在是 18:30，40 分鐘前才吃過，本週預算只剩 60 元。',
    lines:['吃點小東西就好','份量太少']}
};

// ═════ 02 需求對話 ═════
// 「12 點送到」「6 點半到」→ 預約時間；過了今天的時間就當明天
function parseWhen(t,now){const m=t.match(/(\d{1,2})\s*(?:[:：]\s*(\d{2})|點\s*(半|\d{1,2})?\s*分?)\s*前?\s*(?:送到|到|送|吃)/);
  if(!m)return null;let h=+m[1];const mi=m[2]?+m[2]:m[3]==='半'?30:+(m[3]||0);
  if(h<12&&(/下午|晚上|傍晚/.test(t)||(h<=9&&!/早上|上午|早餐/.test(t))))h+=12;
  let w=h*60+mi;if(w<=now)w+=1440;return w}
// 從這句話挑出「想吃的東西」：去掉口語、時間、預算和條件詞，剩下的詞拿去比對菜單
const NOT_FOOD=/\d{1,2}\s*(?:[:：]\s*\d{2}|點\s*(?:半|\d{1,2})?\s*分?)\s*前?\s*(?:送到|到|送|吃)?|\d+\s*(?:元|塊|以?內)?|有沒有|想要|想|要|我|吃|喝|來|一[個份碗杯盒]|給我|幫我點|幫我|點餐|叫|外送|今天|今晚|現在|明天|早上|上午|中午|下午|傍晚|晚上|半夜|宵夜|消夜|午餐|晚餐|東西|好吃|嗯+|其實|都可以?|熱的?|冷的?|有點|的|了|啦|吧|呢|嗎|喔|耶|呀|一下|一點|快一?點|趕|快|便宜|平價|清淡|健康|清爽|輕食|不.{0,2}辣|素食?|隨便|什麼|推薦|好餓|餓|送到|和|跟|或|還有|[，,。！!？?、～~\s]/g;
function wants(t,data){
  const cats=[...new Set(data.map(o=>o.cat))];
  const words=[...new Set(t.replace(NOT_FOOD,'|').split('|').filter(x=>x.length>=2||cats.includes(x)))];
  const hit=x=>data.some(o=>o.item.includes(x)||o.store.includes(x)||o.cat===x);
  const miss=words.filter(x=>!hit(x));
  return {hits:words.filter(hit),miss,near:cats.filter(c=>miss.some(x=>x.includes(c)))}}
// 一句話 → 此次需求的規格（Need）
function need(t,{place='',deadline=null,now,prefs={},when=null}){
  const cap=+(t.match(/(\d+)\s*(?:元|塊|以?內)/)||[])[1]||0;
  const noEat=[...(prefs.avoid||[])];const x=t.match(/不(?:要|加|吃)([^\s，,、。！!]{1,4})/);
  if(x&&!/辣|太/.test(x[1])&&!noEat.includes(x[1]))noEat.push(x[1]);
  const d=when!=null?when:deadline!=null&&deadline>now?deadline:now+(prefs.maxEta||35);
  return {hot:/熱/.test(t)&&!/(天|好|太|很)熱|不要熱/.test(t),staples:['飯','麵'].filter(s=>t.includes(s)),
    maxTotal:cap||prefs.cap||200,noEat,deliverTo:place,deadline:hm(d)};
}
// ── 接 AI 的介面合約 ──
// AI 必須回：{intent, constraints, missing_fields, reply}。程式逐欄檢查，不合格就整份不用（改用關鍵字）。
// 防編造：使用者沒說的預算、不吃的東西、菜名一律丟掉；挑選、算錢、算時間 AI 都不碰。
const AI_INTENTS=['order','modify','chitchat','recommend'];
const AI_FIELDS=['hot','staples','maxTotal','noEat','food','rush','cheap','light'];
const AI_MISSING=['food','maxTotal','time'];
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
// 中文數字：「一百二」＝120、「一百零五」＝105、「八十五」＝85、「兩百」＝200（10 以下的不算，避免「一點」）
const CN_D={零:0,一:1,二:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9},CN_U={十:10,百:100,千:1000};
function cnNum(w){let total=0,cur=0,unit=1,zero=false;
  for(const ch of w){if(ch==='零'){zero=true;continue}
    if(ch in CN_D)cur=CN_D[ch];else{const u=CN_U[ch];total+=(cur||(u===10?1:0))*u;unit=u;cur=0;zero=false}}
  return total+(cur&&unit>=100&&!zero?cur*unit/10:cur)}
const cnNums=t=>(t.match(/[零一二兩三四五六七八九十百千]+/g)||[]).map(cnNum).filter(n=>n>=10);
function checkAI(o,{text='',data=[]}={}){
  const no=err=>({ok:false,err});
  if(!isObj(o))return no('不是 JSON 物件');
  if(!AI_INTENTS.includes(o.intent))return no('intent 不對：'+o.intent);
  if(!isObj(o.constraints))return no('constraints 不是物件');
  if(!Array.isArray(o.missing_fields))return no('missing_fields 不是陣列');
  if(typeof o.reply!=='string'||o.reply.length>120)return no('reply 不是字串或太長');
  const c=o.constraints,out={},dropped=[];
  const drop=(k,v)=>{if(v!=null&&!(Array.isArray(v)&&!v.length))dropped.push(`${k}=${JSON.stringify(v)}`)};
  for(const k of Object.keys(c))if(!AI_FIELDS.includes(k))drop(k,c[k]);
  for(const k of ['hot','rush','cheap','light']){out[k]=typeof c[k]==='boolean'?c[k]:null;if(out[k]===null)drop(k,c[k])}
  // 冷熱：這句話裡要有冷熱相關的字，不能從菜名自己推測（例如「牛肉麵」不等於要熱的）
  if(out.hot!==null&&!/熱|暖|燙|湯|冷|涼|冰/.test(text)){drop('hot',out.hot);out.hot=null}
  const list=(k,keep)=>{const v=Array.isArray(c[k])?c[k]:[];if(!Array.isArray(c[k]))drop(k,c[k]);
    const good=[...new Set(v.filter(x=>typeof x==='string'&&keep(x)))].slice(0,5);v.filter(x=>!good.includes(x)).forEach(x=>drop(k,x));
    out[k]=good.length?good:null};
  list('staples',x=>['飯','麵'].includes(x)&&text.includes(x));
  // 不吃的東西、想吃的菜名：一定要是使用者這句話裡真的有說的
  list('noEat',x=>x.length<=6&&text.includes(x));
  list('food',x=>x.length<=12&&text.includes(x));
  // 預算：要在 30～2000 元，而且這句話裡真的有這個數字（或中文數字）
  const m=c.maxTotal,nums=[...(text.match(/\d+/g)||[]).map(Number),...cnNums(text)];
  out.maxTotal=Number.isInteger(m)&&m>=30&&m<=2000&&nums.includes(m)?m:null;
  if(out.maxTotal===null)drop('maxTotal',m);
  return {ok:true,dropped,value:{intent:o.intent,constraints:out,missing_fields:o.missing_fields.filter(x=>AI_MISSING.includes(x)),reply:o.reply.trim()}}}
// 改口：modify＝在上一輪的條件上改（說了的才換，不吃的東西累加）；order＝重新開始
function mergeNeed(prev,v){const c=v.constraints,out={};
  if(v.intent==='modify'&&prev){Object.assign(out,prev);
    for(const k of AI_FIELDS)if(c[k]!=null)out[k]=k==='noEat'?[...new Set([...(prev.noEat||[]),...c.noEat])]:c[k]}
  else for(const k of AI_FIELDS)out[k]=c[k]??null;
  return out}
// 條件 → 全班規格的需求規格（Need），規則跟 need() 一樣
function needFrom(c,{place='',deadline=null,now,prefs={},when=null}){
  const noEat=[...new Set([...(prefs.avoid||[]),...(c.noEat||[])])];
  const d=when!=null?when:deadline!=null&&deadline>now?deadline:now+(prefs.maxEta||35);
  return {hot:!!c.hot,staples:['飯','麵'].filter(s=>(c.staples||[]).includes(s)),maxTotal:c.maxTotal||prefs.cap||200,noEat,deliverTo:place,deadline:hm(d)}}
// 條件 → 給評分和找菜名用的關鍵字（評分本身不變）
const queryText=c=>[...(c.food||[]),...(c.staples||[]),c.hot?'熱的':'',c.rush?'快':'',c.cheap?'便宜':'',c.light?'清淡':''].filter(Boolean).join(' ');
// 要不要先追問：只在「完全不知道想吃什麼」時問一次
const askFirst=(c,v,asked)=>!asked&&v.intent==='order'&&v.missing_fields.includes('food')&&!(c.food||[]).length&&!(c.staples||[]).length&&!c.hot&&!c.light;
// AI 說的話：只能提到允許的店和餐點，數字只能是這些選項的價格、分鐘或使用者自己說的數字
function safeReply(r,{text='',allowed=[],data=[]}={}){
  if(typeof r!=='string'||!r.trim()||r.length>120||/[<>]/.test(r))return '';
  const okNums=new Set([...(text.match(/\d+/g)||[]),...allowed.flatMap(a=>[a.total,a.etaMinutes]).map(String),'1','2','3']);
  if((r.match(/\d+/g)||[]).some(n=>!okNums.has(n)))return '';
  const stores=allowed.map(a=>a.store),items=allowed.map(a=>String(a.items)).join('｜');
  for(const d of data){const sn=shortStore(d.store);
    if((r.includes(d.store)||sn.length>=3&&r.includes(sn))&&!stores.includes(d.store)&&!stores.some(x=>shortStore(x)===sn))return '';
    if(d.item.length>=3&&r.includes(d.item)&&!items.includes(d.item)&&!text.includes(d.item))return ''}
  // 不能改順序：先提到的店或餐點一定要是第一名的（同一個位置有長短兩種寫法時，認比較長的）
  if(allowed.length){let first=null;
    allowed.forEach((a,i)=>[shortStore(a.store),...String(a.items).split(/[、＋]/)].filter(x=>x.length>=2).forEach(nm=>{const at=r.indexOf(nm);
      if(at>=0&&(!first||at<first.at||at===first.at&&nm.length>first.len))first={at,len:nm.length,i}}));
    if(first&&first.i!==0)return ''}
  return r.trim()}
const shortStore=s=>String(s).split(/[\s(（]/)[0];
// 使用者按了確認 → 方案確認（Consent）
const consent=(store,items,total)=>({item:`${store}｜${items.join('＋')}`,maxTotal:total});
// 吃完的感想 → 反饋（Feedback）
const feedback=(taskID,text)=>({taskID,text});

// ═════ 03 解決方案 ═════
// 所有可能 → 去掉不行的（每個都記原因）→ 照偏好排順序。AI 不參與排除。
const HOT=o=>['湯','粥','鍋'].includes(o.cat)||/湯|粥|鍋/.test(o.item);
const FRESH=o=>!HOT(o)&&o.cat==='沙拉'||!HOT(o)&&/蔬菜|沙拉|苦瓜|絲瓜|蘿蔔|青菜|涼/.test(o.item);
const SOURHOT=o=>o.spicy||/酸|泡菜|蕃茄|番茄|椒麻|麻辣|咖[哩喱]/.test(o.item);
// 學到的規則套用到哪：同一家店（或「全部」）的同一樣東西；外送慢是整家店；「辣」是所有會辣的
const RULE_W={good:20,slow:-15,spicy:-10,sweet:-3,salty:-3,small:-3};
const ruleHits=(r,o)=>(r.store==='全部'||r.store===o.store)&&(r.object==='外送'||(r.object==='辣'?!!o.spicy:
  o.item.includes(r.object)||r.object.includes(o.item)||o.gift.includes(r.object)));
// 標準化：最低→0、最高→1；大家一樣就都給 1（不影響排名）。越低越好的（價格、時間）傳負數進來
const minmax=xs=>{const lo=Math.min(...xs),hi=Math.max(...xs);return xs.map(x=>hi===lo?1:(x-lo)/(hi-lo))};
// 權重（總和 100）：個人偏好、時間、價格、評分、多樣性與天氣。趕時間／省錢時那一項拉到 50，其他照比例縮
const BASE_W={pref:35,time:25,price:20,rating:10,variety:10};
function weights(mode){const k=mode==='rush'?'time':mode==='save'?'price':null;if(!k)return {...BASE_W};
  const rest=100-BASE_W[k],w={};for(const [a,v] of Object.entries(BASE_W))w[a]=a===k?50:v*50/rest;return w}
function solve(nd,{data,now,prefs={},rules=[],orders=[],weather={kind:''},text='',when=null,hits=[],budgetLeft=Infinity,extraEta=0,blocked=[]}){
  const deadline=parseHM(nd.deadline),likes=prefs.likes||{},stores=prefs.stores||{},maxEta=prefs.maxEta||35;
  const fast=/快|趕/.test(text),light=/清淡|健康|清爽|輕食/.test(text);
  // 這次的模式：趕時間（說快／趕，或離最晚時間不到 45 分）、省錢（說便宜，或這週預算不到兩餐）、一般
  // need() 沒有期限時會填「現在＋最久等的時間」，那是預設值，不算趕
  const slack=when==null&&deadline!=null&&deadline!==now+maxEta?deadline-now:Infinity;
  const mode=fast||slack<45?'rush':/便宜|省錢|平價|省一點/.test(text)||budgetLeft<2*nd.maxTotal?'save':'normal';
  const recentOily=orders.filter(x=>x.status==='done').slice(-5).some(x=>(x.items||[]).some(it=>{
    const r=data.find(d=>d.store===x.store&&d.item===(it.item||it));return r&&r.oily>=4}));
  // 最近三餐都同一類，就換換口味（這次有指名就不換）
  const done=orders.filter(x=>x.status==='done').slice(-3);
  const bored=done.length===3&&done.every(x=>x.cat===done[0].cat)&&!text.includes(done[0].cat)?done[0].cat:'';
  const out=[],pass=[];
  for(const r0 of data){
    // 地點（系館）多算的外送時間
    const o=extraEta?{...r0,eta:r0.eta+extraEta}:r0;
    const total=o.price+o.fee,arrive=when!=null?when:now+o.eta;let why='';
    const bad=nd.noEat.find(a=>o.item.includes(a)||o.contains===a);
    if(when!=null?!openAt(o,when-o.eta):!openAt(o,now))why=when!=null?'那時候沒開':'現在沒開';
    else if(blocked.includes(o.store))why='店家剛剛缺貨取消，暫時不推';
    else if(bad)why='含不吃的'+bad;
    else if(o.spicy&&prefs.noSpicy)why='會辣';
    else if(total>nd.maxTotal)why=`含運費${o.est?'約':''} ${total} 元，超過 ${nd.maxTotal} 元`;
    else if(total>budgetLeft)why=`超過本週剩下的 ${budgetLeft} 元`;
    else if(when!=null?when<now+o.eta:deadline!=null&&now+o.eta>deadline)why=`${hm(now+o.eta)} 才到，趕不上 ${nd.deadline}`;
    else if(when==null&&o.eta>maxEta)why=`要等 ${o.eta} 分，超過 ${maxEta} 分`;
    else if(nd.hot&&!o.hot)why='不是熱的';
    else if(nd.staples.length&&!nd.staples.includes(o.staple))why='不是'+nd.staples.join('或');
    else if((stores[o.store]||0)<=-2)why='你說過不想再吃這家';
    else{const h=rules.find(r=>r.hard&&ruleHits(r,o)&&!(r.object!=='辣'&&o.gift.includes(r.object)));if(h)why=`你說過${h.store==='全部'?'':h.store+'的'}${h.rule}`}
    if(why){out.push({store:o.store,item:o.item,total,why});continue}
    // ── 各項原始分（還沒標準化）──
    let pref=0,vari=0,penalty=0;const head=[],tail=[],notes=[];
    // 學到的規則：只用在同一家店的同一樣東西（外送慢是整家店）
    // 影響大小＝基本分 ×（信心度或衰減後的權重）×2：說一次（0.5）＝基本分，說兩次以上（1.0）＝兩倍
    let learned=0;
    for(const r of rules){if(!ruleHits(r,o))continue;
      if(r.hard){const n='不要'+r.object;if(!notes.includes(n)){notes.push(n);head.push(`你說過以後不要${r.object}，備註不要附`)}continue}
      const f=2*(r.weight??r.confidence??0.5),d=(RULE_W[r.kind]||0)*f,again=f>=1.5?'說過不只一次':'上次說';
      pref+=d;learned+=d;
      if(r.kind==='good')head.push(`你${f>=1.5?'不只一次說':'說過'}${r.object}很好吃`);
      else if(r.kind==='slow')head.push(`${again}送太慢，這次往後排`);
      else if(r.kind==='spicy')head.push(`${again}${r.object}太辣，這次備註少辣${f>=1.5?'，扣分加倍':''}`);
      else if(r.kind==='small')head.push(`${again}${r.object}份量太少，可以多點一份`);
      else if(r.note)head.push(`${again}${r.object}${r.kind==='sweet'?'太甜':'太鹹'}，這次備註${r.note.replace(r.object,'')}${f>=1.5?'，扣分加倍':''}`);
      if(r.note&&!notes.includes(r.note))notes.push(r.note)}
    const n=o.count+orders.filter(x=>x.status==='done'&&x.store===o.store).length;
    if(n){pref+=Math.min(n,3)*6;head.push(`你點過 ${n} 次`)}
    if(o.gift)pref+=10;
    const named=hits.find(x=>x.length>=2&&(o.item.includes(x)||o.store.includes(x)));
    if(named){pref+=35;head.push('有你說的'+named)}
    if(text.includes(o.cat)&&o.cat.length>1||o.cat.length===1&&text.includes(o.cat))pref+=30;
    if(nd.hot)head.push('熱的'+(nd.staples.length?o.staple:o.cat));
    else if(!named&&nd.staples.length)head.push('你想吃'+o.staple);
    else if(!named&&text.includes(o.cat))head.push('你想吃'+o.cat);
    const lk=likes[o.cat]||0,st=stores[o.store]||0;
    if(lk){pref+=lk*8;if(lk>0)head.push('你喜歡'+o.cat)}
    if(st){pref+=st*6;if(st>0)head.push('上次滿意這家')}
    if(fast&&o.eta<=20)head.push('送得快');
    if(light&&['粥','湯','沙拉'].includes(o.cat)){pref+=30;head.push('清爽')}
    // 多樣性與天氣
    if(o.lastDays!=null&&o.lastDays<3){vari-=30;penalty-=20}
    if(bored&&o.cat===bored)vari-=60;
    // 天氣：冷天推熱的；熱天推清爽或酸辣，少推熱湯；下雨推熱的
    if(weather.kind==='cold'&&HOT(o)){vari+=15;head.push('天冷吃熱的')}
    if(weather.rain&&o.hot){vari+=8;if(weather.kind!=='cold'&&HOT(o))head.push('下雨吃熱的')}
    if(weather.kind==='hot'){if(FRESH(o)){vari+=15;head.push('天熱吃清爽')}else if(SOURHOT(o)){vari+=15;head.push('天熱吃酸辣開胃')}else if(HOT(o)&&!text.includes(o.cat))vari-=8}
    // 模糊軟限制：「不喜歡太油，但偶爾可以」→ 油膩度 4 以上扣分；最近 5 餐都沒吃油的，扣一半
    if(prefs.oily==='less'&&o.oily>=4){const p=recentOily?15:7.5;penalty-=p;
      tail.push(`偏油（${o.oily}/5），你說過不喜歡太油${recentOily?'':'，最近都吃得清淡所以只扣一半'}`)}
    tail.push(`含運費${o.est?'約':''} $${total}，在 $${nd.maxTotal} 內`,`${hm(arrive)} 到，趕得上`);
    pass.push({store:o.store,items:o.item+(o.gift?'＋'+o.gift:''),total,etaMinutes:o.eta,reasons:[...head,...tail].join('；'),
      id:o.id,notes,short:head.slice(0,3).join('、')||'評分 '+o.rating,learned:Math.round(learned*10)/10,raw:{pref,vari,penalty,rating:o.rating}});
  }
  // ── 標準化到 0~1，乘上這次模式的權重（總和 100）──
  const w=weights(mode),r1=x=>Math.round(x*10)/10;
  const N={pref:minmax(pass.map(x=>x.raw.pref)),time:minmax(pass.map(x=>-x.etaMinutes)),price:minmax(pass.map(x=>-x.total)),
    rating:minmax(pass.map(x=>x.raw.rating)),variety:minmax(pass.map(x=>x.raw.vari))};
  pass.forEach((x,i)=>{const parts={};for(const k of Object.keys(w))parts[k]=r1(w[k]*N[k][i]);parts.penalty=x.raw.penalty;
    parts.total=r1(parts.pref+parts.time+parts.price+parts.rating+parts.variety+parts.penalty);parts.mode=mode;
    x.parts=parts;x.s=parts.total;delete x.raw});
  pass.sort((a,b)=>b.s-a.s||a.etaMinutes-b.etaMinutes);
  return {proposals:pass,out,bored,mode,weights:w,relax:pass.length?'':relax(out,nd,data)};
}
// 排除原因分類（工作紀錄的「過濾」步驟、放寬建議都用）
function tally(out){const c={};for(const x of out){
  const k=/沒開/.test(x.why)?'沒開':/缺貨/.test(x.why)?'缺貨':/超過 \d+ 元|預算|剩下/.test(x.why)?'太貴':/趕不上|超過 \d+ 分/.test(x.why)?'來不及':
    /不吃|辣|以後不要|不想再吃/.test(x.why)?'不吃':'不合條件';c[k]=(c[k]||0)+1}return c}
// 一家都不剩：統計原因，告訴使用者可以怎麼放寬
function relax(out,nd,data){
  if(!data.length)return '沒有店家資料。';
  const c=tally(out);
  const tips=[];
  if(c['太貴']){const min=Math.min(...out.filter(x=>/超過 \d+ 元/.test(x.why)).map(x=>x.total));if(isFinite(min))tips.push(`預算放寬到 ${min} 元`)}
  if(c['來不及'])tips.push('晚一點送，或說「X 點送到」預約');
  if(c['沒開'])tips.push('改成預約，例如「明天 12 點送到」');
  if(c['不合條件'])tips.push(nd.hot||nd.staples.length?'不限熱的或飯麵':'換個說法');
  return `${data.length} 個餐點都被排除（${Object.entries(c).map(([k,v])=>k+' '+v+' 個').join('、')}）。可以試試：${tips.join('；')||'換個說法'}。`;
}

// 全被濾光就依序放寬：預算 +15% → 冷熱不拘 → 飯麵不拘。不吃的東西、辣、時間、營業、本週預算永遠不放寬
function solveRelaxed(nd,opt){let need={...nd},r=solve(need,opt);const relaxed=[];
  const steps=[n=>{const m=Math.floor(n.maxTotal*1.15);return [{...n,maxTotal:m},`預算 ${n.maxTotal}→${m} 元`]},
    n=>n.hot?[{...n,hot:false},'冷熱不拘']:null,n=>n.staples.length?[{...n,staples:[]},'飯麵不拘']:null];
  for(const step of steps){if(r.proposals.length)break;const x=step(need);if(!x)continue;
    need=x[0];relaxed.push(x[1]);r=solve(need,opt)}
  return {...r,need,relaxed}}

// ═════ 04 代理人 ═════
// 模擬平台。付錢前再核對一次：內容要一樣、金額不能超過使用者同意的
const STATES=['已下單','店家已接單','製作中','外送員已取餐','配送中','已送達'];
function place(c,quote,seq){
  if(quote.item!==c.item)return {ok:false,reason:'平台上的內容跟你同意的不一樣，先不付款，回頭問你。'};
  if(quote.total>c.maxTotal)return {ok:false,reason:`結帳金額 ${quote.total} 元，超過你同意的 ${c.maxTotal} 元，先不付款，回頭問你。`};
  return {ok:true,order:{taskID:'T'+(1000+seq),item:c.item,total:quote.total,state:STATES[0]}};
}
function advance(o){const i=STATES.indexOf(o.state);
  if(i<0||i===STATES.length-1)throw new Error(`訂單「${o.state}」不能再往下`);
  return {...o,state:STATES[i+1]}}
// 「已取消」全班規格沒有，我們先加，待技術長向各組提出
function cancel(o){const i=STATES.indexOf(o.state);
  if(i<0)return {ok:false,reason:`訂單已經${o.state}`};
  if(i>=2)return {ok:false,reason:'店家已開始製作，無法取消'};
  return {ok:true,order:{...o,state:'已取消'}}}
// 事先授權：符合條件就直接挑好、填好結帳單（付款仍要使用者自己按）
// 條件：授權開著、合計在授權上限內、運費不是估的（金額要確定）、限點過的店時要點過這家
function authOK(auth,p,row,orders=[]){if(!auth||!auth.on)return {ok:false,why:'沒有授權'};
  if(row.est)return {ok:false,why:'運費是估的，金額還不確定，要你自己挑'};
  if(p.total>auth.cap)return {ok:false,why:`第一名合計 ${p.total} 元，超過授權的 ${auth.cap} 元`};
  if(auth.known&&!(row.count>0||orders.some(o=>o.status==='done'&&o.store===row.store)))return {ok:false,why:'第一名是沒點過的店'};
  return {ok:true,why:''}}
// 結帳預覽：逐項核對，全部打勾才能付款（place() 付款前也會再核對一次）
function preview(c,quote){const same=quote.item===c.item,under=quote.total<=c.maxTotal;
  return {ok:same&&under,checks:[
    {ok:same,text:same?'內容跟你同意的一樣':`平台上的內容「${quote.item}」跟你同意的「${c.item}」不一樣`},
    {ok:under,text:under?`結帳 ${quote.total} 元，沒超過你同意的 ${c.maxTotal} 元`:`結帳 ${quote.total} 元，超過你同意的 ${c.maxTotal} 元`}]}}
// 故障①：店家延遲 → 重算送達時間，跟最晚時間比
function delayCheck({now,remaining,add,deadline=null}){const arrive=now+remaining+add;
  if(deadline==null)return {ok:true,arrive,late:0,msg:`店家說要延遲 ${add} 分鐘，預計 ${hm(arrive)} 送到。`};
  const late=Math.max(0,arrive-deadline),ok=late===0;
  return {ok,arrive,late,msg:`店家說要延遲 ${add} 分鐘，預計 ${hm(arrive)} 送到，`+(ok?`還趕得上 ${hm(deadline)}。`:`會比 ${hm(deadline)} 晚 ${late} 分鐘。`)}}
// 故障②：店家缺貨取消（外送員取餐前都可能發生）。「已取消」全班規格沒有，我們先加
function storeCancel(o){const i=STATES.indexOf(o.state);
  if(i<0||i>=3)return {ok:false,reason:`訂單已經${o.state}，不會缺貨取消`};
  return {ok:true,order:{...o,state:'已取消'},reason:'店家缺貨，取消了這張訂單'}}
// 缺貨後改推：照原本的排序，跳過暫時排除的店
const nextBest=(proposals,blocked)=>proposals.find(p=>!blocked.includes(p.store))||null;
const spent=orders=>orders.filter(o=>o.state==='已送達').reduce((a,o)=>a+o.total,0);

// ═════ 05 智慧學習 ═════
// 一句感想 → 規則（Rule）。只認這六種，認不出來就照實說，不亂改推薦。
const KINDS=[
  ['sweet',/太甜|好甜|很甜|超甜|[那這]麼甜/],
  ['spicy',/太辣|好辣|很辣|超辣|[那這]麼辣/],
  ['salty',/太鹹|好鹹|很鹹|超鹹|[那這]麼鹹/],
  ['slow',/太慢|好慢|很慢|超慢|等(?:好|很|太)?久|晚到|遲到/],
  ['small',/份量太少|分量太少|太少|不夠吃|吃不飽|量(?:太)?少/],
  ['good',t=>/好吃|好喝|讚|不錯/.test(t)&&!/不好吃|不好喝|難吃|不讚/.test(t)]];
const DRINK=/茶|奶|咖啡|汁|飲|可樂|豆漿/;
const clean=s=>s.replace(/[（(].*?[)）]/g,'').trim();
function lcs(a,b){let best=0;for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){let k=0;while(a[i+k]&&a[i+k]===b[j+k])k++;if(k>best)best=k}return best}
// 分級：明確指令（以後不要…）→ 硬條件，信心度 1.0、不衰減；單次抱怨 → 軟偏好，信心度 0.5；
// 同一件事說第 2 次（mergeRules）→ 信心度 1.0。at＝這句話的時間（毫秒），用來算衰減
const EXPLICIT=/以後|再也|永遠|都不要|別再/,NEVER=/不要|不吃|不點|別再/;
const rid=()=>'R'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function learn(fb,order,at=Date.now()){
  const t=fb.text,names=order.items.map(clean),got=[];
  const obj=names.find(n=>t.includes(n))||names.find(n=>lcs(n,t)>=Math.min(3,n.length))||names[0]||'';
  // 「以後不要那麼甜」是嫌太甜，不是不要了
  if(EXPLICIT.test(t)&&NEVER.test(t)&&!/(不要|別再)(那麼|這麼|太|再那麼|那樣)/.test(t)){
    const spicy=/辣/.test(t)&&!names.some(n=>t.includes(n)),o=spicy?'辣':obj;
    const rule={store:spicy?'全部':order.store,object:o,rule:spicy?'以後不吃辣':'以後不要'+o,kind:'never',note:'',hard:true,
      confidence:1,count:1,last_updated:at,taskID:fb.taskID,id:rid()};
    return {rules:[rule],raw:false,say:`記住了，這是硬條件：${spicy?'以後都不推會辣的':`以後不推${order.store}的${o}`}。輸入「規則」可以刪掉。`}}
  for(const [kind,re] of KINDS){if(!(typeof re==='function'?re(t):re.test(t)))continue;
    const o=kind==='slow'?'外送':obj,drink=DRINK.test(o);
    const rule={sweet:drink?'太甜，下次選半糖':'太甜，下次備註少糖',spicy:'太辣，下次備註少辣',salty:'太鹹，下次備註少鹽',
      slow:'送太慢，下次先排別家',small:'份量太少，下次提醒多點一份',good:'很好吃，下次優先推薦'}[kind];
    const note={sweet:o+(drink?'半糖':'少糖'),spicy:'少辣',salty:'少鹽'}[kind]||'';
    got.push({store:order.store,object:o,rule,kind,note,confidence:0.5,count:1,last_updated:at,taskID:fb.taskID,id:rid()})}
  if(!got.length)return {rules:[],raw:true,say:`我先記下原話：「${t}」。這句我還不知道要怎麼改，之後會再學。`};
  const onlyGood=got.every(r=>r.kind==='good');
  return {rules:got,raw:false,say:(onlyGood?'太好了！記下來了：':'不好意思！我記下來了，下次會注意：')+got.map(r=>`${r.store}的${r.object}，${r.rule}`).join('；')+'。'};
}
const removeRule=(rules,id)=>rules.filter(r=>r.id!==id);
// 新學到的規則併進舊的：同一家店、同一樣東西、同一種意見 → 同一條，次數＋1，第 2 次起信心度 1.0
function mergeRules(rules,incoming){const out=rules.map(r=>({...r}));
  for(const x of incoming){const old=out.find(r=>r.store===x.store&&r.object===x.object&&r.kind===x.kind);
    if(!old){out.push({...x});continue}
    old.count=(old.count||1)+1;old.confidence=old.hard||old.count>=2?1:0.5;
    Object.assign(old,{last_updated:x.last_updated,taskID:x.taskID,rule:x.rule,note:x.note})}
  return out}
// 時間衰減：每過 30 天權重 ×0.8，低於 0.2 歸檔（不再使用，但留著可以看）。硬條件不衰減
const DAY=864e5;
function decay(r,nowMs){const days=Math.max(0,Math.floor((nowMs-(r.last_updated??nowMs))/DAY));
  if(r.hard)return {weight:1,days,periods:0,archived:false,status:'硬條件，不會減弱'};
  const periods=Math.floor(days/30),weight=Math.round((r.confidence??0.5)*0.8**periods*1000)/1000,archived=weight<0.2;
  return {weight,days,periods,archived,status:archived?`已歸檔（${days} 天沒再提）`:periods?`減弱中（${days} 天沒再提）`:'生效中'}}
const activeRules=(rules,nowMs)=>rules.map(r=>({...r,...decay(r,nowMs)})).filter(r=>!r.archived);

// ── 課表（上傳後 AI 讀出來，使用者確認過才存）──
// 一筆：{day:1～7（星期一～日）, start, end（一天中的分鐘數）, name, room}
const WEEK='一二三四五六日';
// 整理 AI 讀出來的課表：時間轉分鐘、去掉缺欄位的、排序；不合理的地方寫在 warn，讓使用者確認
function ttClean(rows){const out=[];
  for(const r of Array.isArray(rows)?rows:[]){if(!r||typeof r!=='object')continue;
    const day=Math.round(+r.day),s=typeof r.start==='number'?r.start:parseHM(r.start),e=typeof r.end==='number'?r.end:parseHM(r.end);
    const name=String(r.name??'').trim().slice(0,20);
    if(!(day>=1&&day<=7)||s==null||e==null||!name)continue;
    out.push({day,start:s,end:e,name,room:String(r.room??'').trim().slice(0,20)})}
  out.sort((a,b)=>a.day-b.day||a.start-b.start||a.end-b.end);
  out.forEach((r,i)=>{const p=[];
    if(r.end<=r.start)p.push('下課比上課早');
    if(r.start<360||r.end>1380)p.push('時間太早或太晚');
    if(r.end-r.start>240)p.push('一堂超過 4 小時');
    const o=out.find((x,j)=>j!==i&&x.day===r.day&&x.start<r.end&&r.start<x.end);if(o)p.push(`跟「${o.name}」時間重疊`);
    r.warn=p.join('、')});
  return out}
// 某一天（1～7）的上課時間，給鬧鐘用：[[上課, 下課], …]
const ttDay=(rows,day)=>(rows||[]).filter(r=>r.day===day&&!r.warn).map(r=>[r.start,r.end]);
// 某一天要在下課前提醒的兩餐：午餐＝11:40～13:00 下課的那堂（例如第四節），晚餐＝16:50～19:30 下課的那堂；沒有就照 11:30／18:30
function ttMeals(rows,day){const today=(rows||[]).filter(r=>r.day===day&&!r.warn),out=[];
  for(const [meal,label,a,b] of [[MEALS[0],'午餐',700,780],[MEALS[1],'晚餐',1010,1170]]){
    const c=today.filter(r=>r.end>=a&&r.end<=b).sort((x,y)=>y.end-x.end)[0];
    if(c)out.push({meal,label,end:c.end,name:c.name})}
  return out}
// 用一句話改課表，只改說到的那一格：「週三下午是體育」「週五 14:10 沒課」「週二 13:10-14:00 是體育」
function ttEdit(rows,text){const t=String(text||'');
  const dm=t.match(/(?:週|周|星期|禮拜)\s*([一二三四五六日天])/);
  if(!dm)return {ask:'要改星期幾哪一堂？例如「週三下午是體育」或「週五 14:10 沒課」。'};
  const day=dm[1]==='天'?7:WEEK.indexOf(dm[1])+1,dayName='週'+WEEK[day-1];
  const tm=[...t.matchAll(/(\d{1,2})[:：](\d{2})/g)].map(m=>+m[1]*60+ +m[2]);
  const nm=t.match(/(?:是|改成|改為|換成)\s*([^\s，,。！!？?]+)/),del=/沒課|沒有課|刪掉|刪除|不用上|停課/.test(t);
  const range=/上午|早上/.test(t)?[0,720]:/中午/.test(t)?[660,840]:/下午/.test(t)?[720,1080]:/晚上/.test(t)?[1080,1440]:null;
  const list=rows.map((r,i)=>({r,i})).filter(({r})=>r.day===day&&(tm.length?tm[0]>=r.start&&tm[0]<r.end:range?r.start>=range[0]&&r.start<range[1]:true));
  const show=r=>`${dayName} ${hm(r.start)}–${hm(r.end)} ${r.name}`;
  if(!del&&!nm)return {ask:'要改成什麼？例如「週三下午是體育」；沒有這堂課就說「沒課」。'};
  if(list.length>1)return {ask:`${dayName}${range||tm.length?'這個時段':''}有 ${list.length} 堂：${list.map(x=>show(x.r)).join('；')}。說清楚是幾點那堂，例如「${dayName} ${hm(list[0].r.start)} 是…」。`};
  if(!list.length){
    if(!del&&tm.length>=2&&tm[1]>tm[0]){const add={day,start:tm[0],end:tm[1],name:nm[1].slice(0,20),room:''};
      return {rows:ttClean([...rows,add]),changed:`新增 ${show(add)}`}}
    return {ask:`${dayName}${range||tm.length?'這個時段':''}沒有課。要新增的話說時間，例如「${dayName} 13:10-14:00 是${nm?nm[1]:'體育'}」。`}}
  const {r,i}=list[0];
  if(del)return {rows:ttClean(rows.filter((_,j)=>j!==i)),changed:`刪掉 ${show(r)}`};
  const next=rows.map((x,j)=>j===i?{...x,name:nm[1].slice(0,20)}:x);
  return {rows:ttClean(next),changed:`${show(r)} → ${nm[1].slice(0,20)}`}}

const Core={STORES,DEMO_STORES,EST_FEE,DEF_HOURS,MEALS,STATES,PLACES,SCENARIOS,rows,hm,parseHM,openAt,
  placeExtra,lead,nextFrom,inClass,cheapest,oily,minmax,weights,solveRelaxed,alarm,parseWhen,wants,need,consent,feedback,solve,place,advance,cancel,spent,learn,removeRule,mergeRules,decay,activeRules,preview,authOK,delayCheck,storeCancel,nextBest,tally,
  AI_INTENTS,cnNums,checkAI,mergeNeed,needFrom,queryText,askFirst,safeReply,
  WEEK,ttClean,ttDay,ttMeals,ttEdit,CLASS_LEAD};
if(typeof module!=='undefined')module.exports=Core;
globalThis.Core=Core;
})();
