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

const HOT_FOOD=r=>!(['沙拉','飲料'].includes(r.cat)||/涼|沙拉|三明治|奶茶/.test(r.item));
const STAPLE=cat=>/飯|丼/.test(cat)?'飯':cat==='麵'?'麵':'其他';
function rows(stores){
  return stores.flatMap(([p,store,fee,eta,rating,items,x={}])=>items.map(([item,cat,price,spicy])=>{
    const r={p,store,item,cat,price,fee:fee??EST_FEE,est:fee==null,eta,rating,spicy:spicy||0,
      hours:x.hours||DEF_HOURS,count:x.count||0,lastDays:x.lastDays??null,gift:x.gift||'',contains:x.contains||''};
    r.hot=HOT_FOOD(r);r.staple=STAPLE(cat);return r})).map((r,id)=>({id,...r}));
}

// ── 時間 ──
const hm=m=>(m>=1440?'明天 ':'')+String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const parseHM=s=>{if(s==null||s==='')return null;const m=String(s).match(/(明天\s*)?(\d{1,2}):(\d{2})/);return m?(m[1]?1440:0)+(+m[2])*60+(+m[3]):null};
const openAt=(r,m)=>(r.hours||DEF_HOURS).some(([a,b])=>m%1440>=a&&m%1440<b);

// ═════ 01 智慧鬧鐘 ═════
// 預設 11:30 午餐、18:30 晚餐。有下一件事（例如上課）時，最晚吃到＝那件事前 20 分；
// 要提早多久開口＝送餐約 30 分＋緩衝 5 分。
const MEALS=[690,1110];
function alarm({now,meals=MEALS,nextEvent=null,place='',asked='',active=false,force=false,budgetLeft=Infinity}){
  const dl=base=>nextEvent!=null&&nextEvent>now?nextEvent-20:base+60;
  const wake=deadline=>({at:hm(now),place,deadline:hm(deadline)});
  const ev=nextEvent!=null&&nextEvent>now?`，${hm(nextEvent)} 有事，${hm(nextEvent-20)} 前要吃到`:'';
  if(force)return {speak:true,key:'now'+now,why:'你按了「現在就叫我」'+ev,wake:wake(dl(now))};
  if(active)return {speak:false,why:'這一餐已經有訂單在送'};
  for(const meal of meals){
    const deadline=dl(meal),from=Math.min(meal,deadline-35),key=String(meal);
    if(now<from||now>=meal+90||now>=deadline)continue;
    if(asked===key)return {speak:false,why:'這一餐已經問過了'};
    if(budgetLeft<80)return {speak:false,why:'本週預算快用完了'};
    return {speak:true,key,why:`${meal<900?'午餐':'晚餐'}時間到了`+ev,wake:wake(deadline)};
  }
  return {speak:false,why:'現在不是吃飯時間'};
}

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
// 使用者按了確認 → 方案確認（Consent）
const consent=(store,items,total)=>({item:`${store}｜${items.join('＋')}`,maxTotal:total});
// 吃完的感想 → 反饋（Feedback）
const feedback=(taskID,text)=>({taskID,text});

