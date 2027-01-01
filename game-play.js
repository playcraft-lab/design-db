// 遊戲劇本檔（format: game-script）：照「欄位表」自動排出可以修改的格子，並整理成遊戲讀得懂的樣子。
// 這裡只做整理和畫面，雲端讀寫都在 game-script.js。劇本和欄位表的內容存在雲端，不可放進程式庫。
// 劇本裡的圖片、模型、聲音寫成 file:編號，檔案另外存；下載或給遊戲用的時候才放回劇本裡。
window.GamePlay = (function () {
  'use strict';
  var GAME = /^[a-z0-9-]{1,60}$/, REF = /^file:([A-Za-z0-9-]{1,60})$/, FILES = ['image', 'model', 'figure', 'sound', 'music'], DATA = /^data:([a-z0-9]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/;
  var KIND = { image: 'image/(png|jpeg|webp)', model: 'model/gltf-binary', figure: '(image/(png|jpeg|webp)|model/gltf-binary)' };
  var obj = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); }, arr = function (v) { return Array.isArray(v) ? v : []; };
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); }, copy = function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  // 資料庫會改變欄位順序，所以一律照名稱排好，才比得出內容一不一樣
  function sorted(v) { if (Array.isArray(v)) return v.map(sorted); if (!obj(v)) return v; var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = sorted(v[k]); }); return o; }
  function isPlay(v) { return obj(v) && v.format === 'game-script' && GAME.test(v.gameId || '') && Array.isArray(v.pages); }
  function isForm(v) { return obj(v) && v.format !== 'game-script' && GAME.test(v.gameId || '') && Array.isArray(v.common) && ['characters', 'scenes', 'pages'].every(function (g) { return Array.isArray(v[g]) && v[g].every(function (x) { return obj(x) && Array.isArray(x.fields); }); }); }
  var clean = function (v) { return isPlay(v) ? sorted(v) : null; };
  function refs(v) { if (typeof v === 'string') { var m = v.match(REF); return m ? [m[1]] : []; } return v && typeof v === 'object' ? Object.values(v).flatMap(refs) : []; }

  // ── 一格一格 ──
  var get = function (o, path) { return path.split('.').reduce(function (a, k) { return obj(a) && has(a, k) ? a[k] : undefined; }, o); };
  function put(o, path, v) { var k = path.split('.'), last = k.pop(); k.forEach(function (x) { if (!has(o, x) || !obj(o[x])) o[x] = {}; o = o[x]; }); o[last] = v; }
  var tidy = function (s, n) { return Array.from(s.replace(/\r\n?/g, '\n')).slice(0, n).join(''); };
  var whole = function (v, f) { return Number.isInteger(v) && v >= f.min && v <= f.max && !arr(f.not).includes(v); };
  function check(v, f) { // 可以用就回傳整理過的值，不行就回傳 undefined。規則和遊戲一樣
    var t = f.type;
    if (t === 'text') return typeof v === 'string' ? tidy(v, f.max) : undefined;
    if (t === 'list') return Array.isArray(v) && v.every(function (x) { return typeof x === 'string'; }) ? v.map(function (x) { return tidy(x, f.max); }).filter(function (x) { return x.trim(); }).slice(0, f.count) : undefined;
    if (t === 'number') return typeof v === 'number' && v >= f.min && v <= f.max && (f.step < 1 || Number.isInteger(v)) ? v : undefined;
    if (t === 'boolean') return typeof v === 'boolean' ? v : undefined;
    if (t === 'color') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined;
    if (t === 'choice') return arr(f.options).some(function (o) { return o.value === String(v); }) ? String(v) : undefined;
    if (t === 'order') return Array.isArray(v) && v.length === f.values.length && f.values.every(function (x) { return v.includes(x); }) ? v.slice() : undefined;
    if (t === 'numbers') return Array.isArray(v) && v.length === f.count && v.every(function (x) { return whole(x, f); }) && (!f.allow || f.allow.some(function (a) { return a.join() === v.join(); })) ? v.slice() : undefined;
    if (!FILES.includes(t) || typeof v !== 'string') return undefined;
    return v === 'none' && f.none || v.startsWith('builtin:') && arr(f.builtin).includes(v.slice(8)) || REF.test(v) || v.length < 2000 && /^https:\/\/[^\s"'<>\\]+$/.test(v) || new RegExp('^data:' + (KIND[t] || 'audio/[a-z0-9.+-]+') + ';base64,[A-Za-z0-9+/=]+$').test(v) ? v : undefined;
  }
  var NAME = { path: 'name', type: 'text', label: '這一幕的名稱', max: 30 };
  // 劇本裡每一格：{key, g, id, where, f, row}。g 是哪一區，row 是那一格所在的角色、場景或那一幕
  function cells(form, play) {
    var out = [], add = function (g, id, where, row, l) { l.forEach(function (f) { out.push({ key: g + '|' + id + '|' + f.path, g: g, id: id, where: where, f: f, row: row }); }); };
    add('top', '', '整個遊戲', play, arr(form.top).filter(function (f) { return f.path === 'title'; }));
    if (!obj(play.common)) play.common = {}; add('common', '', '整個遊戲', play.common, form.common);
    ['pages', 'characters', 'scenes'].forEach(function (g) {
      arr(play[g]).forEach(function (r) {
        var d = form[g].find(function (x) { return x.id === r.id; }), l = d ? d.fields : g === 'characters' && form.newCharacter ? form.newCharacter.fields : null; if (!l) return;
        add(g, r.id, r.name || r.id, r, g === 'pages' ? [Object.assign({}, NAME, { default: d.name })].concat(l) : l);
      });
    });
    return out;
  }
  var own = function (form, id) { return !form.characters.some(function (x) { return x.id === id; }); }; // 自己新增的角色
  function blank(form, id) { var n = form.newCharacter, r = { id: id, kind: n.kind || 'NPC' }; n.fields.forEach(function (f) { put(r, f.path, copy(f.default)); }); return r; }
  // 把匯入的檔案整理成完整的一份：缺的、填錯的格子用原版補，並列出填錯的是哪幾格
  function fit(raw, form) {
    var bad = [], out = { format: 'game-script', formatVersion: form.formatVersion || 2, gameId: form.gameId, title: '', versionName: String(raw.versionName || '').slice(0, 30), common: {} };
    ['characters', 'scenes', 'pages'].forEach(function (g) { out[g] = form[g].map(function (d) { var r = { id: d.id }; if (d.kind) r.kind = d.kind; if (d.scene) r.scene = d.scene; return r; }); });
    var n = form.newCharacter; if (n) arr(raw.characters).filter(function (r) { return obj(r) && typeof r.id === 'string' && own(form, r.id); }).forEach(function (r) {
      var mine = out.characters.filter(function (x) { return own(form, x.id); });
      if (!r.id.startsWith(n.idPrefix) || !/^[A-Za-z0-9-]{1,34}$/.test(r.id) || mine.length >= n.max || mine.some(function (x) { return x.id === r.id; })) bad.push('角色「' + String(r.name || r.id).slice(0, 20) + '」'); else out.characters.push({ id: r.id, kind: n.kind || 'NPC' });
    });
    cells(form, out).forEach(function (c) {
      var from = c.g === 'top' ? raw : c.g === 'common' ? raw.common : arr(raw[c.g]).find(function (x) { return x && x.id === c.id; }), v = get(from, c.f.path), ok = v == null ? undefined : check(v, c.f);
      if (v != null && ok === undefined) bad.push(((from && from.name) || c.where) + '的「' + c.f.label + '」');
      put(c.row, c.f.path, ok === undefined ? copy(c.f.default) : ok);
    });
    return { play: out, bad: bad };
  }
  // 把 file:編號 換成檔案內容。forGame：只留遊戲用得到的格子，註記（個性、祕密等）和備註一律不放，因為這一份不用登入就讀得到
  async function pack(play, form, read, forGame, name) {
    var src = copy(play), keep = { format: 'game-script', formatVersion: src.formatVersion, gameId: src.gameId, title: '', versionName: String(name || src.versionName || '').slice(0, 30), common: {} }, at = {};
    ['characters', 'scenes', 'pages'].forEach(function (g) { keep[g] = arr(src[g]).map(function (r) { var o = { id: r.id }; if (g === 'characters') o.kind = r.kind; if (g === 'pages') o.scene = r.scene; at[g + '|' + r.id] = o; return o; }); });
    for (var c of cells(form, src)) {
      if (forGame && c.f.memo) continue;
      var v = get(c.row, c.f.path), m = FILES.includes(c.f.type) && typeof v === 'string' && v.match(REF); if (v === undefined) continue;
      if (m) { var s = await read(m[1]); v = 'data:' + s.type + ';base64,' + s.b64; }
      put(c.g === 'top' ? keep : c.g === 'common' ? keep.common : at[c.g + '|' + c.id], c.f.path, v);
    }
    return keep;
  }

  // ── 畫面 ──
  var PARTS = [['pages', '每一幕'], ['characters', '角色和 NPC'], ['scenes', '場景'], ['sounds', '音效和音樂'], ['common', '整個遊戲']];
  var isSound = function (c) { return c.f.type === 'sound' || c.f.type === 'music' || /^music\./.test(c.f.path); };
  var nice = function (form, n) { return form.names && has(form.names, n) ? form.names[n] : n; };
  var opts = function (l, on) { return l.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(on) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
  var ADD = { image: '放自己的圖片', model: '放自己的 3D 模型', figure: '放自己的圖片或 3D 模型', sound: '放自己的音效', music: '放自己的音樂' };
  var size = function (n) { return n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; };
  function show(form, files, f, v) { // 給人看的文字
    if (v === undefined || v === '' || Array.isArray(v) && !v.length) return '（空的）';
    if (f.type === 'list') return v.join('\n'); if (Array.isArray(v)) return v.join('、'); if (f.type === 'boolean') return v ? '開' : '關';
    if (f.type === 'choice') return (arr(f.options).find(function (o) { return o.value === v; }) || { label: v }).label;
    if (FILES.includes(f.type)) { var m = v.match(REF); return v === 'none' ? '不放' : m ? '我的檔案：' + ((files[m[1]] || {}).name || '') : v.startsWith('builtin:') ? nice(form, v.slice(8)) : v; }
    return String(v);
  }
  function field(form, files, c, where) {
    var f = c.f, v = get(c.row, f.path), id = 'pf-' + c.key.replace(/[^\w-]/g, '_'), at = ' id="' + id + '" data-f', body, tip = f.rule || '', many = false, m;
    if (v === undefined) v = copy(f.default);
    if (f.type === 'text') { body = f.max > 40 ? '<textarea' + at + ' maxlength="' + f.max + '" rows="' + (f.max > 200 && !f.memo ? 6 : f.memo ? 3 : 2) + '">' + esc(v) + '</textarea>' : '<input' + at + ' maxlength="' + f.max + '" autocomplete="off" value="' + esc(v) + '">'; }
    else if (f.type === 'list') { body = '<textarea' + at + ' rows="' + Math.min(8, Math.max(3, v.length + 1)) + '" placeholder="一行一句">' + esc(v.join('\n')) + '</textarea>'; tip = '一行一句，最多 ' + f.count + ' 句，每句 ' + f.max + ' 字'; }
    else if (f.type === 'number') { body = '<input' + at + ' type="number" inputmode="decimal" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + esc(v) + '">'; tip = f.min + ' 到 ' + f.max + (tip ? '。' + tip : ''); }
    else if (f.type === 'boolean') body = '<select' + at + '>' + opts([['1', '開'], ['', '關']], v ? '1' : '') + '</select>';
    else if (f.type === 'color') body = '<input' + at + ' type="color" value="' + esc(v) + '">';
    else if (f.type === 'choice') body = '<select' + at + '>' + opts(arr(f.options).map(function (o) { return [o.value, o.label]; }), v) + '</select>';
    else if (f.type === 'numbers' && f.allow) { body = '<select' + at + '>' + opts(f.allow.map(function (a) { return [a.join(), a.join(' 和 ')]; }), v.join()) + '</select>'; }
    else if (f.type === 'order' || f.type === 'numbers') {
      many = true; if (f.type === 'order') tip = '選一個數字，會和原本放那個數字的位置對調'; else tip = f.min + ' 到 ' + f.max + '。' + tip;
      body = '<div class="nums">' + v.map(function (x, i) { var a = ' data-f data-i="' + i + '" aria-label="' + esc(f.label) + '，第 ' + (i + 1) + ' 個"'; return f.type === 'order' ? '<select' + a + '>' + opts(f.values.map(function (y) { return [y, y]; }), x) + '</select>' : '<input' + a + ' type="number" min="' + f.min + '" max="' + f.max + '" step="1" value="' + esc(x) + '">'; }).join('') + '</div>';
    }
    else {
      m = v.match(REF); var o = arr(f.builtin).map(function (b) { return ['builtin:' + b, nice(form, b)]; }); if (f.none) o.unshift(['none', '不放']);
      if (m) o.push([v, '我的檔案：' + ((files[m[1]] || {}).name || '沒有名稱') + (files[m[1]] ? '（' + size(files[m[1]].size) + '）' : '')]); else if (/^https:/.test(v)) o.push([v, '網址：' + v.slice(0, 60)]);
      body = (m && /^image/.test((files[m[1]] || {}).type) ? '<img data-img="' + esc(m[1]) + '" alt="' + esc(f.label) + '">' : '') + '<select' + at + '>' + opts(o, v) + '</select><div class="acts"><button data-do="pfile">' + ADD[f.type] + '</button>' + (m && /^audio/.test((files[m[1]] || {}).type) ? '<button data-do="phear" data-id="' + esc(m[1]) + '">試聽</button>' : '') + '</div>';
    }
    var label = (where ? c.where + '：' : '') + f.label, diff = JSON.stringify(v) !== JSON.stringify(f.default);
    return '<div class="pf" data-cell="' + esc(c.key) + '">' + (many ? '<span class="lb">' + esc(label) + '</span>' : '<label for="' + id + '">' + esc(label) + '</label>') + body
      + (f.memo ? '<p class="none">只有你們看得到，不會給遊戲</p>' : tip ? '<p class="none">' + esc(tip) + '</p>' : '') + '<p class="err" role="alert"></p><button class="undo" data-do="porig"' + (diff ? '' : ' hidden') + '>換回原版</button></div>';
  }
  // ui：{part, item}，記住現在看哪一區的哪一個
  function draw(form, play, files, ui) {
    var all = cells(form, play), part = PARTS.some(function (p) { return p[0] === ui.part; }) ? ui.part : 'pages', list = part === 'pages' || part === 'characters' || part === 'scenes' ? arr(play[part]) : null, row = null, l;
    ui.part = part;
    if (list) { row = list.find(function (r) { return r.id === ui.item; }) || list[0]; ui.item = row && row.id; }
    var chip = function (k, v, t, on) { return '<button class="chip" data-do="pgo" data-' + k + '="' + esc(v) + '" aria-pressed="' + on + '">' + esc(t) + '</button>'; };
    var h = '<div class="chips" role="group" aria-label="要修改哪一類">' + PARTS.map(function (p) { return chip('part', p[0], p[1], p[0] === part); }).join('') + '</div>';
    if (list) h += '<div class="chips items" role="group" aria-label="選一個">' + list.map(function (r) { return chip('item', r.id, r.name || r.id, r === row); }).join('') + (part === 'characters' && form.newCharacter ? '<button class="chip plus" data-do="pnpc"' + (list.filter(function (r) { return own(form, r.id); }).length < form.newCharacter.max ? '' : ' disabled') + '>新增 NPC</button>' : '') + '</div>';
    l = part === 'sounds' ? all.filter(isSound) : part === 'common' ? all.filter(function (c) { return c.g === 'top' || c.g === 'common'; }) : all.filter(function (c) { return c.g === part && row && c.id === row.id; });
    var group = function (t, l, w) { return l.length ? '<section class="play"><h3>' + esc(t) + '</h3><div class="pfs">' + l.map(function (c) { return field(form, files, c, w); }).join('') + '</div></section>' : ''; };
    if (part === 'sounds') h += [...new Set(l.map(function (c) { return c.g === 'characters' ? '角色說話的聲音' : c.where; }))].map(function (t) { return group(t, l.filter(function (c) { return (c.g === 'characters' ? '角色說話的聲音' : c.where) === t; }), t === '角色說話的聲音'); }).join('');
    else h += group(row ? row.name || row.id : '整個遊戲', l);
    if (part === 'pages' || part === 'common') h += '<p class="none">大括號裡的字，例如 {' + esc(arr(play.characters)[0] ? form.characters[0].name : '名字') + '}，遊戲會自動換成角色現在的名字，大括號要留著。</p>';
    if (part === 'characters' && row && own(form, row.id)) h += '<div><button data-do="pdrop">刪除這個 NPC</button></div>';
    return h;
  }
  // 從畫面讀出一格的新值；不能用就丟出要顯示的說明
  function read(c, el) {
    var f = c.f, v = el.value, now = get(c.row, f.path), i = Number(el.dataset.i), x;
    if (f.type === 'number') v = v.trim() === '' ? NaN : Number(v);
    else if (f.type === 'boolean') v = v === '1';
    else if (f.type === 'list') { v = v.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); if (v.length > f.count) throw new Error('超過 ' + f.count + ' 句，先刪掉幾句才會存'); x = v.findIndex(function (s) { return Array.from(s).length > f.max; }); if (x >= 0) throw new Error('第 ' + (x + 1) + ' 句超過 ' + f.max + ' 字，縮短後才會存'); }
    else if (f.type === 'numbers') { if (f.allow) v = v.split(',').map(Number); else v = [...el.parentNode.children].map(function (e) { return e.value.trim() === '' ? NaN : Number(e.value); }); }
    else if (f.type === 'order') { x = (now || f.default).slice(); var to = Number(v), j = x.indexOf(to); x[j] = x[i]; x[i] = to; v = x; }
    v = check(v, f); if (v === undefined) throw new Error(f.type === 'number' || f.type === 'numbers' ? '這個數字不能用，還沒有存' : '這個內容不能用，還沒有存');
    return v;
  }
  // 兩份內容不一樣的格子
  function diff(form, a, af, b, bf) {
    a = copy(a); b = copy(b); var old = new Map(cells(form, b).map(function (c) { return [c.key, c]; })), out = [];
    var say = function (c, f) { return show(form, f, c.f, get(c.row, c.f.path)); };
    cells(form, a).forEach(function (c) { var o = old.get(c.key); old.delete(c.key); if (!o || JSON.stringify(get(c.row, c.f.path)) !== JSON.stringify(get(o.row, o.f.path))) out.push([c.where + '：' + c.f.label, say(c, af), o ? say(o, bf) : '（沒有）']); });
    old.forEach(function (o) { out.push([o.where + '：' + o.f.label, '（沒有）', say(o, bf)]); });
    return out;
  }
  function text(form, play, files) { // 整份內容，只看不改
    play = copy(play); var by = new Map(); cells(form, play).forEach(function (c) { var k = c.g === 'top' || c.g === 'common' ? '整個遊戲' : c.g + '|' + c.id; if (!by.has(k)) by.set(k, { t: c.where, l: [] }); by.get(k).l.push(c); });
    return [...by.values()].map(function (x) { return '<details><summary>' + esc(x.t) + '</summary><dl>' + x.l.map(function (c) { return '<dt>' + esc(c.f.label) + '</dt><dd>' + esc(show(form, files, c.f, get(c.row, c.f.path))) + '</dd>'; }).join('') + '</dl></details>'; }).join('');
  }
  return { clean: clean, sorted: sorted, isPlay: isPlay, isForm: isForm, refs: refs, cells: cells, get: get, put: put, fit: fit, pack: pack, blank: blank, draw: draw, field: field, read: read, diff: diff, text: text, DATA: DATA,
    size: function (p) { return p.pages.length + ' 幕，' + arr(p.characters).length + ' 個角色，' + arr(p.scenes).length + ' 個場景'; } };
})();
