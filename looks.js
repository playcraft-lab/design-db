// 打版頁的 cosplay 角色：讀製作單，提供角色清單，並在 3D 圖旁邊顯示角色的原始圖。
// 圖片只用有時效的網址顯示，不存進程式庫。製作單的讀寫在 cosplay.js。
window.Looks = (function () {
  'use strict';
  var L = [], urls = {}, at = 0, cb = null, cur = null, n = 0;
  var $ = function (i) { return document.getElementById(i); };
  var get = function (id) { return id ? L.find(function (c) { return c.id === id; }) : undefined; };
  function img(p, t) { var i = new Image(); i.src = urls[p]; i.alt = t; return i; }
  var pics = function (c) { return c ? c.images.filter(function (p) { return urls[p]; }) : []; };
  // id：目前打版的角色；沒有就收起來
  function draw(id) {
    var c = get(id), l = pics(c), box = $('ref'); if (id !== cur) { cur = id; n = 0; } if (n >= l.length) n = 0;
    box.hidden = !l.length; box.parentNode.classList.toggle('hasRef', !!l.length); box.replaceChildren(); if (!l.length) return;
    var t = document.createElement('p'), m = document.createElement('button'); t.textContent = c.title + '的原始圖';
    m.className = 'main'; m.setAttribute('aria-label', '放大原始圖'); m.append(img(l[n], c.title + '的原始圖'));
    m.onclick = function () { $('bigImg').replaceChildren(img(l[n], c.title + '的原始圖')); $('bigT').textContent = c.title; $('big').showModal(); };
    box.append(t, m);
    if (l.length > 1) {
      var r = document.createElement('div'); r.className = 'row';
      l.forEach(function (p, i) { var b = document.createElement('button'); b.setAttribute('aria-label', '看第 ' + (i + 1) + ' 張'); b.setAttribute('aria-pressed', i === n); b.append(img(p, '')); b.onclick = function () { n = i; draw(cur); $('ref').querySelectorAll('.row button')[i].focus(); }; r.append(b); });
      box.append(r);
    }
  }
  async function load() {
    var l = await Cosplay.all(), u = {};
    try { u = await Cosplay.links(l.flatMap(function (c) { return c.images; })); } catch (e) { console.error(e); } // 圖片讀不到時，角色和部件照樣能選
    L = l; urls = u; at = Date.now(); if (cb) cb();
  }
  // 製作單讀不到時，打版功能照常使用
  DB.ready.then(load).catch(function (e) { console.error(e); });
  // 在製作單頁改過、或網址快過期時，回到這一頁就更新
  document.addEventListener('visibilitychange', function () { if (!document.hidden && at && !document.querySelector('dialog[open]') && !(document.activeElement && document.activeElement.id === 'lookS') && Date.now() - at > 6e4) load().catch(console.error); });
  return { list: function () { return L; }, get: get, draw: draw, ready: function (f) { cb = f; if (at) f(); } };
})();