// ═════ 03 解決方案 ═════
// 所有可能 → 去掉不行的（每個都記原因）→ 照偏好排順序。AI 不參與排除。
const HOT=o=>['湯','粥','鍋'].includes(o.cat)||/湯|粥|鍋/.test(o.item);
const FRESH=o=>!HOT(o)&&o.cat==='沙拉'||!HOT(o)&&/蔬菜|沙拉|苦瓜|絲瓜|蘿蔔|青菜|涼/.test(o.item);
const SOURHOT=o=>o.spicy||/酸|泡菜|蕃茄|番茄|椒麻|麻辣|咖[哩喱]/.test(o.item);
function solve(nd,{data,now,prefs={},rules=[],orders=[],weather={kind:''},text='',when=null,hits=[],budgetLeft=Infinity}){
  const deadline=parseHM(nd.deadline),likes=prefs.likes||{},stores=prefs.stores||{},maxEta=prefs.maxEta||35;
  const fast=/快|趕/.test(text),light=/清淡|健康|清爽|輕食/.test(text);
  // 最近三餐都同一類，就換換口味（這次有指名就不換）
  const done=orders.filter(x=>x.status==='done').slice(-3);
  const bored=done.length===3&&done.every(x=>x.cat===done[0].cat)&&!text.includes(done[0].cat)?done[0].cat:'';
  const out=[],pass=[];
  for(const o of data){
    const total=o.price+o.fee,arrive=when!=null?when:now+o.eta;let why='';
    const bad=nd.noEat.find(a=>o.item.includes(a)||o.contains===a);
    if(when!=null?!openAt(o,when-o.eta):!openAt(o,now))why=when!=null?'那時候沒開':'現在沒開';
    else if(bad)why='含不吃的'+bad;
    else if(o.spicy&&prefs.noSpicy)why='會辣';
    else if(total>nd.maxTotal)why=`含運費${o.est?'約':''} ${total} 元，超過 ${nd.maxTotal} 元`;
    else if(total>budgetLeft)why=`超過本週剩下的 ${budgetLeft} 元`;
    else if(when!=null?when<now+o.eta:deadline!=null&&now+o.eta>deadline)why=`${hm(now+o.eta)} 才到，趕不上 ${nd.deadline}`;
    else if(when==null&&o.eta>maxEta)why=`要等 ${o.eta} 分，超過 ${maxEta} 分`;
    else if(nd.hot&&!o.hot)why='不是熱的';
    else if(nd.staples.length&&!nd.staples.includes(o.staple))why='不是'+nd.staples.join('或');
    else if((stores[o.store]||0)<=-2)why='你說過不想再吃這家';
    if(why){out.push({store:o.store,item:o.item,total,why});continue}
    let s=o.rating*10-total/10-o.eta/3;const head=[],tail=[],notes=[];
    // 學到的規則：只用在同一家店的同一樣東西（外送慢是整家店）
    for(const r of rules){if(r.store!==o.store)continue;
      if(!(r.object==='外送'||o.item.includes(r.object)||r.object.includes(o.item)||o.gift.includes(r.object)))continue;
      if(r.kind==='good'){s+=20;head.push(`你說過${r.object}很好吃`)}
      else if(r.kind==='slow'){s-=15;head.push('上次說送太慢，這次往後排')}
      else if(r.kind==='spicy'){s-=20;head.push(`上次說${r.object}太辣，這次備註少辣`)}
      else if(r.kind==='small')head.push(`上次說${r.object}份量太少，可以多點一份`);
      else if(r.note)head.push(`上次說${r.object}${r.kind==='sweet'?'太甜':'太鹹'}，這次備註${r.note.replace(r.object,'')}`);
      if(r.note&&!notes.includes(r.note))notes.push(r.note)}
    const n=o.count+orders.filter(x=>x.status==='done'&&x.store===o.store).length;
    if(n){s+=Math.min(n,3)*6;head.push(`你點過 ${n} 次`)}
    if(o.lastDays!=null&&o.lastDays<3)s-=30;
    const named=hits.find(x=>x.length>=2&&(o.item.includes(x)||o.store.includes(x)));
    if(named){s+=35;head.push('有你說的'+named)}
    if(text.includes(o.cat)&&o.cat.length>1||o.cat.length===1&&text.includes(o.cat)){s+=30}
    if(nd.hot)head.push('熱的'+(nd.staples.length?o.staple:o.cat));
    else if(!named&&nd.staples.length)head.push('你想吃'+o.staple);
    else if(!named&&text.includes(o.cat))head.push('你想吃'+o.cat);
    const lk=likes[o.cat]||0,st=stores[o.store]||0;
    if(lk){s+=lk*8;if(lk>0)head.push('你喜歡'+o.cat)}
    if(st){s+=st*6;if(st>0)head.push('上次滿意這家')}
    if(fast){s-=o.eta;if(o.eta<=20)head.push('送得快')}
    if(light&&['粥','湯','沙拉'].includes(o.cat)){s+=30;head.push('清爽')}
    if(bored&&o.cat===bored)s-=60;
    // 天氣：冷天推熱的；熱天推清爽或酸辣，少推熱湯
    if(weather.kind==='cold'&&HOT(o)){s+=15;head.push('天冷吃熱的')}
    if(weather.kind==='hot'){if(FRESH(o)){s+=15;head.push('天熱吃清爽')}else if(SOURHOT(o)){s+=15;head.push('天熱吃酸辣開胃')}else if(HOT(o)&&!text.includes(o.cat))s-=8}
    tail.push(`含運費${o.est?'約':''} $${total}，在 $${nd.maxTotal} 內`,`${hm(arrive)} 到，趕得上`);
    pass.push({store:o.store,items:o.item+(o.gift?'＋'+o.gift:''),total,etaMinutes:o.eta,reasons:[...head,...tail].join('；'),
      id:o.id,notes,s,short:head.slice(0,3).join('、')||'評分 '+o.rating});
  }
  pass.sort((a,b)=>b.s-a.s||a.etaMinutes-b.etaMinutes);
  return {proposals:pass,out,bored,relax:pass.length?'':relax(out,nd,data)};
}
// 一家都不剩：統計原因，告訴使用者可以怎麼放寬
function relax(out,nd,data){
  if(!data.length)return '沒有店家資料。';
  const c={};for(const x of out){const k=/沒開/.test(x.why)?'沒開':/超過 \d+ 元|預算|剩下/.test(x.why)?'太貴':/趕不上|超過 \d+ 分/.test(x.why)?'來不及':/不吃|辣/.test(x.why)?'不吃':'不合條件';c[k]=(c[k]||0)+1}
  const tips=[];
  if(c['太貴']){const min=Math.min(...out.filter(x=>/超過 \d+ 元/.test(x.why)).map(x=>x.total));if(isFinite(min))tips.push(`預算放寬到 ${min} 元`)}
  if(c['來不及'])tips.push('晚一點送，或說「X 點送到」預約');
  if(c['沒開'])tips.push('改成預約，例如「明天 12 點送到」');
  if(c['不合條件'])tips.push(nd.hot||nd.staples.length?'不限熱的或飯麵':'換個說法');
  return `${data.length} 個餐點都被排除（${Object.entries(c).map(([k,v])=>k+' '+v+' 個').join('、')}）。可以試試：${tips.join('；')||'換個說法'}。`;
}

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
const spent=orders=>orders.filter(o=>o.state==='已送達').reduce((a,o)=>a+o.total,0);

