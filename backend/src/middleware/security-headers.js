// @ts-check
'use strict';

/**
 * 安全標頭：套用於所有回應 (網站頁面、靜態檔、API 與錯誤回應)
 */

/**
 * 內容安全政策 (CSP)：前後端同源且沒有外部資源，只允許載入本站內容。
 * 日後若要引用外部網址 (CDN、分析工具等) 或行內 script / style，須先在此放行。
 * @type {Readonly<Record<string, string>>}
 */
const CSP_DIRECTIVES = Object.freeze({
  'default-src': "'self'",
  'script-src': "'self'",
  'style-src': "'self'",
  'img-src': "'self' data:", // data: 供登入驗證碼圖片使用
  'font-src': "'self'",
  'connect-src': "'self'",
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'self'",
  'frame-ancestors': "'none'",
});

/** @type {Readonly<Record<string, string>>} */
const SECURITY_HEADERS = Object.freeze({
  // HSTS：一年內只用 HTTPS 連線。瀏覽器會忽略 HTTP 回應中的此標頭，因此本機開發不受影響
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': Object.entries(CSP_DIRECTIVES)
    .map(([name, value]) => `${name} ${value}`)
    .join('; '),
  // 防內嵌：禁止被其他網頁以 iframe 嵌入 (不支援 frame-ancestors 的舊瀏覽器使用)
  'X-Frame-Options': 'DENY',
  // 防類型誤判：瀏覽器不得自行猜測檔案類型
  'X-Content-Type-Options': 'nosniff',
  // 來源政策：連到外部網站時不送出本站網址
  'Referrer-Policy': 'same-origin',
});

/**
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {void}
 */
function securityHeaders(_req, res, next) {
  res.set(SECURITY_HEADERS);
  next();
}

module.exports = { securityHeaders, SECURITY_HEADERS };
