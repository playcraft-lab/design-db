// 戲劇表演：劇本、場景圖片、字幕、音樂，做成可以全螢幕播放的網頁簡報。
// 一齣戲是 app_settings 的一列（key 是 stage: 開頭），場景圖存在不公開的 game-images 裡的 stage 資料夾。
// 音樂檔只存在使用者自己的瀏覽器（IndexedDB），不上傳；下載的演出檔會把音樂一起包進去。
// 劇本、圖片、音樂都不可放進程式庫。播放畫面在 stage-player.js。
window.Shows = (function () {
  'use strict';
  var TABLE = 'app_settings', PRE = 'stage:', BUCKET = 'game-images', DIR = 'stage/', MAX = 60, ID = /^[A-Za-z0-9-]{1,60}$/;
  var box = function () { return DB.client.storage.from(BUCKET); };
  var tab = function () { return DB.client.from(TABLE); };
  var must = function (r) { if (r.error) throw r.error; return r.data; };
  var str = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var uid = function (p) { return p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  // ── 雲端 ──
  // 不管從雲端或備份檔來，都整理成同一種格式
  function clean(id, v) {
    v = v || {};
    var tracks = arr(v.tracks).filter(function (t) { return t && ID.test(t.id || ''); }).slice(0, 40).map(function (t) { var n = Number(t.vol); return { id: t.id, name: str(t.name, 120), loop: t.loop !== false, vol: n >= 0 && n <= 100 && t.vol != null ? n : 70 }; });
    var ok = function (m) { return m === 'stop' || tracks.some(function (t) { return t.id === m; }) ? m : 'keep'; };
    return { id: id, title: str(v.title, 100), note: str(v.note, 5000), size: /^[sml]$/.test(v.size) ? v.size : 'm', names: v.names !== false, at: Number(v.at) || 0, tracks: tracks,
      scenes: arr(v.scenes).slice(0, MAX).map(function (s, i) { s = s || {}; return { id: ID.test(s.id || '') ? s.id : 's' + i, title: str(s.title, 100), img: str(s.img, 1e7), music: ok(s.music), text: str(s.text, 20000) }; }) };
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

  var api = { all: all, write: write, put: put, get: get, wipe: wipe, clean: clean };
  var $ = function (i) { return document.getElementById(i); };
  if (!$('shows')) return api; // 設定與備份頁只用上面的雲端功能

  // ── 音樂：存在這台裝置的瀏覽器 ──
  var dbp = null;
  function idb() {
    return dbp = dbp || new Promise(function (ok, no) {
      var r = indexedDB.open('stage-music', 1); r.onupgradeneeded = function () { r.result.createObjectStore('files'); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { dbp = null; no(r.error); };
    });
  }
  async function disk(mode, fn) { var d = await idb(); return new Promise(function (ok, no) { var t = d.transaction('files', mode), r = fn(t.objectStore('files')); t.oncomplete = function () { ok(r && r.result); }; t.onerror = t.onabort = function () { no(t.error); }; }); }
  var song = function (show, id) { return show + '/' + id; };
  var songGet = function (show, id) { return disk('readonly', function (s) { return s.get(song(show, id)); }); };
  var songPut = function (show, id, blob) { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); return disk('readwrite', function (s) { return s.put(blob, song(show, id)); }); };
  var songDel = function (show, id) { return disk('readwrite', function (s) { return s.delete(song(show, id)); }); };
  var songKeys = function () { return disk('readonly', function (s) { return s.getAllKeys(); }); };

  // ── 劇本、字幕檔 → 場景 ──
  // 記事本存的繁體中文檔可能是 Big5，也可能是 UTF-16
  async function readText(f) {
    var b = new Uint8Array(await f.arrayBuffer());
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('big5').decode(b); }
  }
  // 影片字幕檔（.srt、.vtt）：拿掉編號和時間，一段變成一句
  function fromSrt(t) {
    return t.replace(/\r/g, '').split(/\n\s*\n/).map(function (b) {
      var l = b.split('\n'), i = l.findIndex(function (x) { return x.includes('-->'); });
      return i < 0 ? '' : l.slice(i + 1).join(' ').replace(/<[^>]+>|\{\\[^}]*\}/g, '').trim();
    }).filter(Boolean).join('\n');
  }
  var HEAD = /^(?:#{1,4}\s*(.+)|[【\[]?\s*((?:第\s*[一二三四五六七八九十百\d]+\s*(?:場景|幕|場|景)|場景\s*[一二三四五六七八九十百\d]+|序幕|尾聲)(?![^：:\s】\]、.，－—-]).*))$/;
  function script(text) {
    text = String(text || '').replace(/^\uFEFF/, ''); if (/-->/.test(text)) text = fromSrt(text);
    var title = '', note = [], scenes = [], cur = null;
    text.split(/\r?\n/).forEach(function (l) {
      l = l.replace(/\*\*|__/g, '').replace(/^\s*[*•]\s+/, '').trim();
      if (!l || /^```/.test(l) || /^[-=＝*]{3,}$/.test(l)) return;
      var t = l.replace(/^#+\s*/, '').match(/^[【\[]?(?:劇名|劇本名稱|片名)[】\]]?\s*[：:]?\s*(.+)$/); if (t && !cur) { title = t[1].replace(/[《》]/g, ''); return; }
      var h = l.match(HEAD);
      if (h) { cur = { title: (h[1] || h[2]).replace(/[】\]]\s*[：:]?\s*/, ' ').replace(/^[【\[]/, '').trim().slice(0, 100), text: [] }; scenes.push(cur); return; }
      var n = l.match(/^[【\[]?(音樂|音效|畫面|燈光|場景說明)[】\]]?\s*[：:]\s*(.+)$/) || l.match(/^[【\[](音樂|音效|畫面|燈光)[】\]]\s*(.+)$/); if (n) l = '（' + n[1] + '：' + n[2].replace(/[（(]/g, '「').replace(/[）)]/g, '」') + '）';
      (cur ? cur.text : note).push(l);
    });
    if (!scenes.length) { scenes = note.length ? [{ title: '場景 1', text: note }] : []; note = []; }
    return { title: title.slice(0, 100), note: note.join('\n'), scenes: scenes.slice(0, MAX).map(function (s) { return { title: s.title, text: s.text.join('\n') }; }), extra: Math.max(0, scenes.length - MAX) };
  }
  // 太長的句子在標點處分成兩句，投影時字才夠大
  var LONG = 24;
  function split(text) {
    return text.split('\n').map(function (l) {
      var c = Stage.cues(l)[0]; if (!c || c.skip || c.text.length <= LONG) return l;
      var out = [], now = '';
      (c.text.match(/[^，。！？；、,.!?;…]+[，。！？；、,.!?;…」』”]*|[，。！？；、,.!?;…」』”]+/g) || [c.text]).forEach(function (p) { if (now && (now + p).length > LONG) { out.push(now); now = ''; } now += p; }); if (now) out.push(now);
      return out.map(function (x, i) { return (c.who ? c.who + '：' : '') + (i || !c.note ? '' : '（' + c.note + '）') + x.trim(); }).join('\n');
    }).join('\n');
  }

  // ── 畫面 ──
  var L = [], urls = {}, signedAt = 0, cur = null, have = new Set(), timer, queue = Promise.resolve(), waiting = 0, typing = {}, listen = null, asking = null;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var find = function (id) { return L.find(function (x) { return x.id === id; }); };
  var has = function (t) { return have.has(song(cur.id, t.id)); };
  var spoken = function (s) { return Stage.cues(s.text).filter(function (c) { return !c.skip && c.text; }); };
  function toast(t) { clearTimeout(timer); (document.querySelector('dialog[open]') || document.body).append($('toast')); $('toast').textContent = t; $('toast').hidden = false; timer = setTimeout(function () { $('toast').hidden = true; }, 5000); }
  function fail(e) { console.error(e); toast(e && e.message === 'gone' ? '這齣戲已經被刪除，請重新整理' : '沒有存成功，請確認網路後再試一次'); }
  async function sign(paths) { for (var i = 0; i < paths.length; i += 200) must(await box().createSignedUrls(paths.slice(i, i + 200), 21600)).forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; }); }
  var pics = function (c) { return c.scenes.map(function (s) { return s.img; }).filter(Boolean); };
  async function load() {
    var l = await all();
    try { await sign(l.flatMap(pics)); } catch (e) { console.error(e); } // 圖片讀不到時，文字照樣能用
    try { have = new Set(await songKeys()); } catch (e) { console.error(e); }
    L = l; signedAt = Date.now(); route();
  }
  // 一次存一筆，改之前先讀最新的一份，手機和電腦同時開著也不會互相蓋掉。quiet：打字時不重畫，游標才不會跑掉
  function change(fn, quiet, id) {
    id = id || cur.id; waiting++; saved();
    var job = queue.then(async function () {
      var r = must(await tab().select('key,value').eq('key', PRE + id)); r = r.find(function (x) { return x.key === PRE + id; });
      if (!r) throw new Error('gone');
      var c = clean(id, r.value); fn(c); c = clean(id, c); await write(c);
      var i = L.findIndex(function (x) { return x.id === id; }); if (i >= 0) L[i] = c;
      if (cur && cur.id === id) { cur = c; quiet ? count() : drawOne(); }
      return c;
    });
    queue = job.catch(function () {}).then(function () { waiting--; saved(); });
    return job;
  }
  function saved() { $('saved').textContent = waiting || Object.keys(typing).length ? '儲存中…' : '已儲存'; }
  // 打字停下來 0.8 秒就自動存
  function type(key, fn) {
    if (typing[key]) clearTimeout(typing[key].t);
    var id = cur.id, go = function () { delete typing[key]; return change(fn, true, id).catch(function (e) { fail(e); $('saved').textContent = '還沒存到，請再改一次'; }); };
    typing[key] = { t: setTimeout(go, 800), go: go }; saved();
  }
  async function flush() { Object.keys(typing).forEach(function (k) { clearTimeout(typing[k].t); typing[k].go(); }); await queue; }

  function route() {
    hush(); var m = location.hash.match(/^#s=([A-Za-z0-9-]+)$/); cur = m && find(m[1]) || null;
    $('home').hidden = !!cur; $('one').hidden = !cur; cur ? drawOne(true) : drawList();
  }
  async function go(id) { await flush(); if (id) location.hash = '#s=' + id; else history.pushState(null, '', location.pathname); route(); scrollTo(0, 0); }
  function drawList() {
    $('shows').innerHTML = L.map(function (c) {
      var u = urls[pics(c)[0]];
      return '<button class="look" data-id="' + esc(c.id) + '">' + (u ? '<img loading="lazy" src="' + esc(u) + '" alt="">' : '<span class="blank">還沒有圖片</span>') + '<strong>' + esc(c.title || '沒有名稱') + '</strong><small>' + c.scenes.length + ' 個場景，' + c.scenes.reduce(function (n, s) { return n + spoken(s).length; }, 0) + ' 句字幕</small></button>';
    }).join('') || '<p class="mut">這裡還是空的。按「新增一齣戲」，或先請 AI 寫劇本。</p>';
  }
  function drawOne(fresh) {
    var c = cur, f = document.activeElement, keep = [];
    // 重畫時，剛打到一半還沒存的字和游標位置要留著
    if (!fresh) $('scenes').querySelectorAll('[data-f]').forEach(function (e) { var id = e.closest('.scene').dataset.s; if (typing[e.dataset.f + id] || e === f) keep.push([id, e.dataset.f, e.value, e === f ? e.selectionStart : -1]); });
    if (fresh || document.activeElement !== $('oT')) $('oT').value = c.title;
    if (fresh || document.activeElement !== $('oN')) $('oN').value = c.note;
    $('size').value = c.size; $('names').checked = c.names;
    $('tracks').innerHTML = c.tracks.map(function (t) {
      return '<div class="track" data-t="' + esc(t.id) + '"><strong>' + esc(t.name) + '</strong>' + (has(t) ? '' : '<p class="bad">這台裝置沒有這個檔案，請按「加音樂」再選一次同名的檔案。</p>')
        + '<label class="vol">音量 <input type="range" min="0" max="100" step="5" value="' + t.vol + '" data-vol></label><label class="ck"><input type="checkbox" data-loop' + (t.loop ? ' checked' : '') + '>重複播放</label>'
        + '<div class="acts">' + (has(t) ? '<button class="plain small" data-hear>試聽</button>' : '') + '<button class="plain small" data-del>移除</button></div></div>';
    }).join('') || '<p class="mut">還沒有音樂。</p>';
    $('scenes').innerHTML = c.scenes.map(function (s, i) {
      var u = urls[s.img], id = 's-' + esc(s.id);
      return '<section class="card scene" data-s="' + esc(s.id) + '"><div class="pic">' + (u ? '<img src="' + esc(u) + '" alt="場景 ' + (i + 1) + ' 的圖片">' : '<span class="blank">還沒有圖片，演出時顯示場景名稱</span>')
        + '<div class="acts"><button class="plain small" data-pic>' + (s.img ? '換圖片' : '放圖片') + '</button>' + (s.img ? '<button class="plain small" data-nopic>拿掉圖片</button>' : '') + '</div></div>'
        + '<div class="txt"><label for="' + id + '-t">第 ' + (i + 1) + ' 場</label><input id="' + id + '-t" data-f="title" maxlength="100" autocomplete="off" value="' + esc(s.title) + '" placeholder="場景名稱">'
        + '<label for="' + id + '-m">音樂</label><select id="' + id + '-m" data-f="music"><option value="keep">' + (i ? '接續上一場' : '沒有音樂') + '</option><option value="stop">停止音樂</option>' + c.tracks.map(function (t) { return '<option value="' + esc(t.id) + '"' + (s.music === t.id ? ' selected' : '') + '>播放：' + esc(t.name) + '</option>'; }).join('') + '</select>'
        + '<label for="' + id + '-x">字幕（一行一句）</label><textarea id="' + id + '-x" data-f="text" spellcheck="false" placeholder="旁白：很久很久以前&#10;（小羊從右邊出來）&#10;小羊：你們看，天上有星星！">' + esc(s.text) + '</textarea><p class="mut cnt"></p>'
        + '<div class="acts"><button class="small" data-play>從這一場開始播</button><button class="plain small" data-split hidden>長句自動分成兩句</button><button class="plain small" data-up' + (i ? '' : ' disabled') + '>往上移</button><button class="plain small" data-down' + (i < c.scenes.length - 1 ? '' : ' disabled') + '>往下移</button><button class="del small" data-rm>刪除這一場</button></div></div></section>';
    }).join('') || '<p class="mut">還沒有場景。按「放場景圖片」一次選好全部圖片，或按「匯入劇本或字幕」。</p>';
    c.scenes.forEach(function (s, i) { if (s.music === 'stop') $('scenes').querySelectorAll('[data-f=music]')[i].value = 'stop'; });
    keep.forEach(function (k) { var e = $('scenes').querySelector('[data-s="' + k[0] + '"] [data-f=' + k[1] + ']'); if (!e) return; if (typing[k[1] + k[0]]) e.value = k[2]; if (k[3] !== -1) { e.focus({ preventScroll: true }); if (k[3] != null && e.setSelectionRange) e.setSelectionRange(k[3], k[3]); } });
    $('oDel').textContent = '刪除'; $('oDel').dataset.sure = ''; count(); saved();
  }
  // 句數、太長的句子，和每個角色有幾句（分配角色用）
  function count() {
    var who = {}, n = 0;
    cur.scenes.forEach(function (s) {
      var l = spoken(s), long = l.filter(function (c) { return c.text.length > LONG; }).length, e = $('scenes').querySelector('[data-s="' + s.id + '"]'); n += l.length;
      if (e) { e.querySelector('.cnt').textContent = l.length + ' 句' + (long ? '，其中 ' + long + ' 句超過 ' + LONG + ' 個字，投影時會占兩行以上' : ''); e.querySelector('[data-split]').hidden = !long; }
      l.forEach(function (c) { var k = c.who || '沒有寫角色'; who[k] = (who[k] || 0) + 1; });
    });
    $('who').innerHTML = Object.keys(who).sort(function (a, b) { return who[b] - who[a]; }).map(function (k) { return '<li>' + esc(k) + '<span>' + who[k] + ' 句</span></li>'; }).join('') || '<li class="mut">有字幕後會自動算出來</li>';
    $('sum').textContent = cur.scenes.length + ' 個場景，' + n + ' 句字幕';
  }

  // ── 圖片：縮到投影用的大小並轉成 JPG，同時去掉照片裡的拍攝地點 ──
  async function shrink(f) {
    var m = await createImageBitmap(f), k = Math.min(1, 1920 / Math.max(m.width, m.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k));
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height); m.close();
    return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('圖片轉檔失敗')); }, 'image/jpeg', 0.88); });
  }
  var PIC = /\.(png|jpe?g|webp)$/i, order = function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }); };
  // one：只換這一場的圖；沒給就照檔名順序，先放進還沒有圖片的場景，多的變成新場景
  async function addImages(files, one) {
    var id = cur.id, list = [], fresh = [], bad = 0, gone = [], over = 0; toast('圖片處理中…');
    try { for (var f of files) { if (/\.zip$/i.test(f.name)) list = list.concat((await Photos.unzip(f, PIC)).filter(function (x) { return !/^\._/.test(x.name); })); else list.push({ name: f.name || '', blob: f }); } }
    catch (e) { console.error(e); return toast('這個 ZIP 打不開，請先解壓縮，再選裡面的圖片。'); }
    list.sort(order); if (one) list = list.slice(0, 1);
    for (var i = 0; i < list.length && i < MAX; i++) {
      var b; toast('圖片處理中… ' + (i + 1) + '／' + list.length);
      try { b = await shrink(list[i].blob); } catch (e) { bad++; continue; }
      try { fresh.push(await put(b, id)); } catch (e) { wipe(fresh); return fail(e); }
    }
    if (!fresh.length) return toast('沒有可以用的圖片，請選 JPG、PNG，或 Canva 下載的 ZIP。');
    try {
      await sign(fresh).catch(console.error); await flush();
      await change(function (c) {
        gone = []; over = 0;
        if (one) { var s = c.scenes.find(function (x) { return x.id === one; }); if (!s) throw new Error('gone'); if (s.img) gone.push(s.img); s.img = fresh[0]; return; }
        var l = fresh.slice(); c.scenes.forEach(function (s) { if (!s.img && l.length) s.img = l.shift(); });
        l.forEach(function (p) { if (c.scenes.length < MAX) c.scenes.push({ id: uid('s'), title: '場景 ' + (c.scenes.length + 1), img: p, music: 'keep', text: '' }); else { over++; gone.push(p); } });
      }, false, id); wipe(gone);
    } catch (e) { wipe(fresh); return fail(e); }
    toast('放好 ' + (fresh.length - over) + ' 張圖片' + (bad ? '，有 ' + bad + ' 張打不開' : '') + (over ? '，超過 ' + MAX + ' 場的 ' + over + ' 張沒有放' : ''));
  }

  // ── 音樂 ──
  var AUD = /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i;
  async function addSongs(files) {
    var id = cur.id, n = 0, note = ''; await flush();
    for (var f of files) {
      try {
        if (/\.html?$/i.test(f.name)) { n += await fromFile(id, f); continue; } // 從別台電腦做好的演出檔拿音樂
        if (!AUD.test(f.name) && !/^audio\//.test(f.type)) { note = '「' + f.name + '」不是音樂檔。'; continue; }
        if (f.size > 8e7) { note = '「' + f.name + '」超過 80 MB，請換成 MP3。'; continue; }
        var same = cur.tracks.find(function (t) { return t.name === f.name; }), t = same || { id: uid('t'), name: f.name.slice(0, 120), loop: true, vol: 70 };
        if (!same && cur.tracks.length >= 40) { note = '一齣戲最多 40 首。'; break; }
        await songPut(id, t.id, new Blob([f], { type: f.type || 'audio/mpeg' })); have.add(song(id, t.id));
        if (!same) await change(function (c) { c.tracks.push(t); }, true, id); n++;
      } catch (e) { console.error(e); note = '「' + f.name + '」沒有放成功，可能是裝置空間不夠。'; }
    }
    if (cur && cur.id === id) drawOne(); toast((n ? '放好 ' + n + ' 首音樂。' : '') + note || '沒有找到音樂。');
  }
  async function fromFile(id, f) {
    var d = new DOMParser().parseFromString(await f.text(), 'text/html'), n = 0;
    for (var e of d.querySelectorAll('script[data-track]')) {
      var t = cur.tracks.find(function (x) { return x.id === e.dataset.track || x.name === e.dataset.name; }), m = e.textContent.trim().match(/^data:(audio\/[\w.+-]+|video\/(?:mp4|ogg));base64,([A-Za-z0-9+/=]+)$/); if (!t || !m) continue;
      await songPut(id, t.id, new Blob([bytes(m[2])], { type: m[1] })); have.add(song(id, t.id)); n++;
    }
    return n;
  }
  function bytes(b64) { var b = atob(b64), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function hush() { if (listen) { listen.pause(); URL.revokeObjectURL(listen.src); listen = null; document.querySelectorAll('[data-hear]').forEach(function (b) { b.textContent = '試聽'; }); } }
  async function hear(t, b) {
    if (listen && listen.dataset.t === t.id) return hush(); hush();
    var f = await songGet(cur.id, t.id); if (!f) return toast('這台裝置沒有這個檔案，請再選一次。');
    listen = new Audio(URL.createObjectURL(f)); listen.dataset.t = t.id; listen.volume = t.vol / 100; listen.onended = hush; b.textContent = '停止試聽';
    listen.play().catch(function () { hush(); toast('這個檔案放不出來，請換成 MP3。'); });
  }

  // ── 播放、下載演出檔 ──
  // 兩種都先把圖片和音樂整個讀進來，演出中途斷網也不受影響
  async function bundle(c, conv, step) {
    var o = { title: c.title, size: c.size, names: c.names, scenes: [], tracks: {} }, lost = 0, used = new Set(c.scenes.map(function (s) { return s.music; }));
    for (var s of c.scenes) {
      step('讀取圖片 ' + (o.scenes.length + 1) + '／' + c.scenes.length); var img = '';
      if (s.img) { try { img = await conv(await get(s.img)); } catch (e) { console.error(e); lost++; } }
      o.scenes.push({ title: s.title, img: img, music: s.music, text: s.text });
    }
    for (var t of c.tracks) if (used.has(t.id)) {
      var f = null; try { f = await songGet(c.id, t.id); } catch (e) { console.error(e); }
      o.tracks[t.id] = { name: t.name, loop: t.loop, vol: t.vol, url: f ? await conv(f) : '' };
    }
    o.lost = lost; return o;
  }
  async function play(at) {
    await flush(); hush(); if (!cur.scenes.length) return toast('還沒有場景，先放圖片或匯入劇本。');
    var made = [], root = document.documentElement;
    var b = await bundle(cur, async function (f) { var u = URL.createObjectURL(f); made.push(u); return u; }, toast);
    $('toast').hidden = true; if (b.lost) toast('有 ' + b.lost + ' 張圖片讀不到，請確認網路後再開一次。');
    root.style.zoom = 1; root.style.overflow = 'hidden'; // 網站縮小成 80%，演出畫面要用原本大小
    Stage.play(b, { at: at || 0, exit: function () { root.style.zoom = ''; root.style.overflow = ''; made.forEach(function (u) { URL.revokeObjectURL(u); }); } });
  }
  var toData = function (blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(blob); }); };
  async function download() {
    await flush(); if (!cur.scenes.length) return toast('還沒有場景，先放圖片或匯入劇本。');
    $('dl').disabled = true;
    try {
      var r = await fetch('stage-player.js'); if (!r.ok) throw new Error('player'); var code = await r.text();
      var b = await bundle(cur, toData, toast), miss = Object.keys(b.tracks).filter(function (i) { return !b.tracks[i].url; }).length, songs = [];
      if (b.lost) { toast('有 ' + b.lost + ' 張圖片讀不到，沒有下載。請確認網路後再試一次。'); $('dl').disabled = false; return; }
      Object.keys(b.tracks).forEach(function (i) { var t = b.tracks[i]; if (t.url) songs.push('<script type="text/plain" data-track="' + esc(i) + '" data-name="' + esc(t.name) + '">', t.url, '<\/script>\n'); t.url = ''; });
      var boot = '(function(){var s=JSON.parse(document.getElementById("show").textContent);document.querySelectorAll("script[data-track]").forEach(function(e){var d=e.textContent.trim(),i=d.indexOf(","),b=atob(d.slice(i+1)),u=new Uint8Array(b.length);for(var n=0;n<b.length;n++)u[n]=b.charCodeAt(n);s.tracks[e.dataset.track].url=URL.createObjectURL(new Blob([u],{type:d.slice(5,d.indexOf(";"))}));e.textContent="";});Stage.play(s);})();';
      var page = ['<!DOCTYPE html>\n<html lang="zh-Hant-TW"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; media-src blob: data:"><meta name="viewport" content="width=device-width, initial-scale=1"><title>', esc(cur.title || '演出'), '</title></head><body style="margin:0;background:#000">\n<script type="application/json" id="show">', JSON.stringify(b).replace(/</g, '\\u003c'), '<\/script>\n'].concat(songs, ['<script>', code, '<\/script>\n<script>', boot, '<\/script>\n</body></html>\n']);
      var a = document.createElement('a'), blob = new Blob(page, { type: 'text/html' }); a.href = URL.createObjectURL(blob); a.download = (cur.title || '演出').replace(/[\\/:*?"<>|]/g, '_') + '_演出檔.html'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      toast(miss ? '已下載，但有 ' + miss + ' 首音樂不在這台裝置，演出檔裡沒有聲音。' : '已下載（' + Math.max(1, Math.round(blob.size / 1e6)) + ' MB）。複製到演出的電腦，點兩下就能播，不用網路。');
    } catch (e) { console.error(e); toast('演出檔沒有做成功，請確認網路後再試一次。'); }
    $('dl').disabled = false;
  }

  // ── 匯入劇本 ──
  function openImport(text) { $('inT').value = text || ''; $('how').hidden = !cur || !cur.scenes.length; $('how').querySelector('input').checked = true; seen(); $('inD').showModal(); }
  function seen() { var r = script($('inT').value), n = r.scenes.reduce(function (a, s) { return a + spoken(s).length; }, 0); $('inS').textContent = n ? '讀到 ' + r.scenes.length + ' 個場景、' + n + ' 句字幕' + (r.title ? '，劇名「' + r.title + '」' : '') + (r.extra ? '。超過 ' + MAX + ' 場，後面 ' + r.extra + ' 場不會放進去' : '') : $('inT').value.trim() ? '還沒有讀到台詞。' : ''; return n ? r : null; }
  async function bring() {
    var r = seen(); if (!r) return toast('請先貼上劇本，或選一個檔案。');
    var mk = function (s) { return { id: uid('s'), title: s.title, img: '', music: 'keep', text: split(s.text) }; }, add = document.querySelector('[name=how]:checked').value === 'add'; $('inGo').disabled = true;
    try {
      if (!cur) { var c = clean(uid('d'), { title: r.title || '新的戲', note: r.note, at: Date.now(), scenes: r.scenes.map(mk) }); await write(c); L.unshift(c); $('inD').close(); await go(c.id); }
      else {
        await flush();
        await change(function (c) {
          if (add) c.scenes = c.scenes.concat(r.scenes.map(mk));
          // 換掉文字，圖片和音樂照順序留著；多出來又沒有圖片的舊場景就拿掉
          else { var old = c.scenes; c.scenes = r.scenes.map(function (s, i) { var n = mk(s); return old[i] ? Object.assign(n, { id: old[i].id, img: old[i].img, music: old[i].music }) : n; }).concat(old.slice(r.scenes.length).filter(function (s) { return s.img; }).map(function (s) { s.text = ''; return s; })); if (r.note) c.note = r.note; }
        }); $('inD').close();
      }
      toast('匯入完成');
    } catch (e) { fail(e); } $('inGo').disabled = false;
  }

  // ── AI 寫劇本：網站整理好要求，使用者貼給 AI，再把劇本貼回來 ──
  function prompt() {
    var v = function (i) { return $(i).value.trim(); }, out = [asking === 'fix' ? '請幫我修改下面這份兒童戲劇表演的劇本。' : '請幫我寫一份兒童戲劇表演的劇本。', ''];
    var add = function (k, t) { if (t) out.push('- ' + k + '：' + t); };
    add('主題或故事', v('aTopic')); add('演員', v('aKids') ? v('aKids') + ' 個孩子，每個孩子都要有角色和台詞' : ''); add('年齡', v('aAge')); add('長度', v('aMin') ? '大約 ' + v('aMin') + ' 分鐘' : ''); add('感覺', v('aMood')); add('麥克風', v('aMic')); add('其他要求', v('aMore'));
    out.push('', '寫作要求：', '1. 用台灣繁體中文，口語、好記，適合孩子的年齡。', '2. 每一句台詞會變成投影字幕，所以一句不超過 20 個字，長的話拆成兩句。', '3. 現場麥克風不多、孩子聲音小，重要的劇情請同時用旁白、動作或道具表達，也讓同一時間只有一個人說話。', '4. 場景 3 到 6 個，佈景和道具要容易做，換場時用旁白接起來。', '5. 角色只寫角色名稱，不要用任何真實姓名。', '6. 故事用自己的話寫，不要照抄現成的劇本、繪本或歌詞。',
      '', '請完全照這個格式輸出，不要加其他說明：', '劇名：故事的名字', '角色表：', '每個角色一行，寫個性和服裝', '# 場景一 地點', '音樂：這一場適合的音樂感覺', '畫面：背景圖要畫什麼', '旁白：台詞', '（舞台指示單獨一行，放在括號裡）', '角色名稱：台詞', '# 場景二 地點', '……');
    if (asking === 'fix') out.push('', '現在的劇本：', asText());
    return out.join('\n');
  }
  function asText() { return ['劇名：' + cur.title, cur.note].concat(cur.scenes.map(function (s) { return '# ' + s.title + '\n' + s.text; })).filter(Boolean).join('\n'); }
  function openAsk(how) { asking = how; $('aH').textContent = how === 'fix' ? '請 AI 改這份劇本' : '請 AI 寫劇本'; $('aOut').hidden = true; $('askD').showModal(); $('askD').scrollTop = 0; }

  function printScript() {
    $('paper').innerHTML = '<h1>' + esc(cur.title) + '</h1>' + (cur.note ? '<p class="pre">' + esc(cur.note) + '</p>' : '') + cur.scenes.map(function (s, i) {
      return '<h2>第 ' + (i + 1) + ' 場　' + esc(s.title) + '</h2>' + Stage.cues(s.text).filter(function (c) { return c.skip || c.text; }).map(function (c) { return c.skip ? '<p class="dir">（' + esc(c.note) + '）</p>' : '<p><b>' + esc(c.who) + '</b><span>' + (c.note ? '（' + esc(c.note) + '）' : '') + esc(c.text) + '</span></p>'; }).join('');
    }).join(''); window.print();
  }

  // ── 按鈕 ──
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-close]'); if (b) b.closest('dialog').close(); });
  $('add').onclick = async function () { var c = clean(uid('d'), { title: '新的戲', at: Date.now() }); this.disabled = true; try { await write(c); L.unshift(c); await go(c.id); $('oT').select(); } catch (e) { fail(e); } this.disabled = false; };
  $('ask').onclick = function () { openAsk('new'); }; $('oAsk').onclick = async function () { await flush(); openAsk(cur.scenes.length ? 'fix' : 'new'); };
  $('in').onclick = function () { openImport(); }; $('oIn').onclick = function () { openImport(); };
  $('inT').oninput = seen; $('inF').onchange = async function () { var f = this.files[0]; this.value = ''; if (!f) return; if (/\.(docx?|pdf|pptx?|odt)$/i.test(f.name)) return toast('這裡讀不了 Word、PDF 或 PowerPoint，請打開檔案後全選複製，再貼到下面。'); $('inT').value = await readText(f); seen(); };
  $('inGo').onclick = bring;
  $('askF').onsubmit = async function (e) {
    e.preventDefault(); if (asking !== 'fix' && !$('aTopic').value.trim()) { toast('請先寫主題或故事'); return $('aTopic').focus(); }
    $('aT').value = prompt(); $('aOut').hidden = false; $('aOut').scrollIntoView({ block: 'nearest' });
    try { await navigator.clipboard.writeText($('aT').value); toast('已複製。到 Claude 或其他 AI 的對話貼上並送出'); } catch (x) { $('aT').select(); toast('請長按格子裡的文字來複製'); }
  };
  $('aNext').onclick = function () { $('askD').close(); openImport(); };
  $('shows').onclick = function (e) { var b = e.target.closest('[data-id]'); if (b) go(b.dataset.id); };
  $('back').onclick = function () { go(''); }; $('play').onclick = function () { play(0); }; $('dl').onclick = download; $('print').onclick = async function () { await flush(); printScript(); };
  $('oDel').onclick = async function () {
    if (!this.dataset.sure) { this.dataset.sure = '1'; this.textContent = '確定刪除，不能復原'; return; }
    var c = cur; try { await flush(); must(await tab().delete().eq('key', PRE + c.id)); wipe(pics(c)); c.tracks.forEach(function (t) { songDel(c.id, t.id).catch(console.error); }); L = L.filter(function (x) { return x.id !== c.id; }); go(''); toast('已刪除'); } catch (e) { fail(e); }
  };
  $('oT').oninput = function () { var v = this.value.trim(); type('title', function (c) { c.title = v; }); };
  $('oN').oninput = function () { var v = this.value; type('note', function (c) { c.note = v; }); };
  $('size').onchange = function () { var v = this.value; change(function (c) { c.size = v; }, true).catch(fail); };
  $('names').onchange = function () { var v = this.checked; change(function (c) { c.names = v; }, true).catch(fail); };
  $('pic').onclick = function () { $('picF').dataset.one = ''; $('picF').multiple = true; $('picF').click(); };
  $('picF').onchange = function () { var l = [...this.files], one = this.dataset.one; this.value = ''; if (l.length) addImages(l, one); };
  $('song').onclick = function () { $('songF').click(); }; $('songF').onchange = function () { var l = [...this.files]; this.value = ''; if (l.length) addSongs(l); };
  $('blank').onclick = async function () { await flush(); change(function (c) { if (c.scenes.length < MAX) c.scenes.push({ id: uid('s'), title: '場景 ' + (c.scenes.length + 1), img: '', music: 'keep', text: '' }); }).catch(fail); };
  $('tracks').onclick = function (e) {
    var b = e.target.closest('button'), id = b && b.closest('.track').dataset.t, t = id && cur.tracks.find(function (x) { return x.id === id; }); if (!t) return;
    if ('hear' in b.dataset) return hear(t, b).catch(console.error);
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '確定移除'; return; }
    hush(); var show = cur.id; flush().then(function () { return change(function (c) { c.tracks = c.tracks.filter(function (x) { return x.id !== id; }); }); }).then(function () { have.delete(song(show, id)); return songDel(show, id); }).catch(fail);
  };
  $('tracks').addEventListener('change', function (e) {
    var id = e.target.closest('.track').dataset.t, vol = 'vol' in e.target.dataset, v = vol ? +e.target.value : e.target.checked; if (vol && listen && listen.dataset.t === id) listen.volume = v / 100;
    change(function (c) { c.tracks.forEach(function (t) { if (t.id === id) t[vol ? 'vol' : 'loop'] = v; }); }, true).catch(fail);
  });
  $('scenes').addEventListener('input', function (e) { var f = e.target.dataset.f, id = f && e.target.closest('.scene').dataset.s, v = e.target.value; if (f) type(f + id, function (c) { c.scenes.forEach(function (s) { if (s.id === id) s[f] = v; }); }); });
  $('scenes').onclick = async function (e) {
    var b = e.target.closest('button'); if (!b) return; var id = b.closest('.scene').dataset.s, d = b.dataset;
    if ('pic' in d) { $('picF').dataset.one = id; $('picF').multiple = false; return $('picF').click(); }
    if (('rm' in d || 'nopic' in d) && !d.sure) { d.sure = '1'; b.textContent = 'rm' in d ? '確定刪除' : '確定拿掉'; return; }
    await flush(); var i = cur.scenes.findIndex(function (s) { return s.id === id; }), gone = ''; if (i < 0) return;
    if ('play' in d) return play(i);
    change(function (c) {
      var k = c.scenes.findIndex(function (s) { return s.id === id; }), s = c.scenes[k]; if (!s) return;
      if ('split' in d) s.text = split(s.text);
      else if ('nopic' in d) { gone = s.img; s.img = ''; }
      else if ('rm' in d) { gone = s.img; c.scenes.splice(k, 1); }
      else { c.scenes.splice(k, 1); c.scenes.splice(k + ('up' in d ? -1 : 1), 0, s); }
    }).then(function () { if (gone) wipe([gone]); if ('up' in d || 'down' in d) { var x = $('scenes').querySelector('[data-s="' + id + '"]'); if (x) x.scrollIntoView({ block: 'nearest' }); } }).catch(fail);
  };
  // 把圖片或音樂直接拖進來
  document.addEventListener('dragover', function (e) { if (cur) e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    if (!cur || !e.dataTransfer.files.length) return; e.preventDefault(); if (document.querySelector('dialog[open],.sp')) return; var l = [...e.dataTransfer.files], s = e.target.closest && e.target.closest('.scene');
    var p = l.filter(function (f) { return PIC.test(f.name) || /\.zip$/i.test(f.name); }), m = l.filter(function (f) { return AUD.test(f.name) || /\.html?$/i.test(f.name); });
    (async function () { if (p.length) await addImages(p, p.length === 1 && s && !/\.zip$/i.test(p[0].name) ? s.dataset.s : ''); if (m.length) await addSongs(m); if (!p.length && !m.length) toast('請拖圖片、ZIP 或音樂檔進來。'); })();
  });

  addEventListener('beforeunload', function (e) { if (waiting || Object.keys(typing).length) { flush(); e.preventDefault(); e.returnValue = ''; } });
  addEventListener('hashchange', function () { var m = location.hash.match(/^#s=(.+)$/); if ((m && m[1]) !== (cur && cur.id || undefined)) flush().then(route); }); addEventListener('popstate', function () { flush().then(route); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return void flush();
    if (signedAt && !waiting && !document.querySelector('dialog[open],.sp,input:focus,textarea:focus') && Date.now() - signedAt > 6e4) load().catch(console.error);
  });
  DB.ready.then(load).catch(function (e) { console.error(e); $('shows').innerHTML = '<p class="mut">讀不到資料，請重新整理。</p>'; });
  api.script = script; api.split = split;
  return api;
})();
