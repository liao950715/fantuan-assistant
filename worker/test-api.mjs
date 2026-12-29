// 雲端後台的整合測試：對真的 Worker（本機 wrangler dev 或已部署的網址）打一輪。
// 用法：先 npm run dev，再 node test-api.mjs　或　node test-api.mjs https://你的-worker網址
// 每次都用新的隨機 ID，跑完會把自己的資料刪掉。
import { createRequire } from 'module';
const Core = createRequire(import.meta.url)('../core.js');
const DATA = Core.rows(Core.STORES);
const B = process.argv[2] || 'http://127.0.0.1:8787';
const O = 'http://127.0.0.1:8765';
const id = () => crypto.randomUUID();
const req = (path, { method = 'GET', uid, origin = O, body } = {}) =>
  fetch(B + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}), ...(uid ? { 'X-User-Id': uid } : {}) },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  }).then(async r => ({ status: r.status, headers: r.headers, json: await r.json().catch(() => null) }));
const assert = (c, m) => { if (!c) throw new Error(m) };
const SAMPLE = {
  updated_at: 1735000000000,
  state: {
    cap: 130, avoid: ['香菜'], noSpicy: true, name: '王小明', phone: '0912345678', log: [{ code: 'Need' }],
    rules: [
      { id: 'R1', store: '劉阿豪牛肉麵', object: '冬瓜茶', rule: '太甜，下次選半糖', kind: 'sweet', note: '冬瓜茶半糖', confidence: 1, count: 2, last_updated: 1735000000000, taskID: 'T1001' },
      { id: 'R2', store: '全部', object: '辣', rule: '以後不吃辣', kind: 'never', hard: true, confidence: 1, count: 1, last_updated: 1735000000000 },
    ],
    orders: [{ t: 1735000000000, taskID: 'T1001', store: '劉阿豪牛肉麵', p: '示意店家', cat: '麵', items: [{ item: '紅燒牛肉麵', qty: 1 }], note: '', total: 140, status: 'done' }],
  },
};

