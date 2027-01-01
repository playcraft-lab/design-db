// 遊戲設計資料庫的雲端讀寫、備份與還原。畫面在 game.js，設定頁在 settings.js。
window.Store = (function () {
  'use strict';
  var BUCKET = 'game-images';
  // 欄位名稱等於資料表欄位，不可改名；要加欄位只能新增
  var COLS = {
    characters: ['id', 'name', 'image', 'kind', 'look', 'personality', 'secret', 'action', 'lines', 'status', 'game', 'by'],
    puzzles: ['id', 'name', 'image', 'place', 'play', 'hints', 'answer', 'subject', 'topic', 'home', 'status', 'game', 'by'],
    playtests: ['id', 'stuck', 'wish', 'image', 'tester', 'device', 'feeling', 'status', 'played_on', 'game', 'by', 'example']
  };
  // 三張「誰連到誰」的表：[名稱, 左邊, 右邊]
  var LINKS = [['character_puzzle', 'characters', 'puzzles'], ['playtest_puzzle', 'playtests', 'puzzles'], ['playtest_character', 'playtests', 'characters']];
  var ONE = { characters: 'character_id', puzzles: 'puzzle_id', playtests: 'playtest_id' };
  var tb = function (t) { return 'game_' + t; };
  var urls = {};   // 圖片路徑 → 有時效的網址
  var from = function (t) { return DB.client.from(t); };
  var chunk = function (a, n) { var o = []; for (var i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

  function empty() { return { characters: [], puzzles: [], playtests: [], character_puzzle: [], playtest_puzzle: [], playtest_character: [] }; }
  function clean(t, r) {
    var o = {};
    COLS[t].forEach(function (k) { o[k] = k === 'example' ? !!r[k] : (r[k] == null ? '' : String(r[k])); });
    return o;
  }
  async function sign(paths) {
    var need = paths.filter(function (p) { return p && !/^data:/.test(p); });
    for (var part of chunk(need, 200)) {
      var r = await DB.client.storage.from(BUCKET).createSignedUrls(part, 21600);
      if (r.error) throw r.error;
      r.data.forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; });
    }
  }
  function src(image) { return /^data:image\/jpeg/.test(image || '') ? image : urls[image] || ''; }

  async function load() {
    var D = empty();
    await Promise.all(Object.keys(COLS).map(async function (t) {
      D[t] = (await DB.all(tb(t), [['created_at', 'desc'], ['id']])).map(function (r) { return clean(t, r); });
    }).concat(LINKS.map(async function (l) {
      var a = ONE[l[1]], b = ONE[l[2]];
      D[l[0]] = (await DB.all(tb(l[0]), [[a], [b]])).map(function (r) { return [r[a], r[b]]; });
    })));
    var s = await settings();
    // 圖片讀不到時文字照樣能用
    try { await sign(images(D)); } catch (e) { console.error(e); }
    return { data: D, people: s.people, games: s.games, cats: s.cats };
  }
  async function settings() {
    var s = {};
    // 素材收藏和 cosplay 製作單也存在這張表（material:、cosplay:、stage: 開頭），這裡只讀設定
    (await DB.run(from('app_settings').select('key,value').in('key', ['people', 'games', 'gamecats']))).forEach(function (r) { s[r.key] = r.value; });
    var list = function (v) { return Array.isArray(v) ? v.map(String).filter(Boolean) : []; };
    return { people: list(s.people).length ? list(s.people) : ['我'], games: list(s.games), cats: cleanCats(s.gamecats) };
  }
  // 每款遊戲的種類和系列：{遊戲名稱: {kind, series}}
  function cleanCats(v) {
    var o = {};
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach(function (g) { var c = v[g] || {}; if (g) o[g] = { kind: String(c.kind || '').slice(0, 40), series: String(c.series || '').slice(0, 40) }; });
    return o;
  }
  function saveSettings(s) {
    return DB.run(from('app_settings').upsert(Object.keys(s).map(function (k) { return { key: k, value: s[k] }; })));
  }
  function images(D) { return Object.keys(COLS).flatMap(function (t) { return D[t].map(function (r) { return r.image; }); }).filter(Boolean); }

  // 比對前後兩份資料，只寫有變的列
  async function write(a, b) {
    for (var t in COLS) {
      var was = new Map(a[t].map(function (r) { return [r.id, JSON.stringify(clean(t, r))]; }));
      var up = b[t].map(function (r) { return clean(t, r); }).filter(function (r) { return was.get(r.id) !== JSON.stringify(r); });
      for (var part of chunk(up, 200)) await DB.run(from(tb(t)).upsert(part));
    }
    for (var l of LINKS) {
      var L = ONE[l[1]], R = ONE[l[2]], key = function (r) { return r.join('|'); };
      var old = new Set(a[l[0]].map(key)), now = new Set(b[l[0]].map(key));
      var add = b[l[0]].filter(function (r) { return !old.has(key(r)); }).map(function (r) { var o = {}; o[L] = r[0]; o[R] = r[1]; return o; });
      for (var p2 of chunk(add, 500)) await DB.run(from(tb(l[0])).upsert(p2, { ignoreDuplicates: true }));
      for (var g of a[l[0]].filter(function (r) { return !now.has(key(r)); })) await DB.run(from(tb(l[0])).delete().eq(L, g[0]).eq(R, g[1]));
    }
    for (var t2 in COLS) {
      var keep = new Set(b[t2].map(function (r) { return r.id; }));
      var gone = a[t2].filter(function (r) { return !keep.has(r.id); }).map(function (r) { return r.id; });
      if (gone.length) await DB.run(from(tb(t2)).delete().in('id', gone));
    }
  }
  // 復原刪除：把一筆和它的連結放回目前的資料，不動其他人剛改的內容
  function revive(cur, old, id) {
    var D = JSON.parse(JSON.stringify(cur)), has = function (t, i) { return D[t].some(function (r) { return r.id === i; }); };
    for (var t in COLS) { var i = old[t].findIndex(function (r) { return r.id === id; }); if (i >= 0 && !has(t, id)) D[t].splice(i, 0, old[t][i]); }
    LINKS.forEach(function (l) {
      old[l[0]].forEach(function (r) { if (r.includes(id) && has(l[1], r[0]) && has(l[2], r[1]) && !D[l[0]].some(function (x) { return x[0] === r[0] && x[1] === r[1]; })) D[l[0]].push(r); });
    });
    return D;
  }
  async function upload(id, dataUrl) {
    var blob = await toBlob(dataUrl), path = id + '-' + Date.now().toString(36) + '.jpg';
    var r = await DB.client.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
    if (r.error) throw r.error;
    urls[path] = dataUrl;
    return path;
  }
  function toBlob(d) {
    var b = atob(d.split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new Blob([u], { type: 'image/jpeg' });
  }
  // 刪掉已經沒有資料在用的舊圖片
  function sweep(old, now) {
    var used = new Set(images(now)), gone = images(old).filter(function (p) { return !used.has(p) && !/^data:/.test(p); });
    if (gone.length) DB.client.storage.from(BUCKET).remove(gone).then(function (r) { if (r.error) console.error(r.error); });
  }

  // ── 備份與還原 ──
  function dataUrl(blob) { return new Promise(function (ok, no) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = no; fr.readAsDataURL(blob); }); }
  async function backup() {
    var x = await load(), D = x.data, miss = 0;
    for (var t in COLS) for (var r of D[t]) if (r.image) {
      try {
        var f = await DB.client.storage.from(BUCKET).download(r.image);
        if (f.error) throw f.error;
        r.image = await dataUrl(f.data);
      } catch (e) { r.image = ''; miss++; }
    }
    var costume = (await DB.all('costume_records', [['at'], ['id']])).map(function (r) { return { id: r.id, kind: r.kind, name: r.name, at: r.at, s: r.s }; });
    // 道具服試穿照
    var photos = {};
    for (var id of await Photos.ids()) { try { photos[id] = await dataUrl(await Photos.get(id)); } catch (e) { miss++; } }
    // 素材收藏
    var materials = await Materials.all();
    for (var m of materials) {
      var pics = [];
      for (var p of m.images) { try { pics.push(await dataUrl(await Materials.get(p))); } catch (e) { miss++; } }
      m.images = pics;
    }
    // cosplay 製作單
    var cosplay = await Cosplay.all();
    for (var c of cosplay) {
      var ci = [];
      for (var cp of c.images) { try { ci.push(await dataUrl(await Cosplay.get(cp))); } catch (e) { miss++; } }
      c.images = ci;
    }
    // 我的版型（截圖做成的版型）
    var patterns = await Mine.all();
    for (var pt of patterns) for (var pk of ['img', 'thumb']) if (pt[pk]) { try { pt[pk] = await dataUrl(await Mine.get(pt[pk])); } catch (e) { pt[pk] = ''; miss++; } }
    // 戲劇表演（音樂檔只在使用者的瀏覽器，不在備份裡）
    var stage = await Shows.all();
    for (var w of stage) for (var sc of w.scenes) if (sc.img) { try { sc.img = await dataUrl(await Shows.get(sc.img)); } catch (e) { sc.img = ''; miss++; } }
    // 遊戲劇本：全部版本、圖片、聲音
    var gs = await GameScripts.backup(); miss += gs.missing;
    return { missing: miss, file: { format: 'design-db-backup', version: 1, made_at: new Date().toISOString(), settings: { people: x.people, games: x.games, gamecats: x.cats }, game: D, costume: costume, photos: photos, materials: materials, cosplay: cosplay, stage: stage, patterns: patterns, gamescripts: gs.data } };
  }
  function parse(text) {
    var f; try { f = JSON.parse(text); } catch (e) { throw new Error('這不是備份檔，請重新選擇。'); }
    if (!f || f.format !== 'design-db-backup' || f.version !== 1) throw new Error('這不是這個網站的備份檔。');
    var ID = /^[A-Za-z0-9-]{1,60}$/, D = empty(), g = f.game || {};
    var bad = function () { throw new Error('備份檔內容不完整，沒有匯入任何資料。'); };
    for (var t in COLS) D[t] = (g[t] || []).map(function (r) {
      if (!ID.test(r.id) || !(r.name || r.stuck)) bad();
      if (r.image && !/^data:image\/(jpeg|png|webp);base64,/.test(r.image)) bad();
      return clean(t, r);
    });
    LINKS.forEach(function (l) {
      D[l[0]] = (g[l[0]] || []).filter(function (r) { return ID.test(r[0]) && ID.test(r[1]); });
    });
    var costume = (f.costume || []).map(function (r) {
      if (!ID.test(r.id) || !/^(draft|model)$/.test(r.kind)) bad();
      JSON.parse(r.s);
      return { id: r.id, kind: r.kind, name: String(r.name || ''), at: Number(r.at) || 0, s: r.s };
    });
    var photos = f.photos || {};
    for (var id in photos) if (!/^[a-z0-9-]{1,40}$/.test(id) || !/^data:image\/jpeg;base64,/.test(photos[id])) bad();
    var materials = (f.materials || []).map(function (m) {
      if (!ID.test(m.id) || (m.images || []).some(function (x) { return !/^data:image\/jpeg;base64,/.test(x); })) bad();
      return Materials.clean(m.id, m);
    });
    var cosplay = (f.cosplay || []).map(function (c) {
      if (!ID.test(c.id) || (c.images || []).some(function (x) { return !/^data:image\/jpeg;base64,/.test(x); })) bad();
      return Cosplay.clean(c.id, c);
    });
    var stage = (f.stage || []).map(function (w) {
      if (!ID.test(w.id) || (w.scenes || []).some(function (x) { return x.img && !/^data:image\/jpeg;base64,/.test(x.img); })) bad();
      return Shows.clean(w.id, w);
    });
    var patterns = (f.patterns || []).map(function (x) {
      if (!ID.test(x.id) || [x.img, x.thumb].some(function (y) { return y && !/^data:image\/jpeg;base64,/.test(y); })) bad();
      return Mine.clean(x.id, x);
    });
    var scripts = GameScripts.parse(f.gamescripts); if (!scripts) bad();
    return { gamescripts: scripts, settings: f.settings || {}, game: D, costume: costume, photos: photos, materials: materials, cosplay: cosplay, stage: stage, patterns: patterns };
  }
  async function restore(p, step) {
    var cur = (await load()).data, next = JSON.parse(JSON.stringify(cur)), replaced = empty(), n = 0;
    for (var t in COLS) for (var r of p.game[t]) {
      var row = Object.assign({}, r);
      if (/^data:/.test(row.image)) { step('上傳圖片 ' + (++n)); row.image = await upload(row.id, row.image); }
      var i = next[t].findIndex(function (x) { return x.id === row.id; });
      if (i < 0) next[t].push(row); else { replaced[t].push(next[t][i]); next[t][i] = row; }
    }
    LINKS.forEach(function (l) {
      var ok = function (t, id) { return next[t].some(function (x) { return x.id === id; }); };
      p.game[l[0]].forEach(function (r) {
        if (ok(l[1], r[0]) && ok(l[2], r[1]) && !next[l[0]].some(function (x) { return x[0] === r[0] && x[1] === r[1]; })) next[l[0]].push([r[0], r[1]]);
      });
    });
    step('寫入資料');
    await write(cur, next);
    for (var part of chunk(p.costume, 100)) await DB.run(from('costume_records').upsert(part));
    var k = 0;
    for (var id in p.photos) { step('上傳試穿照 ' + (++k)); await Photos.put(id, toBlob(p.photos[id])); }
    var had = new Map((p.materials.length ? await Materials.all() : []).map(function (m) { return [m.id, m.images]; }));
    for (var m of p.materials) {
      step('匯入素材 ' + (m.title || m.url || m.id));
      var pics = [];
      for (var x of m.images) pics.push(await Materials.put(toBlob(x), m.id));
      await Materials.write(Object.assign({}, m, { images: pics }));
      Materials.wipe(had.get(m.id) || []);
    }
    var hadC = new Map((p.cosplay.length ? await Cosplay.all() : []).map(function (c) { return [c.id, c.images]; }));
    for (var c of p.cosplay) {
      step('匯入 cosplay ' + c.title);
      var ci = [];
      for (var cx of c.images) ci.push(await Cosplay.put(toBlob(cx), c.id));
      await Cosplay.write(Object.assign({}, c, { images: ci }));
      Cosplay.wipe(hadC.get(c.id) || []);
    }
    var hadS = new Map((p.stage.length ? await Shows.all() : []).map(function (w) { return [w.id, w.scenes.map(function (x) { return x.img; }).filter(Boolean)]; }));
    for (var w of p.stage) {
      step('匯入戲劇 ' + w.title);
      var sl = [];
      for (var sx of w.scenes) sl.push(Object.assign({}, sx, { img: sx.img ? await Shows.put(toBlob(sx.img), w.id) : '' }));
      await Shows.write(Object.assign({}, w, { scenes: sl }));
      Shows.wipe(hadS.get(w.id) || []);
    }
    var hadP = new Map((p.patterns.length ? await Mine.all() : []).map(function (x) { return [x.id, [x.img, x.thumb]]; }));
    for (var mp of p.patterns) {
      step('匯入版型 ' + mp.title);
      var np = Object.assign({}, mp); for (var mk of ['img', 'thumb']) np[mk] = mp[mk] ? await Mine.put(toBlob(mp[mk]), mp.id) : '';
      await Mine.write(np); Mine.wipe(hadP.get(mp.id) || []);
    }
    await GameScripts.restore(p.gamescripts, step);
    var s = {};
    if (p.settings.gamecats) s.gamecats = Object.assign((await settings()).cats, cleanCats(p.settings.gamecats));
    ['people', 'games'].forEach(function (k) { if (Array.isArray(p.settings[k]) && p.settings[k].length) s[k] = p.settings[k].map(String); });
    if (Object.keys(s).length) await saveSettings(s);
    sweep(replaced, next);
  }
  return { LINKS: LINKS, empty: empty, load: load, write: write, revive: revive, upload: upload, src: src, sweep: sweep,
    settings: settings, saveSettings: saveSettings, backup: backup, parse: parse, restore: restore };
})();
