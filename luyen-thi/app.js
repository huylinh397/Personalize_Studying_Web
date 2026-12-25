{
const $ = s => document.querySelector(s), app = $('#app'), root = document.body;
const L = ['A', 'B', 'C', 'D'], KEY = 'luyen-toan-12';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (n, d = 2) => (+n.toFixed(d)).toString().replace('.', ',').replace('-', '−');

/* ---------- Lưu trong trình duyệt ---------- */
// s: các bài đang làm hoặc đã nộp; h: lịch sử điểm; r: tỉ lệ đúng gần nhất của từng câu
let db = { s: {}, h: [], r: {} }, cur = null, timer = 0, lastTick = 0, onlyWrong = false;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };

/* ---------- Công thức ---------- */
const memo = {};
const tex = (s, big) => memo[s + big] ??= window.katex
  ? katex.renderToString(s, { displayMode: big, throwOnError: false, strict: false, macros: { '\\vt': '\\overrightarrow{#1}' } })
  : `<code>${esc(s)}</code>`;
const math = t => t.replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g, (_, a, b) => a ? tex(a, true) : tex(b, false));
const pic = (f, alt) => `<span class="fig${/^(ht1|ht2|pt12|tq11|tq22|pt21s)$/.test(f) ? ' wide' : ''}"><img src="hinh/${f}.png" alt="${alt}" style="width:${/^(ht1|ht2|pt12|tq11|tq22|pt21s)$/.test(f) ? 560 : /^tn[569]$/.test(f) ? 260 : 330}px"></span>`;
const table = t => `<div class="scroll tbl"><table>${t.map(([h, ...c]) => `<tr><th>${h}</th>${c.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table></div>`;
const rich = (t, q) => math(t).replace('{{fig}}', () => pic(q.fig, 'Hình vẽ của câu hỏi'))
  .replace('{{sfig}}', () => pic(q.sfig, 'Hình minh hoạ lời giải')).replace('{{tbl}}', () => table(q.tbl));

/* ---------- Chấm điểm ---------- */
const parse = s => {
  s = String(s ?? '').trim().replace(/[−–]/g, '-').replace(/\s/g, '').replace(',', '.');
  const m = s.match(/^(-?\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/);
  return m ? m[1] / (m[2] ?? 1) : NaN;
};
const has = (q, a) => q.kind === 'tf' ? !!a && a.some(x => x != null) : a != null && a !== '';
const full = (q, a) => q.kind === 'tf' ? !!a && [0, 1, 2, 3].every(i => a[i] != null) : has(q, a);
const TF = [0, .1, .25, .5, 1];
const frac = (q, s) => {                                   // phần điểm đạt được, 0..1; null = tự luận chưa tự chấm
  const a = s.a[q.id];
  if (q.kind === 'mc') return a === q.ans ? 1 : 0;
  if (q.kind === 'sa') return Math.abs(parse(a) - q.ans) < 1e-9 ? 1 : 0;
  if (q.kind === 'tf') return TF[q.items.filter((it, i) => a && a[i] === it[1]).length];
  return s.self[q.id] ?? null;
};
const listOf = s => s.list.map(id => QS[id]).filter(Boolean);
const seen = q => cur.done || cur.shown[q.id];
const total = s => listOf(s).reduce((t, q) => t + (frac(q, s) ?? 0) * q.pt, 0);
const note = q => { const f = frac(q, cur); if (f != null) db.r[q.id] = f; };

/* ---------- Trang chủ ---------- */
const fresh = (key, mode, list, min) => ({ key, mode, list, a: {}, self: {}, flag: {}, shown: {}, done: false, left: min ? min * 60 : null, t: Date.now() });
const wrongIds = () => Object.keys(QS).filter(id => db.r[id] != null && db.r[id] < 1);
function home() {
  cur = null; clearInterval(timer); root.className = ''; $('#bar').innerHTML = ''; document.title = 'Luyện đề Toán 12';
  const sheet = e => {
    const s = db.s['de-' + e.id], best = db.h.filter(h => h.id === e.id), n = s ? listOf(s).filter(q => has(q, s.a[q.id])).length : 0;
    const rows = e.q.filter(q => q.kind === 'mc').map(q => `<div>${q.no}${L.map((_, i) => `<i${s?.a[q.id] === i ? ' class="on"' : ''}></i>`).join('')}</div>`).join('');
    const st = s?.done ? `<p><span class="big">${num(total(s))}</span> điểm ở lần gần nhất</p>` : s ? `<p>Đang làm: ${n}/${e.q.length} câu${s.left != null ? `, còn ${Math.ceil(s.left / 60)} phút` : ''}</p>` : `<p class="dim">Chưa làm</p>`;
    const max = best.length ? `<p class="dim">Đã thi thử ${best.length} lần</p>` : '';
    const act = s && !s.done ? `<button class="pri" data-go="de-${e.id}">Làm tiếp</button><button data-new="${e.id}" data-mode="thi">Làm lại từ đầu</button>`
      : `<button class="pri" data-new="${e.id}" data-mode="thi">Thi thử</button><button data-new="${e.id}" data-mode="luyen">Luyện tập</button>${s ? `<button data-go="de-${e.id}">Xem bài đã nộp</button>` : ''}`;
    return `<article class="sheet"><div><h2>${e.name}</h2><p class="dim">${e.min} phút, ${e.q.length} câu${e.code ? `, mã đề ${e.code}` : ''}</p></div><div class="mini" aria-hidden="true" style="grid-template-rows:repeat(${Math.ceil(e.q.filter(q => q.kind === 'mc').length / 2)},auto)">${rows}</div><div class="foot"><div>${st}${max}</div><div class="row">${act}</div></div></article>`;
  };
  const topic = ([id, name]) => {
    const qs = Object.values(QS).filter(q => q.tp === id), ok = qs.reduce((t, q) => t + (db.r[q.id] ?? 0), 0);
    return `<a href="#chu-de-${id}"><b>${name}</b><span class="dim">${qs.length} câu</span><span class="meter"><u style="width:${ok / qs.length * 100}%"></u></span></a>`;
  };
  const w = wrongIds().length;
  app.innerHTML = `
<section class="band tint"><div class="intro"><h1>Luyện đề cuối học kì 1 Toán 12</h1>
<p>Bốn đề năm học 2026–2027, chấm điểm ngay và có lời giải từng câu. Thi thử thì tính giờ như thi thật; Luyện tập thì xem đáp án sau mỗi câu.</p></div>
<div class="sheets">${EXAMS.map(sheet).join('')}</div></section>
<section class="band"><h2>Luyện theo chủ đề</h2><p class="dim">Gộp câu cùng chủ đề của cả bốn đề. Thanh màu là phần bạn đã làm đúng.</p>
<div class="topics">${Object.entries(TOPICS).map(topic).join('')}</div>
<div class="row" style="margin-top:24px">${w ? `<button class="pri" data-go="cau-sai">Làm lại ${w} câu chưa đúng</button>` : '<p class="dim">Câu làm sai sẽ được gom ở đây để bạn làm lại.</p>'}</div></section>
${db.h.length ? `<section class="band tint"><h2>Lịch sử thi thử</h2><table class="hist"><tr><th>Ngày</th><th>Đề</th><th>Điểm</th><th>Thời gian làm</th></tr>${db.h.slice(-10).reverse().map(h => `<tr><td>${new Date(h.t).toLocaleDateString('vi-VN')}</td><td>${EXAMS.find(e => e.id === h.id)?.name ?? ''}</td><td><b>${num(h.p)}</b></td><td>${h.m} phút</td></tr>`).join('')}</table></section>` : ''}
<section class="band"><div class="notes"><div><h3>Cách tính điểm</h3><p>Trắc nghiệm nhiều lựa chọn 0,25 điểm một câu (đề Phú Thọ 0,35). Trả lời ngắn 0,5 điểm một câu. Tự luận 1 điểm một câu, bạn tự chấm theo lời giải.</p><p>Câu đúng sai: đúng 1, 2, 3, 4 ý được 0,1; 0,25; 0,5; 1 điểm. Thang này và điểm từng phần của đề Tuyên Quang không in trong đề, trang tạm áp dụng theo cách chấm phổ biến.</p></div>
<div><h3>Nguồn và lưu bài</h3><p>Đề của các Sở GD&amp;ĐT. Đáp án và lời giải do AI &amp; TOANMATH.com thực hiện, được rút gọn ở đây, chỉ để tham khảo, không thay thế đáp án chính thức.</p><p>Bài làm lưu trong trình duyệt này; đổi máy hoặc xoá dữ liệu duyệt web sẽ mất.</p></div></div></section>`;
}

/* ---------- Trang làm bài ---------- */
const nameOf = q => cur.key.startsWith('de-') ? `Câu ${q.no}` : `Câu ${cur.list.indexOf(q.id) + 1}`;
function body(q) {
  const a = cur.a[q.id], s = seen(q), dis = s ? ' disabled' : '';
  let h = '';
  if (q.kind === 'mc') {
    h = `<div class="opts${q.opts.some(o => o.length > 60) ? ' long' : ''}" role="radiogroup" aria-label="${nameOf(q)}">${q.opts.map((o, i) => {
      const c = s && i === q.ans ? ' good' : s && a === i ? ' bad' : '';
      return `<label class="opt${c}"><input type="radio" id="${q.id}-${i}" name="${q.id}" data-v="${i}"${a === i ? ' checked' : ''}${dis}><b class="bub">${L[i]}</b><span>${math(o)}</span>${c ? `<span class="mark">${i === q.ans ? 'Đáp án đúng' : 'Bạn chọn'}</span>` : ''}</label>`;
    }).join('')}</div>`;
  } else if (q.kind === 'tf') {
    h = q.items.map((it, i) => {
      const v = a?.[i];
      return `<div class="ds${s ? v === it[1] ? ' good' : ' bad' : ''}" role="radiogroup" aria-label="Ý ${'abcd'[i]}"><span><b>${'abcd'[i]})</b> ${math(it[0])}</span><span class="two">${[1, 0].map(k => `<label><input type="radio" id="${q.id}-${i}-${k}" name="${q.id}-${i}" data-i="${i}" data-v="${k}" aria-label="${k ? 'Đúng' : 'Sai'}"${v === k ? ' checked' : ''}${dis}><b class="bub">${k ? 'Đ' : 'S'}</b></label>`).join('')}</span>${s ? `<div class="why"><b>${it[1] ? 'Đúng.' : 'Sai.'}</b> ${rich(it[2], q)}</div>` : ''}</div>`;
    }).join('');
  } else if (q.kind === 'sa') {
    h = `<div class="ans"><label for="${q.id}-in">Đáp số</label><input type="text" id="${q.id}-in" inputmode="text" autocomplete="off" value="${esc(a ?? '')}"${dis}><span>${q.unit ?? ''}</span></div>${s ? '' : '<p class="dim">Dùng dấu phẩy cho số thập phân, ví dụ −2,5.</p>'}`;
  } else h = `<textarea id="${q.id}-in" aria-label="Bài làm ${nameOf(q)}" placeholder="Gõ bài làm hoặc ghi kết quả bạn làm ra giấy"${dis}>${esc(a ?? '')}</textarea>`;
  if (s) {
    const f = frac(q, cur);
    if (q.kind !== 'es') h += `<p class="verdict ${f === 1 ? 'g' : 'b'}">${f === 1 ? 'Đúng' : !has(q, a) ? 'Chưa trả lời' : f ? 'Đúng một phần' : 'Chưa đúng'}, ${num(f * q.pt)}/${num(q.pt)} điểm${q.kind === 'sa' ? `. Đáp số: ${num(q.ans)}` : ''}</p>`;
    if (q.sol) h += `<div class="sol"><b>Lời giải</b>${rich(q.sol, q)}</div>`;
    if (q.kind === 'es') h += `<div class="self"><p><b>Tự chấm theo lời giải</b></p><div class="row">${[0, .25, .5, .75, 1].map(v => `<button data-self="${v}" aria-pressed="${f === v}">${num(v)}</button>`).join('')}</div></div>`;
    if (!cur.done) h += `<div class="check"><button data-redo>Làm lại câu này</button></div>`;
  } else if (cur.mode === 'luyen') h += `<div class="check"><button data-check>${q.kind === 'es' ? 'Xem lời giải' : 'Kiểm tra'}</button></div>`;
  return h;
}
const card = q => `<article class="q" id="${q.id}" data-q="${q.id}"><header><h3>${nameOf(q)}${cur.key.startsWith('de-') ? '' : ` <span class="dim">(${q.ex.name})</span>`}</h3>${cur.done ? '' : `<button data-flag aria-pressed="${!!cur.flag[q.id]}">Xem lại sau</button>`}</header><div>${rich(q.text, q)}</div><div class="body">${body(q)}</div></article>`;

function sheetHTML() {
  const line = q => {
    const a = cur.a[q.id], s = seen(q), d = s ? ' disabled' : '';
    const b = (on, right, txt, attr) => `<button class="${on ? 'on' : ''}${s && right ? ' g' : ''}${s && on && !right ? ' w' : ''}" ${attr} aria-label="${nameOf(q)}: ${txt}" aria-pressed="${on}"${d}>${txt}</button>`;
    const cell = q.kind === 'mc' ? L.map((l, i) => b(a === i, i === q.ans, l, `data-set="${i}"`)).join('')
      : q.kind === 'tf' ? q.items.map((it, i) => `<span title="${a?.[i] == null ? 'Chưa chọn' : a[i] ? 'Đúng' : 'Sai'}">${'abcd'[i]} <b>${a?.[i] == null ? '…' : a[i] ? 'Đ' : 'S'}</b></span>`).join('')
      : q.kind === 'sa' ? `<span><b>${esc(a || '…')}</b></span>` : `<span>${a ? 'Đã ghi' : '…'}</span>`;
    return `<div class="ln${cur.flag[q.id] ? ' flag' : ''}" data-q="${q.id}"><a href="#${q.id}" data-jump="${q.id}">${cur.key.startsWith('de-') ? q.no : cur.list.indexOf(q.id) + 1}</a><div>${cell}</div></div>`;
  };
  const qs = listOf(cur), short = { mc: 'Phần I', tf: 'Phần II', sa: 'Phần III', es: 'Phần IV' };
  const groups = cur.key.startsWith('de-') ? Object.keys(short).map(k => [short[k], qs.filter(q => q.kind === k)]) : [['', qs]];
  return `<h2>Phiếu trả lời</h2><p class="dim">Đã làm ${qs.filter(q => full(q, cur.a[q.id])).length}/${qs.length} câu</p>${groups.filter(g => g[1].length).map(([t, g]) => `${t ? `<h3>${t}</h3>` : ''}<div class="cols">${g.map(line).join('')}</div>`).join('')}<button id="shut">Đóng phiếu</button>`;
}
function resultHTML() {
  if (!cur.done) return '';
  const qs = listOf(cur), un = qs.filter(q => q.kind === 'es' && frac(q, cur) == null).length;
  const row = (name, g) => { const m = g.reduce((t, q) => t + q.pt, 0), p = g.reduce((t, q) => t + (frac(q, cur) ?? 0) * q.pt, 0); return `<div><span>${name}</span><b>${num(p)}/${num(m)}</b><span class="meter"><u style="width:${p / m * 100}%"></u></span></div>`; };
  const by = (keys, f) => keys.map(([k, n]) => [n, qs.filter(q => f(q) === k)]).filter(x => x[1].length).map(x => row(...x)).join('');
  return `<h2>Kết quả đề ${esc(qs[0].ex.name)}</h2><p class="score">${num(total(cur))}<small> / 10</small></p>${un ? `<p>Còn ${un} câu tự luận chưa tự chấm. Kéo xuống Phần IV, so với lời giải rồi chọn điểm.</p>` : ''}
