// 飯糰助理的雲端後台（Cloudflare Worker + D1）
// 網址：
//   GET    /api/health    → 檢查有沒有活著
//   GET    /api/state     → 讀這個匿名 ID 的設定、規則、訂單
//   PUT    /api/state     → 整包存（這台裝置比較新的時候）
//   POST   /api/feedback  → 存一句吃完的感想
//   DELETE /api/me        → 一鍵清除這個匿名 ID 的所有資料
//   POST   /api/chat      → 需求對話問 AI（Workers AI），只回 {intent, constraints, missing_fields, reply}
//   POST   /api/timetable → 讀課表（圖片或 .xlsx；PDF 在網頁先轉成圖片），只回 {rows:[{day,start,end,name,room}]}；檔案不存
// 匿名 ID 放在 X-User-Id 標頭。錯誤一律回 {"error":"原因"}，網頁收到就降級成只存在裝置上。
// 不記錄任何請求內容（不 console.log 使用者資料）。

const ORIGINS = ['https://liao950715.github.io', 'http://127.0.0.1:8765', 'http://localhost:8765'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_BODY = 200_000, MAX_TT = 4_000_000; // 課表圖片轉成 base64 後最多約 3 MB
// 設定只收這些欄位（跟網頁 cloud.js 的白名單一樣，扣掉另外存表的 rules、orders）
const SETTINGS = ['cap', 'weekly', 'maxEta', 'avoid', 'noSpicy', 'oily', 'likes', 'stores', 'spent', 'n', 'week', 'last', 'seq', 'place', 'next', 'tt'];
const str = (v, n = 100) => String(v ?? '').slice(0, n);
const num = v => (Number.isFinite(+v) ? +v : 0);

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-User-Id',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const json = (o, status = 200) =>
      new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const { pathname } = new URL(req.url);
    if (pathname === '/api/health') return json({ ok: true });
    // 只接受我們自己的網頁呼叫
    if (origin && !ORIGINS.includes(origin)) return json({ error: '不接受這個網站的呼叫' }, 403);
    const uid = req.headers.get('X-User-Id') || '';
    if (!UUID.test(uid)) return json({ error: '缺少或錯誤的匿名 ID' }, 400);

    try {
      if (pathname === '/api/state' && req.method === 'GET') return json(await load(env.DB, uid));
      if (pathname === '/api/state' && req.method === 'PUT') {
        const b = await body(req);
        if (!b || typeof b.state !== 'object' || !b.state) return json({ error: '資料太大或格式不對' }, 413);
        await save(env.DB, uid, b);
        return json({ ok: true, updated_at: num(b.updated_at) });
      }
      if (pathname === '/api/feedback' && req.method === 'POST') {
        const b = await body(req);
        if (!b || !b.text) return json({ error: '沒有感想內容' }, 400);
        await env.DB.prepare('INSERT INTO feedback (user_id, task_id, text, created_at) VALUES (?, ?, ?, ?)')
          .bind(uid, str(b.taskID, 20), str(b.text, 200), Date.now()).run();
        return json({ ok: true });
      }
      if (pathname === '/api/chat' && req.method === 'POST') {
        const b = await body(req);
        if (!b || !['parse', 'recommend'].includes(b.mode) || typeof b.text !== 'string' || !b.text.trim() || b.text.length > 200)
          return json({ error: '格式不對' }, 400);
        const quota = await useQuota(env.DB, uid);
        if (quota) return json({ error: quota }, 429);
        return json(await chat(env, b));
      }
      if (pathname === '/api/timetable' && req.method === 'POST') {
        const b = await body(req, MAX_TT);
        if (!b || !['image', 'xlsx'].includes(b.kind) || typeof b.data !== 'string' || !b.data)
          return json({ error: '檔案太大或格式不對' }, 413);
        if (b.kind === 'image' && !/^image\/(jpeg|png|webp)$/.test(b.mime)) return json({ error: '只收 JPG、PNG、WebP 圖片' }, 400);
        const quota = await ttQuota(env.DB, uid);
        if (quota) return json({ error: quota }, 429);
        return json(await timetable(env, b));
      }
      if (pathname === '/api/me' && req.method === 'DELETE') {
        await env.DB.batch(['users', 'rules', 'orders', 'feedback', 'ai_usage'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(uid)));
        await env.DB.prepare('DELETE FROM ai_usage WHERE user_id = ?').bind('tt:' + uid).run();
        return json({ ok: true, deleted: true });
      }
    } catch (e) {
      if (e && e.tt) return json({ error: e.message }, 502);
      if (e && e.ai) return json({ error: 'AI 沒回應或格式不對，改用關鍵字' }, 502);
      return json({ error: '雲端資料庫出錯，先存在這台裝置' }, 500);
    }
    return json({ error: `沒有這個網址：${req.method} ${pathname}` }, 404);
  },
};

