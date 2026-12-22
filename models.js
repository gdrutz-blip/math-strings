/* Math Strings – model renderers.
   Each tool turns a short typed input into an SVG (or HTML) drawing.
   All drawings are made for a 940px-wide space. */
(function () {
  const W = 940;
  const C = {
    ink: '#1d2433', soft: '#5b6475', line: '#1d2433',
    fwd: '#1f5fd1', back: '#d0461a', gap: '#0d8a55',
    fills: ['#5b8def', '#f2a33a', '#2fb37c', '#c264d6', '#e5534b', '#3bb3c9'],
  };

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const UNI = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅐': '1/7', '⅑': '1/9', '⅒': '1/10' };
  // Accept the many ways people type math: unicode fractions, ×, ·, −, →, ->, "times", "by"
  const norm = s => String(s || '')
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞⅐⅑⅒]/g, c => ' ' + UNI[c])
    .replace(/(\d)\s+(?=\d+\/\d)/g, '$1 ')
    .replace(/→|⟶|⇒|->|=>/g, '>')
    .replace(/[−–—]/g, '-').replace(/[×✕·•∙]/g, 'x').replace(/÷/g, '/')
    .replace(/\btimes\b/gi, 'x').replace(/(\d|\))\s+by\s+(?=[\d(])/gi, '$1 x ');
  const round = v => Math.round(v * 1e9) / 1e9;
  function fmt(v) {
    v = round(v);
    if (Number.isInteger(v)) return String(v);
    return String(parseFloat(v.toFixed(4)));
  }
  // 0.75 -> "3/4", 1.25 -> "1 1/4" (denominators up to 100)
  function toFrac(v) {
    v = round(v);
    if (Math.abs(v - Math.round(v)) < 1e-7) return String(Math.round(v)); // 1.9999999 after many fraction jumps is 2
    for (let d = 2; d <= 100; d++) {
      const n = Math.round(v * d);
      if (Math.abs(n / d - v) < 1e-7) { // repeated jumps of 2/3 pile up tiny rounding errors
        const sign = n < 0 ? '-' : '', an = Math.abs(n), w = Math.floor(an / d), r = an % d;
        return sign + (w ? w + ' ' : '') + r + '/' + d;
      }
    }
    return fmt(v);
  }
  const signed = (d, lbl) => (d < 0 ? '−' : '+') + (lbl || fmt(Math.abs(d)));
  const minus = s => String(s).replace(/^-/, '−');

  // "3/4" -> {v:.75,label:'3/4'}; "2.5" -> {v:2.5,label:'2.5'}
  function parseVal(t) {
    const mx = String(t).trim().replace(/^\$/, '').match(/^(-?)(\d+)\s+(\d+)\/(\d+)$/);
    if (mx && +mx[4]) { const v = (+mx[2] + +mx[3] / +mx[4]) * (mx[1] ? -1 : 1); return { v, label: mx[1] + mx[2] + ' ' + mx[3] + '/' + mx[4], frac: true }; }
    t = String(t).replace(/\s+/g, '').replace(/^\$|%$/g, '');
    let m = t.match(/^(-?)(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
    if (m) { const v = (+m[2] / +m[3]) * (m[1] ? -1 : 1); return isFinite(v) ? { v, label: (m[1] ? '-' : '') + m[2] + '/' + m[3], frac: true } : null; }
    m = t.match(/^-?\d*\.?\d+$/);
    if (m) return { v: +t, label: fmt(+t) };
    return null;
  }

  function editable(key, labels, fallback) {
    const has = labels && labels[key] != null && labels[key] !== '';
    return { text: has ? labels[key] : fallback, custom: has };
  }

  function svg(h, body, defs = '') {
    return `<svg class="model-svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <marker id="ah-fwd" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.fwd}"/></marker>
        <marker id="ah-back" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.back}"/></marker>
        <pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#fff"/><line x1="0" y1="0" x2="0" y2="10" stroke="${C.back}" stroke-width="4"/></pattern>
        ${defs}
      </defs>${body}</svg>`;
  }
  const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'middle'}" font-size="${o.size || 20}" font-weight="${o.weight || 400}" fill="${o.fill || C.ink}"${o.edit ? ` class="editable${o.custom ? ' custom' : ''}" data-edit="${esc(o.edit)}"` : ''}>${esc(s)}</text>`;

  // Spread sorted values across a width; not to scale, but order and rough size are kept.
  function spread(vals, width, minGap) {
    const gaps = [];
    for (let i = 1; i < vals.length; i++) gaps.push(Math.pow(Math.max(vals[i] - vals[i - 1], 1e-9), 0.5));
    if (!gaps.length) return [width / 2];
    let fixed = new Array(gaps.length).fill(false), px = [];
    for (let it = 0; it < 4; it++) {
      const free = gaps.reduce((a, g, i) => a + (fixed[i] ? 0 : g), 0);
      const room = width - fixed.filter(Boolean).length * minGap;
      const k = room / (free || 1);
      px = gaps.map((g, i) => (fixed[i] ? minGap : g * k));
      let changed = false;
      px.forEach((p, i) => { if (!fixed[i] && p < minGap) { fixed[i] = true; changed = true; } });
      if (!changed) break;
    }
    const total = px.reduce((a, b) => a + b, 0);
    if (total > width) px = px.map(p => (p * width) / total);
    const out = [0];
    px.forEach(p => out.push(out[out.length - 1] + p));
    const off = (width - out[out.length - 1]) / 2;
    return out.map(x => x + off);
  }

  /* ---------- Open number line ----------
     38 +10 -1      start at 38, jump +10, jump back 1
     76 >80 >100    jump to 80, then to 100
     @100           mark a point (no jump)
     ~100           show the gap (distance) to 100            */
  function numberline(input, labels, model, vertical) {
    let s = norm(input).trim();
    if (!s) return { empty: true };
    // "38 + 9 = 38 + 10 - 1" or "38 +10 -1 = 47": use the last part that has jumps, ignore a bare answer
    if (s.includes('=')) {
      const parts = s.split('=').map(p => p.trim()).filter(p => p && !/^-?[\d.\/\s]+$/.test(p) || /\s[+-]/.test(p));
      const withJumps = parts.filter(p => /[+\->~@]\s*\d|\d\s+\d|[a-z]/i.test(p.replace(/^-/, '')));
      s = (withJumps.length ? withJumps[withJumps.length - 1] : parts[parts.length - 1] || s.split('=')[0]).trim();
    }
    // words: "start at 38, jump 10, back 1", "38 to 48", "89 gap 100", "mark 100"
    // "5 jumps of 2" -> "+2x5"; "count by 2s to 10" -> "+2x5"
    s = s.replace(/(\d+)\s*jumps?\s*of\s*(\d[\d.\/]*)/gi, '+$2x$1')
      .replace(/count(ing)?\s*by\s*(\d[\d.\/]*)'?s?\s*(?:to|up to)\s*(\d+)/gi, (m, _, by, to) => `+${by}x${Math.max(1, Math.round(+to / parseVal(by).v))}`);
    // no starting number ("2x5", "+2 +2 +2"): start at 0
    if (/^\s*\+?\s*\d[\d.\/]*\s*x\s*\d+/i.test(s) || /^\s*\+/.test(s)) s = '0 ' + (s.trim()[0] === '+' ? '' : '+') + s.trim();
    s = s.replace(/\b(start(ing)?( at)?|begin( at)?|from|then|and|land(ed|s)?( on| at)?|so)\b/gi, ' ')
      .replace(/\b(gap|distance|how far)( to)?\s*(?=-?[\d.])/gi, ' ~')
      .replace(/\b(jump(ed)?|went|go|up|down|back)?\s*to\s*(?=-?[\d.])/gi, ' >')
      .replace(/\b(back|minus|subtract(ed)?|take( away| back)?|took( away| back)?|down|less)\s*(?=[\d.])/gi, ' -')
      .replace(/\b(jump(ed)?|add(ed)?|plus|up|forward|over)\s*(?=[\d.])/gi, ' +')
      .replace(/\b(mark|at|point)\s*(?=-?[\d.])/gi, ' @')
      .replace(/[a-z]+/gi, w => (w.toLowerCase() === 'x' ? 'x' : ' '));
    // mixed numbers ("1 1/2 -3/4", "+1 1/2") become improper fractions so they stay one number
    s = s.replace(/(^|[\s>@~+-])(\d+)\s+(\d+)\s*\/\s*(\d+)/g, (m, pre, w, n, d) => `${pre}${+w * +d + +n}/${d}`);
    const toks = s.match(/[>@~]\s*-?\s*\d*\.?\d+(?:\s*\/\s*\d+)?|[+-]?\s*\d*\.?\d+(?:\s*\/\s*\d+)?(?:\s*x\s*\d+)?/g);
    if (!toks) return { error: 'Start with a number, e.g. 38 +10 -1' };
    const fracMode = /\d\/\d/.test(s);
    const ptLabel = v => fracMode ? toFrac(v) : fmt(v);
    const pts = new Map();
    const addPt = (v, label, start) => {
      const k = round(v);
      const p = pts.get(k) || { v: k, label, start: false };
      if (start) p.start = true;
      if (label && !p.label) p.label = label;
      pts.set(k, p);
    };
    const arcs = [];
    let cur = null;
    toks.forEach((raw, i) => {
      const t = raw.replace(/\s+/g, '');
      const op = /^[>@~+-]/.test(t) ? t[0] : '';
      // the first number is where the line starts, even when it is typed as a point (@3/4 @4/5 @1 marks all three)
      // or a jump (>5 +3). Before, a first @ point was left off the line.
      if (i === 0) { const pv = parseVal(t.replace(/^[>@~]/, '')); if (pv) { cur = pv.v; addPt(pv.v, fracMode ? ptLabel(pv.v) : pv.label, op !== '@'); } return; }
      if (op === '+' || op === '-') {
        const [amt, times] = t.slice(1).split('x');
        const pv = parseVal(amt); if (!pv || cur == null) return;
        const reps = Math.min(Math.max(parseInt(times || '1', 10) || 1, 1), 100);
        const d = op === '+' ? pv.v : -pv.v;
        for (let k = 0; k < reps; k++) {
          const from = cur; cur = round(cur + d);
          addPt(cur, ptLabel(cur));
          arcs.push({ from, to: cur, label: signed(d, fracMode ? toFrac(pv.v) : pv.label), kind: d >= 0 ? 'fwd' : 'back' });
        }
      } else {
        const pv = parseVal(op ? t.slice(1) : t); if (!pv) return;
        if (op === '@') { addPt(pv.v, fracMode ? ptLabel(pv.v) : pv.label); cur = pv.v; }
        else if (op === '>' || !op) { const from = cur; if (from == null) return; if (round(pv.v) === round(from)) return; addPt(pv.v, fracMode ? ptLabel(pv.v) : pv.label); cur = pv.v; const d = round(pv.v - from); arcs.push({ from, to: pv.v, label: signed(Math.abs(d) < 1e-12 ? 0 : d, fracMode ? toFrac(Math.abs(d)) : null), kind: d >= 0 ? 'fwd' : 'back' }); }
        else if (op === '~') { const from = cur; if (from == null) return; addPt(pv.v, fracMode ? ptLabel(pv.v) : pv.label); cur = pv.v; arcs.push({ from, to: pv.v, label: ptLabel(Math.abs(pv.v - from)), kind: 'gap' }); }
      }
    });
    if (!pts.size) return { error: 'Start with a number, e.g. 38 +10 -1' };
    const vals = [...pts.keys()].sort((a, b) => a - b);
    if (vertical) return verticalLine(vals, pts, arcs, labels);
    const xs = spread(vals, W - 120, 56).map(x => x + 60);
    const X = v => xs[vals.indexOf(round(v))];

    // stack arcs that overlap
    const placed = [];
    arcs.forEach((a, i) => {
      a.x1 = X(a.from); a.x2 = X(a.to);
      a.lo = Math.min(a.x1, a.x2); a.hi = Math.max(a.x1, a.x2);
      if (a.kind === 'gap') return;
      let level = 0;
      placed.forEach(b => { if (b.lo < a.hi - 2 && a.lo < b.hi - 2) level = Math.max(level, b.level + 1); });
      a.level = level;
      a.h = Math.min(Math.max((a.hi - a.lo) * 0.38, 30), 95) + level * 30;
      placed.push(a);
      a.i = i;
    });
    // a long run of the same jump (count by 2s to 100): label the first one "+2 (×50)" and leave the rest unlabelled
    for (let i = 0; i < arcs.length;) {
      let j = i; while (j + 1 < arcs.length && arcs[j + 1].kind === arcs[i].kind && arcs[j + 1].label === arcs[i].label && arcs[i].kind !== 'gap') j++;
      if (j - i + 1 > 10) { arcs[i].runLabel = `${arcs[i].label} (×${j - i + 1})`; for (let m = i + 1; m <= j; m++) arcs[m].quiet = true; }
      i = j + 1;
    }
    const maxH = Math.max(0, ...placed.map(a => a.h));
    const hasGap = arcs.some(a => a.kind === 'gap');
    const y0 = maxH + 46;
    const H = y0 + (hasGap ? 104 : 52);
    let body = `<line x1="16" y1="${y0}" x2="${W - 16}" y2="${y0}" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/>`;
    arcs.forEach((a, i) => {
      if (a.kind === 'gap') {
        const y = y0 + 50;
        body += `<path d="M${a.lo} ${y - 10} L${a.lo} ${y} L${a.hi} ${y} L${a.hi} ${y - 10}" fill="none" stroke="${C.gap}" stroke-width="3"/>`;
        const l = editable('a' + i, labels, a.label);
        body += text((a.lo + a.hi) / 2, y + 28, l.text, { fill: C.gap, size: 22, weight: 700, edit: 'a' + i, custom: l.custom });
        return;
      }
      const col = C[a.kind], mid = (a.x1 + a.x2) / 2;
      body += `<path d="M${a.x1} ${y0 - 4} Q ${mid} ${y0 - 4 - 2 * a.h} ${a.x2} ${y0 - 4}" fill="none" stroke="${col}" stroke-width="3" marker-end="url(#ah-${a.kind})"/>`;
      if (a.quiet && !labels['a' + i]) return;
      const l = editable('a' + i, labels, a.runLabel || a.label);
      const lw = Math.max(36, l.text.length * 11 + 14);
      body += `<rect x="${mid - lw / 2}" y="${y0 - 4 - a.h - 26}" width="${lw}" height="26" rx="6" fill="#fff" opacity=".9"/>`;
      body += text(mid, y0 - 4 - a.h - 6, l.text, { fill: col, size: 21, weight: 700, edit: 'a' + i, custom: l.custom });
    });
    let lastX = -1e9;
    const lastV = arcs.length ? round(arcs[arcs.length - 1].to) : null;
    vals.forEach((v, n) => {
      const p = pts.get(v), x = X(v), lab = minus(p.label || fmt(v));
      body += `<line x1="${x}" y1="${y0 - 11}" x2="${x}" y2="${y0 + 11}" stroke="${C.line}" stroke-width="3"/>`;
      const need = Math.max(30, lab.length * 12);
      const must = p.start || v === lastV || n === vals.length - 1;
      if (must || x - lastX >= need) { body += text(x, y0 + 36, lab, { size: p.start ? 24 : 22, weight: p.start ? 700 : 500 }); lastX = x; }
    });
    return { svg: svg(H, body) };
  }

  // The same jumps on a vertical line, like a thermometer: up is more, down is less
  function verticalLine(vals, pts, arcs, labels) {
    const L = 430, top = 40, ax = W / 2 - 40;
    const ys = spread(vals, L, 40); // positions from the bottom
    const Y = v => top + L - ys[vals.indexOf(round(v))];
    let body = `<line x1="${ax}" y1="${top - 22}" x2="${ax}" y2="${top + L + 22}" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/>`;
    if (vals[0] < 0 && vals[vals.length - 1] > 0 && !pts.has(0)) { const y0 = top + L - (ys[0] + (0 - vals[0]) / (vals[vals.length - 1] - vals[0]) * (ys[ys.length - 1] - ys[0])); body += `<line x1="${ax - 8}" y1="${y0}" x2="${ax + 8}" y2="${y0}" stroke="${C.soft}" stroke-width="2"/>` + text(ax - 18, y0 + 6, '0', { size: 16, fill: C.soft, anchor: 'end' }); }
    const placed = [];
    arcs.forEach((a, i) => {
      const y1 = Y(a.from), y2 = Y(a.to), lo = Math.min(y1, y2), hi = Math.max(y1, y2);
      if (a.kind === 'gap') {
        const x = ax - 120;
        body += `<path d="M${x + 10} ${lo} L${x} ${lo} L${x} ${hi} L${x + 10} ${hi}" fill="none" stroke="${C.gap}" stroke-width="3"/>`;
        const l = editable('a' + i, labels, a.label);
        body += text(x - 10, (lo + hi) / 2 + 8, l.text, { fill: C.gap, size: 22, weight: 700, anchor: 'end', edit: 'a' + i, custom: l.custom });
        return;
      }
      let level = 0;
      placed.forEach(b => { if (b.lo < hi - 2 && lo < b.hi - 2) level = Math.max(level, b.level + 1); });
      const w = Math.min(Math.max((hi - lo) * 0.38, 30), 95) + level * 34;
      placed.push({ lo, hi, level });
      const col = C[a.kind], mid = (y1 + y2) / 2;
      body += `<path d="M${ax + 4} ${y1} Q ${ax + 4 + 2 * w} ${mid} ${ax + 4} ${y2}" fill="none" stroke="${col}" stroke-width="3" marker-end="url(#ah-${a.kind})"/>`;
      const l = editable('a' + i, labels, a.label);
      body += text(ax + 14 + w, mid + 8, l.text, { fill: col, size: 21, weight: 700, anchor: 'start', edit: 'a' + i, custom: l.custom });
    });
    vals.forEach(v => {
      const p = pts.get(v), y = Y(v);
      body += `<line x1="${ax - 11}" y1="${y}" x2="${ax + 11}" y2="${y}" stroke="${C.line}" stroke-width="3"/>`;
      body += text(ax - 20, y + 8, minus(p.label || fmt(v)), { size: p.start ? 24 : 22, weight: p.start ? 700 : 500, anchor: 'end' });
    });
    return { svg: svg(top + L + 40, body) };
  }

  /* ---------- Ratio table ----------  1:7, 10:70, 5:35   (first pair can be names: bags:apples) */
  // "1:7, 10:70" · "1:7 10:70" · "1 to 7, 10 to 70" · "1|7" · "bags:apples, ..." · "juice:water:total, 2:5:7"
  // Pairs like 3:4, 6:8 (or three numbers, 2:5:7). A step like x2 (or ×2, ÷3, /3, x18/4) makes the next one from the
  // one before: 3:4 x2 is 3:4, 6:8. Names can have spaces (total cups), numbers can be mixed (13 1/2), and a division
  // that comes out whole shows its result (3/3:24/3 is 1:8).
  function pairsOf(s) {
    s = s.replace(/\s+to\s+/gi, ':').replace(/\s*=\s*/g, ':');
    const out = [];
    let i = 0;
    // names first: "total cups:minutes", "juice:water:total" (a name doesn't start with a number)
    const NAME = '([^\\d\\s,;:|?.\\-][^,;:|]*?)';
    const head = s.match(new RegExp('^\\s*' + NAME + '\\s*[:|]\\s*' + NAME + '(?:\\s*[:|]\\s*' + NAME + ')?\\s*(?=[,;]|\\s+[-\\d?.$]|\\s+[x*/]\\s*\\d|$)'));
    if (head && !/^[x?]$/i.test(head[1].trim())) {
      const h = [head[1], head[2], head[3]].filter(t => t != null).map(t => t.trim());
      h.isHead = true; out.push(h); i = head[0].length;
    }
    // a whole number divided evenly shows its result; a mixed number keeps its single space
    const tidy = t => { t = t.trim().replace(/\s+/g, ' '); const m = t.match(/^(-?\d+)\/(\d+)$/); return m && +m[2] > 1 && +m[1] % +m[2] === 0 ? String(+m[1] / +m[2]) : t; };
    const TERM1 = '(-?\\d+\\s+\\d+\\/\\d+|[^\\s,;:|]+)';
    // "3:24 1/2:12" is two pairs, not 3 : 24 1/2; and "3:4x2" is 3:4 then x2
    const TERM = '(-?\\d+\\s+\\d+\\/\\d+(?!\\s*[:|])|(?:(?![x*]\\d)[^\\s,;:|])+)';
    const TUP = new RegExp('[\\s,;]*' + TERM1 + '\\s*[:|]\\s*' + TERM + '(?:\\s*[:|]\\s*' + TERM + ')?', 'y');
    // a step can follow another with no space: x2x2
    const STEP = /[\s,;]*(?:([x*\/])\s*(\d+(?:\.\d+)?%?|\d+\/\d+)|([+-])\s*(\d+(?:\.\d+)?)%)(?=$|[\s,;]|[x*]\s*\d)/iy;
    const same = (a, b) => Math.abs(a - b) < 1e-9;
    // money: a row typed with $ or two decimals keeps two decimals in the rows it makes ($1.20, not 1.2)
    const money = [];
    const noteMoney = tup => tup.forEach((t, r) => { if (/^\$|\.\d\d$/.test(t)) money[r] = money[r] || (t[0] === '$' ? '$' : ' '); });
    const show = (v, r) => { v = round(v); if (!money[r]) return fmt(v); const t = Math.abs(v).toFixed(2); return (v < 0 ? '-' : '') + (money[r] === '$' ? '$' : '') + t; };
    while (i < s.length) {
      TUP.lastIndex = i; STEP.lastIndex = i;
      let m = TUP.exec(s);
      if (m) {
        i = TUP.lastIndex;
        const tup = [m[1], m[2], m[3]].filter(t => t != null).map(tidy);
        noteMoney(tup);
        // A typed pair right after a step that agrees with it (each side the same, or ? / x) takes that step's place:
        // "3:4 x18/4 ?:18" is one column, ?:18, with ×18/4 on the arrow. "3:24 /3 7:?" stays two columns.
        const last = out[out.length - 1];
        const fits = (made, typed) => { const t = parseVal(typed); return !t || same(t.v, parseVal(made).v); };
        if (last && last.step && !last.labelOnly && last.length === tup.length && tup.every((t, r) => fits(last[r], t)) && tup.some(t => parseVal(t))) {
          tup.forEach((t, r) => (last[r] = t)); continue;
        }
        out.push(tup); continue;
      }
      m = STEP.exec(s);
      if (!m) { const n = s.slice(i).search(/[\s,;]/); i = n < 0 ? s.length : i + Math.max(n, 1); continue; } // skip a word we can't read
      i = STEP.lastIndex;
      // +10% and -10% are steps too: they read as x110% and x90%
      if (m[3]) { const pc = 100 + (m[3] === '-' ? -1 : 1) * parseFloat(m[4]); if (pc <= 0) continue; m = [m[0], 'x', pc + '%']; }
      const prev = out[out.length - 1], f = parseVal(m[2]);
      if (!f || !f.v) continue;
      const fv = /%$/.test(m[2]) ? f.v / 100 : f.v; // x110% is x1.1, and the arrow keeps "110%"
      const k = m[1] === '/' ? 1 / fv : fv, typedStep = (m[1] === '/' ? '÷' : '×') + m[2];
      // A step after the pairs you know labels the arrow into the last one: "3:4 ?:18 x18/4" (state what you know,
      // then show the scale factor), and still after the ? is filled in: "3:4 13.5:18 x18/4".
      const before = out[out.length - 2];
      if (prev && !prev.step && !prev.isHead && before && !before.isHead && before.length === prev.length) {
        const L = prev.map(parseVal), B = before.map(parseVal);
        const unknown = L.some(v => !v) && L.some(v => v);
        // ...but a whole-number step (x2, ÷3) already shows on that arrow by itself, so "3:4, 6:8, x2" goes on to 12:16
        const whole = /^\d+$/.test(m[2]) && Number.isInteger(round(k > 1 ? k : 1 / k)) && Math.abs(k) !== 1;
        const scaled = !whole && L.every(v => v) && B.every(v => v) && L.every((v, r) => same(B[r].v * k, v.v));
        if (unknown || scaled) { prev.step = typedStep; prev.labelOnly = true; continue; }
      }
      if (!prev || prev.isHead) continue;
      const V = prev.map(parseVal);
      if (V.some(v => !v)) continue;
      const pr = V.map((v, r) => show(v.v * k, r));
      pr.step = typedStep; // the arrow shows the step as typed: ×18/4, not ×4.5
      out.push(pr);
    }
    return out;
  }
  function ratio(input, labels) {
    const s = norm(input).trim();
    if (!s) return { empty: true };
    const pairs = pairsOf(s);
    let head = null;
    if (pairs.length && (pairs[0].isHead || pairs[0].every(t => !parseVal(t) && t !== '?'))) head = pairs.shift();
    // two rows (3:4) or three (juice:water:total, 2:5:7)
    const rows = head ? head.length : pairs.length ? pairs[0].length : 2;
    const cols = pairs.filter(p => p.length === rows);
    if (!cols.length) return { error: rows === 3 ? 'Type three numbers in each column, like 2:5:7, 4:10:14' : 'Type pairs like 1:7, 10:70' };
    const hw = head ? Math.min(230, Math.max(130, 30 + 11.5 * Math.max(...head.map(h => h.length)))) : 0;
    const cw = Math.min(140, Math.max(44, (W - 40 - hw) / cols.length));
    const cfs = cw < 60 ? 18 : cw < 72 ? 22 : 26;
    const tw = hw + cw * cols.length, x0 = (W - tw) / 2, y0 = 92, rh = 60, th = rh * rows;
    let body = '';
    const V = cols.map(c => c.map(t => { const p = parseVal(t); return p ? p.v : null; }));
    const nice = f => Math.abs(f * 100 - Math.round(f * 100)) < 1e-9 && f > 0; // ×2.5, ×0.5 are fine; ×2.3333 is not
    // a column that is the sum (or difference) of two earlier columns, like 15% = 10% + 5%
    const combo = i => {
      if (V[i].some(v => v == null)) return null;
      const all = f => V[i].every((v, r) => Math.abs(f(r) - v) < 1e-9);
      for (let j = 0; j < i; j++) for (let k = 0; k < i; k++) {
        if (j === k || V[j].some(v => v == null) || V[k].some(v => v == null)) continue;
        if (j < k && all(r => V[j][r] + V[k][r])) return { j, k, op: '+' };
        if (all(r => V[j][r] - V[k][r]) && V[i][0] > 0) return { j, k, op: '−' };
      }
      return null;
    };
    const rel = (a, b, i) => {
      const A = parseVal(a), B = parseVal(b);
      if (!A || !B) return '';
      const big = f => combo(i) && f > 10; // ×21 from 5% to 105% is true but unhelpful when 100% + 5% is there
      if (A.v !== 0 && B.v / A.v > 1 && Number.isInteger(round(B.v / A.v))) return big(B.v / A.v) ? '' : '×' + fmt(B.v / A.v);
      if (B.v !== 0 && A.v / B.v > 1 && Number.isInteger(round(A.v / B.v))) return big(A.v / B.v) ? '' : '÷' + fmt(A.v / B.v);
      if (combo(i)) return '';
      if (A.v !== 0 && B.v / A.v > 1 && nice(round(B.v / A.v))) return '×' + fmt(B.v / A.v); // ×2.5 helps; ×0.4 doesn't
      return '';
    };
    let below = '';
    for (let i = 2; i < cols.length; i++) {
      const c = combo(i); if (!c) continue;
      const xc = x => x0 + hw + cw * (x + 0.5), yb = y0 + th + 10;
      const l = editable('s' + i, labels, `${minus(cols[c.j][0])} ${c.op} ${minus(cols[c.k][0])}`);
      [c.j, c.k].forEach(m => (below += `<path d="M${xc(m)} ${yb} Q ${(xc(m) + xc(i)) / 2} ${yb + 46} ${xc(i)} ${yb + 4}" fill="none" stroke="${C.gap}" stroke-width="2.2" stroke-dasharray="6 4" marker-end="url(#ah-fwd)"/>`));
      below += text(xc(i), yb + 62, l.text, { fill: C.gap, size: cw < 60 ? 15 : 19, weight: 700, edit: 's' + i, custom: l.custom });
    }
    for (let i = 1; i < cols.length; i++) {
      const xa = x0 + hw + cw * (i - 0.5), xb = x0 + hw + cw * (i + 0.5), mid = (xa + xb) / 2;
      const l = editable('r' + i, labels, cols[i].step || rel(cols[i - 1][0], cols[i][0], i));
      if (!l.text) continue;
      body += `<path d="M${xa + 6} ${y0 - 6} Q ${mid} ${y0 - 58} ${xb - 6} ${y0 - 6}" fill="none" stroke="${C.fwd}" stroke-width="2.5" marker-end="url(#ah-fwd)"/>`;
      body += text(mid, y0 - 38, l.text, { fill: C.fwd, size: cw < 60 ? 15 : 20, weight: 700, edit: 'r' + i, custom: l.custom });
    }
    body += `<rect x="${x0}" y="${y0}" width="${tw}" height="${th}" fill="#fff" stroke="${C.ink}" stroke-width="2.5" rx="4"/>`;
    for (let r = 1; r < rows; r++) body += `<line x1="${x0}" y1="${y0 + rh * r}" x2="${x0 + tw}" y2="${y0 + rh * r}" stroke="${C.ink}" stroke-width="2"/>`;
    if (head) {
      body += `<rect x="${x0}" y="${y0}" width="${hw}" height="${th}" fill="#eef2f8"/>`;
      head.forEach((h, r) => (body += text(x0 + hw / 2, y0 + rh * r + 38, h, { size: h.length > 14 ? 17 : 20, weight: 700 })));
    }
    cols.forEach((c, i) => {
      const x = x0 + hw + cw * i;
      if (i > 0 || head) body += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + th}" stroke="${C.ink}" stroke-width="2"/>`;
      c.forEach((t, r) => (body += text(x + cw / 2, y0 + rh * r + 38, minus(t), { size: t.length > 6 ? Math.min(cfs, 20) : cfs, weight: 600 })));
    });
    body += below;
    return { svg: svg(y0 + th + (below ? 86 : 16), body) };
  }

  const C_ = C;
  // "30+8 x 7", "40-2 x 20", or "40x20 - 2x20" -> [[terms of left factor], [terms of right factor]]
  // Each term: {v, label, neg}. The first term of a side is always positive.
  function parseFactors(input) {
    const all = norm(input).replace(/\*/g, 'x').replace(/\)\s*\(/g, ') x (').trim();
    // "38 x 20 = 40 x 20 - 2 x 20": try each side, most detailed first
    const parts = all.split('=').map(p => p.trim()).filter(Boolean);
    let best = null;
    parts.forEach(p => {
      const r = parseFactorsOne(p);
      if (r && (!best || r[0].length + r[1].length >= best[0].length + best[1].length)) best = r;
    });
    return best;
  }
  // "30x20 + 8x20 + 30x3 + 8x3" -> "30+8 x 20+3"; "30x7 + 8x7" -> "30+8 x 7"
  function groupProducts(s) {
    const re = /([+-]?)\s*([\d.\/]+)\s*x\s*([\d.\/]+)/g;
    if (s.replace(re, '').trim()) return null;
    const prods = [...s.matchAll(re)].map(m => ({ neg: m[1] === '-', a: m[2], b: m[3] }));
    if (prods.length < 2 || prods[0].neg) return null;
    const join = xs => xs.map((x, i) => (i ? (x.neg ? '-' : '+') : '') + x.v).join('');
    if (prods.every(p => p.b === prods[0].b)) return `${join(prods.map(p => ({ v: p.a, neg: p.neg })))} x ${prods[0].b}`;
    if (prods.every(p => p.a === prods[0].a)) return `${prods[0].a} x ${join(prods.map(p => ({ v: p.b, neg: p.neg })))}`;
    if (prods.every(p => p.b === prods[0].a) || prods.every(p => p.a === prods[0].b)) return null;
    // mixed shared factor: 40x20 - 20x2
    const swap = prods.map(p => ({ ...p }));
    for (let i = 1; i < swap.length; i++) if (swap[i].a === swap[0].b && swap[i].b !== swap[0].b) [swap[i].a, swap[i].b] = [swap[i].b, swap[i].a];
    if (swap.every(p => p.b === swap[0].b)) return `${join(swap.map(p => ({ v: p.a, neg: p.neg })))} x ${swap[0].b}`;
    // full grid of partial products, all added
    if (prods.some(p => p.neg)) return null;
    const A = [...new Set(prods.map(p => p.a))], B = [...new Set(prods.map(p => p.b))];
    if (A.length * B.length !== prods.length || !A.every(a => B.every(b => prods.some(p => p.a === a && p.b === b)))) return null;
    return `${A.join('+')} x ${B.join('+')}`;
  }
  function parseFactorsOne(input) {
    let s = input.replace(/[()]/g, ' ').trim();
    if ((s.match(/x/gi) || []).length >= 2) { const g = groupProducts(s); if (!g) return null; s = g; }
    const sides = s.split(/\s*x\s*/i).map(t => t.trim()).filter(Boolean);
    if (sides.length !== 2) return null;
    const parts = sides.map(side => {
      const terms = []; const re = /([+-]?)\s*([\d.]+(?:\/[\d.]+)?)/g; let m;
      const leftover = side.replace(re, '').trim();
      if (leftover) return null;
      while ((m = re.exec(side))) { const pv = parseVal(m[2]); if (!pv || pv.v <= 0) return null; terms.push({ v: pv.v, label: pv.label, neg: m[1] === '-' }); }
      if (!terms.length || terms[0].neg) return null;
      const pos = terms.filter(t => !t.neg).reduce((a, t) => a + t.v, 0), neg = terms.filter(t => t.neg).reduce((a, t) => a + t.v, 0);
      if (neg >= pos) return null;
      return terms;
    });
    if (parts.some(p => !p)) return null;
    return parts;
  }
  // Lay out the terms of one side: positive parts side by side, subtracted parts carved from the far end.
  function layoutSide(terms, scale, minPos, minNeg) {
    const pos = terms.filter(t => !t.neg), neg = terms.filter(t => t.neg);
    const sizes = pos.map(t => Math.max(t.v * scale, minPos));
    const out = []; let x = 0;
    pos.forEach((t, i) => { out.push({ t, a: x, b: x + sizes[i] }); x += sizes[i]; });
    let end = x;
    const negOut = neg.map(t => { const w = Math.max(t.v * scale, minNeg); const r = { t, a: end - w, b: end }; end -= w; return r; });
    return { pos: out, neg: negOut, total: x };
  }

  /* ---------- Area model ----------  30+8 x 7   ·   20+3 x 10+4   ·   40-2 x 20 */
  function area(input, labels, model) {
    const s = norm(input).trim();
    if (!s) return { empty: true };
    // division: "84 / 7" (missing side) or "84 / 7 = 70 + 14" (split the area into friendly chunks)
    if (!/x/i.test(s) && /^\s*[\d.]+\s*\/\s*[\d.]+\s*(=.*)?$/.test(s)) return areaDivide(s, labels, model);
    // fractions: "2/3 x 3/4", "1 1/2 x 2/3", "3 x 2/5" (each fraction of a unit square)
    const fr = s.match(/^\s*((?:\d+\s+)?\d+(?:\/\d+)?)\s*x\s*((?:\d+\s+)?\d+(?:\/\d+)?)\s*$/i);
    if (fr && /\//.test(s)) return areaFractions(fr[1], fr[2], labels, model);
    const f = parseFactors(s);
    if (!f) return { error: 'Type it like 30+8 x 7, or 40-2 x 20 to take a strip away' };
    const [colsT, rowsT] = f; // left factor runs across the top
    const posSum = ts => ts.filter(t => !t.neg).reduce((a, t) => a + t.v, 0);
    const k0 = Math.min(720 / posSum(colsT), 300 / posSum(rowsT));
    let C = layoutSide(colsT, k0, 74, 40), R = layoutSide(rowsT, k0, 58, 34);
    const sc = Math.min(1, 720 / C.total, 300 / R.total);
    if (sc < 1) { C = layoutSide(colsT, k0 * sc, 74 * sc, 34), R = layoutSide(rowsT, k0 * sc, 58 * sc, 30); }
    const hasNegC = C.neg.length > 0, hasNegR = R.neg.length > 0;
    const x0 = (W - C.total) / 2 + 20 - (hasNegR ? 30 : 0), y0 = 44;
    const hidden = new Set((model && model.hidden) || []);
    const num = v => fmt(v);
    let body = '';
    C.pos.forEach(c => (body += text(x0 + (c.a + c.b) / 2, y0 - 14, c.t.label, { size: 24, weight: 700, fill: C_.fwd })));
    R.pos.forEach(r => (body += text(x0 - 14, y0 + (r.a + r.b) / 2 + 8, r.t.label, { size: 24, weight: 700, fill: C_.fwd, anchor: 'end' })));
    R.pos.forEach((r, j) => C.pos.forEach((c, i) => {
      const key = i + '_' + j, fill = C_.fills[(i + j * C.pos.length) % C_.fills.length];
      const w = c.b - c.a, hh = r.b - r.a;
      body += `<rect class="cell-toggle" data-cell="${key}" x="${x0 + c.a}" y="${y0 + r.a}" width="${w}" height="${hh}" fill="${fill}" fill-opacity=".22" stroke="${C_.ink}" stroke-width="2.5"/>`;
      // keep the product clear of any strip being taken away
      let cx = c.a + w / 2, cy = r.a + hh / 2, avW = w, avH = hh;
      const cut = C.neg.length ? Math.min(...C.neg.map(n => n.a)) : Infinity, cutR = R.neg.length ? Math.min(...R.neg.map(n => n.a)) : Infinity;
      if (c.b > cut) { avW = Math.max(30, cut - c.a); cx = c.a + avW / 2; }
      if (r.b > cutR) { avH = Math.max(30, cutR - r.a); cy = r.a + avH / 2; }
      const fs = Math.max(15, Math.min(30, Math.min(avW, avH) / 2.6));
      const l = editable('c' + key, labels, hidden.has(key) ? '?' : num(c.t.v * r.t.v));
      body += text(x0 + cx, y0 + cy + fs / 3, l.text, { size: fs, weight: 700, edit: 'c' + key, custom: l.custom });
    }));
    const H = R.total, Wd = C.total;
    const strip = (x, y, w, hh, key, val) => {
      body += `<rect class="cell-toggle" data-cell="${key}" x="${x}" y="${y}" width="${w}" height="${hh}" fill="url(#hatch)" fill-opacity=".85" stroke="${C_.back}" stroke-width="3" stroke-dasharray="7 4"/>`;
      const fs = Math.max(14, Math.min(26, Math.min(w, hh) / 2.2));
      const l = editable('c' + key, labels, hidden.has(key) ? '?' : '−' + num(val));
      body += `<text x="${x + w / 2}" y="${y + hh / 2 + fs / 3}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${C_.back}" paint-order="stroke" stroke="#fff" stroke-width="5" class="editable${l.custom ? ' custom' : ''}" data-edit="c${key}">${esc(l.text)}</text>`;
    };
    C.neg.forEach((n, i) => {
      R.pos.forEach((r, j) => strip(x0 + n.a, y0 + r.a, n.b - n.a, r.b - r.a, `n${i}_${j}`, n.t.v * r.t.v));
      body += text(x0 + (n.a + n.b) / 2, y0 + H + 30, '−' + n.t.label, { size: 24, weight: 700, fill: C_.back });
      body += `<line x1="${x0 + n.a}" y1="${y0 + H + 6}" x2="${x0 + n.b}" y2="${y0 + H + 6}" stroke="${C_.back}" stroke-width="3"/>`;
    });
    R.neg.forEach((n, j) => {
      C.pos.forEach((c, i) => strip(x0 + c.a, y0 + n.a, c.b - c.a, n.b - n.a, `m${i}_${j}`, n.t.v * c.t.v));
      body += text(x0 + Wd + 14, y0 + (n.a + n.b) / 2 + 8, '−' + n.t.label, { size: 24, weight: 700, fill: C_.back, anchor: 'start' });
      body += `<line x1="${x0 + Wd + 6}" y1="${y0 + n.a}" x2="${x0 + Wd + 6}" y2="${y0 + n.b}" stroke="${C_.back}" stroke-width="3"/>`;
    });
    return { svg: svg(y0 + H + (hasNegC ? 48 : 20), body) };
  }

  // 84 / 7 = 70 + 14: a rectangle 7 high; each chunk's missing side is chunk ÷ 7
  function areaDivide(s, labels, model) {
    const [lhs, rhs] = s.split('=');
    const [Dt, dt] = lhs.split('/').map(t => t.trim());
    const D = parseVal(Dt), d = parseVal(dt);
    if (!D || !d || d.v <= 0 || D.v <= 0) return { error: 'Type it like 84 / 7, or 84 / 7 = 70 + 14' };
    let chunks = [D.v], given = false;
    if (rhs && rhs.trim()) {
      const ts = rhs.split('+').map(t => parseVal(t.trim()));
      if (ts.some(t => !t || t.v <= 0)) return { error: 'Split the number being divided into parts that add, like 84 / 7 = 70 + 14' };
      chunks = ts.map(t => t.v); given = true;
      if (Math.abs(chunks.reduce((a, b) => a + b, 0) - D.v) > 1e-9) return { error: `The parts should add up to ${fmt(D.v)}` };
    }
    const hidden = new Set((model && model.hidden) || []);
    // a remainder only when every number is whole (2.45 / 5 = 2 + 0.45 shares the 2 as 0.4)
    const parts = chunks.map(c => { const q = round(c / d.v); return { c, q, rem: !Number.isInteger(q) && Number.isInteger(c) && Number.isInteger(d.v) && Number.isInteger(D.v) && c < d.v }; });
    const sumW = parts.reduce((a, p) => a + Math.max(p.rem ? 0.6 : 0, p.q), 0) || 1;
    const k = Math.min(680 / sumW, 260);
    const Hh = Math.max(90, Math.min(200, d.v * k));
    const widths = parts.map(p => Math.max(p.rem ? 46 : 70, (p.rem ? 0.6 : p.q) * k));
    const tw = widths.reduce((a, b) => a + b, 0), x0 = (W - tw) / 2 + 20, y0 = 58;
    let body = '', x = x0;
    body += text(x0 - 16, y0 + Hh / 2 + 9, fmt(d.v), { size: 26, weight: 700, fill: C_.fwd, anchor: 'end' });
    parts.forEach((p, i) => {
      const w = widths[i], key = 'q' + i;
      if (p.rem) body += `<rect x="${x}" y="${y0}" width="${w}" height="${Hh}" fill="url(#hatch)" fill-opacity=".85" stroke="${C_.back}" stroke-width="3" stroke-dasharray="7 4"/>`;
      else body += `<rect class="cell-toggle" data-cell="${key}" x="${x}" y="${y0}" width="${w}" height="${Hh}" fill="${C_.fills[i % C_.fills.length]}" fill-opacity=".22" stroke="${C_.ink}" stroke-width="2.5"/>`;
      const fs = Math.max(16, Math.min(30, w / 2.6));
      body += text(x + w / 2, y0 + Hh / 2 + fs / 3, fmt(p.c), { size: fs, weight: 700, fill: p.rem ? C_.back : C_.ink });
      const top = p.rem ? 'R ' + fmt(p.c) : (!given || hidden.has(key)) ? '?' : fmt(p.q);
      const l = editable('t' + i, labels, top);
      body += text(x + w / 2, y0 - 14, l.text, { size: 24, weight: 700, fill: p.rem ? C_.back : C_.gap, edit: 't' + i, custom: l.custom });
      x += w;
    });
    const whole = parts.filter(p => !p.rem), rem = parts.filter(p => p.rem).reduce((a, p) => a + p.c, 0);
    const qSum = whole.reduce((a, p) => a + p.q, 0);
    const capText = given ? `${fmt(D.v)} ÷ ${fmt(d.v)} = ${whole.map(p => fmt(p.q)).join(' + ')}${whole.length > 1 ? ' = ' + (hidden.has('ans') ? '?' : fmt(qSum)) : ''}${rem ? ' R ' + fmt(rem) : ''}` : `${fmt(D.v)} ÷ ${fmt(d.v)} = ?`;
    const l = editable('cap', labels, capText);
    body += text(W / 2, y0 + Hh + 46, l.text, { size: 26, weight: 700, edit: 'cap', custom: l.custom });
    return { svg: svg(y0 + Hh + 66, body) };
  }
  // 2/3 x 3/4: unit squares cut into thirds across and quarters down; the overlap is the product
  function areaFractions(a, b, labels, model) {
    const pf = t => { const m = t.trim().match(/^(?:(\d+)\s+)?(\d+)(?:\/(\d+))?$/); if (!m) return null; const den = m[3] ? +m[3] : 1, num = m[3] ? +m[2] : 0, whole = m[3] ? +(m[1] || 0) : +m[2]; if (!den) return null; return { v: whole + num / den, den, label: t.trim() }; };
    const A = pf(a), B = pf(b);
    if (!A || !B || A.v <= 0 || B.v <= 0) return { error: 'Type it like 2/3 x 3/4 or 1 1/2 x 2/3' };
    if (A.den * B.den > 400 || A.v > 4 || B.v > 4) return { error: 'Too many pieces to show. Try smaller fractions.' };
    const cu = Math.ceil(A.v - 1e-9), ru = Math.ceil(B.v - 1e-9);
    const U = Math.min(560 / cu, 280 / ru, 280);
    const x0 = (W - cu * U) / 2 + 20, y0 = 62;
    const hidden = new Set((model && model.hidden) || []);
    let body = '';
    const wA = A.v * U, hB = B.v * U;
    body += `<rect x="${x0}" y="${y0}" width="${wA}" height="${ru * U}" fill="${C_.fwd}" fill-opacity=".16"/>`;
    body += `<rect x="${x0}" y="${y0}" width="${cu * U}" height="${hB}" fill="${C_.back}" fill-opacity=".14"/>`;
    body += `<rect x="${x0}" y="${y0}" width="${wA}" height="${hB}" fill="#7a4fd0" fill-opacity=".38" stroke="#5b35a8" stroke-width="3.5"/>`;
    for (let i = 0; i <= cu * A.den; i++) { const xx = x0 + (i / A.den) * U; body += `<line x1="${xx}" y1="${y0}" x2="${xx}" y2="${y0 + ru * U}" stroke="${C_.ink}" stroke-width="${i % A.den ? 1.2 : 3}" stroke-opacity="${i % A.den ? .55 : 1}"/>`; }
    for (let j = 0; j <= ru * B.den; j++) { const yy = y0 + (j / B.den) * U; body += `<line x1="${x0}" y1="${yy}" x2="${x0 + cu * U}" y2="${yy}" stroke="${C_.ink}" stroke-width="${j % B.den ? 1.2 : 3}" stroke-opacity="${j % B.den ? .55 : 1}"/>`; }
    // the factors, as brackets along the top and left
    body += `<path d="M${x0} ${y0 - 8} v-8 H${x0 + wA} v8" fill="none" stroke="${C_.fwd}" stroke-width="2.5"/>` + text(x0 + wA / 2, y0 - 24, A.label, { size: 24, weight: 700, fill: C_.fwd });
    body += `<path d="M${x0 - 8} ${y0} h-8 V${y0 + hB} h8" fill="none" stroke="${C_.back}" stroke-width="2.5"/>` + text(x0 - 24, y0 + hB / 2 + 8, B.label, { size: 24, weight: 700, fill: C_.back, anchor: 'end' });
    const cells = round(A.v * A.den * B.v * B.den), per = A.den * B.den, prod = A.v * B.v;
    const simp = toFrac(prod);
    const capText = `${A.label} × ${B.label} = ${hidden.has('ans') ? '?' : `${fmt(cells)}/${per}${simp !== `${fmt(cells)}/${per}` ? ' = ' + simp : ''}`}`;
    const l = editable('cap', labels, capText);
    body += text(W / 2, y0 + ru * U + 44, l.text, { size: 26, weight: 700, edit: 'cap', custom: l.custom });
    const n = editable('note', labels, `each small piece is 1/${per} of a whole square`);
    body += text(W / 2, y0 + ru * U + 74, n.text, { size: 17, fill: C_.soft, edit: 'note', custom: n.custom });
    return { svg: svg(y0 + ru * U + 92, body) };
  }

  /* ---------- Array (dots) ----------  6 x 8  ·  6 x 5+3  ·  10-1 x 12 */
  function array(input) {
    const s = norm(input).trim();
    if (!s) return { empty: true };
    const f = parseFactors(s);
    if (!f) return { error: 'Type it like 6 x 8, 6 x 5+3, or 10-1 x 12' };
    let [rowsT, colsT] = f;
    const pos = ts => ts.filter(t => !t.neg), neg = ts => ts.filter(t => t.neg);
    const sum = ts => ts.reduce((a, t) => a + t.v, 0);
    if ([...rowsT, ...colsT].some(t => !Number.isInteger(t.v))) return { error: 'Dots need whole numbers. Try the Area model.' };
    let flipped = false;
    // a tall, skinny array reads better turned on its side
    if (sum(pos(rowsT)) > 14 && sum(pos(rowsT)) > sum(pos(colsT)) * 1.3) { [rowsT, colsT] = [colsT, rowsT]; flipped = true; }
    const R = sum(pos(rowsT)), Cc = sum(pos(colsT));
    if (R > 40 || Cc > 80) return { error: 'Too many dots to see (keep it within 40 × 80). Try the Area model.' };
    const gapU = 0.9;
    const sp = Math.min(34, 820 / (Cc + gapU * (pos(colsT).length - 1)), 330 / (R + gapU * (pos(rowsT).length - 1)));
    const r = Math.max(1.6, sp * 0.32);
    const tw = sp * (Cc + gapU * (pos(colsT).length - 1)), x0 = (W - tw) / 2 + sp / 2, y0 = 50;
    const place = (terms, base) => { const out = []; terms.forEach((t, gi) => { const start = out.length ? out[out.length - 1].p + sp * (1 + gapU) : base; for (let i = 0; i < t.v; i++) out.push({ p: start + i * sp, g: gi }); }); return out; };
    const colX = place(pos(colsT), x0), rowY = place(pos(rowsT), y0);
    const negCols = sum(neg(colsT)), negRows = sum(neg(rowsT));
    let body = '', ci = 0, ri = 0;
    pos(colsT).forEach(t => { const a = colX[ci].p, b = colX[ci + t.v - 1].p; body += text((a + b) / 2, y0 - sp / 2 - 12, t.label, { size: 22, weight: 700, fill: C_.fwd }); ci += t.v; });
    pos(rowsT).forEach(t => { const a = rowY[ri].p, b = rowY[ri + t.v - 1].p; body += text(x0 - sp / 2 - 14, (a + b) / 2 + 8, t.label, { size: 22, weight: 700, fill: C_.fwd, anchor: 'end' }); ri += t.v; });
    rowY.forEach((ry, i) => colX.forEach((cx, j) => {
      const gone = j >= colX.length - negCols || i >= rowY.length - negRows;
      body += gone
        ? `<circle cx="${cx.p}" cy="${ry.p}" r="${r}" fill="#fff" stroke="${C_.back}" stroke-width="${Math.max(1.2, r * 0.35)}"/>`
        : `<circle cx="${cx.p}" cy="${ry.p}" r="${r}" fill="${C_.fills[(cx.g + ry.g * 2) % C_.fills.length]}"/>`;
    }));
    const lastY = rowY[rowY.length - 1].p, lastX = colX[colX.length - 1].p;
    if (negCols) {
      const a = colX[colX.length - negCols].p - sp / 2, b = lastX + sp / 2;
      body += `<rect x="${a}" y="${y0 - sp / 2}" width="${b - a}" height="${lastY - y0 + sp}" fill="none" stroke="${C_.back}" stroke-width="3" stroke-dasharray="7 4" rx="6"/>`;
      body += text((a + b) / 2, lastY + sp / 2 + 28, '−' + neg(colsT).map(t => t.label).join(' − '), { size: 22, weight: 700, fill: C_.back });
    }
    if (negRows) {
      const a = rowY[rowY.length - negRows].p - sp / 2, b = lastY + sp / 2;
      body += `<rect x="${x0 - sp / 2}" y="${a}" width="${lastX - x0 + sp}" height="${b - a}" fill="none" stroke="${C_.back}" stroke-width="3" stroke-dasharray="7 4" rx="6"/>`;
      body += text(lastX + sp / 2 + 12, (a + b) / 2 + 8, '−' + neg(rowsT).map(t => t.label).join(' − '), { size: 22, weight: 700, fill: C_.back, anchor: 'start' });
    }
    return { svg: svg(lastY + sp / 2 + (negCols ? 44 : 14), body) };
  }

  /* ---------- Double number line ----------  miles:hours, 0:0, 60:1, 30:0.5, 150:2.5 */
  function doubleline(input, labels) {
    const s = norm(input).trim();
    if (!s) return { empty: true };
    const pairs = pairsOf(s);
    let head = null;
    if (pairs.length && (pairs[0].isHead || pairs[0].every(t => !parseVal(t) && t !== '?'))) head = pairs.shift();
    const three = pairs.some(p => p.length === 3); // a double number line has two lines: it uses the first two numbers
    // an unknown on top (?:18) is placed using the rate from a pair where both are known
    const known = pairs.find(p => p.length === 2 && parseVal(p[0]) && parseVal(p[1]) && parseVal(p[1]).v);
    const rate = known ? parseVal(known[0]).v / parseVal(known[1]).v : null;
    const topOf = p => (parseVal(p[0]) ? parseVal(p[0]).v : rate != null && parseVal(p[1]) ? round(parseVal(p[1]).v * rate) : null);
    const cols = pairs.filter(p => p.length >= 2 && topOf(p) != null);
    if (!cols.length) return { error: 'Type pairs like 0:0, 1:3.50, 4:14 (top value must be a number)' };
    const tv = cols.map(topOf);
    const lo = Math.min(0, ...tv), hi = Math.max(...tv);
    const xl = head ? 150 : 50, xr = W - 40;
    let X = v => (hi === lo ? (xl + xr) / 2 : xl + ((v - lo) / (hi - lo)) * (xr - xl));
    // marks too close to read (1% next to 0, 100% next to 105%): space them evenly and say so
    const uniq = [...new Set([...tv, ...(tv.includes(0) || lo < 0 ? [] : [])])].sort((a, b) => a - b);
    const tooClose = uniq.some((v, i) => i && X(v) - X(uniq[i - 1]) < 46);
    if (tooClose && uniq.length > 1) { const step = (xr - xl) / (uniq.length - 1); X = v => xl + uniq.indexOf(v) * step; }
    const y1 = 70, y2 = 170;
    let body = '';
    [y1, y2].forEach(y => (body += `<line x1="${xl - 20}" y1="${y}" x2="${xr + 20}" y2="${y}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`));
    if (head) body += text(xl - 34, y1 + 7, head[0], { size: 20, weight: 700, anchor: 'end', fill: C.fwd }) + text(xl - 34, y2 + 7, head[1], { size: 20, weight: 700, anchor: 'end', fill: C.back });
    cols.forEach((c, i) => {
      const x = X(tv[i]);
      body += `<line x1="${x}" y1="${y1 + 12}" x2="${x}" y2="${y2 - 12}" stroke="#c9cfdb" stroke-width="2" stroke-dasharray="4 5"/>`;
      body += `<line x1="${x}" y1="${y1 - 11}" x2="${x}" y2="${y1 + 11}" stroke="${C.ink}" stroke-width="3"/><line x1="${x}" y1="${y2 - 11}" x2="${x}" y2="${y2 + 11}" stroke="${C.ink}" stroke-width="3"/>`;
      body += text(x, y1 - 20, minus(c[0]), { size: 22, weight: 600, fill: C.fwd }) + text(x, y2 + 38, minus(c[1]), { size: 22, weight: 600, fill: C.back });
    });
    if (tooClose) body += text(xr + 20, y2 + 62, 'not to scale', { size: 15, fill: C.soft, anchor: 'end' });
    if (three) body += text(xl - 20, y2 + 62, 'Two lines only: use the ratio table for three rows', { size: 15, fill: C.soft, anchor: 'start' });
    return { svg: svg(y2 + (tooClose || three ? 72 : 56), body) };
  }

  /* ---------- Clock (fractions of an hour) ----------  1/4 + 1/3    3/4 - 1/6    5/12 */
  function clock(input, labels) {
    const s = norm(input).trim();
    if (!s) return { empty: true };
    const terms = [];
    const re = /([+-]?)\s*(?:(\d+)\s+(?=\d+\s*\/))?(\d+(?:\s*\/\s*\d+)?)/g; let m;
    while ((m = re.exec(s))) {
      const pv = parseVal(m[3]); if (!pv) continue;
      const whole = m[2] ? +m[2] : 0;
      terms.push({ sign: m[1] === '-' ? -1 : 1, v: whole + pv.v, label: (whole ? whole + ' ' : '') + pv.label });
    }
    if (!terms.length) return { error: 'Type fractions like 1/4 + 1/3' };
    const sectors = []; let cur = 0;
    terms.forEach((t, i) => {
      const mins = t.v * 60;
      if (t.sign > 0) { sectors.push({ a: cur, b: cur + mins, i, kind: 'add' }); cur += mins; }
      else { sectors.push({ a: Math.max(0, cur - mins), b: cur, i, kind: 'sub' }); cur = Math.max(0, cur - mins); }
    });
    const maxEnd = Math.max(60, ...sectors.map(x => x.b));
    const n = Math.min(6, Math.ceil(round(maxEnd / 60)));
    const R = n > 4 ? 66 : n > 2 ? 100 : 128, gap = n > 4 ? 18 : 40;
    const legendW = 230;
    const totalW = n * 2 * R + (n - 1) * gap;
    const startX = Math.max(20, (W - legendW - totalW) / 2);
    const cy = R + 24;
    const pt = (cx, mins, r) => { const a = (mins / 60) * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    let body = '';
    for (let k = 0; k < n; k++) {
      const cx = startX + R + k * (2 * R + gap);
      body += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#fff" stroke="${C.ink}" stroke-width="3"/>`;
      sectors.forEach(sct => {
        const a = Math.max(sct.a, k * 60) - k * 60, b = Math.min(sct.b, (k + 1) * 60) - k * 60;
        if (b - a <= 0.0001) return;
        const fill = sct.kind === 'sub' ? 'url(#hatch)' : C.fills[sct.i % C.fills.length];
        const op = sct.kind === 'sub' ? 1 : 0.55;
        if (b - a >= 59.999) body += `<circle cx="${cx}" cy="${cy}" r="${R - 2}" fill="${fill}" fill-opacity="${op}"/>`;
        else {
          const [x1, y1] = pt(cx, a, R - 2), [x2, y2] = pt(cx, b, R - 2);
          body += `<path d="M${cx} ${cy} L${x1} ${y1} A${R - 2} ${R - 2} 0 ${b - a > 30 ? 1 : 0} 1 ${x2} ${y2} Z" fill="${fill}" fill-opacity="${op}" stroke="${C.ink}" stroke-width="1.5"/>`;
        }
        // label the part that is still showing (subtractions take minutes off the end)
        let la = a, lb = b;
        if (sct.kind === 'add') sectors.forEach(o => { if (o.kind === 'sub') { const oa = Math.max(o.a, k * 60) - k * 60, ob = Math.min(o.b, (k + 1) * 60) - k * 60; if (oa < lb && ob >= lb - 0.0001 && oa > la) lb = oa; } });
        if (lb - la >= 4) { const full = lb - la >= 59.999; const [lx, ly] = full ? [cx, cy + R * 0.32] : pt(cx, (la + lb) / 2, R * 0.5); body += `<text x="${lx}" y="${ly + 7}" text-anchor="middle" font-size="${b - a >= 8 ? 20 : 15}" font-weight="700" fill="${C.ink}" paint-order="stroke" stroke="#fff" stroke-width="4">${fmt(b - a)}</text>`; }
      });
      for (let t = 0; t < 60; t++) {
        const big = t % 5 === 0;
        const [x1, y1] = pt(cx, t, R - (big ? 14 : 7)), [x2, y2] = pt(cx, t, R - 2);
        body += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.ink}" stroke-width="${big ? 2.5 : 1}"/>`;
      }
      for (let h = 1; h <= 12; h++) { if (R < 90 && h % 3) continue; const [x, y] = pt(cx, h * 5, R - (R < 90 ? 22 : 30)); body += `<text x="${x}" y="${y + 6}" text-anchor="middle" font-size="${R < 90 ? 13 : 16}" fill="${C.soft}">${h}</text>`; }
      body += `<circle cx="${cx}" cy="${cy}" r="4" fill="${C.ink}"/>`;
    }
    const lx = startX + totalW + 36;
    terms.forEach((t, i) => {
      const y = 46 + i * 40;
      const fill = t.sign < 0 ? 'url(#hatch)' : C.fills[i % C.fills.length];
      body += `<rect x="${lx}" y="${y - 20}" width="26" height="26" rx="5" fill="${fill}" fill-opacity="${t.sign < 0 ? 1 : 0.7}" stroke="${C.ink}" stroke-width="1.5"/>`;
      const l = editable('t' + i, labels, `${t.sign < 0 ? '− ' : ''}${t.label} = ${fmt(t.v * 60)} min`);
      body += text(lx + 38, y, l.text, { anchor: 'start', size: n > 3 ? 16 : 21, weight: 600, edit: 't' + i, custom: l.custom });
    });
    return { svg: svg(Math.max(cy + R + 24, 60 + terms.length * 40), body) };
  }

  /* ---------- Bar / tape model ----------
     3/4 of 24          24 = 10 + ?          Ana: 12; Ben: 12 + 5            */
  function bar(input, labels) {
    const s = norm(input).trim();
    if (!s) return { empty: true };
    const lines = s.split(/[;\n]+/).map(t => t.trim()).filter(Boolean);
    const bars = lines.map(line => {
      let name = '';
      const nm = line.match(/^([A-Za-z][^:]*):\s*(.*)$/);
      if (nm) { name = nm[1].trim(); line = nm[2]; }
      let m = line.match(/^(\d+)\s*\/\s*(\d+)\s*(?:of|x)\s*(.+)$/i);
      if (m) { const tot = parseVal(m[3]); return { name, kind: 'frac', a: +m[1], b: +m[2], total: tot ? tot.v : null, totalLabel: m[3].trim() }; }
      let total = null, totalLabel = null;
      m = line.match(/^(.+?)\s*=\s*(.+)$/);
      if (m && /\+/.test(m[1]) && !/\+/.test(m[2])) m = [m[0], m[2], m[1]]; // "10 + 14 = 24"
      if (m) { const pv = parseVal(m[1]); total = pv ? pv.v : null; totalLabel = m[1].trim(); line = m[2]; }
      // "5x2" is two boxes of 5: Juice: 5x2; Water: 5x5 (or 5x2 + 5x5 in one bar)
      const parts = line.split('+').map(t => t.trim()).filter(Boolean).flatMap(t => { const r = t.match(/^(\$?[\d.\/]+)\s*x\s*(\d+)$/i); return r && +r[2] >= 1 && +r[2] <= 30 ? Array(+r[2]).fill(r[1]) : [t]; });
      const segs = parts.map(t => { const pv = parseVal(t); return { label: t, v: pv ? pv.v : null }; });
      return { name, kind: 'segs', segs, total, totalLabel };
    });
    const sizeOf = b => b.kind === 'frac' ? (b.total || null) : (b.total != null ? b.total : b.segs.every(x => x.v != null) ? b.segs.reduce((a, x) => a + x.v, 0) : null);
    const known = bars.map(sizeOf).filter(v => v != null);
    const maxV = known.length ? Math.max(...known) : 1;
    const nameW = bars.some(b => b.name) ? 110 : 0;
    const full = W - 80 - nameW, x0 = 40 + nameW;
    let y = 50, body = '', bi = 0;
    bars.forEach((b, bIdx) => {
      const sz = sizeOf(b);
      const len = sz != null ? (sz / maxV) * full : full;
      if (bIdx > 0 && (b.kind === 'frac' || b.totalLabel)) y += 46;
      if (b.name) body += text(x0 - 14, y + 36, b.name, { anchor: 'end', size: 21, weight: 700 });
      const brace = (xa, xb, yy, up, lbl, key) => {
        const d = up ? -1 : 1;
        body += `<path d="M${xa} ${yy} q0 ${10 * d} 10 ${10 * d} L${(xa + xb) / 2 - 8} ${yy + 10 * d} q8 0 8 ${8 * d} q0 ${-8 * d} 8 ${-8 * d} L${xb - 10} ${yy + 10 * d} q10 0 10 ${-10 * d}" fill="none" stroke="${C.ink}" stroke-width="2"/>`;
        const l = editable(key, labels, lbl);
        body += text((xa + xb) / 2, yy + (up ? -26 : 42), l.text, { size: 22, weight: 700, edit: key, custom: l.custom });
      };
      if (b.kind === 'frac') {
        const pw = len / b.b;
        for (let i = 0; i < b.b; i++) body += `<rect x="${x0 + i * pw}" y="${y}" width="${pw}" height="56" fill="${i < b.a ? C.fills[0] : '#fff'}" fill-opacity="${i < b.a ? 0.45 : 1}" stroke="${C.ink}" stroke-width="2.5"/>`;
        brace(x0, x0 + len, y - 6, true, b.totalLabel, 'b' + bIdx + 't');
        if (b.a > 0) brace(x0, x0 + pw * b.a, y + 62, false, '?', 'b' + bIdx + 'p');
        y += 160;
      } else {
        const knownSum = b.segs.reduce((a, x) => a + (x.v || 0), 0);
        const unknown = b.segs.filter(x => x.v == null).length;
        const each = unknown ? Math.max((sz != null ? sz - knownSum : knownSum / Math.max(1, b.segs.length - unknown)) / unknown, maxV * 0.08) : 0;
        const tot = b.segs.reduce((a, x) => a + (x.v != null ? x.v : each), 0) || 1;
        let xx = x0;
        b.segs.forEach((sg, i) => {
          const w = (((sg.v != null ? sg.v : each) / tot) * len);
          body += `<rect x="${xx}" y="${y}" width="${Math.max(w, 30)}" height="56" fill="${sg.v == null ? '#fff' : C.fills[(i + bi) % C.fills.length]}" fill-opacity="${sg.v == null ? 1 : 0.4}" stroke="${C.ink}" stroke-width="2.5" ${sg.v == null ? 'stroke-dasharray="7 5"' : ''}/>`;
          const l = editable('b' + bIdx + 's' + i, labels, minus(sg.label));
          body += text(xx + Math.max(w, 30) / 2, y + 36, l.text, { size: 22, weight: 700, edit: 'b' + bIdx + 's' + i, custom: l.custom });
          xx += Math.max(w, 30);
        });
        bi += b.segs.length;
        if (b.totalLabel) brace(x0, xx, y - 6, true, b.totalLabel, 'b' + bIdx + 't');
        y += 90;
      }
    });
    return { svg: svg(y - 20, body) };
  }

  /* ---------- shared: chains like "62 - 49 = 63 - 50" or "62 - 49 > +1" ---------- */
  function parseChain(input, opRe, shorthand) {
    let s = norm(input).replace(/\*/g, 'x').trim();
    if (!s) return { empty: true };
    s = s.replace(/\b(slide|slid|both|each|by|numbers?)\b/gi, ' ')
      .replace(/\b(up|give|gave|move|moved|add|added|plus)\s*(?=[\d.])/gi, ' > +')
      .replace(/\b(down|take|took|minus)\s*(?=[\d.])/gi, ' > -');
    const parts = s.split(/\s*(?:=|>|,|;|\bto\b|\bthen\b)\s*/i);
    const pairs = [];
    const re = new RegExp('^(-?[\\d.]+(?:/[\\d.]+)?)\\s*' + opRe + '\\s*(-?[\\d.]+(?:/[\\d.]+)?)$', 'i');
    parts.forEach(p => {
      p = p.trim(); if (!p) return;
      const m = p.match(re);
      if (m) { const a = parseVal(m[1]), b = parseVal(m[2]); if (a && b) pairs.push([a, b]); return; }
      const sh = p.match(/^([+-])\s*([\d.]+(?:\/[\d.]+)?)$/);
      if (sh && pairs.length && shorthand) { const n = parseVal(sh[2]); if (n) pairs.push(shorthand(pairs[pairs.length - 1], (sh[1] === '-' ? -1 : 1) * n.v)); }
    });
    return { pairs };
  }
  const mk = v => ({ v: round(v), label: fmt(v) });

  /* ---------- Slide (constant difference) ----------  62 - 49 = 63 - 50   ·   62 - 49 > +1 */
  function slide(input, labels) {
    const r = parseChain(input, '-', (p, n) => [mk(p[0].v + n), mk(p[1].v + n)]);
    if (r.empty) return { empty: true };
    if (r.pairs.length > 10) return { error: 'Up to 10 steps at a time' };
    const P = r.pairs;
    if (!P.length) return { error: 'Type it like 62 - 49 = 63 - 50, or 62 - 49 > +1' };
    const vals = P.flat().map(p => p.v);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const span = Math.max(hi - lo, 1), pad = span * 0.08;
    lo -= pad; hi += pad;
    const longest = Math.max(...P.map(([a, b]) => (a.label + b.label).length + 3));
    const xl = Math.max(170, 46 + longest * 14), xr = W - 40;
    const X = v => xl + ((v - lo) / (hi - lo)) * (xr - xl);
    const gapY = 160, top = 64;
    let body = '';
    P.forEach(([a, b], i) => {
      const y = top + i * gapY;
      body += text(20, y + 8, `${minus(a.label)} − ${minus(b.label)}`, { anchor: 'start', size: 24, weight: 700, fill: C.soft });
      body += `<line x1="${xl - 20}" y1="${y}" x2="${xr + 20}" y2="${y}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`;
      const x1 = X(Math.min(a.v, b.v)), x2 = X(Math.max(a.v, b.v));
      body += `<rect x="${x1}" y="${y - 7}" width="${x2 - x1}" height="14" fill="${C.gap}" opacity=".18"/>`;
      body += `<path d="M${x1} ${y - 18} L${x1} ${y - 26} L${x2} ${y - 26} L${x2} ${y - 18}" fill="none" stroke="${C.gap}" stroke-width="3"/>`;
      const l = editable('d' + i, labels, fmt(Math.abs(a.v - b.v)));
      body += text((x1 + x2) / 2, y - 34, l.text, { size: 24, weight: 700, fill: C.gap, edit: 'd' + i, custom: l.custom });
      [a, b].forEach(p => {
        const x = X(p.v);
        body += `<line x1="${x}" y1="${y - 11}" x2="${x}" y2="${y + 11}" stroke="${C.ink}" stroke-width="3"/>`;
        body += text(x, y + 36, minus(p.label), { size: 22, weight: 700 });
      });
      if (i > 0) {
        const [pa, pb] = P[i - 1], py = top + (i - 1) * gapY;
        [[pa, a, 'sa'], [pb, b, 'sb']].forEach(([from, to, k]) => {
          const fx = X(from.v), tx = X(to.v), d = round(to.v - from.v);
          body += `<path d="M${fx} ${py + 46} L${tx} ${y - 52}" fill="none" stroke="${C.back}" stroke-width="2.5" stroke-dasharray="6 5" marker-end="url(#ah-back)"/>`;
          const lb = editable(k + i, labels, signed(d));
          body += text((fx + tx) / 2 + 12, (py + y) / 2 + 2, lb.text, { anchor: 'start', size: 20, weight: 700, fill: C.back, edit: k + i, custom: lb.custom });
        });
      }
    });
    return { svg: svg(top + (P.length - 1) * gapY + 56, body) };
  }

  /* ---------- Give & take ----------  49 + 26 = 50 + 25   ·   49 + 26 > +1 */
  function givetake(input, labels) {
    const r = parseChain(input, '\\+', (p, n) => [mk(p[0].v + n), mk(p[1].v - n)]);
    if (r.empty) return { empty: true };
    if (r.pairs.length > 10) return { error: 'Up to 10 steps at a time' };
    const P = r.pairs;
    if (!P.length) return { error: 'Type it like 49 + 26 = 50 + 25, or 49 + 26 > +1' };
    if (P.some(([a, b]) => a.v < 0 || b.v < 0)) return { error: 'Give & take needs positive numbers' };
    const maxT = Math.max(...P.map(([a, b]) => a.v + b.v)) || 1;
    const x0 = 190, k = (W - x0 - 110) / maxT, barH = 54, gap = 76, top = 20;
    let body = '';
    P.forEach(([a, b], i) => {
      const y = top + i * (barH + gap);
      const wa = a.v * k, wb = b.v * k;
      body += text(20, y + barH / 2 + 8, `${a.label} + ${b.label}`, { anchor: 'start', size: 24, weight: 700, fill: C.soft });
      body += `<rect x="${x0}" y="${y}" width="${wa}" height="${barH}" fill="${C.fills[0]}" fill-opacity=".4" stroke="${C.ink}" stroke-width="2.5"/>`;
      body += `<rect x="${x0 + wa}" y="${y}" width="${wb}" height="${barH}" fill="${C.fills[1]}" fill-opacity=".4" stroke="${C.ink}" stroke-width="2.5"/>`;
      if (wa > 34) body += text(x0 + wa / 2, y + barH / 2 + 9, a.label, { size: 26, weight: 700 });
      if (wb > 34) body += text(x0 + wa + wb / 2, y + barH / 2 + 9, b.label, { size: 26, weight: 700 });
      body += text(x0 + wa + wb + 14, y + barH / 2 + 8, '= ' + fmt(a.v + b.v), { anchor: 'start', size: 24, weight: 700, fill: C.gap });
    });
    for (let i = 1; i < P.length; i++) {
      const [pa] = P[i - 1], [a] = P[i];
      const n = round(a.v - pa.v); if (!n) continue;
      const yPrev = top + (i - 1) * (barH + gap), y = top + i * (barH + gap);
      let sx = x0 + Math.min(pa.v, a.v) * k, sw = Math.abs(n) * k;
      if (sw < 12) { sx -= (12 - sw) / 2; sw = 12; }
      body += `<rect x="${sx}" y="${yPrev}" width="${sw}" height="${barH}" fill="url(#hatch)" stroke="${C.back}" stroke-width="3"/>`;
      body += `<rect x="${sx}" y="${y}" width="${sw}" height="${barH}" fill="${C.back}" fill-opacity=".55" stroke="${C.back}" stroke-width="3"/>`;
      const mx = sx + sw / 2;
      body += `<path d="M${mx} ${yPrev + barH + 4} C ${mx + 40} ${yPrev + barH + 30}, ${mx + 40} ${y - 30}, ${mx + 2} ${y - 6}" fill="none" stroke="${C.back}" stroke-width="2.5" marker-end="url(#ah-back)"/>`;
      const giver = n > 0 ? P[i - 1][1].label : P[i - 1][0].label, getter = n > 0 ? P[i - 1][0].label : P[i - 1][1].label;
      const l = editable('g' + i, labels, `${fmt(Math.abs(n))} moves from ${giver} to ${getter}`);
      const fits = mx + 50 + l.text.length * 11.5 < W - 6;
      body += text(fits ? mx + 50 : mx - 14, (yPrev + barH + y) / 2 + 8, l.text, { anchor: fits ? 'start' : 'end', size: 21, weight: 700, fill: C.back, edit: 'g' + i, custom: l.custom });
    }
    return { svg: svg(top + P.length * (barH + gap) - gap + 16, body) };
  }

  /* ---------- Doubling & halving ----------  16 x 25 = 8 x 50 = 4 x 100 */
  function halve(input, labels) {
    const r = parseChain(input, 'x', null);
    if (r.empty) return { empty: true };
    if (r.pairs.length > 10) return { error: 'Up to 10 steps at a time' };
    const P = r.pairs;
    if (!P.length) return { error: 'Type it like 16 x 25 = 8 x 50 = 4 x 100' };
    if (P.some(([a, b]) => a.v <= 0 || b.v <= 0)) return { error: 'Use positive numbers' };
    // the factor that grows from the first to the second step runs across
    let wi = P.length > 1 ? (P[1][0].v > P[0][0].v ? 0 : 1) : (P[0][0].v >= P[0][1].v ? 0 : 1);
    const rows = P.map(p => ({ w: p[wi], h: p[1 - wi] }));
    const maxW = Math.max(...rows.map(r => r.w.v)), sumH = rows.reduce((s, r) => s + r.h.v, 0);
    const gap = 80, top = 40, x0 = 120;
    const k = Math.min((W - x0 - 60) / maxW, Math.max(60, 560 - gap * rows.length) / sumH);
    let y = top, body = '';
    rows.forEach((r, i) => {
      const w = Math.max(30, r.w.v * k), h = Math.max(20, r.h.v * k);
      r.px = { y, w, h };
      body += text(x0 + w / 2, y - 10, r.w.label, { size: 22, weight: 700, fill: C.fwd });
      body += text(x0 - 12, y + h / 2 + 8, r.h.label, { size: 22, weight: 700, fill: C.fwd, anchor: 'end' });
      y += h + gap;
    });
    rows.forEach((r, i) => {
      const { y: ry, w, h } = r.px;
      const next = rows[i + 1], prev = rows[i - 1];
      // how this rectangle is cut (going down) and how it was rebuilt (coming from above)
      const cut = next ? next.w.v / r.w.v : 1, built = prev ? r.w.v / prev.w.v : 1;
      const nCut = Math.round(cut >= 1 ? cut : 1 / cut), nBuilt = Math.round(built >= 1 ? built : 1 / built);
      const okCut = next && nCut >= 2 && Math.abs((cut >= 1 ? cut : 1 / cut) - nCut) < 1e-9 && nCut <= 12;
      const okBuilt = prev && nBuilt >= 2 && Math.abs((built >= 1 ? built : 1 / built) - nBuilt) < 1e-9 && nBuilt <= 12;
      body += `<rect x="${x0}" y="${ry}" width="${w}" height="${h}" fill="${C.fills[0]}" fill-opacity=".28" stroke="${C.ink}" stroke-width="2.5"/>`;
      if (okBuilt) {
        // pieces now side by side (or stacked) — tint the moved ones
        for (let j = 1; j < nBuilt; j++) {
          if (built >= 1) body += `<rect x="${x0 + (w * j) / nBuilt}" y="${ry}" width="${w / nBuilt}" height="${h}" fill="${C.fills[1]}" fill-opacity=".45" stroke="${C.back}" stroke-width="2" stroke-dasharray="6 4"/>`;
          else body += `<rect x="${x0}" y="${ry + (h * j) / nBuilt}" width="${w}" height="${h / nBuilt}" fill="${C.fills[1]}" fill-opacity=".45" stroke="${C.back}" stroke-width="2" stroke-dasharray="6 4"/>`;
        }
      }
      if (okCut) {
        for (let j = 1; j < nCut; j++) {
          if (cut >= 1) body += `<line x1="${x0 - 6}" y1="${ry + (h * j) / nCut}" x2="${x0 + w + 6}" y2="${ry + (h * j) / nCut}" stroke="${C.back}" stroke-width="3" stroke-dasharray="8 5"/>`;
          else body += `<line x1="${x0 + (w * j) / nCut}" y1="${ry - 6}" x2="${x0 + (w * j) / nCut}" y2="${ry + h + 6}" stroke="${C.back}" stroke-width="3" stroke-dasharray="8 5"/>`;
        }
      }
      if (next) {
        const f = cut >= 1 ? cut : 1 / cut, fl = fmt(f);
        const grow = cut >= 1 ? r.w.label : r.h.label, shrink = cut >= 1 ? r.h.label : r.w.label;
        const def = f === 2 ? `halve ${shrink}, double ${grow}` : `÷${fl} ${shrink}, ×${fl} ${grow}`;
        const l = editable('h' + i, labels, def);
        const ly = ry + h + 28;
        body += `<path d="M${x0 + 20} ${ry + h + 10} L${x0 + 20} ${ry + h + gap - 14}" stroke="${C.back}" stroke-width="2.5" marker-end="url(#ah-back)"/>`;
        body += text(x0 + 36, ly + 2, l.text, { anchor: 'start', size: 20, weight: 700, fill: C.back, edit: 'h' + i, custom: l.custom });
      }
    });
    return { svg: svg(y - gap + 18, body) };
  }

  /* ---------- Standard algorithm (column method) ----------
     38 + 9   ·   2.5 + 1.9   ·   100 - 76   ·   38 x 7   ·   24 x 13   ·   38 + 9 = 48 (show a student's answer) */
  // several problems, separated by ", ", sit side by side like Calculate, up to 8 (1,000 is still one thousand).
  // Each is drawn on its own, then scaled to share the width; its answer toggles as ans, ans1, ans2...
  function column(input, labels, model) {
    const s = String(input || '').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').trim();
    if (!s) return { empty: true };
    const probs = s.split(',').map(t => t.trim()).filter(Boolean);
    if (probs.length <= 1) return columnOne(probs[0] || '', labels, model);
    if (probs.length > 8) return { error: 'Up to 8 problems at a time' };
    const hidden = new Set((model && model.hidden) || []);
    const key = i => (i ? 'ans' + i : 'ans');
    const res = probs.map((p, i) => columnOne(p, labels, { hidden: hidden.has(key(i)) ? ['ans'] : [] }));
    // the last one is still being typed (38 +): keep showing the others instead of an error
    if (res[res.length - 1].error && !/\d\s*[-+x*×−]\s*\d/i.test(probs[probs.length - 1])) res.pop();
    const bad = res.findIndex(r => r.error);
    if (bad >= 0) return { error: `Problem ${bad + 1}: ` + res[bad].error };
    if (res.length === 1) return columnOne(probs[0], labels, model);
    res.forEach((r, i) => { r.w = r.x1 - r.x0; r.body = r.body.replace(/data-cell="ans"/g, `data-cell="${key(i)}"`); });
    // up to 4 side by side; 5 to 8 go in two rows, all at one shared size
    const perRow = res.length <= 4 ? res.length : Math.ceil(res.length / 2);
    const rows = [];
    for (let i = 0; i < res.length; i += perRow) rows.push(res.slice(i, i + perRow));
    const gap = 60;
    const rowW = row => row.reduce((a, r) => a + r.w, 0) + gap * (row.length - 1);
    const k = Math.min(1, (W - 40) / Math.max(...rows.map(rowW)));
    let body = '', top = 0;
    rows.forEach((row, ri) => {
      const h = Math.max(...row.map(r => r.h));
      if (ri) body += `<line x1="20" y1="${top + 10}" x2="${W - 20}" y2="${top + 10}" stroke="#d5dae3" stroke-width="2"/>`, (top += 20);
      let x = (W - rowW(row) * k) / 2;
      row.forEach((r, j) => {
        if (j) body += `<line x1="${x - (gap * k) / 2}" y1="${top + 20}" x2="${x - (gap * k) / 2}" y2="${top + h * k - 10}" stroke="#d5dae3" stroke-width="2"/>`;
        body += `<g transform="translate(${x - r.x0 * k} ${top}) scale(${k})">${r.body}</g>`;
        x += (r.w + gap) * k;
      });
      top += h * k;
    });
    return { svg: svg(top, body) };
  }

  function columnOne(input, labels, model) {
    let s = norm(input).replace(/\*/g, 'x').trim();
    if (!s) return { empty: true };
    let typed = null;
    const eq = s.split('=').map(t => t.trim());
    if (eq.length > 1) { s = eq[0]; if (/^-?[\d.]+$/.test(eq[eq.length - 1])) typed = eq[eq.length - 1]; }
    s = s.replace(/\s+/g, '');
    let op, parts;
    if (/x/i.test(s)) { op = 'x'; parts = s.split(/x/i); }
    else if (/\d\+/.test(s)) { op = '+'; parts = s.split('+'); }
    else if (/\d-/.test(s)) { op = '-'; parts = s.split(/(?<=\d)-/); }
    else return { error: 'Type a problem like 38 + 9, 100 - 76, or 38 x 7' };
    if (parts.some(p => !/^\d*\.?\d+$/.test(p))) return { error: 'Use whole numbers or decimals, like 38 + 9 or 2.5 + 1.9' };
    if ((op === '-' || op === 'x') && parts.length !== 2) return { error: op === '-' ? 'Subtract one number from another, like 100 - 76' : 'Multiply two numbers, like 38 x 7' };
    if (parts.length > 12) return { error: 'Up to 12 numbers at a time' };
    const decOf = p => (p.split('.')[1] || '').length;
    const hidden = new Set((model && model.hidden) || []);
    const cw = 46, fs = 42, small = 22, dw = 14;
    const ink = C.ink, carryC = C.back, soft = '#9aa3b2';

    // shared drawing: rows of digit strings right-aligned on a grid (with an optional decimal point)
    let body = '', x0 = 0, x1 = W;
    const draw = (rows, d, extra) => {
      // rows: [{ digits: [{ch, gray, cross}], prefix, y, dot }]; column k counts from the right
      const width = Math.max(...rows.map(r => r.digits.length));
      const xRight = W / 2 + ((width * cw + (d ? dw : 0)) / 2) + 30;
      const colX = k => xRight - k * cw - (d && k >= d ? dw : 0) - cw / 2;
      // how far the drawing reaches left (the + or × sign) and right, for placing several side by side
      x0 = colX(width - 1) - cw * 1.6 - 20; x1 = xRight + 16;
      rows.forEach(r => {
        const n = r.digits.length;
        r.digits.forEach((g, i) => {
          const k = n - 1 - i, x = colX(k);
          body += `<text x="${x}" y="${r.y}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${g.gray ? soft : r.color || ink}"${r.cls ? ` class="${r.cls}" data-cell="ans"` : ''}>${esc(g.ch)}</text>`;
          if (g.cross) body += `<line x1="${x - 14}" y1="${r.y + 2}" x2="${x + 14}" y2="${r.y - 30}" stroke="${carryC}" stroke-width="3"/>`;
          if (g.above != null) body += `<text x="${x}" y="${r.y - 40}" text-anchor="middle" font-size="${small + 4}" font-weight="700" fill="${carryC}">${esc(g.above)}</text>`;
        });
        if (r.dot && d) body += `<text x="${xRight - d * cw - dw / 2}" y="${r.y}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${r.color || ink}">.</text>`;
        if (r.prefix) body += `<text x="${colX(width - 1) - cw - 6}" y="${r.y}" text-anchor="middle" font-size="${fs}" font-weight="400" fill="${C.soft}">${esc(r.prefix)}</text>`;
      });
      (extra || []).forEach(e => {
        if (e.line) body += `<line x1="${colX(width - 1) - cw * 1.6}" y1="${e.line}" x2="${xRight + 6}" y2="${e.line}" stroke="${ink}" stroke-width="3"/>`;
        if (e.carry) e.carry.forEach(([k, v]) => (body += `<text x="${colX(k)}" y="${e.y}" text-anchor="middle" font-size="${small}" font-weight="700" fill="${carryC}">${esc(v)}</text>`));
      });
    };
    const digitsOf = (str, len, d, padTo) => {
      // str is the scaled integer as text; show leading zeros only to reach one digit before the point
      let t = str.padStart(d + 1, '0');
      const own = padTo;
      return t.split('').map((ch, i) => ({ ch, gray: i >= t.length - d + own }));
    };
    const answerRow = (str, d, y, correct) => {
      const shown = typed != null ? typed.replace('.', '') : str;
      const td = typed != null ? decOf(typed) : d;
      if (hidden.has('ans')) return { digits: [{ ch: '?' }], y, cls: 'cell-toggle', color: C.fwd };
      let t = (typed != null ? shown.replace(/^0+(?=\d)/, '') : shown);
      t = t.padStart(td + 1, '0');
      // re-scale a typed answer to the grid's decimals
      if (td < d) t = t + '0'.repeat(d - td);
      return { digits: t.split('').map((ch, i) => ({ ch, gray: typed != null && td < d && i >= t.length - (d - td) })), y, dot: true, cls: 'cell-toggle', color: C.fwd };
    };

    if (op === '+' || op === '-') {
      const d = Math.max(...parts.map(decOf));
      const nums = parts.map(p => BigInt(Math.round(parseFloat(p) * 10 ** d)));
      if (op === '-' && nums[0] < nums[1]) return { error: 'Put the larger number first, like 100 - 76' };
      const strs = nums.map(n => n.toString());
      const res = op === '+' ? nums.reduce((a, b) => a + b, 0n) : nums[0] - nums[1];
      const L = Math.max(...strs.map(x => Math.max(x.length, d + 1)), res.toString().length);
      const y0 = 70, rowH = 62;
      const rows = strs.map((str, i) => ({ digits: digitsOf(str, L, d, decOf(parts[i])), y: y0 + i * rowH, dot: true, prefix: i === strs.length - 1 ? (op === '+' ? '+' : '−') : '' }));
      const extra = [];
      if (op === '+') {
        // carries above the top row
        const cols = strs.map(x => x.split('').reverse().map(Number));
        let carry = 0; const marks = [];
        for (let k = 0; k < L; k++) {
          const sum = cols.reduce((a, c) => a + (c[k] || 0), 0) + carry;
          carry = Math.floor(sum / 10);
          if (carry && k + 1 < L + 1) marks.push([k + 1, String(carry)]);
        }
        extra.push({ y: y0 - 42, carry: marks.filter(([k]) => k < Math.max(L, res.toString().length)) });
      } else {
        // regrouping: cross out digits and write the new values above
        const top = strs[0].padStart(L, '0').split('').reverse().map(Number), bot = strs[1].split('').reverse().map(Number);
        const t = top.slice(), changed = new Set();
        for (let k = 0; k < L; k++) {
          if (t[k] < (bot[k] || 0)) {
            let j = k + 1; while (j < L && t[j] === 0) j++;
            if (j >= L) break;
            t[j] -= 1; changed.add(j);
            for (let m = j - 1; m > k; m--) { t[m] = 9; changed.add(m); }
            t[k] += 10; changed.add(k);
          }
        }
        const r0 = rows[0], n0 = r0.digits.length;
        r0.digits.forEach((g, i) => { const k = n0 - 1 - i; if (changed.has(k)) { g.cross = true; g.above = String(t[k]); } });
      }
      const lineY = y0 + (strs.length - 1) * rowH + 22;
      extra.push({ line: lineY });
      rows.push(answerRow(res.toString(), d, lineY + 56));
      draw(rows, d, extra);
      return { svg: svg(lineY + 80, body), body, x0, x1, h: lineY + 80 };
    }

    // multiplication: partial products under the line, then their sum
    const [a, b] = parts;
    const da = decOf(a), db = decOf(b), dTot = da + db;
    const A = BigInt(a.replace('.', '')), B = BigInt(b.replace('.', ''));
    const bDigits = B.toString().split('').reverse().map(Number);
    if (A.toString().length + B.toString().length > 12) return { error: 'Those numbers are too long to show neatly' };
    const y0 = 70, rowH = 58;
    const rows = [
      { digits: a.split('').map(ch => ({ ch })), y: y0 },
      { digits: b.split('').map(ch => ({ ch })), y: y0 + rowH, prefix: '×' },
    ];
    const extra = [];
    if (bDigits.length === 1 && !dTot) {
      let carry = 0; const marks = []; const ad = A.toString().split('').reverse().map(Number);
      ad.forEach((dg, k) => { const p = dg * bDigits[0] + carry; carry = Math.floor(p / 10); if (carry && k + 1 < ad.length) marks.push([k + 1, String(carry)]); });
      extra.push({ y: y0 - 42, carry: marks });
    }
    let y = y0 + rowH + 22; extra.push({ line: y });
    const prod = A * B;
    if (bDigits.length > 1) {
      bDigits.forEach((dg, r) => {
        const pp = (A * BigInt(dg)).toString();
        y += 56;
        rows.push({ digits: [...pp.split('').map(ch => ({ ch })), ...Array(r).fill(0).map(() => ({ ch: '0', gray: true }))], y, prefix: r === bDigits.length - 1 ? '+' : '' });
      });
      y += 22; extra.push({ line: y });
    }
    // answer: whole-number product with the decimal point put back
    let ansStr = prod.toString();
    if (dTot) { ansStr = ansStr.padStart(dTot + 1, '0'); ansStr = ansStr.slice(0, -dTot) + '.' + ansStr.slice(-dTot); }
    if (typed != null) ansStr = typed;
    rows.push(hidden.has('ans')
      ? { digits: [{ ch: '?' }], y: y + 56, cls: 'cell-toggle', color: C.fwd }
      : { digits: ansStr.split('').map(ch => ({ ch })), y: y + 56, cls: 'cell-toggle', color: C.fwd });
    draw(rows, 0, extra);
    return { svg: svg(y + 80, body), body, x0, x1, h: y + 80 };
  }

  /* ---------- Integer tiles ----------  3 + -5  ·  -2 - 4  ·  3 - -2  ·  3 x -2  ·  -3 x 2 */
  /* ---------- Counting tiles (whole numbers, no signs) ----------
     12 · 7 + 5 (each part its own colour, in rows of 10) · 12 - 5 (5 crossed out) · 7 + 5 - 3
     3 x 4 (3 groups of 4) · 2 x 3 x 4 (2 big groups, each 3 groups of 4) · 3 x 4 + 2
     12 / 3 (groups of 3, any left over sit outside) · 24 / 2 / 3 (groups of 2, gathered in threes)   */
  const TILE_MAX = 200, GROUP_MAX = 20;
  // lay blocks { w, h, draw(x, y) } in rows no wider than maxW, each row centred
  function flow(items, maxW, gap) {
    const rows = []; let cur = [], cw = 0;
    items.forEach(it => {
      if (cur.length && cw + gap + it.w > maxW) { rows.push(cur); cur = []; cw = 0; }
      cw += (cur.length ? gap : 0) + it.w; cur.push(it);
    });
    if (cur.length) rows.push(cur);
    const rw = r => r.reduce((a, it) => a + it.w, 0) + gap * (r.length - 1);
    const w = Math.max(0, ...rows.map(rw));
    const h = rows.reduce((a, r) => a + Math.max(...r.map(it => it.h)), 0) + gap * Math.max(0, rows.length - 1);
    return {
      w, h, draw(x, y) {
        let out = '', yy = y;
        rows.forEach(r => {
          let xx = x + (w - rw(r)) / 2;
          r.forEach(it => { out += it.draw(xx, yy); xx += it.w + gap; });
          yy += Math.max(...r.map(it => it.h)) + gap;
        });
        return out;
      },
    };
  }
  // n tiles in rows of up to 10 (12 sits as 2 rows of 6); boxed draws the dashed group outline
  function tileBlock(tiles, T, G, tileFn, boxed) {
    const n = tiles.length, cols = n <= 10 ? Math.max(n, 1) : Math.ceil(n / Math.ceil(n / 10)), rowsN = Math.max(1, Math.ceil(n / cols));
    const pad = boxed ? 10 : 0;
    return {
      w: cols * (T + G) - G + 2 * pad, h: rowsN * (T + G) - G + 2 * pad,
      draw(x, y) {
        let out = boxed ? `<rect x="${x}" y="${y}" width="${this.w}" height="${this.h}" rx="12" fill="none" stroke="${C.fwd}" stroke-width="2.5" stroke-dasharray="7 5"/>` : '';
        tiles.forEach((t, i) => (out += tileFn(x + pad + (i % cols) * (T + G), y + pad + Math.floor(i / cols) * (T + G), t)));
        return out;
      },
    };
  }
  // outer big groups, each holding `inner` dashed groups; tiles is a flat list in group order
  function groupBlocks(tiles, outer, inner, size, T, G, tileFn) {
    const blocks = [];
    for (let o = 0; o < outer; o++) {
      const gs = [];
      for (let g = 0; g < inner; g++) { const k = (o * inner + g) * size; gs.push(tileBlock(tiles.slice(k, k + size), T, G, tileFn, true)); }
      if (outer === 1) { blocks.push(...gs); continue; }
      const f = flow(gs, W - 80, 10);
      blocks.push({ w: f.w + 24, h: f.h + 24, draw: (x, y) => `<rect x="${x}" y="${y}" width="${f.w + 24}" height="${f.h + 24}" rx="16" fill="none" stroke="${C.soft}" stroke-width="2.5"/>` + f.draw(x + 12, y + 12) });
    }
    return blocks;
  }
  function countTiles(s) {
    const terms = s.split(/(?=[+\-])/), first = terms[0];
    if (terms.slice(1).some(t => /[x\/]/i.test(t))) return { error: 'Put the x or ÷ part first, like 3 x 4 + 2' };
    let outer = 1, inner = 0, size = 0, left = 0, m;
    const tiles = []; // { fill, crossed }
    if (/[x\/]/i.test(first)) {
      const f = first.split(/[x\/]/i).map(Number), div = first.includes('/');
      if (div && /x/i.test(first)) return { error: 'Use x or ÷, not both, like 24 / 2 / 3' };
      if (div) {
        if (f.slice(1).some(d => !d)) return { error: 'You cannot divide by zero' };
        if (f.length > 3) return { error: 'Divide up to two times, like 24 / 2 / 3' };
        size = f[1];
        if (f.length === 2) { inner = Math.floor(f[0] / size); left = f[0] % size; }
        else { if (f[0] % (f[1] * f[2])) return { error: `${f[0]} / ${f[1]} / ${f[2]} does not share out evenly. Try numbers that do.` }; inner = f[2]; outer = f[0] / (f[1] * f[2]); }
      } else {
        size = f[f.length - 1]; inner = f[f.length - 2]; outer = f.slice(0, -2).reduce((a, b) => a * b, 1);
      }
      if (size > GROUP_MAX) return { error: `Keep each group to ${GROUP_MAX} tiles or less` };
      if (outer * inner * size + left > TILE_MAX) return { error: `Too many tiles to show (keep it to ${TILE_MAX} or less). Try base ten blocks.` };
      for (let i = 0; i < outer * inner * size; i++) tiles.push({ fill: C.fills[0] });
      for (let i = 0; i < left; i++) tiles.push({ fill: '#c9ced8' });
    } else {
      if (+first > TILE_MAX) return { error: `Too many tiles to show (keep it to ${TILE_MAX} or less). Try base ten blocks.` };
      for (let i = 0; i < +first; i++) tiles.push({ fill: C.fills[0] });
    }
    let part = 0;
    for (const t of terms.slice(1)) {
      const n = +t.slice(1);
      if (tiles.length + (t[0] === '+' ? n : 0) > TILE_MAX) return { error: `Too many tiles to show (keep it to ${TILE_MAX} or less). Try base ten blocks.` };
      if (t[0] === '+') { part++; for (let i = 0; i < n; i++) tiles.push({ fill: C.fills[part % C.fills.length] }); }
      else {
        // take away the last tiles still standing; too many means integer tiles take over
        const live = tiles.filter(x => !x.crossed);
        if (n > live.length) return null;
        live.slice(live.length - n).forEach(x => (x.crossed = true));
      }
    }
    const tile = (x, y, t, T) => `<rect x="${x}" y="${y}" width="${T}" height="${T}" rx="${T / 6}" fill="${t.fill}" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>`
      + (t.crossed ? `<path d="M${x + 5} ${y + 5} L${x + T - 5} ${y + T - 5} M${x + T - 5} ${y + 5} L${x + 5} ${y + T - 5}" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>` : '');
    let body = '', H;
    if (size) {
      const T = Math.min(size, 10) > 6 || tiles.length > 100 ? 28 : 38, G = 6, fn = (x, y, t) => tile(x, y, t, T);
      const nG = outer * inner * size, blocks = groupBlocks(tiles.slice(0, nG), outer, inner, size, T, G, fn);
      if (tiles.length > nG) blocks.push(tileBlock(tiles.slice(nG), T, G, fn, false));
      const f = flow(blocks, W - 40, 16);
      body = f.draw((W - f.w) / 2, 20); H = 20 + f.h + 16;
    } else {
      // rows of 10 with a space after 5, like a ten frame; past 100, two ten frames side by side
      const wide = tiles.length > 100, per = wide ? 20 : 10, T = wide ? 34 : 40, G = 6, MID = wide ? 10 : 14, BIG = 26;
      const off = c => (c >= 5 ? MID : 0) + (c >= 10 ? BIG : 0) + (c >= 15 ? MID : 0);
      const rowW = per * (T + G) - G + off(per - 1), x0 = (W - rowW) / 2;
      tiles.forEach((t, i) => { const r = Math.floor(i / per), c = i % per; body += tile(x0 + c * (T + G) + off(c), 20 + r * (T + G), t, T); });
      H = 20 + Math.max(1, Math.ceil(tiles.length / per)) * (T + G) + 4;
    }
    return { svg: svg(H + 6, body) };
  }

  function tiles(input, labels) {
    let s = norm(input).replace(/\*/g, 'x').replace(/[()\s]/g, '');
    if (!s) return { empty: true };
    s = s.split('=')[0];
    // whole numbers with no signs are counting tiles; any sign (-3, +5) means integer tiles
    if (/^\d+([+\-x\/]\d+)*$/i.test(s)) { const ct = countTiles(s); if (ct) return ct; }
    const m = s.match(/^([+-]?\d+)((?:[+\-x][+-]?\d+)*)$/i);
    if (!m) return { error: 'Type it like 3 + -5, -2 - 4, or 3 x -2' };
    const a = +m[1], steps = [...m[2].matchAll(/([+\-x])([+-]?\d+)/gi)].map(x => ({ op: x[1].toLowerCase(), n: +x[2] }));
    const mult = steps.some(t => t.op === 'x');
    if (mult && steps.some(t => t.op !== 'x')) return { error: 'Use x on its own, like 2 x 3 x -2, or + and − together, like 3 + -5 - 2' };
    const POS = '#f5c84c', NEG = '#e5534b';
    const tooMany = { error: `Too many tiles to show (keep it to ${TILE_MAX} or less). Try the number line.` };
    // each tile: { sign: 1|-1, added: bool, crossed: bool }
    let pos = [], neg = [], caption = '', groups = null;
    const make = (n, sign, added) => Array.from({ length: n }, () => ({ sign, added, crossed: false }));
    const put = (v, added) => { if (v > 0) pos.push(...make(v, 1, added)); else if (v < 0) neg.push(...make(-v, -1, added)); };
    const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    let pairs = 0;
    if (mult) {
      const f = [a, ...steps.map(t => t.n)], b = f[f.length - 1], lead = f.slice(0, -1);
      if (Math.abs(b) > GROUP_MAX) return { error: `Keep each group to ${GROUP_MAX} tiles or less` };
      if (Math.abs(lead.reduce((x, y) => x * y, 1) * b) > TILE_MAX) return tooMany;
      if (lead.every(v => v >= 0)) {
        const inner = lead[lead.length - 1], outer = lead.slice(0, -1).reduce((x, y) => x * y, 1);
        groups = { outer, inner, size: Math.abs(b), sign: b >= 0 ? 1 : -1 };
        caption = (lead.length > 1 ? `${pl(outer, 'group')} of ` : '') + `${pl(inner, 'group')} of ${b}`;
      } else {
        // a negative count of groups: take away groups, starting from zero pairs
        const ga = Math.abs(lead.reduce((x, y) => x * y, 1)), n = ga * Math.abs(b), sgn = b >= 0 ? 1 : -1;
        put(n * sgn, true); put(-n * sgn, true);
        (sgn > 0 ? pos : neg).forEach(t => (t.crossed = true));
        caption = `added ${pl(n, 'zero pair')}, then took away ${pl(ga, 'group')} of ${b}`;
      }
    } else {
      put(a);
      const said = [];
      if (!steps.length) said.push(a === 0 ? 'zero' : `${pl(Math.abs(a), a > 0 ? 'positive tile' : 'negative tile')}`);
      for (const { op, n } of steps) {
        if (pos.length + neg.length + 2 * Math.abs(n) > TILE_MAX) return tooMany;
        if (op === '+') { put(n); continue; }
        // take away: add zero pairs first if there are not enough of that kind still standing
        const want = n > 0 ? pos : neg, other = n > 0 ? neg : pos, need = Math.abs(n);
        const live = want.filter(t => !t.crossed), add = Math.max(0, need - live.length);
        if (add) { const w = make(add, n > 0 ? 1 : -1, true); want.push(...w); live.push(...w); other.push(...make(add, n > 0 ? -1 : 1, true)); }
        live.slice(live.length - need).forEach(t => (t.crossed = true));
        said.push((add ? `added ${pl(add, 'zero pair')}, then ` : '') + (need ? `took away ${need} ${n > 0 ? 'positive' : 'negative'}${need === 1 ? '' : 's'}` : 'took away nothing'));
      }
      if (!steps.some(t => t.op === '-')) { pairs = Math.min(pos.length, neg.length); if (steps.length) said.push(pairs ? pl(pairs, 'zero pair') : 'no zero pairs'); }
      caption = said.join(', then ');
    }
    if (pos.length + neg.length > TILE_MAX) return tooMany;
    const tile = (x, y, t, T) => {
      const fill = t.sign > 0 ? POS : NEG;
      let out = `<rect x="${x}" y="${y}" width="${T}" height="${T}" rx="7" fill="${fill}" stroke="${t.added ? C.ink : 'rgba(0,0,0,.25)'}" stroke-width="${t.added ? 2.5 : 1.5}"${t.added ? ' stroke-dasharray="5 4"' : ''}/>`;
      out += `<text x="${x + T / 2}" y="${y + T / 2 + T * 0.22}" text-anchor="middle" font-size="${Math.round(T * 0.66)}" font-weight="700" fill="${t.sign > 0 ? C.ink : '#fff'}">${t.sign > 0 ? '+' : '−'}</text>`;
      if (t.crossed) out += `<path d="M${x + 4} ${y + 4} L${x + T - 4} ${y + T - 4} M${x + T - 4} ${y + 4} L${x + 4} ${y + T - 4}" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>`;
      return out;
    };
    let body = '', H;
    if (groups) {
      const n = groups.outer * groups.inner * groups.size, T = Math.min(groups.size, 10) > 6 || n > 100 ? 28 : 38, G = 6;
      const f = flow(groupBlocks(make(n, groups.sign), groups.outer, groups.inner, groups.size, T, G, (x, y, t) => tile(x, y, t, T)), W - 40, 16);
      body = f.draw((W - f.w) / 2, 24); H = 24 + f.h + 16;
    } else {
      // positives on top, negatives below, up to 20 across; zero pairs line up in the same column
      const cols = Math.min(20, Math.max(pos.length, neg.length, 1));
      const T = Math.max(26, Math.min(42, Math.floor((W - 80) / cols) - 9)), G = T < 30 ? 5 : 9;
      const width = cols * (T + G) - G, x0 = (W - width) / 2 + 20;
      const bands = Math.max(1, Math.ceil(Math.max(pos.length, neg.length) / cols));
      let y = 30;
      for (let r = 0; r < bands; r++) {
        const P = pos.slice(r * cols, (r + 1) * cols), N = neg.slice(r * cols, (r + 1) * cols), y2 = y + T + 18;
        const pr = Math.max(0, Math.min(pairs - r * cols, cols));
        for (let i = 0; i < pr; i++) body += `<rect x="${x0 + i * (T + G) - 4}" y="${y - 6}" width="${T + 8}" height="${2 * T + 30}" rx="12" fill="none" stroke="${C.gap}" stroke-width="3" stroke-dasharray="6 4"/>`;
        P.forEach((t, i) => (body += tile(x0 + i * (T + G), y, t, T)));
        N.forEach((t, i) => (body += tile(x0 + i * (T + G), y2, t, T)));
        if (P.length) body += text(x0 - 18, y + T / 2 + 8, '+', { size: 26, weight: 700, fill: C.soft, anchor: 'end' });
        if (N.length) body += text(x0 - 18, y2 + T / 2 + 8, '−', { size: 26, weight: 700, fill: C.soft, anchor: 'end' });
        H = (neg.length ? y2 : y) + T + 14;
        y = y2 + T + 30;
      }
    }
    const l = editable('cap', labels, caption);
    body += text(W / 2, H + 26, l.text, { size: 22, weight: 700, fill: C.soft, edit: 'cap', custom: l.custom });
    return { svg: svg(H + 40, body) };
  }

  /* ---------- Split by place value (tens first) ----------  36 + 47  ·  368 + 457  ·  25 + 36 + 14 */
  function split(input, labels, model) {
    let s = norm(input).trim();
    if (!s) return { empty: true };
    s = s.split('=')[0].replace(/\s+/g, '');
    const NUM = /^(\d{1,6}(\.\d{1,3})?|\.\d{1,3})$/;
    // subtraction: two numbers, the first one bigger (82 - 37 splits 82 into 70 + 12 so each place can be taken away)
    const sub = /^[^+]+-[^+]+$/.test(s);
    const nums = sub ? s.split('-') : s.split('+');
    if (sub && (nums.length !== 2 || nums.some(n => !NUM.test(n)))) return { error: 'Type two numbers to subtract, like 82 - 37 or 5.2 - 1.8' };
    if (sub && Number(nums[1]) > Number(nums[0])) return { error: 'Put the bigger number first, like 82 - 37' };
    if (nums.length < 2 || nums.some(n => !NUM.test(n))) return { error: 'Type numbers to add or subtract, like 36 + 47, 368 + 457, 82 - 37 or 2.7 + 0.5' };
    if (nums.length > 8) return { error: 'Up to 8 numbers at a time' };
    // work in whole units of the smallest place used, so decimals add exactly
    const dec = Math.max(0, ...nums.map(n => (n.split('.')[1] || '').length)), k = Math.pow(10, dec);
    const vals = nums.map(n => Math.round(Number(n) * k));
    const PLACES = [[100000, 'hundred thousands', '#b4532a'], [10000, 'ten thousands', '#0f766e'], [1000, 'thousands', '#8a5cd6'], [100, 'hundreds', C.gap], [10, 'tens', C.fwd], [1, 'ones', C.back],
      [0.1, 'tenths', '#b45309'], [0.01, 'hundredths', '#0369a1'], [0.001, 'thousandths', '#6d28d9']]
      .map(([p, name, col]) => [Math.round(p * k), name, col]).filter(([p]) => p >= 1);
    const show = x => fmt(x / k);
    const partsOf = v => PLACES.map(([p]) => Math.floor((v % (p * 10)) / p) * p);
    // each number's parts, biggest place first; for subtraction the first number is regrouped where a place is too small
    const partsList = vals.map(partsOf);
    const hidden = new Set((model && model.hidden) || []);
    // two ways to subtract when a place is too small: regroup first (70 + 12, the default), or take away place by place
    // and go under (80 − 30 = 50, 2 − 7 is 5 short, 50 − 5 = 45); a small switch in the corner flips between them
    const needs = sub && partsList[0].some((pv, j) => pv < partsList[1][j]);
    const short = needs && hidden.has('way');
    if (sub && !short) {
      const top = partsList[0].map((pv, j) => pv / PLACES[j][0]), bot = partsList[1].map((pv, j) => pv / PLACES[j][0]);
      for (let j = PLACES.length - 1; j > 0; j--) {
        if (top[j] >= bot[j]) continue;
        let i = j - 1; while (i > 0 && top[i] === 0) i--; // borrow from the next place up that has some
        top[i]--; for (let m = i + 1; m < j; m++) top[m] += 9; top[j] += 10;
      }
      partsList[0] = top.map((d, j) => d * PLACES[j][0]);
    }
    const used = PLACES.filter(([p], j) => partsList.some(pl => pl[j] > 0) || (p === k && vals.some(v => v >= p)));
    let body = '';
    // top: each number with branches down to its parts
    const colW = (W - 40) / nums.length, yTop = 44, yParts = 128;
    const joins = [], rowAt = {}; // each part box gets a line down to the place it is added in
    const numSize = nums.length > 6 ? 26 : nums.length > 4 ? 32 : 40;
    vals.forEach((v, i) => {
      const cx = 20 + colW * (i + 0.5);
      body += text(cx, yTop, show(v), { size: numSize, weight: 700 });
      if (i < vals.length - 1) body += text(20 + colW * (i + 1), yTop, sub ? '−' : '+', { size: numSize - 4, fill: C.soft });
      const parts = partsList[i].map((pv, k) => [pv, PLACES[k]]).filter(([pv, [p]]) => pv > 0 && used.some(u => u[0] === p));
      const n = parts.length;
      // boxes shrink to fit when there are many numbers
      const bw = Math.max(34, Math.min(80, (colW - 12) / n - 6)), fsz = Math.max(15, Math.min(26, bw / 3.1));
      const spread = Math.min(colW - bw - 6, n * (bw + 16));
      parts.forEach(([pv, [, , col]], k) => {
        const px = cx - spread / 2 + spread * (n === 1 ? 0.5 : k / (n - 1));
        body += `<line x1="${cx}" y1="${yTop + 10}" x2="${px}" y2="${yParts - 30}" stroke="${C.soft}" stroke-width="2.5"/>`;
        joins.push([px, yParts + 12, [...PLACES].find(pl => pl[2] === col)[0], col]);
        body += `<rect x="${px - bw / 2}" y="${yParts - 30}" width="${bw}" height="42" rx="9" fill="${col}" fill-opacity=".14" stroke="${col}" stroke-width="2.5"/>`;
        body += text(px, yParts, show(pv), { size: fsz, weight: 700, fill: col });
      });
    });
    // below: add each place, biggest first, then put it together
    // leave out zeros: "tens: 30 + 40 = 70", "hundreds: 300"; skip a place that is all zeros
    const items = used.map(([p, name, col]) => {
      const j = PLACES.findIndex(pl => pl[0] === p), key = 'p' + p;
      if (sub) {
        const [a, b] = [partsList[0][j], partsList[1][j]];
        if (!a && !b) return null;
        if (short && a < b) return { p, col, sum: a - b, key: 'q' + p, l: editable('q' + p, labels, `${name}: ${show(a)} − ${show(b)} is ${show(b - a)} short`) };
        return { p, col, sum: a - b, key, l: editable(key, labels, b ? `${name}: ${show(a)} − ${show(b)} = ${show(a - b)}` : `${name}: ${show(a)}`) };
      }
      const ps = partsList.map(pl => pl[j]).filter(x => x > 0);
      if (!ps.length) return null;
      const sum = ps.reduce((a, b) => a + b, 0);
      const l = editable(key, labels, ps.length === 1 ? `${name}: ${show(sum)}` : `${name}: ${ps.map(show).join(' + ')} = ${show(sum)}`);
      return { p, col, sum, key, l };
    }).filter(Boolean);
    const total = items.reduce((a, it) => a + it.sum, 0);
    const kept = sub && items.some(it => it.sum) ? items.filter(it => it.sum) : items; // 30 − 30 = 0 adds nothing to the total
    const totalText = kept.map((it, i) => it.sum < 0 ? ' − ' + show(-it.sum) : (i ? ' + ' : '') + show(it.sum)).join('') + ' = ' + (hidden.has('ans') ? '?' : show(total));
    if (needs) {
      const tip = 'Switch between regrouping first and going place by place (2 − 7 is 5 short)';
      body += text(W - 16, 22, '↻ other way', { size: 17, weight: 700, fill: C.soft, anchor: 'end' });
      body += `<rect class="cell-toggle" data-cell="way" x="${W - 130}" y="2" width="126" height="30" fill="transparent"><title>${tip}</title></rect>`;
    }
    // the sums sit side by side when they fit, like the branches above them; otherwise they stack
    const cellW = (W - 40) / Math.max(items.length, 1), fsz = 26;
    const parts2 = t => { const k = t.indexOf(': '); return k < 0 ? ['', t] : [t.slice(0, k), t.slice(k + 2)]; };
    const oneLine = items.every(it => it.l.text.length * fsz * 0.52 <= cellW - 12);
    // too wide for one line: the place name goes on top of its sum
    const across = items.length > 1 && (oneLine || items.every(it => parts2(it.l.text)[1].length * fsz * 0.52 <= cellW - 12));
    let lines = '', y;
    if (across) {
      y = yParts + 84;
      items.forEach((it, k) => {
        const cx = 20 + cellW * (k + 0.5);
        it.cx = cx;
        if (oneLine) body += text(cx, y, it.l.text, { size: fsz, weight: 700, fill: it.col, edit: it.key, custom: it.l.custom });
        else {
          const [nm, eq] = parts2(it.l.text);
          if (nm) body += text(cx, y - 14, nm, { size: 20, weight: 700, fill: it.col, edit: it.key, custom: it.l.custom });
          body += text(cx, y + (nm ? 16 : 0), eq, { size: fsz, weight: 700, fill: it.col, edit: it.key, custom: it.l.custom });
        }
        lines += `<line x1="${cx}" y1="${y + (oneLine ? 14 : 28)}" x2="${W / 2 + (k - (items.length - 1) / 2) * 44}" y2="${y + 56}" stroke="${it.col}" stroke-width="2.5" stroke-opacity=".6" stroke-linecap="round"/>`;
      });
      joins.forEach(([px, py, p, col]) => {
        const it = items.find(i => i.p === p); if (!it) return;
        lines += `<line x1="${px}" y1="${py}" x2="${it.cx}" y2="${y - (oneLine ? 28 : 40)}" stroke="${col}" stroke-width="2.5" stroke-opacity=".6" stroke-linecap="round"/>`;
      });
      y += 92;
      body = lines + body;
      body += `<rect class="cell-toggle" data-cell="ans" x="${W / 2 - 260}" y="${y - 36}" width="520" height="50" fill="transparent"/>`;
      body += text(W / 2, y, totalText, { size: 32, weight: 700 });
      return { svg: svg(y + 24, body) };
    }
    y = yParts + 62;
    items.forEach(it => {
      rowAt[it.p] = [y, it.l.text.length * (it.l.text.length > 48 ? 11 : 14)];
      body += text(W / 2, y, it.l.text, { size: it.l.text.length > 48 ? 22 : 28, weight: 700, fill: it.col, edit: it.key, custom: it.l.custom });
      y += 44;
    });
    // lines from each part down to the place it is added in (only when two sums stack: with more, a line would cross the words)
    if (items.length <= 2) joins.forEach(([px, py, p, col]) => {
      const r = rowAt[p]; if (!r) return;
      const hw = r[1] / 2 + 12, tx = W / 2 + (px < W / 2 ? -hw : hw); // end beside the sum's words, so no line runs through other rows
      lines += `<line x1="${px}" y1="${py}" x2="${tx}" y2="${r[0] - 9}" stroke="${col}" stroke-width="2.5" stroke-opacity=".6" stroke-linecap="round"/>`;
    });
    body = lines + body;
    body += `<line x1="${W / 2 - 220}" y1="${y - 26}" x2="${W / 2 + 220}" y2="${y - 26}" stroke="${C.line}" stroke-width="2"/>`;
    body += `<rect class="cell-toggle" data-cell="ans" x="${W / 2 - 260}" y="${y - 20}" width="520" height="50" fill="transparent"/>`;
    body += text(W / 2, y + 16, totalText, { size: 32, weight: 700 });
    return { svg: svg(y + 38, body) };
  }

  /* ---------- Calculate (order of operations) and Solve (equations) ----------
     Calculate:  100 x 0.75 x 1.13         one step per line, in BEDMAS order; the part done next is underlined
                 2 + 3 x 4 = 5 x 4 = 20     a student's own lines: a line that changes the value gets ≠
     Solve:      3x + 5 = 20                solved, with each move written under both sides
                 3x + 5 = 20 ; -5 ; /3      the student's moves (or their own lines: 3x + 5 = 20 ; 3x = 15)
                 -2x + 3 < 11               inequalities too (< > <= >= ≤ ≥): the sign turns round when both sides
                                            are multiplied or divided by a negative, and the answer is drawn on a number line  */
  function exprTokens(s, allowVar) {
    s = norm(s).replace(/²/g, '^2').replace(/³/g, '^3').replace(/[\[{]/g, '(').replace(/[\]}]/g, ')').replace(/\*\*/g, '^');
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const m = s.slice(i).match(/^(\$?\s*)(\d+\.?\d*|\.\d+)/); // $ marks money: $100 x 0.75 shows $75
      if (m) { out.push({ t: 'num', v: +m[2], money: !!m[1] }); i += m[0].length; continue; }
      if ('+-*/^()'.includes(c)) { out.push({ t: c }); i++; continue; }
      if (/[a-z]/i.test(c) && !/[a-z]/i.test(s[i + 1] || '')) {
        // x between two numbers is "times"; otherwise (in Solve) it is the unknown
        const prev = out[out.length - 1], rest = s.slice(i + 1).trimStart();
        if (c.toLowerCase() === 'x' && (!allowVar || (prev && (prev.t === 'num' || prev.t === ')') && /^[\d.(]/.test(rest)))) { out.push({ t: '*' }); i++; continue; }
        if (!allowVar) return null;
        out.push({ t: 'var', name: c }); i++; continue;
      }
      return null;
    }
    return out.length ? out : null;
  }
  function parseExpr(tokens) {
    if (!tokens) return null;
    let p = 0;
    const eat = t => (tokens[p] && tokens[p].t === t ? tokens[p++] : null);
    function expr() { let l = term(), o; while ((o = eat('+') || eat('-'))) l = { t: 'op', op: o.t, l, r: term() }; return l; }
    function term() {
      let l = unary();
      for (;;) {
        const o = eat('*') || eat('/');
        if (o) { l = { t: 'op', op: o.t, l, r: unary() }; continue; }
        const n = tokens[p];
        if (n && (n.t === '(' || n.t === 'var')) { l = { t: 'op', op: '*', imp: true, l, r: power() }; continue; }
        return l;
      }
    }
    function unary() {
      if (eat('-')) { const e = unary(); return e.t === 'num' ? { ...e, v: -e.v } : { t: 'neg', e }; }
      if (eat('+')) return unary();
      return power();
    }
    function power() { const b = atom(); return eat('^') ? { t: 'op', op: '^', l: b, r: unary() } : b; }
    function atom() {
      const n = tokens[p++];
      if (!n) throw 0;
      if (n.t === 'num') return { t: 'num', v: n.v, money: n.money };
      if (n.t === 'var') return { t: 'var', name: n.name };
      if (n.t === '(') { const e = expr(); if (!eat(')')) throw 0; return { t: 'par', e }; }
      throw 0;
    }
    try { const e = expr(); return p === tokens.length ? e : null; } catch (e) { return null; }
  }
  const isN = n => n.t === 'num' || (n.t === 'par' && n.e.t === 'num');
  const nv = n => (n.t === 'num' ? n.v : n.e.v);
  const nm = n => !!(n.t === 'num' ? n.money : n.e.money);
  // money in, money out: $ + $ or $ × number stays money; $ ÷ $ is a plain number (how many times)
  const moneyOf = (op, l, r) => (op === '+' || op === '-' ? l || r : op === '*' ? l !== r : op === '/' ? l && !r : false);
  const money = v => (v < 0 ? '−' : '') + '$' + (Number.isInteger(round(v)) ? fmt(Math.abs(v)) : Math.abs(v).toFixed(2));
  // drop brackets around a single number (a negative keeps them), fold −(number)
  function tidy(n) {
    if (n.t === 'op') return { ...n, l: tidy(n.l), r: tidy(n.r) };
    if (n.t === 'neg') { const e = tidy(n.e); return isN(e) ? { t: 'num', v: -nv(e), money: nm(e) } : { t: 'neg', e }; }
    if (n.t === 'par') { const e = tidy(n.e); return (e.t === 'num' && e.v >= 0) || e.t === 'par' || e.t === 'var' ? e : { t: 'par', e }; }
    return n;
  }
  function calcOp(op, a, b) {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (op === '/') { if (b === 0) throw 'zero'; return a / b; }
    const r = Math.pow(a, b); if (!isFinite(r)) throw 'big'; return r;
  }
  // BEDMAS: the deepest brackets first, then powers, then × ÷, then + −, left to right
  function nextStep(t) {
    const rank = { '^': 3, '*': 2, '/': 2, '+': 1, '-': 1 };
    let best = null, order = 0;
    (function walk(n, d) {
      if (n.t === 'par') return walk(n.e, d + 1);
      if (n.t === 'neg') return walk(n.e, d);
      if (n.t !== 'op') return;
      walk(n.l, d);
      if (isN(n.l) && isN(n.r)) {
        const k = [d, rank[n.op], -order];
        if (!best || k[0] > best.k[0] || (k[0] === best.k[0] && (k[1] > best.k[1] || (k[1] === best.k[1] && k[2] > best.k[2])))) best = { n, k };
      }
      order++;
      walk(n.r, d);
    })(t, 0);
    return best && best.n;
  }
  function swapNode(n, target, rep) {
    if (n === target) return rep;
    if (n.t === 'op') return { ...n, l: swapNode(n.l, target, rep), r: swapNode(n.r, target, rep) };
    if (n.t === 'par' || n.t === 'neg') return { ...n, e: swapNode(n.e, target, rep) };
    return n;
  }
  const doStep = (t, nx) => tidy(swapNode(t, nx, { t: 'num', v: round(calcOp(nx.op, nv(nx.l), nv(nx.r))), money: moneyOf(nx.op, nm(nx.l), nm(nx.r)) }));
  function evalAll(t) {
    t = tidy(t);
    for (let i = 0; i < 60; i++) { const nx = nextStep(t); if (!nx) break; t = doStep(t, nx); }
    if (!isN(t)) throw 'bad';
    return nv(t);
  }
  // the expression as pieces of text; hl marks the part done next, sup marks an exponent
  function segs(n, hl, lead, on, slash) {
    on = on || n === hl;
    const out = [], put = s => out.push({ s, hl: on });
    if (n.t === 'num') { const l = n.money ? money(n.v) : minus(fmt(n.v)); put(n.v < 0 && !lead ? '(' + l + ')' : l); }
    else if (n.t === 'var') put(n.name);
    else if (n.t === 'par') { put('('); out.push(...segs(n.e, hl, true, on, slash)); put(')'); }
    else if (n.t === 'neg') { put('−'); out.push(...segs(n.e, hl, false, on, slash)); }
    else if (n.op === '^') {
      out.push(...segs(n.l, hl, lead, on, slash));
      segs(n.r, hl, true, on, slash).forEach(g => out.push({ ...g, sup: true }));
    } else {
      out.push(...segs(n.l, hl, lead, on, slash));
      if (!(n.imp && (n.r.t === 'var' || n.r.t === 'par'))) put({ '+': ' + ', '-': ' − ', '*': ' × ', '/': slash ? '/' : ' ÷ ' }[n.op]);
      out.push(...segs(n.r, hl, false, on, slash));
    }
    return out;
  }
  const segText = sg => sg.map(g => g.s).join('');
  const segW = (sg, size) => sg.reduce((w, g) => w + g.s.length * size * (g.sup ? 0.38 : 0.56), 0);
  function richText(x, y, sg, o) {
    let inner = '', up = false;
    const lift = Math.round(o.size * 0.42);
    sg.forEach(g => {
      let dy = 0;
      if (g.sup && !up) { dy = -lift; up = true; } else if (!g.sup && up) { dy = lift; up = false; }
      inner += `<tspan${dy ? ` dy="${dy}"` : ''}${g.sup ? ` font-size="${Math.round(o.size * 0.65)}"` : ''}${g.hl ? ` fill="${C.fwd}" style="text-decoration:underline"` : ''}>${esc(g.s)}</tspan>`;
    });
    return `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'start'}" font-size="${o.size}" font-weight="${o.weight || 600}" fill="${o.fill || C.ink}" style="white-space:pre">${inner}</text>`;
  }

  // one calculation: worked step by step, or a student's own lines (= or ;) checked
  function calcLines(s) {
    const HELP = 'Type a calculation like 100 x 0.75 x 1.13 or 2 + 3 x (4 - 1)^2';
    const parts = s.split(/[=;]/).map(t => t.trim()).filter(Boolean);
    const trees = parts.map(p => parseExpr(exprTokens(p, false)));
    if (!parts.length || trees.some(t => !t)) return { error: HELP };
    const lines = [], auto = trees.length === 1;
    try {
      if (auto) {
        let t = tidy(trees[0]);
        if (!nextStep(t)) return { error: HELP };
        for (let i = 0; i < 40; i++) {
          const nx = nextStep(t);
          lines.push({ segs: segs(t, nx, true), sign: i ? '=' : '' });
          if (!nx) break;
          t = doStep(t, nx);
        }
      } else {
        let prev = null;
        trees.forEach((t0, i) => {
          const t = tidy(t0), v = evalAll(t);
          const same = i && Math.abs(v - prev) < 1e-9 * Math.max(1, Math.abs(v));
          lines.push({ segs: segs(t, null, true), sign: i ? (same ? '=' : '≠') : '', bad: i && !same });
          prev = v;
        });
      }
    } catch (e) {
      return { error: e === 'zero' ? 'Dividing by 0 has no answer' : e === 'big' ? 'That number is too big to show' : HELP };
    }
    if (lines.length > 12) return { error: 'Too many steps for one drawing (up to 11). Try a shorter calculation.' };
    return { lines, auto };
  }

  // several calculations, separated by ", ", sit side by side, up to 8 (1,000 is still one thousand)
  function calc(input, labels, model) {
    const s = String(input || '').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').trim();
    if (!s) return { empty: true };
    const cols = s.split(',').map(t => t.trim()).filter(Boolean);
    if (cols.length > 8) return { error: 'Up to 8 calculations at a time' };
    const res = cols.map(calcLines);
    // one calculation that can't be worked out yet: the app shows what was typed and gives the hint
    if (res.length === 1 && res[0].error) return { error: res[0].error };
    // several: one still being typed (3 x 4, 2 +) shows just as typed, so the board matches the typing box
    res.forEach((r, i) => { if (r.error) res[i] = { lines: [{ segs: [{ s: cols[i] }] }] }; });
    const hidden = new Set((model && model.hidden) || []);
    const key = i => (i ? 'ans' + i : 'ans');
    res.forEach((r, i) => { if (r.lines.length > 1 && hidden.has(key(i))) r.lines[r.lines.length - 1].segs = [{ s: '?' }]; });
    // up to 4 side by side; 5 to 8 go in two rows. Each column's width (in font-size units, with room
    // for the = sign) and each row's tallest column decide one shared font size.
    const perRow = res.length <= 4 ? res.length : Math.ceil(res.length / 2);
    const rows = [];
    for (let i = 0; i < res.length; i += perRow) rows.push(res.slice(i, i + perRow).map((r, j) => ({ r, ci: i + j })));
    const colGap = 2, rowGap = 1.4;
    rows.forEach(row => {
      row.forEach(c => { c.w = Math.max(...c.r.lines.map(l => segW(l.segs, 1))) + 1.3; });
      row.w = row.reduce((a, c) => a + c.w, 0) + colGap * (row.length - 1);
      row.most = Math.max(...row.map(c => c.r.lines.length));
    });
    const totalLines = rows.reduce((a, row) => a + row.most, 0);
    const size = Math.max(14, Math.min(38, (W - 120) / Math.max(...rows.map(r => r.w)), 640 / (totalLines * 1.6 + (rows.length - 1) * rowGap)));
    const lineH = size * 1.6, eqW = size * 1.3;
    let body = '', top = 30 + size;
    rows.forEach((row, ri) => {
      const bottom = top + (row.most - 1) * lineH;
      if (ri) body += `<line x1="20" y1="${top - size - (rowGap * size) / 2}" x2="${W - 20}" y2="${top - size - (rowGap * size) / 2}" stroke="#d5dae3" stroke-width="2"/>`;
      let x0 = Math.max(20, (W - row.w * size) / 2);
      row.forEach((c, k) => {
        const { r, ci } = c, n = r.lines.length;
        let y = top;
        r.lines.forEach((l, i) => {
          const isAns = i === n - 1 && n > 1;
          const fill = l.bad ? C.back : isAns && r.auto ? C.gap : C.ink;
          if (l.sign) body += text(x0 + eqW / 2, y, l.sign, { size, weight: 700, fill: l.bad ? C.back : C.ink });
          if (isAns) body += `<rect class="cell-toggle" data-cell="${key(ci)}" x="${x0}" y="${y - size}" width="${eqW + Math.max(80, segW(l.segs, size)) + 20}" height="${size * 1.35}" fill="transparent"/>`;
          body += richText(x0 + eqW, y, l.segs, { size, fill });
          y += lineH;
        });
        if (k) body += `<line x1="${x0 - (colGap * size) / 2}" y1="${top - size * 1.1}" x2="${x0 - (colGap * size) / 2}" y2="${bottom + size * 0.4}" stroke="#d5dae3" stroke-width="2"/>`;
        x0 += (c.w + colGap) * size;
      });
      top = bottom + lineH + rowGap * size;
    });
    return { svg: svg(top - lineH - rowGap * size + size * 0.9, body) };
  }

  // a side of an equation as a·x + b
  function lin(n, st) {
    if (n.t === 'num') return { a: 0, b: n.v };
    if (n.t === 'var') { if (st.v && st.v !== n.name) throw 'vars'; st.v = n.name; return { a: 1, b: 0 }; }
    if (n.t === 'par') return lin(n.e, st);
    if (n.t === 'neg') { const e = lin(n.e, st); return { a: -e.a, b: -e.b }; }
    const L = lin(n.l, st), R = lin(n.r, st);
    let f;
    if (n.op === '+') f = { a: L.a + R.a, b: L.b + R.b };
    else if (n.op === '-') f = { a: L.a - R.a, b: L.b - R.b };
    else if (n.op === '*') { if (L.a && R.a) throw 'power'; f = { a: L.a * R.b + R.a * L.b, b: L.b * R.b }; }
    else if (n.op === '/') { if (R.a) throw 'power'; if (!R.b) throw 'zero'; f = { a: L.a / R.b, b: L.b / R.b }; }
    else { if (L.a || R.a) throw 'power'; f = { a: 0, b: calcOp('^', L.b, R.b) }; }
    return { a: round(f.a), b: round(f.b) };
  }
  // slash: the equation was typed with x/3, so coefficients show as fractions (x/3, 2x/3), not 0.3333x
  function linStr(f, v, slash) {
    const a = round(f.a), b = round(f.b);
    let s = '';
    if (a) {
      const A = Math.abs(a), fr = toFrac(A);
      let term;
      if (A === 1) term = v;
      else if (Number.isInteger(A)) term = fmt(A) + v;
      else if (!slash && Number.isInteger(round(A * 10000))) term = fmt(A) + v;
      else if (/^1\/\d+$/.test(fr)) term = v + '/' + fr.split('/')[1];
      else if (/^\d+\/\d+$/.test(fr)) term = fr.split('/')[0] + v + '/' + fr.split('/')[1];
      else term = fmt(A) + v;
      s = (a < 0 ? '−' : '') + term;
    }
    if (b || !a) s += s ? (b < 0 ? ' − ' : ' + ') + fmt(Math.abs(b)) : minus(fmt(b));
    return s;
  }
  const numLbl = v => (v < 0 ? '(' + minus(fmt(v)) + ')' : fmt(v));
  function moveLabel(m, v) {
    if (m.op === 'mul') return '×' + numLbl(m.k);
    if (m.op === 'div') return '÷' + numLbl(m.k);
    const s = linStr(m.k, v, true);
    return s[0] === '−' ? s : '+' + s;
  }
  const snap = v => (Math.abs(v - Math.round(v)) < 1e-7 ? Math.round(v) : round(v)); // x/3 × 3 is x, not 0.999999999x
  function applyMove(f, m) {
    if (m.op === 'add') return { a: snap(f.a + m.k.a), b: snap(f.b + m.k.b) };
    if (m.op === 'mul') return { a: snap(f.a * m.k), b: snap(f.b * m.k) };
    if (!m.k) throw 'zero';
    return { a: snap(f.a / m.k), b: snap(f.b / m.k) };
  }

  // inequalities: < > ≤ ≥ (typed <= >= too) are solved like =, and the sign turns round
  // when both sides are multiplied or divided by a negative number
  const REL_RE = /<=|>=|=<|=>|≤|≥|<|>|=/;
  const relSym = r => ({ '<=': '≤', '=<': '≤', '>=': '≥', '=>': '≥' }[r] || r);
  const FLIP = { '<': '>', '>': '<', '≤': '≥', '≥': '≤', '=': '=' };
  function splitRel(str) {
    str = String(str);
    const all = str.match(new RegExp(REL_RE.source, 'g'));
    if (!all || all.length !== 1) return null;
    const i = str.search(REL_RE);
    return { l: str.slice(0, i), r: str.slice(i + all[0].length), rel: relSym(all[0]) };
  }
  // what a line says about x, with x on the left: { v, rel }, or 'none' / 'all'
  function solSet(L, R, rel) {
    const a = round(L.a - R.a), c = round(R.b - L.b);
    if (!a) {
      const ok = rel === '=' ? !c : rel === '<' ? c > 0 : rel === '>' ? c < 0 : rel === '≤' ? c >= 0 : c <= 0;
      return ok ? 'all' : 'none';
    }
    return { v: round(c / a), rel: a > 0 ? rel : FLIP[rel] };
  }
  const sameSet = (p, q) => (typeof p === 'string' || typeof q === 'string' ? p === q : p.v === q.v && p.rel === q.rel);

  function solveEq(input, labels, model) {
    const s = String(input || '').replace(/\$/g, '').trim(); // money signs don't change the solving
    if (!s) return { empty: true };
    const HELP = 'Type an equation like 3x + 5 = 20, or an inequality like 2x - 3 < 7 (one sign only)';
    const items = s.split(';').map(t => t.trim()).filter(Boolean);
    const eqOf = str => {
      const p = splitRel(str);
      if (!p) return null;
      const tr = [p.l, p.r].map(x => parseExpr(exprTokens(x, true)));
      return tr.some(t => !t) ? null : Object.assign(tr.map(tidy), { rel: p.rel });
    };
    const first = eqOf(items[0]);
    if (!first) return { error: HELP };
    const hidden = new Set((model && model.hidden) || []);
    const st = {};
    const rows = [];
    try {
      let L = lin(first[0], st), R = lin(first[1], st), rel = first.rel;
      if (!st.v) return { error: 'Put a letter in it, like 3x + 5 = 20 (for a calculation, use Calculate)' };
      const v = st.v, slash = /[a-z)]\s*\//i.test(items[0]);
      const sg = t => segs(t, null, true, false, true);
      rows.push({ ls: sg(first[0]), rs: sg(first[1]), L, R, rel });
      const push = (nL, nR, extra) => { L = nL; R = nR; rows.push({ ls: [{ s: linStr(L, v, slash) }], rs: [{ s: linStr(R, v, slash) }], L, R, rel, ...extra }); };
      const move = m => {
        const flip = rel !== '=' && (m.op === 'mul' || m.op === 'div') && m.k < 0; // × or ÷ by a negative turns the sign round
        if (flip) rel = FLIP[rel];
        push(applyMove(L, m), applyMove(R, m), { move: moveLabel(m, v), flip });
      };
      if (items.length === 1) {
        // 2(x + 3) = 14: divide by the 2 first; anything else not yet in a·x + b form is simplified
        const [tl, tr] = first;
        const kOf = (side, other) => side.t === 'op' && side.op === '*' && side.l.t === 'num' && side.l.v && side.r.t === 'par' && !lin(other, {}).a ? side.l.v : 0;
        const k = kOf(tl, tr) || kOf(tr, tl);
        if (k) move({ op: 'div', k });
        else if (segText(rows[0].ls) !== linStr(L, v, slash) || segText(rows[0].rs) !== linStr(R, v, slash)) push(L, R, { note: 'simplify' });
        for (let i = 0; i < 8; i++) {
          if (L.a && R.a) { move({ op: 'add', k: { a: -Math.min(L.a, R.a), b: 0 } }); continue; }
          const f = L.a ? L : R.a ? R : null;
          if (!f) break;
          if (f.b) { move({ op: 'add', k: { a: 0, b: -f.b } }); continue; }
          if (f.a === 1) break;
          const unit = toFrac(Math.abs(f.a)).match(/^1\/(\d+)$/); // x/3: multiply by 3
          if (unit) move({ op: 'mul', k: Math.sign(f.a) * +unit[1] });
          else move({ op: 'div', k: f.a });
        }
      } else {
        items.slice(1).forEach(it => {
          if (REL_RE.test(it)) {
            const e = eqOf(it);
            if (!e) throw 'help';
            const nL = lin(e[0], st), nR = lin(e[1], st);
            const was = solSet(L, R, rel), now = solSet(nL, nR, e.rel);
            L = nL; R = nR; rel = e.rel;
            rows.push({ ls: sg(e[0]), rs: sg(e[1]), L, R, rel, bad: !sameSet(was, now) });
            return;
          }
          const t = norm(it).replace(/\*/g, 'x').trim();
          let m;
          const val = str => evalAll(parseExpr(exprTokens(str, false)) || (() => { throw 'move'; })());
          if ((m = t.match(/^x\s*([\d.(\-].*)$/i))) move({ op: 'mul', k: val(m[1]) });
          else if ((m = t.match(/^\/\s*(.+)$/))) move({ op: 'div', k: val(m[1]) });
          else if ((m = t.match(/^([+-])\s*(.+)$/))) {
            const k = lin(tidy(parseExpr(exprTokens(m[2], true)) || (() => { throw 'move'; })()), st);
            move({ op: 'add', k: m[1] === '-' ? { a: -k.a, b: -k.b } : k });
          } else throw 'move';
        });
      }
    } catch (e) {
      if (e === 'move') return { error: 'After the equation, type moves like ; -5 ; /3 ; x2 ; -2x (or a new line like ; 3x = 15)' };
      if (e === 'vars') return { error: 'Use one letter for the unknown' };
      if (e === 'power') return { error: 'This tool solves equations like 3x + 5 = 20 (no x² or x × x)' };
      if (e === 'zero') return { error: 'Dividing by 0 has no answer' };
      return { error: HELP };
    }
    if (rows.length > 10) return { error: 'Up to 9 steps at a time' };
    const lastR = rows[rows.length - 1], sol = solSet(lastR.L, lastR.R, lastR.rel);
    if (sol === 'none') lastR.note2 = 'no value works';
    else if (sol === 'all') lastR.note2 = 'every value works';
    lastR.bad && (lastR.note2 = lastR.note2 || 'check this line');
    rows.forEach(r => { if (r.bad && !r.note2) r.note2 = 'check this line'; else if (r.flip && !r.note2) r.note2 = 'the sign turns round'; });
    // hide the number once it's solved (x = 5 or 5 = x)
    const solved = r => (r.L.a && !r.L.b && !r.R.a ? 'rs' : r.R.a && !r.R.b && !r.L.a ? 'ls' : null);
    const hideSide = rows.length > 1 && solved(lastR);
    const hiding = hideSide && hidden.has('ans');
    if (hiding) lastR[hideSide] = [{ s: '?' }];
    // a solved inequality is also drawn on a number line (hidden with the answer)
    const ray = lastR.rel !== '=' && solved(lastR) && typeof sol === 'object' && !lastR.bad && !hiding ? sol : null;
    if (ray && solved(lastR) === 'ls' && !lastR.note2) lastR.note2 = 'so ' + st.v + ' ' + ray.rel + ' ' + minus(fmt(ray.v));
    const wL = Math.max(...rows.map(r => segW(r.ls, 1))), wR = Math.max(...rows.map(r => segW(r.rs, 1)));
    const nMoves = rows.filter(r => r.move || r.note).length;
    const size = Math.max(18, Math.min(38, (W - 260) / (wL + wR + 1.2), (ray ? 500 : 640) / (rows.length * 1.5 + nMoves * 1.05)));
    const gap = size * 0.6;
    let xEq = W / 2 + ((wL - wR) * size) / 2;
    xEq = Math.max(wL * size + gap + 20, Math.min(W - wR * size - gap - 20, xEq));
    let body = '', y = 26 + size;
    rows.forEach((r, i) => {
      if (i && (r.move || r.note)) {
        const ms = size * 0.72;
        if (r.move) {
          body += text(xEq - gap, y - size * 0.35, r.move, { size: ms, weight: 700, fill: C.fwd, anchor: 'end' });
          body += text(xEq + gap, y - size * 0.35, r.move, { size: ms, weight: 700, fill: C.fwd, anchor: 'start' });
        } else body += `<text x="${xEq}" y="${y - size * 0.35}" text-anchor="middle" font-size="${ms}" font-style="italic" fill="${C.soft}">${esc(r.note)}</text>`;
        y += size * 1.05;
      }
      const isAns = i === rows.length - 1 && hideSide;
      const fill = r.bad ? C.back : isAns ? C.gap : C.ink;
      body += richText(xEq - gap, y, r.ls, { size, fill, anchor: 'end' });
      body += text(xEq, y, r.rel, { size, weight: 700, fill: r.flip ? C.back : fill });
      body += richText(xEq + gap, y, r.rs, { size, fill });
      if (r.note2) body += text(Math.min(W - 10, xEq + gap + segW(r.rs, size) + 24), y, r.note2, { size: size * 0.55, weight: 600, fill: r.bad || (r.flip && r.note2 === 'the sign turns round') ? C.back : C.soft, anchor: 'start' });
      if (isAns) body += `<rect class="cell-toggle" data-cell="ans" x="${xEq - gap - wL * size}" y="${y - size}" width="${(wL + wR) * size + 2 * gap}" height="${size * 1.35}" fill="transparent"/>`;
      y += size * 1.5;
    });
    let h = y - size * 1.5 + size * 0.9;
    if (ray) {
      // number line: 11 whole numbers around the boundary, an open dot for < and >, a filled dot for ≤ and ≥
      const b = ray.v, lo = Math.floor(b) - 5, hi = lo + 10, x0 = 50, x1 = W - 50, yN = h + 70;
      const px = t => x0 + ((t - lo + 0.6) / (hi - lo + 1.2)) * (x1 - x0);
      const right = ray.rel === '>' || ray.rel === '≥';
      let nl = `<line x1="${x0}" y1="${yN}" x2="${x1}" y2="${yN}" stroke="${C.line}" stroke-width="3"/>`;
      nl += `<polygon points="${x0 - 4},${yN} ${x0 + 12},${yN - 8} ${x0 + 12},${yN + 8}" fill="${C.line}"/><polygon points="${x1 + 4},${yN} ${x1 - 12},${yN - 8} ${x1 - 12},${yN + 8}" fill="${C.line}"/>`;
      for (let t = lo; t <= hi; t++) {
        nl += `<line x1="${px(t)}" y1="${yN - 10}" x2="${px(t)}" y2="${yN + 10}" stroke="${C.line}" stroke-width="2"/>`;
        nl += text(px(t), yN + 38, minus(fmt(t)), { size: 22, fill: C.soft });
      }
      const xb = px(b), xe = right ? x1 - 6 : x0 + 6;
      nl += `<line x1="${xb}" y1="${yN}" x2="${xe + (right ? -14 : 14)}" y2="${yN}" stroke="${C.gap}" stroke-width="9" stroke-linecap="round"/>`;
      nl += `<polygon points="${xe + (right ? 6 : -6)},${yN} ${xe + (right ? -18 : 18)},${yN - 14} ${xe + (right ? -18 : 18)},${yN + 14}" fill="${C.gap}"/>`;
      const open = ray.rel === '<' || ray.rel === '>';
      nl += `<circle cx="${xb}" cy="${yN}" r="13" fill="${open ? '#fff' : C.gap}" stroke="${C.gap}" stroke-width="5"/>`;
      if (!Number.isInteger(b)) nl += text(xb, yN - 26, minus(fmt(b)), { size: 22, weight: 700, fill: C.gap });
      body += nl;
      h = yN + 56;
    }
    return { svg: svg(h, body) };
  }

  /* ---------- Strips: fraction tiles and number rods ----------
     Fractions (any /): pieces lined up under a whole strip marked 1.
       3/4 · 1/2 + 1/4 · 1/2 = 2/4 = 4/8 · 3/4 - 1/3 · 1 = 1/3 + ? · 1/4x3 · 1 1/2
     Whole numbers: rods 1 to 10 (bigger numbers are a train of 10s).
       7 + 3 · 10 = 7 + 3 · 10 = 6 + ? · 10 - 7 · 3x4
     Rows are separated by = ; , and each row's pieces start at the left. */
  const ROD = { 1: '#f4f2ec', 2: '#e2403a', 3: '#8cc63f', 4: '#9b3fa6', 5: '#f6d21e', 6: '#1f7a3a', 7: '#2b2b2b', 8: '#8a5a2b', 9: '#2463c9', 10: '#f28a1a' };
  const FRAC = { 1: '#e5534b', 2: '#f2a33a', 3: '#f5d34c', 4: '#4cbf7f', 5: '#3bb3c9', 6: '#5b8def', 8: '#b57be0', 10: '#ef8fb8', 12: '#b08a6e' };
  const darkFill = c => /^#(e2403a|9b3fa6|1f7a3a|2b2b2b|8a5a2b|2463c9)$/.test(c);
  function strips(input, labels) {
    let s = norm(input).trim();
    if (!s) return { empty: true };
    const fracMode = /\//.test(s);
    const err = { error: fracMode ? 'Type it like 1/2 + 1/4, 1/2 = 2/4, 3/4 - 1/3, or 1 = 1/3 + ?' : 'Type it like 7 + 3, 10 = 7 + ?, 10 - 7, or 3x4 (four rods of 3)' };
    // a subtraction becomes two rows, with the gap between them marked ?
    const rowsT = s.split(/\s*[=;,<>]\s*|\n/).filter(Boolean).flatMap(r => {
      const m = r.match(/^(.+?\S)\s+-\s*(.+)$/) || r.match(/^([^-]+?)-(.+)$/);
      return m && !/\?/.test(r) ? [m[1], m[2] + ' + ?'] : [r];
    });
    if (!rowsT.length || rowsT.length > 12) return err;
    // a piece: { v (length in wholes or units), d (denominator, fractions), n (rod length), q (unknown) }
    const piecesOf = term => {
      term = term.trim();
      if (term === '?') return [{ q: true }];
      let k = 1, m = term.match(/^(.+?)\s*x\s*(\d+)$/i);
      if (m) { k = +m[2]; term = m[1].trim(); }
      if (k < 1 || k > 60) return null;
      let one;
      if (fracMode) {
        m = term.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
        if (m) {
          const w = +(m[1] || 0), a = +m[2], b = +m[3];
          if (!b || b > 24) return null;
          one = [...Array(w).fill({ v: 1, d: 1 }), ...Array(a).fill({ v: 1 / b, d: b })];
        } else if (/^\d+$/.test(term)) one = Array(+term).fill({ v: 1, d: 1 });
        else return null;
      } else {
        if (!/^\d+$/.test(term) || +term < 1) return null;
        const n = +term; one = [...Array(Math.floor(n / 10)).fill(10), ...(n % 10 ? [n % 10] : [])].map(x => ({ v: x, n: x }));
      }
      const out = []; for (let i = 0; i < k; i++) out.push(...one);
      return out;
    };
    const rows = [];
    for (const r of rowsT) {
      const ps = r.split('+').map(t => t.trim()).filter(Boolean).map(piecesOf);
      if (!ps.length || ps.some(p => !p)) return err;
      rows.push(ps.flat());
    }
    // "1 = 1/3 + ?": the whole strip is already the 1
    if (fracMode && rows.length > 1 && rows[0].length === 1 && rows[0][0].d === 1) rows.shift();
    const known = r => r.filter(p => !p.q).reduce((a, p) => a + p.v, 0);
    // the ? fills a row out to the row above it (or the longest row)
    const longest = Math.max(...rows.map(known));
    rows.forEach((r, i) => {
      const unk = r.filter(p => p.q);
      if (!unk.length) return;
      const target = i > 0 ? known(rows[i - 1]) : fracMode ? Math.max(1, longest) : longest;
      const left = Math.max(target - known(r), 0) / unk.length;
      unk.forEach(p => (p.v = left));
    });
    const total = Math.max(fracMode ? 1 : 0, ...rows.map(r => r.reduce((a, p) => a + (p.v || 0), 0)));
    if (!total) return err;
    if (rows.reduce((a, r) => a + r.length, 0) > 160) return { error: 'Too many pieces to show. Try fewer or bigger pieces.' };
    if (total > (fracMode ? 4 : 100)) return { error: fracMode ? 'Keep it to 4 wholes or less' : 'Keep the rods to 100 or less' };
    const x0 = 60, span = W - 2 * x0, unit = span / Math.max(total, fracMode ? 0 : 10), RH = 52, GAP = 14;
    let body = '', y = 20;
    const ink = C.ink;
    if (fracMode) {
      // the whole strip, and faint lines at each whole so pieces can be checked against it
      const l = editable('whole', labels, '1');
      body += `<rect x="${x0}" y="${y}" width="${unit}" height="${RH}" rx="4" fill="${FRAC[1]}" fill-opacity=".85" stroke="${ink}" stroke-width="2.5"/>`;
      body += text(x0 + unit / 2, y + RH / 2 + 9, l.text, { size: 26, weight: 700, fill: '#fff', edit: 'whole', custom: l.custom });
      y += RH + GAP;
    }
    rows.forEach((r, ri) => {
      let x = x0;
      r.forEach((p, pi) => {
        const w = p.v * unit;
        if (p.q) {
          if (w < 1) return;
          const key = 'q' + ri + '_' + pi, l = editable(key, labels, '?');
          body += `<rect x="${x}" y="${y}" width="${w}" height="${RH}" rx="4" fill="#fff" stroke="${C.gap}" stroke-width="3" stroke-dasharray="8 5"/>`;
          body += text(x + w / 2, y + RH / 2 + 9, l.text, { size: 26, weight: 700, fill: C.gap, edit: key, custom: l.custom });
        } else {
          const fill = fracMode ? (FRAC[p.d] || '#aab2c0') : ROD[p.n], dark = fracMode ? p.d === 1 : darkFill(fill);
          body += `<rect x="${x}" y="${y}" width="${w}" height="${RH}" rx="4" fill="${fill}" fill-opacity="${fracMode && p.d === 1 ? 0.85 : 1}" stroke="${ink}" stroke-width="2"/>`;
          const lbl = fracMode ? (p.d === 1 ? '1' : '1/' + p.d) : String(p.n);
          const fs = Math.min(24, w / (lbl.length * 0.62 + 0.4));
          if (fs >= 12) body += text(x + w / 2, y + RH / 2 + fs / 3, lbl, { size: Math.round(fs), weight: 700, fill: dark ? '#fff' : ink });
        }
        x += w;
      });
      y += RH + GAP;
    });
    if (fracMode && total > 1) for (let k = 1; k <= Math.floor(total + 1e-9); k++) {
      const xx = x0 + k * unit;
      body += `<line x1="${xx}" y1="10" x2="${xx}" y2="${y - GAP + 8}" stroke="${C.soft}" stroke-width="2" stroke-dasharray="4 5"/>`;
    }
    return { svg: svg(y + 6, body) };
  }

  /* ---------- Base ten blocks ----------
     347 · 38 + 24 (combined, 10 ones ringed to trade) · 82 - 37 (a ten traded for 10 ones, 37 crossed out)
     82 = 7 tens 12 ones (trade either way) · rows separated by = or ;                     */
  const PLACE = ['ones', 'tens', 'hundreds', 'thousands'], PLACE1 = ['one', 'ten', 'hundred', 'thousand'];
  const BT = ['#f5c84c', '#5b8def', '#4cbf7f', '#ef8a4a'];
  const describe = c => c.map((n, p) => [n, p]).reverse().filter(([n]) => n).map(([n, p]) => `${n} ${n === 1 ? PLACE1[p] : PLACE[p]}`).join(' ') || '0';
  function blocks(input, labels) {
    const s = norm(input).trim().replace(/(\d),(?=\d{3}\b)/g, '$1');
    if (!s) return { empty: true };
    const err = { error: 'Type it like 347, 38 + 24, 82 - 37, or 82 = 7 tens 12 ones' };
    const counts = t => {
      t = t.trim();
      if (/^\d+$/.test(t)) return String(+t).split('').reverse().map(Number);
      const c = [0, 0, 0, 0]; let ok = false;
      const rest = t.replace(/(\d+)\s*(thousands?|hundreds?|tens?|ones?)\b/gi, (_, n, w) => { ok = true; c[PLACE.findIndex(p => p.startsWith(w.toLowerCase().slice(0, 3)))] += +n; return ''; });
      return ok && !rest.replace(/[\s+and,]/gi, '') ? c : null;
    };
    const pad = c => [0, 1, 2, 3].map(i => c[i] || 0);
    // rows: { c: counts, label, added: per place, crossed: per place, ring: per place }
    const rows = [];
    const row = (c, label, key) => ({ c: pad(c), label, key, added: [0, 0, 0, 0], crossed: [0, 0, 0, 0], ring: [false, false, false, false] });
    let caption = '';
    let m = s.match(/^\d+(\s*\+\s*\d+){1,3}$/);
    if (m) {
      const nums = s.split('+').map(t => t.trim());
      nums.forEach((n, i) => rows.push(row(counts(n), String(+n), 'r' + i)));
      const tot = row([0, 1, 2, 3].map(p => rows.reduce((a, r) => a + r.c[p], 0)), 'together', 'tog');
      tot.ring = tot.c.map((n, p) => n >= 10 && p < 3);
      rows.push(tot);
    } else if ((m = s.match(/^(\d+)\s*-\s*(\d+)$/))) {
      const a = +m[1], b = +m[2];
      if (b > a) return { error: 'Take away a smaller number (blocks cannot go below zero). Try integer tiles.' };
      const A = pad(counts(m[1])), B = pad(counts(m[2])), c = A.slice(), got = [0, 0, 0, 0];
      // trade from the next place up, only when a place does not have enough
      for (let p = 0; p < 4; p++) {
        if (c[p] >= B[p]) continue;
        let q = p + 1; while (q < 4 && !c[q]) q++;
        for (let k = q; k > p; k--) { c[k]--; c[k - 1] += 10; got[k - 1] += 10; got[k] = Math.max(0, got[k] - 1); }
      }
      rows.push(row(A, String(a), 'r0'));
      const last = got.some(Boolean) ? row(c, describe(c), 'r1') : rows.pop();
      last.added = got; last.crossed = B;
      rows.push(last);
      caption = 'take away ' + b;
    } else {
      const parts = s.split(/\s*[=;\n]\s*/).filter(Boolean);
      if (!parts.length || parts.length > 5) return err;
      for (let i = 0; i < parts.length; i++) {
        const c = counts(parts[i]);
        if (!c) return err;
        rows.push(row(c, /^\d+$/.test(parts[i]) ? String(+parts[i]) : parts[i].replace(/\s+/g, ' '), 'r' + i));
      }
    }
    if (rows.some(r => !r.c)) return err;
    const lim = [40, 40, 19, 9];
    if (rows.some(r => r.c.some((n, p) => n > lim[p]))) return { error: 'Too many blocks to show. Keep it under 10,000 with up to 40 tens or ones.' };
    const top = Math.max(0, ...rows.map(r => r.c.reduce((a, n, p) => (n ? p : a), 0)));
    // width of each place column, in units u, from the busiest row
    const maxN = p => Math.max(...rows.map(r => r.c[p]));
    const colW = p => { const n = maxN(p); if (!n) return 4; return p === 0 ? Math.ceil(n / 10) * 1.6 : p === 1 ? n * 1.6 : p === 2 ? 10 + (n - 1) * 3 : 13 + (n - 1) * 5; };
    const places = []; for (let p = top; p >= 0; p--) places.push(p);
    const GAPU = 4, needU = places.reduce((a, p) => a + colW(p), 0) + GAPU * (places.length - 1);
    // each row's amount sits in a left gutter, apart from the place columns
    const gut = Math.min(200, Math.max(...rows.map(r => String(editable(r.key, labels, r.label).text).length)) * 12 + 24);
    const rp = rows.some(r => r.ring[0]) ? 110 : 0; // room for the "10 ones = 1 ten" note
    const u = Math.max(5, Math.min(14, (W - 80 - gut - rp) / needU));
    const totalW = needU * u, x0 = gut + 40 + (W - 80 - gut - rp - totalW) / 2;
    const colX = {}; let cx = x0; places.forEach(p => { colX[p] = cx; cx += (colW(p) + GAPU) * u; });
    let body = '', y = 10;
    // place headings
    places.forEach(p => (body += text(colX[p] + Math.max(colW(p), 4) * u / 2 - (p === 0 ? 0 : 0), y + 16, PLACE[p], { size: 16, weight: 700, fill: C.soft })));
    y += 36;
    const X = (x, y2, w, h) => `<path d="M${x + 2} ${y2 + 2} L${x + w - 2} ${y2 + h - 2} M${x + w - 2} ${y2 + 2} L${x + 2} ${y2 + h - 2}" stroke="${C.back}" stroke-width="${Math.max(2.5, u / 3)}" stroke-linecap="round"/>`;
    const sq = (x, yy, fill, dashed) => `<rect x="${x}" y="${yy}" width="${u}" height="${u}" fill="${fill}" stroke="${dashed ? C.ink : 'rgba(0,0,0,.45)'}" stroke-width="${dashed ? 1.6 : 1}"${dashed ? ' stroke-dasharray="3 2"' : ''}/>`;
    const rod = (x, yy, dashed) => {
      let o = `<rect x="${x}" y="${yy}" width="${u}" height="${10 * u}" fill="${BT[1]}" stroke="${dashed ? C.ink : 'rgba(0,0,0,.55)'}" stroke-width="${dashed ? 2 : 1.2}"${dashed ? ' stroke-dasharray="5 3"' : ''}/>`;
      for (let i = 1; i < 10; i++) o += `<line x1="${x}" y1="${yy + i * u}" x2="${x + u}" y2="${yy + i * u}" stroke="rgba(0,0,0,.3)" stroke-width="1"/>`;
      return o;
    };
    const flat = (x, yy, dashed) => {
      let o = `<rect x="${x}" y="${yy}" width="${10 * u}" height="${10 * u}" fill="${BT[2]}" stroke="${dashed ? C.ink : 'rgba(0,0,0,.6)'}" stroke-width="${dashed ? 2 : 1.4}"${dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
      for (let i = 1; i < 10; i++) o += `<line x1="${x + i * u}" y1="${yy}" x2="${x + i * u}" y2="${yy + 10 * u}" stroke="rgba(0,0,0,.22)" stroke-width="1"/><line x1="${x}" y1="${yy + i * u}" x2="${x + 10 * u}" y2="${yy + i * u}" stroke="rgba(0,0,0,.22)" stroke-width="1"/>`;
      return o;
    };
    const cube = (x, yy, dashed) => {
      const s2 = 10 * u, d = 3 * u, st = `stroke="${dashed ? C.ink : 'rgba(0,0,0,.6)'}" stroke-width="1.4"${dashed ? ' stroke-dasharray="6 4"' : ''}`;
      return `<path d="M${x} ${yy + d} L${x + d} ${yy} L${x + s2 + d} ${yy} L${x + s2} ${yy + d} Z" fill="#f6b07f" ${st}/>`
        + `<path d="M${x + s2} ${yy + d} L${x + s2 + d} ${yy} L${x + s2 + d} ${yy + s2} L${x + s2} ${yy + s2 + d} Z" fill="#d4733a" ${st}/>`
        + flat(x, yy + d, dashed).replace(BT[2], BT[3]);
    };
    rows.forEach(r => {
      const l = editable(r.key, labels, r.label);
      const by = y, H = 10 * u, base = by + (top === 3 ? 3 * u : 0);
      body += text(x0 - 24, base + H / 2 + 7, l.text, { size: 20, weight: 700, anchor: 'end', edit: r.key, custom: l.custom });
      places.forEach(p => {
        const n = r.c[p], x = colX[p], add0 = n - r.added[p], cross0 = n - r.crossed[p];
        for (let i = 0; i < n; i++) {
          const dashed = i >= add0, crossed = i >= cross0;
          if (crossed) body += '<g opacity=".55">';
          if (p === 0) {
            const col = Math.floor(i / 10), k = i % 10, xx = x + col * 1.6 * u, yy = base + H - (k + 1) * u;
            body += sq(xx, yy, BT[0], dashed); if (crossed) body += X(xx, yy, u, u);
          } else if (p === 1) {
            const xx = x + i * 1.6 * u; body += rod(xx, base, dashed); if (crossed) body += X(xx, base, u, H);
          } else if (p === 2) {
            const xx = x + i * 3 * u; body += flat(xx, base, dashed); if (crossed) body += X(xx, base, H, H);
          } else {
            const xx = x + i * 5 * u; body += cube(xx, by, dashed); if (crossed) body += X(xx, by + 3 * u, H, H);
          }
          if (crossed) body += '</g>';
        }
        if (r.ring[p]) {
          const w = p === 0 ? u : (p === 1 ? 9 * 1.6 * u + u : 9 * 3 * u + H), h = p === 2 ? H : H;
          // every full column of 10 ones gets a ring; tens and hundreds ring the first 10
          for (let k = 0; k < (p === 0 ? Math.floor(r.c[0] / 10) : 1); k++) body += `<rect x="${x - 5 + k * 1.6 * u}" y="${base - 5}" width="${w + 10}" height="${h + 10}" rx="9" fill="none" stroke="${C.gap}" stroke-width="3" stroke-dasharray="7 4"/>`;
          const key = 'ring' + p, lt = editable(key, labels, `10 ${PLACE[p]} = 1 ${PLACE1[p + 1]}`);
          body += text(x - 5, base + h + 50, lt.text, { size: 17, weight: 700, fill: C.gap, anchor: 'start', edit: key, custom: lt.custom });
        }
      });
      // how many of each block, under its column, so 2 reads as 0 hundreds 0 tens 2 ones
      places.forEach(p => (body += text(colX[p] + colW(p) * u / 2, base + H + 24, String(r.c[p]), { size: 18, weight: 700, fill: C.soft })));
      y = base + H + (r.ring.some(Boolean) ? 70 : 46);
    });
    if (caption) {
      const l = editable('cap', labels, caption);
      body += text(W / 2, y + 14, l.text, { size: 20, weight: 700, fill: C.soft, edit: 'cap', custom: l.custom });
      y += 30;
    }
    return { svg: svg(y + 4, body) };
  }

  /* ---------- graph and table of values ----------
     y = 2x + 1  ·  C = 5g + 20 ; x 0 to 10  ·  (0, 1) (1, 3)  ·  5, 8, 11, 14 (a pattern's terms)  ·  grid */
  const spaced = v => { // 12500 -> 12 500, -3 -> −3
    const s = String(parseFloat((Math.round(v * 100) / 100).toFixed(2))), [i, d] = s.replace('-', '').split('.');
    return (s[0] === '-' ? '−' : '') + (i.length > 4 ? i.replace(/\B(?=(\d{3})+$)/g, ' ') : i) + (d ? '.' + d : '');
  };
  // "2(x + 1) - 1/2x" -> { f: x => number, v: 'x' }; null when it isn't an expression in one letter
  function graphExpr(src) {
    const s = src.replace(/(\d+)\s+(\d+)\/(\d+)/g, '($1+$2/$3)').replace(/(\d) (?=\d{3}\b)/g, '$1');
    const tk = s.match(/\d*\.\d+|\d+|[a-zA-Z]|[-+*/^()]|\S/g) || [];
    let i = 0, v = null, bad = false;
    const atom = () => {
      const t = tk[i++];
      if (t === '(') { const e = sum(); if (tk[i++] !== ')') bad = true; return e; }
      if (t != null && /^[\d.]+$/.test(t)) { const n = +t; return () => n; }
      if (t != null && /^[a-zA-Z]$/.test(t)) { if (v && v !== t) bad = true; v = t; return x => x; }
      bad = true; return () => NaN;
    };
    const pow = () => { const a = atom(); if (tk[i] === '^') { i++; const b = unary(); return x => Math.pow(a(x), b(x)); } return a; };
    const unary = () => { if (tk[i] === '-') { i++; const a = unary(); return x => -a(x); } if (tk[i] === '+') { i++; return unary(); } return pow(); };
    const prod = () => {
      let a = unary();
      while (!bad && i < tk.length && !/^[-+)]$/.test(tk[i])) {
        const l = a, op = tk[i];
        if (op === '*' || op === '/') { i++; const r = unary(); a = op === '*' ? x => l(x) * r(x) : x => l(x) / r(x); }
        else { const r = pow(); a = x => l(x) * r(x); } // 2x, 3(x + 1)
      }
      return a;
    };
    const sum = () => { let a = prod(); while (!bad && (tk[i] === '+' || tk[i] === '-')) { const l = a, op = tk[i++], r = prod(); a = op === '+' ? x => l(x) + r(x) : x => l(x) - r(x); } return a; };
    const f = sum();
    return bad || i < tk.length ? null : { f, v };
  }
  function graph(input, labels, model) {
    const HELP = 'Type a rule like y = 2x + 1, points like (0, 1) (2, 5), or a pattern like 5, 8, 11';
    const raw = String(input || '').replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞⅐⅑⅒]/g, c => ' ' + UNI[c]).replace(/[−–—]/g, '-').replace(/[×·•∙]/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\$/g, '');
    if (!raw.trim()) return { empty: true };
    const N = '-?\\s*(?:\\d*\\.\\d+|\\d+)(?:\\s+\\d+\\/\\d+|\\/\\d+)?', num = t => { const p = parseVal(t.replace(/^-\s+/, '-')); return p ? p.v : NaN; };
    const items = raw.split(/[;\n]|,(?=\s*[a-zA-Z]+\s*=)/).map(t => t.trim()).filter(Boolean);
    const rules = [], pts = [], range = {};
    let table = true, seq = false, grid = false, vx = null, vy = null;
    const PT = new RegExp(`([A-Za-z]'?)?\\s*\\(\\s*(${N})\\s*,\\s*(${N})\\s*\\)`, 'g');
    for (const it of items) {
      let m;
      if (/^grid$/i.test(it)) { grid = true; continue; }
      if (/^no table$/i.test(it)) { table = false; continue; }
      if ((m = it.match(new RegExp(`^(?:grid|([a-zA-Z]))\\s*(?:from|:|=)?\\s*(${N})\\s*to\\s*(${N})$`, 'i')))) {
        const a = num(m[2]), b = num(m[3]);
        if (!(b > a)) return { error: 'The range goes from small to big, like x 0 to 10' };
        if (m[1]) range[m[1]] = [a, b]; else { grid = true; range.x = range.y = [a, b]; }
        continue;
      }
      if (new RegExp(`^${N}(?:\\s*,\\s*${N}){2,}$`).test(it)) { it.split(',').forEach((t, i) => pts.push({ x: i + 1, y: num(t) })); seq = true; continue; }
      if (it.includes('(') && !it.replace(PT, '').replace(/[,\s]/g, '')) { for (const p of it.matchAll(PT)) pts.push({ x: num(p[2]), y: num(p[3]), n: p[1] || '' }); continue; }
      const sides = it.split('=');
      if (sides.length > 2) return { error: HELP };
      const left = sides.length === 2 ? sides[0].trim() : 'y', e = graphExpr(sides[sides.length - 1]);
      if (!/^[a-zA-Z]+$/.test(left) || !e || (sides.length === 1 && !e.v)) return { error: HELP };
      if (e.v === left) return { error: 'Use a different letter on each side, like y = 2x + 1' };
      const label = (sides.length === 2 ? '' : 'y = ') + it.replace(/\s*([+*=]|(?<=[\w)]\s*)-)\s*/g, ' $1 ').replace(/\*/g, '×').replace(/-/g, '−').replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³').trim();
      if (!e.v && left === 'x') { rules.push({ at: e.f(0), label }); continue; }
      if (e.v) { if (vx && vx !== e.v) return { error: `Use the same letter in every rule (${vx})` }; vx = e.v; }
      vy = vy == null ? left : vy === left ? vy : 'y';
      rules.push({ f: e.f, label });
    }
    if (rules.length > 3) return { error: 'Up to 3 rules on one graph' };
    if (!rules.length && !pts.length && !grid) return { error: HELP };
    if (pts.some(p => !isFinite(p.x) || !isFinite(p.y)) || pts.length > 40) return { error: HELP };
    const dots = vx === 'n', X = vx || 'x', Y = vy || 'y', C3 = [C.fwd, C.back, C.gap], fs = rules.filter(r => r.f);
    if (seq && !vx) vx = 'n';

    // the window: 4 quadrants for x, just the top right for other letters, patterns and points with no negatives
    const nice = (span, n) => { const r = span / n, p = Math.pow(10, Math.floor(Math.log10(r))); return [1, 2, 5, 10].map(k => k * p).find(k => k >= r - 1e-9); };
    const whole = a => a.every(v => Number.isInteger(v));
    const px = pts.map(p => p.x), py = pts.map(p => p.y), four = pts.some(p => p.x < 0 || p.y < 0);
    let [x0, x1] = range[X] || (fs.length ? (X === 'x' ? [-5, 5] : [0, 10]) : grid && !pts.length ? [-10, 10] : [0, Math.max(5, ...px)]);
    if (!range[X]) { rules.forEach(r => { if (r.at != null) { x0 = Math.min(x0, r.at - 1); x1 = Math.max(x1, r.at + 1); } }); if (pts.length) { x0 = Math.min(x0, ...px); x1 = Math.max(x1, ...px); if (four && !fs.length) { x1 = Math.max(5, ...px.map(Math.abs)); x0 = -x1; } } }
    const xs = Array.from({ length: 241 }, (_, i) => x0 + (x1 - x0) * i / 240);
    let [y0, y1] = range[Y] || (grid && !fs.length && !pts.length ? [-10, 10] : [0, 0]);
    if (!range[Y] && (fs.length || pts.length)) {
      const all = [0, ...py, ...fs.flatMap(r => xs.map(r.f))].filter(isFinite);
      y0 = Math.min(...all); y1 = Math.max(...all);
      if (four && !fs.length) { y1 = Math.max(5, ...py.map(Math.abs)); y0 = -y1; }
      // whole-number points and flat lines get at least 5 squares, so the grid counts by 1s
      if (y1 - y0 < 5 && (y1 === y0 || (whole(py) && fs.every(r => r.f(0) === r.f(1) && whole([r.f(0)]))))) { if (y1 > 0 || !y0) y1 = y0 + 5; else y0 = y1 - 5; }
    } else if (!range[Y] && y0 === y1) { y0 = x0; y1 = x1; }
    const step = (a, z, list) => { const k = nice(z - a, 10); return k < 1 && z - a >= 4 && whole(list) ? 1 : k; };
    const sx = step(x0, x1, seq || dots ? [1] : [...px, x0, x1]), sy = step(y0, y1, fs.some(r => r.f(0) !== r.f(1)) ? [0.5] : [...py, ...fs.map(r => r.f(0))]);
    if (!range[X]) { x0 = Math.floor(x0 / sx + 1e-9) * sx; x1 = Math.ceil(x1 / sx - 1e-9) * sx; }
    if (!range[Y]) { y0 = Math.floor(y0 / sy + 1e-9) * sy; y1 = Math.ceil(y1 / sy - 1e-9) * sy; }

    // table of values: rows down the left side
    const hidden = new Set((model && model.hidden) || []);
    let rows = [], cols = [];
    if (table && fs.length) {
      const own = !range[X], step = own ? 1 : nice(x1 - x0, 7), from = own ? (X === 'x' ? -2 : 0) : Math.ceil(x0 / step - 1e-9) * step;
      for (let i = 0; i < (own ? 6 : 9); i++) { const x = round(from + i * step); if (x > x1 + 1e-9) break; rows.push([x, ...fs.map(r => r.f(x))]); }
      cols = fs.length === 1 ? [{ t: Y, c: C.ink }] : fs.map(r => ({ t: Y, c: C3[rules.indexOf(r)] }));
    } else if (table && pts.length) { rows = pts.slice(0, 12).map(p => [p.x, p.y]); cols = [{ t: seq ? 'value' : Y, c: C.ink }]; }
    const xName = seq ? 'term' : X, cw = Math.max(76, 20 + 12 * Math.max(...rows.flat().map(v => spaced(v).length), 0)), RH = 38;
    const tw = rows.length ? cw * (cols.length + 1) : 0;
    const named = rules.length || 0, S = 520, yw = 13 * Math.max(spaced(y0).length, spaced(y1).length), L = (tw || 2) + yw + 34, T = 26 + named * 34, H = T + S + 48;
    const gx = v => +(L + (v - x0) / (x1 - x0) * S).toFixed(2), gy = v => +(T + S - (v - y0) / (y1 - y0) * S).toFixed(2);
    const t = (x, y, s, o) => text(x, y, s, o), halo = s => s.replace('<text ', '<text paint-order="stroke" stroke="#fff" stroke-width="5" stroke-linejoin="round" ');
    let b = `<rect x="${L}" y="${T}" width="${S}" height="${S}" fill="#fff"/>`;
    const ticks = (a, z, s) => { const o = []; for (let k = Math.ceil(a / s - 1e-9); k * s <= z + s * 1e-6; k++) o.push(round(k * s)); return o; };
    const tx = ticks(x0, x1, sx), ty = ticks(y0, y1, sy);
    tx.forEach(v => { b += `<line x1="${gx(v)}" y1="${T}" x2="${gx(v)}" y2="${T + S}" stroke="#d5dbe5" stroke-width="1.5"/>`; });
    ty.forEach(v => { b += `<line x1="${L}" y1="${gy(v)}" x2="${L + S}" y2="${gy(v)}" stroke="#d5dbe5" stroke-width="1.5"/>`; });
    const ax = Math.min(Math.max(0, x0), x1), ay = Math.min(Math.max(0, y0), y1), AX = gx(ax), AY = gy(ay);
    b += `<path d="M${L} ${AY} H${L + S} M${AX} ${T} V${T + S}" stroke="${C.ink}" stroke-width="3" fill="none"/>`;
    // rules: each piece is cut at the edge of the window
    rules.forEach((r, i) => {
      const c = C3[i];
      if (r.at != null) { if (r.at >= x0 && r.at <= x1) b += `<line x1="${gx(r.at)}" y1="${T}" x2="${gx(r.at)}" y2="${T + S}" stroke="${c}" stroke-width="4"/>`; return; }
      if (dots) { for (let k = Math.ceil(x0); k <= x1; k += Math.max(1, Math.round(sx / 2))) { const y = r.f(k); if (y >= y0 - 1e-9 && y <= y1 + 1e-9) b += `<circle cx="${gx(k)}" cy="${gy(y)}" r="7" fill="${c}"/>`; } return; }
      let d = '';
      for (let k = 1; k < xs.length; k++) {
        let [a, z] = [xs[k - 1], xs[k]], [ya, yz] = [r.f(a), r.f(z)];
        if (!isFinite(ya) || !isFinite(yz) || Math.max(ya, yz) < y0 || Math.min(ya, yz) > y1 || Math.abs(yz - ya) > 4 * (y1 - y0)) continue;
        const cut = (y, a, ya, z, yz) => a + (z - a) * (y - ya) / (yz - ya), [oa, oya, oz, oyz] = [a, ya, z, yz];
        [y0, y1].forEach((e, n) => { const out = y => n ? y > e : y < e; if (out(ya)) { a = cut(e, oa, oya, oz, oyz); ya = e; } if (out(yz)) { z = cut(e, oa, oya, oz, oyz); yz = e; } });
        d += `M${gx(a)} ${gy(ya)}L${gx(z)} ${gy(yz)}`;
      }
      if (d) b += `<path d="${d}" stroke="${c}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
    });
    // numbers on the axes; every second one when they'd run into each other
    const wide = Math.max(...tx.map(v => spaced(v).length)) * 13 + 8 > sx / (x1 - x0) * S ? 2 : 1, both = ax > x0 && ay > y0;
    tx.forEach(v => { if ((v === 0 && both) || Math.round(v / sx) % wide) return; b += halo(t(gx(v), AY + 26, spaced(v), { size: 22, fill: C.soft })); });
    ty.forEach(v => { if (v === 0 && both) return; b += halo(t(AX - 9, gy(v) + 8, spaced(v), { size: 22, fill: C.soft, anchor: 'end' })); });
    if (both) b += halo(t(AX - 9, AY + 25, '0', { size: 22, fill: C.soft, anchor: 'end' }));
    b += t(L + S + 16, AY + 7, xName, { size: 22, weight: 700, anchor: 'start' }) + t(AX, T - 9, seq ? 'value' : Y, { size: 22, weight: 700 });
    pts.forEach(p => {
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return;
      b += `<circle cx="${gx(p.x)}" cy="${gy(p.y)}" r="8" fill="${rules.length ? C.ink : C.fwd}"/>`;
      if (p.n) b += halo(t(gx(p.x) + 13, gy(p.y) - 10, esc(p.n), { size: 22, weight: 700, anchor: 'start' }));
    });
    const tap = (k, x, y, w, h, tip) => `<rect class="cell-toggle" data-cell="${k}" x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent"><title>${tip}</title></rect>`;
    // each rule in its own colour above the graph; click one to hide it (what's the rule?)
    rules.forEach((r, i) => { const k = 'e' + i, y = 24 + i * 34; b += t(L + S / 2 + 60, y, hidden.has(k) ? '?' : esc(r.label), { size: 26, weight: 700, fill: C3[i] }) + tap(k, L + S / 2 - 90, y - 24, 300, 32, 'Click to hide or show the rule'); });
    if (rows.length) {
      const top = T, h = RH * (rows.length + 1);
      b += `<rect x="2" y="${top}" width="${tw}" height="${RH}" fill="#eef1f6"/>`;
      b += t(2 + cw / 2, top + 27, xName, { size: 22, weight: 700 });
      cols.forEach((c, j) => { b += t(2 + cw * (j + 1.5), top + 27, c.t, { size: 22, weight: 700, fill: c.c }); });
      rows.forEach((r, i) => r.forEach((v, j) => {
        const k = `t${i}.${j}`, x = 2 + cw * j, y = top + RH * (i + 1), q = hidden.has(k);
        b += t(x + cw / 2, y + 27, q ? '?' : isFinite(v) ? spaced(v) : '–', { size: 22, fill: q ? C.back : j ? cols[j - 1].c : C.ink, weight: q ? 700 : 400 }) + tap(k, x, y, cw, RH, 'Click to hide or show this number');
      }));
      let g = '';
      for (let i = 1; i <= rows.length; i++) g += `M2 ${top + RH * i}h${tw}`;
      for (let j = 1; j <= cols.length; j++) g += `M${2 + cw * j} ${top}v${h}`;
      b += `<path d="${g}" stroke="#aab3c2" stroke-width="1.5" fill="none" pointer-events="none"/><rect x="2" y="${top}" width="${tw}" height="${h}" fill="none" stroke="${C.ink}" stroke-width="2.5" pointer-events="none"/>`;
    }
    return { svg: svg(H, b).replace(`viewBox="0 0 ${W} ${H}" width="${W}"`, `viewBox="0 0 ${Math.max(W, L + S + 60)} ${H}" width="${Math.max(W, L + S + 60)}"`) };
  }

  const TOOLS = [
    { id: 'numberline', name: 'Number line', key: '1', letter: 'n', icon: '⟷', render: numberline, help: '38 +10 -1  ·  38 to 48 to 47  ·  start 38, jump 10, back 1  ·  0 +20x3  ·  89 gap 100' },
    { id: 'doubleline', name: 'Double number line', short: 'Dbl. line', key: '2', letter: 'd', icon: '☰', render: doubleline, help: 'miles:hours, 0:0, 60:1, 30:0.5  ·  x2 or ÷2 makes the next mark from the one before' },
    { id: 'area', name: 'Area model', short: 'Area', key: '3', letter: 'q', icon: '▣', render: area, help: '30+8 x 7  ·  40x20 - 2x20  ·  divide: 84 / 7 = 70 + 14  ·  fractions: 2/3 x 3/4  ·  click a box to hide its product' },
    { id: 'array', name: 'Array', key: '4', letter: 'x', icon: '⁘', render: array, help: '6 x 8  ·  6 x 5+3 (split)  ·  10-1 x 12 (take a row away)  ·  40x20 - 2x20' },
    { id: 'ratio', name: 'Ratio table', short: 'Ratio', key: '5', letter: 'r', icon: '▦', render: ratio, help: '1:7, 10:70, 5:35  ·  3:4 x2 x2 makes 6:8, then 12:16 (also ÷2, x18/4, x110% or +10%)  ·  names first: bags:apples, 1:7  ·  three rows: juice:water:total, 2:5:7' },
    { id: 'bar', name: 'Bar model', short: 'Bar', key: '6', letter: 'b', icon: '▭', render: bar, help: '3/4 of 24  ·  24 = 10 + ?  ·  Ana: 12; Ben: 12 + 5  ·  Juice: 5x2; Water: 5x5 (two boxes of 5, five boxes of 5)' },
    { id: 'tiles', name: 'Tiles (counting and integer)', short: 'Tiles', key: '7', letter: 'i', icon: '±', render: tiles, help: 'counting: 12  ·  7 + 5 (rows of 10)  ·  12 - 5  ·  3 x 4 (groups)  ·  2 x 3 x 4  ·  3 x 4 + 2  ·  12 / 3  ·  24 / 2 / 3  ·  integers: 3 + -5  ·  -2 - 4  ·  3 x -2  ·  +7 - +3 (a sign gives integer tiles)' },
    { id: 'column', name: 'Standard algorithm', short: 'Algorithm', key: '8', icon: '▤', render: column, help: '38 + 9  ·  100 - 76  ·  2.5 + 1.9  ·  38 x 7  ·  24 x 13  ·  several side by side: 38 + 9, 48 + 9  ·  click an answer to hide it' },
    { id: 'slide', name: 'Slide (same difference)', short: 'Slide', key: '9', letter: 's', icon: '⇉', render: slide, help: '62 - 49 = 63 - 50  ·  62 - 49 up 1  ·  add more: = 73 - 60' },
    { id: 'vline', name: 'Vertical number line', short: 'Vertical', key: '', letter: 'v', icon: '↕', render: (i, l, m) => numberline(i, l, m, true), help: '-8 +8 +7  ·  like a thermometer: up is more, down is less  ·  same typing as the number line' },
    { id: 'givetake', name: 'Give & take', key: '', letter: 'g', icon: '⇄', render: givetake, help: '49 + 26 = 50 + 25  ·  49 + 26 give 1' },
    { id: 'halve', name: 'Doubling & halving', short: 'Halving', key: '', letter: 'f', icon: '◫', render: halve, help: '16 x 25 = 8 x 50 = 4 x 100  ·  also ×3 ÷3: 12 x 15 = 4 x 45' },
    { id: 'clock', name: 'Clock', key: '', icon: '◷', render: clock, help: '1/4 + 1/3  ·  3/4 - 1/6  ·  1 1/2 - 1/4  (minutes of an hour)' },
    { id: 'split', name: 'Split by place value', short: 'Split', key: '', icon: '⋔', render: split, help: '36 + 47  ·  368 + 457  ·  2.7 + 0.5  ·  82 - 37 (82 splits into 70 + 12, or click ↻ other way)  ·  25 + 36 + 14 + 48 (up to 8 numbers)  ·  click the total to hide it' },
    { id: 'calc', name: 'Calculate (order of operations)', short: 'Calculate', key: '', letter: 'c', icon: '+×', render: calc, help: '100 x 0.75 x 1.13  ·  2 + 3 x (4 - 1)^2  ·  several side by side: 3 x 4 + 2, 3 x (4 + 2)  ·  a student\'s lines: 2 + 3 x 4 = 5 x 4 = 20 (≠ marks a line that changes the value)  ·  click the answer to hide it' },
    { id: 'solve', name: 'Solve an equation', short: 'Solve', key: '', letter: '=', icon: 'x=', render: solveEq, help: '3x + 5 = 20  ·  2(x + 3) = 14  ·  5x - 4 = 2x + 8  ·  inequalities: 2x - 3 < 7  ·  -3x + 4 >= 10  ·  a student\'s moves: 3x + 5 = 20 ; -5 ; /3  ·  or their lines: 3x + 5 = 20 ; 3x = 15  ·  click the answer to hide it' },
    { id: 'strips', name: 'Strips (fraction tiles and rods)', short: 'Strips', key: '', icon: '▬', render: strips, help: 'fractions: 3/4  ·  1/2 + 1/4  ·  1/2 = 2/4 = 4/8  ·  3/4 - 1/3  ·  1 = 1/3 + ?  ·  rods: 10 = 7 + 3  ·  10 = 6 + ?  ·  3x4 (four rods of 3)  ·  = or ; starts a new row' },
    { id: 'blocks', name: 'Base ten blocks', short: 'Base ten', key: '', icon: '▥', render: blocks, help: '347  ·  38 + 24 (10 ones ringed to trade for a ten)  ·  82 - 37 (a ten traded for 10 ones)  ·  82 = 7 tens 12 ones  ·  click a label to reword it' },
    // free board only for now, so the strings' tool bar stays as it is; fkey is its key there
    { id: 'graph', name: 'Graph and table', short: 'Graph', key: '', fkey: 'y', freeOnly: true, icon: '📈', render: graph, help: 'y = 2x + 1  ·  y = 2x + 1 ; y = x + 4  ·  set the range: C = 5g + 20 ; g 0 to 20  ·  points: (0, 1) (2, 5) or A(2, 3)  ·  a pattern: 5, 8, 11, 14  ·  blank: grid, or grid 0 to 10  ·  no table  ·  click a number or the rule to hide it' },
    { id: 'text', name: 'Words & equations', short: 'Words', key: '0', letter: 'w', icon: '✎', render: null, help: 'Words or math, Shift+Enter (or ;) for a new line, e.g. 38 x 20 = 40 x 20 - 2 x 20 ; = 800 - 40' },
  ];


  window.MSModels = { TOOLS, esc, norm, parseVal, fmt };
})();