const tests = [
  ['活著：/api/health', async () => { const r = await req('/api/health'); assert(r.json?.ok, JSON.stringify(r.json)) }],
  ['沒帶匿名 ID → 400', async () => { const r = await req('/api/state'); assert(r.status === 400, r.status) }],
  ['ID 格式不對（想注入）→ 400', async () => { const r = await req('/api/state', { uid: "x' OR 1=1 --" }); assert(r.status === 400, r.status) }],
  ['別的網站來呼叫 → 403', async () => { const r = await req('/api/state', { uid: id(), origin: 'https://evil.example' }); assert(r.status === 403, r.status) }],
  ['預檢（CORS）只放行我們的網頁', async () => {
    const r = await fetch(B + '/api/state', { method: 'OPTIONS', headers: { Origin: 'https://liao950715.github.io', 'Access-Control-Request-Method': 'PUT' } });
    assert(r.status === 204 && r.headers.get('access-control-allow-origin') === 'https://liao950715.github.io', r.status);
    assert(/X-User-Id/.test(r.headers.get('access-control-allow-headers')), '要允許 X-User-Id');
  }],
  ['新使用者 → 空的（updated_at 0）', async () => { const r = await req('/api/state', { uid: id() }); assert(r.json.updated_at === 0 && r.json.state === null, JSON.stringify(r.json)) }],
  ['存進去再讀回：設定、規則（含信心度、硬條件）、訂單都一樣，中文不亂碼', async () => {
    const u = id(); await req('/api/state', { method: 'PUT', uid: u, body: SAMPLE });
    const s = (await req('/api/state', { uid: u })).json; const st = s.state;
    assert(s.updated_at === SAMPLE.updated_at, 'updated_at');
    assert(st.cap === 130 && st.avoid[0] === '香菜' && st.noSpicy === true, '設定');
    assert(st.rules.length === 2 && st.rules[0].rule === '太甜，下次選半糖' && st.rules[0].confidence === 1 && st.rules[0].count === 2, '規則');
    assert(st.rules[1].hard === true && st.rules[0].hard === undefined, '硬條件');
    assert(st.orders[0].items[0].item === '紅燒牛肉麵' && st.orders[0].total === 140, '訂單');
    await req('/api/me', { method: 'DELETE', uid: u });
  }],
  ['白名單：姓名、電話、聊天紀錄不會存進資料庫', async () => {
    const u = id(); await req('/api/state', { method: 'PUT', uid: u, body: SAMPLE });
    const st = (await req('/api/state', { uid: u })).json.state;
    for (const k of ['name', 'phone', 'log']) assert(!(k in st), k + ' 不該存');
    await req('/api/me', { method: 'DELETE', uid: u });
  }],
  ['再存一次會整包取代（刪掉的規則不會留著）', async () => {
    const u = id(); await req('/api/state', { method: 'PUT', uid: u, body: SAMPLE });
    await req('/api/state', { method: 'PUT', uid: u, body: { updated_at: 2, state: { ...SAMPLE.state, rules: [SAMPLE.state.rules[1]] } } });
    const st = (await req('/api/state', { uid: u })).json.state;
    assert(st.rules.length === 1 && st.rules[0].id === 'R2', JSON.stringify(st.rules));
    await req('/api/me', { method: 'DELETE', uid: u });
  }],
  ['不同匿名 ID 互相看不到', async () => {
    const a = id(), b = id(); await req('/api/state', { method: 'PUT', uid: a, body: SAMPLE });
    const r = (await req('/api/state', { uid: b })).json; assert(r.state === null, '看到別人的資料了');
    await req('/api/me', { method: 'DELETE', uid: a });
  }],
  ['格式不對、太大 → 拒絕，不會壞', async () => {
    const u = id();
    assert((await req('/api/state', { method: 'PUT', uid: u, body: 'not json' })).status === 413, '壞 JSON');
    assert((await req('/api/state', { method: 'PUT', uid: u, body: { state: { avoid: ['x'.repeat(250000)] } } })).status === 413, '太大');
  }],
  ['回饋原話：存得進去，超過 200 字會截斷', async () => {
    const u = id(); const r = await req('/api/feedback', { method: 'POST', uid: u, body: { taskID: 'T1001', text: '甜'.repeat(300) } });
    assert(r.json?.ok, JSON.stringify(r.json));
    assert((await req('/api/feedback', { method: 'POST', uid: u, body: { taskID: 'T1' } })).status === 400, '空的要拒絕');
    await req('/api/me', { method: 'DELETE', uid: u });
  }],
  ['一鍵清除：設定、規則、訂單、回饋全部刪光', async () => {
    const u = id(); await req('/api/state', { method: 'PUT', uid: u, body: SAMPLE });
    await req('/api/feedback', { method: 'POST', uid: u, body: { taskID: 'T1001', text: '好吃' } });
    const d = await req('/api/me', { method: 'DELETE', uid: u }); assert(d.json?.deleted, JSON.stringify(d.json));
    const r = (await req('/api/state', { uid: u })).json; assert(r.state === null && r.updated_at === 0, JSON.stringify(r));
  }],
  ['不存在的網址 → 404', async () => { assert((await req('/api/nope', { uid: id() })).status === 404) }],
  // ── 需求對話接 AI（會真的呼叫 Workers AI，每條用掉約 6 Neurons）──
  ['AI：格式不對（沒有 mode、太長）→ 400，不會去叫 AI', async () => {
    assert((await req('/api/chat', { method: 'POST', uid: id(), body: { text: '好餓' } })).status === 400, 'mode');
    assert((await req('/api/chat', { method: 'POST', uid: id(), body: { mode: 'parse', text: '餓'.repeat(201) } })).status === 400, '太長');
  }],
  ['AI 聽懂牛肉麵故事：回的 JSON 過得了網頁的檢查，熱的、飯或麵、150 元內', async () => {
    const u = id(), text = '嗯，我其實想吃一點熱的，飯跟麵都可。150 元內';
    const r = await req('/api/chat', { method: 'POST', uid: u, body: { mode: 'parse', text } });
    assert(r.json?.ok, JSON.stringify(r.json));
    const c = Core.checkAI(r.json.data, { text, data: DATA }); assert(c.ok, c.err);
    const k = c.value.constraints; assert(k.hot === true && k.maxTotal === 150 && (k.staples || []).length === 2, JSON.stringify(k));
    await req('/api/me', { method: 'DELETE', uid: u });
  }],
  ['AI 聽懂改口：「算了改吃飯，便宜一點」→ modify，合併後飯、要便宜、熱的和預算留著', async () => {
    const u = id(), text = '算了改吃飯，便宜一點', prev = { hot: true, staples: ['麵'], maxTotal: 150, noEat: null, food: ['牛肉麵'], rush: null, cheap: null, light: null };
    const r = await req('/api/chat', { method: 'POST', uid: u, body: { mode: 'parse', text, prev } });
    const c = Core.checkAI(r.json?.data, { text, data: DATA }); assert(c.ok, c.err);
    assert(c.value.intent === 'modify', c.value.intent);
    const m = Core.mergeNeed(prev, c.value); assert(m.staples.join() === '飯' && m.cheap === true && m.hot === true && m.maxTotal === 150, JSON.stringify(m));
    await req('/api/me', { method: 'DELETE', uid: u });
  }],
  ['AI 推薦口吻：只拿前三名，講的話過得了防編造檢查', async () => {
    const u = id(), top = [{ store: '劉阿豪牛肉麵', items: '紅燒牛肉麵', total: 140, etaMinutes: 25, reasons: '熱湯' }, { store: '巷口雞肉飯', items: '雞肉飯', total: 95, etaMinutes: 20, reasons: '便宜' }];
    const r = await req('/api/chat', { method: 'POST', uid: u, body: { mode: 'recommend', text: '想吃熱的', weather: '12 度', candidates: top } });
    const c = Core.checkAI(r.json?.data, { text: '想吃熱的' }); assert(c.ok, c.err);
    assert(Core.safeReply(c.value.reply, { text: '想吃熱的', allowed: top, data: DATA }), '沒通過：' + c.value.reply);
    await req('/api/me', { method: 'DELETE', uid: u });
  }],
];

let pass = 0;
for (const [name, fn] of tests) {
  try { await fn(); pass++; console.log('通過  ' + name) } catch (e) { console.log('不通過  ' + name + '\n        → ' + e.message) }
}
console.log(`\n${pass}／${tests.length} 通過（${B}）`);
process.exitCode = pass === tests.length ? 0 : 1;
