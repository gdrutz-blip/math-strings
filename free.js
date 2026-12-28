/* Math Strings – Free board: one big page that grows as you write.
   Type anywhere, drop any model anywhere, drag and resize things, and mark them up with a pen,
   highlighter and arrows. Open it at #/free. Saved in this browser, in its own database (IndexedDB "math-strings-free"), so photos have room. */
(function () {
  'use strict';
  const { TOOLS, esc } = window.MSModels;
  const TOOL = Object.fromEntries(TOOLS.map(t => [t.id, t]));
  TOOL.estimate = TOOL.text; // Estimate was taken out: old boxes show as Words
  const A = () => window.MSApp;
  const $ = (sel, el = document) => el.querySelector(sel);
  const app = document.getElementById('app');
  const W = 1600;                       // the page is 1600 units wide, scaled to fit the screen
  const COLORS = ['#1d2433', '#1f5fd1', '#d0461a', '#0d8a55'];
  const HL = '#ffd43b';                 // highlighter
  const MODES = { move: ['↖', 'Move', 'Esc'], text: ['T', 'Text', 'T'], pen: ['✏️', 'Pen', 'P'], hl: ['🖍', 'Highlight', 'H'], arrow: ['➝', 'Arrow', 'A'], erase: ['⌫', 'Eraser', 'E'], cover: ['▬', 'Cover', 'O'] };

  const newId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  let B = null;   // the board that is open
  let S = null;   // screen state: mode, color, selection, undo stack...
  let saveT = 0, dirty = false, writing = 0;
  const PG = () => B.pages[B.page];   // the page on screen
  const COL = 440;                     // a string page keeps its problems in a column this wide on the left
  const isBlank = pg => !pg.items.length && !pg.strokes.length && !pg.str;
  const leftEdge = () => PG().str ? COL + 40 : 80; // where new things start

  /* ---------- saving and undo ---------- */
  function save(now) {
    dirty = true; clearTimeout(saveT);
    const run = () => { if (!B) return; B.updated = Math.max(Date.now(), (B.updated || 0) + 1); dirty = false; putBoard(B); };
    if (now) run(); else saveT = setTimeout(run, 300);
  }
  const flush = () => { if (B && dirty) save(true); };
  const snapshot = () => JSON.stringify({ items: PG().items, strokes: PG().strokes, str: PG().str });
  function pushUndo(x) { S.undo.push(x); if (S.undo.length > 60) S.undo.shift(); }
  function remember() { pushUndo(snapshot()); }
  function undo() {
    // something half typed: Undo takes back the typing itself
    if (S.editing && finishText()) return;
    if (S.typing && closeTyper()) return;
    const last = S.undo.pop();
    if (!last) {
      const d = S.gone; if (!d) { A().toast('Nothing to undo'); return; }
      S.gone = null; leavePage(); B.pages.splice(d.at, 0, d.page); B.page = Math.min(d.at, B.pages.length - 1); $('#fb-scroll').scrollTop = 0;
      renderDock(); render(); save(); A().toast('Page brought back'); return;
    }
    const o = JSON.parse(last); PG().items = o.items; PG().strokes = o.strokes; if (o.str) PG().str = o.str; else delete PG().str; S.sel = null; S.ansFor = null; renderDock(); render(); save();
  }

  /* ---------- where boards are kept ----------
     Boards and their pictures live in IndexedDB, which has far more room than localStorage. LIST is every board, in memory;
     a picture is kept once under its own id (it.pic) and read when its board opens. If the browser has no IndexedDB,
     everything stays in localStorage (ms.free) as before. */
  let LIST = [], ready = false, db = null;
  const PICS = new Map();
  const okPic = src => typeof src === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
  const all = () => LIST;
  const picsOf = b => (b.pages || []).flatMap(pg => (pg.items || []).filter(it => it.pic).map(it => it.pic));
  const wait = rq => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
  // run some writes together; settles once they are really on the disk
  const write = (stores, fn) => new Promise((res, rej) => {
    let t; try { t = db.transaction(stores, 'readwrite'); fn(...stores.map(s => t.objectStore(s))); } catch (e) { return rej(e); }
    t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error);
  });
  const read = (store, id) => wait(db.transaction(store).objectStore(store).get(id));
  function openDB() {
    return new Promise(res => {
      let rq; const late = setTimeout(() => res(null), 5000);
      const done = v => { clearTimeout(late); res(v); };
      try { rq = indexedDB.open('math-strings-free', 1); } catch (e) { return done(null); }
      rq.onupgradeneeded = () => { rq.result.createObjectStore('boards', { keyPath: 'id' }); rq.result.createObjectStore('pics', { keyPath: 'id' }); };
      rq.onsuccess = () => done(rq.result); rq.onerror = () => done(null);
    });
  }
  // older boards were a single page; then pictures move out of the board and into their own place
  function tidyBoard(b) {
    if (!Array.isArray(b.pages)) { b.pages = [{ items: b.items || [], strokes: b.strokes || [] }]; delete b.items; delete b.strokes; }
    if (!b.pages.length) b.pages.push({ items: [], strokes: [] });
    const pics = [];
    b.pages.forEach(pg => {
      pg.items = pg.items || []; pg.strokes = pg.strokes || [];
      if (pg.str && !(Array.isArray(pg.str.probs) && Array.isArray(pg.str.shown) && pg.str.ans)) delete pg.str;
      pg.items.forEach(it => { if (it.src) { if (okPic(it.src)) { it.pic = 'p' + newId(); PICS.set(it.pic, it.src); pics.push(it.pic); } delete it.src; } });
    });
    return pics;
  }
  // a copy with its pictures inside, for files (and for localStorage when that is all there is)
  const packed = b => { const c = JSON.parse(JSON.stringify(b)); c.pages.forEach(pg => pg.items.forEach(it => { if (it.pic) { it.src = PICS.get(it.pic) || ''; delete it.pic; } })); return c; };
  async function loadPics(b) {
    if (!db) return;
    for (const id of picsOf(b)) if (!PICS.has(id)) { const p = await read('pics', id); if (p && okPic(p.src)) PICS.set(id, p.src); }
  }
  const picRow = id => ({ id, src: PICS.get(id), at: Date.now() });
  const chan = window.BroadcastChannel ? new BroadcastChannel('ms-free') : null;
  const saved = ok => A().storageFull(!ok);
  function putBoard(b, newPics) {
    if (!LIST.includes(b)) { const i = LIST.findIndex(x => x.id === b.id); if (i >= 0) LIST[i] = b; else LIST.push(b); }
    if (!db) { const ok = A().store.set('free', LIST.map(packed), true); saved(ok); return Promise.resolve(ok); }
    const at = b.updated; writing++;
    return write(['boards', 'pics'], (bs, ps) => { (newPics || []).forEach(id => ps.put(picRow(id))); bs.put(b); }).finally(() => { writing--; }).then(() => {
      saved(true); if (chan) chan.postMessage({ id: b.id, updated: at });
      const pend = A().store.get('freePending', null); if (pend && pend.id === b.id && pend.updated <= at) localStorage.removeItem('ms.freePending');
      return true;
    }, () => { if (b === B) dirty = true; saved(false); return false; });
  }
  function dropBoard(b) {
    LIST = LIST.filter(x => x !== b);
    if (!db) { saved(A().store.set('free', LIST.map(packed), true)); return; }
    write(['boards'], bs => bs.delete(b.id)).then(() => { if (chan) chan.postMessage({ id: b.id, gone: 1 }); }, () => saved(false));
  }
  // add boards that aren't here yet; a newer copy of one that is here replaces it
  function takeIn(list) {
    const jobs = []; let n = 0;
    list.forEach(b => {
      if (!b || typeof b.id !== 'string' || (!Array.isArray(b.pages) && !Array.isArray(b.items))) return;
      const i = LIST.findIndex(x => x.id === b.id);
      if (i >= 0 && (b.updated || 0) <= (LIST[i].updated || 0)) return;
      const pics = tidyBoard(b); b.name = String(b.name || 'Free board');
      if (i >= 0) LIST[i] = b; else LIST.push(b);
      n++; jobs.push([b, pics]);
    });
    return { n, done: db ? jobs.reduce((p, [b, pics]) => p.then(ok => putBoard(b, pics).then(x => ok && x)), Promise.resolve(true)) : Promise.resolve(saved(A().store.set('free', LIST.map(packed), true))) };
  }
  const start = (async () => {
    db = await openDB();
    const old = A().store.get('free', []), pend = A().store.get('freePending', null);
    if (db) {
      try { LIST = (await wait(db.transaction('boards').objectStore('boards').getAll())) || []; } catch (e) { db = null; }
    }
    if (!db) { LIST = Array.isArray(old) ? old : []; LIST.forEach(tidyBoard); ready = true; return; }
    LIST.forEach(tidyBoard);
    // boards from before the move: the old copy is only let go once every board is safely in its new place
    if (Array.isArray(old) && old.length) {
      const ids = old.map(b => b && b.id), ok = await takeIn(old).done;
      const now = await wait(db.transaction('boards').objectStore('boards').getAllKeys());
      if (ok && ids.every(id => !id || now.includes(id))) localStorage.removeItem('ms.free');
    }
    // the last change before a tab was closed, if it didn't make it into the database in time
    if (pend) { if (await takeIn([pend]).done) localStorage.removeItem('ms.freePending'); }
    ready = true;
    // forget pictures no board uses any more (a day later, so Undo still finds them)
    const used = new Set(LIST.flatMap(picsOf));
    write(['pics'], ps => { ps.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (!used.has(c.value.id) && Date.now() - c.value.at > 864e5) c.delete(); c.continue(); }; }).catch(() => {});
  })().catch(() => { ready = true; });

  // The same board open in two tabs: the other tab picks up each change as it is saved, so neither overwrites the other
  if (chan) chan.onmessage = async e => {
    const { id, updated, gone } = e.data || {};
    if (gone) { if (!B || B.id !== id) LIST = LIST.filter(x => x.id !== id); return; }
    const rec = await read('boards', id).catch(() => null), i = LIST.findIndex(x => x.id === id);
    if (!rec || (i >= 0 && (LIST[i].updated || 0) >= rec.updated)) return;
    await loadPics(rec);
    if (i >= 0) LIST[i] = rec; else LIST.push(rec);
    if (!B || B.id !== id) return;
    // keep something half typed in this tab
    const at = B.page, open = S.editing ? S.editing.id : S.typing, mine = open && PG().items.find(x => x.id === open);
    B = rec; B.page = Math.min(at, B.pages.length - 1); S.undo = []; S.gone = null; S.sel = null; S.editing = null; S.ansFor = null;
    if (S.typing) { S.typing = null; $('#fb-typer').hidden = true; $('#fb-typer').innerHTML = ''; }
    if (mine && String(mine.t || mine.input || '').trim()) { const k = PG().items.findIndex(x => x.id === mine.id); if (k >= 0) PG().items[k] = mine; else PG().items.push(mine); save(); }
    renderDock(); render();
  };

  /* ---------- the list of free boards ---------- */
  function listPage() {
    B = null; S = null;
    document.title = 'Free boards · Math Strings';
    const boards = all().filter(b => !b.lesson).sort((a, b) => (b.updated || 0) - (a.updated || 0));
    const date = b => new Date(b.updated || b.created || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    app.innerHTML = `
    <div class="guide boards-page">
      <div class="ed-head no-print"><a class="btn ghost" href="#/">← Library</a></div>
      <h1>✍️ Free boards <span class="beta" title="Still being worked on">Beta</span></h1>
      <p class="lead">One big page that grows as you write. Type anywhere, put models anywhere, drag them around, and circle, underline or connect ideas with the pen and arrows.</p>
      <div class="ed-head"><a class="btn" href="#/free/lessons">📚 Unit lessons</a><span class="hint">Ready-made boards for each lesson day, with what to type for each slide.</span></div>
      <div class="panel board-new">
        <h2>New free board</h2>
        <label class="field">Name<input id="nf-name" placeholder="e.g. Worksheet 3.2" maxlength="60"></label>
        <label class="field">Problems <span class="hint">(optional: each one starts its own page)</span><textarea id="nf-text" rows="6" placeholder="Paste your problems here, one per line.&#10;For longer problems, leave a blank line between them."></textarea></label>
        <label class="board-check"><input type="checkbox" id="nf-strip" checked> Remove question numbers at the start (1.  2)  Q3:)</label>
        <div class="ed-head"><button class="btn primary" data-f="new">Create and open</button><label class="btn">Open a saved file<input type="file" id="nf-file" accept=".json,application/json" hidden></label></div>
      </div>
      ${boards.length ? `<h2 class="boards-mine">My free boards</h2><div class="run-list">${boards.map(b => `
        <div class="run-row">
          <a class="run-main" href="#/free/${encodeURIComponent(b.id)}"><span class="run-title">${esc(b.name)}</span><span class="run-meta">${(b.pages || [1]).length} page${(b.pages || [1]).length === 1 ? '' : 's'} · ${date(b)}</span></a>
          <span class="run-acts"><a class="btn small primary" href="#/free/${encodeURIComponent(b.id)}">▶ Open</a><button class="btn small" data-f="rename" data-id="${esc(b.id)}">Rename</button><button class="btn small" data-f="copy" data-id="${esc(b.id)}" title="Make a copy to reuse, and keep this one as it is">Copy</button><button class="btn small" data-f="file" data-id="${esc(b.id)}" title="Save this board as a file: a backup, or to open on another computer">Save file</button><button class="icon-btn" data-f="del" data-id="${esc(b.id)}" title="Delete this free board">🗑</button></span>
        </div>`).join('')}</div>` : ''}
      <p class="hint">Free boards save as you go, in this browser on this computer. Open one to pick up where you left off, or <b>Copy</b> it to reuse a lesson and keep the original. <b>Save file</b> makes a backup you can open here or on another computer. <b>Export</b> (under ☰ More on the library page) includes them all.</p>
    </div>`;
    window.scrollTo(0, 0);
    $('#nf-file').onchange = e => { if (e.target.files[0]) openFile(e.target.files[0]); };
    app.onclick = e => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      const list = all(), t = list.find(x => x.id === b.dataset.id);
      if (b.dataset.f === 'new') {
        const nb = blank(), qs = A().parseProblems($('#nf-text').value, $('#nf-strip').checked), name = $('#nf-name').value.trim();
        if (name) nb.name = name.slice(0, 60);
        if (qs.length) nb.pages = qs.map(problemPage);
        putBoard(nb); keepSafe(); A().go('free/' + encodeURIComponent(nb.id));
      }
      else if (b.dataset.f === 'copy' && t) { const cp = JSON.parse(JSON.stringify(t)); Object.assign(cp, { id: newId(), name: (t.name + ' (copy)').slice(0, 60), created: Date.now(), updated: Date.now(), page: 0 }); putBoard(cp); listPage(); A().toast('Copied'); }
      else if (b.dataset.f === 'file' && t) loadPics(t).then(() => A().download(fileName(t), JSON.stringify({ version: 1, strings: [], free: [packed(t)] }))).catch(() => A().toast('That board could not be saved as a file'));
      else if (b.dataset.f === 'rename' && t) { const n = prompt('Name for this free board:', t.name); if (n && n.trim()) { t.name = n.trim().slice(0, 60); t.updated = Date.now(); putBoard(t); listPage(); } }
      else if (b.dataset.f === 'del' && t && confirm(`Delete the free board “${t.name}”? This can't be undone.`)) { dropBoard(t); listPage(); A().toast('Free board deleted'); }
    };
  }
  /* ---------- unit lessons: a ready-made board for each lesson day, built from lessons.json ---------- */
  // lessons.json is made by build.js from the files in lessons/. Each page is described in words
  // (title, lines, answers to cover...) and laid out here, so a lesson file stays easy to edit.
  let UNITS = null;
  const loadUnits = () => UNITS ? Promise.resolve(UNITS) : fetch('lessons.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(j => { UNITS = Array.isArray(j.units) ? j.units : []; A().store.set('lessons', UNITS); return UNITS; })
    .catch(() => (UNITS = A().store.get('lessons', null) || []));
  const lessonName = (u, l) => l.n ? `Lesson ${l.n} · ${l.title}` : l.title;
  const dayId = (u, l, d) => `lesson.${u.id}.${l.id}.d${d + 1}`;
  const hashOf = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const toolName = (u, t) => { const n = (u.tools || {})[t]; return n ? n[0] + (n[1] ? ` (${n[1]})` : '') : (TOOL[t] ? TOOL[t].name : t); };
  const GREY = '#5b6475';

  // one lesson page, laid out on the 1600-wide board: covers hide the answers until tapped
  function lessonLayout(p) {
    const items = [], X = 70, ch = (s, fs) => (s.startsWith('`') ? 0.6 : 0.56) * fs * s.length;
    let y = 36;
    const rows = (s, fs, w) => Math.max(1, Math.ceil(ch(s, fs) / w));
    const text = (t, fs, c, x = X, w = W - x - 140) => {
      const h = Math.round(t.split('\n').reduce((n, s) => n + rows(s, fs, w), 0) * fs * 1.3);
      const it = { id: newId(), k: 'text', x, y, fs, c, t }; items.push(it); return h;
    };
    const block = (lines, fs, c, gap = 22) => { if (!lines || !lines.length) return 0; const top = y; y += text(lines.join('\n'), fs, c) + gap; return y - top; };
    const cover = (top, h) => items.push({ id: newId(), k: 'cover', x: 46, y: Math.round(top - 14), w: W - 92, h: Math.round(h + 6) });
    if (p.ctx) y += text(p.ctx, 26, GREY) + 14;
    y += text(p.title, 56, COLORS[1]) + 26;
    const fs = p.small ? 34 : 40;
    // lines: "## " starts a small heading (from yesterday's boards on Day 2)
    let run = [];
    const flushRun = () => { block(run, fs, COLORS[0], 14); run = []; };
    (p.lines || []).forEach(l => { if (l.startsWith('## ')) { flushRun(); y += 6; y += text(l.slice(3), 30, GREY) + 6; } else run.push(l); });
    flushRun();
    if (p.grid && p.grid.length) {
      y += 10;
      for (let i = 0; i < p.grid.length; i += 2) {
        const pair = p.grid.slice(i, i + 2), gw = 700;
        const h = Math.max(...pair.map((g, k) => { const it = { id: newId(), k: 'text', x: X + k * 760, y, fs: 44, c: COLORS[0], t: g }; items.push(it); return rows(g, 44, gw) * 44 * 1.3; }));
        y += Math.round(h) + 30;
      }
    }
    if (p.after) y += text(p.after, 36, COLORS[0]) + 22;
    if (p.try) y += text(p.try, 40, COLORS[2]) + 18;
    if (p.hide && p.hide.length) { const top = y; const h = block(p.hide, 40, COLORS[0], 30); cover(top, h - 30); }
    if (p.land) { y += 6; const top = y; const h = text(p.land, 38, COLORS[3]); y += h + 30; cover(top, h); }
    (p.models || []).forEach(([type, input], k) => items.push({ id: newId(), k: 'model', type, input, x: X + k * 780, y: y + 10, w: 720, fit: 1 }));
    return { items, strokes: [] };
  }
  function lessonBoard(u, l, d) {
    const day = l.days[d], v = hashOf(JSON.stringify(day.pages));
    return { id: dayId(u, l, d), name: `U${u.unit} ${l.n ? 'L' + l.n : l.title} ${day.name}`.slice(0, 60), lesson: { u: u.id, l: l.id, d, v }, created: Date.now(), updated: Date.now(), pages: day.pages.map(lessonLayout), page: 0 };
  }
  function openDay(u, l, d, fresh) {
    const id = dayId(u, l, d), had = all().find(x => x.id === id);
    if (!had || fresh) { const b = lessonBoard(u, l, d); if (had) { const i = LIST.indexOf(had); if (i >= 0) LIST[i] = b; } putBoard(b); keepSafe(); }
    A().go('free/' + encodeURIComponent(id));
  }
  function findLesson(key) {
    const [uid, lid] = String(key).split(':'), u = (UNITS || []).find(x => x.id === uid), l = u && u.lessons.find(x => x.id === lid);
    return u && l ? { u, l } : null;
  }
  const strChips = list => `<div class="lesson-strs">${list.map(s => `<a class="btn small" href="#/present/${encodeURIComponent(s.id)}">${esc(s.title)}</a>`).join('')}</div>`;

  function unitsPage() {
    B = null; S = null;
    document.title = 'Lessons · Math Strings';
    if (!UNITS) { app.innerHTML = '<div class="guide"><p class="lead">Opening the lessons…</p></div>'; const h = location.hash; loadUnits().then(() => { if (location.hash === h) unitsPage(); }); return; }
    app.onclick = null;
    app.innerHTML = `
    <div class="guide boards-page">
      <div class="ed-head no-print"><a class="btn ghost" href="#/free">← Free boards</a></div>
      <h1>📚 Lessons <span class="beta" title="Still being worked on">Beta</span></h1>
      ${UNITS.length ? UNITS.map(u => `
        <h2>Grade ${u.grade} · Unit ${u.unit} · ${esc(u.title)}</h2>
        <div class="run-list">${u.lessons.map(l => `
          <div class="run-row"><a class="run-main" href="#/free/lesson:${u.id}:${l.id}"><span class="run-title">${esc(lessonName(u, l))}</span><span class="run-meta">${l.days.map(d => esc(d.name)).join(' · ')}${l.strings.length ? ` · ${l.strings.length} string${l.strings.length === 1 ? '' : 's'}` : ''}</span></a>
            <span class="run-acts"><a class="btn small primary" href="#/free/lesson:${u.id}:${l.id}">Open</a></span></div>`).join('')}</div>
        ${u.bank && u.bank.length ? `<h2 class="boards-mine">Unit ${u.unit} strings</h2><p class="hint">Every string for the unit, in the order of the lessons. Use one whenever you have the time; they aren't tied to a day.</p>${strChips(u.bank)}` : ''}`).join('') : '<p class="lead">No lessons yet.</p>'}
    </div>`;
    window.scrollTo(0, 0);
  }

  function lessonPage(key) {
    B = null; S = null;
    if (!UNITS) { app.innerHTML = '<div class="guide"><p class="lead">Opening the lesson…</p></div>'; const h = location.hash; loadUnits().then(() => { if (location.hash === h) lessonPage(key); }); return; }
    const f = findLesson(key); if (!f) return unitsPage();
    const { u, l } = f, i = u.lessons.indexOf(l), prev = u.lessons[i - 1], next = u.lessons[i + 1];
    document.title = lessonName(u, l) + ' · Math Strings';
    const dayRow = (d, k) => {
      const b = all().find(x => x.id === dayId(u, l, k)), newer = b && b.lesson && b.lesson.v !== hashOf(JSON.stringify(d.pages));
      const when = b ? new Date(b.updated || b.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
      return `<div class="run-row"><a class="run-main" href="#" data-l="day" data-d="${k}"><span class="run-title">${esc(d.name)}</span><span class="run-meta">${d.pages.length} pages${b ? ` · your board, last opened ${when}` : ''}${newer ? ' · <b>a newer version is ready (Start fresh)</b>' : ''}</span></a>
        <span class="run-acts"><button class="btn small primary" data-l="day" data-d="${k}">▶ ${b ? 'Continue' : 'Open'}</button>${b ? `<button class="btn small" data-l="fresh" data-d="${k}" title="Throw away what you wrote on this board and start from the lesson again">Start fresh</button>` : ''}</span></div>`;
    };
    const plan = (d) => `<h3>${esc(d.name)}</h3><ol class="lesson-plan">${d.pages.map(p => `<li><b>${esc(p.title)}</b>${p.plan ? `<div class="lp-say">${esc(p.plan)}</div>` : ''}${(p.build || []).length ? `<div class="lp-build">${p.build.map(([t, inp]) => `<span class="lp-tool">${esc(toolName(u, t))}</span> <code>${esc(inp)}</code>`).join('<br>')}</div>` : ''}${p.land ? `<div class="lp-land">Land: ${esc(p.land.replace(/^Write it down:\s*/, ''))}</div>` : ''}</li>`).join('')}</ol>`;
    app.innerHTML = `
    <div class="guide boards-page lesson-page">
      <div class="ed-head no-print"><a class="btn ghost" href="#/free/lessons">← Unit ${u.unit} lessons</a><span class="spacer"></span>${prev ? `<a class="btn small" href="#/free/lesson:${u.id}:${prev.id}">‹ ${esc(prev.n ? 'Lesson ' + prev.n : prev.title)}</a>` : ''}${next ? `<a class="btn small" href="#/free/lesson:${u.id}:${next.id}">${esc(next.n ? 'Lesson ' + next.n : next.title)} ›</a>` : ''}</div>
      <p class="print-title">Grade ${u.grade} · Unit ${u.unit} · ${esc(u.title)}</p>
      <h1>${esc(lessonName(u, l))}</h1>
      <div class="run-list no-print">${l.days.map(dayRow).join('')}</div>
      ${l.strings.length ? `<h2 class="no-print">Strings for this lesson</h2><p class="hint no-print">Separate from the days: run one when you have the time.</p><div class="no-print">${strChips(l.strings)}</div>` : ''}
      <div class="ed-head"><h2>What to type, page by page</h2><span class="spacer"></span><button class="btn small no-print" data-l="print">🖨 Print</button></div>
      <p class="hint">Each page of the board is one slide. Tap a striped cover to show what is under it. Press Esc on the board to come back here. To build an idea live, press M on the board (or ＋ Model), pick the tool and type what is shown here.</p>
      ${l.days.map(plan).join('')}
    </div>`;
    window.scrollTo(0, 0);
    app.onclick = e => {
      const b = e.target.closest('[data-l]'); if (!b) return;
      e.preventDefault();
      if (b.dataset.l === 'print') return window.print();
      const k = +b.dataset.d;
      if (b.dataset.l === 'day') openDay(u, l, k, false);
      else if (b.dataset.l === 'fresh' && confirm(`Start ${l.days[k].name} fresh? What you wrote on that board is replaced by the lesson as it is now.`)) openDay(u, l, k, true);
    };
  }

  const fileName = b => 'free-board-' + (b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board') + '.json';
  // ask the browser not to clear the boards when the disk runs low (Chrome and Edge decide quietly; Firefox would pop up a question)
  const keepSafe = () => { try { if (navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent)) navigator.storage.persist(); } catch (e) {} };
  function openFile(f) {
    f.text().then(txt => {
      const j = JSON.parse(txt), list = Array.isArray(j.free) ? j.free : [];
      if (!list.length) { A().toast('There are no free boards in that file'); return; }
      const { n } = takeIn(list); listPage();
      A().toast(n ? `Added ${n} free board${n === 1 ? '' : 's'}` : 'You already have this board, and your copy is the same or newer', 4000);
    }).catch(() => A().toast('That file could not be opened'));
  }
  const blank = () => ({ id: newId(), name: 'Free board ' + A().today(), created: Date.now(), updated: Date.now(), pages: [{ items: [], strokes: [] }], page: 0 });
  // a page that starts with a problem written at the top
  const problemPage = q => ({ items: [{ id: newId(), k: 'text', x: 60, y: 40, fs: q.length > 120 ? 36 : 44, c: COLORS[0], t: q }], strokes: [] });

  /* ---------- the board ---------- */
  function open(id) {
    if (!ready) { app.innerHTML = '<div class="guide"><p class="lead">Opening your boards…</p></div>'; const h = location.hash; start.then(() => { if (location.hash === h) open(id); }); return; }
    if (B) { if (S && S.editing) finishText(); flush(); }
    if (!id) return listPage();
    if (id === 'lessons') return unitsPage();
    if (id.startsWith('lesson:')) return lessonPage(id.slice(7));
    B = all().find(x => x.id === id);
    if (!B) return listPage();
    B.page = Math.min(Math.max(+B.page || 0, 0), B.pages.length - 1);
    S = { mode: 'move', color: COLORS[0], sel: null, undo: [], gone: null, typing: null, editing: null, ansFor: null, picker: false, menu: false };
    document.title = B.name + ' · Math Strings';
    app.onclick = app.oninput = app.onchange = app.onkeydown = null;
    app.innerHTML = `
      <div class="fb mode-move">
        <div class="fb-scroll" id="fb-scroll"><div class="fb-page" id="fb-page"><div class="fb-layer" id="fb-layer"></div></div></div>
        <button class="edge-btn edge-prev" data-c="prev" aria-label="Previous page" title="Previous page (←)">‹</button>
        <button class="edge-btn edge-next" data-c="next" aria-label="Next page" title="Next page (→)">›</button>
        <button class="fb-showdock" data-c="dock" title="Show the toolbar (L)">⌃ Tools</button>
        <div class="fb-corner">
          <button class="btn small" id="fb-skip" data-c="skipopt" hidden title="The next problem is optional">Skip next</button>
          <span id="fb-timer" hidden>${A().timerHTML.replace(' (T)', '')}</span>
          <span class="clean-pos" id="fb-pos"></span>
          <button class="fb-cbtn" data-c="menu" title="Menu">⋯</button>
          <div class="fb-menu" id="fb-menu" hidden>
${B.lesson ? `<a href="#/free/lesson:${esc(B.lesson.u)}:${esc(B.lesson.l)}">📚 Back to the lesson</a>` : ''}
            <a href="#/free">✍️ All my free boards</a>
            <button data-c="new">＋ New free board</button>
            <button data-c="rename">✎ Rename this board</button>
            <hr>
            <button data-c="addstring">＋ Add a string</button>
            <button data-c="addpage">＋ New blank page (next to this one)</button>
            <button data-c="duppage">⧉ Duplicate this page</button>
            <button data-c="lineup">▤ Line up the models</button>
            <button data-c="delpage">🗑 Delete this page</button>
            <button data-c="print">🖨 Print or save as PDF</button>
            <button data-c="dock">⌨ Hide the toolbar (L)</button>
            <a href="#/">⌂ Back to the library</a>
          </div>
        </div>
        <div class="fb-typer" id="fb-typer" hidden></div>
        <div class="fb-picker" id="fb-picker" hidden>${TOOLS.filter(t => !t.retired).map(t => `<button data-tool="${t.id}"><span class="ico">${t.icon}</span>${esc(t.short || t.name)}${t.fkey || t.letter || t.key ? `<kbd class="tk">${(t.fkey || t.letter || t.key).toUpperCase()}</kbd>` : ''}</button>`).join('')}</div>
        <div class="fb-dock" id="fb-dock"></div>
      </div>`;
    S.dockHidden = !!A().store.get('freeDockHidden', false);
    renderDock(); render();
    { const b = B; if (picsOf(b).some(p => !PICS.has(p))) loadPics(b).then(() => { if (B === b) render(); }).catch(() => {}); }
    $('.fb').addEventListener('click', chromeClick);
    // picking a colour while typing keeps you typing
    $('.fb').addEventListener('mousedown', e => { if (S.editing && e.target.closest('[data-color]')) e.preventDefault(); });
    $('.fb').addEventListener('wheel', swipeWheel, { passive: false });
    document.documentElement.style.overscrollBehaviorX = 'none'; // a two-finger swipe never triggers the browser's Back
    setupPointer();
    $('#fb-scroll').onscroll = placeColumn;
    A().timer.reset();
    document.onkeydown = keys;
    window.onresize = () => { if (S) render(); };
  }

  const scale = () => { const sc = $('#fb-scroll'); return sc ? sc.clientWidth / W : 1; };

  function renderDock() {
    const d = $('#fb-dock'); if (!d) return;
    const m = (k) => `<button class="fb-tool${S.mode === k ? ' on' : ''}" data-mode="${k}" title="${MODES[k][1]} (${MODES[k][2]})"><span class="ico">${MODES[k][0]}</span>${MODES[k][1]}</button>`;
    d.innerHTML = `${m('move')}${m('text')}<button class="fb-tool${S.picker ? ' on' : ''}" data-c="picker" title="Put a model on the board (M)"><span class="ico">＋</span>Model</button>
      <span class="fb-sep"></span>${m('pen')}${m('hl')}${m('arrow')}${m('erase')}${m('cover')}
      <span class="fb-colors${['pen', 'arrow', 'text'].includes(S.mode) ? '' : ' dim'}">${COLORS.map(c => `<button class="swatch${S.color === c ? ' sel' : ''}" data-color="${c}" style="background:${c}" title="Colour"></button>`).join('')}</span>
      <span class="fb-sep"></span><button class="fb-tool" data-c="undo" title="Undo (Ctrl+Z)"><span class="ico">↶</span>Undo</button>`;
    $('.fb').className = 'fb mode-' + S.mode + (S.dockHidden ? ' dock-hidden' : '') + (PG().str ? ' has-str' : '');
    const n = B.pages.length, pos = $('#fb-pos');
    if (pos) pos.textContent = n > 1 ? `${B.page + 1} / ${n}` : '';
    $('.edge-prev').hidden = B.page <= 0;
    const last = B.page >= n - 1, nx = $('.edge-next');
    const st = PG().str, more = st && st.next < st.probs.length;
    nx.title = more ? 'Next problem (→)' : last ? 'New blank page (→)' : 'Next page (→)'; nx.textContent = last && !more ? '+' : '›';
    // the timer (and Skip, when the next problem is optional) only show on a string page
    $('#fb-timer').hidden = !st; $('#fb-skip').hidden = !(more && st.next && st.probs[st.next].optional);
  }
  function setMode(k) {
    if (S.editing) finishText();
    if (S.typing) closeTyper();
    S.mode = k; S.picker = false; if (k !== 'move') S.sel = null;
    $('#fb-picker').hidden = true; renderDock(); render();
  }

  // the page is always one screen taller than what is on it, so there is room to keep going
  function pageHeight() {
    const sc = scale(), view = ($('#fb-scroll').clientHeight || 800) / sc;
    let bottom = 0;
    PG().items.forEach(it => { const el = document.querySelector(`.fb-item[data-id="${it.id}"]`); bottom = Math.max(bottom, it.y + (el ? el.offsetHeight : 200)); });
    PG().strokes.forEach(st => { if (!st.col) st.pts.forEach(p => { bottom = Math.max(bottom, p[1]); }); });
    return Math.max(view, columnHeight() + 40, bottom + view * 0.8);
  }

  function itemHTML(it) {
    const sel = S.sel === it.id;
    let body = '';
    // a line that starts with ` is code: typed as it is, in a typewriter font, with its indents
    if (it.k === 'text') body = `<div class="fb-words">${String(it.t || '').split('\n').map(l => `<div>${l.startsWith('`') ? `<code class="fb-code">${esc(l.slice(1)) || '&nbsp;'}</code>` : l.trim() ? A().exprHTML(l) : '&nbsp;'}</div>`).join('')}</div>`;
    else if (it.k === 'model' && !String(it.input || '').trim()) body = '<div class="fb-blank"></div>';
    else if (it.k === 'model') body = A().modelSVG({ type: it.type, input: it.input, labels: it.labels || {}, hidden: it.hidden || [] }).html;
    else if (it.k === 'img') body = PICS.has(it.pic) ? `<img src="${PICS.get(it.pic)}" alt="" draggable="false">` : '<div class="fb-blank"></div>';
    else if (it.k === 'cover' && it.open) body = '<button class="fb-cv" data-cv="1" title="Cover it again">▬</button>';
    const style = it.k === 'cover' ? `left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px` : it.k === 'text' ? `left:${it.x}px;top:${it.y}px;font-size:${it.fs || 44}px;color:${it.c || COLORS[0]};max-width:${Math.max(200, W - it.x - 140)}px` : `left:${it.x}px;top:${it.y}px;width:${it.w}px`;
    return `<div class="fb-item fb-${it.k}${it.k === 'cover' && it.open ? ' open' : ''}${sel ? ' sel' : ''}${S.typing === it.id ? ' typing' : ''}" data-id="${it.id}" style="${style}">${body}
      ${it.pn != null && PG().str && PG().str.shown.includes(it.pn) ? `<span class="fb-pn">${PG().str.shown.indexOf(it.pn) + 1}</span>` : ''}${sel ? `<button class="fb-x" data-x="1" title="Remove (Delete)">✕</button><span class="fb-h" data-h="1" title="Drag to resize"></span>` : ''}</div>`;
  }
  function strokeSVG(st, i) {
    const pts = st.pts;
    if (st.arrow) {
      const [a, b] = [pts[0], pts[pts.length - 1]], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 26;
      const h1 = [b[0] - L * Math.cos(ang - 0.45), b[1] - L * Math.sin(ang - 0.45)], h2 = [b[0] - L * Math.cos(ang + 0.45), b[1] - L * Math.sin(ang + 0.45)];
      return `<path data-s="${i}" d="M${a[0]} ${a[1]} L${b[0]} ${b[1]} M${h1[0].toFixed(1)} ${h1[1].toFixed(1)} L${b[0]} ${b[1]} L${h2[0].toFixed(1)} ${h2[1].toFixed(1)}" stroke="${st.c}" stroke-width="${st.w}"/>`;
    }
    return `<path data-s="${i}" d="${pathD(pts)}" stroke="${st.c}" stroke-width="${st.w}"${st.o ? ` stroke-opacity="${st.o}" class="hl"` : ''}/>`;
  }
  function pathD(pts) {
    if (pts.length < 3) return `M${pts[0][0]} ${pts[0][1]} L${pts[pts.length - 1][0] + 0.1} ${pts[pts.length - 1][1]}`;
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += ` Q${pts[i][0]} ${pts[i][1]} ${mx.toFixed(1)} ${my.toFixed(1)}`; }
    const l = pts[pts.length - 1]; return d + ` L${l[0]} ${l[1]}`;
  }

  function render() {
    const layer = $('#fb-layer'); if (!layer || !B) return;
    const sc = scale();
    const inkOf = on => PG().strokes.map((st, i) => !st.o === !on && !st.col ? strokeSVG(st, i) : '').join('');
    // highlighter sits on its own layer that blends like a real highlighter; pen and arrows go on top
    const hl = inkOf(1), ink = inkOf(0);
    // covers sit on top of everything, pen marks included
    layer.innerHTML = `${PG().str ? columnHTML() : ''}${PG().items.filter(it => it.k !== 'cover').map(itemHTML).join('')}<svg class="fb-ink fb-under" id="fb-under">${hl}</svg><svg class="fb-ink" id="fb-ink">${ink}</svg>${PG().items.filter(it => it.k === 'cover').map(itemHTML).join('')}`;
    fitColumn(); drawColumnInk();
    fitModels();
    sizePage(sc);
    // the + on the right edge (a new page) shows once the last page has something on it
    const nx = $('.edge-next'); if (nx) nx.hidden = B.page >= B.pages.length - 1 && isBlank(PG());
    if (S.editing) placeEditor();
    if (S.ansFor != null) openAnswer();
  }
  function sizePage(sc) {
    sc = sc || scale();
    const H = Math.ceil(pageHeight()), layer = $('#fb-layer');
    layer.style.cssText = `width:${W}px;height:${H}px;transform:scale(${sc})`;
    $('#fb-page').style.height = H * sc + 'px';
    placeColumn();
    layer.querySelectorAll(':scope > svg.fb-ink').forEach(s => { s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', W); s.setAttribute('height', H); });
  }
  function rerenderItem(it) {
    const el = document.querySelector(`.fb-item[data-id="${it.id}"]`);
    if (el) { el.outerHTML = itemHTML(it); fitModels(it.id); } else render();
  }

  // Each model's bubble hugs the drawing: the empty margins the tool leaves around it are trimmed off.
  // it.w stays the width of the tool's whole drawing, so a model keeps its size and the bubble grows
  // as more is typed. Models saved before this (no it.fit) move by the trimmed margin once, so they
  // stay under any pen marks drawn on them.
  function fitModels(only) {
    let moved = false;
    PG().items.forEach(it => {
      if (it.k !== 'model' || (only && it.id !== only)) return;
      const el = document.querySelector(`.fb-item[data-id="${it.id}"]`); if (!el) return;
      el.dataset.r = '';
      const svg = el.querySelector('svg.model-svg');
      if (!svg) { if (el.querySelector('.typed-raw')) { el.style.width = 'max-content'; el.style.maxWidth = it.w + 'px'; } return; }
      const vb = svg.viewBox.baseVal, vw = vb.width;
      let x0, y0, x1, y1;
      try {
        const fo = svg.querySelector('foreignObject');
        if (svg.querySelector('svg')) {
          // steps in one box: measure every part that is drawn, the words of any written step included
          const s = svg.getBoundingClientRect(), k = vw / s.width, rg = document.createRange();
          x0 = y0 = Infinity; x1 = y1 = -Infinity;
          const add = c => { if (!c.width && !c.height) return; x0 = Math.min(x0, c.left); x1 = Math.max(x1, c.right); y0 = Math.min(y0, c.top); y1 = Math.max(y1, c.bottom); };
          svg.querySelectorAll('line, path, rect, circle, ellipse, polygon, polyline, text, image').forEach(n => { if (!n.closest('defs, marker, clipPath, pattern, mask, foreignObject')) add(n.getBoundingClientRect()); });
          svg.querySelectorAll('foreignObject .wline').forEach(l => { rg.selectNodeContents(l); [...rg.getClientRects()].forEach(add); });
          if (x1 < x0) return;
          x0 = (x0 - s.left) * k; x1 = (x1 - s.left) * k; y0 = (y0 - s.top) * k; y1 = (y1 - s.top) * k;
        } else if (fo) {
          // typed words: measure the words themselves, not the full-width box around them
          const s = svg.getBoundingClientRect(), k = vw / s.width, rg = document.createRange();
          x0 = y0 = Infinity; x1 = y1 = -Infinity;
          fo.querySelectorAll('.wline').forEach(l => { rg.selectNodeContents(l); [...rg.getClientRects()].forEach(c => { if (!c.width) return; x0 = Math.min(x0, c.left); x1 = Math.max(x1, c.right); y0 = Math.min(y0, c.top); y1 = Math.max(y1, c.bottom); }); });
          if (x1 < x0) return;
          x0 = (x0 - s.left) * k; x1 = (x1 - s.left) * k; y0 = (y0 - s.top) * k; y1 = (y1 - s.top) * k;
        } else {
          const bb = svg.getBBox(); if (!bb.width) return;
          x0 = bb.x; y0 = bb.y; x1 = bb.x + bb.width; y1 = bb.y + bb.height;
        }
      } catch (e) { return; }
      const pad = 14; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
      const r = (x1 - x0) / vw, f = it.w / vw;
      svg.setAttribute('viewBox', `${x0.toFixed(1)} ${y0.toFixed(1)} ${(x1 - x0).toFixed(1)} ${(y1 - y0).toFixed(1)}`);
      svg.setAttribute('width', (x1 - x0).toFixed(1)); svg.setAttribute('height', (y1 - y0).toFixed(1));
      el.dataset.r = r; el.style.width = Math.round(it.w * r) + 'px';
      if (!it.fit) { it.fit = 1; it.x = Math.round(it.x + x0 * f); it.y = Math.round(it.y + y0 * f); el.style.left = it.x + 'px'; el.style.top = it.y + 'px'; moved = true; }
    });
    if (moved) save();
  }

  /* ---------- pointer: drawing, dragging, resizing, placing text ---------- */
  function setupPointer() {
    const page = $('#fb-page');
    const pt = e => { const r = $('#fb-layer').getBoundingClientRect(), sc = scale(); return [+((e.clientX - r.left) / sc).toFixed(1), +((e.clientY - r.top) / sc).toFixed(1)]; };
    let act = null, pid = null, ptype = '', seen = 0;
    page.onpointerdown = e => {
      if (e.button > 0) return;
      if (S.editing && e.target.closest('.fb-editor')) return;
      // one finger or pen at a time: a palm (or second finger) landing mid-stroke is ignored, and a pen takes over
      // from a palm that landed first. (3 seconds without a move means the first touch was lost: finish it and carry on.)
      if (act && pid !== e.pointerId && Date.now() - seen < 3000) {
        if (!(e.pointerType === 'pen' && ptype === 'touch' && act.kind === 'draw')) { e.preventDefault(); return; }
        act.path.remove(); act = null;
      } else if (act) finish();
      pid = e.pointerId; ptype = e.pointerType; seen = Date.now();
      const p = pt(e), itemEl = e.target.closest('.fb-item'), it = itemEl && PG().items.find(x => x.id === itemEl.dataset.id);
      if (S.picker) { S.picker = false; $('#fb-picker').hidden = true; renderDock(); }
      // the string's column: tap a problem to go back to it, an answer to circle it or cross it out
      if ((S.mode === 'move' || S.mode === 'text') && e.target.closest('.fb-col')) {
        if (e.target.closest('.fb-ansin')) return;
        e.preventDefault(); tapColumn(e.target, e.altKey); return;
      }
      // covers: the small tab on an uncovered panel covers it again; a tap on a panel uncovers it
      if (e.target.closest('[data-cv]') && it) { e.preventDefault(); toggleCover(it); return; }
      if (it && it.k === 'cover' && (S.mode === 'cover' || S.mode === 'text')) { e.preventDefault(); toggleCover(it); return; }
      if (S.mode === 'cover') {
        e.preventDefault(); page.setPointerCapture(e.pointerId);
        const el = document.createElement('div'); el.className = 'fb-item fb-cover'; $('#fb-layer').appendChild(el);
        act = { kind: 'cover', p, el }; return;
      }
      if (S.mode === 'pen' || S.mode === 'hl' || S.mode === 'arrow') {
        e.preventDefault(); page.setPointerCapture(e.pointerId);
        const st = S.mode === 'hl' ? { c: HL, w: 26, o: 0.45, pts: [p] } : { c: S.color, w: S.mode === 'arrow' ? 5 : 4, pts: [p], ...(S.mode === 'arrow' ? { arrow: 1 } : {}) };
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        $(st.o ? '#fb-under' : '#fb-ink').appendChild(path);
        act = { kind: 'draw', st, path };
        return;
      }
      if (S.mode === 'erase') { e.preventDefault(); page.setPointerCapture(e.pointerId); act = { kind: 'erase', done: false }; eraseAt(e, act); return; }
      if (S.mode === 'text') {
        e.preventDefault();
        if (S.editing) finishText();
        if (it && it.k === 'text') return editText(it);
        remember(); const nt = { id: newId(), k: 'text', x: p[0], y: p[1] - 24, fs: 44, c: S.color, t: '' };
        PG().items.push(nt); render(); return editText(nt, true);
      }
      // move mode
      if (S.editing) finishText();
      if (!it) { if (S.sel) { S.sel = null; render(); } return; }
      if (e.target.closest('[data-x]')) { e.preventDefault(); removeItem(it); return; }
      if (S.typing && S.typing !== it.id) closeTyper();
      e.preventDefault();
      // a second click on the same thing opens it for changes (text to retype, a model to change)
      const now = Date.now();
      if (S.sel === it.id && S.lastTap && S.lastTap.id === it.id && now - S.lastTap.t < 450) { if (S.lastTap.undo) S.lastTap.undo(); S.lastTap = null; if (it.k === 'text') return editText(it); if (it.k === 'model') return openTyper(it); }
      S.lastTap = { id: it.id, t: now };
      page.setPointerCapture(e.pointerId);
      const wasSel = S.sel === it.id || it.k === 'cover';
      if (S.sel !== it.id) { const was = PG().items.find(x => x.id === S.sel); S.sel = it.id; if (was) rerenderItem(was); rerenderItem(it); }
      const el = document.querySelector(`.fb-item[data-id="${it.id}"]`);
      const box = { x: it.x, y: it.y, w: el.offsetWidth, h: el.offsetHeight };
      // pen marks drawn on top of this item travel (and grow or shrink) with it
      const pad = 30, inside = st => st.pts.every(q => q[0] >= box.x - pad && q[0] <= box.x + box.w + pad && q[1] >= box.y - pad && q[1] <= box.y + box.h + pad);
      const marks = it.k === 'cover' ? [] : PG().strokes.filter(st => !st.col && inside(st)).map(st => [st, st.pts.map(q => q.slice())]);
      if (e.target.closest('[data-h]')) { act = { kind: 'resize', it, p, w: it.w || box.w, h: it.h, fs: it.fs || 44, bw: box.w, marks, before: snapshot() }; return; }
      const cell = it.k === 'model' && e.target.closest('.cell-toggle'), lab = it.k === 'model' && wasSel && e.target.closest('[data-edit]');
      act = { kind: 'drag', it, p, cell: cell && cell.dataset.cell, lab: lab && lab.dataset.edit, x: it.x, y: it.y, marks, before: snapshot(), moved: false, wasSel };
    };
    page.onpointermove = e => {
      if (!act || e.pointerId !== pid) return;
      seen = Date.now();
      if (act.kind === 'erase') return eraseAt(e, act);
      const p = pt(e);
      if (act.kind === 'cover') { act.last = p; const r = coverRect(act.p, p); Object.assign(act.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); return; }
      if (act.kind === 'draw') {
        const pts = act.st.pts, l = pts[pts.length - 1];
        if (act.st.arrow) { pts[1] = p; } else { if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 2) return; pts.push(p); }
        const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); tmp.innerHTML = strokeSVG(act.st, -1);
        const np = tmp.firstChild; act.path.replaceWith(np); act.path = np;
        return;
      }
      const dx = p[0] - act.p[0], dy = p[1] - act.p[1];
      const el = document.querySelector(`.fb-item[data-id="${act.it.id}"]`);
      if (act.kind === 'drag') {
        if (!act.moved && Math.hypot(dx, dy) < 3) return;
        act.moved = true;
        act.it.x = Math.round(Math.max(PG().str ? COL + 16 : 0, Math.min(W - 40, act.x + dx))); act.it.y = Math.round(Math.max(0, act.y + dy));
        // a model dragged near another model's top lines up with it
        if (act.it.k !== 'text' && act.it.k !== 'cover') { const near = PG().items.filter(o => o !== act.it && o.k !== 'text' && o.k !== 'cover' && Math.abs(o.y - act.it.y) < 18).sort((a, b) => Math.abs(a.y - act.it.y) - Math.abs(b.y - act.it.y))[0]; if (near) act.it.y = near.y; }
        if (el) { el.style.left = act.it.x + 'px'; el.style.top = act.it.y + 'px'; }
        const mx = act.it.x - act.x, my = act.it.y - act.y;
        if (act.marks.length) { act.marks.forEach(([st, orig]) => { st.pts = orig.map(q => [+(q[0] + mx).toFixed(1), +(q[1] + my).toFixed(1)]); }); redrawInk(); }
      } else if (act.kind === 'resize') {
        const k = Math.max(0.2, (act.bw + dx) / act.bw);
        if (act.it.k === 'cover') { act.it.w = Math.round(Math.max(40, act.w + dx)); act.it.h = Math.round(Math.max(30, act.h + dy)); if (el) { el.style.width = act.it.w + 'px'; el.style.height = act.it.h + 'px'; } return; }
        if (act.it.k === 'text') { act.it.fs = Math.round(Math.max(16, Math.min(200, act.fs * k))); if (el) el.style.fontSize = act.it.fs + 'px'; }
        else { act.it.w = Math.round(Math.max(120 / (+el.dataset.r || 1), Math.min(W, act.w * k))); if (el) el.style.width = Math.round(act.it.w * (+el.dataset.r || 1)) + 'px'; }
        const f = act.it.k === 'text' ? act.it.fs / act.fs : act.it.w / act.w, ox = act.it.x, oy = act.it.y;
        if (act.marks.length) { act.marks.forEach(([st, orig]) => { st.pts = orig.map(q => [+(ox + (q[0] - ox) * f).toFixed(1), +(oy + (q[1] - oy) * f).toFixed(1)]); }); redrawInk(); }
      }
    };
    page.onpointerup = page.onpointercancel = page.onlostpointercapture = e => { if (e.pointerId === pid) finish(); };
    const finish = () => {
      if (!act) return;
      const a = act; act = null;
      if (a.kind === 'cover') {
        const r = coverRect(a.p, a.last || a.p); a.el.remove();
        if (r.w >= 30 && r.h >= 30) { remember(); PG().items.push({ id: newId(), k: 'cover', x: r.x, y: r.y, w: r.w, h: r.h }); save(); render(); }
        return;
      }
      if (a.kind === 'draw') {
        const st = a.st;
        if (st.arrow && (st.pts.length < 2 || Math.hypot(st.pts[1][0] - st.pts[0][0], st.pts[1][1] - st.pts[0][1]) < 12)) { render(); return; }
        remember();
        // marks on the string's column stay with it as the page scrolls
        if (PG().str && st.pts[0][0] <= COL && (st.arrow ? st.pts[1][0] <= COL : st.pts.every(q => q[0] <= COL + 80))) { const o = rowFor(st.pts.reduce((t, q) => t + q[1], 0) / st.pts.length - colTop); if (o) { st.col = 1; st.row = o.n; st.pts = st.pts.map(q => [q[0], +(q[1] - colTop - o.y).toFixed(1)]); } }
        PG().strokes.push(st); save(); render();
      } else if (a.kind === 'erase') { if (a.done) save(); }
      else if (a.kind === 'drag' || a.kind === 'resize') {
        if (a.kind === 'drag' && !a.moved && a.it.k === 'cover' && a.wasSel) toggleCover(a.it);
        else if (a.kind === 'drag' && !a.moved && a.cell && (a.wasSel || (a.it.hidden || []).includes(a.cell))) toggleCell(a.it, a.cell);
        else if (a.kind === 'drag' && !a.moved && a.lab) rewordLabel(a.it, a.lab);
        else if (a.kind === 'resize' || a.moved) { S.undo.push(a.before); save(); render(); }
      }
    };
  }
  const coverRect = (a, b) => ({ x: Math.round(Math.min(a[0], b[0])), y: Math.round(Math.min(a[1], b[1])), w: Math.round(Math.abs(b[0] - a[0])), h: Math.round(Math.abs(b[1] - a[1])) });
  // uncover (or cover again) a panel; this isn't something to undo
  function toggleCover(it) { it.open = it.open ? 0 : 1; rerenderItem(it); save(); }
  // Once a model is selected, a click on an answer hides it, as on the strings board. A hidden one comes back with one click.
  function toggleCell(it, k) {
    const flip = () => { const h = it.hidden || []; it.hidden = h.includes(k) ? h.filter(x => x !== k) : [...h, k]; if (it.labels) delete it.labels[k.replace(/^(s\d+\.)?/, '$1c')]; rerenderItem(it); save(); };
    flip(); if (S.lastTap && S.lastTap.id === it.id) S.lastTap.undo = flip; // the first click of a double-click doesn't count
  }
  // a click on a label of the selected model changes its words
  function rewordLabel(it, key) {
    // a double-click opens the whole model instead, so wait a moment
    const tap = S.lastTap;
    setTimeout(() => {
      if (!S || S.lastTap !== tap || S.sel !== it.id || S.typing || S.editing) return;
      const el = document.querySelector(`.fb-item[data-id="${it.id}"] [data-edit="${CSS.escape(key)}"]`); if (!el) return;
      const r = el.getBoundingClientRect(), inp = document.createElement('input'); inp.className = 'label-edit'; inp.value = el.textContent;
      inp.style.left = Math.max(8, Math.min(window.innerWidth - 280, r.left + r.width / 2 - 130)) + 'px'; inp.style.top = Math.max(8, r.top - 6) + 'px';
      document.body.appendChild(inp); inp.select();
      let done = false;
      const end = keep => {
        if (done) return; done = true; inp.remove();
        const v = inp.value.trim(); if (!keep || !S || !PG().items.includes(it) || v === el.textContent) return;
        remember(); it.labels = it.labels || {}; if (v) it.labels[key] = v; else delete it.labels[key];
        rerenderItem(it); save();
      };
      inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); };
      inp.onblur = () => end(true);
    }, 460);
  }
  function redrawInk() {
    const inkOf = on => PG().strokes.map((st, i) => !st.o === !on && !st.col ? strokeSVG(st, i) : '').join('');
    $('#fb-under').innerHTML = inkOf(1); $('#fb-ink').innerHTML = inkOf(0);
    drawColumnInk();
  }
  function eraseAt(e, act) {
    const t = document.elementFromPoint(e.clientX, e.clientY);
    if (t && t.dataset && t.dataset.s != null && t.closest('.fb-ink')) {
      const st = PG().strokes[+t.dataset.s]; if (!st) return;
      if (!act.done) { remember(); act.done = true; }
      PG().strokes = PG().strokes.filter(x => x !== st); redrawInk();
    }
  }
  function removeItem(it) {
    if (S.typing === it.id && closeTyper()) return; // a new model with nothing typed just goes
    remember(); PG().items = PG().items.filter(x => x !== it);
    if (S.sel === it.id) S.sel = null; if (S.typing === it.id) closeTyper(true);
    save(); render();
  }

  /* ---------- typing text on the board ---------- */
  function editText(it, isNew) {
    S.editing = { id: it.id, before: isNew ? null : snapshot(), isNew: !!isNew };
    S.sel = null; render();
  }
  function placeEditor() {
    const it = PG().items.find(x => x.id === S.editing.id); if (!it) { S.editing = null; return; }
    const el = document.querySelector(`.fb-item[data-id="${it.id}"]`); if (el) el.style.visibility = 'hidden';
    const ta = document.createElement('textarea');
    ta.className = 'fb-editor'; ta.rows = 1; ta.value = it.t || ''; ta.spellcheck = false;
    ta.style.cssText = `left:${it.x}px;top:${it.y}px;font-size:${it.fs || 44}px;color:${it.c || COLORS[0]}`;
    const fit = () => { const lines = ta.value.split('\n'); ta.style.width = Math.min(Math.max(200, W - it.x - 140), Math.max(10, ...lines.map(l => l.length), ta.value ? 1 : 16) * 0.62 * (it.fs || 44) + 40) + 'px'; ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    ta.oninput = () => { it.t = ta.value; fit(); };
    ta.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); finishText(); } e.stopPropagation(); };
    ta.onblur = () => setTimeout(() => { if (ta.isConnected && S && S.editing && S.editing.id === it.id) finishText(); }, 0);
    $('#fb-layer').appendChild(ta); fit(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  // returns true when it was a new text with nothing typed (so there is nothing left to undo)
  function finishText() {
    const ed = S.editing; if (!ed) return; S.editing = null;
    const it = PG().items.find(x => x.id === ed.id), empty = it && !String(it.t || '').trim();
    if (empty) PG().items = PG().items.filter(x => x !== it);
    if (empty && ed.isNew) S.undo.pop();
    else if (ed.before && ed.before !== snapshot()) pushUndo(ed.before);
    save(); render(); return !!(empty && ed.isNew);
  }

  /* ---------- models ---------- */
  function addModel(type) {
    // just typed | (or then): the tool becomes the next part of the same box, as on the practice board
    const typed = S.typing && PG().items.find(x => x.id === S.typing), inp = $('#fb-in');
    if (typed && inp && typed.type !== 'text' && /(\||\bthen)\s*$/i.test(typed.input || '')) {
      S.picker = false; $('#fb-picker').hidden = true; renderDock();
      inp.value = typed.input.replace(/\s*$/, ' ') + A().stepWord(type) + ' ';
      inp.dispatchEvent(new Event('input')); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
      return;
    }
    if (S.editing) finishText();
    if (S.typing) closeTyper();
    S.picker = false; $('#fb-picker').hidden = true;
    remember();
    const sp = freeSpot(760), it = { id: newId(), k: 'model', type, input: '', x: sp.x, y: sp.y, w: sp.w, fit: 1 };
    if (PG().str && PG().str.shown.length) it.pn = PG().str.shown[PG().str.at]; // the problem it goes with
    PG().items.push(it); S.mode = 'move'; S.sel = it.id; renderDock(); render(); openTyper(it, true);
  }
  // a new model or picture goes just below whatever is on screen, so it doesn't land on top of your writing
  function freeY() {
    const sc = scale(), scroll = $('#fb-scroll'), top = scroll.scrollTop / sc, bottom = top + scroll.clientHeight / sc;
    let y = top + (PG().str ? 90 : 40);
    PG().items.forEach(it => { const el = document.querySelector(`.fb-item[data-id="${it.id}"]`), b = it.y + (el ? el.offsetHeight : 100); if (b > top && it.y < bottom) y = Math.max(y, b + 40); });
    PG().strokes.forEach(st => { if (st.col) return; const ys = st.pts.map(p => p[1]), lo = Math.max(...ys); if (lo > top && Math.min(...ys) < bottom) y = Math.max(y, lo + 30); });
    if (y > bottom - 200) { y = Math.max(y, top + 40); setTimeout(() => { scroll.scrollTo({ top: (y - 120) * sc, behavior: 'smooth' }); }, 0); }
    return Math.round(y);
  }
  // Where a new model or picture goes: to the right of a model or picture already on screen when
  // there is room, so models fill a row across the page; otherwise at the left, just below what is there.
  // Models never start beside a line of text, because that wastes the space under it and leaves
  // no room on the right for the next model.
  function freeSpot(want) {
    const sc = scale(), scroll = $('#fb-scroll'), top = scroll.scrollTop / sc, bottom = top + scroll.clientHeight / sc;
    const GAP = 40, TOP = PG().str ? 90 : GAP, H = 260, MIN = 480, boxes = [];
    PG().items.forEach(it => { const el = document.querySelector(`.fb-item[data-id="${it.id}"]`); if (el && it.k !== 'cover') boxes.push({ x: it.x, y: it.y, w: el.offsetWidth, h: el.offsetHeight, model: it.k !== 'text' }); });
    PG().strokes.forEach(st => { if (st.col) return; const xs = st.pts.map(p => p[0]), ys = st.pts.map(p => p[1]); boxes.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }); });
    const seen = boxes.filter(b => b.y + b.h > top && b.y < bottom);
    const hits = (x, y, w) => seen.some(b => x < b.x + b.w + GAP && x + w + GAP > b.x && y < b.y + b.h + GAP && y + H + GAP > b.y);
    // beside a model: its top only has to be on screen (with room under it for a model to show)
    const cands = seen.filter(b => b.model).map(b => ({ x: b.x + b.w + GAP, y: Math.max(b.y, top + TOP) })).sort((a, b) => a.y - b.y || a.x - b.x);
    if (!seen.length) cands.unshift({ x: leftEdge(), y: top + TOP });
    for (const c of cands) {
      if (c.y > bottom - 240) continue;
      const room = W - 60 - c.x; if (room < MIN) continue;
      const w = Math.min(want, room);
      if (hits(c.x, c.y, w)) continue;
      // make sure the new model can be seen if it runs below the screen
      if (c.y + H > bottom - 100) setTimeout(() => { scroll.scrollTo({ top: (c.y - 120) * sc, behavior: 'smooth' }); }, 0);
      return { x: Math.round(c.x), y: Math.round(c.y), w };
    }
    return { x: leftEdge(), y: freeY(), w: want };
  }
  function openTyper(it, isNew) {
    S.typing = it.id; S.typingBefore = isNew ? null : snapshot(); S.sel = it.id; render();
    const t = TOOL[it.type], ty = $('#fb-typer');
    ty.hidden = false;
    ty.innerHTML = `<div class="fb-typer-row"><span class="typer-name">${t.icon} ${esc(t.short || t.name)}</span><input id="fb-in" value="${esc(it.input || '')}" autocomplete="off" spellcheck="false"><button class="btn primary" data-c="typer-done">Done ✓</button><button class="icon-btn" data-c="typer-rm" title="Remove this model">🗑</button></div><div class="typer-help">${esc((A().stepHelp({ type: it.type, input: it.input }) || t.help) + A().helpTail(it.type))}</div>`;
    const inp = $('#fb-in');
    const help = $('.typer-help', ty);
    inp.oninput = () => {
      it.input = inp.value; it.labels = {}; it.hidden = []; it.fit = 1;
      const r = A().modelSVG({ type: it.type, input: it.input });
      // half-typed (like 1/ before the 2): keep the last drawing up and just show the hint
      const el = document.querySelector(`.fb-item[data-id="${it.id}"] .model-svg`);
      if (r.ok || !r.msg || !el) { rerenderItem(it); sizePage(); }
      // y = 2x + 1 has two letters, so it's one to graph, not solve
      const two = it.type === 'solve' && r.msg && new Set(it.input.toLowerCase().match(/[a-z]/g) || []).size > 1;
      help.textContent = (two ? 'Two letters? Use the Graph tool to draw it' : r.msg || r.help || t.help) + A().helpTail(it.type); help.classList.toggle('warn', !!r.msg);
    };
    inp.onkeydown = e => {
      e.stopPropagation();
      // Shift+Enter starts a new line (a ;), the same as on the practice board; plain Enter still finishes
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        const a0 = inp.selectionStart, b0 = inp.selectionEnd, v = inp.value;
        const ins = (/\s$/.test(v.slice(0, a0)) || !a0 ? '' : ' ') + '; ';
        inp.value = v.slice(0, a0) + ins + v.slice(b0).replace(/^\s+/, ''); inp.setSelectionRange(a0 + ins.length, a0 + ins.length);
        inp.dispatchEvent(new Event('input')); return;
      }
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); closeTyper(); }
    };
    inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  }
  // returns true when it was a new model with nothing typed (so there is nothing left to undo)
  function closeTyper(silent) {
    const id = S.typing, before = S.typingBefore; S.typing = null; S.typingBefore = null;
    const ty = $('#fb-typer'); if (ty) { ty.hidden = true; ty.innerHTML = ''; }
    if (silent || !id) return;
    const it = PG().items.find(x => x.id === id), empty = it && !String(it.input || '').trim();
    if (empty) { PG().items = PG().items.filter(x => x !== it); S.sel = null; }
    if (empty && !before) S.undo.pop();
    else if (before && before !== snapshot()) pushUndo(before); // so Undo takes back this change and nothing else
    save(); render(); return !!(empty && !before);
  }

  /* ---------- a string on the board ----------
     pg.str = { id, title, probs: [{ q, optional }], shown: [problem numbers on the board], next, at: which shown one is active, ans: { n: [{ t, mark }] } }
     The problems sit in a column on the left, one more each time, and the column stays in view while the page scrolls. */
  let colTop = 0;
  const MARKS = ['', 'circled', 'crossed'];
  // every problem on one line where it can be, in the biggest type that fits; the size never changes as more appear
  function columnHTML() {
    const st = PG().str, base = st.probs.length > 6 ? 36 : st.probs.length > 5 ? 40 : 46;
    const rows = st.shown.map((n, i) => {
      const p = st.probs[n]; if (!p) return '';
      const on = i === st.at, ans = st.ans[n] || [];
      return `<div class="fb-prob${on ? ' on' : ''}" data-p="${i}" style="font-size:${base}px"><span class="fb-num">${i + 1}</span><div class="fb-pq"><span class="expr">${A().exprHTML(p.q)}</span>
        ${ans.length || on ? `<span class="fb-as">${ans.length ? `<span class="fb-eq">${/^[-−\d.\s]+(,[-−\d.\s]+)+$/.test(p.q) ? '→' : A().eqSym(p.q)}</span>` : ''}${ans.map((a, k) => `<span class="ans ${MARKS.includes(a.mark) ? a.mark : ''}" data-an="${n}.${k}" title="Tap: circle, cross out, plain. Alt+click removes it.">${A().exprHTML(a.t)}</span>`).join('')}${on ? '<button class="fb-addans" data-add="1" title="Add a student answer (Enter)">＋ answer</button>' : ''}</span>` : ''}</div></div>`;
    }).join('');
    return `<div class="fb-col" style="width:${COL}px"><div class="fb-rows">${rows}${st.shown.length ? '' : '<button class="fb-start" data-start="1">▶ Start the string</button>'}</div>
      <svg class="fb-ink fb-under fb-col-under"></svg><svg class="fb-ink fb-col-ink"></svg></div>`;
  }
  function fitColumn() {
    document.querySelectorAll('#fb-layer > .fb-col .fb-prob').forEach(row => {
      const x = $('.expr', row), box = $('.fb-pq', row), fs = parseFloat(row.style.fontSize), k = box.clientWidth / x.offsetWidth;
      if (k >= 1) return;
      if (fs * k >= 27) row.style.fontSize = Math.floor(fs * k * 0.98) + 'px'; else { row.style.fontSize = '30px'; row.classList.add('wrap'); }
    });
  }
  const rowTops = () => [...document.querySelectorAll('#fb-layer > .fb-col .fb-prob')].map(el => ({ n: PG().str.shown[+el.dataset.p], y: el.offsetTop, b: el.offsetTop + el.offsetHeight }));
  // the problem a mark was made on: the one at that height, or the nearest
  const rowFor = y => rowTops().sort((a, b) => Math.max(a.y - y, y - a.b) - Math.max(b.y - y, y - b.b))[0];
  function drawColumnInk() {
    if (!PG().str || !$('.fb-col-ink')) return;
    const at = Object.fromEntries(rowTops().map(o => [o.n, o.y]));
    const ink = on => PG().strokes.map((st, i) => st.col && !st.o === !on && at[st.row] != null ? `<g transform="translate(0 ${at[st.row]})">${strokeSVG(st, i)}</g>` : '').join('');
    $('.fb-col-under').innerHTML = ink(1); $('.fb-col-ink').innerHTML = ink(0);
  }
  const columnHeight = () => { const el = $('#fb-layer > .fb-col > .fb-rows'); return el ? el.offsetHeight + 40 : 0; };
  // keep the column on screen; one that is taller than the screen keeps its newest problem in view
  function placeColumn() {
    const col = $('#fb-layer > .fb-col'); if (!col) { colTop = 0; return; }
    const sc = scale(), box = $('#fb-scroll'), view = box.clientHeight / sc, h = columnHeight();
    colTop = Math.max(0, box.scrollTop / sc - Math.max(0, h - (view - 130)));
    col.style.transform = `translateY(${colTop}px)`; col.style.height = Math.max(view, h) + 'px';
  }
  // → on a string page: the next problem; when they are all up, the next page
  function stepNext(skip) {
    const st = PG().str;
    if (!st || st.next >= st.probs.length) return goPage(B.page + 1);
    if (S.ansFor != null) commitAnswer(); if (S.editing) finishText(); if (S.typing) closeTyper();
    // looking back at an earlier problem: come forward to the latest one first
    if (!skip && st.shown.length && st.at < st.shown.length - 1) { st.at = st.shown.length - 1; S.ansFor = null; save(); render(); return; }
    remember(); S.ansFor = null; S.sel = null;
    if (skip) st.next++;
    if (st.next < st.probs.length) { st.shown.push(st.next++); st.at = st.shown.length - 1; A().timer.autoStart(); }
    if (st.next >= st.probs.length) A().markDone(st.id);
    renderDock(); render(); save();
    // a column taller than the screen: bring the new problem into view
    const box = $('#fb-scroll'), over = (columnHeight() + 90) * scale() - box.clientHeight; if (over > box.scrollTop) box.scrollTop = over;
  }
  function addString() {
    A().pickString(s => {
      const str = { id: s.id, title: s.title, probs: s.problems.map(p => ({ q: String(p.q), ...(p.optional ? { optional: 1 } : {}) })), shown: [], next: 0, at: 0, ans: {} };
      if (isBlank(PG())) { leavePage(); PG().str = str; renderDock(); render(); save(); }
      else { leavePage(); B.pages.splice(B.page + 1, 0, { items: [], strokes: [], str }); goPage(B.page + 1); }
      A().toast('String added. Press → to show each problem.', 4000);
    });
  }
  function tapColumn(el, alt) {
    if (S.editing) finishText(); if (S.typing) closeTyper();
    const st = PG().str, an = el.closest('[data-an]'), row = el.closest('[data-p]');
    if (S.ansFor != null) commitAnswer();
    if (el.closest('[data-start]')) return stepNext();
    if (el.closest('[data-add]')) return askAnswer();
    if (an) {
      const [n, k] = an.dataset.an.split('.').map(Number), list = st.ans[n], a = list && list[k]; if (!a) return;
      remember();
      if (alt) list.splice(k, 1); else a.mark = MARKS[(MARKS.indexOf(a.mark || '') + 1) % 3];
      save(); render(); return;
    }
    const had = S.sel; S.sel = null;
    if (row && +row.dataset.p !== st.at) { st.at = +row.dataset.p; save(); render(); } else if (had) render();
  }
  function askAnswer() { const st = PG().str; if (!st || !st.shown.length) return; S.ansFor = st.shown[st.at]; render(); }
  // the box to type an answer in takes the place of the ＋ answer button
  function openAnswer() {
    const btn = $('.fb-addans'); if (!btn) { S.ansFor = null; return; }
    const inp = document.createElement('input'); inp.className = 'fb-ansin'; inp.autocomplete = 'off'; inp.placeholder = '?'; inp.value = S.ansText || '';
    btn.replaceWith(inp); inp.focus({ preventScroll: true });
    inp.oninput = () => { S.ansText = inp.value; };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commitAnswer(); } if (e.key === 'Escape') { S.ansText = ''; commitAnswer(); } };
    inp.onblur = () => setTimeout(() => { if (inp.isConnected && S && S.ansFor != null) commitAnswer(); }, 50);
  }
  function commitAnswer() {
    const n = S.ansFor, v = String(S.ansText || '').trim(); S.ansFor = null; S.ansText = '';
    if (n != null && v && PG().str) { remember(); (PG().str.ans[n] = PG().str.ans[n] || []).push({ t: v.replace(/-/g, '−'), mark: '' }); save(); }
    render(); placeColumn();
  }

  /* ---------- line up the models ---------- */
  // Models and pictures that sit roughly side by side become a tidy row: same top, same size,
  // even gaps, shrunk together if the row is too wide. Rows never overlap. Writing stays put;
  // pen marks on a model move and resize with it.
  function lineUp() {
    if (S.editing) finishText();
    if (S.typing) closeTyper();
    const GAP = 40, boxes = [];
    PG().items.forEach(it => {
      if (it.k === 'text' || it.k === 'cover') return;
      const el = document.querySelector(`.fb-item[data-id="${it.id}"]`); if (!el) return;
      boxes.push({ it, x: it.x, y: it.y, w: el.offsetWidth, h: el.offsetHeight, r: el.offsetWidth / (it.w || el.offsetWidth) });
    });
    if (boxes.length < 2) { A().toast('Put two or more models on the page first'); return; }
    remember();
    const pad = 30, inside = (b, st) => st.pts.every(q => q[0] >= b.x - pad && q[0] <= b.x + b.w + pad && q[1] >= b.y - pad && q[1] <= b.y + b.h + pad);
    boxes.forEach(b => { b.marks = PG().strokes.filter(st => !st.col && inside(b, st)).map(st => [st, st.pts.map(q => q.slice())]); });
    // group into rows: a model joins the row when its top is above the row's bottom
    boxes.sort((a, b) => a.y - b.y);
    const rows = [];
    boxes.forEach(b => { const row = rows[rows.length - 1]; if (row && b.y < Math.max(...row.map(o => o.y + o.h)) - 20) row.push(b); else rows.push([b]); });
    let floor = 0;
    rows.forEach(row => {
      row.sort((a, b) => a.x - b.x);
      const left = Math.min(...row.map(b => b.x)), room = W - 60 - left - GAP * (row.length - 1);
      let w = Math.min(760, Math.max(...row.map(b => b.it.w || b.w)));
      const total = row.reduce((t, b) => t + w * b.r, 0);
      if (total > room) w = Math.max(160, w * room / total);
      const top = Math.max(Math.min(...row.map(b => b.y)), floor);
      let x = left, bottom = top;
      row.forEach(b => {
        const f = w / (b.it.w || b.w);
        b.it.w = Math.round(w); b.it.x = Math.round(x); b.it.y = Math.round(top);
        b.marks.forEach(([st, orig]) => { st.pts = orig.map(q => [+(b.it.x + (q[0] - b.x) * f).toFixed(1), +(b.it.y + (q[1] - b.y) * f).toFixed(1)]); });
        x += w * b.r + GAP; bottom = Math.max(bottom, top + b.h * f);
      });
      floor = bottom + GAP;
    });
    save(); render();
  }

  /* ---------- pictures ---------- */
  document.addEventListener('paste', e => {
    if (!B || !S || !/^#\/free\//.test(location.hash) || S.editing || S.typing) return;
    const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(x => /^image\//.test(x.type));
    if (!f) return;
    e.preventDefault();
    A().shrinkImage(f).then(src => {
      remember();
      const sp = freeSpot(700), pic = 'p' + newId(); PICS.set(pic, src);
      if (db) write(['pics'], ps => ps.put(picRow(pic))).catch(() => saved(false));
      const it = { id: newId(), k: 'img', pic, x: sp.x, y: sp.y, w: sp.w };
      PG().items.push(it); S.mode = 'move'; S.sel = it.id; renderDock(); render(); save();
      A().toast('Picture added. It\'s saved in this browser, so delete photos of student work when you\'re done.', 4500);
    }).catch(() => A().toast('That picture could not be opened'));
  });

  /* ---------- buttons and keys ---------- */
  function chromeClick(e) {
    const m = e.target.closest('[data-mode]'); if (m) return setMode(m.dataset.mode);
    const col = e.target.closest('[data-color]');
    if (col) {
      S.color = col.dataset.color;
      // typing, or a text is selected: the colour goes to that text
      const tx = PG().items.find(x => x.k === 'text' && x.id === (S.editing ? S.editing.id : S.mode === 'move' ? S.sel : null));
      if (tx) {
        if (S.editing) { tx.c = S.color; $('.fb-editor').style.color = S.color; } else { remember(); tx.c = S.color; rerenderItem(tx); save(); }
        renderDock(); return;
      }
      if (!['pen', 'arrow', 'text'].includes(S.mode)) S.mode = 'pen'; renderDock(); render(); return; }
    const tl = e.target.closest('[data-tool]'); if (tl) return addModel(tl.dataset.tool);
    const tm = e.target.closest('#fb-timer [data-t]') || (e.target.closest('#fb-timer') && { dataset: { t: 'play' } }); if (tm) { A().timerClick(tm.dataset.t); return; }
    const c = e.target.closest('[data-c]'); if (!c) { if (!e.target.closest('.fb-corner')) $('#fb-menu').hidden = true; return; }
    const menu = $('#fb-menu');
    switch (c.dataset.c) {
      case 'menu': menu.hidden = !menu.hidden; return;
      case 'picker': togglePicker(); return;
      case 'undo': undo(); return;
      case 'typer-done': closeTyper(); return;
      case 'typer-rm': { const it = PG().items.find(x => x.id === S.typing); if (it) removeItem(it); return; }
      case 'new': { menu.hidden = true; if (S.editing) finishText(); if (S.typing) closeTyper(); flush(); const nb = blank(); putBoard(nb); A().go('free/' + encodeURIComponent(nb.id)); return; }
      case 'rename': { menu.hidden = true; const n = prompt('Name for this free board:', B.name); if (n && n.trim()) { B.name = n.trim().slice(0, 60); document.title = B.name + ' · Math Strings'; save(true); } return; }
      case 'prev': goPage(B.page - 1); return;
      case 'next': stepNext(); return;
      case 'addstring': menu.hidden = true; addString(); return;
      case 'skipopt': stepNext(true); return;
      case 'addpage': menu.hidden = true; addPage(); return;
      case 'duppage': menu.hidden = true; duplicatePage(); return;
      case 'lineup': menu.hidden = true; lineUp(); return;
      case 'delpage': menu.hidden = true; deletePage(); return;
      case 'print': menu.hidden = true; window.print(); return;
      case 'dock': menu.hidden = true; toggleDock(); return;
      case 'clear': { menu.hidden = true; if (confirm('Clear everything on this board? (Undo can bring it back.)')) { remember(); PG().items = []; PG().strokes = []; S.sel = null; closeTyper(true); save(); render(); } return; }
    }
  }
  /* ---------- pages ---------- */
  function leavePage() { if (PG().str) { A().timer.reset(); if (S.ansFor != null) commitAnswer(); } if (S.editing) finishText(); if (S.typing) closeTyper(); S.sel = null; S.picker = false; $('#fb-picker').hidden = true; S.undo = []; }
  function goPage(i) {
    if (i < 0) return;
    leavePage();
    if (i >= B.pages.length && isBlank(PG())) return; // already on a blank last page
    if (i >= B.pages.length) { B.pages.push({ items: [], strokes: [] }); i = B.pages.length - 1; }
    B.page = i; $('#fb-scroll').scrollTop = 0; renderDock(); render(); save();
  }
  function addPage() { leavePage(); B.pages.splice(B.page + 1, 0, { items: [], strokes: [] }); goPage(B.page + 1); }
  // a copy of this page goes right after it (new ids, so the two pages stay separate)
  function duplicatePage() {
    leavePage();
    const cp = JSON.parse(JSON.stringify(PG()));
    cp.items.forEach(it => { it.id = newId(); });
    B.pages.splice(B.page + 1, 0, cp); goPage(B.page + 1); A().toast('Page duplicated');
  }
  function deletePage() {
    const pg = PG(), has = !isBlank(pg);
    leavePage();
    if (B.pages.length > 1) { S.gone = { at: B.page, page: pg }; B.pages.splice(B.page, 1); B.page = Math.min(B.page, B.pages.length - 1); }
    else { remember(); B.pages[0] = { items: [], strokes: [] }; }
    renderDock(); render(); save(); A().toast(has ? 'Page deleted. Undo brings it back.' : 'Page deleted', has ? 5000 : 0);
  }
  function toggleDock() {
    S.dockHidden = !S.dockHidden; A().store.set('freeDockHidden', S.dockHidden);
    if (S.dockHidden && S.picker) togglePicker();
    renderDock();
  }
  // A two-finger swipe left or right on the trackpad turns the page (a swipe's momentum counts once)
  let wheelAcc = 0, wheelLock = false, wheelT = 0;
  function swipeWheel(e) {
    if (!S || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    clearTimeout(wheelT); wheelT = setTimeout(() => { wheelLock = false; wheelAcc = 0; }, 180);
    if (wheelLock) return;
    wheelAcc += e.deltaX;
    if (Math.abs(wheelAcc) > 90) { wheelLock = true; const d = wheelAcc; wheelAcc = 0; if (d > 0) stepNext(); else goPage(B.page - 1); }
  }
  function togglePicker() {
    if (S.editing) finishText();
    S.picker = !S.picker; $('#fb-picker').hidden = !S.picker; renderDock();
  }
  function keys(e) {
    if (!S || document.querySelector('.picker-back, .modal-back')) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) { e.preventDefault(); const it = PG().items.find(x => x.id === S.sel); if (it) removeItem(it); return; }
    if (e.key === 'Escape') {
      const menu = $('#fb-menu');
      if (S.picker) togglePicker(); else if (menu && !menu.hidden) menu.hidden = true; else if (S.sel) { S.sel = null; render(); } else if (S.mode !== 'move') setMode('move');
      else if (B.lesson) A().go('free/lesson:' + B.lesson.u + ':' + B.lesson.l); // nothing left to close: back to the lesson's menu
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); stepNext(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goPage(B.page - 1); return; }
    if (e.key === 'Enter' && PG().str && !S.sel) { e.preventDefault(); askAnswer(); return; }
    if (k === 'm') { e.preventDefault(); togglePicker(); return; }
    if (k === 'l') { e.preventDefault(); toggleDock(); return; }
    if (k === 'k') { e.preventDefault(); A().pickerOverlay(false); return; }
    const mode = Object.keys(MODES).find(x => MODES[x][2].toLowerCase() === k);
    if (mode) { e.preventDefault(); setMode(mode); return; }
    // the same tool keys as everywhere else: N number line, R ratio table, 1–9...
    const t = TOOLS.find(x => (x.key && x.key === e.key) || (x.fkey || x.letter) === k);
    if (t) { e.preventDefault(); addModel(t.id); }
  }

  /* ---------- printing: every page of the board, one to a sheet ---------- */
  function printPages() {
    if (!B || !S) return;
    if (S.ansFor != null) commitAnswer();
    if (S.editing) finishText(); if (S.typing) closeTyper();
    const at = B.page, scroll = $('#fb-scroll').scrollTop, sel = S.sel, out = document.createElement('div'); out.id = 'fb-print';
    S.sel = null;
    const PW = 960, PH = 680; // a landscape Letter page inside its margins
    B.pages.forEach((pg, i) => {
      if (isBlank(pg)) return;
      B.page = i; render();
      const layer = $('#fb-layer'); let bottom = 0;
      layer.querySelectorAll('.fb-item').forEach(el => { bottom = Math.max(bottom, el.offsetTop + el.offsetHeight); });
      pg.strokes.forEach(st => st.pts.forEach(p => { bottom = Math.max(bottom, p[1] + 15); }));
      bottom = Math.max(bottom, columnHeight());
      const k = Math.min(PW / W, PH / (bottom + 10)), sheet = document.createElement('div'), c = layer.cloneNode(true);
      c.removeAttribute('id'); c.style.transform = `scale(${k})`; c.style.height = bottom + 10 + 'px';
      { const col = c.querySelector('.fb-col'); if (col) { col.style.transform = 'none'; col.style.height = bottom + 10 + 'px'; } }
      c.querySelectorAll(':scope > svg.fb-ink').forEach(s => { s.removeAttribute('id'); s.setAttribute('height', bottom + 10); s.setAttribute('viewBox', `0 0 ${W} ${bottom + 10}`); });
      sheet.className = 'fb-sheet'; sheet.style.height = Math.floor((bottom + 10) * k) + 'px'; sheet.appendChild(c); out.appendChild(sheet);
    });
    B.page = at; S.sel = sel; render(); $('#fb-scroll').scrollTop = scroll;
    if (out.children.length) document.body.appendChild(out);
  }
  window.addEventListener('beforeprint', printPages);
  window.addEventListener('afterprint', () => { const p = document.getElementById('fb-print'); if (p) p.remove(); });

  // Import (counts what was added) and Export (every board, pictures included)
  function merge(list) {
    if (!ready) { start.then(() => takeIn(list)); return list.length; }
    return takeIn(list).n;
  }
  async function exportData() {
    await start; flush();
    const out = []; for (const b of LIST) { await loadPics(b); out.push(packed(b)); }
    return out;
  }

  // leaving the page saves straight away
  window.addEventListener('hashchange', () => { if (B && !/^#\/free\//.test(location.hash)) { if (S && S.editing) finishText(); if (S && S.typing) closeTyper(); if (S && S.ansFor != null) commitAnswer(); A().timer.reset(); flush(); B = null; S = null; document.documentElement.style.overscrollBehaviorX = ''; } });
  // closing the tab: a copy goes to localStorage as well, in case the database doesn't get to finish
  window.addEventListener('pagehide', () => {
    if (!B) return; if (S.editing) finishText(); if (S.typing) closeTyper();
    if (dirty) save(true);
    if (db && writing) A().store.set('freePending', B, true);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  window.MSFree = { open, merge, exportData };
})();
