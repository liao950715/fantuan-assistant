-- 飯糰助理的雲端資料表（Cloudflare D1）
-- 使用者只用隨機的匿名 ID 辨識，不存姓名、電話、精確位置。

-- 匿名設定：每餐上限、不吃的東西、喜好、地點（宿舍／系館）等，整包存成 JSON
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  settings   TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,          -- 這台裝置最後存檔的時間（毫秒）
  created_at INTEGER NOT NULL
);

-- 學到的規則（全班規格 Rule 的 store、object、rule，加上我們自己的信心度和衰減欄位）
CREATE TABLE IF NOT EXISTS rules (
  user_id      TEXT NOT NULL,
  id           TEXT NOT NULL,
  store        TEXT NOT NULL,
  object       TEXT NOT NULL,
  rule         TEXT NOT NULL,
  kind         TEXT,
  note         TEXT,
  hard         INTEGER NOT NULL DEFAULT 0,  -- 1＝硬條件（以後不要…）
  confidence   REAL NOT NULL DEFAULT 0.5,
  count        INTEGER NOT NULL DEFAULT 1,
  last_updated INTEGER,                     -- 毫秒，用來算時間衰減
  task_id      TEXT,
  PRIMARY KEY (user_id, id)
);

-- 歷史訂單（模擬平台的訂單，不是真的付款）
CREATE TABLE IF NOT EXISTS orders (
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  task_id    TEXT NOT NULL DEFAULT '',
  store      TEXT NOT NULL,
  platform   TEXT,
  cat        TEXT,
  items      TEXT NOT NULL DEFAULT '[]',   -- JSON：[{item, qty}]
  note       TEXT,
  total      INTEGER NOT NULL,
  status     TEXT NOT NULL,                -- done／cancelled
  PRIMARY KEY (user_id, created_at, task_id)
);

-- 吃完的感想原話（最多 200 字）
CREATE TABLE IF NOT EXISTS feedback (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL,
  task_id    TEXT,
  text       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_user ON feedback (user_id);

-- AI 用量（保護免費額度）：每天每個匿名 ID 問了幾次
CREATE TABLE IF NOT EXISTS ai_usage (
  day     TEXT NOT NULL,      -- YYYY-MM-DD（UTC）
  user_id TEXT NOT NULL,
  n       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id)
);
