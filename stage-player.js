// 演出播放器：全螢幕場景、字幕、音樂。網站的「戲劇表演」頁和下載的演出檔（沒有網路也能播）用的是同一份。
// 這個檔案會整份放進演出檔，所以不可依賴其他檔案、不可連網，也不可出現 script 結尾標籤的寫法。
window.Stage = (function () {
  'use strict';
  // ── 劇本文字 → 一句一句的字幕 ──
  // 角色：台詞／（舞台指示，觀眾看不到）／一個減號代表這時不顯示字幕
  function cues(text) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (l) {
      l = l.trim(); if (!l) return;
      if (/^[-－—]$/.test(l)) return out.push({ who: '', text: '', note: '' });
      if (/^[（(][^）)]*[）)]$/.test(l)) return out.push({ who: '', text: '', note: l.slice(1, -1), skip: true });
      var m = l.match(/^([^：:。，！？!?]{1,14})[：:]\s*(.+)$/), who = m && !/\d$/.test(m[1]) ? m[1].trim() : '', t = who ? m[2] : l, note = '';
      // 台詞開頭的（害怕）是給演員看的，不放進字幕
      var a = t.match(/^[（(]([^）)]*)[）)]\s*(.+)$/); if (a) { note = a[1]; t = a[2]; }
      var b = who.match(/^(.+?)[（(]([^）)]*)[）)]$/); if (b) { who = b[1]; note = b[2]; }
      out.push({ who: who, text: t, note: note });
    });
    return out;
  }
  // 這一場實際要放的音樂：「接續上一場」就往前找
  function musicAt(scenes, i) { for (; i >= 0; i--) if (scenes[i].music !== 'keep') return scenes[i].music === 'stop' ? '' : scenes[i].music; return ''; }

  var CSS = '.sp{position:fixed;inset:0;z-index:99;background:#000;color:#fff;overflow:hidden;font:500 18px/1.5 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;user-select:none;-webkit-user-select:none}.sp *{box-sizing:border-box}.sp [hidden]{display:none!important}.sp.idle{cursor:none}'
    + '.sp-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0;transition:opacity .8s}.sp-img.on{opacity:1}'
    + '.sp-title{position:absolute;inset:0 6vw 18vh;display:grid;place-items:center;text-align:center;font-size:7vw;font-weight:700;line-height:1.3}'
    + '.sp-cap{position:absolute;left:0;right:0;bottom:0;padding:1.6vw 4vw 2vw;background:rgba(0,0,0,.76);text-align:center;font-weight:700;line-height:1.35;overflow-wrap:anywhere;text-wrap:balance}.sp-cap b{color:#ffd95a;margin-right:.5em}.sp-cap.s{font-size:3.6vw}.sp-cap.m{font-size:4.7vw}.sp-cap.l{font-size:5.8vw}'
    + '.sp-black{position:absolute;inset:0;background:#000}'
    + '.sp button{min-height:48px;padding:8px 16px;border:1px solid #ffffff73;border-radius:8px;background:#1f2937;color:#fff;font:inherit;font-weight:700;cursor:pointer}.sp button:hover{background:#374151}.sp button:focus-visible{outline:3px solid #ffd95a;outline-offset:2px}.sp button.go{background:#1f4fa3;border-color:#9db9ee}.sp button.hot{background:#8c1d18;border-color:#f2b8b5}'
    + '.sp-bar{position:absolute;left:0;right:0;top:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;background:rgba(10,15,25,.9);transition:opacity .2s}.sp.idle .sp-bar{opacity:0;pointer-events:none}.sp-bar span{margin-left:auto}.sp input[type=range]{width:120px;height:32px;accent-color:#ffd95a}.sp-vol{display:flex;gap:6px;align-items:center}'
    + '.sp-msg{position:absolute;top:84px;left:50%;transform:translateX(-50%);background:#8c1d18;padding:10px 18px;border-radius:8px;max-width:90vw}'
    + '.sp-start{position:absolute;inset:0;background:#101828;overflow:auto;padding:5vh 5vw}.sp-start>div{max-width:820px;margin:auto}.sp-start h1{font-size:40px;line-height:1.3;margin:0 0 12px;overflow-wrap:anywhere}.sp-start p{margin:0 0 14px}.sp-start .go{font-size:26px;min-height:72px;padding:12px 40px}.sp-start .row{display:flex;flex-wrap:wrap;gap:12px;margin:20px 0}.sp-warn{background:#8c1d18;border-radius:8px;padding:10px 14px}.sp-start table{border-collapse:collapse;width:100%}.sp-start td{border-top:1px solid #ffffff33;padding:8px 10px 8px 0;vertical-align:top}.sp-start td:first-child{white-space:nowrap;font-weight:700;color:#ffd95a}'
    + '.sp.desk{display:grid;grid-template-rows:auto auto auto minmax(0,1fr);gap:12px;padding:14px;background:#101828}.desk .now,.desk .next{border-radius:10px;padding:12px 16px;background:#1f2937;overflow-wrap:anywhere}.desk small{display:block;color:#cbd5e1;font-size:15px}.desk .now{font-size:24px;font-weight:700}.desk .next{font-size:30px;font-weight:700;background:#1f4fa3}.desk em{color:#ffd95a;font-style:normal;font-size:20px;display:block}.desk .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.desk .row .go{flex:1 1 220px;font-size:26px;min-height:76px}.desk .list{overflow:auto;border:1px solid #ffffff33;border-radius:10px;padding:8px}.desk .list button{display:block;width:100%;text-align:left;border:0;background:none;font-weight:500;min-height:40px;padding:6px 10px}.desk .list button.sc{font-weight:700;color:#ffd95a;margin-top:6px}.desk .list button[aria-current]{background:#1f4fa3}.desk .list p{margin:0;padding:4px 10px;color:#cbd5e1;font-size:16px}'
    + '@media(max-width:600px){.sp-bar{gap:6px;padding:6px}.sp-bar button{padding:4px 10px;min-height:44px;font-size:16px}.sp-start h1{font-size:30px}}';

  // show：{title, size, names, scenes:[{title,img,music,text}], tracks:{編號:{name,loop,vol,url}}}
  // o：{at 從第幾場開始, exit 離開時要做的事（演出檔沒有）}
  function play(show, o) {
    o = o || {};
    var S = show.scenes.map(function (s) { return { title: s.title, img: s.img, music: s.music || 'keep', all: cues(s.text) }; });
    var si = Math.max(0, Math.min(o.at || 0, S.length - 1)), ci = -1, started = false, black = false, cap = true, vol = 1, lastGo = 0, idle, msgT, deck = null, lock = null, ended = false;
    var cur = '', muted = false, players = {}, doc = document;
    var el = function (d, tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    var btn = function (d, text, fn, cls) { var b = el(d, 'button', cls, text); b.type = 'button'; b.onclick = function (e) { e.stopPropagation(); fn(b); }; return b; };
    var style = function (d) { var s = el(d, 'style'); s.textContent = CSS; d.head.append(s); return s; };

    var css = style(doc), root = el(doc, 'div', 'sp'), a = el(doc, 'img', 'sp-img'), b = el(doc, 'img', 'sp-img'), title = el(doc, 'div', 'sp-title'), line = el(doc, 'div', 'sp-cap ' + (/^[sml]$/.test(show.size) ? show.size : 'm')), dark = el(doc, 'div', 'sp-black'), bar = el(doc, 'div', 'sp-bar'), msg = el(doc, 'div', 'sp-msg');
    a.alt = b.alt = ''; line.setAttribute('aria-live', 'polite'); msg.setAttribute('role', 'status'); msg.hidden = true; dark.hidden = true;
    root.append(a, b, title, line, dark, bar, msg);
    S.forEach(function (s) { if (s.img) { var i = new Image(); i.src = s.img; s.pre = i; } }); // 先載入，換場才不會閃

    // ── 音樂 ──
    function player(id) {
      var t = show.tracks[id]; if (!t || !t.url) return null;
      if (!players[id]) { var x = new Audio(t.url); x.loop = t.loop !== false; x.preload = 'auto'; x.onended = x.onerror = render; players[id] = x; }
      return players[id];
    }
    var level = function (id) { var v = show.tracks[id].vol; return Math.max(0, Math.min(1, (v == null ? 100 : v) / 100 * vol)); };
    function fade(id, to, ms, stop) {
      var x = players[id]; if (!x) return; clearInterval(x.fading); var from = x.volume, t0 = Date.now();
      x.fading = setInterval(function () {
        var k = Math.min(1, (Date.now() - t0) / ms); x.volume = Math.max(0, Math.min(1, from + (to - from) * k));
        if (k === 1) { clearInterval(x.fading); if (stop) { x.pause(); if (stop === 'reset') x.currentTime = 0; } }
      }, 40);
    }
    function sound(id, fresh) {
      var x = player(id); if (!x) { if (id) say('這首音樂不在這個檔案裡：' + ((show.tracks[id] || {}).name || '')); return; }
      if (fresh) x.currentTime = 0; if (x.paused) x.volume = 0; muted = false;
      x.play().then(render, function () { muted = true; say('音樂放不出來，請按「播放音樂」再試一次。'); render(); });
      fade(id, level(id), 800);
    }
    var on = function () { var x = players[cur]; return !!x && !x.paused && !muted && !x.ended; };
    function scene(dir) {
      var m = musicAt(S, si);
      if (m !== cur) { if (cur) fade(cur, 0, 1200, 'reset'); cur = m; muted = false; if (m) sound(m, true); }
      else if (m && dir > 0 && S[si].music === m && !on()) sound(m, true); // 這一場指定要放，就算剛才手動停過也重新播
    }
    function music() {
      if (!cur) return say('這一場沒有設定音樂。');
      if (on()) { muted = true; fade(cur, 0, 700, true); } else sound(cur, players[cur] && players[cur].ended);
      render();
    }
    function volume(v) { vol = Math.max(0, Math.min(1, v)); if (on()) { clearInterval(players[cur].fading); players[cur].volume = level(cur); } render(); }

    // ── 換句、換場 ──
    var step = function (i, d) { var l = S[si].all; for (i += d; i >= 0 && i < l.length; i += d) if (!l[i].skip) return i; return d > 0 ? l.length : -1; };
    function next() {
      if (!started) return; var t = Date.now(); if (t - lastGo < 220) return; lastGo = t; // 避免手抖連按兩下
      var i = step(ci, 1);
      if (i < S[si].all.length) ci = i;
      else if (si < S.length - 1) { si++; ci = -1; scene(1); }
      else { if (!ended) say('已經是最後一句了。'); ended = true; }
      render();
    }
    function prev() {
      if (!started) return; ended = false;
      if (ci >= 0) ci = step(ci, -1); else if (si > 0) { si--; ci = step(S[si].all.length, -1); scene(-1); }
      render();
    }
    function jump(s, c) { if (!started || s < 0 || s >= S.length) return; var d = s - si; si = s; ci = c; ended = false; if (d) scene(d); render(); }
    function peek() {
      var i = step(ci, 1), notes = S[si].all.slice(ci + 1, i).map(function (x) { return x.note; });
      if (i < S[si].all.length) return { c: S[si].all[i], notes: notes };
      return si < S.length - 1 ? { scene: S[si + 1].title || '下一場', notes: notes } : { end: true, notes: notes };
    }

    // ── 畫面 ──
    function say(t) { msg.textContent = t; msg.hidden = false; clearTimeout(msgT); msgT = setTimeout(function () { msg.hidden = true; }, 3500); if (deck && !deck.w.closed) deck.msg.textContent = t; }
    var words = function (c) { return (c.who && show.names !== false ? c.who + '：' : '') + (c.text || '（不顯示字幕）'); };
    function render() {
      var s = S[si], c = s.all[ci], img = s.img || '';
      var now = a.classList.contains('on') ? a : b, other = now === a ? b : a;
      if ((now.dataset.s || '') !== (img ? si + '' : '')) { now.classList.remove('on'); if (img) { other.src = img; other.dataset.s = si; other.classList.add('on'); } else { a.dataset.s = b.dataset.s = ''; } }
      title.textContent = s.title; title.hidden = !!img || !started;
      line.replaceChildren(); if (c && c.who && show.names !== false) line.append(el(doc, 'b', '', c.who)); if (c) line.append(c.text);
      line.hidden = !cap || !c || !c.text; dark.hidden = !black;
      bM.textContent = on() ? '停止音樂' : '播放音樂'; bM.className = on() ? 'hot' : ''; bC.textContent = cap ? '隱藏字幕' : '顯示字幕'; bB.textContent = black ? '恢復畫面' : '黑畫面'; range.value = vol * 100;
      bF.textContent = doc.fullscreenElement ? '離開全螢幕' : '全螢幕'; where.textContent = '第 ' + (si + 1) + '／' + S.length + ' 場';
      if (deck && !deck.w.closed) drawDeck();
    }
    function wake() { root.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(function () { if (started && !bar.contains(doc.activeElement)) root.classList.add('idle'); }, 2500); }
    function full() { var p = doc.fullscreenElement ? doc.exitFullscreen() : root.requestFullscreen ? root.requestFullscreen() : null; if (p) p.catch(function () {}); if (doc.activeElement) doc.activeElement.blur(); }
    function slider(d) { var r = el(d, 'input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = 100; r.setAttribute('aria-label', '音樂音量'); r.oninput = function () { volume(r.value / 100); }; r.onchange = function () { r.blur(); }; r.onclick = function (e) { e.stopPropagation(); }; return r; }
    // 按完就把焦點還給畫面，之後按空白鍵才會是「下一句」，不會又按到同一顆按鈕
    var act = function (fn) { return function (x) { fn(); x.blur(); wake(); }; };
    var bM = btn(doc, '', act(music)), bC = btn(doc, '', act(function () { cap = !cap; render(); })), bB = btn(doc, '', act(function () { black = !black; render(); })), bF = btn(doc, '', full), range = slider(doc), where = el(doc, 'span');
    var vl = el(doc, 'label', 'sp-vol', '音量'); vl.append(range);
    bar.append(btn(doc, '上一句', act(prev)), btn(doc, '下一句', act(next), 'go'), bM, vl, btn(doc, '上一場', act(function () { jump(si - 1, -1); })), btn(doc, '下一場', act(function () { jump(si + 1, -1); })), bC, bB, btn(doc, '操作台', act(openDeck)), bF);
    if (o.exit) bar.append(btn(doc, '離開演出', function (x) { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = '確定離開'; setTimeout(function () { x.dataset.sure = ''; x.textContent = '離開演出'; }, 3000); } else quit(); }));
    bar.append(where); bar.onclick = function (e) { e.stopPropagation(); };

    // ── 操作台：另開一個視窗給操作的人看，觀眾只看得到投影畫面 ──
    function openDeck() {
      if (deck && !deck.w.closed) return deck.w.focus();
      var w = window.open('', '', 'width=900,height=760'); if (!w) return say('瀏覽器擋住了新視窗，請允許彈出式視窗後再按一次。');
      var d = w.document; d.title = '操作台'; d.documentElement.lang = 'zh-Hant-TW'; style(d);
      var r = el(d, 'div', 'sp desk'), D = { w: w, now: el(d, 'div', 'now'), next: el(d, 'div', 'next'), list: el(d, 'div', 'list'), vol: slider(d), msg: el(d, 'small'), rows: [] };
      var off = function (fn) { return function (x) { fn(); x.blur(); }; };
      D.m = btn(d, '', off(music)); D.c = btn(d, '', off(function () { cap = !cap; render(); })); D.b = btn(d, '', off(function () { black = !black; render(); }));
      var r1 = el(d, 'div', 'row'), r2 = el(d, 'div', 'row'), top = el(d, 'div'); top.style.cssText = 'display:grid;gap:8px';
      var L = el(d, 'label', 'sp-vol', '音量'); L.append(D.vol);
      r1.append(btn(d, '上一句', off(prev)), btn(d, '下一句（空白鍵）', off(next), 'go')); r2.append(D.m, L, D.b, D.c, D.msg); top.append(D.now, D.next);
      S.forEach(function (s, i) {
        var h = btn(d, '第 ' + (i + 1) + ' 場　' + s.title, off(function () { jump(i, -1); }), 'sc'); D.list.append(h); D.rows.push([i, -1, h]);
        s.all.forEach(function (c, j) { if (c.skip) return D.list.append(el(d, 'p', '', '（' + c.note + '）')); var x = btn(d, words(c), off(function () { jump(i, j); })); D.list.append(x); D.rows.push([i, j, x]); });
      });
      r.append(top, r1, r2, D.list); d.body.append(r); d.addEventListener('keydown', key); deck = D; render();
    }
    function drawDeck() {
      var D = deck, d = D.w.document, c = S[si].all[ci], p = peek();
      D.now.replaceChildren(el(d, 'small', '', '現在　第 ' + (si + 1) + '／' + S.length + ' 場　' + S[si].title), c ? words(c) : '（只有場景，還沒有字幕）');
      D.next.replaceChildren(el(d, 'small', '', started ? '按下去會出現' : '等投影畫面按「開始演出」'), p.c ? words(p.c) : p.end ? '演出結束，沒有下一句' : '換場：' + p.scene);
      var n = p.notes.concat(p.c && p.c.note ? [p.c.note] : []).filter(Boolean); if (n.length) D.next.prepend(el(d, 'em', '', '（' + n.join('）（') + '）'));
      D.m.textContent = on() ? '停止音樂' : '播放音樂'; D.m.className = on() ? 'hot' : ''; D.c.textContent = cap ? '隱藏字幕' : '顯示字幕'; D.b.textContent = black ? '恢復畫面' : '黑畫面'; D.vol.value = vol * 100;
      D.rows.forEach(function (x) { if (x[0] === si && x[1] === ci) { if (!x[2].hasAttribute('aria-current')) { x[2].setAttribute('aria-current', 'true'); x[2].scrollIntoView({ block: 'center' }); } } else x[2].removeAttribute('aria-current'); });
    }

    // ── 鍵盤與簡報筆（簡報筆送出的是 PageDown／PageUp）──
    function key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return; var k = e.key, tag = e.target.tagName;
      if (k === 'F5') return e.preventDefault(); // 簡報筆的「開始」鍵會重新整理網頁，演出時擋掉
      if (!started) return;
      if (tag === 'BUTTON' && (k === 'Enter' || k === ' ')) { if (e.repeat) e.preventDefault(); return; }
      if (tag === 'INPUT' && /^Arrow/.test(k)) return;
      var f = { ' ': next, Enter: next, ArrowRight: next, PageDown: next, ArrowLeft: prev, PageUp: prev, Backspace: prev, ArrowUp: function () { volume(vol + .1); }, ArrowDown: function () { volume(vol - .1); }, m: music, b: function () { black = !black; render(); }, '.': function () { black = !black; render(); }, c: function () { cap = !cap; render(); }, f: full }[k.length === 1 ? k.toLowerCase() : k];
      if (!f) return; e.preventDefault(); if (!e.repeat || /^Arrow(Up|Down)$/.test(k)) f();
    }
    function guard(e) { if (started) { e.preventDefault(); e.returnValue = ''; } }
    function closeDeck() { if (deck && !deck.w.closed) deck.w.close(); }
    function awake() { if (started && !doc.hidden && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { lock = l; }, function () {}); }
    function quit() {
      started = false; Object.keys(players).forEach(function (i) { clearInterval(players[i].fading); players[i].pause(); });
      closeDeck(); clearTimeout(idle); if (lock) lock.release().catch(function () {}); if (doc.fullscreenElement) doc.exitFullscreen().catch(function () {});
      doc.removeEventListener('keydown', key); doc.removeEventListener('fullscreenchange', render); doc.removeEventListener('visibilitychange', awake); removeEventListener('beforeunload', guard); removeEventListener('pagehide', closeDeck);
      root.remove(); css.remove(); o.exit();
    }

    // ── 開始前的檢查畫面 ──
    var st = el(doc, 'div', 'sp-start'), box = el(doc, 'div'), row = el(doc, 'div', 'row'), test = null;
    var names = Object.keys(show.tracks).filter(function (i) { return S.some(function (s) { return s.music === i; }); }), miss = names.filter(function (i) { return !show.tracks[i].url; });
    box.append(el(doc, 'h1', '', show.title || '演出'), el(doc, 'p', '', S.length + ' 個場景，' + S.reduce(function (n, s) { return n + s.all.filter(function (c) { return !c.skip; }).length; }, 0) + ' 句字幕，' + names.length + ' 首音樂。' + (o.at ? '從第 ' + (si + 1) + ' 場開始。' : '')));
    if (miss.length) box.append(el(doc, 'p', 'sp-warn', '這台裝置沒有這些音樂，演出時不會有聲音：' + miss.map(function (i) { return show.tracks[i].name; }).join('、')));
    var bS = btn(doc, '開始演出', function () {
      if (test) { test.pause(); test.currentTime = 0; test = null; }
      started = true; st.remove(); cur = ''; var m = musicAt(S, si); cur = m; if (m) sound(m, true); render(); wake(); awake(); bS.blur();
      if (!doc.fullscreenElement && root.requestFullscreen) root.requestFullscreen().catch(function () {});
    }, 'go');
    row.append(bS);
    var ready = names.filter(function (i) { return show.tracks[i].url; })[0];
    if (ready) row.append(btn(doc, '先試聲音', function (x) { if (test && !test.paused) { test.pause(); x.textContent = '先試聲音'; } else { test = player(ready); test.volume = level(ready); test.play().catch(function () { say('放不出聲音，請檢查喇叭和音樂檔。'); }); x.textContent = '停止試聽'; } }));
    row.append(btn(doc, '開啟操作台', openDeck)); if (o.exit) row.append(btn(doc, '返回', quit)); box.append(row);
    box.append(el(doc, 'p', '', '操作台是另一個視窗，可以先看到下一句。接投影機時，把電腦設成「延伸」螢幕，這個畫面拖到投影機，操作台留在電腦上。只有一個螢幕也能演，滑鼠動一下就會出現按鈕。'));
    var tb = el(doc, 'table'); [['空白鍵、→、點一下畫面', '下一句（簡報筆的下一頁也可以）'], ['←', '上一句'], ['M', '停止或繼續音樂'], ['↑、↓', '音樂大聲、小聲'], ['B', '黑畫面'], ['C', '隱藏或顯示字幕'], ['F', '全螢幕']].forEach(function (x) { var r = el(doc, 'tr'); r.append(el(doc, 'td', '', x[0]), el(doc, 'td', '', x[1])); tb.append(r); });
    box.append(tb); st.append(box); root.append(st); st.onclick = function (e) { e.stopPropagation(); };

    root.onclick = function () { next(); }; root.onmousemove = wake; root.ontouchstart = wake;
    doc.addEventListener('keydown', key); doc.addEventListener('fullscreenchange', render); doc.addEventListener('visibilitychange', awake); addEventListener('beforeunload', guard); addEventListener('pagehide', closeDeck);
    doc.body.append(root); render(); bS.focus();
  }
  return { cues: cues, musicAt: musicAt, play: play };
})();