<div class="bars">${by(Object.entries(PARTS), q => q.kind)}</div><h3>Theo chủ đề</h3><div class="bars">${by(Object.entries(TOPICS), q => q.tp)}</div>
<div class="row"><button id="wrong" aria-pressed="${onlyWrong}">${onlyWrong ? 'Hiện tất cả câu' : 'Chỉ hiện câu chưa đúng'}</button><button class="pri" data-new="${qs[0].ex.id}" data-mode="thi">Làm lại đề</button><button data-go="">Trang chủ</button></div>`;
}
function barHTML() {
  const b = $('#bar');
  b.innerHTML = `${cur.left != null && !cur.done ? '<span id="clock" role="timer"></span>' : ''}<button id="open">Phiếu</button>${cur.key.startsWith('de-') && !cur.done ? '<button class="pri" id="submit">Nộp bài</button>' : ''}`;
  tickView();
}
function tickView() {
  const c = $('#clock'); if (!c) return;
  const t = Math.max(0, Math.ceil(cur.left));
  c.textContent = `${String(t / 60 | 0).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; c.classList.toggle('low', t <= 300);
}
function work(s, title) {
  cur = s; onlyWrong = false; root.className = 'in'; document.title = title; clearInterval(timer);
  let last = '';
  const cards = listOf(s).map(q => { const p = s.key.startsWith('de-') && q.kind !== last ? `<h2 class="part">${PARTS[last = q.kind]}</h2>` : ''; return p + card(q); }).join('');
  app.innerHTML = `<div class="work"><div><section class="result" id="result"${s.done ? '' : ' hidden'}>${resultHTML()}</section><h1 id="ttl">${title}</h1>${s.mode === 'thi' && !s.done ? '<p class="dim">Đồng hồ chỉ chạy khi trang đang mở. Hết giờ, bài tự nộp.</p>' : ''}${cards}${s.key.startsWith('de-') && !s.done ? '<div class="row" style="margin-top:24px"><button class="pri" data-submit>Nộp bài</button></div>' : ''}</div><aside id="sheet" aria-label="Phiếu trả lời">${sheetHTML()}</aside></div>`;
  barHTML(); scrollTo(0, 0);
  if (s.left != null && !s.done) { lastTick = Date.now(); timer = setInterval(tick, 1000); }
}
function tick() {
  const n = Date.now(); cur.left -= Math.min(90, (n - lastTick) / 1000); lastTick = n;   // máy ngủ lâu không bị trừ hết giờ
  tickView(); save();
  if (cur.left <= 0) { if ($('#dlg').open) $('#dlg').close(); submit(); }
}
const side = () => { const a = $('#sheet'), y = a.scrollTop; a.innerHTML = sheetHTML(); a.scrollTop = y; };
const redraw = q => { document.querySelector(`article[data-q="${q.id}"] .body`).innerHTML = body(q); side(); };
function submit() {
  if (!cur || cur.done) return;
  cur.done = true; listOf(cur).forEach(note);
  if (cur.mode === 'thi') { cur.hid = Date.now(); const e = listOf(cur)[0].ex; db.h.push({ id: e.id, t: cur.hid, p: total(cur), m: Math.max(1, Math.round(e.min - Math.max(0, cur.left) / 60)) }); }
  save(); work(cur, document.title);
}
function ask(text, yes, fn) { $('#dlg-text').textContent = text; $('#dlg-yes').textContent = yes; $('#dlg-yes').onclick = () => { $('#dlg').close(); fn(); }; $('#dlg').showModal(); }
$('#dlg-no').onclick = () => $('#dlg').close();
function askSubmit() {
  const m = listOf(cur).filter(q => q.kind !== 'es' && !full(q, cur.a[q.id])).length;
  ask(m ? `Còn ${m} câu trắc nghiệm chưa làm xong. Bạn vẫn muốn nộp bài?` : 'Nộp bài và xem điểm?', 'Nộp bài', submit);
}
function setAns(q, v, i) {
  if (seen(q)) return;
  if (q.kind === 'tf') { const a = cur.a[q.id] ??= [null, null, null, null]; a[i] = v; } else cur.a[q.id] = v;
  save();
}

