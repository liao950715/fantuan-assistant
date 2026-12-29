// 飯糰助理的雲端後台（Cloudflare Worker + D1）
// 網址：
//   GET    /api/health    → 檢查有沒有活著
//   GET    /api/state     → 讀這個匿名 ID 的設定、規則、訂單
//   PUT    /api/state     → 整包存（這台裝置比較新的時候）
//   POST   /api/feedback  → 存一句吃完的感想
//   DELETE /api/me        → 一鍵清除這個匿名 ID 的所有資料
// 匿名 ID 放在 X-User-Id 標頭。錯誤一律回 {"error":"原因"}，網頁收到就降級成只存在裝置上。
// 不記錄任何請求內容（不 console.log 使用者資料）。

const ORIGINS = ['https://liao950715.github.io', 'http://127.0.0.1:8765', 'http://localhost:8765'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_BODY = 200_000;
// 設定只收這些欄位（跟網頁 cloud.js 的白名單一樣，扣掉另外存表的 rules、orders）
const SETTINGS = ['cap', 'weekly', 'maxEta', 'avoid', 'noSpicy', 'oily', 'likes', 'stores', 'spent', 'n', 'week', 'last', 'seq', 'place', 'next'];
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
      if (pathname === '/api/me' && req.method === 'DELETE') {
        await env.DB.batch(['users', 'rules', 'orders', 'feedback'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(uid)));
        return json({ ok: true, deleted: true });
      }
    } catch (e) {
      return json({ error: '雲端資料庫出錯，先存在這台裝置' }, 500);
    }
    return json({ error: '沒有這個網址' }, 404);
  },
};

async function body(req) {
  const t = await req.text();
  if (t.length > MAX_BODY) return null;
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