// ═════ 05 智慧學習 ═════
// 一句感想 → 規則（Rule）。只認這六種，認不出來就照實說，不亂改推薦。
const KINDS=[
  ['sweet',/太甜|好甜|很甜|超甜/],
  ['spicy',/太辣|好辣|很辣|超辣/],
  ['salty',/太鹹|好鹹|很鹹|超鹹/],
  ['slow',/太慢|好慢|很慢|超慢|等(?:好|很|太)?久|晚到|遲到/],
  ['small',/份量太少|分量太少|太少|不夠吃|吃不飽|量(?:太)?少/],
  ['good',t=>/好吃|好喝|讚|不錯/.test(t)&&!/不好吃|不好喝|難吃|不讚/.test(t)]];
const DRINK=/茶|奶|咖啡|汁|飲|可樂|豆漿/;
const clean=s=>s.replace(/[（(].*?[)）]/g,'').trim();
function lcs(a,b){let best=0;for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){let k=0;while(a[i+k]&&a[i+k]===b[j+k])k++;if(k>best)best=k}return best}
function learn(fb,order){
  const t=fb.text,names=order.items.map(clean),got=[];
  const obj=names.find(n=>t.includes(n))||names.find(n=>lcs(n,t)>=Math.min(3,n.length))||names[0]||'';
  for(const [kind,re] of KINDS){if(!(typeof re==='function'?re(t):re.test(t)))continue;
    const o=kind==='slow'?'外送':obj,drink=DRINK.test(o);
    const rule={sweet:drink?'太甜，下次選半糖':'太甜，下次備註少糖',spicy:'太辣，下次備註少辣',salty:'太鹹，下次備註少鹽',
      slow:'送太慢，下次先排別家',small:'份量太少，下次提醒多點一份',good:'很好吃，下次優先推薦'}[kind];
    const note={sweet:o+(drink?'半糖':'少糖'),spicy:'少辣',salty:'少鹽'}[kind]||'';
    got.push({store:order.store,object:o,rule,kind,note,taskID:fb.taskID,id:'R'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)})}
  if(!got.length)return {rules:[],raw:true,say:`我先記下原話：「${t}」。這句我還不知道要怎麼改，之後會再學。`};
  const onlyGood=got.every(r=>r.kind==='good');
  return {rules:got,raw:false,say:(onlyGood?'太好了！記下來了：':'不好意思！我記下來了，下次會注意：')+got.map(r=>`${r.store}的${r.object}，${r.rule}`).join('；')+'。'};
}
const removeRule=(rules,id)=>rules.filter(r=>r.id!==id);

const Core={STORES,DEMO_STORES,EST_FEE,DEF_HOURS,MEALS,STATES,rows,hm,parseHM,openAt,
  alarm,parseWhen,wants,need,consent,feedback,solve,place,advance,cancel,spent,learn,removeRule};
if(typeof module!=='undefined')module.exports=Core;
globalThis.Core=Core;
})();
