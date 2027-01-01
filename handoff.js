// AI 交接紀錄頁：直接讀同一個網站裡的共用改版指南，把版本紀錄表顯示出來
DB.ready.then(async function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  $('cp').onclick = async function () {
    try { await navigator.clipboard.writeText($('start').textContent); $('m').textContent = '已複製。'; }
    catch (e) { $('m').textContent = '這個瀏覽器不讓網頁複製，請自己選取文字。'; }
  };
  try {
    var r = await fetch('設計資料庫_共用改版指南.md', { cache: 'no-cache' }); if (!r.ok) throw r.status;
    var rows = (await r.text()).split(/\r?\n/).filter(function (l) { return /^\|/.test(l); })
      .map(function (l) { return l.replace(/^\||\|\s*$/g, '').split('|').map(function (c) { return c.trim().replace(/`/g, ''); }); })
      .filter(function (c) { return !c.every(function (x) { return /^:?-+:?$/.test(x); }); });
    var t = document.createElement('table'), head = rows.shift();
    [head].concat(rows.reverse()).forEach(function (c, i) {
      var tr = t.insertRow(); c.forEach(function (x) { var d = document.createElement(i ? 'td' : 'th'); d.textContent = x; tr.appendChild(d); });
    });
    $('log').replaceChildren(t);
  } catch (e) { $('log').textContent = '讀不到改版紀錄，請到 GitHub 查看「設計資料庫_共用改版指南.md」。'; }
});
