// 登入頁
(async function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  var next = DB.safeNext(new URLSearchParams(location.search).get('next'));
  function say(t, bad) { $('m').className = 'msg ' + (bad ? 'err' : 'ok'); $('m').textContent = t; }
  function form() { $('f').hidden = false; $('in').hidden = true; $('em').focus(); }
  async function enter() {
    var r = await DB.check().catch(function () { return 'error'; });
    if (r === 'ok') { say('登入成功'); location.replace(next); return; }
    if (r === 'none') return form();
    $('f').hidden = true; $('in').hidden = false;
    say(r === 'denied' ? '這個帳號不在可使用的名單裡。' : '連不上資料庫，請稍後重新整理。', true);
  }
  if (!DB.configured) { say('資料庫還沒連接，暫時不能登入。', true); return; }
  $('out').onclick = async function () { await DB.client.auth.signOut({ scope: 'local' }); say(''); form(); };
  $('f').onsubmit = async function (e) {
    e.preventDefault();
    $('go').disabled = true; say('登入中…');
    var r = await DB.client.auth.signInWithPassword({ email: $('em').value.trim(), password: $('pw').value }).catch(function (x) { return { error: x }; });
    $('go').disabled = false; $('pw').value = '';
    if (r.error) { say(r.error.status === 400 ? 'Email 或密碼不正確。' : r.error.status === 429 ? '試太多次了，請過幾分鐘再登入。' : '連不上資料庫，請稍後再試。', true); return; }
    enter();
  };
  enter();
})();