/* ---------- Sự kiện ---------- */
const go = h => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
document.addEventListener('click', ev => {
  const t = ev.target.closest('button,a'); if (!t) return;
  const d = t.dataset, q = cur && QS[t.closest('[data-q]')?.dataset.q];
  if (t.id === 'home') { ev.preventDefault(); go(''); }
  else if (d.jump) { ev.preventDefault(); root.classList.remove('sheet-open'); const el = document.getElementById(d.jump); el.hidden = false; el.scrollIntoView(); }
  else if (d.go != null) go(d.go);
  else if (d.new) {
    const e = EXAMS.find(x => x.id === d.new), k = 'de-' + e.id, old = db.s[k];
    const start = () => { db.s[k] = fresh(k, d.mode, e.q.map(x => x.id), d.mode === 'thi' ? e.min : 0); save(); go(k); };
    old && !old.done ? ask('Bài đang làm dở của đề này sẽ bị xoá. Làm lại từ đầu?', 'Làm lại', start) : start();
  }
  else if (t.id === 'submit' || 'submit' in d) askSubmit();
  else if (t.id === 'open') { side(); root.classList.toggle('sheet-open'); }
  else if (t.id === 'shut') root.classList.remove('sheet-open');
  else if (t.id === 'wrong') {
    onlyWrong = !onlyWrong; $('#result').innerHTML = resultHTML();
    for (const x of listOf(cur)) document.getElementById(x.id).hidden = onlyWrong && frac(x, cur) === 1;
  }
  else if (!q) return;
  else if ('flag' in d) { cur.flag[q.id] = !cur.flag[q.id]; t.setAttribute('aria-pressed', cur.flag[q.id]); save(); side(); }
  else if (d.set != null) { setAns(q, +d.set); redraw(q); }
  else if ('check' in d) { cur.shown[q.id] = 1; note(q); save(); redraw(q); }
  else if ('redo' in d) { delete cur.shown[q.id]; delete cur.a[q.id]; delete cur.self[q.id]; save(); redraw(q); }
  else if (d.self != null) {
    cur.self[q.id] = +d.self; note(q);
    const h = db.h.find(x => x.t === cur.hid); if (h) h.p = total(cur);
    save(); redraw(q); $('#result').innerHTML = resultHTML();
  }
});
document.addEventListener('change', ev => {
  const t = ev.target, q = cur && QS[t.closest('article[data-q]')?.dataset.q];
  if (q && t.type === 'radio') { setAns(q, +t.dataset.v, +t.dataset.i); side(); }
});
document.addEventListener('input', ev => {
  const t = ev.target, q = cur && QS[t.closest('article[data-q]')?.dataset.q];
  if (q && t.type !== 'radio') { setAns(q, t.value); side(); }
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') root.classList.remove('sheet-open'); });

function route() {
  const h = location.hash.slice(1), e = EXAMS.find(x => 'de-' + x.id === h), tp = h.startsWith('chu-de-') && h.slice(7);
  if (e && db.s[h]) return work(db.s[h], `Đề ${e.name}`);
  if (TOPICS[tp]) { db.s[h] ??= fresh(h, 'luyen', Object.values(QS).filter(q => q.tp === tp).map(q => q.id)); save(); return work(db.s[h], TOPICS[tp]); }
  if (h === 'cau-sai' && wrongIds().length) { db.s[h] = fresh(h, 'luyen', wrongIds()); return work(db.s[h], 'Câu chưa đúng'); }
  home(); scrollTo(0, 0);
}
function start(kept) { const v = load() ?? kept; if (v?.s) db = { s: {}, h: [], r: {}, ...v }; addEventListener('hashchange', route); route(); }
const hot = window.claude?.hot;
hot?.snapshot?.(() => db);
hot?.ready ? hot.ready(start) : start(hot?.data);
}
