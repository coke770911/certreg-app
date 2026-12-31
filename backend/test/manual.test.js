'use strict';

/**
 * 操作手冊下載權限測試 (以假的使用者資料取代資料庫查詢)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'certreg-manual-'));
process.env.DATA_DIR = dataDir;

const { UserData } = require('../src/models');
const adminRouter = require('../src/routes/admin');

test.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

test('操作手冊：任一管理權限可下載，其他人不可', async (t) => {
  const roles = { mgr: ['manage'], sys: ['system'], imp: ['impersonate'] };
  fs.writeFileSync(
    path.join(dataDir, 'permissions.json'),
    JSON.stringify({ accounts: Object.entries(roles).map(([account, r]) => ({ account, roles: r })) })
  );
  t.mock.method(UserData, 'findOne', async ({ where }) => ({ us_no: where.us_no, us_logid: 'STUDENT' }));

  const app = express();
  app.use((req, res, next) => {
    const account = req.get('x-account');
    if (account) req.auth = { studentNo: account, impersonatedBy: req.get('x-imp') || null };
    next();
  });
  app.use('/api/admin', adminRouter);
  app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message })); // eslint-disable-line no-unused-vars

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const get = (url, headers = {}) => fetch(`http://127.0.0.1:${server.address().port}/api/admin${url}`, { headers });
  try {
    for (const account of ['mgr', 'sys']) {
      const res = await get('/manual', { 'x-account': account });
      assert.equal(res.status, 200, account);
      assert.equal(res.headers.get('content-type'), 'application/pdf');
      assert.match(res.headers.get('content-disposition'), /^attachment/);
      assert.equal(res.headers.get('cache-control'), 'private, no-cache');
      assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    }
    assert.equal((await get('/manual')).status, 401);
    assert.equal((await get('/manual', { 'x-account': 'student' })).status, 403);
    assert.equal((await get('/manual', { 'x-account': 'imp' })).status, 403);
    assert.equal((await get('/manual', { 'x-account': 'mgr', 'x-imp': 'admin1' })).status, 403);
    // 只有系統管理權限者仍不能使用考試管理功能
    assert.equal((await get('/exams', { 'x-account': 'sys' })).status, 403);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
