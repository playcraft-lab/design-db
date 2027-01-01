// cosplay 製作：把漫畫圖、cosplay 照片拆成衣服、假髮、鞋子、道具的製作單。
// 一份製作單是 app_settings 的一列（key 是 cosplay: 開頭），圖片存在不公開的 game-images 裡的 cosplay 資料夾。
// 網站本身不會看圖。分析由使用者把圖傳給 AI 完成，AI 給一個 .json 檔，再從這裡匯入。
// 角色圖和照片多半是別人的作品，不可放進程式庫，也不可把圖片空間改成公開。
window.Cosplay = (function () {
  'use strict';
  var TABLE = 'app_settings', PRE = 'cosplay:', BUCKET = 'game-images', DIR = 'cosplay/', MAX = 12, FORMAT = 'design-db-cosplay';
  var KINDS = ['衣服', '假髮', '鞋襪', '道具', '飾品'], ID = /^[A-Za-z0-9-]{1,60}$/, JPG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  var box = function () { return DB.client.storage.from(BUCKET); };
  var tab = function () { return DB.client.from(TABLE); };
  var must = function (r) { if (r.error) throw r.error; return r.data; };
  var str = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var uid = function (p) { return p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  // ── 雲端 ──
  // 不管從雲端、備份檔或 AI 給的檔案來，都整理成同一種格式
  function clean(id, v) {
    v = v || {};
    return { id: id, title: str(v.title, 100), g: ['kid', 'woman', 'man'].includes(v.g) ? v.g : 'kid', k: Number(v.k) || 110, note: str(v.note, 5000), images: arr(v.images).map(String).slice(0, MAX), at: Number(v.at) || 0,
      parts: arr(v.parts).slice(0, 60).map(function (p, i) {
        p = p || {}; var o = {}, t = p.pat && /^[a-z0-9]{1,20}$/.test(p.pat.t) ? p.pat.t : '';
        if (t) Object.keys(p.pat.p || {}).slice(0, 30).forEach(function (k) { var x = p.pat.p[k]; if (/^[a-zA-Z]{1,12}$/.test(k) && ['string', 'number'].includes(typeof x)) o[k] = typeof x === 'string' ? x.slice(0, 20) : x; });
        return { id: ID.test(p.id || '') ? p.id : 'p' + i, kind: KINDS.includes(p.kind) ? p.kind : '道具', name: str(p.name, 60), see: str(p.see, 1000), guess: str(p.guess, 1000), mat: str(p.mat, 1000),
          steps: arr(p.steps).map(function (s) { return str(s, 500); }).filter(Boolean).slice(0, 30), safe: str(p.safe, 1000), pat: t ? { t: t, p: o } : null, done: !!p.done };
      }) };
  }
  async function all() {
    var out = [];
    for (var n = 0; ; n += 1000) {
      var d = must(await tab().select('key,value').like('key', PRE + '%').order('key').range(n, n + 999));
      out = out.concat(d); if (d.length < 1000) break;
    }
    return out.filter(function (r) { return r.key.startsWith(PRE); }).map(function (r) { return clean(r.key.slice(PRE.length), r.value); }).sort(function (a, b) { return b.at - a.at; });
  }
  async function write(c) { var v = Object.assign({}, c); delete v.id; must(await tab().upsert({ key: PRE + c.id, value: v })); }
  async function put(blob, id) {
    var p = DIR + id + '-' + Math.random().toString(36).slice(2, 10) + '.jpg';
    must(await box().upload(p, blob, { contentType: 'image/jpeg' })); return p;
  }
  async function get(p) { return must(await box().download(p)); }
  function wipe(l) { if (l.length) box().remove(l).then(function (r) { if (r.error) console.error(r.error); }); }

  // 圖片路徑 → 有時效的網址，打版頁顯示角色原圖時用
  async function links(paths) {
    var o = {};
    for (var i = 0; i < paths.length; i += 200) must(await box().createSignedUrls(paths.slice(i, i + 200), 21600)).forEach(function (x) { if (x.signedUrl) o[x.path] = x.signedUrl; });
    return o;
  }

  var api = { KINDS: KINDS, links: links, all: all, write: write, put: put, get: get, wipe: wipe, clean: clean };
  var $ = function (i) { return document.getElementById(i); };
  if (!$('looks')) return api; // 設定與備份頁只用上面的雲端功能

  // ── 常用做法：自己加部件時的起點。只放通用做法，不放任何角色的內容 ──
  var PRE_PARTS = [
    ['外套、羽織', '衣服', 'haori', '不太透光、有垂墜感的布（棉麻、聚酯緞面）'], ['制服上衣', '衣服', 'uniform', '斜紋布或西裝布、釦子、薄硬襯'],
    ['百褶裙', '衣服', 'pleat', '含聚酯的斜紋布，褶子才燙得住；腰頭用的硬襯、拉鍊'], ['褲子', '衣服', 'pants', '斜紋布、2.5 cm 鬆緊帶'], ['斗篷', '衣服', 'cape', '有垂墜感的布、按釦'],
    ['假髮', '假髮', 'wig', '耐熱纖維假髮一頂，或彈性布加搖粒絨；髮網、小髮夾'], ['襪子、襪套', '鞋襪', 'legwear', '有彈性的針織布、鬆緊帶'], ['靴套', '鞋襪', 'legwear', '彈性皮革布、合腳的舊鞋', { kind: 'boot' }],
    ['草履、涼鞋', '鞋襪', 'zori', '現成平底涼鞋、薄泡棉、止滑片'], ['刀劍、法杖', '道具', 'sword', '5 mm 泡棉、細塑膠管、強力膠、打底膠、水性漆'],
    ['腰帶', '飾品', '', '織帶或人造皮、硬襯、魔鬼氈', null, ['量腰圍（穿著外衣量），長度加 12 cm 重疊。', '布條寬度裁成完成寬的兩倍加縫份，中間夾硬襯。', '對摺車好翻面，後面用魔鬼氈固定，正面的扣環只做裝飾。']],
    ['其他', '道具', '', '']
  ];

  // ── 畫面 ──
  var L = [], urls = {}, signedAt = 0, cur = null, part = null, pending = null, timer, mats = null;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var pattern = function (t) { return T_.find(function (x) { return x.id === t; }); };
  var sizeText = function (c) { return c.g === 'kid' ? '孩童 ' + c.k + ' 公分' : SIZES[c.g].label + ' ' + c.k + ' 號'; };
  var find = function (id) { return L.find(function (x) { return x.id === id; }); };
  function toast(t) { clearTimeout(timer); (document.querySelector('dialog[open]') || document.body).append($('toast')); $('toast').textContent = t; $('toast').hidden = false; timer = setTimeout(function () { $('toast').hidden = true; }, 4500); }

  async function sign(paths) {
    Object.assign(urls, await links(paths));
  }
  async function load() {
    var l = await all();
    try { await sign(l.flatMap(function (c) { return c.images; })); } catch (e) { console.error(e); } // 圖片讀不到時，製作單照樣能用
    L = l; signedAt = Date.now(); route();
  }
  // 改之前先讀最新的一份，手機和電腦同時開著也不會互相蓋掉
  async function change(id, fn) {
    var r = must(await tab().select('key,value').eq('key', PRE + id)); r = r.find(function (x) { return x.key === PRE + id; });
    if (!r) throw new Error('gone');
    var c = clean(id, r.value); fn(c); c = clean(id, c); await write(c);
    var i = L.findIndex(function (x) { return x.id === id; }); if (i >= 0) L[i] = c;
    if (cur && cur.id === id) { cur = c; drawOne(); }
    return c;
  }
  function fail(e) { console.error(e); toast(e && e.message === 'gone' ? '這份製作單已經被刪除，請重新整理' : '沒有存成功，請確認網路後再試一次'); }

  function route() {
    var m = location.hash.match(/^#c=([A-Za-z0-9-]+)$/); cur = m && find(m[1]) || null;
    $('home').hidden = !!cur; $('one').hidden = !cur; cur ? drawOne() : drawList();
  }
  function go(id) { var h = id ? '#c=' + id : ''; if (h) location.hash = h; else history.pushState(null, '', location.pathname); route(); scrollTo(0, 0); }
  function drawList() {
    $('looks').innerHTML = L.map(function (c) {
      var n = c.parts.filter(function (p) { return p.done; }).length, u = urls[c.images[0]];
      return '<button class="look" data-id="' + esc(c.id) + '">' + (u ? '<img loading="lazy" src="' + esc(u) + '" alt="">' : '<span class="blank">還沒有圖片</span>') + '<strong>' + esc(c.title || '沒有名稱') + '</strong><small>' + esc(sizeText(c)) + '，' + (c.parts.length ? '做好 ' + n + '／' + c.parts.length : '還沒有部件') + '</small></button>';
    }).join('') || '<p class="mut">這裡還是空的。匯入分析檔，或按「自己新增造型」。</p>';
  }

  // 依穿的人的尺寸，算出紙樣大概要多少布
  function calc(c, p) {
    var t = p.pat && pattern(p.pat.t); if (!t) return '';
    try { var r = make(p.pat.t, sizeFrom(c.g, c.k).m, p.pat.p, 1), foam = r.pieces.filter(function (q) { return q.mat === '泡棉'; }).reduce(function (s, q) { return s + Math.abs(area(q.cutp)) * q.cut; }, 0);
      return t.name + '，' + r.pieces.length + ' 種版片，共裁 ' + r.pieces.reduce(function (s, q) { return s + q.cut; }, 0) + ' 片'
        + (r.fabric > 5 ? '。幅寬 150 公分的布約 ' + Math.max(.3, Math.ceil(r.fabric / 10) / 10) + ' 公尺（粗估）' : '') + (foam ? '。泡棉約 ' + Math.ceil(foam * 1.3 / 900) + ' 片（30 × 30 公分，粗估）' : ''); }
    catch (e) { console.error(e); return t.name; }
  }
  var toPattern = function (c, p) { return '道具服打版資料庫.html#open=' + encodeURIComponent(JSON.stringify({ t: p.pat.t, g: c.g, k: c.k, p: p.pat.p, c: c.id, i: p.id })); };
  function drawOne() {
    var c = cur, open = new Set([...document.querySelectorAll('#parts details[open]')].map(function (d) { return d.dataset.p; })), n = c.parts.filter(function (p) { return p.done; }).length;
    $('oT').textContent = c.title || '沒有名稱'; $('oNote').textContent = c.note; $('oNote').hidden = !c.note;
    $('prog').value = n; $('prog').max = Math.max(1, c.parts.length); $('progT').textContent = c.parts.length ? '做好 ' + n + '／' + c.parts.length + ' 項' : '還沒有部件';
    $('pics').innerHTML = c.images.map(function (p, i) { return '<figure><a href="' + esc(urls[p] || '#') + '" target="_blank" rel="noopener"><img src="' + esc(urls[p] || '') + '" alt="參考圖 ' + (i + 1) + '"></a><button class="plain small" data-x="' + esc(p) + '">移除</button></figure>'; }).join('');
    $('grp').innerHTML = Object.keys(SIZES).map(function (g) { return '<option value="' + g + '">' + SIZES[g].label + '</option>'; }).join(''); $('grp').value = c.g;
    $('size').innerHTML = SIZES[c.g].rows.map(function (r) { return '<option value="' + r[0] + '">' + (c.g === 'kid' ? '身高 ' + r[0] + ' 公分' : '歐碼 ' + r[0] + '（胸圍 ' + r[1] + '）') + '</option>'; }).join(''); $('size').value = c.k;
    $('parts').innerHTML = KINDS.map(function (k) {
      var l = c.parts.filter(function (p) { return p.kind === k; }); if (!l.length) return '';
      return '<h2>' + k + '</h2>' + l.map(function (p) {
        var row = function (h, v, cls) { return v ? '<dt' + (cls ? ' class="' + cls + '"' : '') + '>' + h + '</dt><dd>' + esc(v) + '</dd>' : ''; };
        return '<div class="part' + (p.done ? ' done' : '') + '"><label class="ck"><input type="checkbox" data-done="' + esc(p.id) + '"' + (p.done ? ' checked' : '') + '><span>做好了</span></label><details data-p="' + esc(p.id) + '"' + (open.has(p.id) ? ' open' : '') + '><summary>' + esc(p.name || '沒有名稱') + '</summary>'
          + '<dl>' + row('圖上看到', p.see) + row('推算、看不清', p.guess, 'guess') + row('材料', p.mat) + row('紙樣', calc(c, p)) + '</dl>'
          + (p.pat && pattern(p.pat.t) ? '<a class="btn" href="' + esc(toPattern(c, p)) + '">用這個尺寸打版</a>' : '')
          + (p.steps.length ? '<h3>做法</h3><ol>' + p.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '')
          + (p.safe ? '<p class="safe"><b>安全</b>　' + esc(p.safe) + '</p>' : '')
          + '<button class="plain small" data-edit="' + esc(p.id) + '">修改這個部件</button></details></div>';
      }).join('');
    }).join('') || '<p class="mut">還沒有部件。從下面挑一個開始，或把圖傳給 AI 分析。</p>';
    $('oDel').textContent = '刪除'; $('oDel').dataset.sure = '';
  }

  // ── 圖片 ──
  // 縮到最長 2000 點並轉成 JPG，同時去掉照片裡的拍攝地點
  async function shrink(f) {
    var m = await createImageBitmap(f), k = Math.min(1, 2000 / Math.max(m.width, m.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k));
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height); m.close();
    return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('圖片轉檔失敗')); }, 'image/jpeg', 0.9); });
  }
  async function addImages(files) {
    var id = cur.id, room = MAX - cur.images.length, fresh = [], bad = files.length > room ? '一份製作單最多 ' + MAX + ' 張圖，多的沒有放進來。' : '';
    toast('圖片處理中…');
    for (var f of files.slice(0, Math.max(0, room))) {
      var b; try { b = await shrink(f); } catch (e) { bad = '有圖片打不開，請換成 JPG 或 PNG，或改用截圖。'; continue; }
      try { fresh.push(await put(b, id)); } catch (e) { fail(e); wipe(fresh); return; }
    }
    if (fresh.length) {
      try { await sign(fresh).catch(console.error); await change(id, function (c) { c.images = c.images.concat(fresh); }); } catch (e) { wipe(fresh); return fail(e); }
    }
    toast(bad || '圖片放好了');
  }

  // ── 匯入 AI 給的分析檔 ──
  function parse(text) {
    var m = text.match(/\{[\s\S]*\}/), f; try { f = JSON.parse(m ? m[0] : text); } catch (e) { throw new Error('這不是分析檔，請確認選的是 AI 給的 .json 檔。'); }
    if (!f || f.format !== FORMAT || !Array.isArray(f.cosplay) || !f.cosplay.length) throw new Error('這不是 cosplay 分析檔。備份檔請到「設定與備份」匯入。');
    return f.cosplay.map(function (c) {
      c = c || {}; var o = clean(ID.test(c.id || '') ? c.id : uid('c'), c);
      if (!o.title || o.images.some(function (x) { return !JPG.test(x); })) throw new Error('分析檔內容不完整，沒有匯入任何資料。');
      o.at = Date.now(); return o;
    });
  }
  function toBlob(d) { var b = atob(d.split(',')[1]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: 'image/jpeg' }); }
  function take(text) {
    try { pending = parse(text); } catch (e) { return toast(e.message); }
    if (pending.some(function (c) { return find(c.id); })) { $('dup').showModal(); return; }
    bring('new');
  }
  async function bring(how) {
    var l = pending; pending = null; if ($('dup').open) $('dup').close(); if ($('pasteD').open) $('pasteD').close(); if (!l) return;
    toast('匯入中…'); var fresh = [];
    try {
      for (var c of l) {
        var old = find(c.id); if (old && how === 'copy') { c.id = uid('c'); old = null; }
        // 更新時保留已勾的進度和現有的圖片；原本沒有圖才放檔案裡的
        if (old) { var done = new Set(old.parts.filter(function (p) { return p.done; }).map(function (p) { return p.id; })); c.parts.forEach(function (p) { p.done = done.has(p.id); }); c.g = old.g; c.k = old.k; c.at = old.at; }
        if (old && old.images.length) c.images = old.images;
        else { var imgs = []; fresh = []; for (var x of c.images) { var p = await put(toBlob(x), c.id); fresh.push(p); imgs.push(p); } c.images = imgs; }
        await write(c); fresh = [];
      }
      await load(); go(l[0].id); toast('匯入完成');
    } catch (e) { wipe(fresh); fail(e); }
  }
  // 給 AI 的說明：把這段和圖片一起傳給 Claude 或其他 AI，就會得到可以匯入的檔案
  function prompt() {
    var who = cur ? sizeText(cur) : '孩童 110 公分';
    return ['請看我附上的圖（漫畫角色、cosplay 照片或打版圖），幫我分析怎麼做這套 cosplay，給我一個可以匯入網站的 .json 檔。', '穿的人：' + who + '。' + (cur ? '角色：' + cur.title + '。' : ''),
      '要求：', '1. 拆成衣服、假髮、鞋襪、道具、飾品，每個部件寫清楚材料和做法，用台灣繁體中文、白話。', '2. 「see」只寫圖上真的看得到的；看不清或推算的寫在「guess」。', '3. 小朋友穿的，領口和裙長改成包覆完整、好活動；道具用軟泡棉，不做尖銳的邊。', '4. 不要寫入任何真實姓名、學校或聯絡方式。',
      '5. 能對應下面版型的就填「pat」，款式選項用代號；沒有合適的填 null。尺寸會自動跟著身高算，不用填公分。', '格式：' + JSON.stringify({ format: FORMAT, version: 1, cosplay: [{ id: '英數字與減號', title: '造型名稱', g: 'kid（孩童）、woman 或 man', k: '孩童填身高 92 到 170，成人填歐碼', note: '整體重點', images: [], parts: [{ id: '英數字', kind: KINDS.join('、') + ' 擇一', name: '部件名稱', see: '', guess: '', mat: '', steps: ['步驟'], safe: '', pat: { t: '版型代號', p: { '選項代號': '值' } } }] }] }),
      '版型：' + T_.filter(function (t) { return !t.plush; }).map(function (t) { var o = t.params.filter(function (q) { return q.opts; }); return t.id + ' ' + t.name + (o.length ? '（' + o.map(function (q) { return q.k + '=' + q.opts.map(function (v) { return v[0] + ' ' + v[1]; }).join('／'); }).join('；') + '）' : ''); }).join('，')].join('\n');
  }
  async function copy(t) { try { await navigator.clipboard.writeText(t); toast('已複製。到 AI 的對話貼上，再附上圖片送出'); } catch (e) { $('pasteT').value = t; $('pasteD').showModal(); $('pasteT').select(); toast('請長按格子裡的文字來複製'); } }

  // ── 部件視窗 ──
  function openPart(p, isNew) {
    part = { id: p.id, fresh: isNew, pat: p.pat }; $('pH').textContent = isNew ? '加部件' : '修改部件';
    $('pKind').innerHTML = KINDS.map(function (k) { return '<option>' + k + '</option>'; }).join(''); $('pPat').innerHTML = '<option value="">不用版型</option>' + T_.map(function (t) { return '<option value="' + t.id + '">' + t.name + '</option>'; }).join('');
    $('pKind').value = p.kind; $('pName').value = p.name; $('pPat').value = p.pat ? p.pat.t : ''; $('pSee').value = p.see; $('pGuess').value = p.guess; $('pMat').value = p.mat; $('pSteps').value = p.steps.join('\n'); $('pSafe').value = p.safe;
    $('pDel').hidden = isNew; $('pDel').textContent = '刪除'; $('pDel').dataset.sure = ''; $('partD').showModal(); $('partD').scrollTop = 0;
  }

  // ── 按鈕 ──
  $('add').onclick = function () { $('nT').value = ''; $('newD').showModal(); };
  $('newF').onsubmit = async function (e) {
    e.preventDefault(); var t = $('nT').value.trim(); if (!t) return toast('請先取一個名稱');
    var c = clean(uid('c'), { title: t, at: Date.now() }); $('nGo').disabled = true;
    try { await write(c); L.unshift(c); $('newD').close(); go(c.id); } catch (x) { fail(x); } $('nGo').disabled = false;
  };
  $('file').onclick = function () { $('fileF').click(); };
  $('fileF').onchange = async function () { var f = this.files[0]; if (f) { var t = await f.text(); this.value = ''; take(t); } };
  $('paste').onclick = function () { $('pasteT').value = ''; $('pasteD').showModal(); };
  $('pasteGo').onclick = function () { take($('pasteT').value); };
  $('dupUp').onclick = function () { bring('update'); }; $('dupNew').onclick = function () { bring('copy'); };
  $('ask').onclick = function () { copy(prompt()); }; $('oAsk').onclick = function () { copy(prompt()); };
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-close]'); if (b) b.closest('dialog').close(); });
  $('looks').onclick = function (e) { var b = e.target.closest('[data-id]'); if (b) go(b.dataset.id); };
  $('back').onclick = function () { go(''); };
  $('print').onclick = function () { document.querySelectorAll('#parts details').forEach(function (d) { d.open = true; }); window.print(); };
  $('oEdit').onclick = function () { $('eT').value = cur.title; $('eN').value = cur.note; $('editD').showModal(); };
  $('editF').onsubmit = async function (e) { e.preventDefault(); var t = $('eT').value.trim(), n = $('eN').value.trim(); if (!t) return toast('請先取一個名稱'); try { await change(cur.id, function (c) { c.title = t; c.note = n; }); $('editD').close(); } catch (x) { fail(x); } };
  $('oDel').onclick = async function () {
    if (!this.dataset.sure) { this.dataset.sure = '1'; this.textContent = '確定刪除，不能復原'; return; }
    var c = cur; try { must(await tab().delete().eq('key', PRE + c.id)); wipe(c.images); L = L.filter(function (x) { return x.id !== c.id; }); go(''); toast('已刪除'); } catch (e) { fail(e); }
  };
  $('grp').onchange = function () { var g = this.value; change(cur.id, function (c) { c.g = g; c.k = { kid: 110, woman: 38, man: 50 }[g]; }).catch(function (e) { fail(e); drawOne(); }); };
  $('size').onchange = function () { var k = +this.value; change(cur.id, function (c) { c.k = k; }).catch(function (e) { fail(e); drawOne(); }); };
  $('parts').addEventListener('change', function (e) { var id = e.target.dataset.done, v = e.target.checked; if (id) change(cur.id, function (c) { c.parts.forEach(function (p) { if (p.id === id) p.done = v; }); }).catch(function (x) { fail(x); drawOne(); }); });
  $('parts').addEventListener('click', function (e) { var b = e.target.closest('[data-edit]'); if (b) openPart(cur.parts.find(function (p) { return p.id === b.dataset.edit; })); });
  $('presets').innerHTML = PRE_PARTS.map(function (p, i) { return '<button class="chip" data-i="' + i + '">' + p[0] + '</button>'; }).join('');
  $('presets').onclick = function (e) {
    var b = e.target.closest('[data-i]'); if (!b) return; var x = PRE_PARTS[b.dataset.i], t = x[2] && pattern(x[2]);
    openPart({ id: uid('p'), kind: x[1], name: x[0] === '其他' ? '' : x[0], see: '', guess: '', mat: x[3], steps: x[5] || (t ? t.steps.slice() : []), safe: '', pat: t ? { t: x[2], p: x[4] || {} } : null }, true);
  };
  $('partF').onsubmit = async function (e) {
    e.preventDefault(); if (!$('pName').value.trim()) return toast('請填部件名稱'); var t = $('pPat').value, w = part;
    var v = { kind: $('pKind').value, name: $('pName').value.trim(), see: $('pSee').value.trim(), guess: $('pGuess').value.trim(), mat: $('pMat').value.trim(), steps: $('pSteps').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean), safe: $('pSafe').value.trim(), pat: t ? { t: t, p: w.pat && w.pat.t === t ? w.pat.p : {} } : null };
    try { await change(cur.id, function (c) { var p = c.parts.find(function (p) { return p.id === w.id; }); if (p) Object.assign(p, v); else c.parts.push(Object.assign({ id: w.id, done: false }, v)); }); $('partD').close(); } catch (x) { fail(x); }
  };
  $('pDel').onclick = async function () {
    if (!this.dataset.sure) { this.dataset.sure = '1'; this.textContent = '確定刪除'; return; }
    var id = part.id; try { await change(cur.id, function (c) { c.parts = c.parts.filter(function (p) { return p.id !== id; }); }); $('partD').close(); } catch (e) { fail(e); }
  };
  $('pic').onclick = function () { $('picF').click(); };
  $('picF').onchange = function () { var l = [...this.files]; this.value = ''; if (l.length) addImages(l); };
  document.addEventListener('paste', function (e) { var f = [...(e.clipboardData && e.clipboardData.files || [])].filter(function (x) { return /^image\//.test(x.type); }); if (f.length && cur && !document.querySelector('dialog[open]')) { e.preventDefault(); addImages(f); } });
  $('pics').onclick = function (e) {
    var b = e.target.closest('[data-x]'); if (!b) return; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '確定移除'; return; }
    var p = b.dataset.x; change(cur.id, function (c) { c.images = c.images.filter(function (x) { return x !== p; }); }).then(function () { wipe([p]); }).catch(fail);
  };
  // 從「素材收藏」挑圖：複製一份過來，之後刪掉素材也不影響
  $('fromMat').onclick = async function () {
    $('matL').innerHTML = '<p class="mut">讀取中…</p>'; $('matD').showModal();
    try {
      mats = (await Materials.all()).filter(function (m) { return m.images.length; }).sort(function (a, b) { return (b.use === 'cosplay') - (a.use === 'cosplay'); });
      await sign(mats.flatMap(function (m) { return m.images; }));
      $('matL').innerHTML = mats.flatMap(function (m) { return m.images.map(function (p) { return '<button data-m="' + esc(p) + '"><img loading="lazy" src="' + esc(urls[p] || '') + '" alt="' + esc(m.title || '素材') + '"></button>'; }); }).join('') || '<p class="mut">素材收藏裡還沒有圖片。</p>';
    } catch (e) { console.error(e); $('matL').innerHTML = '<p class="mut">讀不到素材，請再試一次。</p>'; }
  };
  $('matL').onclick = async function (e) { var b = e.target.closest('[data-m]'); if (!b) return; $('matD').close(); try { addImages([await Materials.get(b.dataset.m)]); } catch (x) { fail(x); } };

  addEventListener('hashchange', route); addEventListener('popstate', route);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && signedAt && !document.querySelector('dialog[open]') && Date.now() - signedAt > 6e4) load().catch(console.error); });
  DB.ready.then(load).catch(function (e) { console.error(e); $('looks').innerHTML = '<p class="mut">讀不到製作單，請重新整理。</p>'; });
  return api;
})();
