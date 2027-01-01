// 設定與備份頁
DB.ready.then(async function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, parsed = null;
  function say(i, t, bad) { $(i).className = 'msg ' + (bad ? 'err' : 'ok'); $(i).textContent = t; }
  var lines = function (i) { return [...new Set($(i).value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean))]; };
  async function show() { var s = await Store.settings(); $('people').value = s.people.join('\n'); $('games').value = s.games.join('\n'); }
  $('set').onsubmit = async function (e) {
    e.preventDefault();
    if (!lines('people').length) return say('m1', '請至少留一個填寫人。', true);
    try { await Store.saveSettings({ people: lines('people'), games: lines('games') }); say('m1', '已儲存。'); }
    catch (x) { console.error(x); say('m1', '沒有存成功，請再試一次。', true); }
  };
  $('dl').onclick = async function () {
    $('dl').disabled = true; say('m2', '整理中…');
    try {
      var b = await Store.backup(), a = document.createElement('a'), d = new Date();
      a.href = URL.createObjectURL(new Blob([JSON.stringify(b.file)], { type: 'application/json' }));
      a.download = '我的素材收藏資料庫備份_' + [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(function (n) { return String(n).padStart(2, '0'); }).join('-') + '.json';
      a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      say('m2', b.missing ? '已下載，但有 ' + b.missing + ' 張圖片讀不到，沒有包含在備份裡。' : '已下載。', !!b.missing);
    } catch (x) { console.error(x); say('m2', '備份沒有成功，請再試一次。', true); }
    $('dl').disabled = false;
  };
  $('file').onchange = async function () {
    parsed = null; $('up').disabled = true; say('m3', '');
    var f = $('file').files[0]; if (!f) return;
    try {
      parsed = Store.parse(await f.text()); var g = parsed.game;
      say('m3', '這個檔案有 ' + g.characters.length + ' 個角色、' + g.puzzles.length + ' 個謎題、' + g.playtests.length + ' 筆試玩紀錄、' + parsed.costume.length + ' 筆打版紀錄、' + Object.keys(parsed.photos).length + ' 張試穿照、' + parsed.materials.length + ' 筆素材、' + parsed.patterns.length + ' 個我的版型、' + parsed.cosplay.length + ' 份 cosplay 製作單、' + parsed.stage.length + ' 齣戲、' + parsed.gamescripts.scripts.length + ' 份遊戲劇本（' + parsed.gamescripts.versions.length + ' 個版本）。');
      $('up').disabled = false;
    } catch (x) { say('m3', x instanceof SyntaxError || !x.message ? '備份檔內容不完整，沒有匯入任何資料。' : x.message, true); }
  };
  $('up').onclick = async function () {
    if (!parsed) return; $('up').disabled = true;
    try { await Store.restore(parsed, function (t) { say('m3', t + '…'); }); say('m3', '匯入完成。'); await show(); }
    catch (x) { console.error(x); say('m3', '匯入到一半中斷了，請再按一次，已匯入的不會重複。', true); $('up').disabled = false; }
  };
  try { await show(); } catch (e) { console.error(e); say('m1', '讀不到設定，請重新整理。', true); }
});
