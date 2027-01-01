// 我的版型：把「素材收藏」裡的版型截圖，做成可以打版的版型，附縮圖，確認存好後才刪掉素材。
// 一個版型是 app_settings 的一列（key 是 pattern: 開頭），原圖和縮圖在不公開的 game-images 裡的 patterns 資料夾。
// 網站本身不會看圖：這裡把截圖合成一個 PDF，使用者連同說明傳給 AI，再把 AI 的回覆貼回來。
// 版型＝現有的公式（pat.t）＋選項（pat.p）。數字以 REF 的身形為準，套用時依穿的人換算。
// 截圖多半是別人的作品，不可放進程式庫，也不可把圖片空間改成公開。
window.Mine = (function () {
  'use strict';
  var TABLE = 'app_settings', PRE = 'pattern:', BUCKET = 'game-images', DIR = 'patterns/', FORMAT = 'design-db-pattern', USE = '道具服', MAX = 20;
  var ID = /^[A-Za-z0-9-]{1,60}$/;
  var box = function () { return DB.client.storage.from(BUCKET); };
  var tab = function () { return DB.client.from(TABLE); };
  var must = function (r) { if (r.error) throw r.error; return r.data; };
  var str = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var rnd = function () { return Math.random().toString(36).slice(2, 10); };

  // ── 雲端 ──
  function clean(id, v) {
    v = v || {}; var o = {}, t = v.pat && /^[a-z0-9]{1,20}$/.test(v.pat.t) ? v.pat.t : '';
    if (t) Object.keys(v.pat.p || {}).slice(0, 30).forEach(function (k) { var x = v.pat.p[k]; if (/^[a-zA-Z]{1,12}$/.test(k) && (typeof x === 'string' || Number.isFinite(x))) o[k] = typeof x === 'string' ? x.slice(0, 20) : x; });
    var list = function (l, n) { return arr(l).map(function (s) { return str(s, 300); }).filter(Boolean).slice(0, n); };
    return { id: id, title: str(v.title, 60), desc: str(v.desc, 500), read: str(v.read, 2000), guess: str(v.guess, 2000), pieces: list(v.pieces, 40), steps: list(v.steps, 30), pat: t ? { t: t, p: o } : null,
      url: /^https?:\/\//i.test(v.url || '') ? str(v.url, 2000) : '', note: str(v.note, 5000), tags: list(v.tags, 30), src: str(v.src, 80), img: str(v.img, 1e8), thumb: str(v.thumb, 1e8), at: Number(v.at) || 0 };
  }
  async function all() {
    var out = [];
    for (var n = 0; ; n += 1000) {
      var d = must(await tab().select('key,value').like('key', PRE + '%').order('key').range(n, n + 999));
      out = out.concat(d); if (d.length < 1000) break;
    }
    return out.filter(function (r) { return r.key.startsWith(PRE); }).map(function (r) { return clean(r.key.slice(PRE.length), r.value); }).sort(function (a, b) { return b.at - a.at; });
  }
  async function write(m) { var v = Object.assign({}, m); delete v.id; must(await tab().upsert({ key: PRE + m.id, value: v })); }
  async function put(blob, id) { var p = DIR + id + '-' + rnd() + '.jpg'; must(await box().upload(p, blob, { contentType: 'image/jpeg' })); return p; }
  async function get(p) { return must(await box().download(p)); }
  function wipe(l) { l = l.filter(Boolean); if (l.length) box().remove(l).then(function (r) { if (r.error) console.error(r.error); }); }

  var L = [], urls = {}, api = { all: all, write: write, put: put, get: get, wipe: wipe, clean: clean, list: function () { return L; }, find: function (id) { return L.find(function (m) { return m.id === id; }); } };
  var $ = function (i) { return document.getElementById(i); };
  if (!$('mineL')) return api; // 設定與備份頁只用上面的雲端功能

  // ── 版型換算 ──
  var SKIP = ['wig', 'sword', 'zori', 'mascot', 'headgear', 'barrel', 'mitten', 'footcover', 'tail'];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var bases = function () { return T_.filter(function (t) { return !t.plush && !SKIP.includes(t.id); }); };
  var base = function (id) { return bases().find(function (t) { return t.id === id; }); };
  var ref = function () { return body0('woman', 38, 165); };
  function body0(g, k, h) { return sizeFrom(g, k, h).m; }
  // 長度類的選項（預設值是公式）依身形等比換算；鬆份、倍數這類固定值照用
  api.params = function (m, M) {
    var t = m.pat && get_(m.pat.t), o = {}, R = ref(); if (!t) return o;
    t.params.forEach(function (q) {
      var v = m.pat.p[q.k]; if (v == null) return;
      if (q.opts) { var x = q.opts.find(function (a) { return String(a[0]) === String(v); }); if (x) o[q.k] = x[0]; return; }
      v = Number(v); if (!Number.isFinite(v)) return;
      if (typeof q.def === 'function') { var a = q.def(R), b = q.def(M); if (a > 0 && b > 0) v *= b / a; }
      v = Math.max(q.min, Math.min(q.max, v)); o[q.k] = +(q.min + Math.round((v - q.min) / q.step) * q.step).toFixed(2);
    });
    return o;
  };
  function get_(id) { return T_.find(function (t) { return t.id === id; }); }
  function works(m) { // 成人和孩童都算得出紙樣，才讓它打版
    try { return [ref(), body0('kid', 110)].every(function (M) { var r = make(m.pat.t, M, api.params(m, M), 1); return r.pieces.length && r.pieces.every(function (q) { return Number.isFinite(q.bb.w) && Number.isFinite(q.bb.h); }); }); }
    catch (e) { console.error(e); return false; }
  }
  function sketch(m) {
    try {
      var M = ref(), r = make(m.pat.t, M, api.params(m, M), 1), C = ['#ffd97a', '#ff9f8a', '#9fd0ff', '#ffffff', '#f7b8d4', '#b8e0d0'];
      var n = nest(r.pieces, Math.max(Math.max.apply(null, r.pieces.map(function (q) { return q.bb.w; })), Math.sqrt(r.pieces.reduce(function (s, q) { return s + q.bb.w * q.bb.h; }, 0) * 1.4)));
      return '<svg viewBox="0 0 ' + n.W + ' ' + n.H + '" aria-hidden="true">' + n.items.map(function (x, i) { return '<path d="' + pd(x.q.cutp, x.x, x.y, 1) + '" fill="' + C[i % 6] + '"/>'; }).join('') + '</svg>';
    } catch (e) { console.error(e); return ''; }
  }

  // ── 畫面：版型庫、打版頁 ──
  var signedAt = 0, timer;
  async function sign(paths) {
    for (var i = 0; i < paths.length; i += 200) must(await box().createSignedUrls(paths.slice(i, i + 200), 21600)).forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; });
  }
  async function load() {
    var l = await all();
    try { await sign(l.flatMap(function (m) { return [m.img, m.thumb]; }).filter(Boolean)); } catch (e) { console.error(e); } // 圖片讀不到時，版型照樣能用
    L = l; signedAt = Date.now(); api.drawLib(); if (window._app) window._app.mineReady();
  }
  api.src = function (m) { return urls[m.thumb] || urls[m.img] || ''; };
  api.drawLib = function () {
    var q = $('q').value.trim(), l = L.filter(function (m) { return !q || (m.title + m.desc + m.tags.join(' ') + m.note).includes(q); });
    $('mineL').innerHTML = l.map(function (m) {
      var t = m.pat && get_(m.pat.t), s = api.src(m);
      return '<article><button class="pic" data-see="' + esc(m.id) + '" aria-label="看「' + esc(m.title) + '」的原圖和說明">' + (s ? '<img loading="lazy" src="' + esc(s) + '" alt="">' : '') + (t ? sketch(m) : '') + '</button><h3>' + esc(m.title) + '</h3><p>' + esc(m.desc) + '</p><small>'
        + (t ? '用「' + esc(t.name) + '」的公式' : '還沒有合適的公式，先存成參考') + '</small><div class="acts">' + (t ? '<button class="go" data-use="' + esc(m.id) + '">用這個打版</button>' : '') + '<button data-see="' + esc(m.id) + '">原圖和說明</button></div></article>';
    }).join('') || '<p class="tip">' + (L.length ? '「我的版型」裡沒有找到。' : '還是空的。到「截圖做版型」把收藏的截圖變成版型。') + '</p>';
  };
  // 打版頁 3D 圖上的縮圖，點一下看原圖
  api.badge = function (m) {
    var b = $('tryon'), s = m && api.src(m); if (!s) { if (b.dataset.see) { delete b.dataset.see; b.hidden = !b.dataset.photo || !Photos.has(b.dataset.photo); } return; }
    if (b.dataset.see === m.id && !b.dataset.photo && !b.hidden) return;
    delete b.dataset.photo; b.dataset.see = m.id; b.hidden = false; var i = new Image(); i.src = s; i.alt = m.title; b.replaceChildren(i);
  };
  function see(m) {
    var row = function (h, v) { return v ? '<dt>' + h + '</dt><dd>' + esc(v) + '</dd>' : ''; }, t = m.pat && get_(m.pat.t);
    $('mineT').textContent = m.title;
    $('mineB').innerHTML = (urls[m.img] ? '<a href="' + esc(urls[m.img]) + '" target="_blank" rel="noopener"><img src="' + esc(urls[m.img]) + '" alt="原圖"></a>' : '') + '<div><dl>' + row('說明', m.desc) + row('打版公式', t ? t.name : '') + row('圖上看到的數字', m.read) + row('推算、看不清', m.guess) + row('版片', m.pieces.join('、')) + row('筆記', m.note) + row('標籤', m.tags.join('、')) + '</dl>'
      + (m.steps.length ? '<h4>做法</h4><ol>' + m.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') + (m.url ? '<p><a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">打開原本的連結</a></p>' : '') + '</div>';
    $('mineX').dataset.id = m.id; $('mineX').dataset.sure = ''; $('mineX').textContent = '刪除這個版型'; $('mineD').showModal(); $('mineD').scrollTop = 0;
  }

  // ── 截圖做版型 ──
  var mats = null, on = new Set(), plan = null, busy = false;
  var say = function (i, t) { $(i).textContent = t || ''; };
  // 一張圖的代號：素材編號/第幾張
  var shots = function () { return (mats || []).flatMap(function (m) { return m.images.map(function (p, i) { return { m: m, path: p, from: m.id + '/' + i }; }); }); };
  var made = function (from) { return L.some(function (x) { return x.src === from; }); };
  async function loadMats() {
    $('shL').innerHTML = '<p class="tip">讀取中…</p>';
    mats = (await Materials.all()).filter(function (m) { return m.images.length && m.uses.includes(USE) && !m.used.some(function (u) { return u.db === USE; }); });
    try { await sign(shots().map(function (s) { return s.path; })); } catch (e) { console.error(e); }
    on = new Set(shots().filter(function (s) { return s.m.kind === '圖片' && !made(s.from); }).slice(0, MAX).map(function (s) { return s.from; })); drawShots();
  }
  function drawShots() {
    var l = shots();
    $('shL').innerHTML = l.map(function (s, i) { return '<label><input type="checkbox" data-from="' + esc(s.from) + '"' + (on.has(s.from) ? ' checked' : '') + '><img loading="lazy" src="' + esc(urls[s.path] || '') + '" alt="第 ' + (i + 1) + ' 張' + esc(s.m.title ? '：' + s.m.title : '') + '">' + (made(s.from) ? '<small>已經做過版型</small>' : '') + '</label>'; }).join('')
      || '<p class="tip">素材收藏裡沒有用途是「道具服」的圖片。</p>';
    count();
  }
  function count() { $('shN').textContent = shots().length ? '已選 ' + on.size + ' 張，一次最多 ' + MAX + ' 張' : ''; $('shPdf').disabled = $('shAsk').disabled = !on.size; }
  var picked = function () { return shots().filter(function (s) { return on.has(s.from); }); };
  function dataUrl(b) { return new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.onerror = no; f.readAsDataURL(b); }); }
  async function pdf() {
    var l = picked(), doc = null; if (!l.length) return; $('shPdf').disabled = true;
    try {
      for (var i = 0; i < l.length; i++) {
        say('shM', '整理第 ' + (i + 1) + ' 張…');
        var b = await get(l[i].path), m = await createImageBitmap(b), w = 800, h = w * m.height / m.width, size = [w, h + 50]; m.close();
        if (doc) doc.addPage(size, size[1] > w ? 'p' : 'l'); else doc = new window.jspdf.jsPDF({ unit: 'pt', format: size, orientation: size[1] > w ? 'p' : 'l' });
        doc.setFontSize(28); doc.text('PAGE ' + (i + 1), 16, 34); doc.addImage(await dataUrl(b), 'JPEG', 0, 50, w, h);
      }
      say('shM', await window._app.save('版型截圖_給AI分析.pdf', doc.output('blob')) ? '已下載，共 ' + l.length + ' 頁。接著按「複製說明」。' : '沒有下載成功，請再試一次。');
    } catch (e) { console.error(e); say('shM', '圖片沒有讀完整，請確認網路後再按一次。'); }
    count();
  }
  function ask() {
    var R = ref(), l = picked();
    return ['附上的 PDF 每一頁是一張衣服版型的截圖。請一頁一頁看，把每個版型整理成下面的格式，讓我貼回網站。只回覆一段 JSON，不要加其他說明。', '要求：',
      '1. 每個版型選一個最接近的「公式」填 pat.t，再依圖調整 pat.p。沒有合適的公式，pat 填 null，不要硬套。',
      '2. 數字選項一律換成公分（1 吋＝2.54 公分），以身高 165 公分、歐碼 38 的成人女性為準，網站會自動換算成別的身材。注意圖上標的是整圈、半圈還是四分之一。只填圖上看得到、或照片上明顯和預設不同的選項，其他不要填。',
      '3. read 只寫圖上真的看得清楚的數字；看不清或推算的寫在 guess。不可編造。',
      '4. 名稱、說明和做法用台灣繁體中文、白話。名稱要能分辨款式，例如「雙排釦 V 領背心」。不要寫入任何人的姓名或聯絡方式。',
      '5. crop 是縮圖範圍 [左, 上, 寬, 高]，用 0 到 1 的比例，留下衣服照片和打版圖，裁掉手機的按鈕和黑邊。',
      '6. 一頁有好幾個看得清楚的版型，就分成好幾筆，from 相同。和別頁重複、不是版型、或太小看不清的，放進 skip 並寫原因。每一頁都要出現在 patterns 或 skip。',
      '格式：' + JSON.stringify({ format: FORMAT, version: 1, patterns: [{ from: '該頁的代號', title: '', desc: '一句話說明款式和重點', read: '', guess: '', pieces: ['前片 2 片'], steps: ['步驟'], crop: [0, 0, 1, 1], pat: { t: '公式代號', p: { len: 100 } } }], skip: [{ from: '該頁的代號', why: '原因' }] }),
      '每一頁的代號：' + l.map(function (s, i) { return '第 ' + (i + 1) + ' 頁＝' + s.from; }).join('，'), '公式（括號內是選項、可填範圍和預設值）：'
    ].concat(bases().map(function (t) { var D = defs(t.id, R); return t.id + ' ' + t.name + '：' + t.desc + '（' + t.params.map(function (q) { return q.k + ' ' + q.label + ' ' + (q.opts ? q.opts.map(function (o) { return o[0] + '=' + o[1]; }).join('／') : q.min + '～' + q.max) + ' 預設 ' + D[q.k]; }).join('；') + '）'; })).join('\n');
  }

  // 看 AI 的回覆：每張圖列出會做成什麼，讓使用者確認
  function parse(text) {
    var m = text.match(/\{[\s\S]*\}/), f; try { f = JSON.parse(m ? m[0] : text); } catch (e) { throw new Error('看不懂這段回覆。請把 AI 給的整段內容，從 { 到 } 都貼上。'); }
    if (!f || f.format !== FORMAT || !Array.isArray(f.patterns)) throw new Error('這不是版型的分析結果，請確認貼上的是這次的回覆。');
    var S = new Map(shots().map(function (s) { return [s.from, s]; })), lost = 0, P = new Map();
    var at = function (from) { var s = S.get(String(from)); if (!s) { lost++; return null; } if (!P.has(s.from)) P.set(s.from, { s: s, items: [], why: '', drop: false }); return P.get(s.from); };
    f.patterns.forEach(function (x) {
      var g = x && at(x.from); if (!g) return;
      var v = clean('p-' + Date.now().toString(36) + rnd().slice(0, 5), x), note = '';
      if (v.pat && !base(v.pat.t)) v.pat = null;
      if (v.pat && !works(v)) { v.pat.p = {}; note = '圖上的數字套進公式算不出紙樣，已改用公式的預設值。'; }
      v.title = v.title.trim() || '沒有名稱的版型';
      var c = arr(x.crop).map(Number), ok = c.length === 4 && c.every(function (n) { return n >= 0 && n <= 1; }) && c[2] >= .1 && c[3] >= .1 && c[0] + c[2] <= 1.02 && c[1] + c[3] <= 1.02;
      g.items.push({ v: v, crop: ok ? c : null, whole: !ok, on: true, note: note });
    });
    arr(f.skip).forEach(function (x) { var g = x && at(x.from); if (g && !g.items.length) g.why = str(x.why, 300) || 'AI 沒有說明原因'; });
    picked().forEach(function (s) { if (!P.has(s.from)) P.set(s.from, { s: s, items: [], why: 'AI 沒有回覆這一張', drop: false }); });
    if (!P.size) throw new Error('回覆裡的代號和素材對不上，可能素材已經刪除，或貼到上一次的回覆。');
    return { groups: [...P.values()], lost: lost };
  }
  async function bitmap(g) { return g.bm || (g.bm = await createImageBitmap(g.blob || (g.blob = await get(g.s.path)))); }
  async function thumb(g, it) {
    var b = await bitmap(g), c = it.whole || !it.crop ? [0, 0, 1, 1] : it.crop, x = c[0] * b.width, y = c[1] * b.height, w = Math.min(b.width - x, c[2] * b.width), h = Math.min(b.height - y, c[3] * b.height), k = Math.min(1, 480 / Math.max(w, h)), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k)); var d = cv.getContext('2d'); d.fillStyle = '#fff'; d.fillRect(0, 0, cv.width, cv.height); d.drawImage(b, x, y, w, h, 0, 0, cv.width, cv.height);
    return new Promise(function (ok, no) { cv.toBlob(function (r) { r ? ok(r) : no(new Error('縮圖轉檔失敗')); }, 'image/jpeg', .88); });
  }
  async function preview(g, it) { it.blob = await thumb(g, it); if (it.src) URL.revokeObjectURL(it.src); it.src = URL.createObjectURL(it.blob); }
  function drop() { if (plan) plan.groups.forEach(function (g) { if (g.bm) g.bm.close(); g.items.forEach(function (i) { if (i.src) URL.revokeObjectURL(i.src); }); }); plan = null; $('shR').hidden = true; $('shG').innerHTML = ''; }
  async function read(text) {
    if (busy || !mats) return; drop(); say('shE', '整理縮圖…');
    var p; try { p = parse(text); } catch (e) { return say('shE', e.message); }
    busy = true;
    for (var g of p.groups) for (var it of g.items) { try { await preview(g, it); } catch (e) { console.error(e); it.on = false; it.bad = true; it.note = '這張圖讀不到，沒有辦法做縮圖。'; } }
    busy = false; plan = p; $('shR').hidden = false; drawPlan();
    say('shE', p.lost ? '有 ' + p.lost + ' 筆的代號對不上素材，已略過。' : ''); $('shR').scrollIntoView({ block: 'start' });
  }
  function drawPlan() {
    $('shG').innerHTML = plan.groups.map(function (g, a) {
      return g.items.map(function (it, b) {
        var k = a + '.' + b, v = it.v;
        return '<article><div class="th"><img src="' + esc(it.src || '') + '" alt="縮圖">' + (it.crop ? '<button data-whole="' + k + '">' + (it.whole ? '改用裁切的縮圖' : '縮圖改用整張圖') + '</button>' : '') + '</div><div><label class="ck"><input type="checkbox" data-on="' + k + '"' + (it.on ? ' checked' : '') + (it.bad ? ' disabled' : '') + '> 做成版型</label>'
          + '<label>名稱<input data-title="' + k + '" maxlength="60" value="' + esc(v.title) + '"></label><label>打版公式<select data-base="' + k + '"><option value="">沒有合適的，先存成參考</option>' + bases().map(function (t) { return '<option value="' + t.id + '"' + (v.pat && v.pat.t === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label>'
          + '<p>' + esc(v.desc) + '</p>' + (v.read ? '<p class="tip">圖上數字：' + esc(v.read) + '</p>' : '') + (v.guess ? '<p class="tip">推算或看不清：' + esc(v.guess) + '</p>' : '') + (it.note ? '<p class="warn">' + esc(it.note) + '</p>' : '') + '</div></article>';
      }).join('') || '<article><div class="th"><img src="' + esc(urls[g.s.path] || '') + '" alt="截圖"></div><div><p><b>這張不做版型</b></p><p>' + esc(g.why) + '</p><label class="ck"><input type="checkbox" data-drop="' + a + '"' + (g.drop ? ' checked' : '') + '> 這張也從素材收藏刪除</label></div></article>';
    }).join(''); tally();
  }
  var item = function (k) { k = k.split('.'); return [plan.groups[k[0]], plan.groups[k[0]].items[k[1]]]; };
  function tally() {
    var n = plan.groups.reduce(function (s, g) { return s + g.items.filter(function (i) { return i.on; }).length; }, 0), d = plan.groups.some(function (g) { return g.drop; });
    $('shGo').disabled = !n && !d; $('shGo').textContent = n ? '建立 ' + n + ' 個版型' + ($('shDel').checked ? '，並刪除素材' : '') : d ? '刪除勾選的素材' : '還沒有勾選';
  }
  // 存好後重新讀一次雲端，紀錄和兩張圖都完整才算成功
  async function verify(v, full, small) {
    var r = must(await tab().select('key,value').eq('key', PRE + v.id)), x = r.length && clean(v.id, r[0].value);
    if (!x || x.img !== v.img || x.thumb !== v.thumb || x.title !== v.title) throw new Error('版型沒有存完整');
    var a = await get(v.img), b = await get(v.thumb);
    if (a.size !== full.size || b.size !== small.size) throw new Error('圖片沒有存完整');
  }
  async function build(g, it) {
    var v = it.v, m = g.s.m, up = [];
    // 上次做到一半中斷時，同一張圖、同名稱的版型不再重做
    if (L.some(function (x) { return x.src === g.s.from && x.title === v.title; })) return;
    try {
      v.src = g.s.from; v.url = clean('', m).url; v.note = m.note; v.tags = m.tags; v.at = Date.now();
      up.push(v.img = await put(g.blob, v.id)); up.push(v.thumb = await put(it.blob, v.id));
      await write(v); await verify(v, g.blob, it.blob); L.unshift(v);
    } catch (e) { await tab().delete().eq('key', PRE + v.id); wipe(up); throw e; }
  }
  async function go() {
    if (busy || !plan) return; busy = true; $('shGo').disabled = true; $('shGo').textContent = '處理中…';
    var n = 0, bad = 0, gone = 0, kept = 0, stuck = 0, del = $('shDel').checked, done = new Set();
    for (var g of plan.groups) {
      var ok = g.items.some(function (i) { return i.on; }) ? del : g.drop;
      for (var it of g.items) if (it.on) { say('shE', '建立第 ' + (n + bad + 1) + ' 個版型…'); try { await build(g, it); n++; } catch (e) { console.error(e); bad++; ok = false; } }
      if (ok) done.add(g.s.from);
    }
    // 只刪「每一張圖都處理好」的素材；刪之前再讀一次，期間改過的就留著
    if (done.size) try {
      say('shE', '整理素材…'); var now = await Materials.all();
      for (var id of new Set([...done].map(function (f) { return f.split('/')[0]; }))) {
        var old = mats.find(function (m) { return m.id === id; }), m = now.find(function (x) { return x.id === id; }); if (!m) continue;
        if (String(m.images) !== String(old.images) || !m.images.every(function (p, i) { return done.has(id + '/' + i); })) { kept++; continue; }
        try {
          if (m.uses.some(function (u) { return u !== USE; })) { m.used.push({ db: USE, id: '', name: '我的版型', kind: '版型', at: Date.now() }); await Materials.write(m); kept++; }
          else { await Materials.removeAll([m]); gone++; }
        } catch (e) { console.error(e); stuck++; }
      }
    } catch (e) { console.error(e); stuck = done.size; }
    drop(); $('shT').value = ''; busy = false;
    var msg = (n ? '做好 ' + n + ' 個版型，在「版型庫」最上面。' : '') + (gone ? '已從素材收藏刪除 ' + gone + ' 筆。' : '') + (kept ? kept + ' 筆素材還有其他用途或其他圖片，先留著。' : '') + (bad ? bad + ' 個沒有存成功，那幾張截圖還在素材收藏，請再做一次。' : '') + (stuck ? stuck + ' 筆素材沒有刪成功，可以到素材收藏手動刪除。' : '');
    await load().catch(console.error); await loadMats().catch(console.error); say('shE', msg);
  }

  // ── 按鈕 ──
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-see],[data-use]'); if (!b) return;
    var m = api.find(b.dataset.see || b.dataset.use); if (!m) return;
    if (b.dataset.use) window._app.useMine(m.id); else see(m);
  });
  $('mineD').addEventListener('click', function (e) { if (e.target === this || e.target.closest('[data-close]')) this.close(); });
  $('mineX').onclick = async function () {
    if (!this.dataset.sure) { this.dataset.sure = '1'; this.textContent = '確定刪除，不能復原'; return; }
    var m = api.find(this.dataset.id); try { must(await tab().delete().eq('key', PRE + m.id)); wipe([m.img, m.thumb]); L = L.filter(function (x) { return x !== m; }); $('mineD').close(); api.drawLib(); window._app.mineReady(); } catch (e) { console.error(e); this.textContent = '沒有刪成功，請再按一次'; }
  };
  $('shL').addEventListener('change', function (e) { var f = e.target.dataset.from; if (!f) return; if (e.target.checked && on.size >= MAX) { e.target.checked = false; say('shM', '一次最多 ' + MAX + ' 張，其他的下一次再做。'); return; } e.target.checked ? on.add(f) : on.delete(f); count(); });
  $('shNone').onclick = function () { on = on.size ? new Set() : new Set(shots().filter(function (s) { return !made(s.from); }).slice(0, MAX).map(function (s) { return s.from; })); drawShots(); };
  $('shPdf').onclick = pdf;
  $('shAsk').onclick = async function () { var t = ask(); try { await navigator.clipboard.writeText(t); say('shM', '已複製。到 Claude 開新對話，貼上說明、附上剛下載的 PDF，再送出。'); } catch (e) { $('shT').value = t; $('shT').select(); say('shM', '瀏覽器沒有允許自動複製，說明放在下面的格子裡，請全選後複製。'); } };
  $('shRead').onclick = function () { if (!$('shT').value.trim()) return say('shE', '請先貼上 AI 的回覆。'); read($('shT').value); };
  $('shG').addEventListener('click', async function (e) { var b = e.target.closest('[data-whole]'); if (!b || busy) return; var x = item(b.dataset.whole); x[1].whole = !x[1].whole; try { await preview(x[0], x[1]); } catch (y) { console.error(y); } drawPlan(); });
  $('shG').addEventListener('change', function (e) {
    var d = e.target.dataset, x;
    if (d.on) item(d.on)[1].on = e.target.checked; else if (d.drop) plan.groups[d.drop].drop = e.target.checked; else if (d.title) item(d.title)[1].v.title = e.target.value.trim() || '沒有名稱的版型';
    // 換公式時，原本的選項不適用，改用新公式的預設值
    else if (d.base) { x = item(d.base)[1].v; x.pat = e.target.value ? { t: e.target.value, p: {} } : null; }
    tally();
  });
  $('shDel').onchange = function () { if (plan) tally(); };
  $('shGo').onclick = go;
  api.openShots = function () { if (!mats) DB.ready.then(loadMats).catch(function (e) { console.error(e); mats = null; $('shL').innerHTML = '<p class="tip">讀不到素材，請重新整理。</p>'; }); };
  document.addEventListener('visibilitychange', function () { if (!document.hidden && signedAt && Date.now() - signedAt > 5 * 3600e3 && !busy && !plan) load().catch(console.error); });
  DB.ready.then(load).catch(function (e) { console.error(e); $('mineL').innerHTML = '<p class="tip">讀不到「我的版型」，請重新整理。</p>'; });
  return api;
})();
