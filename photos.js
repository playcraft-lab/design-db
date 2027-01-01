// 道具服試穿照：存在不公開的雲端圖片空間（game-images 裡的 costume 資料夾），登入後才看得到。
// 照片是別人的作品，不可放進程式庫。由使用者自己在「打版」或「版型庫」頁匯入。
window.Photos = (function () {
  'use strict';
  var BUCKET = 'game-images', DIR = 'costume', HOURS = 5 * 3600e3;
  var urls = {}, signedAt = 0, loaded = false;
  var box = function () { return DB.client.storage.from(BUCKET); };
  var path = function (id) { return DIR + '/' + id + '.jpg'; };
  var must = function (r) { if (r.error) throw r.error; return r.data; };

  // ── 雲端 ──
  async function ids() {
    return must(await box().list(DIR, { limit: 1000 })).map(function (f) { return f.name; })
      .filter(function (n) { return /\.jpg$/.test(n); }).map(function (n) { return n.slice(0, -4); });
  }
  async function load() {
    var l = await ids(), next = {};
    if (l.length) must(await box().createSignedUrls(l.map(path), 21600)).forEach(function (x, i) { if (x.signedUrl) next[l[i]] = x.signedUrl; });
    urls = next; signedAt = Date.now(); loaded = true;
  }
  async function put(id, blob) { must(await box().upload(path(id), blob, { contentType: 'image/jpeg', upsert: true })); }
  async function get(id) { return must(await box().download(path(id))); }

  // ── 讀檔：圖片縮到最長 1000 點並轉成 JPG；ZIP 直接在瀏覽器裡解開 ──
  async function shrink(blob) {
    var m = await createImageBitmap(blob), k = Math.min(1, 1000 / Math.max(m.width, m.height)), c = document.createElement('canvas');
    c.width = Math.round(m.width * k); c.height = Math.round(m.height * k);
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height);
    return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('圖片轉檔失敗')); }, 'image/jpeg', 0.88); });
  }
  async function unzip(file, re) { // re：要取出哪些檔名，沒給就是試穿照的編號檔名
    var buf = await file.arrayBuffer(), v = new DataView(buf), e = buf.byteLength - 22, out = [];
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('不是 ZIP');
    var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
    for (var i = 0; i < n; i++) {
      var how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), len = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      var name = new TextDecoder().decode(new Uint8Array(buf, p + 46, len)).split('/').pop();
      p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (!(re || /^\d.*\.(png|jpe?g|webp)$/i).test(name) || full > 2e7 || (how !== 0 && how !== 8)) continue;
      var from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), b = new Blob([new Uint8Array(buf, from, size)]);
      if (how === 8) b = await new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      out.push({ name: name, blob: b });
    }
    return out;
  }

  var api = { ids: ids, put: put, get: get, unzip: unzip, has: function (id) { return !!urls[id]; }, draw: function () {} };
  var $ = function (i) { return document.getElementById(i); };
  if (!$('cats')) return api; // 設定與備份頁只用上面的雲端功能

  // ── 畫面 ──
  var cur = '';
  var withSrc = function () { return T_.filter(function (t) { return t.src; }); };
  var nameOf = function (id) { return (T_.find(function (t) { return t.id === id; }) || {}).name || ''; };
  // 網址快過期時先重新取得
  async function fresh() { if (loaded && Date.now() - signedAt > HOURS) { await load(); api.draw(); } }
  function shot(id) { var i = new Image(); i.src = urls[id]; i.alt = nameOf(id) + '的試穿照'; return i; }
  function open(id) { $('bigImg').replaceChildren(shot(id)); $('bigT').textContent = nameOf(id); $('big').showModal(); }
  function hide() { $('peek').hidden = true; }
  function peek(b) {
    var id = b.dataset.t; if (!urls[id]) return hide();
    var k = $('peek'), w = k.parentNode; k.replaceChildren(shot(id)); k.hidden = false;
    k.style.top = b.offsetTop + b.offsetHeight + 8 + 'px';
    k.style.left = Math.max(0, Math.min(b.offsetLeft, w.clientWidth - k.offsetWidth)) + 'px';
  }
  // cur：目前選的款式，由 app.js 傳進來
  api.draw = function (id) {
    if (id) cur = id;
    hide();
    document.querySelectorAll('#cats [data-t]').forEach(function (b) {
      if (urls[b.dataset.t] && !b.querySelector('small')) { var s = document.createElement('small'); s.textContent = '照'; s.title = '有試穿照'; b.append(s); }
    });
    var now = $('tryon'); now.hidden = !urls[cur];
    if (urls[cur]) { now.replaceChildren(shot(cur)); now.dataset.photo = cur; }
    document.querySelectorAll('#lib article').forEach(function (a) {
      var id = a.querySelector('[data-u]').dataset.u, pic = a.querySelector('.pic');
      if (!urls[id]) return;
      var b = pic.querySelector('button') || pic.appendChild(document.createElement('button')); b.dataset.photo = id; b.setAttribute('aria-label', '放大' + nameOf(id) + '的試穿照'); b.replaceChildren(shot(id));
    });
    var miss = withSrc().filter(function (t) { return !urls[t.id]; }).length;
    $('phAdd').hidden = !loaded || !miss;
  };
  function refresh() { if (window._app) { api.draw(); window._app.calc(); } }
  function say2(t) { document.querySelectorAll('.phMsg').forEach(function (p) { p.textContent = t; }); }

  async function take(list) {
    var all = [], done = 0, bad = 0, lost = 0;
    document.querySelectorAll('[data-add]').forEach(function (b) { b.disabled = true; });
    say2('讀取檔案…');
    for (var f of list) {
      try { all = all.concat(/\.zip$/i.test(f.name) ? await unzip(f) : [{ name: f.name, blob: f }]); } catch (e) { console.error(e); bad++; }
    }
    for (var x of all) {
      var no = (x.name.match(/^(\d\d)_/) || [])[1], t = no && withSrc().find(function (q) { return q.src.file.slice(0, 3) === no + '_'; });
      if (!t) { lost++; continue; }
      say2('上傳第 ' + (done + 1) + ' 張…');
      try { await put(t.id, await shrink(x.blob)); done++; } catch (e) { console.error(e); bad++; }
    }
    try { await load(); } catch (e) { console.error(e); }
    refresh();
    say2((done ? '已匯入 ' + done + ' 張試穿照。' : '沒有匯入任何照片。') + (lost ? lost + ' 個檔案的檔名對不上款式，檔名開頭要是 01_ 到 14_。' : '') + (bad ? bad + ' 個檔案沒有成功，請再選一次。' : ''));
    document.querySelectorAll('[data-add]').forEach(function (b) { b.disabled = false; });
  }

  var cats = $('cats');
  cats.addEventListener('pointerover', function (e) { if (e.pointerType !== 'mouse') return; var b = e.target.closest('[data-t]'); if (b) { peek(b); fresh().catch(console.error); } else hide(); });
  cats.addEventListener('pointerleave', hide);
  cats.addEventListener('focusin', function (e) { if (e.target.matches('[data-t]:focus-visible')) peek(e.target); });
  cats.addEventListener('focusout', hide);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-add]')) return $('phFile').click();
    var p = e.target.closest('[data-photo]');
    if (p && urls[p.dataset.photo]) { e.preventDefault(); var id = p.dataset.photo; fresh().catch(console.error).then(function () { if (urls[id]) open(id); }); }
  });
  $('phFile').onchange = function () { var l = [...this.files]; this.value = ''; if (l.length) take(l); };
  $('big').addEventListener('click', function (e) { if (e.target === this || e.target.closest('[data-close]')) this.close(); });
  // 照片讀不到時，打版功能照常使用
  DB.ready.then(load).then(refresh).catch(function (e) { console.error(e); });
  return api;
})();
