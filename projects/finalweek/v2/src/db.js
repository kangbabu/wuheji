// 期末周复刻 · 数据层
// 严格保持与原版相同的浏览器存储契约：
//   库名 finalweek；表 subjects / questions / sessions / settings
//   草稿 localStorage["finalweek:attempt:v1"]
// 这样用户的旧数据、旧导出文件、文档转题库产出的 JSON 都能直接续用。

export const DB_NAME = 'finalweek';
export const DB_VERSION = 1;
export const ATTEMPT_KEY = 'finalweek:attempt:v1';

export const COLORS = ['amber', 'rose', 'sky', 'mint', 'violet', 'ink'];

let _db = null;

export function openDB() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (!db.objectStoreNames.contains('subjects')) {
        const s = db.createObjectStore('subjects', { keyPath: 'id' });
        s.createIndex('order', 'order');
        s.createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('questions')) {
        const q = db.createObjectStore('questions', { keyPath: 'id' });
        q.createIndex('subjectId', 'subjectId');
        q.createIndex('createdAt', 'createdAt');
        q.createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains('sessions')) {
        const se = db.createObjectStore('sessions', { keyPath: 'id' });
        se.createIndex('subjectId', 'subjectId');
        se.createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

function tx(db, stores, mode = 'readonly') {
  return db.transaction(stores, mode);
}

function wrap(request) {
  return new Promise((res, rej) => {
    request.onsuccess = () => res(request.result);
    request.onerror = () => rej(request.error);
  });
}

const all = async (store) => wrap(tx(await openDB(), [store]).objectStore(store).getAll());

// ---- subjects -------------------------------------------------------------

export const listSubjects = () => all('subjects').then((a) => a.sort((x, y) => (x.order ?? 0) - (y.order ?? 0)));

export async function putSubject(s) {
  const db = await openDB();
  await wrap(tx(db, ['subjects'], 'readwrite').objectStore('subjects').put(s));
  return s;
}

export async function deleteSubject(id) {
  const db = await openDB();
  const t = tx(db, ['subjects', 'questions', 'sessions'], 'readwrite');
  t.objectStore('subjects').delete(id);
  for (const q of await wrap(t.objectStore('questions').index('subjectId').getAll(id))) t.objectStore('questions').delete(q.id);
  for (const s of await wrap(t.objectStore('sessions').index('subjectId').getAll(id))) t.objectStore('sessions').delete(s.id);
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
}

export function newSubject(name, color = 'amber') {
  return {
    id: 'subj-' + Math.random().toString(36).slice(2, 8),
    name, color,
    order: Date.now(),
    createdAt: Date.now(),
  };
}

// ---- questions ------------------------------------------------------------

export const listQuestions = () => all('questions');

export const listQuestionsOf = (subjectId) =>
  wrap(openDB().then((db) => tx(db, ['questions']).objectStore('questions').index('subjectId').getAll(subjectId)));

export async function putQuestion(q) {
  const db = await openDB();
  await wrap(tx(db, ['questions'], 'readwrite').objectStore('questions').put(q));
  return q;
}

export async function deleteQuestion(id) {
  const db = await openDB();
  await wrap(tx(db, ['questions'], 'readwrite').objectStore('questions').delete(id));
}

// ---- sessions -------------------------------------------------------------

export const listSessions = () => all('sessions').then((a) => a.sort((x, y) => (y.createdAt ?? 0) - (x.createdAt ?? 0)));

export async function addSession(s) {
  const db = await openDB();
  await wrap(tx(db, ['sessions'], 'readwrite').objectStore('sessions').put(s));
  return s;
}

// ---- settings -------------------------------------------------------------

export async function getSetting(key, fallback = null) {
  const db = await openDB();
  const row = await wrap(tx(db, ['settings']).objectStore('settings').get(key));
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  const db = await openDB();
  await wrap(tx(db, ['settings'], 'readwrite').objectStore('settings').put({ key, value }));
}

// ---- 导入 / 导出（与原版 JSON 完全同构）------------------------------------

export function validateBundle(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return ['不是有效的 JSON 对象'];
  if (data.app !== 'finalweek') errors.push('缺少 app: "finalweek"');
  const subjects = Array.isArray(data.subjects) ? data.subjects : [];
  const questions = Array.isArray(data.questions) ? data.questions : [];
  if (!subjects.length) errors.push('subjects 为空');
  const ids = new Set(subjects.map((s) => s && s.id).filter(Boolean));
  subjects.forEach((s, i) => {
    if (!s.id) errors.push(`subjects[${i}] 缺少 id`);
    if (!s.name) errors.push(`subjects[${i}] 缺少 name`);
    if (s.color && !COLORS.includes(s.color)) errors.push(`subjects[${i}] color 非法：${s.color}`);
  });
  questions.forEach((q, i) => {
    if (!q.id) errors.push(`questions[${i}] 缺少 id`);
    if (!ids.has(q.subjectId)) errors.push(`questions[${i}] subjectId 不存在：${q.subjectId}`);
    if (!q.stem) errors.push(`questions[${i}] 题干为空`);
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 8) errors.push(`questions[${i}] 选项数量应为 2–8`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) errors.push(`questions[${i}] answer 越界`);
  });
  return errors;
}

/** 合并导入：同 id 覆盖，新 id 追加。返回统计。 */
export async function importBundle(data) {
  const errors = validateBundle(data);
  if (errors.length) throw new Error(errors.slice(0, 6).join('；'));

  const db = await openDB();
  const t = tx(db, ['subjects', 'questions', 'sessions'], 'readwrite');
  const now = Date.now();
  let sAdd = 0, qAdd = 0, sUpd = 0, qUpd = 0;

  const subjStore = t.objectStore('subjects');
  const sIds = (await wrap(subjStore.getAll())).map((x) => x.id);
  for (const s of data.subjects) {
    const exists = sIds.includes(s.id);
    subjStore.put({ order: s.order ?? now, color: 'amber', createdAt: now, ...s });
    exists ? sUpd++ : sAdd++;
  }

  const qStore = t.objectStore('questions');
  const qIds = (await wrap(qStore.getAll())).map((x) => x.id);
  for (const q of data.questions || []) {
    const exists = qIds.includes(q.id);
    qStore.put({ explanation: '', createdAt: now, updatedAt: now, ...q });
    exists ? qUpd++ : qAdd++;
  }

  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
  return { subjectsAdded: sAdd, subjectsUpdated: sUpd, questionsAdded: qAdd, questionsUpdated: qUpd };
}

/** 导出：与原版导出格式同构，可直接导入原版或复刻版。 */
export async function exportBundle() {
  const [subjects, questions, sessions] = await Promise.all([all('subjects'), all('questions'), all('sessions')]);
  return {
    app: 'finalweek',
    version: 1,
    exportedAt: Date.now(),
    subjects,
    questions,
    sessions,
  };
}

// ---- 答题草稿 --------------------------------------------------------------

export function loadAttempt() {
  try {
    const raw = localStorage.getItem(ATTEMPT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveAttempt(a) {
  try { localStorage.setItem(ATTEMPT_KEY, JSON.stringify(a)); } catch { /* 配额满则忽略 */ }
}

export function clearAttempt() {
  try { localStorage.removeItem(ATTEMPT_KEY); } catch { /* ignore */ }
}