async function body(req, max = MAX_BODY) {
  const t = await req.text();
  if (t.length > max) return null;
  try { return JSON.parse(t); } catch { return null; }
}

async function load(db, uid) {
  const u = await db.prepare('SELECT settings, updated_at FROM users WHERE user_id = ?').bind(uid).first();
  if (!u) return { updated_at: 0, state: null };
  const [rules, orders] = await Promise.all([
    db.prepare('SELECT * FROM rules WHERE user_id = ? ORDER BY last_updated').bind(uid).all(),
    db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at').bind(uid).all(),
  ]);
  return {
    updated_at: u.updated_at,
    state: {
      ...JSON.parse(u.settings || '{}'),
      rules: rules.results.map(r => ({
        id: r.id, store: r.store, object: r.object, rule: r.rule, kind: r.kind, note: r.note || '',
        ...(r.hard ? { hard: true } : {}), confidence: r.confidence, count: r.count, last_updated: r.last_updated, taskID: r.task_id,
      })),
      orders: orders.results.map(o => ({
        t: o.created_at, taskID: o.task_id, store: o.store, p: o.platform, cat: o.cat,
        items: JSON.parse(o.items || '[]'), note: o.note || '', total: o.total, status: o.status,
      })),
    },
  };
}

// 整包存：設定 upsert，規則和訂單先刪再寫（同一個交易，不會存一半）
async function save(db, uid, b) {
  const s = b.state, now = Date.now(), settings = {};
  for (const k of SETTINGS) if (s[k] !== undefined) settings[k] = s[k];
  const rules = (Array.isArray(s.rules) ? s.rules : []).slice(-200);
  const orders = (Array.isArray(s.orders) ? s.orders : []).slice(-50);
  const st = [
    db.prepare(`INSERT INTO users (user_id, settings, updated_at, created_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET settings = excluded.settings, updated_at = excluded.updated_at`)
      .bind(uid, JSON.stringify(settings), num(b.updated_at) || now, now),
    db.prepare('DELETE FROM rules WHERE user_id = ?').bind(uid),
    db.prepare('DELETE FROM orders WHERE user_id = ?').bind(uid),
    ...rules.map(r => db.prepare(`INSERT OR REPLACE INTO rules (user_id, id, store, object, rule, kind, note, hard, confidence, count, last_updated, task_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(uid, str(r.id, 40), str(r.store), str(r.object), str(r.rule), str(r.kind, 20), str(r.note), r.hard ? 1 : 0,
        num(r.confidence ?? 0.5), num(r.count ?? 1), num(r.last_updated) || null, str(r.taskID, 20))),
    ...orders.map(o => db.prepare(`INSERT OR REPLACE INTO orders (user_id, created_at, task_id, store, platform, cat, items, note, total, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(uid, num(o.t), str(o.taskID, 20), str(o.store), str(o.p, 20), str(o.cat, 20),
        JSON.stringify((o.items || []).slice(0, 20).map(x => ({ item: str(x.item), qty: num(x.qty) }))), str(o.note, 200), num(o.total), str(o.status, 20))),
  ];
  await db.batch(st);
}

// ── 需求對話：問 AI ──
// AI 只負責聽懂和講話；網頁拿到後還會逐欄檢查（core.js 的 checkAI、safeReply），不合格就改用關鍵字。
const MODEL = '@cf/zai-org/glm-4.7-flash'; // 免費方案可用；關掉思考後一次約 6 Neurons、1～2 秒
const PER_USER = 60, PER_DAY = 1200; // 每人每天、全部人每天最多問幾次（免費額度每天 10,000 Neurons ≈ 1,600 次）
const NB = { type: ['boolean', 'null'] };
const LIST = { type: ['array', 'null'], items: { type: 'string' } };
const SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: ['order', 'modify', 'chitchat', 'recommend'] },
    constraints: {
      type: 'object',
      properties: { hot: NB, staples: LIST, maxTotal: { type: ['integer', 'null'] }, noEat: LIST, food: LIST, rush: NB, cheap: NB, light: NB },
    },
    missing_fields: { type: 'array', items: { type: 'string' } },
    reply: { type: 'string' },
  },
  required: ['intent', 'constraints', 'missing_fields', 'reply'],
};
const PARSE = `你是外送點餐助理「飯糰助理」的聽懂模組。把使用者這句話轉成 JSON，只回 JSON。
不要推薦餐點，不要編店名、價格、時間。
- intent："order"＝新的點餐需求；"modify"＝改口，修改上一輪的條件（例如「算了」「改成」「換」「便宜一點」「還是要」「不要…了」）；"chitchat"＝打招呼、閒聊或跟點餐無關。
- constraints（沒說的一律 null；不要從菜名推測，例如「牛肉麵」不代表要熱的、也不代表要飯）：
  intent 是 modify 時，只填這句話有改的欄位，沒改的一律 null，不要把上一輪的條件抄回來。
  hot：要熱的 true，要冷的、涼的 false
  staples：["飯","麵"] 裡使用者有提到的
  maxTotal：預算上限，整數元
  noEat：使用者說不要、不吃、不加的食材，用原文的詞
  food：使用者點名想吃的菜名或類型，用原文的詞，例如 "牛肉麵"、"粥"、"雞肉飯"
  rush：趕時間、要快 true；cheap：要便宜、省錢 true；light：要清淡、健康、清爽 true
- missing_fields：intent 是 order 但完全不知道想吃什麼時放 "food"，否則 []。
- reply：一句 30 字內的繁體中文。需要追問時，問想吃什麼並給 2～3 個類型（例如飯、麵、粥）；閒聊就簡短回應並帶回點餐。不要提店名、價格、時間。`;
const RECOMMEND = `你是外送點餐助理「飯糰助理」。程式已經挑好並排好前三名（順序不能改、不能加別的選項）。
用 1～2 句、60 字內、口語的繁體中文推薦。一定要先講第一名（第一個提到的店或餐點必須是第 1 名），再簡短提一下另一個選擇。
只能用下面給的店名、餐點、價格、分鐘數，不能出現其他數字、店名或餐點。
只回 JSON：{"intent":"recommend","constraints":{},"missing_fields":[],"reply":"..."}`;
const short = (v, n) => String(v ?? '').slice(0, n);

