/* 卡片盒的核心规则：卢曼式编号、链接解析、正文渲染。不依赖页面，可单独测试。 */
(function (root) {
  'use strict';

  /* ---------- 编号（Folgezettel） ----------
   * 数字与字母交替：1 → 1a → 1a1 → 1a1a …
   * 编号表示卡片在盒子里的固定位置，一旦分配就不再改变。 */
  var MAIN_ID = /^\d+(?:[a-z]+\d+)*[a-z]*$/;

  function segs(id) { return String(id).match(/\d+|[a-z]+/g) || []; }
  function isMainId(id) { return MAIN_ID.test(id); }

  function incLetters(s) {
    var a = s.split(''), i = a.length - 1;
    while (i >= 0) {
      if (a[i] === 'z') { a[i] = 'a'; i--; }
      else { a[i] = String.fromCharCode(a[i].charCodeAt(0) + 1); return a.join(''); }
    }
    return 'a' + a.join('');
  }
  function incSeg(s) { return /^\d/.test(s) ? String(+s + 1) : incLetters(s); }

  function nextSibling(id) {
    var p = segs(id);
    p[p.length - 1] = incSeg(p[p.length - 1]);
    return p.join('');
  }
  function firstChild(id) { return id + (/\d$/.test(id) ? 'a' : '1'); }
  function parentId(id) { var p = segs(id); p.pop(); return p.join(''); }
  function depth(id) { return segs(id).length - 1; }

  function compareIds(a, b) {
    var x = segs(a), y = segs(b), n = Math.min(x.length, y.length);
    for (var i = 0; i < n; i++) {
      if (x[i] === y[i]) continue;
      if (/^\d/.test(x[i])) return +x[i] - +y[i];
      return x[i].length - y[i].length || (x[i] < y[i] ? -1 : 1);
    }
    return x.length - y.length;
  }

  /* has(id)：这个编号是否已被占用（包括已删除卡片留下的空号） */
  function newTop(ids) {
    var max = 0;
    ids.forEach(function (id) { var n = +segs(id)[0]; if (n > max) max = n; });
    return String(max + 1);
  }
  function branchFrom(id, has) {
    var c = firstChild(id);
    while (has(c)) c = nextSibling(c);
    return c;
  }
  /* 接着 id 往下写：后一个号空着就用它；被占了就像卢曼那样插到两张之间 */
  function continueAfter(id, has) {
    var c = nextSibling(id);
    return has(c) ? branchFrom(id, has) : c;
  }
  /* 最近的、仍然存在的上级卡片 */
  function nearestParent(id, exists) {
    var p = parentId(id);
    while (p && !exists(p)) p = parentId(p);
    return p || null;
  }

  /* ---------- 链接 ---------- */
  var LINK = /\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]+))?\]\]/g;

  function parseLinks(body) {
    var out = [], seen = {}, m;
    body = String(body || '').replace(/```[\s\S]*?```|`[^`\n]+`/g, ''); /* 代码里的 [[…]] 只是举例 */
    LINK.lastIndex = 0;
    while ((m = LINK.exec(body))) {
      var id = m[1].trim();
      if (!seen[id]) { seen[id] = 1; out.push(id); }
    }
    return out;
  }

  function plain(body) {
    return String(body || '')
      .replace(LINK, function (m, id, alias) { return alias ? alias.trim() : id.trim(); })
      .replace(/[*`>#]/g, '').replace(/\s+/g, ' ').trim();
  }

  function snippet(body, targetId, span) {
    span = span || 44;
    var src = String(body || ''), i = src.indexOf('[[' + targetId);
    if (i < 0) return plain(src).slice(0, span * 2);
    var from = Math.max(0, i - span), to = Math.min(src.length, i + targetId.length + 4 + span);
    return (from > 0 ? '…' : '') + plain(src.slice(from, to)) + (to < src.length ? '…' : '');
  }

  /* ---------- 正文渲染（精简 Markdown） ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function inline(src, resolve) {
    var keep = [];
    function stash(html) { keep.push(html); return '\u0000' + (keep.length - 1) + '\u0000'; }
    var s = esc(src);
    s = s.replace(/`([^`\n]+)`/g, function (m, c) { return stash('<code>' + c + '</code>'); });
    s = s.replace(LINK, function (m, id, alias) {
      id = id.trim();
      var c = resolve ? resolve(id) : null;
      return stash('<a class="wl' + (c ? '' : ' missing') + '" data-id="' + id + '" title="' +
        (c ? esc(c.title || '') : '这张卡片不存在') + '">' + (alias ? alias.trim() : id) + '</a>');
    });
    s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, t, u) {
      return stash('<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + t + '</a>');
    });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
         .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return keep[+i]; });
  }

  function render(src, resolve) {
    var lines = String(src || '').replace(/\r\n?/g, '\n').split('\n'), out = [], i = 0, m, buf;
    function il(s) { return inline(s, resolve); }
    var UL = /^\s*[-*]\s+/, OL = /^\s*\d+[.)]\s+/, BQ = /^>\s?/, HD = /^(#{1,3})\s+(.*)$/, FENCE = /^```/;
    while (i < lines.length) {
      var L = lines[i];
      if (/^\s*$/.test(L)) { i++; continue; }
      if (FENCE.test(L)) {
        buf = []; i++;
        while (i < lines.length && !FENCE.test(lines[i])) buf.push(lines[i++]);
        i++;
        out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }
      if ((m = HD.exec(L))) {
        var n = m[1].length + 2;
        out.push('<h' + n + '>' + il(m[2]) + '</h' + n + '>');
        i++; continue;
      }
      if (BQ.test(L)) {
        buf = [];
        while (i < lines.length && BQ.test(lines[i])) buf.push(lines[i++].replace(BQ, ''));
        out.push('<blockquote>' + buf.map(il).join('<br>') + '</blockquote>');
        continue;
      }
      if (UL.test(L) || OL.test(L)) {
        var re = UL.test(L) ? UL : OL, tag = re === UL ? 'ul' : 'ol';
        buf = [];
        while (i < lines.length && re.test(lines[i])) buf.push(lines[i++].replace(re, ''));
        out.push('<' + tag + '>' + buf.map(function (x) { return '<li>' + il(x) + '</li>'; }).join('') + '</' + tag + '>');
        continue;
      }
      buf = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !FENCE.test(lines[i]) && !HD.test(lines[i]) &&
             !BQ.test(lines[i]) && !UL.test(lines[i]) && !OL.test(lines[i])) buf.push(lines[i++]);
      out.push('<p>' + buf.map(il).join('<br>') + '</p>');
    }
    return out.join('\n');
  }

  var api = {
    segs: segs, isMainId: isMainId, nextSibling: nextSibling, firstChild: firstChild, parentId: parentId,
    depth: depth, compareIds: compareIds, newTop: newTop, branchFrom: branchFrom, continueAfter: continueAfter,
    nearestParent: nearestParent, parseLinks: parseLinks, plain: plain, snippet: snippet, esc: esc, render: render
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ZK = api;
})(typeof window !== 'undefined' ? window : this);
