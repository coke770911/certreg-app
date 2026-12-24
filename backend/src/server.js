'use strict';

/**
 * 服務啟動入口：只開啟 .env 的 PORT 一個通訊埠，同時提供網站與 API。
 */

const { resolveDbConfig, envFile } = require('./config/database');
const { resolveAuthConfig } = require('./config/auth');
const { resolvePort } = require('./config/port');
const app = require('./app');
const { writeLog, logError, flushLogs } = require('./services/audit-log');
const { loadPermissions } = require('./services/permission-service');
const { findMissingColumns } = require('./services/schema-check');

// 啟動前先驗證設定，APP_ENV、資料庫或登入設定錯誤時直接中止
const dbConfig = resolveDbConfig();
const authConfig = resolveAuthConfig();
const { port, source: portSource, ignored: ignoredPort } = resolvePort(envFile);

const server = app.listen(port, (/** @type {Error | undefined} */ err) => {
  // Express 5 會把監聽失敗 (例如通訊埠被占用) 傳進這裡；不可當成啟動成功，結束後由 PM2 重試
  if (err) {
    console.error(`[LRS] 無法使用通訊埠 ${port}，伺服器未啟動：${err.message}`);
    logError(err);
    flushLogs().finally(() => process.exit(1));
    return;
  }
  if (ignoredPort) {
    console.warn(`[LRS] 偵測到外部環境變數 PORT=${ignoredPort}，已忽略，改用 .env 的 PORT=${port}`);
  }
  console.log(`[LRS] 運行模式：${dbConfig.appEnv}${dbConfig.isProduction ? ' (正式環境鎖定)' : ''}`);
  console.log(`[LRS] 資料庫：${dbConfig.host}:${dbConfig.port} / ${dbConfig.database}`);
  console.log(`[LRS] 登入方式：${authConfig.provider === 'ad' ? '校內認證服務 (REST API)' : '開發用登入 (任意密碼)'}`);
  console.log(`[LRS] 網站與 API 已啟動：http://localhost:${port} (PORT 來源：${portSource})`);
  // 首次啟動時會把舊的 ADMIN_ACCOUNTS 匯入權限設定檔，之後即以權限設定為準
  loadPermissions();
  if (process.env.ADMIN_ACCOUNTS) {
    console.warn('[LRS] .env 的 ADMIN_ACCOUNTS 已不再使用 (改由管理端「權限設定」維護)，可自 .env 移除');
  }
  writeLog({ category: 'system', action: '伺服器啟動', detail: `${dbConfig.appEnv}，Port ${port}` });
  warnMissingColumns();
});

// 提醒：資料庫尚未補上 database/pending-production-changes.sql 的欄位 (正式資料庫需手動執行)
async function warnMissingColumns() {
  try {
    const missing = await findMissingColumns();
    if (missing.length === 0) return;
    const list = missing.map((c) => `${c.table}.${c.column} (${c.purpose})`).join('、');
    console.warn(`[LRS] ⚠ 資料庫缺少欄位：${list}，相關功能會出錯。請執行 database/pending-production-changes.sql`);
    writeLog({ category: 'system', level: 'warn', action: '資料庫缺少欄位', detail: list });
  } catch (err) {
    console.error('[LRS] 資料庫欄位檢查失敗：', err.message);
  }
}

// 未攔截的錯誤也寫入系統日誌
process.on('unhandledRejection', (err) => {
  console.error(err);
  logError(err);
});
process.on('uncaughtException', (err) => {
  console.error(err);
  logError(err);
  flushLogs().finally(() => process.exit(1));
});

let shuttingDown = false;
const shutdown = () => {
  // 訊號與 PM2 關閉訊息可能同時送達，只處理一次
  if (shuttingDown) return;
  shuttingDown = true;
  writeLog({ category: 'system', action: '伺服器關閉' });
  flushLogs().finally(() => {
    server.close(() => process.exit(0));
    // 瀏覽器或反向代理的連線遲遲不結束時，5 秒後強制關閉，避免舊程序占住通訊埠 (PM2 最多等 10 秒)
    setTimeout(() => process.exit(0), 5000).unref();
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// PM2 在 Windows 以訊息通知關閉 (ecosystem.config.js 的 shutdown_with_message)
process.on('message', (msg) => {
  if (msg === 'shutdown') shutdown();
});