async function chat(env, b) {
  let user;
  if (b.mode === 'parse') {
    const prev = b.prev && typeof b.prev === 'object' ? JSON.stringify(b.prev).slice(0, 500) : '';
    user = (prev ? `上一輪的條件：${prev}\n` : '') + `使用者這句話：「${short(b.text, 200)}」`;
  } else {
    const c = (Array.isArray(b.candidates) ? b.candidates : []).slice(0, 3).map((x, i) =>
      `${i + 1}. ${short(x.store, 30)}｜${short(x.items, 60)}｜${+x.total || 0} 元｜${+x.etaMinutes || 0} 分鐘｜${short(x.reasons, 80)}`);
    if (!c.length) throw Object.assign(new Error('沒有候選'), { ai: true });
    user = `使用者說：「${short(b.text, 200)}」\n${b.weather ? '天氣：' + short(b.weather, 40) + '\n' : ''}前三名：\n${c.join('\n')}`;
  }
  let r;
  try {
    const model = env.MODEL || MODEL;
    r = await env.AI.run(model, {
      messages: [{ role: 'system', content: b.mode === 'parse' ? PARSE : RECOMMEND }, { role: 'user', content: user }],
      response_format: { type: 'json_schema', json_schema: SCHEMA },
      max_tokens: 300, temperature: 0.2,
      // 會先「想一想」的模型：關掉，直接回 JSON（快又省額度）
      ...(/glm|qwen|gemma-4/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}),
    });
  } catch (e) { throw Object.assign(new Error(String(e)), { ai: true }) }
  const data = toJSON(r);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Object.assign(new Error('不是 JSON'), { ai: true });
  return { ok: true, data, model: env.MODEL || MODEL, usage: r && r.usage || null };
}
// 不同模型回的格式不一樣：物件、字串、OpenAI 格式都接；字串裡夾 JSON 也挖出來
function toJSON(r) {
  let v = r && ('choices' in r ? r.choices?.[0]?.message?.content : r.response ?? r);
  if (v == null) return null;
  if (typeof v === 'string') { const m = v.match(/\{[\s\S]*\}/); try { v = m ? JSON.parse(m[0]) : null } catch { v = null } }
  return v;
}
// 每人每天、全部人每天的上限（保護免費額度）；回傳 null＝可以問
async function useQuota(db, uid) {
  const day = new Date().toISOString().slice(0, 10);
  const all = await db.prepare("SELECT COALESCE(SUM(n),0) AS n FROM ai_usage WHERE day = ? AND user_id NOT LIKE 'tt:%'").bind(day).first();
  if (all.n >= PER_DAY) return '今天的 AI 額度用完了，改用關鍵字';
  const me = await db.prepare(`INSERT INTO ai_usage (day, user_id, n) VALUES (?, ?, 1)
    ON CONFLICT(day, user_id) DO UPDATE SET n = n + 1 RETURNING n`).bind(day, uid).first();
  return me.n > PER_USER ? '你今天問 AI 的次數用完了，改用關鍵字' : null;
}

