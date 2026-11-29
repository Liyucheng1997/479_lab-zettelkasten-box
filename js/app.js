/* 卡片盒 · 界面与数据：卡片柜 → 盒子 → 卡片 */
(function () {
  'use strict';
  var Z = window.ZK;
  var KEY = 'zettelkasten.v2', THEME_KEY = 'zettelkasten.theme', LIT = 'lit';
  var SOFT_LIMIT = 500; /* 一张卡片建议的字数上限，相当于一张 A6 纸 */
  var BAD_KEY = /[\s\[\]|<>&"'`\/]/;

  /* ---------- 小工具 ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag), k, v;
    for (k in attrs || {}) {
      v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) kid.forEach(function (x) { add(el, x); });
    else el.appendChild(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  var ICONS = {
    plus: '<path d="M5 12h14M12 5v14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    fwd: '<path d="m9 18 6-6-6-6"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    branch: '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
    next: '<path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
    star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>'
  };
  function ico(name, size, sw) {
    size = size || 16;
    return h('span', { class: 'ico', html: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.75) + '" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>' });
  }
  function toast(msg, kind) {
    var t = h('div', { class: 'toast' + (kind ? ' toast-' + kind : '') }, msg);
    document.getElementById('toasts').appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove(); }, 400); }, 2200);
  }
  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function daysAgo(ts) { return Math.floor((Date.now() - ts) / 86400000); }
  function download(name, text, type) {
    var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: type })), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function zhCmp(a, b) { return a.localeCompare(b, 'zh-Hans-CN'); }

  /* ---------- 数据 ----------
   * 盒子：db.boxes[盒号]；卡片地址 = 盒号/盒内编号（如 3/1a）；文献卡片在文献盒里，地址是引用键。 */
  var db, cache = null;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { db = normalize(JSON.parse(raw)); return; }
    } catch (e) { console.error(e); }
    db = window.ZK_SEED();
    save();
  }
  function normalize(d) {
    if (!d || typeof d.cards !== 'object' || !d.cards || typeof d.boxes !== 'object' || !d.boxes) throw new Error('不是卡片盒的备份文件');
    d.retired = d.retired || []; d.fleeting = d.fleeting || []; d.index = d.index || {};
    return d;
  }
  function save() {
    cache = null;
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { toast('保存失败：浏览器存储空间不足，请先导出备份', 'error'); }
  }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function card(id) { return id != null && own(db.cards, id) ? db.cards[id] : null; }
  function taken(id) { return !!card(id) || db.retired.indexOf(id) >= 0; }
  function isTopicId(id) { var m = /^(\d+)\/(.+)$/.exec(id); return !!m && Z.isMainId(m[2]); }
  function seqOf(c) { return c.id.slice(c.box.length + 1); }
  function boxList() { return Object.keys(db.boxes).sort(function (a, b) { return a - b; }); }
  function boxExists(b) { return b === LIT || own(db.boxes, b); }
  function boxName(b) { return b === LIT ? '文献盒' : (own(db.boxes, b) ? db.boxes[b].name : ''); }
  function cmpCards(a, b) {
    if (a.box !== b.box) return a.box === LIT ? 1 : b.box === LIT ? -1 : a.box - b.box;
    return a.box === LIT ? a.id.localeCompare(b.id) : Z.compareIds(seqOf(a), seqOf(b));
  }

  function derived() {
    if (cache) return cache;
    var all = [], byBox = {}, out = {}, back = {}, kws = {};
    Object.keys(db.cards).forEach(function (id) {
      var c = db.cards[id];
      all.push(c);
      out[id] = Z.parseLinks(c.body);
      out[id].forEach(function (t) { (back[t] = back[t] || []).push(id); });
    });
    all.sort(cmpCards);
    all.forEach(function (c) { (byBox[c.box] = byBox[c.box] || []).push(c); });
    Object.keys(db.index).forEach(function (k) {
      db.index[k].forEach(function (id) { (kws[id] = kws[id] || []).push(k); });
    });
    return (cache = { all: all, byBox: byBox, out: out, back: back, kws: kws });
  }
  function cardsIn(b) { return derived().byBox[b] || []; }
  function cardsOf(ids) { return (ids || []).map(card).filter(Boolean).sort(cmpCards); }
  function resolveLink(id) { return card(id); }

  function computeId(pl) {
    var pre = pl.box + '/', ref = card(pl.ref);
    var seqs = cardsIn(pl.box).map(seqOf).concat(
      db.retired.filter(function (x) { return x.indexOf(pre) === 0 && isTopicId(x); }).map(function (x) { return x.slice(pre.length); }));
    function has(s) { return taken(pre + s); }
    if (pl.type === 'top' || !ref || ref.box !== pl.box) return pre + Z.newTop(seqs);
    return pre + (pl.type === 'branch' ? Z.branchFrom(seqOf(ref), has) : Z.continueAfter(seqOf(ref), has));
  }
  function autoKey(author, year) {
    var a = String(author || '').split(/[,，、;；&]/)[0].trim();
    if (/\s/.test(a)) a = a.split(/\s+/).pop();
    a = a.replace(new RegExp(BAD_KEY.source, 'g'), '');
    var base = a + String(year || '').replace(/\D/g, '');
    if (!base || /^\d+$/.test(base)) return '';
    var k = base, suffix = 'a';
    while (taken(k)) { suffix = String.fromCharCode(suffix.charCodeAt(0) + 1); k = base + suffix; }
    return k;
  }
  function setKeywords(id, words) {
    Object.keys(db.index).forEach(function (k) {
      db.index[k] = db.index[k].filter(function (x) { return x !== id; });
      if (!db.index[k].length) delete db.index[k];
    });
    words.forEach(function (k) {
      if (!own(db.index, k)) db.index[k] = [];
      if (db.index[k].indexOf(id) < 0) db.index[k].push(id);
    });
  }
  function splitWords(s) {
    var seen = {};
    return String(s || '').split(/[,，、;；\n]/).map(function (x) { return x.trim(); })
      .filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; });
  }

  /* ---------- 状态与路由 ----------
   * #home  #box/3  #box/3/1a  #box/lit/Luhmann1981  #inbox  #index */
  var S = { view: 'home', box: null, sel: null, editing: null, trail: [], anim: null, lastBox: null, closing: null };
  var app = document.getElementById('app'), page, acEl = null;

  function readRoute() {
    var m = location.hash.slice(1).split('/'), r = { view: 'home', box: null, sel: null };
    if (m[0] === 'inbox' || m[0] === 'index') r.view = m[0];
    else if (m[0] === 'box' && m[1]) {
      var rest = '';
      try { rest = decodeURIComponent(m.slice(2).join('/')); } catch (e) {}
      r.view = 'box'; r.box = m[1];
      r.sel = rest ? (m[1] === LIT ? rest : m[1] + '/' + rest) : null;
    }
    return r;
  }
  function writeRoute(push) {
    var hash = '#' + S.view;
    if (S.view === 'box') {
      hash += '/' + S.box;
      if (S.sel) hash += '/' + (S.box === LIT ? encodeURIComponent(S.sel) : S.sel.slice(S.box.length + 1));
    }
    if (location.hash !== hash) history[push ? 'pushState' : 'replaceState'](null, '', hash);
  }
  function guard() {
    if (!S.editing || !S.editing.dirty) return Promise.resolve(true);
    return confirmDlg({ title: '放弃未保存的内容？', msg: '这张卡片还没有保存，离开后写下的内容会丢失。', ok: '放弃', danger: true });
  }
  function nav(t, o) {
    o = o || {};
    return guard().then(function (ok) {
      if (!ok) return false;
      S.closing = t.view === 'home' && S.view !== 'home' ? (S.view === 'box' ? S.box : S.view) : null; /* 回柜子时把刚才那只抽屉推回去 */
      S.editing = null; S.view = t.view; S.box = t.box || null; S.sel = t.sel || null; S.anim = o.anim || null;
      if (t.view !== 'box') S.trail = [];
      else if (o.trail) { S.trail.push(o.trail); if (S.trail.length > 30) S.trail.shift(); }
      writeRoute(!o.replace);
      render();
      return true;
    });
  }
  function goHome() { nav({ view: 'home' }); }
  function openBox(b) { nav({ view: 'box', box: b }, { anim: 'open' }); }
  /* o.jump：顺着卡片上写的地址跳过去，记下从哪儿来，好再回去 */
  function openCard(id, o) {
    o = o || {};
    var c = card(id);
    if (!c) { toast('这张卡片不存在'); return; }
    var from = o.jump && S.view === 'box' && !S.editing && S.sel !== id ? S.sel : null;
    nav({ view: 'box', box: c.box, sel: id }, { anim: o.anim || 'jump', trail: from });
  }
  function flip(dir) {
    var list = cardsIn(S.box), i = list.indexOf(card(S.sel)), t = list[i + dir];
    if (t) openCard(t.id, { anim: dir > 0 ? 'next' : 'prev' });
  }
  window.addEventListener('popstate', function () {
    var r = readRoute();
    if (S.editing && S.editing.dirty) { writeRoute(true); nav(r); return; }
    S.editing = null; S.view = r.view; S.box = r.box; S.sel = r.sel; S.anim = 'jump'; render();
  });
  window.addEventListener('beforeunload', function (e) {
    if (S.editing && S.editing.dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- 弹层 ---------- */
  var modals = [];
  function openModal(o) {
    var done = false;
    var overlay = h('div', { class: 'modal-overlay', onmousedown: function (e) { if (e.target === overlay) close(); } });
    overlay.appendChild(h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal-header', style: 'cursor:default' }, h('span', null, o.title),
        h('button', { class: 'modal-x', 'aria-label': '关闭', onclick: function () { close(); } }, ico('x', 14, 2))),
      h('div', { class: 'modal-body' }, o.body),
      o.footer ? h('div', { class: 'modal-footer' }, o.footer) : h('div', { style: 'height:14px' })));
    document.body.appendChild(overlay);
    function close(val) {
      if (done) return;
      done = true;
      modals.splice(modals.indexOf(m), 1);
      overlay.remove();
      if (o.onClose) o.onClose(val);
    }
    var m = { close: close, enter: o.onEnter };
    modals.push(m);
    return m;
  }
  function confirmDlg(o) {
    return new Promise(function (resolve) {
      var m = openModal({
        title: o.title,
        body: h('div', { class: 'confirm modal-msg' }, o.msg || ''),
        footer: [
          h('button', { class: 'btn', onclick: function () { m.close(false); } }, '取消'),
          h('button', { class: 'btn ' + (o.danger ? 'btn-danger-solid' : 'btn-primary'), onclick: function () { m.close(true); } }, o.ok || '确定')
        ],
        onEnter: function () { m.close(true); },
        onClose: function (v) { resolve(!!v); }
      });
    });
  }
  function cardRow(c, cls, onclick) {
    return h('button', { class: cls, onclick: onclick },
      h('div', { class: 'sr-top' }, h('span', { class: 'sr-id mono' }, c.id),
        h('span', { class: 'sr-title' + (c.title ? '' : ' untitled') }, c.title || '无标题'),
        h('span', { class: 'sr-box' }, boxName(c.box))));
  }
  function matchCards(q, box, limit) {
    var all = box ? cardsIn(box) : derived().all;
    q = q.trim().toLowerCase();
    if (!q) return all.slice(0, limit);
    var a = [], b = [], c = [];
    all.forEach(function (x) {
      if (x.id.toLowerCase().indexOf(q) === 0) a.push(x);
      else if ((x.title || '').toLowerCase().indexOf(q) >= 0) b.push(x);
      else if ((x.body || '').toLowerCase().indexOf(q) >= 0) c.push(x);
    });
    return a.concat(b, c).slice(0, limit);
  }
  function pickCard(o) {
    return new Promise(function (resolve) {
      var list = h('div', { class: 'pick-list' });
      var input = h('input', { class: 'input', placeholder: '输入地址或标题', oninput: fill });
      function fill() {
        list.textContent = '';
        var rows = matchCards(input.value, o.box, 200);
        if (!rows.length) list.appendChild(h('div', { class: 'sr-empty' }, '没有找到卡片'));
        rows.forEach(function (c) { list.appendChild(cardRow(c, 'sr', function () { m.close(c.id); })); });
      }
      var m = openModal({
        title: o.title, body: h('div', { class: 'pick' }, input, list),
        onEnter: function () { var r = matchCards(input.value, o.box, 1)[0]; if (r) m.close(r.id); },
        onClose: function (v) { resolve(v || null); }
      });
      fill();
      input.focus();
    });
  }
  function popMenu(anchor, items) {
    closeMenu();
    var r = anchor.getBoundingClientRect();
    var menu = h('div', { class: 'popover menu', id: 'menu' }, items.map(function (it) {
      if (!it) return null;
      if (it === '-') return h('div', { class: 'menu-sep' });
      return h('div', { class: 'menu-item', role: 'menuitem', onclick: function () { closeMenu(); it.run(); } },
        h('span', { class: 'menu-icon' }, it.icon ? ico(it.icon, 15) : null), h('span', { class: 'menu-label' }, it.label));
    }));
    document.body.appendChild(menu);
    var w = menu.offsetWidth, ht = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    menu.style.top = (r.bottom + 6 + ht > innerHeight ? Math.max(8, r.top - ht - 6) : r.bottom + 6) + 'px';
    setTimeout(function () { document.addEventListener('mousedown', menuAway); }, 0);
  }
  function menuAway(e) { var m = document.getElementById('menu'); if (m && !m.contains(e.target)) closeMenu(); }
  function closeMenu() {
    var m = document.getElementById('menu');
    if (m) m.remove();
    document.removeEventListener('mousedown', menuAway);
  }

  /* ---------- 顶栏与搜索 ---------- */
  var searchBox, searchInput, searchPop = null, searchHits = [], searchOn = 0, inboxBtn;
  function buildTitlebar() {
    searchInput = h('input', {
      type: 'search', placeholder: '搜索地址、标题或正文', 'aria-label': '搜索', autocomplete: 'off',
      oninput: runSearch, onfocus: runSearch,
      onkeydown: function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (searchHits.length) { searchOn = (searchOn + (e.key === 'ArrowDown' ? 1 : searchHits.length - 1)) % searchHits.length; paintSearch(); }
        } else if (e.key === 'Enter') { if (searchHits[searchOn]) pickSearch(searchHits[searchOn]); }
        else if (e.key === 'Escape') { e.stopPropagation(); searchInput.value = ''; closeSearch(); searchInput.blur(); }
      }
    });
    searchBox = h('div', { class: 'search' }, ico('search', 16), searchInput, h('kbd', null, '/'));
    document.addEventListener('mousedown', function (e) { if (searchPop && !searchBox.contains(e.target)) closeSearch(); });
    inboxBtn = h('button', { class: 'tb-round', title: '闪念', 'aria-label': '闪念', onclick: function () { nav({ view: 'inbox' }); } });
    return h('header', { class: 'titlebar' },
      h('button', { class: 'brand', title: '回到卡片柜', onclick: goHome }, h('div', { class: 'logo-mark' }, 'Z'),
        h('div', { class: 'brand-text' }, h('div', { class: 'brand-name' }, '卡片盒'), h('div', { class: 'brand-sub' }, 'Zettelkasten'))),
      searchBox,
      h('div', { class: 'tb-space' }),
      h('button', { class: 'btn btn-primary', title: '记一条闪念', onclick: quickCapture }, ico('plus', 15, 2), h('span', { class: 'btn-text' }, '记一笔')),
      inboxBtn,
      h('button', { class: 'tb-round', id: 'themeBtn', title: '切换深色 / 浅色', 'aria-label': '切换深色或浅色', onclick: toggleTheme }),
      h('button', { class: 'tb-round', title: '更多', 'aria-label': '更多', onclick: function (e) { moreMenu(e.currentTarget); } }, ico('more', 18)));
  }
  function paintInbox() {
    inboxBtn.textContent = '';
    add(inboxBtn, [ico('zap', 17), db.fleeting.length ? h('span', { class: 'tb-badge' }, db.fleeting.length) : null]);
  }
  function runSearch() {
    var q = searchInput.value.trim();
    if (!q) { closeSearch(); return; }
    var lq = q.toLowerCase();
    searchHits = matchCards(q, null, 30).map(function (c) { return { card: c }; });
    db.fleeting.forEach(function (f) { if (f.text.toLowerCase().indexOf(lq) >= 0) searchHits.push({ fleeting: f }); });
    searchOn = 0;
    if (!searchPop) { searchPop = h('div', { class: 'search-pop' }); searchBox.appendChild(searchPop); }
    paintSearch();
  }
  function paintSearch() {
    var q = searchInput.value.trim().toLowerCase();
    searchPop.textContent = '';
    if (!searchHits.length) { searchPop.appendChild(h('div', { class: 'sr-empty' }, '没有找到相关卡片')); return; }
    searchHits.forEach(function (hit, i) {
      var c = hit.card, body = c ? Z.plain(c.body) : hit.fleeting.text.replace(/\s+/g, ' ');
      var at = body.toLowerCase().indexOf(q), from = Math.max(0, at - 16);
      var row = h('div', { class: 'sr' + (i === searchOn ? ' on' : ''), onmousedown: function (e) { e.preventDefault(); pickSearch(hit); }, onmousemove: function () { if (searchOn !== i) { searchOn = i; paintSearch(); } } },
        h('div', { class: 'sr-top' }, h('span', { class: 'sr-id mono' }, c ? c.id : '闪念'),
          h('span', { class: 'sr-title' }, c ? (c.title || '无标题') : body.slice(0, 40)),
          c ? h('span', { class: 'sr-box' }, boxName(c.box)) : null),
        c ? h('div', { class: 'sr-snip' }, (from > 0 ? '…' : '') + body.slice(from, from + 90)) : null);
      searchPop.appendChild(row);
      if (i === searchOn) row.scrollIntoView({ block: 'nearest' });
    });
  }
  function pickSearch(hit) {
    searchInput.value = ''; closeSearch(); searchInput.blur();
    if (hit.card) openCard(hit.card.id); else nav({ view: 'inbox' });
  }
  function closeSearch() { if (searchPop) { searchPop.remove(); searchPop = null; } searchHits = []; }

  function paintThemeBtn() {
    var b = document.getElementById('themeBtn');
    b.textContent = '';
    b.appendChild(ico(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon', 17));
  }
  function toggleTheme() {
    var t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    paintThemeBtn();
  }
  function moreMenu(anchor) {
    popMenu(anchor, [
      { label: '卡片盒笔记法', icon: 'help', run: showHelp },
      '-',
      { label: '导出备份（JSON）', icon: 'down', run: exportJson },
      { label: '导出为 Markdown', icon: 'down', run: exportMd },
      { label: '从备份导入…', icon: 'up', run: importJson }
    ]);
  }
  function quickCapture() {
    var ta = h('textarea', { class: 'input', style: 'width:420px;max-width:100%;min-height:120px;font-size:15px', placeholder: '想到什么先记下来，之后再整理成卡片' });
    function ok() {
      var t = ta.value.trim();
      if (!t) { ta.focus(); return; }
      db.fleeting.unshift({ id: 'f' + Date.now(), text: t, created: Date.now() });
      save(); m.close(); toast('已记入闪念', 'success');
      if (S.editing) paintInbox(); else render();
    }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ok(); } });
    var m = openModal({
      title: '记一条闪念', body: ta,
      footer: [h('button', { class: 'btn', onclick: function () { m.close(); } }, '取消'), h('button', { class: 'btn btn-primary', onclick: ok }, '记下')]
    });
    ta.focus();
  }
  function showHelp() {
    var items = [
      ['柜子、盒子、卡片', '柜子里放着一个个盒子，每个盒子一个主题。盒子里是一张张卡片，按编号从前往后排，可以一张一张翻。'],
      ['地址即位置，永不更改', '卡片的地址是“盒号/编号”，如 3/1a。新卡片接在最相关的旧卡片之后（1 → 2），或者从它分出去（1 → 1a → 1a1）。'],
      ['从一张卡片跳到另一张', '在正文里输入 [[ 就能写上另一张卡片的地址。读的时候点一下地址，就把那张卡片抽出来，它可以在任何一个盒子里；看完还能回到原来那张。'],
      ['一张卡片，一个想法', '用自己的话写完整，不看前后的卡片也能读懂。字数接近一张纸质卡片的容量时，就该考虑拆成两张。'],
      ['文献盒、索引、闪念', '文献盒放读书时记的卡片和出处；关键词索引只登记一两张入口卡片；闪念随手记、尽快处理。'],
      ['数据在哪儿', '所有卡片保存在这个浏览器里。换设备或清理浏览器之前，请在右上角的菜单里导出备份。']
    ];
    openModal({ title: '卡片盒笔记法', body: h('div', { class: 'help' }, items.map(function (it) { return [h('h4', null, it[0]), h('p', null, it[1])]; })) });
  }
  function exportJson() { download('卡片盒备份-' + fmtDate(Date.now()) + '.json', JSON.stringify(db, null, 2), 'application/json'); }
  function exportMd() {
    var out = ['# 卡片柜', '', '导出于 ' + fmtDate(Date.now()), ''];
    boxList().concat(LIT).forEach(function (b) {
      out.push('## ' + (b === LIT ? '' : b + ' ') + boxName(b), '');
      cardsIn(b).forEach(function (c) {
        out.push('### ' + c.id + ' ' + (c.title || ''), '');
        if (b === LIT && sourceLine(c)) out.push(sourceLine(c), '');
        out.push(c.body || '', '');
      });
    });
    out.push('## 关键词索引', '');
    Object.keys(db.index).sort(zhCmp).forEach(function (k) { out.push('- ' + k + '：' + db.index[k].map(function (x) { return '[[' + x + ']]'; }).join('、')); });
    out.push('', '## 闪念', '');
    db.fleeting.forEach(function (f) { out.push('- ' + f.text.replace(/\n/g, ' ')); });
    download('卡片盒-' + fmtDate(Date.now()) + '.md', out.join('\n'), 'text/markdown');
  }
  function importJson() {
    var input = h('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', function () {
      var f = input.files[0];
      if (!f) return;
      f.text().then(function (text) {
        var data = normalize(JSON.parse(text)), n = Object.keys(data.cards).length;
        return confirmDlg({ title: '用备份替换当前卡片柜？', msg: '备份里有 ' + n + ' 张卡片。导入后，现在柜子里的全部内容会被替换，无法撤销。', ok: '替换', danger: true })
          .then(function (ok) {
            if (!ok) return;
            db = data; save(); S.editing = null; S.view = 'home'; S.box = S.sel = null; S.trail = []; writeRoute(true); render();
            toast('已导入 ' + n + ' 张卡片', 'success');
          });
      }).catch(function () { toast('导入失败：这不是卡片盒的备份文件', 'error'); });
    });
    input.click();
  }

  /* ---------- 整体渲染 ---------- */
  function mount() {
    page = h('main', { class: 'page' });
    app.appendChild(buildTitlebar());
    app.appendChild(page);
    paintThemeBtn();
  }
  function render() {
    closeAc(); closeMenu();
    if (S.view === 'box' && !boxExists(S.box)) { S.view = 'home'; S.box = S.sel = null; writeRoute(false); }
    if (S.view === 'box' && S.box !== LIT) S.lastBox = S.box;
    paintInbox();
    var el = S.view === 'box' ? boxView() : S.view === 'inbox' ? inboxPage() : S.view === 'index' ? indexPage() : homePage();
    page.textContent = '';
    page.appendChild(el);
    page.scrollTop = 0;
    var act = page.querySelector('.tab.active');
    if (act) act.scrollIntoView({ block: 'nearest', inline: 'center' });
    S.anim = null; S.closing = null;
  }
  function crumb(label, run) { return h('button', { class: 'crumb', onclick: run }, ico('back', 16, 2), h('span', null, label)); }

  /* ---------- 卡片柜 ---------- */
  var pulling = false;
  /* 先把抽屉拉出来，再进去看 */
  function pull(slot, run) {
    if (pulling) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { run(); return; }
    pulling = true;
    slot.classList.add('pulling');
    setTimeout(function () { pulling = false; run(); }, 460);
  }
  function plate(no, name) {
    return h('span', { class: 'plate' }, h('span', { class: 'plate-in' },
      no ? h('span', { class: 'plate-no mono' }, no) : null, h('span', { class: 'plate-name' }, name)));
  }
  function drawer(o) {
    var slot = h('div', { class: 'slot' + (S.closing === o.key ? ' closing' : '') });
    add(slot, h('div', { class: 'drawer' },
      h('div', { class: 'dr-in' + (o.count ? '' : ' none') }),
      h('button', { class: 'dr-face', title: o.desc || null, 'aria-label': (o.no ? o.no + ' 号抽屉 ' : '') + o.name + '，' + o.meta, onclick: function () { pull(slot, o.run); } },
        plate(o.no, o.name), h('span', { class: 'pull' }), h('span', { class: 'dr-meta' + (o.warn ? ' warn' : '') }, o.meta))));
    return slot;
  }
  function homePage() {
    var total = derived().all.length;
    var slots = boxList().map(function (b) {
      var n = cardsIn(b).length;
      return drawer({ key: b, no: b, name: db.boxes[b].name, desc: db.boxes[b].desc, count: n, meta: n ? n + ' 张卡片' : '空抽屉', run: function () { openBox(b); } });
    });
    slots.push(h('button', { class: 'slot-new', onclick: function () { boxDialog(); } }, ico('plus', 22, 1.75), '新盒子'));
    var litN = cardsIn(LIT).length, kwN = Object.keys(db.index).length, fl = db.fleeting.length;
    var stale = db.fleeting.some(function (f) { return daysAgo(f.created) >= 2; });
    return h('div', { class: 'page-in' },
      h('div', { class: 'page-head' },
        h('div', null, h('h1', { class: 'page-title' }, '卡片柜'),
          h('p', { class: 'page-desc' }, '每只抽屉是一个盒子，放一个主题。拉开抽屉就能一张一张地翻卡片；卡片上写着别的卡片的地址，点一下就跳过去。')),
        total ? h('button', { class: 'btn', onclick: wander }, ico('shuffle', 15), '随手抽一张') : null),
      h('div', { class: 'cabinet' },
        h('div', { class: 'cab-grid' }, slots),
        h('div', { class: 'cab-shelf' }),
        h('div', { class: 'cab-grid' },
          drawer({ key: LIT, name: '文献盒', desc: '读过的东西和出处', count: litN, meta: litN ? litN + ' 张卡片' : '空抽屉', run: function () { openBox(LIT); } }),
          drawer({ key: 'index', name: '关键词索引', desc: '从一个词找到入口卡片', count: kwN, meta: kwN + ' 个关键词', run: function () { nav({ view: 'index' }); } }),
          drawer({ key: 'inbox', name: '闪念', desc: '随手记下，尽快处理', count: fl, meta: fl ? fl + ' 条待处理' : '已清空', warn: stale, run: function () { nav({ view: 'inbox' }); } }))));
  }
  function wander() {
    var pool = derived().all.filter(function (c) { return c.box !== LIT && c.id !== S.sel; });
    if (!pool.length) { toast('盒子里还没有卡片'); return; }
    openCard(pool[Math.floor(Math.random() * pool.length)].id);
  }
  function boxDialog(no) {
    var b = no ? db.boxes[no] : null;
    var name = h('input', { class: 'input', placeholder: '盒子的主题，如“认知科学”', value: b ? b.name : '' });
    var desc = h('input', { class: 'input', placeholder: '一句话说明（可留空）', value: b ? b.desc || '' : '' });
    function ok() {
      var n = name.value.trim();
      if (!n) { name.focus(); return; }
      if (b) { b.name = n; b.desc = desc.value.trim(); save(); m.close(); render(); return; }
      var next = String(boxList().reduce(function (mx, x) { return Math.max(mx, +x); }, 0) + 1);
      db.boxes[next] = { no: next, name: n, desc: desc.value.trim(), created: Date.now() };
      save(); m.close(); toast('已添加 ' + next + ' 号盒子', 'success');
      openBox(next);
    }
    var m = openModal({
      title: b ? '修改 ' + no + ' 号盒子' : '新盒子',
      body: h('div', { class: 'boxform' },
        h('div', { class: 'field' }, h('label', null, '主题'), name),
        h('div', { class: 'field' }, h('label', null, '说明'), desc),
        b ? null : h('div', { class: 'field-hint' }, '盒子按添加的先后顺序得到盒号，盒号不会改变。')),
      footer: [h('button', { class: 'btn', onclick: function () { m.close(); } }, '取消'), h('button', { class: 'btn btn-primary', onclick: ok }, b ? '保存' : '添加')],
      onEnter: ok
    });
    name.focus();
  }
  function removeBox(no) {
    if (cardsIn(no).length) { toast('盒子里还有卡片，只有空盒子才能撤掉'); return; }
    confirmDlg({ title: '撤掉这个空盒子？', msg: '“' + no + ' ' + boxName(no) + '”会从柜子里移走。', ok: '撤掉', danger: true }).then(function (ok) {
      if (!ok) return;
      delete db.boxes[no];
      if (S.lastBox === no) S.lastBox = null;
      save(); nav({ view: 'home' }, { replace: true });
    });
  }

  /* ---------- 打开的盒子 ---------- */
  function sourceLine(c) {
    var s = c.source || {};
    return [s.author, s.year, s.title ? '《' + s.title + '》' : '', s.ref].filter(Boolean).join(' · ');
  }
  function boxView() {
    var b = S.box, isLit = b === LIT, list = cardsIn(b), E = S.editing;
    if (!E && !card(S.sel) && list.length) { S.sel = list[0].id; writeRoute(false); }
    var cur = E ? null : card(S.sel), i = list.indexOf(cur);

    var head = h('div', { class: 'bv-head' },
      crumb('卡片柜', goHome),
      h('div', { class: 'bv-title' }, isLit ? null : h('span', { class: 'bt-no mono' }, b), h('h1', null, boxName(b)),
        h('span', { class: 'bv-count' }, list.length ? (cur ? '第 ' + (i + 1) + ' 张，共 ' + list.length + ' 张' : list.length + ' 张') : '')),
      h('button', { class: 'btn', title: '新卡片 (N)', onclick: function () { startNew(isLit ? LIT : 'main'); } }, ico('plus', 15, 2), isLit ? '新文献卡片' : '新卡片'),
      isLit ? null : h('button', { class: 'icon-btn', 'aria-label': '盒子的更多操作', onclick: function (e) {
        popMenu(e.currentTarget, [
          { label: '修改名称和说明', icon: 'edit', run: function () { boxDialog(b); } },
          { label: '撤掉这个盒子', icon: 'trash', run: function () { removeBox(b); } }
        ]);
      } }, ico('more', 18)));

    var rail = h('div', { class: 'tray' + (S.anim === 'open' ? ' opening' : '') },
      h('div', { class: 'tray-front' }, plate(isLit ? null : b, isLit ? '文献' : boxName(b)), h('span', { class: 'pull' })),
      h('div', { class: 'rail', role: 'tablist', 'aria-label': '抽屉里的卡片' }, list.length ? list.map(function (c, k) {
        var on = c === cur;
        return h('button', {
          class: 'tab' + (on ? ' active' : ''), role: 'tab', 'aria-selected': String(on), title: c.id + ' ' + (c.title || ''),
          style: isLit ? null : 'margin-top:' + Math.min(Z.depth(seqOf(c)), 4) * 5 + 'px',
          onclick: function () { if (!on) openCard(c.id, { anim: i < 0 ? 'jump' : k > i ? 'next' : 'prev' }); }
        }, h('span', { class: 'tab-id mono' }, isLit ? c.id : seqOf(c)), h('span', { class: 'tab-title' }, c.title || '无标题'));
      }) : h('div', { class: 'rail-empty' }, '抽屉是空的')));

    var paper = h('article', { class: 'paper' + (list.length > 1 && !E ? ' stacked' : '') + (S.anim ? ' a-' + S.anim : '') });
    if (E) editorView(paper);
    else if (cur) cardFace(paper, cur);
    else add(paper, h('div', { class: 'empty', style: 'flex:1' }, ico(isLit ? 'book' : 'edit', 34, 1.4), isLit ? '文献盒还是空的' : '这个盒子还是空的',
      h('button', { class: 'btn btn-primary', onclick: function () { startNew(isLit ? LIT : 'main'); } }, '写第一张')));

    var back = S.trail.length && !E ? card(S.trail[S.trail.length - 1]) : null;
    var showFlip = !E && list.length > 1;
    var out = h('div', { class: 'page-in' }, head, rail,
      h('div', { class: 'trail' }, back ? h('button', { class: 'crumb', title: '回到刚才那张卡片', onclick: goBack },
        ico('back', 16, 2), h('span', null, '回到 ' + back.id + ' ' + (back.title || ''))) : null),
      h('div', { class: 'stage' },
        showFlip ? h('button', { class: 'tb-round flip', 'aria-label': '前一张', title: '前一张 (←)', disabled: i <= 0, onclick: function () { flip(-1); } }, ico('back', 20, 2)) : null,
        paper,
        showFlip ? h('button', { class: 'tb-round flip', 'aria-label': '后一张', title: '后一张 (→)', disabled: i >= list.length - 1, onclick: function () { flip(1); } }, ico('fwd', 20, 2)) : null));
    if (cur) add(out, refsBlock(cur));
    return out;
  }
  function goBack() {
    var id = S.trail.pop();
    while (id && !card(id)) id = S.trail.pop();
    if (id) openCard(id, { anim: 'jump' });
    else render();
  }
  function cardFace(root, c) {
    var isLit = c.box === LIT, kws = derived().kws[c.id] || [];
    var md = h('div', { class: 'md', html: Z.render(c.body, resolveLink) });
    md.addEventListener('click', function (e) {
      var a = e.target.closest('a.wl');
      if (a) { e.preventDefault(); if (card(a.dataset.id)) openCard(a.dataset.id, { jump: true }); }
    });
    add(root, [
      h('div', { class: 'pf-top' },
        h('span', { class: 'pf-id mono' }, c.id),
        h('span', { class: 'pf-type' }, isLit ? '文献卡片' : c.hub ? '结构卡' : ''),
        !isLit ? h('button', { class: 'btn btn-sm', title: '接着这张卡片往下写', onclick: function () { startNew('main', { placement: { type: 'after', ref: c.id } }); } }, ico('next', 14), '续写') : null,
        !isLit ? h('button', { class: 'btn btn-sm', title: '从这张卡片分出一条支线', onclick: function () { startNew('main', { placement: { type: 'branch', ref: c.id } }); } }, ico('branch', 14), '分支') : null,
        isLit ? h('button', { class: 'btn btn-sm', title: '把读到的东西写成自己的想法', onclick: function () { startNew('main', { body: '\n\n出处：[[' + c.id + ']]', clean: true }); } }, ico('plus', 14), '写成卡片') : null,
        h('button', { class: 'btn btn-sm', onclick: function () { startEdit(c.id); } }, ico('edit', 14), '编辑'),
        h('button', { class: 'icon-btn', 'aria-label': '更多操作', onclick: function (e) {
          popMenu(e.currentTarget, [
            !isLit ? { label: c.hub ? '取消结构卡标记' : '标记为结构卡', icon: 'star', run: function () { c.hub = !c.hub; save(); render(); } } : null,
            { label: '复制地址 [[' + c.id + ']]', icon: 'list', run: function () { copyText('[[' + c.id + ']]'); } },
            '-',
            { label: '删除这张卡片', icon: 'trash', run: function () { removeCard(c); } }
          ]);
        } }, ico('more', 18))),
      h('h2', { class: 'pf-title' + (c.title ? '' : ' untitled') }, c.title || '无标题'),
      isLit && sourceLine(c) ? h('div', { class: 'pf-source' }, sourceLine(c)) : null,
      md,
      h('div', { class: 'pf-meta' },
        kws.map(function (k) { return h('button', { class: 'kw', title: '在索引中查看', onclick: function () { nav({ view: 'index' }); } }, k); }),
        h('span', null, '写于 ' + fmtDate(c.created) + (fmtDate(c.updated) !== fmtDate(c.created) ? '，改于 ' + fmtDate(c.updated) : '')))
    ]);
  }
  function mini(c, id) {
    if (!c) return h('button', { class: 'mini', disabled: true }, h('span', { class: 'mini-id mono' }, id), h('span', { class: 'mini-title' }, '这张卡片不存在'));
    return h('button', { class: 'mini', onclick: function () { openCard(c.id, { jump: true }); } },
      h('span', { class: 'mini-id mono' }, c.id),
      h('span', { class: 'mini-title' + (c.title ? '' : ' untitled') }, c.title || '无标题'),
      h('span', { class: 'mini-box' }, boxName(c.box)));
  }
  function refsBlock(c) {
    var d = derived(), outIds = d.out[c.id] || [], backs = cardsOf(d.back[c.id]);
    var wrap = h('div', { class: 'refs' });
    if (outIds.length) add(wrap, [h('div', { class: 'sec-title' }, '从这张卡片可以跳到'), h('div', { class: 'minis' }, outIds.map(function (id) { return mini(card(id), id); }))]);
    if (backs.length) add(wrap, [h('div', { class: 'sec-title' }, c.box === LIT ? '由这份文献写成的卡片' : '这些卡片会跳到这里'), h('div', { class: 'minis' }, backs.map(function (x) { return mini(x); }))]);
    if (c.box !== LIT && !outIds.length && !backs.length && !(d.kws[c.id] || []).length)
      add(wrap, h('div', { class: 'status', style: 'margin:22px 4px 0' }, '这张卡片上还没有写别的卡片的地址，也没有卡片指向它'));
    return wrap;
  }
  function copyText(t) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('已复制 ' + t, 'success'); },
      function () { toast('复制失败，请手动输入 ' + t, 'error'); });
  }
  function removeCard(c) {
    var n = (derived().back[c.id] || []).length;
    var msg = '“' + c.id + ' ' + (c.title || '无标题') + '”删除后无法恢复，它的地址也不会再分配给别的卡片。';
    if (n) msg += '\n\n有 ' + n + ' 张卡片写着它的地址，这些跳转会失效。';
    confirmDlg({ title: '删除这张卡片？', msg: msg, ok: '删除', danger: true }).then(function (ok) {
      if (!ok) return;
      var list = cardsIn(c.box), i = list.indexOf(c), near = list[i + 1] || list[i - 1];
      delete db.cards[c.id];
      db.retired.push(c.id);
      setKeywords(c.id, []);
      save(); S.sel = near ? near.id : null; writeRoute(false); render();
      toast('已删除 ' + c.id);
    });
  }

  /* ---------- 编辑器 ---------- */
  function startNew(kind, o) {
    o = o || {};
    guard().then(function (ok) {
      if (!ok) return;
      var boxes = boxList();
      if (kind !== LIT && !boxes.length) { S.editing = null; toast('先添加一个盒子，再往里放卡片'); boxDialog(); return; }
      var cur = S.view === 'box' ? card(S.sel) : null;
      var b = kind === LIT ? LIT : (S.view === 'box' && S.box !== LIT ? S.box : own(db.boxes, S.lastBox || '') ? S.lastBox : boxes[0]);
      var pl = o.placement || (cur && cur.box === b ? { type: 'after', ref: cur.id } : { type: 'top', ref: null });
      pl.box = b;
      S.editing = {
        mode: 'new', kind: kind === LIT ? LIT : 'main', fleetingId: o.fleetingId || null, dirty: !!o.body && !o.clean,
        backTo: { view: S.view, box: S.box, sel: S.sel }, placement: pl,
        draft: { title: '', body: o.body || '', keywords: '', author: '', stitle: '', year: '', ref: '', key: '', keyTouched: false }
      };
      S.view = 'box'; S.box = b; S.anim = 'jump';
      render();
    });
  }
  function startEdit(id) {
    var c = card(id), s = c.source || {};
    S.editing = {
      mode: 'edit', kind: c.box === LIT ? LIT : 'main', id: id, dirty: false, backTo: { view: S.view, box: S.box, sel: S.sel },
      draft: { title: c.title || '', body: c.body || '', keywords: (derived().kws[id] || []).join('、'), author: s.author || '', stitle: s.title || '', year: s.year || '', ref: s.ref || '' }
    };
    render();
  }
  function cancelEdit() {
    guard().then(function (ok) {
      if (!ok || !S.editing) return;
      var t = S.editing.backTo;
      S.editing = null; S.view = t.view; S.box = t.box; S.sel = t.sel;
      render();
    });
  }
  function saveEdit() {
    var E = S.editing, D = E.draft, id, now = Date.now(), isLit = E.kind === LIT;
    var title = D.title.trim(), body = D.body.replace(/\s+$/, '');
    if (!title && !body.trim()) { toast('卡片还是空的'); return; }
    if (E.mode === 'edit') id = E.id;
    else if (isLit) {
      id = D.key.trim();
      if (!id) { toast('请填写文献的引用键，例如 Luhmann1981'); return; }
      if (BAD_KEY.test(id) || /^\d+$/.test(id)) { toast('引用键不能含空格、斜线或括号，也不能只有数字'); return; }
      if (taken(id)) { toast('引用键 ' + id + ' 已经用过了'); return; }
    } else id = computeId(E.placement);

    var c = card(id) || { id: id, box: isLit ? LIT : E.placement.box, created: now, hub: false };
    c.title = title; c.body = body; c.updated = now;
    if (isLit) c.source = { author: D.author.trim(), title: D.stitle.trim(), year: D.year.trim(), ref: D.ref.trim() };
    db.cards[id] = c;
    setKeywords(id, splitWords(D.keywords));
    if (E.fleetingId) db.fleeting = db.fleeting.filter(function (f) { return f.id !== E.fleetingId; });
    save();
    S.editing = null; S.view = 'box'; S.box = c.box; S.sel = id; S.anim = E.mode === 'new' ? 'jump' : null;
    writeRoute(true); render();
    toast(E.mode === 'new' ? '已放进“' + boxName(c.box) + '”：' + id : '已保存', 'success');
  }
  function editorView(root) {
    var E = S.editing, D = E.draft, isLit = E.kind === LIT, isNew = E.mode === 'new';
    function bind(field, attrs) {
      attrs.value = D[field];
      var el = h(attrs.tag || 'input', attrs);
      el.addEventListener('input', function () { D[field] = el.value; E.dirty = true; });
      return el;
    }
    function field(label, el, cls, hint) {
      return h('div', { class: 'field' + (cls ? ' ' + cls : '') }, h('label', null, label), el, hint ? h('div', { class: 'field-hint' }, hint) : null);
    }
    var count = h('span', { class: 'e-count' });
    var body = bind('body', { tag: 'textarea', class: 'e-body', placeholder: isLit ? '用自己的话写：这份文献说了什么？和你正在想的问题有什么关系？' : '写下一个想法。输入 [[ 可以写上另一张卡片的地址。', 'aria-label': '正文' });
    function grow() {
      body.style.height = 'auto';
      body.style.height = Math.max(isLit ? 130 : 200, body.scrollHeight + 4) + 'px';
      var n = body.value.replace(/\s/g, '').length;
      count.textContent = n + ' 字' + (n > SOFT_LIMIT ? '，一张卡片写不下了，看看能不能拆成两张' : '');
      count.classList.toggle('over', n > SOFT_LIMIT);
    }
    body.addEventListener('input', function () { grow(); autocomplete(body); });
    body.addEventListener('click', function () { autocomplete(body); });
    body.addEventListener('blur', function () { setTimeout(closeAc, 150); });
    body.addEventListener('keydown', acKey);
    var title = bind('title', { class: 'e-title', placeholder: isLit ? '文献的简称' : '用一句话说出这张卡片的想法', 'aria-label': '标题' });

    add(root, h('div', { class: 'pf-top' },
      h('span', { class: 'pf-type', style: 'font-size:14px;font-weight:500;color:var(--text)' }, isNew ? (isLit ? '新文献卡片' : '新卡片') : '编辑 ' + E.id),
      h('button', { class: 'btn btn-sm', onclick: cancelEdit }, '取消'),
      h('button', { class: 'btn btn-sm btn-primary', title: 'Ctrl + S', onclick: saveEdit }, '保存')));
    if (isNew && !isLit) root.appendChild(placementBlock(E));
    add(root, [title, body]);
    if (isLit) {
      var keyInput = isNew ? bind('key', { class: 'input mono', placeholder: '如 Luhmann1981' }) : null;
      var syncKey = function () { if (keyInput && !D.keyTouched) { D.key = autoKey(D.author, D.year); keyInput.value = D.key; } };
      if (keyInput) keyInput.addEventListener('input', function () { D.keyTouched = true; });
      var author = bind('author', { class: 'input', placeholder: '作者' }), year = bind('year', { class: 'input', placeholder: '年份', inputmode: 'numeric' });
      author.addEventListener('input', syncKey); year.addEventListener('input', syncKey);
      root.appendChild(h('div', { class: 'e-fields' },
        field('作者', author), field('年份', year),
        field('原题', bind('stitle', { class: 'input', placeholder: '书名或文章标题' }), 'wide'),
        field('出处', bind('ref', { class: 'input', placeholder: '出版社、期刊、页码或网址' }), 'wide'),
        keyInput ? field('引用键', keyInput, 'wide', '在别的卡片上用 [[引用键]] 指向这份文献。保存后不能更改。') : null));
    }
    root.appendChild(h('div', { class: 'e-fields' },
      field('登记到关键词索引', bind('keywords', { class: 'input', placeholder: '多个关键词用顿号或逗号分开，可留空' }), 'wide',
        '只有当这张卡片适合做某个话题的入口时才登记，大多数卡片不需要。')));
    root.appendChild(h('div', { class: 'e-foot' }, count, h('span', { style: 'flex:1' }), h('span', null, 'Ctrl + S 保存 · Esc 取消')));
    setTimeout(function () {
      if (!root.isConnected) return;
      grow();
      var target = isNew && !D.title && !(D.body && !isLit) ? title : !D.title ? body : isNew ? title : body;
      target.focus();
      if (target === body && isNew) body.setSelectionRange(0, 0);
    }, 0);
  }
  function placementBlock(E) {
    var wrap = h('div', { class: 'place' });
    function paint() {
      var pl = E.placement, inBox = cardsIn(pl.box);
      var ref = card(pl.ref);
      if (pl.type !== 'top' && (!ref || ref.box !== pl.box)) { pl.type = 'top'; pl.ref = null; ref = null; }
      var id = computeId(pl), hint, rs = ref ? seqOf(ref) : '';
      if (pl.type === 'top') hint = inBox.length ? '放在盒子的最后，开一条新的序列。如果它和盒里某张卡片有关，更好的做法是接在那张卡片后面。' : '这是盒子里的第一张卡片。';
      else if (pl.type === 'branch') hint = '从 ' + ref.id + ' 分出一条支线，用来补充、反驳它，或者举一个例子。';
      else if (id === pl.box + '/' + Z.nextSibling(rs)) hint = '接着 ' + ref.id + ' 往下写。';
      else hint = pl.box + '/' + Z.nextSibling(rs) + ' 这个位置已经有卡片了，所以新卡片插在 ' + ref.id + ' 之后，编号向下延伸一层。';
      function choose(type) {
        pickCard({ title: '放在哪张卡片后面？', box: pl.box }).then(function (rid) {
          if (rid) { pl.ref = rid; pl.type = type || pl.type; E.dirty = true; paint(); }
        });
      }
      function seg(type, label) {
        return h('button', { class: pl.type === type ? 'active' : '', 'aria-pressed': String(pl.type === type), onclick: function () {
          if (type === 'top') { pl.type = 'top'; paint(); }
          else if (ref) { pl.type = type; paint(); }
          else choose(type);
        } }, label);
      }
      var sel = h('select', { class: 'input', 'aria-label': '放进哪个盒子', onchange: function () {
        pl.box = sel.value; pl.type = 'top'; pl.ref = null; S.box = sel.value; E.dirty = true; render();
      } }, boxList().map(function (b) { return h('option', { value: b, selected: b === pl.box }, b + '  ' + db.boxes[b].name); }));
      wrap.textContent = '';
      add(wrap, [
        h('div', { class: 'place-id mono', title: '这张卡片的地址' }, id),
        h('div', { class: 'place-ctl' },
          h('div', { class: 'place-row' }, sel,
            inBox.length ? h('div', { class: 'seg', role: 'group', 'aria-label': '卡片的位置' }, seg('after', '续写'), seg('branch', '分支'), seg('top', '放到最后')) : null),
          ref && pl.type !== 'top' ? h('button', { class: 'ref-btn', title: '换一张卡片', onclick: function () { choose(); } },
            h('span', { class: 'mono' }, ref.id), h('span', null, ref.title || '无标题')) : null,
          h('div', { class: 'place-hint' }, hint + ' 地址保存后不再更改。'))
      ]);
    }
    paint();
    return wrap;
  }

  /* 输入 [[ 时的卡片补全 */
  var acState = null;
  function autocomplete(ta) {
    var m = /\[\[([^\[\]\n]*)$/.exec(ta.value.slice(0, ta.selectionStart));
    if (!m) { closeAc(); return; }
    var hits = matchCards(m[1], null, 7);
    if (!hits.length) { closeAc(); return; }
    acState = { ta: ta, q: m[1], hits: hits, on: acState && acState.q === m[1] ? Math.min(acState.on, hits.length - 1) : 0 };
    if (!acEl) { acEl = h('div', { class: 'ac', role: 'listbox' }); document.body.appendChild(acEl); }
    acEl.textContent = '';
    hits.forEach(function (c, i) {
      acEl.appendChild(cardRow(c, 'sr' + (i === acState.on ? ' on' : ''), null)).addEventListener('mousedown', function (e) { e.preventDefault(); acPick(i); });
    });
    var r = ta.getBoundingClientRect(), lh = parseFloat(getComputedStyle(ta).lineHeight) || 28;
    var line = ta.value.slice(0, ta.selectionStart).split('\n').length;
    var y = Math.min(r.top + line * lh + 6, r.bottom + 6), ht = acEl.offsetHeight;
    if (y + ht > innerHeight - 8) y = Math.max(8, innerHeight - ht - 8);
    acEl.style.left = Math.max(8, Math.min(r.left, innerWidth - acEl.offsetWidth - 8)) + 'px';
    acEl.style.top = y + 'px';
  }
  function acKey(e) {
    if (!acEl || !acState) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      acState.on = (acState.on + (e.key === 'ArrowDown' ? 1 : acState.hits.length - 1)) % acState.hits.length;
      autocomplete(acState.ta);
    } else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); acPick(acState.on); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeAc(); }
  }
  function acPick(i) {
    var ta = acState.ta, id = acState.hits[i].id, pos = ta.selectionStart, start = pos - acState.q.length;
    var after = ta.value.slice(pos), tail = after.slice(0, 2) === ']]' ? '' : ']]';
    ta.value = ta.value.slice(0, start) + id + tail + after;
    var caret = start + id.length + 2;
    ta.setSelectionRange(caret, caret);
    closeAc();
    ta.dispatchEvent(new Event('input'));
    ta.focus();
  }
  function closeAc() { if (acEl) { acEl.remove(); acEl = null; } acState = null; }

  /* ---------- 闪念 ---------- */
  function inboxPage() {
    var ta = h('textarea', { placeholder: '想到什么先记下来…', 'aria-label': '新闪念' });
    function addNote() {
      var t = ta.value.trim();
      if (!t) { ta.focus(); return; }
      db.fleeting.unshift({ id: 'f' + Date.now(), text: t, created: Date.now() });
      save(); render();
      var again = page.querySelector('.capture textarea');
      if (again) again.focus();
    }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addNote(); } });
    var list = h('div', { class: 'fl-list' }, db.fleeting.map(function (f) {
      var n = daysAgo(f.created), stale = n >= 2;
      return h('div', { class: 'fl' },
        h('div', { class: 'fl-text' }, f.text),
        h('div', { class: 'fl-foot' },
          h('span', { class: 'fl-age' + (stale ? ' status' : '') }, n === 0 ? '今天' : n === 1 ? '昨天' : '已经放了 ' + n + ' 天'),
          h('button', { class: 'btn btn-sm btn-ghost', onclick: function () { startNew('main', { body: f.text, fleetingId: f.id }); } }, '写成卡片'),
          h('button', { class: 'btn btn-sm btn-ghost', onclick: function () { startNew(LIT, { body: f.text, fleetingId: f.id }); } }, '写成文献卡片'),
          h('button', { class: 'btn btn-sm btn-danger', onclick: function () {
            db.fleeting = db.fleeting.filter(function (x) { return x.id !== f.id; });
            save(); render(); toast('已丢弃');
          } }, '丢弃')));
    }));
    return h('div', { class: 'page-in narrow' }, crumb('卡片柜', goHome),
      h('section', { class: 'card sheet', style: 'margin-top:8px' },
        h('h1', { class: 'page-title' }, '闪念'),
        h('p', { class: 'page-desc', style: 'margin-bottom:22px' }, '随手记下的念头只是提醒，不是卡片。一两天内把值得留下的写成卡片放进盒子，其余的丢掉，让这里保持清空。'),
        h('div', { class: 'capture' }, ta,
          h('div', { class: 'capture-foot' }, h('span', null, 'Ctrl + Enter 记下'), h('button', { class: 'btn btn-sm', onclick: addNote }, '记下'))),
        db.fleeting.length ? list : h('div', { class: 'empty' }, ico('zap', 34, 1.4), '没有待处理的闪念')));
  }

  /* ---------- 关键词索引 ---------- */
  function indexPage() {
    var words = Object.keys(db.index).sort(zhCmp), picked = null;
    var input = h('input', { class: 'input', placeholder: '新关键词', 'aria-label': '新关键词' });
    var refBtn = h('button', { class: 'ref-btn', onclick: function () {
      pickCard({ title: '选择入口卡片' }).then(function (id) { if (id) { picked = id; paintRef(); } });
    } });
    function paintRef() {
      refBtn.textContent = '';
      var c = card(picked);
      add(refBtn, c ? [h('span', { class: 'mono' }, c.id), h('span', null, c.title || '无标题')] : h('span', { class: 'muted' }, '选择入口卡片'));
    }
    paintRef();
    function addEntry(word, id) {
      if (!own(db.index, word)) db.index[word] = [];
      if (db.index[word].indexOf(id) < 0) db.index[word].push(id);
      save(); render();
    }
    function submit() {
      var w = input.value.trim();
      if (!w) { input.focus(); return; }
      if (!picked) { toast('再选一张入口卡片'); return; }
      addEntry(w, picked);
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.stopPropagation(); submit(); } });
    var rows = words.map(function (w) {
      return h('div', { class: 'ix-row' }, h('div', { class: 'ix-word' }, w),
        h('div', { class: 'ix-cards' },
          cardsOf(db.index[w]).map(function (c) {
            return h('span', { class: 'ix-chip' },
              h('button', { class: 'ix-go', title: boxName(c.box), onclick: function () { openCard(c.id); } }, h('span', { class: 'mono' }, c.id), h('span', null, c.title || '无标题')),
              h('button', { class: 'ix-x', title: '从这个关键词下移除', 'aria-label': '移除 ' + c.id, onclick: function () {
                db.index[w] = db.index[w].filter(function (x) { return x !== c.id; });
                if (!db.index[w].length) delete db.index[w];
                save(); render();
              } }, ico('x', 12, 2.2)));
          }),
          h('button', { class: 'ix-plus', title: '再登记一张入口卡片', 'aria-label': '为“' + w + '”添加卡片', onclick: function () {
            pickCard({ title: '登记到“' + w + '”' }).then(function (id) { if (id) addEntry(w, id); });
          } }, ico('plus', 14, 2))));
    });
    return h('div', { class: 'page-in narrow' }, crumb('卡片柜', goHome),
      h('section', { class: 'card sheet', style: 'margin-top:8px' },
        h('h1', { class: 'page-title' }, '关键词索引'),
        h('p', { class: 'page-desc', style: 'margin-bottom:22px' }, '每个关键词只登记一两张入口卡片。找到入口之后，顺着编号和卡片上的地址往里走。'),
        h('div', { class: 'ix-add' }, input, refBtn, h('button', { class: 'btn', onclick: submit }, '登记')),
        rows.length ? rows : h('div', { class: 'empty' }, ico('list', 34, 1.4), '索引还是空的')));
  }

  /* ---------- 键盘 ---------- */
  document.addEventListener('keydown', function (e) {
    var top = modals[modals.length - 1];
    if (top) {
      if (e.key === 'Escape') { e.preventDefault(); top.close(); }
      else if (e.key === 'Enter' && top.enter && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') { e.preventDefault(); top.enter(); }
      return;
    }
    if (S.editing) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S' || e.key === 'Enter')) { e.preventDefault(); saveEdit(); return; }
      if (e.key === 'Escape' && !e.defaultPrevented) { cancelEdit(); return; }
    }
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (typing || e.ctrlKey || e.metaKey || e.altKey || S.editing) return;
    if (e.key === '/') { e.preventDefault(); searchInput.focus(); }
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); startNew(S.view === 'box' && S.box === LIT ? LIT : 'main'); }
    else if (S.view === 'box' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); flip(e.key === 'ArrowRight' ? 1 : -1); }
  });

  /* ---------- 启动 ---------- */
  load();
  mount();
  var r0 = readRoute();
  S.view = r0.view; S.box = r0.box; S.sel = r0.sel;
  writeRoute(false);
  render();
})();
