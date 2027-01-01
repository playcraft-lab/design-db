// 登入檢查與共用小工具。每個要登入的頁面都要載入：config.js → lib-supabase.js → auth.js
// <html class="locked"> 會先把畫面藏起來，確認是名單內的帳號後才顯示。
window.DB = (function () {
  'use strict';
  var LOGIN = '登入.html';
  var page = decodeURIComponent(location.pathname.split('/').pop() || '') || 'index.html';
  var configured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(SUPABASE_URL) && /^sb_publishable_/.test(SUPABASE_KEY);
  var client = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  var user = null;

  // 只允許跳回本站的網頁
  function safeNext(n) { return /^[^/\\:?#]+\.html([?#].*)?$/.test(n || '') ? n : 'index.html'; }
  function toLogin() { location.replace(LOGIN + '?next=' + encodeURIComponent(page + location.hash)); }

  // 回傳 'ok'、'none'（沒登入）、'denied'（不在名單）或 'error'（連不上）
  async function check() {
    if (!client) return 'none';
    var s = await client.auth.getSession();
    var session = s.data && s.data.session;
    if (!session) return 'none';
    user = session.user;
    var r = await client.rpc('is_app_admin');
    if (r.error) return r.status === 401 ? 'none' : 'error';
    return r.data === true ? 'ok' : 'denied';
  }
  // 頁面呼叫這個，等登入確認完才讀資料；沒過就轉去登入頁，後面的程式不會執行
  var ready = page === LOGIN ? null : check().catch(function () { return 'error'; }).then(function (r) {
    if (r === 'error') {
      document.body.textContent = '連不上資料庫。請確認網路後重新整理。如果超過一週沒有使用，請到 Supabase 按「Restore project（恢復專案）」。';
      document.body.style.padding = '24px';
      document.documentElement.classList.remove('locked');
      return new Promise(function () {});
    }
    if (r !== 'ok') { toLogin(); return new Promise(function () {}); }
    document.documentElement.classList.remove('locked');
    client.auth.onAuthStateChange(function (e) { if (e === 'SIGNED_OUT') toLogin(); });
    return client;
  });
  document.addEventListener('click', async function (e) {
    if (!e.target.closest('[data-logout]') || !client) return;
    e.preventDefault();
    await client.auth.signOut({ scope: 'local' });
    toLogin();
  });
  // Supabase 一次最多回傳 1000 筆，所以分頁讀完
  async function all(table, order) {
    var out = [];
    for (var from = 0; ; from += 1000) {
      var q = client.from(table).select('*');
      order.forEach(function (o) { q = q.order(o[0], { ascending: o[1] !== 'desc' }); });
      var r = await q.range(from, from + 999);
      if (r.error) throw r.error;
      out = out.concat(r.data);
      if (r.data.length < 1000) return out;
    }
  }
  async function run(q) { var r = await q; if (r.error) throw r.error; return r.data; }
  return { configured: configured, client: client, ready: ready, check: check, safeNext: safeNext, all: all, run: run,
    get user() { return user; } };
})();