// ── 讀課表 ──
// 2026-12-30 試過：Qwen 3.8 27B 讀照片、截圖、Excel 都是 9 門課全對；Mistral Small 3.1 全錯、Llama 4 Scout 只對 2 門。
// 一次約 160～240 Neurons，所以另外限次數：每人每天 3 次、全部人每天 10 次（加上需求對話仍在每天 10,000 免費額度內）。
// 讀完只回課表給網頁，使用者確認過才存；上傳的檔案不存。
const TT_MODEL = '@cf/qwen/qwen3.8-27b', TT_PER_USER = 3, TT_PER_DAY = 10;
const TT_PROMPT = `這是一份大學課表。把每一門課列出來，只回 JSON：{"rows":[{"day":1,"start":"08:10","end":"10:00","name":"課名","room":"教室"}]}
- day：星期一＝1 … 星期日＝7
- 同一門課連續好幾節，合併成一筆，start＝第一節開始，end＝最後一節結束
- 時間照課表上寫的，不要自己編；課表上沒寫時間就不要列那門課
- 看不清楚的課名照樣寫你看到的字；沒有教室就填空字串
- 沒有課的格子不要列；不是課表就回 {"rows":[]}`;
async function timetable(env, b) {
  const bytes = Uint8Array.from(atob(b.data), c => c.charCodeAt(0));
  let content;
  if (b.kind === 'xlsx') {
    let md;
    try {
      const r = await env.AI.toMarkdown({ name: 'timetable.xlsx', blob: new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });
      md = (Array.isArray(r) ? r[0] : r)?.data || '';
    } catch { md = '' }
    if (!md.trim()) throw Object.assign(new Error('這個 Excel 讀不出內容，換成截圖或拍照試試'), { tt: true });
    content = TT_PROMPT + '\n\n以下是從 Excel 轉成的表格：\n' + md.slice(0, 12000);
  } else {
    content = [{ type: 'text', text: TT_PROMPT }, { type: 'image_url', image_url: { url: `data:${b.mime};base64,${b.data}` } }];
  }
  let r;
  try {
    r = await env.AI.run(env.TT_MODEL || TT_MODEL, {
      messages: [{ role: 'user', content }], max_tokens: 2000, temperature: 0.1,
      chat_template_kwargs: { enable_thinking: false },
    });
  } catch (e) { throw Object.assign(new Error('AI 沒回應，等一下再試，或改成手動填下一堂課'), { tt: true }) }
  const data = toJSON(r);
  if (!data || !Array.isArray(data.rows)) throw Object.assign(new Error('AI 回的格式不對，換一張清楚一點的再試'), { tt: true });
  const rows = data.rows.slice(0, 60).map(x => ({ day: num(x && x.day), start: str(x && x.start, 8), end: str(x && x.end, 8), name: str(x && x.name, 30), room: str(x && x.room, 30) }));
  return { ok: true, rows, model: env.TT_MODEL || TT_MODEL, usage: r && r.usage || null };
}
async function ttQuota(db, uid) {
  const day = new Date().toISOString().slice(0, 10);
  const all = await db.prepare("SELECT COALESCE(SUM(n),0) AS n FROM ai_usage WHERE day = ? AND user_id LIKE 'tt:%'").bind(day).first();
  if (all.n >= TT_PER_DAY) return '今天大家讀課表的次數用完了，明天再試，或先手動填下一堂課';
  const me = await db.prepare(`INSERT INTO ai_usage (day, user_id, n) VALUES (?, ?, 1)
    ON CONFLICT(day, user_id) DO UPDATE SET n = n + 1 RETURNING n`).bind(day, 'tt:' + uid).first();
  return me.n > TT_PER_USER ? `你今天讀課表 ${TT_PER_USER} 次的額度用完了，明天再試；讀出來的表格可以直接改` : null;
}
