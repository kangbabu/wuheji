// 期末周复刻 · 视图与交互（无框架，hash 路由）
import * as DB from './db.js';
import { readDocx, parseBankText } from './docx.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const tabbar = $('#tabbar');
const toastEl = $('#toast');

const TONE = { amber: '#ffc400', rose: '#e76f8f', sky: '#59b8d8', mint: '#3f9e83', violet: '#8b7ad6', ink: '#17150f' };
const COLORS = ['amber', 'rose', 'sky', 'mint', 'violet', 'ink'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const letter = (i) => 'ABCDEFGH'[i] || String(i + 1);
const nowId = (p) => p + '-' + Math.random().toString(36).slice(2, 8);

function tex(expr, display) {
  if (!window.katex) return esc(expr);
  try { return window.katex.renderToString(expr, { displayMode: display, throwOnError: false, output: 'html' }); }
  catch (e) { return esc(expr); }
}
function math(text) {
  const src = String(text ?? '');
  if (!window.katex) return esc(src);
  let out = '', i = 0, m;
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  while ((m = re.exec(src))) {
    out += esc(src.slice(i, m.index));
    out += m[1] != null ? tex(m[1], true) : tex(m[2], false);
    i = re.lastIndex;
  }
  return out + esc(src.slice(i));
}

let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 1800);
}
function fmtDate(ts) {
  const d = new Date(ts), p = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtDur(s) { s = s || 0; return `${Math.floor(s / 60)} 分 ${s % 60} 秒`; }

// ------------------------------------------------------------------ 状态
const S = { subjects: [], questions: [], sessions: [], wrongs: {}, attempt: null, result: null };

async function loadAll() {
  [S.subjects, S.questions, S.sessions] = await Promise.all([DB.listSubjects(), DB.listQuestions(), DB.listSessions()]);
  S.wrongs = (await DB.getSetting('wrongs', {})) || {};
}
const qOf = (sid) => S.questions.filter((q) => q.subjectId === sid);
const subjOf = (id) => S.subjects.find((s) => s.id === id);
function accuracyOf(list) {
  const t = list.reduce((n, s) => n + (s.total || 0), 0);
  const c = list.reduce((n, s) => n + (s.correct || 0), 0);
  return t ? Math.round((c / t) * 100) : null;
}

// ------------------------------------------------------------------ 路由
const go = (h) => { location.hash = '#/' + h; };
const map = { home, practice, result, wrong, stats, bank, word };

function route() {
  const [name, arg] = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  (map[name] || home)(arg);
  tabbar.querySelectorAll('button').forEach((b) => {
    const cur = name === 'practice' || name === 'result' ? 'home' : name;
    if (b.dataset.tab === cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  tabbar.style.display = name === 'practice' ? 'none' : '';
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', route);

// ------------------------------------------------------------------ 首页
function ringSVG(pct) {
  const R = 52, C = 2 * Math.PI * R, v = pct == null ? 0 : pct;
  return `<svg viewBox="0 0 128 128" aria-hidden="true">
    <circle cx="64" cy="64" r="${R}" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="11"/>
    <circle cx="64" cy="64" r="${R}" fill="none" stroke="rgba(23,21,15,.06)" stroke-width="11"/>
    <circle cx="64" cy="64" r="${R - 10}" fill="none" stroke="rgba(23,21,15,.18)" stroke-width="2"
            stroke-dasharray="1 5.6" stroke-linecap="round"/>
    <circle cx="64" cy="64" r="${R}" fill="none" stroke="#17150f" stroke-width="11" stroke-linecap="round"
            stroke-dasharray="${(C * v) / 100} ${C}" opacity="${v ? .9 : 0}"/>
  </svg>`;
}

function home() {
  const recent = S.sessions.slice(0, 30);
  const pct = accuracyOf(recent);
  const wrongCount = Object.keys(S.wrongs).length;

  view.innerHTML = `
  <p class="eyebrow">选择题练习 · 本地题库</p>
  <h1 class="title">期末周<span class="dot">.</span></h1>
  <p class="lede">把不会的，练成会的。<br>选题、作答、交卷，错题一次看清。</p>

  <div class="stats glass">
    <div><b>${S.subjects.length}</b><span>个学科</span></div>
    <div><b>${S.questions.length}</b><span>道题目</span></div>
    <div><b>${S.sessions.length}</b><span>次练习</span></div>
    <div><b>${pct == null ? '—' : pct + '%'}</b><span>近 30 次正确率</span></div>
  </div>

  <div class="pill-row"><span class="badge-pill">📖 ${S.questions.length} 道题在库</span></div>

  <section class="ringcard glass">
    <div class="head"><span class="live"><i></i>整体掌握度</span><span>RECENT 30</span></div>
    <div class="ringwrap">${ringSVG(pct)}<div class="mid"><b>${pct == null ? '—' : pct + '%'}</b><span>${pct == null ? '还没有练习' : '近 30 次'}</span></div></div>
    <div class="foot"><span>◎ 目标 85%</span><span>${pct == null ? '等待第一次练习' : pct >= 85 ? '已达标' : '继续加油'}</span></div>
  </section>

  <div class="sec"><h2>开始一次练习</h2><small>Start a round</small>
    ${wrongCount ? `<a href="#/wrong">错题本 ${wrongCount}</a>` : ''}</div>

  <div class="card glass">
    ${S.subjects.length ? `
      <div class="field"><label>选择学科</label>
        <div class="subjects" id="pick">
          ${S.subjects.map((s) => `<button class="subject" data-sid="${s.id}" style="--tone:${TONE[s.color] || TONE.amber}">
            <i></i><span><b>${esc(s.name)}</b><small>${qOf(s.id).length} 题</small></span></button>`).join('')}
        </div>
      </div>
      <div class="field"><label>题量</label>
        <div class="subjects" id="counts" style="grid-template-columns:repeat(3,1fr)">
          ${[5, 10, 20].map((n) => `<button class="subject" data-n="${n}" style="justify-content:center"><span><b>${n} 题</b></span></button>`).join('')}
        </div>
      </div>
      <div class="qfoot"><button class="btn primary" id="startBtn">开始练习</button></div>
    ` : `<div class="empty">还没有学科。<br>去「题库」新建一个，或者导入题库 JSON。</div>`}
  </div>

  ${recent.length ? `
  <div class="sec"><h2>最近练习</h2><small>Recent</small><a href="#/stats">统计 →</a></div>
  <div class="list">${recent.slice(0, 5).map((s) => `
    <div class="row"><div class="main">
      <b>${esc(subjOf(s.subjectId)?.name || '未知')} · ${s.correct}/${s.total}</b>
      <small>${fmtDate(s.createdAt)} · ${Math.round((s.correct / Math.max(1, s.total)) * 100)}%</small>
    </div></div>`).join('')}</div>` : ''}
  `;

  let sid = S.subjects[0]?.id || null;
  let count = 10;

  const pick = view.querySelectorAll('#pick .subject');
  pick.forEach((b) => {
    if (b.dataset.sid === sid) { b.style.borderColor = '#17150f'; b.style.boxShadow = '0 0 0 2px rgba(23,21,15,.1)'; }
    b.onclick = () => {
      sid = b.dataset.sid;
      pick.forEach((x) => { x.style.borderColor = 'rgba(255,255,255,.7)'; x.style.boxShadow = ''; });
      b.style.borderColor = '#17150f'; b.style.boxShadow = '0 0 0 2px rgba(23,21,15,.1)';
    };
  });

  const counts = view.querySelectorAll('#counts .subject');
  counts.forEach((b) => {
    if (Number(b.dataset.n) === count) { b.style.background = '#17150f'; b.style.color = '#fff'; }
    b.onclick = () => {
      count = Number(b.dataset.n);
      counts.forEach((x) => { x.style.background = ''; x.style.color = ''; });
      b.style.background = '#17150f'; b.style.color = '#fff';
    };
  });

  const start = $('#startBtn');
  if (start) start.onclick = () => startPractice({ subjectId: sid, count });
}

// ------------------------------------------------------------------ 练习
function startPractice({ subjectId = null, count = 10, wrongOnly = false, ids = null }) {
  let pool = ids ? S.questions.filter((q) => ids.includes(q.id))
                 : S.questions.filter((q) => (subjectId ? q.subjectId === subjectId : true));
  if (wrongOnly) pool = pool.filter((q) => S.wrongs[q.id]);
  if (!pool.length) return toast('这里还没有可练的题');

  pool = pool.slice().sort(() => Math.random() - 0.5).slice(0, count);
  S.attempt = { ids: pool.map((q) => q.id), idx: 0, answers: {}, startedAt: Date.now(), subjectId: subjectId || pool[0].subjectId };
  DB.saveAttempt(S.attempt);
  go('practice');
}

let timerId = 0;
function startTimer(from) {
  clearInterval(timerId);
  const tick = () => {
    const el = $('#timer');
    if (!el) return clearInterval(timerId);
    const s = Math.floor((Date.now() - from) / 1000);
    el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };
  tick();
  timerId = setInterval(tick, 1000);
}

function practice() {
  const a = S.attempt;
  if (!a) return go('home');
  const q = S.questions.find((x) => x.id === a.ids[a.idx]);
  if (!q) return go('home');
  const picked = a.answers[q.id];
  const done = Object.keys(a.answers).length;
  const last = a.idx === a.ids.length - 1;

  view.innerHTML = `
  <div class="qhead">
    <button class="back" id="back" aria-label="返回">←</button>
    <div class="t"><b>${esc(subjOf(q.subjectId)?.name || '练习')}</b><span>第 ${a.idx + 1} 题 / 共 ${a.ids.length} 题</span></div>
    <span class="timer" id="timer">00:00</span>
  </div>
  <div class="progress"><i style="width:${((a.idx + 1) / a.ids.length) * 100}%"></i></div>

  <div class="qcard glass">
    <div class="tag">单选 · 题 ${a.idx + 1}</div>
    <div class="stem">${math(q.stem)}</div>
    <div class="opts" id="opts">
      ${q.options.map((o, i) => `<button class="opt" data-i="${i}" aria-pressed="${picked === i}">
        <span class="k">${letter(i)}</span><span>${math(o)}</span></button>`).join('')}
    </div>
  </div>

  <div class="qfoot">
    <button class="btn ghost" id="prev" ${a.idx === 0 ? 'disabled' : ''}>上一题</button>
    ${last ? `<button class="btn primary" id="submit">交卷</button>` : `<button class="btn primary" id="next">下一题</button>`}
  </div>

  <div class="sec"><h2>答题卡</h2><small>${done}/${a.ids.length} 已答</small></div>
  <div class="card glass"><div class="sheet" id="sheet">
    ${a.ids.map((id, i) => `<button data-go="${i}" class="${a.answers[id] != null ? 'done' : ''} ${i === a.idx ? 'now' : ''}">${i + 1}</button>`).join('')}
  </div></div>`;

  $('#back').onclick = () => { DB.saveAttempt(a); go('home'); };
  view.querySelectorAll('#opts .opt').forEach((b) => {
    b.onclick = () => {
      a.answers[q.id] = Number(b.dataset.i);
      DB.saveAttempt(a);
      view.querySelectorAll('#opts .opt').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const card = view.querySelector(`#sheet button[data-go="${a.idx}"]`);
      if (card) card.classList.add('done');
    };
  });
  const prev = $('#prev'); if (prev) prev.onclick = () => { a.idx--; DB.saveAttempt(a); practice(); };
  const next = $('#next'); if (next) next.onclick = () => { a.idx++; DB.saveAttempt(a); practice(); };
  const sub = $('#submit'); if (sub) sub.onclick = () => finishPractice();
  view.querySelectorAll('#sheet button').forEach((b) => {
    b.onclick = () => { a.idx = Number(b.dataset.go); DB.saveAttempt(a); practice(); };
  });
  startTimer(a.startedAt);
}

async function finishPractice() {
  const a = S.attempt;
  if (!a) return;
  const qs = a.ids.map((id) => S.questions.find((q) => q.id === id)).filter(Boolean);
  const answers = qs.map((q) => a.answers[q.id] ?? null);
  const correct = qs.filter((q, i) => answers[i] === q.answer).length;

  const session = {
    id: nowId('sess'), subjectId: a.subjectId, createdAt: Date.now(),
    total: qs.length, correct, durationSec: Math.round((Date.now() - a.startedAt) / 1000),
    questionIds: qs.map((q) => q.id), answers,
  };
  await DB.addSession(session);

  const wrongs = { ...S.wrongs };
  qs.forEach((q, i) => {
    if (answers[i] === q.answer) delete wrongs[q.id];
    else wrongs[q.id] = (wrongs[q.id] || 0) + 1;
  });
  await DB.setSetting('wrongs', wrongs);
  S.wrongs = wrongs;
  S.sessions.unshift(session);
  S.result = { session, qs, answers };
  DB.clearAttempt();
  S.attempt = null;
  clearInterval(timerId);
  go('result');
}

// ------------------------------------------------------------------ 结果
function result() {
  const r = S.result;
  if (!r) return go('home');
  const { session, qs, answers } = r;
  const pct = Math.round((session.correct / Math.max(1, session.total)) * 100);

  view.innerHTML = `
  <div class="qhead">
    <button class="back" id="back" aria-label="返回">←</button>
    <div class="t"><b>练习结果</b><span>${esc(subjOf(session.subjectId)?.name || '')} · 用时 ${fmtDur(session.durationSec)}</span></div>
  </div>
  <div class="card glass">
    <div class="score"><b>${pct}%</b><span>${session.correct} / ${session.total} 正确</span></div>
    <div class="progress" style="margin-top:14px"><i style="width:${pct}%"></i></div>
    <div class="qfoot" style="margin-top:16px">
      <button class="btn primary" id="again">再来一轮</button>
      <button class="btn" id="wrong">只练错题</button>
    </div>
  </div>
  <div class="sec"><h2>逐题回顾</h2><small>Review</small></div>
  <div class="review">
    ${qs.map((q, i) => {
      const ok = answers[i] === q.answer;
      return `<div class="item ${ok ? '' : 'bad'}">
        <div class="q">${i + 1}. ${math(q.stem)}</div>
        <div class="a">你选：<b>${answers[i] == null ? '未答' : letter(answers[i])}</b>　正确：<b>${letter(q.answer)} · ${math(q.options[q.answer])}</b>
        ${q.explanation ? `<br>解析：${math(q.explanation)}` : ''}</div>
      </div>`;
    }).join('')}
  </div>`;

  $('#back').onclick = () => go('home');
  $('#again').onclick = () => startPractice({ subjectId: session.subjectId, count: session.total });
  $('#wrong').onclick = () => {
    const ids = qs.filter((q, i) => answers[i] !== q.answer).map((q) => q.id);
    if (!ids.length) return toast('这轮全对，没有错题');
    startPractice({ ids, count: ids.length });
  };
}

// ------------------------------------------------------------------ 错题本
function wrong() {
  const ids = Object.keys(S.wrongs);
  const qs = S.questions.filter((q) => ids.includes(q.id));

  view.innerHTML = `
  <div class="sec"><h2>错题本</h2><small>${qs.length} 题</small></div>
  ${qs.length ? `
    <div class="card glass" style="margin-bottom:12px"><div class="qfoot" style="margin:0">
      <button class="btn primary" id="drill">练这些错题（${Math.min(qs.length, 20)}）</button></div></div>
    <div class="list">${qs.map((q) => `<div class="row">
      <div class="main"><b>${math(q.stem)}</b><small>${esc(subjOf(q.subjectId)?.name || '')} · 错 ${S.wrongs[q.id]} 次</small></div>
    </div>`).join('')}</div>`
    : `<div class="empty">还没有错题。<br>练习答错的题会自动进这里。</div>`}`;

  const b = $('#drill');
  if (b) b.onclick = () => startPractice({ ids: qs.map((q) => q.id), count: Math.min(qs.length, 20) });
}

// ------------------------------------------------------------------ 统计
function stats() {
  const recent = S.sessions.slice(0, 30);
  const pct = accuracyOf(recent);
  const bySub = S.subjects.map((s) => {
    const ss = S.sessions.filter((x) => x.subjectId === s.id);
    return { s, n: ss.length, acc: accuracyOf(ss) };
  }).filter((x) => x.n > 0);

  view.innerHTML = `
  <div class="sec"><h2>统计</h2><small>Insight</small></div>
  <div class="ringcard glass">
    <div class="head"><span class="live"><i></i>近 30 次</span><span>${recent.length} 次练习</span></div>
    <div class="ringwrap">${ringSVG(pct)}<div class="mid"><b>${pct == null ? '—' : pct + '%'}</b><span>正确率</span></div></div>
  </div>
  ${bySub.length ? `<div class="sec"><h2>分学科</h2><small>By subject</small></div>
  <div class="list">${bySub.map(({ s, n, acc }) => `<div class="row">
    <div class="main"><b>${esc(s.name)}</b><small>${n} 次 · 正确率 ${acc}%</small></div>
    <div style="width:92px"><div class="progress" style="margin:0"><i style="width:${acc}%;background:${TONE[s.color] || TONE.amber}"></i></div></div>
  </div>`).join('')}</div>` : ''}
  <div class="sec"><h2>历史</h2><small>History</small></div>
  <div class="list">${S.sessions.length ? S.sessions.slice(0, 20).map((s) => `<div class="row">
    <div class="main"><b>${esc(subjOf(s.subjectId)?.name || '')} · ${s.correct}/${s.total}</b><small>${fmtDate(s.createdAt)} · ${fmtDur(s.durationSec)}</small></div>
    <b style="font-size:15px">${Math.round((s.correct / Math.max(1, s.total)) * 100)}%</b>
  </div>`).join('') : `<div class="empty">还没有练习记录</div>`}</div>`;
}

// ------------------------------------------------------------------ 题库
let bankSubject = null;

function bank(arg) {
  if (arg) bankSubject = arg;
  if (!bankSubject && S.subjects.length) bankSubject = S.subjects[0].id;
  const cur = subjOf(bankSubject);
  const list = cur ? qOf(cur.id) : [];

  view.innerHTML = `
  <div class="sec"><h2>题库管理</h2><small>Bank</small></div>
  <div class="card glass">
    <div class="field" style="margin-top:0"><label>学科</label>
      <div class="subjects">
        ${S.subjects.map((s) => `<button class="subject" data-sid="${s.id}" style="--tone:${TONE[s.color] || TONE.amber};${s.id === bankSubject ? 'border-color:#17150f' : ''}">
          <i></i><span><b>${esc(s.name)}</b><small>${qOf(s.id).length} 题</small></span></button>`).join('')}
        <button class="subject add" id="addSubj">+ 新建学科</button>
      </div>
    </div>
    <div class="qfoot" style="margin-top:14px">
      <button class="btn ghost" id="impWord">导入 Word</button>
      <button class="btn ghost" id="imp">导入 JSON</button>
      <button class="btn ghost" id="exp">导出 JSON</button>
    </div>
    <div class="qfoot" style="margin-top:8px">
      <button class="btn primary" id="addQ" ${cur ? '' : 'disabled'}>+ 添加题目</button>
      ${cur ? `<button class="btn ghost" id="delSubj">删学科</button>` : ''}
    </div>
  </div>
  ${cur ? `<div class="sec"><h2>${esc(cur.name)}</h2><small>${list.length} 题</small></div>
  <div class="list">${list.length ? list.map((q) => `<div class="row">
    <div class="main"><b>${math(q.stem)}</b><small>答案 ${letter(q.answer)} · ${math(q.options[q.answer] || '')}</small></div>
    <div class="act"><button class="iconbtn" data-edit="${q.id}">✎</button><button class="iconbtn" data-del="${q.id}">✕</button></div>
  </div>`).join('') : `<div class="empty">这个学科还没有题目</div>`}</div>` : ''}`;

  view.querySelectorAll('[data-sid]').forEach((b) => { b.onclick = () => { bankSubject = b.dataset.sid; bank(); }; });
  $('#addSubj').onclick = () => editSubject(null);
  $('#addQ').onclick = () => cur && editQuestion(null);
  const del = $('#delSubj'); if (del) del.onclick = () => removeSubject(cur);
  $('#imp').onclick = importJSON;
  $('#impWord').onclick = () => go('word');
  $('#exp').onclick = exportJSON;
  view.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => editQuestion(S.questions.find((q) => q.id === b.dataset.edit)); });
  view.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('删除这道题？')) return;
      await DB.deleteQuestion(b.dataset.del);
      await loadAll(); bank();
    };
  });
}

