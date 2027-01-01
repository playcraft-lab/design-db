// 全站導覽列：每一頁最上方都是這一條。要加新頁面，在 PAGES 加一行，新頁面的 <body> 後面放 <script src="nav.js"></script>。
// 用 div 而不用 <nav>：打版工具和遊戲頁各自的分頁也是 <nav>，分開才不會互相影響。
(function () {
  'use strict';
  // [檔名, 手機顯示的短名, 電腦才顯示的前半, 後半]
  var PAGES = [
    ['index.html', '首頁', '', ''],
    ['道具服打版資料庫.html', '道具服', '', '打版'],
    ['cosplay製作.html', 'cosplay', '', ' 製作'],
    ['戲劇表演.html', '戲劇', '', '表演'],
    ['遊戲設計資料庫.html', '遊戲', '', '設計'],
    ['素材收藏.html', '素材', '', '收藏'],
    ['設定與備份.html', '設定', '', '與備份'],
    ['AI交接紀錄.html', '交接', 'AI ', '紀錄']
  ];
  var here = decodeURIComponent(location.pathname.split('/').pop() || '') || 'index.html';
  var bar = document.createElement('div');
  bar.className = 'site'; bar.setAttribute('role', 'navigation'); bar.setAttribute('aria-label', '網站');
  PAGES.forEach(function (p) {
    var a = document.createElement('a'); a.href = p[0];
    [p[2], null, p[3]].forEach(function (t) {
      if (t === null) return a.append(p[1]);
      if (t) { var s = document.createElement('span'); s.textContent = t; a.append(s); }
    });
    a.setAttribute('aria-label', p[2] + p[1] + p[3]);
    if (p[0] === here) a.setAttribute('aria-current', 'page');
    bar.append(a);
  });
  var out = document.createElement('button'); out.type = 'button'; out.textContent = '登出'; out.setAttribute('data-logout', '');
  bar.append(out);
  document.currentScript.before(bar);
})();
