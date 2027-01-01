// 素材收藏：在網頁或手機上看到的圖片、影片，存成連結＋圖片＋筆記。
// 文字存在 app_settings（key 是 material: 開頭，一筆素材一列），圖片存在不公開的 game-images 裡的 materials 資料夾。
// 素材多半是別人的作品，只供登入的人參考，不可放進程式庫，也不可把圖片空間改成公開。
window.Materials = (function () {
  'use strict';
  var TABLE = 'app_settings', PRE = 'material:', BUCKET = 'game-images', DIR = 'materials/', MAX = 12;
  var KINDS = ['影片', '圖片', '網頁'], USES = ['道具服', 'cosplay', '遊戲', '機器人', 'TRIZ', 'AI新知', '老庄', '全人', '其他'];
  var box = function () { return DB.client.storage.from(BUCKET); };
  var tab = function () { return DB.client.from(TABLE); };
  var must = function (r) { if (r.error) throw r.error; return r.data; };
  var str = function (v, n) { return String(v == null ? '' : v).slice(0, n); };

  // ── 連結 ──
  // 只接受一般網址，並拿掉分享時夾帶的追蹤碼
  function link(s) {
    var m = String(s || '').match(/https?:\/\/[^\s<>"'，。！、）」】]+/i); if (!m) return '';
    try {
      var u = new URL(m[0]);
      [...u.searchParams.keys()].forEach(function (k) { if (/^(utm_.*|fbclid|igsh|igshid|gclid|mibextid)$/i.test(k)) u.searchParams.delete(k); });
      if (/(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname)) u.searchParams.delete('si');
      return u.href;
    } catch (e) { return ''; }
  }
  function youtube(s) {
    try {
      var u = new URL(s), h = u.hostname.replace(/^(www|m|music)\./, ''), id = '';
      if (h === 'youtu.be') id = u.pathname.slice(1);
      else if (h === 'youtube.com') id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/) || [])[1];
      return /^[\w-]{11}$/.test(id || '') ? id : '';
    } catch (e) { return ''; }
  }
  function isVideo(s) { return /(^|\/\/|\.)(youtube\.com\/(watch|shorts|live)|youtu\.be\/|vimeo\.com\/\d|tiktok\.com\/|bilibili\.com\/video|b23\.tv\/|instagram\.com\/([^/]+\/)?reel|facebook\.com\/(watch|reel|share\/[vr]\/|[^/]+\/videos)|fb\.watch\/)/i.test(s); }

  // ── 雲端 ──
  // 不管從雲端或備份檔來，都整理成同一種格式
  function clean(id, v) {
    v = v || {};
    // uses 是全部用途；use 是第一個，舊資料只有 use。used 是「已用在哪裡」，由各資料庫的「待用素材」寫入，這裡只保留和顯示
    var uses = [...new Set(Array.isArray(v.uses) && v.uses.length ? v.uses : [v.use])].filter(function (u) { return USES.includes(u); });
    if (!uses.length) uses = ['其他'];
    return { id: id, title: str(v.title, 200), url: link(v.url), kind: KINDS.includes(v.kind) ? v.kind : '網頁', use: uses[0], uses: uses,
      used: (Array.isArray(v.used) ? v.used : []).filter(function (x) { return x && x.db; }).map(function (x) { return { db: str(x.db, 20), id: str(x.id, 80), name: str(x.name, 200), kind: str(x.kind, 20), at: Number(x.at) || 0 }; }),
      tags: (Array.isArray(v.tags) ? v.tags : []).map(function (t) { return str(t, 40); }).filter(Boolean), note: str(v.note, 5000),
      images: (Array.isArray(v.images) ? v.images : []).map(String), at: Number(v.at) || 0 };
  }
  async function all() {
    var out = [];
    for (var n = 0; ; n += 1000) {
      var d = must(await tab().select('key,value').like('key', PRE + '%').order('key').range(n, n + 999));
      out = out.concat(d); if (d.length < 1000) break;
    }
    return out.filter(function (r) { return r.key.startsWith(PRE); }).map(function (r) { return clean(r.key.slice(PRE.length), r.value); })
      .sort(function (a, b) { return b.at - a.at; });
  }
  // 剛好在別的資料庫按了「加入」時，存檔前再讀一次，才不會蓋掉使用紀錄
  async function usedOf(id) { var d = must(await tab().select('value').eq('key', PRE + id)); return d.length ? clean(id, d[0].value).used : []; }
  async function write(m) { var v = Object.assign({}, m); delete v.id; must(await tab().upsert({ key: PRE + m.id, value: v })); }
  async function writeAll(l) { must(await tab().upsert(l.map(function (m) { var v = Object.assign({}, m); delete v.id; return { key: PRE + m.id, value: v }; }))); }
  async function removeAll(l) {
    for (var i = 0; i < l.length; i += 50) {
      var part = l.slice(i, i + 50);
      must(await tab().delete().in('key', part.map(function (m) { return PRE + m.id; })));
      wipe(part.flatMap(function (m) { return m.images; }));
    }
  }
  async function put(blob, id) {
    var p = DIR + id + '-' + Math.random().toString(36).slice(2, 10) + '.jpg';
    must(await box().upload(p, blob, { contentType: 'image/jpeg' })); return p;
  }
  async function get(p) { return must(await box().download(p)); }
  function wipe(l) { if (l.length) box().remove(l).then(function (r) { if (r.error) console.error(r.error); }); }
  async function remove(m) { must(await tab().delete().eq('key', PRE + m.id)); wipe(m.images); }

  var api = { all: all, write: write, put: put, get: get, wipe: wipe, clean: clean,
    writeAll: writeAll, removeAll: removeAll, link: link, youtube: youtube, isVideo: isVideo, USES: USES };
  var $ = function (i) { return document.getElementById(i); };
  if (!$('mats')) return api; // 設定與備份頁只用上面的雲端功能

  // ── 畫面 ──
  var L = [], urls = {}, signedAt = 0, q = '', fUse = '', fKind = '', form = null, cur = null, timer, busy = false;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var host = function (u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  var name = function (m) { return m.title || (m.url ? host(m.url) + ' 的' + m.kind : '沒有標題的' + m.kind); };
  // 沒有自己的圖片時，YouTube 影片用官方封面
  var cover = function (m) { var y = youtube(m.url); return urls[m.images[0]] || (y ? 'https://i.ytimg.com/vi/' + y + '/hqdefault.jpg' : ''); };
  // 視窗打開時，訊息要放在視窗裡才看得到
  function toast(t) { clearTimeout(timer); (['view', 'batch', 'edit'].map($).find(function (d) { return d.open; }) || document.body).append($('toast')); $('toast').textContent = t; $('toast').hidden = false; timer = setTimeout(function () { $('toast').hidden = true; }, 4000); }
  function err(t) { $('err').textContent = t || ''; }
  var chips = function (list, on, key) { return list.map(function (o) { return '<button type="button" class="chip" data-' + key + '="' + esc(o) + '" aria-pressed="' + (o === on) + '">' + (esc(o) || '全部') + '</button>'; }).join(''); };

  async function load() {
    var l = await all(), paths = l.flatMap(function (m) { return m.images; }), next = {};
    // 圖片讀不到時，連結和筆記照樣能用
    try {
      for (var i = 0; i < paths.length; i += 200) must(await box().createSignedUrls(paths.slice(i, i + 200), 21600)).forEach(function (x) { if (x.signedUrl) next[x.path] = x.signedUrl; });
    } catch (e) { console.error(e); }
    L = l; urls = next; signedAt = Date.now(); draw();
  }
  function draw() {
    // 只列出已經有素材的用途，手機上才不會排太長
    var has = new Set(L.flatMap(function (m) { return m.uses; }));
    $('uses').innerHTML = chips([''].concat(USES.filter(function (u) { return has.has(u) || u === fUse; })), fUse, 'use'); $('kinds').innerHTML = chips([''].concat(KINDS), fKind, 'kind');
    var w = q.trim().toLowerCase();
    var r = L.filter(function (m) { return (!fUse || m.uses.includes(fUse)) && (!fKind || m.kind === fKind) && (!w || [m.title, m.note, m.url, m.tags.join(' ')].join(' ').toLowerCase().includes(w)); });
    $('mats').innerHTML = r.map(function (m) {
      var c = cover(m);
      return '<button class="mat" data-id="' + esc(m.id) + '">' + (c ? '<img loading="lazy" referrerpolicy="no-referrer" src="' + esc(c) + '" alt="">' : '<span class="blank">' + esc(host(m.url) || '沒有圖片') + '</span>')
        + '<strong>' + esc(name(m)) + '</strong><small>' + esc([m.kind, m.uses.join('、'), m.images.length > 1 ? m.images.length + ' 張圖' : ''].filter(Boolean).join('，')) + '</small></button>';
    }).join('') || '<p class="mut">' + (L.length ? '沒有找到。換個字，或按「全部」看看。' : '這裡還是空的。在上面貼一個連結，或選一張圖片試試看。') + '</p>';
  }

  // ── 新增與修改 ──
  function open(x, old) {
    if (form) { // 視窗已經開著時，把新內容加進去，不蓋掉已經寫的
      if (x.url && !$('fUrl').value) { $('fUrl').value = x.url; guess(); }
      return x.files && addFiles(x.files);
    }
    form = { old: old || null, pics: old ? old.images.map(function (p) { return { path: p, src: urls[p] || '' }; }) : [], kind: old ? old.kind : '', uses: old ? old.uses.slice() : [x.use || last()] };
    $('fH').textContent = old ? '修改素材' : '收藏素材';
    $('fTitle').value = x.title || ''; $('fUrl').value = x.url || ''; $('fTags').value = (x.tags || []).join(' '); $('fNote').value = x.note || '';
    err(''); guess(); pics();
    $('view').close(); $('edit').showModal(); $('edit').scrollTop = 0;
    if (x.files) addFiles(x.files);
  }
  function last() { try { var u = localStorage.getItem('materials.use'); return USES.includes(u) ? u : '道具服'; } catch (e) { return '道具服'; } }
  function guess() {
    var u = link($('fUrl').value), same = u && L.find(function (m) { return m.url === u && (!form.old || m.id !== form.old.id); });
    form.auto = isVideo(u) ? '影片' : form.pics.length ? '圖片' : u ? '網頁' : '圖片';
    $('same').hidden = !same; $('same').textContent = same ? '這個連結之前收藏過了：' + name(same) : '';
    picks();
  }
  function picks() { $('fKinds').innerHTML = chips(KINDS, form.kind || form.auto, 'k'); $('fUses').innerHTML = USES.map(function (u) { return chips([u], form.uses.includes(u) ? u : '', 'u'); }).join(''); }
  function pics() {
    var y = !form.pics.length && youtube(link($('fUrl').value));
    $('fPics').innerHTML = form.pics.map(function (p, i) { return '<div><img src="' + esc(p.src) + '" alt="第 ' + (i + 1) + ' 張"><button type="button" class="plain" data-x="' + i + '">移除</button></div>'; }).join('')
      + (y ? '<div><img referrerpolicy="no-referrer" src="https://i.ytimg.com/vi/' + y + '/hqdefault.jpg" alt="影片封面"><small>自動使用影片封面</small></div>' : '');
  }
  // 縮到最長 2000 點並轉成 JPG，同時去掉照片裡的拍攝地點
  async function shrink(f) {
    var m = await createImageBitmap(f), k = Math.min(1, 2000 / Math.max(m.width, m.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k));
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height); m.close();
    return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('圖片轉檔失敗')); }, 'image/jpeg', 0.9); });
  }
  async function addFiles(files) {
    var mine = form, bad = '';
    for (var f of files) {
      if (/^video\//.test(f.type)) { bad = '影片檔目前不能直接存，請改存影片的連結，再放一張截圖當封面。'; continue; }
      if (mine.pics.length >= MAX) { bad = '一筆素材最多 ' + MAX + ' 張圖，多的請另外新增一筆。'; break; }
      try { var b = await shrink(f); mine.pics.push({ blob: b, src: URL.createObjectURL(b) }); } catch (e) { bad = '有圖片打不開，請換成 JPG 或 PNG，或改用截圖。'; }
    }
    if (form !== mine) return;
    err(bad); guess(); pics();
  }
  function shut() {
    if (form) form.pics.forEach(function (p) { if (p.blob) URL.revokeObjectURL(p.src); });
    form = null; if (location.hash) history.replaceState(null, '', location.pathname);
  }
  async function save() {
    if (busy) return; var F = form, old = F.old, url = link($('fUrl').value), fresh = [];
    if ($('fUrl').value.trim() && !url) return err('連結看起來不完整，請從 https:// 開始貼上。');
    if (!url && !F.pics.length && !$('fNote').value.trim() && !$('fTitle').value.trim()) return err('請至少貼一個連結或放一張圖片。');
    busy = true; $('fGo').disabled = true; $('fGo').textContent = '儲存中…'; err('');
    try {
      var id = old ? old.id : 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), images = [];
      for (var p of F.pics) { if (p.path) images.push(p.path); else { var n = await put(p.blob, id); fresh.push(n); images.push(n); } }
      await write(clean(id, { title: $('fTitle').value.trim(), url: url, kind: F.kind || F.auto, uses: F.uses, used: old ? await usedOf(id) : [], tags: [...new Set($('fTags').value.split(/[\s,，、#]+/).filter(Boolean))], note: $('fNote').value.trim(), images: images, at: old ? old.at : Date.now() }));
      if (old) wipe(old.images.filter(function (x) { return !images.includes(x); }));
      try { localStorage.setItem('materials.use', F.uses[0]); } catch (e) { /* 無痕模式 */ }
      $('edit').close(); toast('存好了');
      await load().catch(function (e) { console.error(e); toast('存好了，但清單沒有更新，請重新整理'); });
    } catch (e) { console.error(e); wipe(fresh); err('沒有存成功，請確認網路後再按一次。'); }
    busy = false; $('fGo').disabled = false; $('fGo').textContent = '存起來';
  }

  // ── 看一筆 ──
  function show(m) {
    cur = m; var c = cover(m);
    $('vT').textContent = name(m);
    $('vPics').innerHTML = m.images.length ? m.images.map(function (p, i) { return '<figure><img src="' + esc(urls[p] || '') + '" alt="第 ' + (i + 1) + ' 張"><button class="plain" data-dl="' + i + '">下載這張圖</button></figure>'; }).join('')
      : c ? '<figure><img referrerpolicy="no-referrer" src="' + esc(c) + '" alt="影片封面"></figure>' : '';
    $('vGo').hidden = !m.url; if (m.url) { $('vGo').href = m.url; $('vGo').textContent = m.kind === '影片' ? '看影片' : '打開原本的網頁'; }
    $('vInfo').textContent = [m.kind, m.uses.join('、')].concat(m.tags.map(function (t) { return '#' + t; }), m.url ? [host(m.url)] : [], m.at ? [new Date(m.at).toLocaleDateString('zh-TW') + ' 收藏'] : []).join('　');
    $('vUsed').hidden = !m.used.length; $('vUsed').textContent = '已經用在：' + m.used.map(function (x) { return x.db + (x.name ? '「' + x.name + '」' : ''); }).join('、');
    $('vNote').textContent = m.note; $('vDel').textContent = '刪除'; $('vDel').dataset.sure = ''; $('view').showModal(); $('view').scrollTop = 0;
  }
  async function download(i) {
    var u = URL.createObjectURL(await get(cur.images[i])), a = document.createElement('a');
    a.href = u; a.download = name(cur).replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) + '_' + (i + 1) + '.jpg'; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }

  // ── 收進來的各種方式 ──
  // 文字檔（LINE 聊天記錄、YouTube 清單）和一次很多張圖，交給 batch.js
  function receive(files, url) {
    var docs = files.filter(function (f) { return !/^(image|video)\//.test(f.type); }), pic = files.filter(function (f) { return !docs.includes(f); });
    if (docs.length) return window.Batch.links(docs);
    if (!form && (pic.length > 1 || $('batch').open)) return window.Batch.shots(pic, url);
    open({ files: pic, url: url });
  }
  function take(text, files, title) {
    var u = link(text), rest = String(text || '').replace(/https?:\/\/\S+/g, '').trim();
    if (!u && !(files && files.length)) return false;
    open({ url: u, title: str(title || (rest.length <= 80 ? rest : ''), 200), note: rest.length > 80 ? rest : '', files: files }); return true;
  }
  // 書籤按鈕用 #add=、iPhone 捷徑用 #u=、安卓分享用 #shared（內容由 sw.js 暫存在這支手機）
  async function incoming() {
    var h = location.hash, x;
    if (h.startsWith('#add=')) { try { x = JSON.parse(decodeURIComponent(h.slice(5))); take(String(x.u || ''), null, String(x.t || '').replace(/^\(\d+\)\s*/, '').replace(/ - YouTube$/, '')); } catch (e) { console.error(e); } }
    else if (h.startsWith('#u=')) { x = h.slice(3); try { x = /^https?%3A/i.test(x) || !/^https?:/i.test(x) ? decodeURIComponent(x) : x; } catch (e) { /* 照原樣用 */ } if (!take(x)) toast('沒有收到連結，請在這裡貼上'); }
    // 從其他資料庫的「待用素材」連過來，直接打開那一筆
    else if (h.startsWith('#m=')) { x = L.find(function (m) { return m.id === h.slice(3); }); if (x) show(x); else toast('找不到這一筆，可能已經刪除'); }
    else if (h === '#batch') window.Batch.open('links');
    else if (h === '#shots') window.Batch.open('shots');
    else if (h.startsWith('#use=')) { try { x = decodeURIComponent(h.slice(5)); } catch (e) { x = ''; } if (USES.includes(x)) { fUse = x; try { localStorage.setItem('materials.use', x); } catch (e) { /* 無痕模式 */ } draw(); } }
    else if (h === '#shared') {
      var c = await caches.open('materials-share'), t = await c.match('share/text'), files = [];
      x = t ? await t.json() : { n: 0 };
      for (var i = 0; i < x.n; i++) { var r = await c.match('share/' + i); if (r) files.push(await r.blob()); }
      await caches.delete('materials-share');
      if (files.length > 1 || files.some(function (f) { return !/^(image|video)\//.test(f.type); })) {
        receive(files, link([x.text, x.url].filter(Boolean).join(' ')));
        if (x.more) toast('一次最多分享 50 個，有 ' + x.more + ' 個沒有收到，請再分享一次');
      } else if (!take([x.text, x.url].filter(Boolean).join(' '), files, x.title)) toast('沒有收到內容，請再分享一次');
    }
  }
  var imgs = function (d) { return [...(d && d.files || [])].filter(function (f) { return /^(image|video)\//.test(f.type); }); };
  document.addEventListener('paste', function (e) {
    var f = imgs(e.clipboardData), typing = e.target.closest && e.target.closest('input,textarea');
    if (f.length) { e.preventDefault(); receive(f); }
    else if (!typing && !form && !$('batch').open && take(e.clipboardData.getData('text/plain'))) e.preventDefault();
  });
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    e.preventDefault(); var f = [...(e.dataTransfer.files || [])], t = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (f.length) receive(f); else if (!take(t)) toast('這個拖不進來，請改用複製圖片再貼上');
  });
  $('paste').onclick = async function () {
    try {
      var files = [], text = '';
      for (var it of await navigator.clipboard.read()) {
        var ty = it.types.find(function (t) { return /^image\//.test(t); });
        if (ty) files.push(await it.getType(ty)); else if (it.types.includes('text/plain')) text = await (await it.getType('text/plain')).text();
      }
      if (!take(text, files)) toast('剛才複製的不是連結或圖片');
    } catch (e) { toast('瀏覽器沒有允許讀取，請把連結貼到左邊的格子'); $('quick').focus(); }
  };
  $('quickF').onsubmit = function (e) { e.preventDefault(); if (take($('quick').value)) $('quick').value = ''; else toast('請貼上 https:// 開頭的連結'); };
  $('pick').onclick = function () { $('pickF').click(); };
  $('fAdd').onclick = function () { $('pickF').click(); };
  $('pickF').onchange = function () { var l = [...this.files]; this.value = ''; if (l.length) receive(l); };

  $('q').oninput = function () { q = this.value; draw(); };
  $('uses').onclick = function (e) { var b = e.target.closest('[data-use]'); if (b) { fUse = b.dataset.use; draw(); $('uses').querySelector('[aria-pressed=true]').focus(); } };
  $('kinds').onclick = function (e) { var b = e.target.closest('[data-kind]'); if (b) { fKind = b.dataset.kind; draw(); $('kinds').querySelector('[aria-pressed=true]').focus(); } };
  $('mats').onclick = function (e) { var b = e.target.closest('[data-id]'); if (b) show(L.find(function (m) { return m.id === b.dataset.id; })); };
  $('fUrl').oninput = function () { guess(); pics(); };
  $('fKinds').onclick = function (e) { var b = e.target.closest('[data-k]'); if (b) { form.kind = b.dataset.k; picks(); } };
  $('fUses').onclick = function (e) { var b = e.target.closest('[data-u]'); if (!b) return;
    var u = b.dataset.u, i = form.uses.indexOf(u);
    if (i < 0) form.uses.push(u); else if (form.uses.length > 1) form.uses.splice(i, 1); else return toast('至少要選一個用途');
    picks(); [...$('fUses').children].find(function (x) { return x.dataset.u === u; }).focus(); };
  $('fPics').onclick = function (e) { var b = e.target.closest('[data-x]'); if (b) { form.pics.splice(+b.dataset.x, 1); guess(); pics(); } };
  $('editF').onsubmit = function (e) { e.preventDefault(); save(); };
  $('fNo').onclick = function () { $('edit').close(); };
  $('edit').addEventListener('cancel', function (e) { if (busy) e.preventDefault(); });
  $('edit').addEventListener('close', shut);
  $('vNo').onclick = function () { $('view').close(); };
  $('view').addEventListener('close', function () { if (location.hash.startsWith('#m=')) history.replaceState(null, '', location.pathname); });
  $('vEdit').onclick = function () { open(cur, cur); };
  $('vPics').onclick = function (e) { var b = e.target.closest('[data-dl]'); if (b) download(+b.dataset.dl).catch(function (x) { console.error(x); toast('下載沒有成功，請再試一次'); }); };
  $('vDel').onclick = async function () {
    if (!this.dataset.sure) { this.dataset.sure = '1'; this.textContent = '確定刪除，不能復原'; return; }
    this.disabled = true;
    try { await remove(cur); L = L.filter(function (m) { return m !== cur; }); draw(); $('view').close(); toast('已刪除'); } catch (e) { console.error(e); toast('沒有刪除成功，請再試一次'); }
    this.disabled = false;
  };

  // ── 教學區 ──
  var here = location.origin + location.pathname, ua = navigator.userAgent;
  var mine = /Android/i.test(ua) ? 'hAnd' : /iPhone|iPad/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'hIos' : 'hPc';
  $('help').prepend($(mine)); $(mine).open = true;
  $('mark').href = "javascript:void open('" + here + "#add='+encodeURIComponent(JSON.stringify({u:location.href,t:document.title})))";
  $('mark').onclick = function (e) { e.preventDefault(); toast('請按住這個按鈕，拖到瀏覽器上方的書籤列'); };
  $('iosUrl').value = here + '#u=';
  $('iosCopy').onclick = async function () { try { await navigator.clipboard.writeText($('iosUrl').value); toast('已複製'); } catch (e) { $('iosUrl').select(); toast('請長按格子裡的文字來複製'); } };
  var ask = null;
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; $('install').hidden = false; });
  addEventListener('appinstalled', function () { $('install').hidden = true; toast('裝好了，之後按「分享」就能選「素材收藏」'); });
  $('install').onclick = function () { if (ask) { ask.prompt(); ask = null; this.hidden = true; } };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function (e) { console.error(e); });

  addEventListener('hashchange', function () { incoming().catch(console.error); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && signedAt && !form && !$('view').open && !$('batch').open && Date.now() - signedAt > 6e4) load().catch(console.error); });
  api.ui = { toast: toast, load: load, shrink: shrink, last: last, open: open, list: function () { return L; },
    remember: function (u) { try { localStorage.setItem('materials.use', u); } catch (e) { /* 無痕模式 */ } } };
  DB.ready.then(async function () {
    try { await load(); } catch (e) { console.error(e); $('mats').innerHTML = '<p class="mut">讀不到素材，請重新整理。</p>'; }
    // batch.js 排在這個檔案後面，等整頁的程式都載入再處理
    if (document.readyState === 'loading') await new Promise(function (ok) { document.addEventListener('DOMContentLoaded', ok, { once: true }); });
    await incoming();
  }).catch(console.error);
  return api;
})();