// ------------------------------------------------------------------ 导入 Word
function word() {
  let parsed = null;

  view.innerHTML = `
  <div class="qhead">
    <button class="back" id="back" aria-label="返回">←</button>
    <div class="t"><b>导入 Word</b><span>支持 .docx，纯本地解析</span></div>
  </div>
  <div class="card glass">
    <div class="field" style="margin-top:0"><label>选择 Word 文件</label>
      <input type="file" id="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document">
    </div>
    <div class="field"><label>或者直接粘贴文本</label>
      <textarea id="paste" placeholder="1. 题干…&#10;A. 选项&#10;B. 选项&#10;答案：A&#10;解析：…"></textarea></div>
    <div class="qfoot"><button class="btn ghost" id="parseBtn">解析粘贴的文本</button></div>
  </div>
  <div id="out"></div>
  <p class="eyebrow" style="margin-top:14px">格式：题号. 题干 / A. B. C. D. 选项 / 答案：A / 解析：…（答案行与解析行可选）</p>`;

  const out = $('#out');
  $('#back').onclick = () => go('bank');

  const render = () => {
    if (!parsed) { out.innerHTML = ''; return; }
    const { questions, issues, lines } = parsed;
    out.innerHTML = `
    <div class="card glass" style="margin-top:12px">
      <div class="sec" style="margin:0 0 8px"><h2>识别结果</h2><small>${questions.length} 题</small></div>
      <p class="eyebrow">共 ${lines} 行 · 可导入 ${questions.length} 题${issues.length ? ` · ${issues.length} 处问题` : ''}</p>
      ${questions.length ? `
      <div class="field"><label>导入到</label>
        <select id="subj">${S.subjects.map((s) => `<option value="${s.id}" ${s.id === (bankSubject || S.subjects[0]?.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      </div>
      <div class="field"><label>或新建学科（填了就用它）</label><input id="newSubj" placeholder="例如 线性代数"></div>
      <div class="qfoot" style="margin-top:12px"><button class="btn primary" id="doImport">导入 ${questions.length} 题</button></div>` : ''}
      ${issues.length ? `<div class="field"><label>没识别的部分</label><div class="list">${issues.map((x) => `<div class="row"><div class="main"><b>${esc(x.reason)}</b><small>${esc(String(x.raw).slice(0, 80))}</small></div></div>`).join('')}</div></div>` : ''}
      ${questions.length ? `<div class="field"><label>预览</label><div class="list">${questions.map((q) => `<div class="row"><div class="main"><b>${math(q.stem)}</b><small>答案 ${letter(q.answer)} · ${q.options.length} 个选项${q.multi ? ' · 多选只取第一个字母' : ''}</small></div></div>`).join('')}</div></div>` : ''}
    </div>`;

    const btn = $('#doImport');
    if (btn) btn.onclick = async () => {
      const newName = $('#newSubj').value.trim();
      let sid = $('#subj') ? $('#subj').value : '';
      if (newName) {
        const s = DB.newSubject(newName, COLORS[S.subjects.length % COLORS.length]);
        await DB.putSubject(s);
        sid = s.id;
      }
      if (!sid) return toast('请先建一个学科');
      const now = Date.now();
      const hash = (str) => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; return h.toString(36); };
      let n = 0;
      for (const q of parsed.questions) {
        const id = 'q-doc-' + hash(q.stem + '|' + q.options.join('|'));
        await DB.putQuestion({ id, subjectId: sid, stem: q.stem, options: q.options, answer: q.answer, explanation: q.explanation || '', createdAt: now, updatedAt: now });
        n++;
      }
      await loadAll();
      bankSubject = sid;
      go('bank');
      toast(`已导入 ${n} 题`);
    };
  };

  const takeText = (text) => {
    try {
      parsed = parseBankText(text);
      render();
      if (!parsed.questions.length) toast('没有识别到题目，检查一下格式');
    } catch (e) { toast('解析失败：' + e.message); }
  };

  $('#file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { takeText((await readDocx(f)).join('\n')); }
    catch (err) { toast('读取失败：' + err.message); }
  };
  $('#parseBtn').onclick = () => {
    const t = $('#paste').value;
    if (!t.trim()) return toast('先粘贴文本');
    takeText(t);
  };
}

function sheet(html) {  const mask = document.createElement('div');
  mask.className = 'sheet-mask';
  mask.innerHTML = `<div class="sheet-body">${html}</div>`;
  mask.onclick = (e) => { if (e.target === mask) mask.remove(); };
  document.body.appendChild(mask);
  return mask;
}

function editSubject(s) {
  const data = s || DB.newSubject('', 'amber');
  const mask = sheet(`
    <h3>${s ? '编辑学科' : '新建学科'}</h3>
    <div class="field"><label>名称</label><input id="nm" value="${esc(data.name)}" placeholder="例如 高等数学"></div>
    <div class="field"><label>颜色</label>
      <div class="subjects" style="grid-template-columns:repeat(6,1fr)">
        ${COLORS.map((c) => `<button class="subject" data-c="${c}" style="justify-content:center;--tone:${TONE[c]};padding:10px"><i></i></button>`).join('')}
      </div>
    </div>
    <div class="qfoot"><button class="btn ghost" id="cancel">取消</button><button class="btn primary" id="ok">保存</button></div>`);

  let color = data.color;
  const paint = () => mask.querySelectorAll('[data-c]').forEach((x) => (x.style.borderColor = x.dataset.c === color ? '#17150f' : 'rgba(255,255,255,.7)'));
  mask.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { color = b.dataset.c; paint(); }; });
  paint();

  mask.querySelector('#cancel').onclick = () => mask.remove();
  mask.querySelector('#ok').onclick = async () => {
    const name = mask.querySelector('#nm').value.trim();
    if (!name) return toast('写个名字');
    await DB.putSubject({ ...data, name, color });
    mask.remove(); await loadAll(); bank(); toast('已保存');
  };
}

function editQuestion(q) {
  const subjectId = q?.subjectId || bankSubject;
  const data = q || { id: nowId('q'), subjectId, stem: '', options: ['', '', '', ''], answer: 0, explanation: '', createdAt: Date.now(), updatedAt: Date.now() };

  const mask = sheet(`
    <h3>${q ? '编辑题目' : '添加题目'}</h3>
    <div class="field"><label>题干（支持 $LaTeX$）</label><textarea id="stem" placeholder="例：设 $f(x)=x^2$，则 $f'(1)=$">${esc(data.stem)}</textarea></div>
    <div class="field"><label>选项</label><div id="opts">
      ${(data.options.length ? data.options : ['', '']).map((o, i) => `<div class="optline" style="display:flex;gap:8px;margin-bottom:8px">
        <input value="${esc(o)}" data-opt="${i}" placeholder="选项 ${letter(i)}"><button class="iconbtn" data-rm="${i}">✕</button></div>`).join('')}
    </div><button class="btn ghost" id="addOpt" style="width:100%">+ 增加选项</button></div>
    <div class="field"><label>正确答案</label><select id="ans">
      ${(data.options.length ? data.options : ['', '']).map((_, i) => `<option value="${i}" ${data.answer === i ? 'selected' : ''}>${letter(i)}</option>`).join('')}
    </select></div>
    <div class="field"><label>解析（可选）</label><textarea id="exp" placeholder="为什么是这个答案">${esc(data.explanation || '')}</textarea></div>
    <div class="qfoot"><button class="btn ghost" id="cancel">取消</button><button class="btn primary" id="ok">保存</button></div>`);

  const optsBox = mask.querySelector('#opts');
  const ansSel = mask.querySelector('#ans');
  const rebind = () => {
    const n = optsBox.querySelectorAll('[data-opt]').length;
    const cur = ansSel.value;
    ansSel.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i}">${letter(i)}</option>`).join('');
    ansSel.value = Number(cur) < n ? cur : 0;
  };
  optsBox.onclick = (e) => {
    const rm = e.target.closest('[data-rm]');
    if (!rm) return;
    if (optsBox.querySelectorAll('[data-opt]').length <= 2) return toast('至少 2 个选项');
    rm.parentElement.remove(); rebind();
  };
  mask.querySelector('#addOpt').onclick = () => {
    const n = optsBox.querySelectorAll('[data-opt]').length;
    if (n >= 8) return toast('最多 8 个选项');
    const div = document.createElement('div');
    div.style.cssText = 'display:flex;gap:8px;margin-bottom:8px';
    div.innerHTML = `<input data-opt="${n}" placeholder="选项 ${letter(n)}"><button class="iconbtn" data-rm="${n}">✕</button>`;
    optsBox.appendChild(div); rebind();
  };
  mask.querySelector('#cancel').onclick = () => mask.remove();
  mask.querySelector('#ok').onclick = async () => {
    const stem = mask.querySelector('#stem').value.trim();
    const options = [...optsBox.querySelectorAll('[data-opt]')].map((i) => i.value.trim()).filter(Boolean);
    const answer = Number(ansSel.value);
    if (!stem) return toast('题干不能为空');
    if (options.length < 2) return toast('至少 2 个选项');
    if (!(answer >= 0 && answer < options.length)) return toast('答案越界');
    await DB.putQuestion({ ...data, stem, options, answer, explanation: mask.querySelector('#exp').value.trim(), updatedAt: Date.now() });
    mask.remove(); await loadAll(); bank(); toast('已保存');
  };
}

async function removeSubject(s) {
  if (!confirm(`删除「${s.name}」及其全部题目？`)) return;
  await DB.deleteSubject(s.id);
  bankSubject = null;
  await loadAll(); bank(); toast('已删除');
}

function importJSON() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      const st = await DB.importBundle(JSON.parse(await f.text()));
      await loadAll(); bank();
      toast(`导入完成：+${st.questionsAdded} 题，更新 ${st.questionsUpdated} 题`);
    } catch (e) { toast('导入失败：' + e.message); }
  };
  inp.click();
}

async function exportJSON() {
  const data = await DB.exportBundle();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `期末周-题库-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('已导出');
}

// ------------------------------------------------------------------ 启动
tabbar.querySelectorAll('button').forEach((b) => { b.onclick = () => go(b.dataset.tab); });

(async function boot() {
  if (!location.hash) location.hash = '#/home';
  await loadAll();
  if (!S.subjects.length) {
    try {
      const r = await fetch('assets/demo-bank.json');
      if (r.ok) { await DB.importBundle(await r.json()); await loadAll(); }
    } catch (e) { /* file:// 下跳过 */ }
  }
  const draft = DB.loadAttempt();
  if (draft && draft.ids?.length) S.attempt = draft;
  route();
})();
