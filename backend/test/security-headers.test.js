'use strict';

/**
 * 安全標頭測試：頁面、API、找不到的資源與錯誤回應都必須帶有標頭 (不連線資料庫)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { securityHeaders, SECURITY_HEADERS } = require('../src/middleware/security-headers');
const app = require('../src/app');

/** 以隨機通訊埠啟動，執行完畢後關閉 */
async function withServer(target, run) {
  const server = target.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

function assertHeaders(res, label) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(res.headers.get(name), value, `${label} 缺少 ${name}`);
  }
  assert.equal(res.headers.get('x-powered-by'), null);
}

test('安全標頭：頁面、404 與請求格式錯誤的回應都帶有標頭', async () => {
  await withServer(app, async (base) => {
    assertHeaders(await fetch(`${base}/`), '首頁');
    assertHeaders(await fetch(`${base}/assets/not-found.js`), '不存在的靜態檔');
    const notFound = await fetch(`${base}/api/not-found`);
    assert.equal(notFound.status, 404);
    assertHeaders(notFound, 'API 404');
    const bad = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    });
    assert.equal(bad.status, 400);
    assertHeaders(bad, '請求格式錯誤');
  });
});

test('安全標頭：未處理例外的 500 回應也帶有標頭', async () => {
  const failing = express();
  failing.disable('x-powered-by');
  failing.use(securityHeaders);
  failing.get('/', () => {
    throw new Error('測試');
  });
  // eslint-disable-next-line no-unused-vars
  failing.use((err, req, res, next) => res.status(500).json({ message: '伺服器發生錯誤' }));
  await withServer(failing, async (base) => {
    const res = await fetch(base);
    assert.equal(res.status, 500);
    assertHeaders(res, '500');
  });
});

test('安全標頭：CSP 不允許行內或動態產生的 script', () => {
  const csp = SECURITY_HEADERS['Content-Security-Policy'];
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-/);
});
