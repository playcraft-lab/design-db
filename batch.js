// 素材收藏的批次功能：一次存很多個連結、一次存很多張截圖。接在 photos.js、materials.js 後面載入。
// LINE 聊天記錄、YouTube 匯出檔都只在使用者的瀏覽器裡讀，只留下連結；對話文字和人名不會存進雲端。
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, M = window.Materials, U = M.ui;
  var mode = '', items = [], shots = [], busy = false, use = '', waiting = null, undo = null, round = 0;
  var SHOTS = 50, TOGETHER = 12;

  // ── 從文字裡找連結 ──
  // LINE 的每一行都有時間和人名，所以有時間的行不拿文字當標題，避免把人名存進去
  var TIME = /(^|[^\d])\d{1,2}:\d{2}([^\d]|$)/;
  function fromText(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var chat = /^\s*\[LINE\]/i.test(text) || /^(上午|下午)?\s*\d{1,2}:\d{2}\t/m.test(text), out = [];
    text.split(/\r?\n/).forEach(function (line) {
      var found = line.match(/https?:\/\/[^\s<>"'，。！、）」】]+/gi) || [];
      var rest = found.length === 1 && !chat && !TIME.test(line) ? line.replace(found[0], '').replace(/^[\s\-–—•*:：|,，]+|[\s\-–—:：|,，]+$/g, '') : '';
      found.forEach(function (u) { out.push({ url: M.link(u), title: rest.length <= 120 ? rest : '' }); });
    });
    return out;
  }
  // YouTube 匯出的播放清單：每一行是「影片編號,加入時間」，沒有網址
  function fromPlaylist(text, name) {
    var tag = String(name || '').replace(/\.csv$/i, '').replace(/[-_ ]*(videos|影片)$/i, '').trim().replace(/[\s,，、#]+/g, '_').slice(0, 40), out = [];
    String(text).split(/\r?\n/).forEach(function (l) {
      var m = l.match(/^\s*"?([\w-]{11})"?\s*,\s*"?\d{4}-\d\d-\d\d/);
      if (m) out.push({ url: 'https://www.youtube.com/watch?v=' + m[1], title: '', tag: tag });
    });
    return out;
  }
  // 同一支影片的不同寫法（youtu.be、shorts、watch）算同一個
  function keyOf(u) { var y = M.youtube(u); return y ? 'yt:' + y : u; }

  function add(list) {
    var old = new Set(U.list().filter(function (m) { return m.url; }).map(function (m) { return keyOf(m.url); }));
    var now = new Set(items.map(function (x) { return x.key; })), dup = 0, n = 0;
    list.forEach(function (x) {
      if (!x.url) return;
      var k = keyOf(x.url);
      if (old.has(k) || now.has(k)) { dup++; return; }
      now.add(k); items.push({ key: k, url: x.url, title: x.title || '', tag: x.tag || '', on: true }); n++;
    });
    say(n || dup ? '找到 ' + n + ' 個新連結' + (dup ? '，略過 ' + dup + ' 個重複或已經收藏過的' : '') + '。' : '沒有找到連結。', !n && !dup);
    draw(); names();
  }
  async function addFiles(files) {
    var found = [], bad = 0;
    for (var f of files) {
      try {
        if (/\.zip$/i.test(f.name || '') || /zip/.test(f.type)) {
          for (var z of await Photos.unzip(f, /\.csv$/i)) found = found.concat(fromPlaylist(await z.blob.text(), z.name));
        } else {
          var t = await f.text(), p = fromPlaylist(t, f.name);
          found = found.concat(p.length ? p : fromText(t));
        }
      } catch (e) { console.error(e); bad++; }
    }
    add(found);
    if (bad) say('有 ' + bad + ' 個檔案讀不了。請選 .txt、.csv 或 YouTube 匯出的 .zip。', true);
  }

  // ── 影片名稱：只把影片網址送給 YouTube 查 ──
  async function nameOf(y) {
    try {
      var r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + y), { signal: AbortSignal.timeout(5000), referrerPolicy: 'no-referrer' });
      return r.ok ? String((await r.json()).title || '').slice(0, 200) : '';
    } catch (e) { return ''; }
  }
  function names() {
    var mine = round, todo = items.filter(function (x) { return !x.title && !x.asked && M.youtube(x.url); });
    todo.forEach(function (x) { x.asked = true; });
    async function worker() {
      for (var x; mine === round && (x = todo.shift());) {
        x.title = await nameOf(M.youtube(x.url));
        var b = x.title && $('bList').querySelector('[data-k="' + CSS.escape(x.key) + '"] b'); if (b) b.textContent = x.title;
      }
    }
    var run = Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    waiting = Promise.all([waiting, run]);
  }

  // ── 畫面 ──
  function say(t, bad) { $('bMsg').textContent = t || ''; $('bMsg').className = 'msg ' + (bad ? 'err' : 'ok'); }
  function picked() { return items.filter(function (x) { return x.on; }); }
  function count() {
    var n = mode === 'links' ? picked().length : shots.length, one = mode === 'shots' && $('bOne').checked;
    $('bGo').disabled = busy || !n;
    $('bGo').textContent = !n ? '存起來' : mode === 'links' ? '存 ' + n + ' 個連結' : one ? '把 ' + n + ' 張合成一筆' : '存 ' + n + ' 張圖';
  }
  function draw() {
    $('bUses').innerHTML = M.USES.map(function (u) { return '<button type="button" class="chip" data-u="' + u + '" aria-pressed="' + (u === use) + '">' + u + '</button>'; }).join('');
    $('bLinks').hidden = mode !== 'links'; $('bShots').hidden = mode !== 'shots';
    $('bH').textContent = mode === 'links' ? '批次存連結' : '批次存截圖';
    $('bTools').hidden = !items.length;
    $('bList').replaceChildren.apply($('bList'), items.map(function (x) {
      var l = document.createElement('label'), c = document.createElement('input'), s = document.createElement('span'), b = document.createElement('b'), t = document.createElement('small');
      l.dataset.k = x.key; c.type = 'checkbox'; c.checked = x.on; b.textContent = x.title || (M.isVideo(x.url) ? '影片' : '網頁'); t.textContent = x.url + (x.tag ? '　#' + x.tag : '');
      c.onchange = function () { x.on = c.checked; count(); };
      s.append(b, t); l.append(c, s); return l;
    }));
    $('bPics').replaceChildren.apply($('bPics'), shots.map(function (x, i) {
      var d = document.createElement('div'), m = new Image(), b = document.createElement('button');
      m.src = x.src; m.alt = '第 ' + (i + 1) + ' 張'; b.type = 'button'; b.className = 'plain'; b.textContent = '移除';
      b.onclick = function () { if (busy) return; URL.revokeObjectURL(x.src); shots.splice(shots.indexOf(x), 1); draw(); };
      d.append(m, b); return d;
    }));
    count();
  }
  function open(m) {
    if (busy) return false;
    if (!$('batch').open || mode !== m) {
      clear(); mode = m; use = U.last(); $('bText').value = ''; $('bTags').value = ''; $('bOne').checked = false; $('bEach').checked = true; say('');
      if (!$('batch').open) $('batch').showModal();
      $('batch').scrollTop = 0;
    }
    draw(); return true;
  }
  function clear() { round++; waiting = null; shots.forEach(function (x) { URL.revokeObjectURL(x.src); }); items = []; shots = []; }

  function addShots(files, url) {
    if (!open('shots')) return;
    var bad = 0, over = 0;
    files.forEach(function (f) {
      if (!/^image\//.test(f.type)) bad++; else if (shots.length >= SHOTS) over++; else shots.push({ file: f, src: URL.createObjectURL(f), url: url || '' });
    });
    say([bad ? '影片檔不能直接存，已略過 ' + bad + ' 個。' : '', over ? '一次最多 ' + SHOTS + ' 張，有 ' + over + ' 張沒有放進來，請分次存。' : ''].join(''), true);
    draw();
  }

  // ── 儲存 ──
  // 編號加上順序，同一瞬間存很多筆也不會重複
  function newId(i) { return 'm-' + Date.now().toString(36) + i.toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function tags(extra) { return [...new Set($('bTags').value.split(/[\s,，、#]+/).concat(extra || '').filter(Boolean))]; }

  async function saveLinks(done) {
    say('正在查影片名稱…'); await waiting;
    var list = picked(), at = Date.now();
    var rows = list.map(function (x, i) { return { x: x, m: M.clean(newId(i), { title: x.title, url: x.url, kind: M.isVideo(x.url) ? '影片' : '網頁', use: use, tags: tags(x.tag), at: at - i }) }; });
    for (var i = 0; i < rows.length; i += 100) {
      var part = rows.slice(i, i + 100);
      say('正在存 ' + Math.min(i + 100, rows.length) + '／' + rows.length + '…');
      await M.writeAll(part.map(function (r) { return r.m; }));
      part.forEach(function (r) { done.push(r.m); items.splice(items.indexOf(r.x), 1); });
    }
  }
  async function saveShots(done) {
    var n = shots.length, at = Date.now(), bad = [];
    for (var i = 0; shots.length; i++) {
      var x = shots[0], id = newId(i), blob, p;
      say('正在存第 ' + (i + 1) + '／' + n + ' 張…');
      try { blob = await U.shrink(x.file); } catch (e) { console.error(e); bad.push(x); shots.shift(); continue; }
      p = await M.put(blob, id);
      var m = M.clean(id, { url: x.url, kind: '圖片', use: use, tags: tags(), images: [p], at: at - i });
      try { await M.write(m); } catch (e) { M.wipe([p]); throw e; }
      done.push(m); URL.revokeObjectURL(x.src); shots.shift();
    }
    shots = bad;
  }
  async function save() {
    if (busy) return;
    if (mode === 'shots' && $('bOne').checked) {
      if (shots.length > TOGETHER) return say('合成一筆最多 ' + TOGETHER + ' 張，請移除一些，或改選「一張圖存成一筆」。', true);
      var f = shots.map(function (x) { return x.file; }), u = shots[0].url, t = tags(), k = use;
      $('batch').close(); return U.open({ files: f, url: u, tags: t, use: k });
    }
    var done = [], ok = false; busy = true; count();
    try { await (mode === 'links' ? saveLinks(done) : saveShots(done)); ok = true; } catch (e) { console.error(e); }
    busy = false; U.remember(use);
    if (done.length) {
      undo = done; $('doneT').textContent = '剛才存好 ' + done.length + ' 筆，用途是「' + use + '」。'; $('done').hidden = false; $('doneX').dataset.sure = ''; $('doneX').textContent = '取消這次匯入';
      await U.load().catch(console.error);
    }
    draw();
    if (!ok) return say((done.length ? '已存好 ' + done.length + ' 筆，' : '') + '剩下的沒有存成功，還留在這裡。請確認網路後再按一次。', true);
    if (shots.length) return say('其他都存好了，這 ' + shots.length + ' 張打不開，請換成 JPG 或 PNG。', true);
    if (!items.length) $('batch').close(); else say('存好 ' + done.length + ' 個。下面是沒有勾選的。');
    U.toast('存好 ' + done.length + ' 筆');
  }

  // ── 按鈕 ──
  $('manyL').onclick = function () { open('links'); };
  $('manyS').onclick = function () { open('shots'); };
  $('bNo').onclick = function () { $('batch').close(); };
  $('bGo').onclick = function () { save(); };
  $('bFind').onclick = function () { var t = $('bText').value; if (!t.trim()) return say('請先貼上文字。', true); add(fromText(t)); $('bText').value = ''; };
  $('bFile').onclick = function () { $('bFileF').click(); };
  $('bFileF').onchange = function () { var l = [...this.files]; this.value = ''; if (l.length) addFiles(l); };
  $('bPick').onclick = function () { $('bPickF').click(); };
  $('bPickF').onchange = function () { var l = [...this.files]; this.value = ''; if (l.length) addShots(l); };
  $('bUses').onclick = function (e) { var b = e.target.closest('[data-u]'); if (b && !busy) { use = b.dataset.u; draw(); } };
  $('bAll').onclick = function () { var on = picked().length < items.length; items.forEach(function (x) { x.on = on; }); draw(); };
  $('bVid').onclick = function () { items.forEach(function (x) { x.on = M.isVideo(x.url); }); draw(); };
  $('bEach').onchange = $('bOne').onchange = count;
  // 從 OneNote 或網頁複製時，連結常常藏在文字後面，所以另外從格式裡把網址拿出來
  $('bText').addEventListener('paste', function (e) {
    var h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain'); if (!h) return;
    var more = [...new DOMParser().parseFromString(h, 'text/html').querySelectorAll('a[href]')].filter(function (a) { var u = a.getAttribute('href'); return /^https?:/i.test(u) && !t.includes(u); })
      .map(function (a) { var n = a.textContent.replace(/\s+/g, ' ').trim(); return (/^https?:/i.test(n) ? '' : n + ' ') + a.getAttribute('href'); });
    if (!more.length) return;
    e.preventDefault(); this.setRangeText(t + '\n' + more.join('\n'), this.selectionStart, this.selectionEnd, 'end');
  });
  $('batch').addEventListener('cancel', function (e) { if (busy) e.preventDefault(); });
  $('batch').addEventListener('close', function () { clear(); mode = ''; if (/^#(batch|shots)$/.test(location.hash)) history.replaceState(null, '', location.pathname); });
  addEventListener('beforeunload', function (e) { if (busy) e.preventDefault(); });
  $('doneX').onclick = async function () {
    if (!this.dataset.sure) { this.dataset.sure = '1'; this.textContent = '確定刪掉剛才這 ' + undo.length + ' 筆'; return; }
    this.disabled = true;
    try { await M.removeAll(undo); $('done').hidden = true; U.toast('已取消這次匯入'); await U.load(); } catch (e) { console.error(e); U.toast('沒有取消成功，請再按一次'); }
    this.disabled = false;
  };
  $('doneOk').onclick = function () { $('done').hidden = true; };

  window.Batch = { open: open, links: function (files) { if (open('links')) return addFiles(files); }, shots: addShots };
})();
