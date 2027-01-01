// 遊戲劇本：一幕一頁，每一幕有台詞、圖片、背景音樂、音效；可以保存很多個版本，隨時換回。
// 全部存在 app_settings，不用改資料表：
//   gamescript:劇本編號            正在修改的內容，打字會自動存
//   gamescriptver:劇本編號:版本編號  保存下來的版本，存好後內容不會再變
//   gamesound:音檔編號、gamesoundpart:音檔編號:段  音樂和音效（圖片空間只收圖片，所以切段存在這裡）
// 圖片在不公開的 game-images 的 gamescript/。同一張圖、同一個音檔可能被好幾個版本用到，只有 sweep() 確認沒人用了才刪。
// 遊戲劇本檔（匯入 .json 得到的）是同一種資料，多了 play（劇本）和 files（用到的檔案名稱），格子的畫面在 game-play.js：
//   gamescriptform:遊戲代號  欄位表，每一格叫什麼、能填什麼、原版是什麼
//   gamescriptlive:遊戲代號  遊戲正在用的那一份，不用登入就讀得到（遊戲讀取劇本.sql），所以只能用 GamePlay.pack(…, true) 產生
// 劇本、圖片、聲音都不可放進程式庫。
window.GameScripts = (function () {
  'use strict';
  var PRE = 'gamescript:', VER = 'gamescriptver:', SND = 'gamesound:', PART = 'gamesoundpart:', FORM = 'gamescriptform:', LIVE = 'gamescriptlive:', DIR = 'gamescript/', BUCKET = 'game-images';
  var MAX = 60, CUT = 1e6, ONE = 1e7, ROOM = 6e7, ID = /^[A-Za-z0-9-]{1,60}$/, PATH = /^gamescript\/[A-Za-z0-9-]{1,90}\.(jpg|png|webp)$/, AT = /^audio\/[\w.+-]+$/, FILE = /^(audio\/[\w.+-]+|image\/(jpeg|png|webp)|model\/gltf-binary)$/, P = window.GamePlay;
  var tab = function () { return DB.client.from('app_settings'); }, box = function () { return DB.client.storage.from(BUCKET); };
  var must = function (r) { if (r.error) throw r.error; return r.data; };
  var str = function (v, n) { return String(v == null ? '' : v).slice(0, n); }, arr = function (v) { return Array.isArray(v) ? v : []; };
  var uid = function (p) { return p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };

  // ── 雲端 ──
  // 劇本的內容（版本也是同一種格式）。不管從雲端或備份檔來，都整理成一樣
  function body(v) {
    v = v || {};
    var tracks = arr(v.tracks).filter(function (t) { return t && ID.test(t.id || ''); }).slice(0, MAX).map(function (t) { var n = Number(t.vol); return { id: t.id, name: str(t.name, 120), kind: t.kind === 'sfx' ? 'sfx' : 'music', loop: t.loop !== false, vol: t.vol != null && n >= 0 && n <= 100 ? n : 70 }; });
    var is = function (k) { return function (m) { return tracks.some(function (t) { return t.id === m && t.kind === k; }); }; };
    var play = P.clean(v.play), files = {}; if (play) new Set(P.refs(play)).forEach(function (i) { var f = (v.files || {})[i]; if (f) files[i] = { name: str(f.name, 120), type: FILE.test(f.type) ? f.type : '', size: Number(f.size) || 0 }; });
    return Object.assign({ note: str(v.note, 5000), tracks: tracks, scenes: arr(v.scenes).slice(0, MAX).map(function (s, i) {
      s = s || {};
      return { id: ID.test(s.id || '') ? s.id : 's' + i, title: str(s.title, 100), img: PATH.test(s.img || '') ? s.img : '', music: s.music === 'stop' || is('music')(s.music) ? s.music : 'keep', sfx: [...new Set(arr(s.sfx))].filter(is('sfx')), text: str(s.text, 20000) };
    }) }, play ? { play: play, files: P.sorted(files) } : {});
  }
  function clean(id, v) { v = v || {}; return Object.assign({ id: id, title: str(v.title, 100), game: str(v.game, 100), at: Number(v.at) || 0 }, body(v)); }
  function cleanVer(script, id, v) { v = v || {}; return Object.assign({ id: id, script: script, name: str(v.name, 60), at: Number(v.at) || 0 }, body(v)); }
  async function page(pre, cols) {
    var out = [];
    for (var n = 0; ; n += 1000) { var d = must(await tab().select(cols || 'key,value').like('key', pre + '%').order('key').range(n, n + 999)); out = out.concat(d); if (d.length < 1000) break; }
    return out.filter(function (r) { return r.key.startsWith(pre); });
  }
  var newest = function (a, b) { return b.at - a.at; };
  async function all() { return (await page(PRE)).map(function (r) { return clean(r.key.slice(PRE.length), r.value); }).sort(newest); }
  async function versions(id) { return (await page(VER + (id ? id + ':' : ''))).map(function (r) { var k = r.key.slice(VER.length).split(':'); return cleanVer(k[0], k[1], r.value); }).sort(newest); }
  async function save(key, o) { var v = Object.assign({}, o); delete v.id; delete v.script; must(await tab().upsert({ key: key, value: v })); }
  async function forms() { return (await page(FORM)).map(function (r) { return r.value; }).filter(P.isForm); }
  var write = function (c) { return save(PRE + c.id, c); }, writeVer = function (v) { return save(VER + v.script + ':' + v.id, v); };

  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  async function putImage(blob, path) { path = path || DIR + uid('i') + '.' + EXT[blob.type]; must(await box().upload(path, blob, { contentType: blob.type, upsert: true })); return path; }
  async function getImage(p) { return must(await box().download(p)); }

  var toData = function (blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(blob); }); };
  function toBlob(b64, type) { var b = atob(b64), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: type }); }
  var partKey = function (id, i) { return PART + id + ':' + String(i).padStart(4, '0'); };
  async function sounds() { return (await page(SND)).map(function (r) { var v = r.value || {}; return { id: r.key.slice(SND.length), type: FILE.test(v.type) ? v.type : 'audio/mpeg', n: Math.min(99, Number(v.n) || 0), size: Number(v.size) || 0 }; }); }
  async function putSound(id, type, b64) {
    var n = Math.ceil(b64.length / CUT);
    for (var i = 0; i < n; i++) must(await tab().upsert({ key: partKey(id, i), value: b64.slice(i * CUT, (i + 1) * CUT) }));
    // 說明最後才寫，上傳到一半中斷就不會被當成完整的檔案
    must(await tab().upsert({ key: SND + id, value: { type: type, n: n, size: b64.length } }));
  }
  async function getSound(id) { // 回傳 {type, b64}
    var r = must(await tab().select('key,value').eq('key', SND + id)).find(function (x) { return x.key === SND + id; }); if (!r) throw new Error('nosound');
    var out = '';
    for (var i = 0; i < r.value.n; i++) { var k = partKey(id, i), p = must(await tab().select('key,value').eq('key', k)).find(function (x) { return x.key === k; }); if (!p) throw new Error('nosound'); out += p.value; }
    return { type: FILE.test(r.value.type) ? r.value.type : 'audio/mpeg', b64: out };
  }
  var used = function (c) { return c.tracks.map(function (t) { return t.id; }).concat(P.refs(c.play)); }; // 一份劇本用到的聲音、圖片、模型檔
  async function dropSound(id) { must(await tab().delete().eq('key', SND + id)); must(await tab().delete().like('key', PART + id + ':%')); }
  // l：剛剛拿掉的內容（劇本或版本）。重新讀雲端，確認其他劇本和版本都沒用到，才刪圖片和聲音。讀取失敗就先留著
  async function sweep(l) {
    try {
      var left = (await all()).concat(await versions()), pick = function (x, f) { return new Set(x.flatMap(f)); };
      var img = function (c) { return c.scenes.map(function (s) { return s.img; }).filter(Boolean); }, snd = used;
      var ui = pick(left, img), us = pick(left, snd), gone = [...pick(l, img)].filter(function (p) { return !ui.has(p); });
      if (gone.length) must(await box().remove(gone));
      for (var s of pick(l, snd)) if (!us.has(s)) await dropSound(s);
    } catch (e) { console.error(e); }
  }

  // ── 備份與還原：圖片和聲音各存一份，編號不變，所以還原時各版本照樣對得上 ──
  async function backup() {
    var o = { scripts: await all(), versions: await versions(), forms: await forms(), images: {}, sounds: {} }, miss = 0, every = o.scripts.concat(o.versions);
    for (var p of new Set(every.flatMap(function (c) { return c.scenes.map(function (s) { return s.img; }); }).filter(Boolean))) { try { o.images[p] = await toData(await getImage(p)); } catch (e) { console.error(e); miss++; } }
    for (var t of new Set(every.flatMap(used))) { try { o.sounds[t] = await getSound(t); } catch (e) { console.error(e); miss++; } }
    return { data: o, missing: miss };
  }
  function parse(g) { // 格式不對回傳 null
    g = g || {}; var i, B = /^[A-Za-z0-9+/=]+$/, images = g.images || {}, snds = g.sounds || {};
    if (arr(g.scripts).some(function (c) { return !c || !ID.test(c.id); }) || arr(g.versions).some(function (v) { return !v || !ID.test(v.id) || !ID.test(v.script); })) return null;
    for (i in images) if (!PATH.test(i) || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(images[i])) return null;
    for (i in snds) if (!ID.test(i) || !snds[i] || !FILE.test(snds[i].type) || !B.test(snds[i].b64)) return null;
    if (arr(g.forms).some(function (f) { return !P.isForm(f); })) return null;
    return { forms: arr(g.forms), scripts: arr(g.scripts).map(function (c) { return clean(c.id, c); }), versions: arr(g.versions).map(function (v) { return cleanVer(v.script, v.id, v); }), images: images, sounds: snds };
  }
  async function restore(g, step) {
    var n = 0;
    for (var p in g.images) { step('上傳劇本圖片 ' + (++n)); var m = g.images[p].match(/^data:([^;]+);base64,(.+)$/); await putImage(toBlob(m[2], m[1]), p); }
    n = 0; for (var i in g.sounds) { step('上傳劇本聲音 ' + (++n)); await putSound(i, g.sounds[i].type, g.sounds[i].b64); }
    step('匯入遊戲劇本');
    for (var f of g.forms) await save(FORM + f.gameId, f);
    for (var v of g.versions) await writeVer(v);
    for (var c of g.scripts) await write(c);
  }

  var api = { all: all, backup: backup, parse: parse, restore: restore };
  var $ = function (i) { return document.getElementById(i); };
  if (!$('sc')) return api; // 設定與備份頁只用上面的雲端功能

  // ── 畫面。X 由 game.js 提供：games()、inScope(r)、pick()、data()、toast() ──
  var X = null, L = [], V = [], cur = null, urls = {}, signedAt = 0, seq = 0, queue = Promise.resolve(), waiting = 0, typing = {}, listen = null, blobs = {}, F = {}, live = {}, gate = {}, ui = {}, found = null;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var two = function (n) { return String(n).padStart(2, '0'); }, when = function (t) { var d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()); };
  var lines = function (c) { return c.scenes.reduce(function (n, s) { return n + s.text.split('\n').filter(function (l) { return l.trim(); }).length; }, 0); };
  var size = function (c) { return c.play ? P.size(c.play) : c.scenes.length + ' 幕，' + lines(c) + ' 行台詞'; };
  var same = function (a, b) { var f = function (x) { x = body(x); if (x.play) { x.play.versionName = ''; delete x.files; } return JSON.stringify(x); }; return f(a) === f(b); };
  var gone = function () { return new Error('gone'); };
  function fail(e) { console.error(e); X.toast(e && e.message === 'gone' ? '這份劇本已經被刪除，請重新整理' : '沒有存成功，請確認網路後再試一次'); }
  async function sign(l) { l = [...new Set(l)].filter(function (p) { return p && !urls[p]; }); for (var i = 0; i < l.length; i += 200) must(await box().createSignedUrls(l.slice(i, i + 200), 21600)).forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; }); }
  var pics = function (l) { return l.flatMap(function (c) { return c.scenes.map(function (s) { return s.img; }); }); };
  async function load() {
    var l = await all(), fs = l.some(function (c) { return c.play; }) ? await forms() : []; if (Date.now() - signedAt > 5 * 36e5) { urls = {}; signedAt = Date.now(); }
    try { await sign(pics(l)); } catch (e) { console.error(e); } // 圖片讀不到時，文字照樣能用
    L = l; fs.forEach(function (f) { F[f.gameId] = f; });
  }

  // 一次存一筆，改之前先讀最新的一份，兩台裝置同時開著也不會整份蓋掉。quiet：打字時不重畫
  function change(fn, quiet, id) {
    id = id || cur.id; waiting++; saved();
    var job = queue.then(async function () {
      var c = clean(id, await latest(id)); fn(c); c = clean(id, c); await write(c);
      var i = L.findIndex(function (x) { return x.id === id; }); if (i >= 0) L[i] = c;
      if (cur && cur.id === id) { cur = c; quiet ? drawVers() : drawOne(); }
      return c;
    });
    queue = job.catch(function () {}).then(function () { waiting--; saved(); });
    return job;
  }
  async function latest(id) { var r = must(await tab().select('key,value').eq('key', PRE + id)).find(function (x) { return x.key === PRE + id; }); if (!r) throw gone(); return r.value; }
  function saved() { if ($('scSaved')) $('scSaved').textContent = waiting || Object.keys(typing).length ? '儲存中…' : '已自動儲存'; }
  // 打字停下來 0.8 秒就自動存
  function type(key, fn) {
    if (typing[key]) clearTimeout(typing[key].t);
    var id = cur.id, go = function () { delete typing[key]; return change(fn, true, id).catch(function (e) { fail(e); if ($('scSaved')) $('scSaved').textContent = '還沒存到，請再改一次'; throw e; }); };
    typing[key] = { t: setTimeout(function () { go().catch(function () {}); }, 800), go: go }; saved();
  }
  // 有任何一筆沒存到就丟出錯誤，保存版本和換回版本才不會用到舊內容
  async function flush() { var l = Object.keys(typing).map(function (k) { clearTimeout(typing[k].t); return typing[k].go(); }); await Promise.all(l); await queue; }

  // h：null 表示離開劇本；'' 是清單；其他是劇本編號
  async function show(h, x) {
    X = x; hush(); var me = ++seq; flush().catch(function () {});
    if (h === null) { cur = null; return; }
    if (!h) { cur = null; drawList(); return; }
    cur = L.find(function (c) { return c.id === h; }) || null; if (!cur) { $('sc').innerHTML = '<p class="none">找不到這份劇本，可能已經刪除。</p><a class="btn" href="#script">返回劇本</a>'; return; }
    V = null; drawOne(true); scrollTo(0, 0); if (cur.play) loadLive(cur.play.gameId); await loadVers(me);
  }
  async function loadVers(me) {
    var id = cur.id;
    try { var v = await versions(id); if (me && me !== seq || !cur || cur.id !== id) return; V = v; } catch (e) { console.error(e); if (!cur || cur.id !== id) return; V = false; }
    drawVers();
  }
  function drawList() {
    var l = L.filter(X.inScope);
    $('sc').innerHTML = '<div class="bar"><button class="go" data-do="new">新增劇本</button><button data-do="import">匯入劇本</button></div><div class="scripts">' + (l.map(function (c) {
      var u = urls[pics([c]).find(Boolean)];
      return '<a class="card" href="#script=' + esc(c.id) + '">' + (u ? '<img loading="lazy" src="' + esc(u) + '" alt="">' : '<span class="blank">還沒有圖</span>') + '<div><strong>' + esc(c.title || '沒有名稱') + '</strong><span>' + esc([c.game, size(c)].filter(Boolean).join('，')) + '</span></div></a>';
    }).join('') || '<p class="none">' + '這款遊戲還沒有劇本。按「新增劇本」從頭寫，或按「匯入劇本」。' + '</p>') + '</div>';
  }
  function options(list, on) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === on ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  function drawOne(fresh) {
    if (cur.play) return drawPlay(fresh);
    var c = cur, f = document.activeElement, keep = [], of = function (k) { return c.tracks.filter(function (t) { return t.kind === k; }); };
    // 重畫時，還沒存的字和游標位置要留著
    if (!fresh) document.querySelectorAll('#sc [data-k]').forEach(function (e) { if (typing[e.dataset.k] || e === f) keep.push([e.dataset.k, e.value, e === f ? e.selectionStart : -1, !!typing[e.dataset.k]]); });
    var verName = !fresh && $('scName') ? $('scName').value : '';
    var track = function (t) {
      return '<div class="track" data-t="' + esc(t.id) + '"><strong>' + esc(t.name) + '</strong><label class="vol">音量<input type="range" min="0" max="100" step="5" value="' + t.vol + '" data-vol></label>'
        + (t.kind === 'music' ? '<label class="ck"><input type="checkbox" data-loop' + (t.loop ? ' checked' : '') + '>重複播放</label>' : '') + '<div class="acts"><button data-do="hear">試聽</button><button data-do="swap">換檔案</button><button data-do="untrack">移除</button></div></div>';
    };
    $('sc').innerHTML = '<div class="top"><a class="btn" href="#script">返回劇本</a><span id="scSaved" role="status"></span><button data-do="kill">刪除劇本</button></div><div class="cols"><div class="set">'
      + '<div><label for="scT">劇本名稱</label><input id="scT" data-k="title" maxlength="100" autocomplete="off" value="' + esc(c.title) + '"></div>'
      + '<div><label for="scG">哪一款遊戲</label><select id="scG">' + options([['', '還沒選']].concat([...new Set(X.games().concat(c.game).filter(Boolean))].map(function (g) { return [g, g]; })), c.game) + '</select></div>'
      + '<section><h3>版本</h3><p class="none" id="scNow"></p><div class="bar"><input id="scName" maxlength="60" autocomplete="off" aria-label="這一版的名稱"><button class="go" data-do="keep">保存這一版</button></div><div id="scVers"></div></section>'
      + '<section><h3>背景音樂</h3>' + (of('music').map(track).join('') || '<p class="none">還沒有音樂。</p>') + '<button data-do="addmusic">加音樂</button></section>'
      + '<section><h3>音效</h3>' + (of('sfx').map(track).join('') || '<p class="none">例如開門聲、答對的聲音。</p>') + '<button data-do="addsfx">加音效</button></section>'
      + '<section><label for="scN">筆記</label><textarea id="scN" data-k="note" placeholder="故事大綱、還沒決定的事">' + esc(c.note) + '</textarea></section></div><div class="scenes">'
      + c.scenes.map(function (s, i) {
        var u = urls[s.img], p = 'sc-' + esc(s.id);
        return '<section class="scene" data-s="' + esc(s.id) + '"><div class="pic">' + (u ? '<img src="' + esc(u) + '" alt="第 ' + (i + 1) + ' 幕的圖片">' : '<span class="blank">' + (s.img ? '圖片讀不到' : '還沒有圖') + '</span>') + '<div class="acts"><button data-do="pic">' + (s.img ? '換圖片' : '放圖片') + '</button>' + (s.img ? '<button data-do="nopic">拿掉圖片</button>' : '') + '</div></div><div class="txt">'
          + '<div><label for="' + p + 't">第 ' + (i + 1) + ' 幕</label><input id="' + p + 't" data-k="title@' + esc(s.id) + '" maxlength="100" autocomplete="off" placeholder="這一幕的名稱" value="' + esc(s.title) + '"></div>'
          + '<div><label for="' + p + 'x">台詞（一行一句）</label><textarea id="' + p + 'x" data-k="text@' + esc(s.id) + '" spellcheck="false" placeholder="旁白：門慢慢打開了&#10;（玩家走進走廊）&#10;角色名字：你終於來了">' + esc(s.text) + '</textarea></div>'
          + '<div><label for="' + p + 'm">背景音樂</label><select id="' + p + 'm" data-music>' + options([['keep', i ? '接續上一幕' : '沒有音樂'], ['stop', '停止音樂']].concat(of('music').map(function (t) { return [t.id, '播放：' + t.name]; })), s.music) + '</select></div>'
          + (of('sfx').length ? '<fieldset><legend>這一幕的音效</legend><div class="chips">' + of('sfx').map(function (t) { return '<button class="chip" data-do="sfx" data-v="' + esc(t.id) + '" aria-pressed="' + s.sfx.includes(t.id) + '">' + esc(t.name) + '</button>'; }).join('') + '</div></fieldset>' : '')
          + '<div class="acts"><button data-do="up"' + (i ? '' : ' disabled') + '>往上移</button><button data-do="down"' + (i < c.scenes.length - 1 ? '' : ' disabled') + '>往下移</button><button data-do="rm">刪除這一幕</button></div></div></section>';
      }).join('') + '<button class="add" data-do="scene"' + (c.scenes.length < MAX ? '' : ' disabled') + '>新增一幕</button></div></div>';
    keep.forEach(function (k) { var e = [...document.querySelectorAll('#sc [data-k]')].find(function (x) { return x.dataset.k === k[0]; }); if (!e) return; if (k[3]) e.value = k[1]; if (k[2] !== -1) { e.focus({ preventScroll: true }); if (k[2] != null) e.setSelectionRange(k[2], k[2]); } });
    $('scName').value = verName; saved(); drawVers();
  }
  var nextName = function () { var n = (V || []).reduce(function (m, v) { var x = v.name.match(/^第 (\d+) 版/); return x ? Math.max(m, +x[1]) : m; }, 0); return '第 ' + (n + 1) + ' 版'; };
  function drawVers() {
    if (!cur || !$('scVers')) return; drawLive();
    if (!V) { $('scNow').textContent = V === false ? '讀不到版本，請重新整理。' : '讀取中…'; $('scVers').innerHTML = ''; return; }
    var eq = V.find(function (v) { return same(v, cur); });
    $('scNow').textContent = eq ? '現在的內容就是「' + eq.name + '」。' : '現在的內容還沒有保存成版本。';
    $('scName').placeholder = nextName();
    $('scVers').innerHTML = V.map(function (v) { var on = isLive(v); return '<div class="ver" data-ver="' + esc(v.id) + '"><strong>' + esc(v.name) + '</strong>' + (on ? '<b class="on">遊戲正在用這一版</b>' : '') + '<span>' + when(v.at) + '，' + size(v) + '</span><div class="acts">' + (v.play && !on ? '<button data-do="golive">給遊戲用</button>' : '') + '<button data-do="look">看內容</button>' + (v === eq ? '' : '<button data-do="back">換回這一版</button>') + '<button data-do="drop">刪除</button></div></div>'; }).join('');
  }

  // ── 版本 ──
  async function keep(name) { // 把現在的內容存成版本；跟某一版一樣就不重複存
    await flush(); var c = clean(cur.id, await latest(cur.id)), v = await versions(c.id), eq = v.find(function (x) { return same(x, c); });
    V = v; if (eq) return { ver: eq, old: true };
    var n = Object.assign({ id: uid('v'), script: c.id, name: name || nextName(), at: Date.now() }, body(c)); await writeVer(n); V = [n].concat(v); return { ver: n };
  }
  function look(v) {
    if (v.play) {
      var f = F[v.play.gameId], d = f ? P.diff(f, v.play, v.files, cur.play, cur.files) : [];
      $('verT').textContent = v.name; $('verB').innerHTML = !f ? '<p class="none">讀不到這款遊戲的欄位表，請再匯入一次劇本檔。</p>' : '<h3>和現在不同的地方</h3>' + (d.length ? '<dl class="diff">' + d.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd><span>這一版</span>' + esc(x[1]) + '</dd><dd><span>現在</span>' + esc(x[2]) + '</dd>'; }).join('') + '</dl>' : '<p class="none">沒有，和現在的內容一樣。</p>') + '<h3>這一版的全部內容</h3>' + (v.note ? '<p class="pre">' + esc(v.note) + '</p>' : '') + P.text(f, v.play, v.files);
      $('verD').showModal(); $('verD').scrollTop = 0; return;
    }
    var name = function (id) { return (v.tracks.find(function (t) { return t.id === id; }) || {}).name || ''; };
    $('verT').textContent = v.name; $('verB').innerHTML = (v.note ? '<p class="pre">' + esc(v.note) + '</p>' : '') + v.scenes.map(function (s, i) {
      var m = [s.music === 'stop' ? '停止音樂' : name(s.music) && '音樂：' + name(s.music), s.sfx.length && '音效：' + s.sfx.map(name).join('、')].filter(Boolean).join('，');
      return '<section><h3>第 ' + (i + 1) + ' 幕　' + esc(s.title) + '</h3>' + (urls[s.img] ? '<img src="' + esc(urls[s.img]) + '" alt="">' : '') + '<p class="pre">' + (esc(s.text) || '還沒有台詞') + '</p>' + (m ? '<p class="none">' + esc(m) + '</p>' : '') + '</section>';
    }).join('') || '<p class="none">這一版沒有內容。</p>';
    $('verD').showModal(); $('verD').scrollTop = 0;
  }

  // ── 圖片、聲音 ──
  // 縮小並重新轉檔，同時去掉照片裡的拍攝地點。PNG、WebP 可能有透明背景，要保留
  async function shrink(f, max) {
    var m = await createImageBitmap(f), k = Math.min(1, (max || 1920) / Math.max(m.width, m.height)), c = document.createElement('canvas'), clear = /png|webp/.test(f.type);
    c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k)); var g = c.getContext('2d');
    var make = function (t) { return new Promise(function (ok) { c.toBlob(ok, t, .88); }); };
    if (!clear) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(m, 0, 0, c.width, c.height); m.close();
    var b = await make(clear ? 'image/webp' : 'image/jpeg');
    if (!b || b.size > 5e6) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); b = await make('image/jpeg'); }
    if (!b) throw new Error('圖片轉檔失敗'); return b;
  }
  function choose(accept, multiple, fn) { var i = $('scF'); i.value = ''; i.accept = accept; i.multiple = multiple; i.onchange = function () { var l = [...i.files]; if (l.length) fn(l); }; i.click(); }
  async function setPic(id, sid, f) {
    var b, p; X.toast('圖片處理中…'); try { b = await shrink(f); } catch (e) { return X.toast('這張圖打不開，請換 JPG 或 PNG'); }
    try {
      p = await putImage(b); await sign([p]).catch(console.error); var old = [];
      await change(function (c) { var s = c.scenes.find(function (x) { return x.id === sid; }); if (!s) throw gone(); old = [body({ scenes: [s] })]; s.img = p; }, false, id);
      X.toast('圖片放好了'); sweep(old);
    } catch (e) { if (p) box().remove([p]).catch(console.error); fail(e); }
  }
  async function addSound(id, kind, files, swap) {
    var n = 0, note = '', used; try { used = (await sounds()).reduce(function (s, x) { return s + x.size; }, 0); } catch (e) { return fail(e); }
    for (var f of files) {
      if (!/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name) && !AT.test(f.type)) { note = '「' + f.name + '」不是聲音檔。'; continue; }
      if (f.size > ONE) { note = '「' + f.name + '」超過 10 MB，請換成比較短的，或轉成 MP3。'; continue; }
      if (used + f.size * 1.34 > ROOM) { note = '遊戲劇本的聲音空間滿了，請先移除不用的聲音或舊版本。'; break; }
      var t = { id: uid('a'), name: f.name.replace(/\.[^.]+$/, '').slice(0, 120), kind: kind, loop: true, vol: 70 }, old = [];
      try {
        X.toast('上傳「' + t.name + '」…'); var b64 = (await toData(f)).split(',')[1] || ''; if (!b64) { note = '「' + f.name + '」是空的。'; continue; }
        await putSound(t.id, AT.test(f.type) ? f.type : 'audio/mpeg', b64); used += b64.length; blobs[t.id] = f;
        await change(function (c) {
          if (!swap) { if (c.tracks.length >= MAX) throw new Error('many'); return c.tracks.push(t); }
          var o = c.tracks.find(function (x) { return x.id === swap; }); if (!o) throw gone(); old = [body({ tracks: [o] })];
          // 換檔案：音量和每一幕的設定都照舊，只換聲音
          o.id = t.id; o.name = t.name; c.scenes.forEach(function (s) { if (s.music === swap) s.music = t.id; s.sfx = s.sfx.map(function (x) { return x === swap ? t.id : x; }); });
        }, false, id); n++; if (old.length) sweep(old);
      } catch (e) { console.error(e); dropSound(t.id).catch(console.error); note = e.message === 'many' ? '一份劇本最多 ' + MAX + ' 個聲音。' : '「' + f.name + '」沒有存成功，請確認網路後再試一次。'; }
    }
    X.toast((n ? '放好 ' + n + ' 個聲音。' : '') + note);
  }
  function hush() { if (!listen) return; listen.a.pause(); URL.revokeObjectURL(listen.a.src); listen = null; document.querySelectorAll('#sc [data-do=hear]').forEach(function (b) { b.textContent = '試聽'; }); }
  async function hear(t, b) {
    if (listen && listen.id === t.id) return hush(); hush(); b.textContent = '讀取中…';
    try { if (!blobs[t.id]) { var s = await getSound(t.id); blobs[t.id] = toBlob(s.b64, s.type); } } catch (e) { console.error(e); b.textContent = '試聽'; return X.toast('聲音讀不到，請確認網路，或按「換檔案」再放一次。'); }
    hush(); if (!b.isConnected) return;
    listen = { id: t.id, a: new Audio(URL.createObjectURL(blobs[t.id])) }; listen.a.volume = t.vol / 100; listen.a.onended = hush; b.textContent = '停止';
    listen.a.play().catch(function () { hush(); X.toast('這個檔案放不出來，請換成 MP3。'); });
  }

  // ── 遊戲劇本檔：一格一格修改、給遊戲用 ──
  var LINK = /^https:\/\/([a-z0-9-]+)\.supabase\.co/, isLive = function (v) { var l = v.play && live[v.play.gameId]; return !!l && l.ver === v.id && l.script === v.script; };
  function drawPlay(fresh) {
    var c = cur, f = F[c.play.gameId], name = !fresh && $('scName') ? $('scName').value : '';
    $('sc').innerHTML = '<div class="top"><a class="btn" href="#script">返回劇本</a><span id="scSaved" role="status"></span><button data-do="kill">刪除劇本</button></div><div class="cols"><div class="set">'
      + '<div><label for="scT">劇本名稱</label><input id="scT" data-k="title" maxlength="100" autocomplete="off" value="' + esc(c.title) + '"></div>'
      + '<section id="scLive"></section>'
      + '<section><h3>版本</h3><p class="none" id="scNow"></p><div class="bar"><input id="scName" maxlength="30" autocomplete="off" aria-label="這一版的名稱"><button class="go" data-do="keep">保存這一版</button></div><div id="scVers"></div></section>'
      + '<section><h3>下載</h3><p class="none">可以交給 AI 修改，再用「匯入劇本」放回來。</p><button data-do="pdown">下載現在的劇本檔</button></section>'
      + '<section><label for="scN">筆記</label><textarea id="scN" data-k="note" placeholder="還沒決定的事，不會給遊戲">' + esc(c.note) + '</textarea></section></div><div class="scenes" id="scPlay"></div></div>';
    $('scName').value = name; saved(); drawVers(); drawPart();
    if (!f) $('scPlay').innerHTML = '<p class="none">讀不到這款遊戲的欄位表，請再匯入一次劇本檔。</p>';
  }
  function drawPart() { var f = F[cur.play.gameId]; if (!f) return; $('scPlay').innerHTML = P.draw(f, cur.play, cur.files, ui); paint(); }
  // 放進劇本的圖片，讀出來顯示
  function paint() { document.querySelectorAll('#scPlay img[data-img]:not([src])').forEach(async function (m) { try { m.src = URL.createObjectURL(await blobOf(m.dataset.img)); m.onload = function () { URL.revokeObjectURL(m.src); }; } catch (e) { console.error(e); m.alt = '圖片讀不到'; } }); }
  async function blobOf(id) { if (!blobs[id]) { var s = await getSound(id); blobs[id] = toBlob(s.b64, s.type); } return blobs[id]; }
  var cellOf = function (c, key) { return P.cells(F[c.play.gameId], c.play).find(function (x) { return x.key === key; }); };
  // 只重畫這一格，其他正在打的字不會受影響
  function redraw(key) { var b = [...document.querySelectorAll('#scPlay .pf')].find(function (x) { return x.dataset.cell === key; }), c = cur && cur.play && cellOf(cur, key); if (!b || !c) return; var t = document.createElement('div'); t.innerHTML = P.field(F[cur.play.gameId], cur.files, c, ui.part === 'sounds' && c.g === 'characters'); b.replaceWith(t.firstChild); paint(); }
  var setCell = function (key, v) { return function (c) { var x = cellOf(c, key); if (!x) throw gone(); P.put(x.row, x.f.path, v); }; };
  function edit(el) {
    var box = el.closest('.pf'), key = box.dataset.cell, c = cellOf(cur, key), err = box.querySelector('.err'), v; if (!c) return;
    try { v = P.read(c, el); } catch (e) { err.textContent = e.message; if (typing[key]) { clearTimeout(typing[key].t); delete typing[key]; saved(); } return; }
    err.textContent = ''; var was = P.get(c.row, c.f.path), swap = /^file:/.test(was), many = 'i' in el.dataset;
    // 先改畫面用的這一份，連續改同一格的幾個數字才不會互相蓋掉
    P.put(c.row, c.f.path, v); box.querySelector('.undo').hidden = JSON.stringify(v) === JSON.stringify(c.f.default);
    if (c.f.path === 'name' && c.g !== 'common') { var n = document.querySelector('#scPlay .items [aria-pressed=true]'); if (n && ui.part !== 'sounds') n.textContent = v || c.id; }
    if (el.tagName !== 'SELECT') return type(key, setCell(key, v));
    change(setCell(key, v), true).then(function () { if (many || swap || el.parentNode.querySelector('.acts')) redraw(key); if (swap) sweep([{ scenes: [], tracks: [], play: was }]); }).catch(fail);
  }
  var PICK = { image: 'image/*', model: '.glb', figure: 'image/*,.glb', sound: 'audio/*,.mp3,.m4a,.wav', music: 'audio/*,.mp3,.m4a' };
  async function ready(f, kind) { // 檢查並整理成可以放進劇本的檔案；不行就丟出說明
    var no = function (t) { var e = new Error(t); e.say = t; return e; }, b, type;
    if (/\.glb$/i.test(f.name) && /model|figure/.test(kind)) { b = new Blob([await f.arrayBuffer()], { type: 'model/gltf-binary' }); if (await b.slice(0, 4).text() !== 'glTF') throw no('這不是 GLB 模型檔。'); }
    else if (/image|figure/.test(kind)) { try { b = await shrink(f, 1024); } catch (e) { throw no('這張圖打不開，請換 JPG 或 PNG。'); } }
    else if (kind === 'model') throw no('3D 模型要用 .glb 檔。');
    else { type = AT.test(f.type) ? f.type : 'audio/mpeg'; if (!AT.test(f.type) && !/\.(mp3|m4a|wav|ogg)$/i.test(f.name)) throw no('這不是聲音檔，請換成 MP3。'); b = new Blob([await f.arrayBuffer()], { type: type }); }
    if (!b.size) throw no('這個檔案是空的。'); if (b.size > 4e6) throw no('這個檔案超過 4 MB，手機會讀不動，請換小一點的。');
    return b;
  }
  async function room(n) { if ((await sounds()).reduce(function (s, x) { return s + x.size; }, 0) + n * 1.34 > ROOM) { var e = new Error('full'); e.say = '遊戲劇本的檔案空間滿了，請先刪除不用的舊版本。'; throw e; } }
  async function setFile(key, file) {
    var id = cur.id, c = cellOf(cur, key), fid = uid('f'), up = false, was = P.get(c.row, c.f.path);
    try {
      X.toast('檔案處理中…'); var b = await ready(file, c.f.type); await room(b.size); up = true; await putSound(fid, b.type, (await toData(b)).split(',')[1]); blobs[fid] = b;
      await change(function (x) { setCell(key, 'file:' + fid)(x); x.files[fid] = { name: file.name.slice(0, 120), type: b.type, size: b.size }; }, true, id);
      redraw(key); X.toast('放好了'); if (/^file:/.test(was)) sweep([{ scenes: [], tracks: [], play: was }]);
    } catch (e) { if (up) dropSound(fid).catch(console.error); if (e.say) { X.toast(e.say); } else fail(e); }
  }

  // ── 給遊戲用：把一個版本放到不用登入就讀得到的那一格 ──
  async function readLive(g) { var r = must(await tab().select('key,from:value->from').eq('key', LIVE + g)).find(function (x) { return x.key === LIVE + g; }); live[g] = r ? Object.assign({ script: '', ver: '', name: '', at: 0 }, r.from) : null; return live[g]; }
  async function loadLive(g) {
    try { await readLive(g); } catch (e) { console.error(e); live[g] = false; }
    await checkGate(); drawVers();
  }
  // 遊戲讀劇本的窗口開好了沒：問一個不存在的遊戲，有回答就是開好了
  async function checkGate() { try { var r = await DB.client.rpc('active_game_script', { p_game: '-' }); gate.ok = !r.error ? true : r.error.code === 'PGRST202' || r.status === 404 ? false : null; } catch (e) { gate.ok = null; } }
  function drawLive() {
    var b = $('scLive'); if (!b || !cur || !cur.play) return; var l = live[cur.play.gameId], h = '<h3>遊戲正在用的版本</h3>', m = (DB.client.supabaseUrl || SUPABASE_URL).match(LINK);
    if (l === undefined) { b.innerHTML = h + '<p class="none">讀取中…</p>'; return; }
    h += '<p>' + (l === false ? '讀不到，請重新整理。' : l ? '「' + esc(l.name) + '」' + (l.script !== cur.id ? '（另一份劇本）' : '') + '，' + when(l.at) + ' 放上去。' : '遊戲內建的原版。') + '</p>'
      + '<button class="go" data-do="golive">把現在的內容給遊戲用</button>' + (l ? '<button data-do="nolive">改回遊戲內建的原版</button>' : '')
      + '<p class="none">給遊戲用的這一份，不用登入就讀得到。不要寫真實姓名、電話，也不要放家人照片。個性、祕密這些設定不會放上去。</p>';
    if (gate.ok === false) h += '<div class="gate"><strong>還差一次設定，遊戲才讀得到</strong><ol><li>按「複製設定文字」。</li><li>打開 Supabase，登入放這個網站資料的帳號。</li><li>在空白處貼上，按「Run（執行）」。</li></ol><div class="acts"><button data-do="gcopy">複製設定文字</button>' + (m ? '<a class="btn" target="_blank" rel="noopener" href="https://supabase.com/dashboard/project/' + esc(m[1]) + '/sql/new">打開 Supabase</a>' : '') + '<button data-do="gcheck">我做好了，檢查</button></div></div>';
    b.innerHTML = h;
  }
  async function goLive(v) {
    var g = v.play.gameId, f = F[g], s = await P.pack(v.play, f, getSound, true, v.name), n = JSON.stringify(s).length, e;
    if (n > 8e6) { e = new Error('big'); e.say = '這一版有 ' + (n / 1e6).toFixed(1) + ' MB，太大了，手機讀不動。請把自己放的檔案換小一點。'; throw e; }
    var from = { script: v.script, ver: v.id, name: v.name, at: Date.now() };
    must(await tab().upsert({ key: LIVE + g, value: { script: s, from: from } })); live[g] = from; await checkGate();
    return n > 3e6 ? '不過這一版有 ' + (n / 1e6).toFixed(1) + ' MB，手機會等比較久。' : '';
  }
  async function download() {
    await flush(); var c = clean(cur.id, await latest(cur.id)), d = new Date(), s = await P.pack(c.play, F[c.play.gameId], getSound, false, c.play.versionName), a = document.createElement('a');
    if (c.note) s.note = c.note.slice(0, 500);
    a.href = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' })); a.download = (c.title || '劇本').replace(/[\\/:*?"<>|]/g, '_') + '_劇本_' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }
  // 遊戲劇本檔專用的按鈕；回傳 true 表示處理好了
  async function playClick(d, b, v) {
    var id = cur.id, g = cur.play.gameId, box = b.closest('.pf'), key = box && box.dataset.cell;
    if (d === 'pgo') { await flush(); if (!cur || cur.id !== id) return true; hush(); var part = b.dataset.part, item = b.dataset.item; if (part) { ui.part = part; ui.item = ''; } else ui.item = item; drawPart(); var q = document.querySelector('#scPlay [data-do=pgo][aria-pressed=true]' + (part ? '' : '[data-item]')); if (q) q.focus({ preventScroll: true }); return true; }
    if (d === 'phear') { await hear({ id: b.dataset.id, vol: 80 }, b); return true; }
    if (d === 'porig') { await flush(); var c = cellOf(cur, key), was = P.get(c.row, c.f.path); await change(setCell(key, JSON.parse(JSON.stringify(c.f.default))), true, id); if (c.f.path === 'name' && ui.part !== 'sounds') drawPart(); else redraw(key); if (/^file:/.test(was)) sweep([{ scenes: [], tracks: [], play: was }]); return true; }
    if (d === 'pnpc') { await flush(); var n = F[g].newCharacter, k = uid('npc').slice(0, 34); await change(function (c) { if (c.play.characters.filter(function (x) { return x.id.startsWith(n.idPrefix); }).length < n.max) c.play.characters.push(P.blank(F[g], k)); }, true, id); ui.item = k; drawPart(); var i = document.querySelector('#scPlay .pf input'); if (i) { i.focus(); i.select(); } return true; }
    if (d === 'pdrop') { await flush(); var x = ui.item, old; await change(function (c) { old = c.play.characters.filter(function (r) { return r.id === x; }); c.play.characters = c.play.characters.filter(function (r) { return r.id !== x; }); }, true, id); ui.item = ''; drawPart(); sweep([{ scenes: [], tracks: [], play: old }]); return true; }
    if (d === 'pdown') { await download(); return true; }
    if (d === 'gcopy') { var r = await fetch('遊戲讀取劇本.sql', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); await navigator.clipboard.writeText(await r.text()); X.toast('已複製，接著打開 Supabase 貼上'); return true; }
    if (d === 'gcheck') { await checkGate(); drawLive(); X.toast(gate.ok ? '設定好了，遊戲讀得到了' : gate.ok === false ? '還沒有設定好，請再確認有按 Run' : '現在連不上，請稍後再試'); return true; }
    if (d === 'golive') { if (!v) v = (await keep($('scName').value.trim())).ver; var note = await goLive(v); if (cur && cur.id === id) { $('scName').value = ''; drawVers(); } X.toast('遊戲改用「' + v.name + '」了，' + (gate.ok === false ? '還要完成「還差一次設定」，遊戲才讀得到。' : '重新整理遊戲就會看到。') + note); return true; }
    if (d === 'nolive') { must(await tab().delete().eq('key', LIVE + g)); live[g] = null; drawVers(); X.toast('遊戲改回內建的原版了'); return true; }
    return false;
  }
  // 匯入 .json：可以是合在一起的匯入檔，也可以是劇本檔加欄位表
  async function readJson(list) {
    var no = function (t) { var e = new Error(t); e.say = t; return e; }, raw = null, form = null;
    for (var f of list) { var j; try { j = JSON.parse((await f.text()).replace(/^\uFEFF/, '')); } catch (e) { throw no('「' + f.name + '」讀不懂，檔案可能不完整。'); } if (j && j.format === 'game-script-pack') { raw = j.script; form = j.form; } else if (P.isForm(j)) form = j; else if (P.isPlay(j)) raw = j; else throw no('「' + f.name + '」不是遊戲的劇本檔。'); }
    if (form && !P.isForm(form)) throw no('匯入檔裡的欄位表不完整。'); if (!P.isPlay(raw)) throw no(form ? '這個只有欄位表，請連同劇本檔一起選。' : '這不是遊戲的劇本檔。');
    if (!form) { form = F[raw.gameId] || (await forms()).find(function (x) { return x.gameId === raw.gameId; }); if (!form) throw no('第一次匯入這款遊戲，請選檔名有「匯入資料庫用」的檔案，或同時選劇本檔和欄位表。'); }
    else { var had = F[form.gameId]; if (!form.names && had && had.names) form.names = had.names; }
    if (raw.gameId !== form.gameId) throw no('劇本和欄位表不是同一款遊戲。'); if (raw.formatVersion !== form.formatVersion) throw no('劇本和欄位表的格式版本不同，請選同一版的檔案。');
    return Object.assign(P.fit(raw, form), { form: form, note: String(raw.note || '') });
  }
  async function addPlay(r) {
    var g = X.games(), t = r.play.title, c = { id: uid('g'), title: t || '遊戲劇本', game: g.includes(t) ? t : X.pick() || t, note: r.note, at: Date.now(), scenes: [], tracks: [], play: r.play, files: {} }, up = [];
    try {
      for (var x of P.cells(r.form, r.play)) { // 劇本裡直接放的檔案，拿出來另外存
        var v = P.get(x.row, x.f.path), m = typeof v === 'string' && /image|model|figure|sound|music/.test(x.f.type) && v.match(P.DATA); if (!m) continue;
        var i = uid('f'), n = Math.round(m[2].length * .75); await room(n); up.push(i); await putSound(i, m[1], m[2]); P.put(x.row, x.f.path, 'file:' + i); c.files[i] = { name: x.f.label.slice(0, 40), type: m[1], size: n };
      }
      await save(FORM + r.form.gameId, r.form); F[r.form.gameId] = r.form; c = clean(c.id, c); await write(c);
    } catch (e) { up.forEach(function (i) { dropSound(i).catch(console.error); }); throw e; }
    L.unshift(c);
    await writeVer(Object.assign({ id: uid('v'), script: c.id, name: r.play.versionName || '匯入的內容', at: Date.now() }, body(c))).catch(console.error); // 匯入的內容先存成第一個版本
    return c;
  }

  // ── 新增：可以先從資料庫現有的謎題和角色台詞起稿，原本的資料不會動 ──
  function starter(game) {
    var D = X.data(), one = function (s) { return String(s || '').replace(/\s*\n\s*/g, ' ').replace(/[（(]/g, '「').replace(/[）)]/g, '」').trim(); };
    return D.puzzles.filter(function (p) { return p.game === game; }).reverse().map(function (p) {
      var who = D.character_puzzle.filter(function (r) { return r[1] === p.id; }).map(function (r) { return D.characters.find(function (c) { return c.id === r[0]; }); }).filter(Boolean);
      return { id: uid('s'), title: p.name, text: [p.place && '（地點：' + one(p.place) + '）', p.play && '（玩法：' + one(p.play) + '）'].concat(who.flatMap(function (c) { return String(c.lines || '').split('\n').filter(function (l) { return l.trim(); }).map(function (l) { return c.name + '：' + l.trim(); }); })).filter(Boolean).join('\n') };
    });
  }
  function openNew() {
    var g = X.games(); $('nG').innerHTML = options([['', '還沒選']].concat(g.map(function (x) { return [x, x]; })), X.pick()); $('nT').value = ''; $('nM').textContent = ''; fromDb(); $('newD').showModal();
  }
  function fromDb() { var n = starter($('nG').value).length; $('nRow').hidden = !n; $('nFrom').checked = !!n; $('nFromT').textContent = '先放進這款遊戲的 ' + n + ' 個謎題和角色台詞，一個謎題一幕'; }
  $('nG').onchange = fromDb;
  $('newF').onsubmit = async function (e) {
    e.preventDefault(); var g = $('nG').value, b = this.querySelector('.go'), c = clean(uid('g'), { title: $('nT').value.trim() || (g ? g + '的劇本' : '新的劇本'), game: g, at: Date.now(), scenes: $('nFrom').checked && !$('nRow').hidden ? starter(g) : [{ id: uid('s'), title: '第一幕' }] });
    b.disabled = true; try { await write(c); L.unshift(c); $('newD').close(); X.count(); location.hash = 'script=' + c.id; } catch (x) { console.error(x); $('nM').textContent = '沒有存成功，請確認網路後再試一次。'; } b.disabled = false;
  };

  // ── 匯入文字劇本 ──
  // 井字號開頭，或「第一幕」「場景二」這種標題行，是新的一幕
  var HEAD = /^(?:#{1,4}\s*(.+)|[【\[]?((?:第\s*[一二三四五六七八九十百\d]+\s*[幕場景]|場景\s*[一二三四五六七八九十百\d]+|序幕|尾聲)(?![^：:\s】\]])[^。！？!?]{0,60}))$/;
  function parseText(text) {
    var title = '', note = [], scenes = [], now = null;
    String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (l) {
      l = l.trim(); if (!l) return;
      var t = !now && l.replace(/^#+\s*/, '').match(/^(?:劇名|劇本名稱)\s*[：:]\s*(.+)$/); if (t) { title = t[1].replace(/[《》]/g, ''); return; }
      var h = l.match(HEAD); if (h) { scenes.push(now = { title: (h[1] || h[2]).replace(/[【】\[\]]/g, ' ').trim().slice(0, 100), text: [] }); return; }
      (now ? now.text : note).push(l);
    });
    if (!scenes.length && note.length) { scenes = [{ title: '第一幕', text: note }]; note = []; }
    return { title: title.slice(0, 100), note: note.join('\n'), extra: Math.max(0, scenes.length - MAX), scenes: scenes.slice(0, MAX).map(function (s) { return { id: uid('s'), title: s.title, text: s.text.join('\n') }; }) };
  }
  function openImport() { found = null; $('inT').value = ''; $('inF').value = ''; $('inM').textContent = ''; seen(); $('inD').showModal(); }
  function seen() { var r = parseText($('inT').value); $('inS').textContent = r.scenes.length ? '讀到 ' + size(r) + (r.title ? '，劇名「' + r.title + '」' : '') + (r.extra ? '。最多 ' + MAX + ' 幕，後面 ' + r.extra + ' 幕不會放進去' : '') : ''; return r; }
  $('inT').oninput = function () { found = null; $('inM').textContent = ''; seen(); };
  $('inF').onchange = async function () {
    var l = [...this.files], f = l[0]; $('inM').textContent = ''; found = null; if (!f) return;
    if (l.some(function (x) { return /\.json$/i.test(x.name); })) {
      $('inT').value = ''; $('inS').textContent = '讀取中…';
      try { found = await readJson(l); $('inS').textContent = '讀到遊戲劇本「' + found.play.title + '」：' + P.size(found.play) + '。' + (found.bad.length ? '有 ' + found.bad.length + ' 格不能用，會改用原版：' + found.bad.slice(0, 8).join('、') : ''); }
      catch (e) { if (!e.say) console.error(e); this.value = ''; $('inS').textContent = ''; $('inM').textContent = e.say || '檔案讀不到，請再選一次。'; }
      return;
    }
    if (!/\.(txt|md)$/i.test(f.name)) { this.value = ''; $('inM').textContent = '這裡只能讀文字檔（.txt）。Word 或 PDF 請打開後全選複製，再貼到下面。'; return; }
    // 記事本存的繁體中文檔可能是 Big5 或 UTF-16
    var b = new Uint8Array(await f.arrayBuffer()), t; if (b[0] === 0xff && b[1] === 0xfe) t = new TextDecoder('utf-16le').decode(b); else try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { t = new TextDecoder('big5').decode(b); }
    $('inT').value = t; seen();
  };
  $('inForm').onsubmit = async function (e) {
    e.preventDefault(); var b = this.querySelector('.go');
    if (found) { b.disabled = true; try { var p = await addPlay(found); $('inD').close(); X.count(); location.hash = 'script=' + p.id; X.toast('匯入完成，已存成第一個版本'); } catch (x) { console.error(x); $('inM').textContent = x.say || '沒有存成功，請確認網路後再試一次。'; } b.disabled = false; return; }
    var r = seen(), g = X.pick(); if (!r.scenes.length) { $('inM').textContent = '請先選檔案，或貼上劇本文字。'; return; }
    var c = clean(uid('g'), { title: r.title || (g ? g + '的劇本' : '匯入的劇本'), game: g, note: r.note, at: Date.now(), scenes: r.scenes });
    b.disabled = true; try { await write(c); L.unshift(c); $('inD').close(); location.hash = 'script=' + c.id; X.toast('匯入完成，原本的劇本沒有變'); } catch (x) { console.error(x); $('inM').textContent = '沒有存成功，請確認網路後再試一次。'; } b.disabled = false;
  };

  // ── 按鈕 ──
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-close]'); if (b) b.closest('dialog').close(); });
  var SURE = { kill: function () { return V && V.length ? '確定刪除？' + V.length + ' 個版本也會一起刪掉，不能復原' : '確定刪除，不能復原'; }, drop: '確定刪除這一版，不能復原', rm: '確定刪除這一幕', nopic: '確定拿掉', untrack: '確定移除', pdrop: '確定刪除這個 NPC', nolive: '確定改回原版' };
  $('sc').onclick = async function (e) {
    var b = e.target.closest('[data-do]'); if (!b) return; var d = b.dataset.do;
    if (d === 'new') return openNew(); if (d === 'import') return openImport(); if (!cur) return;
    if (SURE[d] && !b.dataset.sure) { var was = b.textContent; b.dataset.sure = '1'; b.textContent = typeof SURE[d] === 'string' ? SURE[d] : SURE[d](); setTimeout(function () { if (b.isConnected && !b.disabled) { b.dataset.sure = ''; b.textContent = was; } }, 6000); return; }
    var id = cur.id, at = function (q, k) { var x = b.closest(q); return x && x.dataset[k]; }, sid = at('.scene', 's'), tid = at('.track', 't'), t = tid && cur.tracks.find(function (x) { return x.id === tid; }), v = V && V.find(function (x) { return x.id === at('.ver', 'ver'); }), old = [];
    if (d === 'pic') return choose('image/*', false, function (l) { setPic(id, sid, l[0]); });
    if (d === 'addmusic' || d === 'addsfx') return choose('audio/*,.mp3,.m4a,.wav,.ogg', true, function (l) { addSound(id, d.slice(3), l); });
    if (d === 'swap') return choose('audio/*,.mp3,.m4a,.wav,.ogg', false, function (l) { hush(); addSound(id, t.kind, l, tid); });
    if (d === 'hear') return hear(t, b);
    if (d === 'pfile') { var key = b.closest('.pf').dataset.cell; return choose(PICK[cellOf(cur, key).f.type], false, function (l) { if (cur && cur.id === id) setFile(key, l[0]); }); }
    b.disabled = true;
    try {
      if (cur.play && /^kill$|^drop$/.test(d)) { var lv = await readLive(cur.play.gameId); if (lv && lv.script === id && (d === 'kill' || lv.ver === v.id)) { X.toast('遊戲正在用這' + (d === 'kill' ? '份劇本' : '一版') + '，請先讓遊戲換別的版本'); b.dataset.sure = ''; b.disabled = false; drawVers(); if (d === 'kill') b.textContent = '刪除劇本'; return; } }
      if (cur.play && await playClick(d, b, v)) { /* 處理好了 */ }
      else if (d === 'look') { await sign(pics([v])).catch(console.error); look(v); }
      else if (d === 'keep') { var k = await keep($('scName').value.trim()); if (cur && cur.id === id) { $('scName').value = ''; drawVers(); } X.toast(k.old ? '內容和「' + k.ver.name + '」一樣，沒有重複保存' : '已保存「' + k.ver.name + '」'); }
      else if (d === 'back') {
        // 換回之前，先把現在的內容存成版本，才不會弄丟
        var now = await keep('換回前自動保存 ' + when(Date.now())); hush(); await sign(pics([v])).catch(console.error);
        await change(function (c) { Object.assign(c, body(v)); }, false, id); X.toast('已換回「' + v.name + '」。' + (now.old ? '' : '原本的內容也存成一個版本了。'));
      }
      else if (d === 'drop') { must(await tab().delete().eq('key', VER + id + ':' + v.id)); if (cur && cur.id === id) { V = V.filter(function (x) { return x !== v; }); drawVers(); } X.toast('已刪除「' + v.name + '」'); sweep([v]); }
      else if (d === 'kill') {
        await flush().catch(console.error); var all = await versions(id), c0 = cur; hush();
        must(await tab().delete().eq('key', PRE + id)); must(await tab().delete().like('key', VER + id + ':%')); L = L.filter(function (x) { return x.id !== id; }); X.count(); location.hash = 'script'; X.toast('已刪除劇本'); sweep(all.concat(c0));
      }
      else {
        hush(); await change(function (c) {
          if (d === 'scene') { if (c.scenes.length < MAX) c.scenes.push({ id: uid('s'), title: '', text: '' }); return; }
          if (d === 'untrack') { old = [body({ tracks: c.tracks.filter(function (x) { return x.id === tid; }) })]; c.tracks = c.tracks.filter(function (x) { return x.id !== tid; }); return; }
          var i = c.scenes.findIndex(function (s) { return s.id === sid; }), s = c.scenes[i]; if (!s) return;
          if (d === 'sfx') s.sfx = s.sfx.includes(b.dataset.v) ? s.sfx.filter(function (x) { return x !== b.dataset.v; }) : s.sfx.concat(b.dataset.v);
          else if (d === 'nopic') { old = [body({ scenes: [s] })]; s.img = ''; }
          else if (d === 'rm') { old = [body({ scenes: [s] })]; c.scenes.splice(i, 1); }
          else { c.scenes.splice(i, 1); c.scenes.splice(Math.max(0, i + (d === 'up' ? -1 : 1)), 0, s); }
        }, false, id);
        if (old.length) sweep(old);
        var q = d === 'scene' ? [...document.querySelectorAll('#sc .scene')].pop() : /up|down/.test(d) && document.querySelector('#sc [data-s="' + sid + '"]');
        if (q) { q.scrollIntoView({ block: 'nearest' }); if (d === 'scene') q.querySelector('input').focus({ preventScroll: true }); }
      }
    } catch (x) { x && x.say ? (console.error(x), X.toast(x.say)) : fail(x); }
    if (b.isConnected) { b.disabled = false; if (SURE[d]) { b.dataset.sure = ''; drawVers(); } }
  };
  $('sc').addEventListener('input', function (e) {
    if ('f' in e.target.dataset && e.target.tagName !== 'SELECT') { if (cur) edit(e.target); return; }
    var k = e.target.dataset.k, v = e.target.value; if (!k || !cur) return; var p = k.split('@');
    type(k, function (c) { if (!p[1]) c[p[0]] = v; else c.scenes.forEach(function (s) { if (s.id === p[1]) s[p[0]] = v; }); });
  });
  $('sc').addEventListener('change', function (e) {
    var x = e.target, v = x.value, d = x.dataset; if (!cur) return;
    if ('f' in d) { if (x.tagName === 'SELECT') edit(x); return; }
    if (x.id === 'scG') return void change(function (c) { c.game = v; }, true).then(function () { X.setGame(v); X.count(); }).catch(fail);
    if ('music' in d) { var s = x.closest('.scene').dataset.s; return void change(function (c) { c.scenes.forEach(function (o) { if (o.id === s) o.music = v; }); }, true).catch(fail); }
    if ('vol' in d || 'loop' in d) { var t = x.closest('.track').dataset.t, vol = 'vol' in d; if (vol && listen && listen.id === t) listen.a.volume = v / 100; change(function (c) { c.tracks.forEach(function (o) { if (o.id === t) o[vol ? 'vol' : 'loop'] = vol ? +v : x.checked; }); }, true).catch(fail); }
  });
  addEventListener('beforeunload', function (e) { if (waiting || Object.keys(typing).length) { flush().catch(function () {}); e.preventDefault(); e.returnValue = ''; } });

  Object.assign(api, {
    load: load, show: show, list: function () { return L; }, games: function () { return L.map(function (c) { return c.game; }); },
    hide: function () { return flush().catch(function () {}); },
    // 切回這個分頁時，正在打字、存檔、試聽或開著視窗就不重新讀取
    idle: function () { return !waiting && !Object.keys(typing).length && !listen && !($('scName') && $('scName').value) && !document.querySelector('dialog[open],#sc :is(input,textarea,select):focus'); }
  });
  return api;
})();
