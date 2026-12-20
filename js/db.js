/* db.js — 데이터 계층 (반 단위 다중 교사 체계)
 *
 * Firestore 구조
 *   teachers/{uid}                     : { email, createdAt }
 *   classes/{code}                     : { teacherUid, name, createdAt, archived, offDays[] }
 *                                         offDays = 반이 정한 '등교 안 하는 날' (YYYY-MM-DD 배열)
 *   classes/{code}/students/{번호}     : { number, name, pinHash }
 *   classes/{code}/results/{auto}      : 연습·도전 기록
 *   classes/{code}/best/{번호}         : 학생별 레벨 최고점 요약 { studentNo, best:{레벨:점수}, lastTs } — 랭킹용
 *   classes/{code}/logs/{auto}         : 접속 로그
 *   classes/{code}/game/state          : 반 보스 설정 { on, startTs, base, coefs[], exclude[] } — 교사만 쓴다 (game.js)
 *   classes/{code}/wallet/{번호}       : 반 보스에게 준 데미지 요약 { studentNo, dmg, startTs, lastTs } — 학생 기기가 자기 기록으로 계산해 쓴다
 *
 * ⚠️ Firestore 무료 요금제는 하루 읽기 5만 건까지다. 반 전체 기록을 자주 읽으면 금방 바닥나고,
 *    그러면 모든 읽기가 실패해 학생 기록이 '초기화'된 것처럼 보인다.
 *    그래서 학생 화면은 자기 기록만, 랭킹은 best 요약(학생 수만큼)만 읽는다.
 *    반 전체 기록은 교사 화면에서만 읽는다.
 *
 * Firebase 설정이 없으면 localStorage 로컬 모드로 동작한다.
 * 로컬 모드에서는 로그인도 흉내만 내므로(uid 'local') 배포 전 개발·테스트 전용이다.
 */
const DB = (() => {
const CACHE_MS = 60 * 1000;
const MINE_CACHE_MS = 30 * 60 * 1000;   // 내 기록 — 저장할 때 캐시에 직접 덧붙이므로 길게
const RANK_CACHE_MS = 5 * 60 * 1000;    // 랭킹 — 친구 점수는 몇 분 늦게 보여도 된다
const ALL_CACHE_MS = 10 * 60 * 1000;    // 반 전체 기록 (교사 화면 · 랭킹 대체 경로)
const STUDENTS_CACHE_MS = 30 * 60 * 1000;   // 명단 — 거의 바뀌지 않고, 교사가 고치면 invalidate() 로 바로 비운다
const WALLET_CACHE_MS = 3 * 60 * 1000;  // 반 보스 — 친구들이 준 데미지는 몇 분 늦게 보여도 된다
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 헷갈리는 O/I/L/0/1 제외

let db = null, fbAuth = null, mode = 'local';
let cache = {};   // key → {at, data}

/* ═══ 초기화 ═══ */
function init() {
  const cfg = window.FIREBASE_CONFIG;
  const configured = cfg && cfg.projectId && !/YOUR_|xxxxx/i.test(JSON.stringify(cfg));
  if (!configured || typeof firebase === 'undefined') { mode = 'local'; seedLocal(); return mode; }
  try {
    firebase.initializeApp(cfg);
    db = firebase.firestore();
    fbAuth = firebase.auth();
    mode = 'firestore';
  } catch (e) {
    console.warn('Firestore 초기화 실패 — 로컬 모드로 전환합니다.', e);
    mode = 'local'; seedLocal();
  }
  return mode;
}
const isLocal = () => mode === 'local';
const invalidate = () => { cache = {}; };
function cached(key, loader, ms = CACHE_MS) {
  const hit = cache[key];
  if (hit && Date.now() - hit.at < ms) return Promise.resolve(hit.data);
  return Promise.resolve(loader()).then(data => { cache[key] = { at: Date.now(), data }; return data; });
}

/* ═══ localStorage 저장소 ═══ */
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('mp.' + k)) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mp.' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('mp.' + k); } catch (e) {} }
};
function seedLocal() {
  if (!LS.get('classes')) {
    LS.set('classes', { LOCAL1: { teacherUid: 'local', name: '연습 반', createdAt: 0, archived: false } });
    LS.set('cls.LOCAL1.students', [
      { number:'1', name:'예시학생1', pinHash:'' },
      { number:'2', name:'예시학생2', pinHash:'' },
      { number:'3', name:'예시학생3', pinHash:'' }
    ]);
    LS.set('cls.LOCAL1.results', []);
    LS.set('cls.LOCAL1.logs', []);
  }
}

/* ═══ PIN 해시 ═══ */
const SALT = 'mathpractice::v1::';
async function hashPin(pin) {
  const text = SALT + String(pin);
  if (!(window.crypto && crypto.subtle)) return 'plain:' + text;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ═══ 교사 인증 ═══ */
function authErrMsg(e) {
  const c = e && e.code || '';
  if (c.includes('invalid-email')) return '이메일 형식이 올바르지 않습니다.';
  if (c.includes('email-already-in-use')) return '이미 가입된 이메일입니다. 로그인해 주세요.';
  if (c.includes('weak-password')) return '비밀번호는 6자 이상이어야 합니다.';
  if (c.includes('user-not-found') || c.includes('wrong-password') || c.includes('invalid-credential'))
    return '이메일 또는 비밀번호가 올바르지 않습니다.';
  if (c.includes('too-many-requests')) return '시도가 너무 많았습니다. 잠시 후 다시 해주세요.';
  if (c.includes('network')) return '네트워크 오류입니다. 연결을 확인해 주세요.';
  return '요청을 처리하지 못했습니다. (' + c + ')';
}

const auth = {
  current() {
    if (isLocal()) return LS.get('auth', null);
    const u = fbAuth.currentUser;
    return u ? { uid: u.uid, email: u.email } : null;
  },
  /** 로그인 상태가 정해지면 resolve (새로고침 시 세션 복원 대기) */
  ready() {
    if (isLocal()) return Promise.resolve(auth.current());
    return new Promise(res => { const off = fbAuth.onAuthStateChanged(u => { off(); res(u ? { uid:u.uid, email:u.email } : null); }); });
  },
  async signUp(email, pw) {
    if (isLocal()) { const u = { uid:'local', email }; LS.set('auth', u); return u; }
    try {
      const r = await fbAuth.createUserWithEmailAndPassword(email, pw);
      await db.collection('teachers').doc(r.user.uid).set({ email, createdAt: Date.now() }, { merge: true });
      return { uid: r.user.uid, email };
    } catch (e) { throw new Error(authErrMsg(e)); }
  },
  async signIn(email, pw) {
    if (isLocal()) { const u = { uid:'local', email }; LS.set('auth', u); return u; }
    try { const r = await fbAuth.signInWithEmailAndPassword(email, pw); return { uid:r.user.uid, email }; }
    catch (e) { throw new Error(authErrMsg(e)); }
  },
  async resetPassword(email) {
    if (isLocal()) return;
    try { await fbAuth.sendPasswordResetEmail(email); }
    catch (e) { throw new Error(authErrMsg(e)); }
  },
  async signOut() {
    if (isLocal()) { LS.del('auth'); return; }
    await fbAuth.signOut();
  }
};

/* ═══ 반 관리 (교사) ═══ */
function randomCode() {
  let s = '';
  const arr = new Uint32Array(6);
  crypto.getRandomValues(arr);
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[arr[i] % CODE_ALPHABET.length];
  return s;
}

async function listClasses() {
  const me = auth.current();
  if (!me) return [];
  if (isLocal()) {
    const all = LS.get('classes', {});
    return Object.entries(all).filter(([, c]) => c.teacherUid === me.uid && !c.archived)
      .map(([code, c]) => ({ code, name: c.name, offDays: offDaysOf(c), basicStart: basicStartOf(c) }));
  }
  const snap = await db.collection('classes').where('teacherUid', '==', me.uid).get();
  return snap.docs.filter(d => !d.data().archived).map(d => ({ code: d.id, name: d.data().name, offDays: offDaysOf(d.data()), basicStart: basicStartOf(d.data()) }));
}
function offDaysOf(data) { return Array.isArray(data && data.offDays) ? data.offDays.map(String) : []; }
/** 번호별 기초 트랙 시작점 { '번호': { sub, mul, div, g } } — levels.js parseBasicStart 참고 */
function basicStartOf(data) { const m = data && data.basicStart; return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; }

async function createClass(name) {
  const me = auth.current();
  if (!me) throw new Error('로그인이 필요합니다.');
  for (let t = 0; t < 8; t++) {
    const code = randomCode();
    if (isLocal()) {
      const all = LS.get('classes', {});
      if (all[code]) continue;
      all[code] = { teacherUid: me.uid, name, createdAt: Date.now(), archived: false, offDays: [] };
      LS.set('classes', all);
      LS.set(`cls.${code}.students`, []); LS.set(`cls.${code}.results`, []); LS.set(`cls.${code}.logs`, []);
      invalidate(); return { code, name, offDays: [] };
    }
    const ref = db.collection('classes').doc(code);
    if ((await ref.get()).exists) continue;
    await ref.set({ teacherUid: me.uid, name, createdAt: Date.now(), archived: false, offDays: [] });
    invalidate(); return { code, name, offDays: [] };
  }
  throw new Error('반 코드를 만들지 못했습니다. 다시 시도해 주세요.');
}

async function renameClass(code, name) {
  if (isLocal()) { const all = LS.get('classes', {}); if (all[code]) { all[code].name = name; LS.set('classes', all); } }
  else await db.collection('classes').doc(code).update({ name });
  invalidate();
}

/** 반의 '등교 안 하는 날' 저장 — SchoolDay.normalizeOffDays 로 정리된 dateKey 배열 */
async function setOffDays(code, offDays) {
  const list = SchoolDay.normalizeOffDays(offDays);
  if (isLocal()) { const all = LS.get('classes', {}); if (all[code]) { all[code].offDays = list; LS.set('classes', all); } }
  else await db.collection('classes').doc(code).update({ offDays: list });
  invalidate();
  return list;
}

/** 번호별 기초 트랙 시작점 저장 — 교사 화면 설정. 반 문서의 필드 하나라 보안 규칙(validClass: 필드 6개 이하)을 바꾸지 않아도 된다 */
async function setBasicStart(code, map) {
  if (isLocal()) { const all = LS.get('classes', {}); if (all[code]) { all[code].basicStart = map; LS.set('classes', all); } }
  else await db.collection('classes').doc(code).update({ basicStart: map });
  invalidate();
  return map;
}

async function archiveClass(code) {
  if (isLocal()) { const all = LS.get('classes', {}); if (all[code]) { all[code].archived = true; LS.set('classes', all); } }
  else await db.collection('classes').doc(code).update({ archived: true });
  invalidate();
}

async function getClass(code) {
  if (!code) return null;
  return cached('class:' + code, async () => {
    if (isLocal()) {
      const c = (LS.get('classes', {}))[code];
      return c && !c.archived ? { code, name: c.name, teacherUid: c.teacherUid, offDays: offDaysOf(c), basicStart: basicStartOf(c) } : null;
    }
    const doc = await db.collection('classes').doc(code).get();
    if (!doc.exists || doc.data().archived) return null;
    return { code, name: doc.data().name, teacherUid: doc.data().teacherUid, offDays: offDaysOf(doc.data()), basicStart: basicStartOf(doc.data()) };
  });
}

/* ═══ 학생 명단 ═══ */
function sortStudents(list) {
  return list.sort((a, b) => {
    const an = Number(a.number), bn = Number(b.number);
    if (!isNaN(an) && !isNaN(bn) && an !== bn) return an - bn;
    return String(a.number).localeCompare(String(b.number));
  });
}

async function getStudents(code) {
  return cached('students:' + code, async () => {
    let list;
    if (isLocal()) list = LS.get(`cls.${code}.students`, []);
    else {
      const snap = await db.collection('classes').doc(code).collection('students').get();
      list = snap.docs.map(d => ({ number: String(d.data().number ?? d.id), name: d.data().name || '', pinHash: d.data().pinHash || '' }));
    }
    return sortStudents(list.slice());
  }, STUDENTS_CACHE_MS);
}

/** 추가/수정 — pin을 주면 새로 해시, 빈 값이면 기존 PIN 유지 */
async function upsertStudent(code, { number, name, pin }) {
  number = String(number).trim(); name = String(name).trim();
  if (!number || !name) throw new Error('번호와 이름을 입력해 주세요.');
  const existing = (await getStudents(code)).find(s => s.number === number);
  const pinHash = (pin !== undefined && String(pin).trim() !== '')
    ? await hashPin(String(pin).trim())
    : (existing ? existing.pinHash : '');
  const docData = { number, name, pinHash };
  if (isLocal()) {
    const list = LS.get(`cls.${code}.students`, []).filter(s => s.number !== number);
    list.push(docData); LS.set(`cls.${code}.students`, list);
  } else {
    await db.collection('classes').doc(code).collection('students').doc(number).set(docData);
  }
  invalidate();
}

async function deleteStudent(code, number) {
  if (isLocal()) {
    LS.set(`cls.${code}.students`, LS.get(`cls.${code}.students`, []).filter(s => s.number !== String(number)));
  } else {
    await db.collection('classes').doc(code).collection('students').doc(String(number)).delete();
  }
  invalidate();
}

/** "번호 이름 PIN" 여러 줄 일괄 등록. PIN 생략 가능 */
async function bulkImport(code, text) {
  const rows = String(text).split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const p = l.split(/[\s,\t]+/);
    return { number: p[0], name: p[1] || '', pin: p[2] || '' };
  });
  const bad = rows.find(r => !r.number || !r.name);
  if (bad) throw new Error(`형식 오류: "${bad.number || ''} ${bad.name || ''}" — 각 줄은 "번호 이름 PIN(선택)" 입니다.`);
  for (const r of rows) await upsertStudent(code, r);
  return rows.length;
}

/* ═══ 학생 인증 · 접속 로그 ═══ */
async function verifyStudentPin(code, studentNo, pin) {
  const s = (await getStudents(code)).find(x => String(x.number) === String(studentNo));
  if (!s) return { ok:false, message:'학생을 찾을 수 없습니다.' };
  if (!s.pinHash) { logAccess(code, studentNo); return { ok:true, noPinSet:true }; }
  const entered = String(pin || '').trim();
  const candidates = [entered];
  if (/^\d{1,3}$/.test(entered)) candidates.push(entered.padStart(4, '0'));   // 생일 PIN 앞 0 생략 허용
  for (const cand of candidates) {
    if ((await hashPin(cand)) === s.pinHash) { logAccess(code, studentNo); return { ok:true }; }
  }
  return { ok:false, message:'비밀번호가 틀렸어요. 다시 입력하세요.' };
}

function logAccess(code, studentNo) {
  const entry = { studentNo:String(studentNo), ts:Date.now(), sessionId:Math.random().toString(36).slice(2, 10) };
  if (isLocal()) { const l = LS.get(`cls.${code}.logs`, []); l.push(entry); LS.set(`cls.${code}.logs`, l.slice(-500)); return Promise.resolve(); }
  return db.collection('classes').doc(code).collection('logs').add(entry).catch(e => console.warn('접속 로그 실패', e));
}

/* ═══ 기록 ═══ */
const resultsCol = code => db.collection('classes').doc(code).collection('results');
const bestCol = code => db.collection('classes').doc(code).collection('best');

/** 한 학생의 기록만 읽는다 (studentNo 단일 필드 조건이라 색인을 따로 만들 필요 없음)
 *  아직 서버에 올라가지 못하고 이 기기 보관함에 남은 기록도 합친다 — 그래야 해금·최고점이 바로 반영된다. */
async function loadMyResults(code, studentNo) {
  const no = String(studentNo);
  return cached(`mine:${code}:${no}`, async () => {
    if (isLocal()) return LS.get(`cls.${code}.results`, []).filter(r => String(r.studentNo) === no);
    const snap = await resultsCol(code).where('studentNo', '==', no).get();
    const rows = snap.docs.map(d => Object.assign({ _id: d.id }, d.data()));
    const have = new Set(rows.map(r => r._id));
    outbox.list().forEach(it => {
      if (it.code === code && String(it.row.studentNo) === no && !have.has(it.id)) rows.push(Object.assign({ _id: it.id }, it.row));
    });
    return rows;
  }, MINE_CACHE_MS);
}

/** 한 트랙(기초 B1~B10 · 소수의 곱셈 D1~D6 · 도형의 넓이 A1~A6)의 기록만 읽어 학생별 통과 현황을 만든다 — 교사 화면 '트랙 현황' 탭.
 *  level 'in' 조건 하나라 따로 색인이 필요 없고, 반 전체 기록을 읽지 않아 읽기 수가 적다('in' 은 30개까지 — 트랙은 10개 이하).
 *  분수·소수 트랙(37레벨)은 'in' 한도를 넘어서 여기서 다루지 않는다(학생 비교·랭킹 탭).
 *  돌려주는 값: { '번호': { passed:{B1:true}, recent:{B1:[1,0,..]}, solved:{B1:푼 문제 수}, lastTs } } */
async function getBasicProgress(code, force, track = 'basic') {
  const levels = Levels.TRACKS[track].levels, key = (track === 'basic' ? 'basic:' : `track:${track}:`) + code;
  if (force) delete cache[key];
  return cached(key, async () => {
    let rows;
    if (isLocal()) rows = LS.get(`cls.${code}.results`, []).filter(r => levels.indexOf(r.level) !== -1);
    else rows = (await resultsCol(code).where('level', 'in', levels).get()).docs.map(d => d.data());
    const by = {};
    rows.forEach(r => { const no = String(r.studentNo); (by[no] = by[no] || []).push(r); });
    const out = {};
    Object.keys(by).forEach(no => {
      const p = Levels.computeProgress(by[no], scoreOf);
      const solved = {};
      by[no].forEach(r => { if (r.mode === 'challenge' || r.mode === 'aborted') solved[r.level] = (solved[r.level] || 0) + (Number(r.totalQuestions) || 0); });
      out[no] = { passed: p.passed, recent: p.recent, solved, lastTs: Math.max(...by[no].map(r => r.ts || 0)) };
    });
    return out;
  }, RANK_CACHE_MS);
}

/** 반 전체 기록 — 1000건씩 끝까지 나눠 읽는다 (예전의 3000건 상한 없음). 교사 화면 전용 */
async function loadAllResults(code) {
  return cached('results:' + code, async () => {
    if (isLocal()) return LS.get(`cls.${code}.results`, []);
    const all = [];
    let last = null;
    for (;;) {
      let q = resultsCol(code).orderBy('ts', 'desc').limit(1000);
      if (last) q = q.startAfter(last);
      const snap = await q.get();
      snap.docs.forEach(d => all.push(d.data()));
      if (snap.docs.length < 1000) break;
      last = snap.docs[snap.docs.length - 1];
    }
    return all;
  }, ALL_CACHE_MS);
}

/* ── 기록 보관함 (outbox) ──
 * 기록은 먼저 이 기기(localStorage)에 넣고, 서버에 올라간 것이 확인되면 지운다.
 * 와이파이가 끊기거나 탭이 닫혀도 기록이 사라지지 않고, 다음에 앱을 열 때 자동으로 다시 올린다.
 * 문서 ID를 기기에서 미리 정해 두므로 같은 기록을 두 번 올려도 한 번만 남는다
 * (보안 규칙이 기존 문서 수정을 막기 때문에 두 번째 쓰기는 거부된다).
 * 거부되면 서버에 그 문서가 정말 있는지 한 번 읽어 본다.
 *   있으면 → 예전 전송이 사실은 성공한 것 → 보관함에서 지운다.
 *   없으면 → 보안 규칙이 기록을 받아 주지 않은 것 → 지우지 않고 rejected 표시를 붙여 남겨 두고 경고한다.
 *            (예전에는 이때도 지워 버려서 학생 기록이 조용히 사라질 수 있었다)
 *            rejected 기록은 앱을 새로 열 때만 다시 보내 본다 (규칙을 고친 뒤 자동으로 올라가도록).
 */
const OUTBOX_KEY = 'outbox';
const outbox = {
  list() { const v = LS.get(OUTBOX_KEY, []); return Array.isArray(v) ? v : []; },
  put(item) { const l = outbox.list().filter(x => x.id !== item.id); l.push(item); LS.set(OUTBOX_KEY, l.slice(-300)); },
  drop(id) { LS.set(OUTBOX_KEY, outbox.list().filter(x => x.id !== id)); }
};
const sending = {};   // id → Promise (같은 기록을 동시에 두 번 보내지 않도록)

function newResultId(code) {
  if (!isLocal()) return resultsCol(code).doc().id;
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** 보관함의 기록 하나를 서버에 올린다.
 *  돌려주는 값: true = 서버에 있음(보관함에서 지움) · false = 못 보냄(다음에 다시) · 'rejected' = 서버가 거부함(남겨 둠) */
function sendOne(item) {
  if (sending[item.id]) return sending[item.id];
  const ref = resultsCol(item.code).doc(item.id);
  const p = ref.set(item.row)
    .then(() => { outbox.drop(item.id); return true; })
    .catch(e => {
      const c = (e && e.code) || '';
      if (!(c.includes('permission-denied') || c.includes('already-exists'))) {
        console.warn('기록 전송 실패 — 보관함에 남겨 두고 다음에 다시 보냅니다', e);
        return false;
      }
      // 거부됨 — 같은 ID 문서가 이미 있어서인지(예전 전송 성공), 규칙이 막아서인지 서버에서 확인한다
      return ref.get().then(snap => {
        if (snap.exists) { outbox.drop(item.id); return true; }
        outbox.put(Object.assign({}, item, { rejected: true }));
        console.error('⚠️ 서버가 기록을 거부했습니다 — 지우지 않고 이 기기 보관함에 남겨 둡니다', item.id, e);
        return 'rejected';
      }, e2 => {
        console.warn('거부 원인 확인 실패 — 보관함에 남겨 두고 다음에 다시 보냅니다', e2);
        return false;
      });
    })
    .finally(() => { delete sending[item.id]; });
  sending[item.id] = p;
  return p;
}

/** 보관함에 남은 기록을 다시 보낸다 (앱 시작 · 인터넷 복구 · 저장 직후)
 *  서버가 거부했던 기록(rejected)은 includeRejected 일 때(앱 시작)만 다시 보내 본다 — 저장할 때마다 헛되이 읽지 않도록 */
function flushOutbox(includeRejected) {
  if (isLocal()) return Promise.resolve(0);
  const items = outbox.list().filter(it => includeRejected || !it.rejected);
  if (!items.length) return Promise.resolve(0);
  return Promise.all(items.map(sendOne)).then(r => r.filter(v => v === true).length);
}

/** 서버가 거부해서 이 기기에만 남아 있는 기록 수 */
function rejectedCount() { return isLocal() ? 0 : outbox.list().filter(it => it.rejected).length; }

/** 기록 한 줄을 영구 저장한다 — 로컬 모드는 바로, Firestore 는 보관함 → 서버 */
function persistRow(code, id, row) {
  if (isLocal()) {
    const r = LS.get(`cls.${code}.results`, []);
    if (!r.some(x => x._id === id)) { r.push(Object.assign({ _id: id }, row)); LS.set(`cls.${code}.results`, r); }
    return Promise.resolve(true);
  }
  const item = { code, id, row };
  outbox.put(item);
  return sendOne(item);
}

/** 방금 저장한 기록을 캐시에 덧붙인다 (캐시를 비우면 다음 화면에서 기록을 전부 다시 읽게 되므로) */
function addToCache(code, id, row) {
  const withId = Object.assign({ _id: id }, row);
  const mine = cache[`mine:${code}:${String(row.studentNo)}`];
  if (mine && !mine.data.some(r => r._id === id)) mine.data = mine.data.concat([withId]);
  const all = cache['results:' + code];
  if (all && !all.data.some(r => r._id === id)) all.data = [withId].concat(all.data);
  if (mine) syncBest(code, row.studentNo, bestOf(mine.data), lastTsOf(mine.data));
}

const SAVE_WAIT_MS = 8000;   // 이 시간 안에 서버 확인이 안 오면 '기기에 임시 저장'으로 안내하고 뒤에서 계속 보낸다

async function saveResult(code, payload, opts) {
  const outcome = Levels.buildScoreOutcome(payload);
  const now = (opts && opts.ts) || Date.now();
  const row = Object.assign({}, payload, { score: outcome.recordedScore, ts: now, dateKey: dateKey(new Date(now)) });
  if (opts && opts.recovered) row.recovered = true;
  const id = (opts && opts.id) || newResultId(code);
  let sent;
  try {
    const p = persistRow(code, id, row);
    // 서버 확인을 기다리기 전에 캐시에 먼저 덧붙인다 — '그만하기' 직후 레벨 화면에도 방금 푼 문제가 바로 반영되도록
    // (기록은 이미 기기 보관함에 들어 있어 전송이 늦어져도 사라지지 않는다)
    addToCache(code, id, row);
    sent = await Promise.race([p, new Promise(res => setTimeout(() => res(null), SAVE_WAIT_MS))]);
  } catch (e) {
    console.warn('결과 저장 실패', e);
    return { ts: now, displayScore: outcome.displayScore, scoreRecorded:false, message:'점수 저장에 실패했습니다.', isError:true };
  }
  if (sent === true) flushOutbox();   // 연결이 살아 있으면 예전에 못 보낸 기록도 함께 올린다
  if (sent === 'rejected') {
    return { ts: now, displayScore: outcome.displayScore, scoreRecorded: false, isError: true,
             message: '⚠️ 기록이 서버에 저장되지 않았어요. 이 기기에 남겨 두었으니 선생님께 알려 주세요.' };
  }
  if (sent !== true) {
    return { ts: now, displayScore: outcome.displayScore, scoreRecorded: outcome.scoreRecorded, pending: true,
             message: '인터넷이 불안정해서 이 기기에 먼저 저장했어요. 연결되면 자동으로 올라가요.' };
  }
  return { ts: now, displayScore: outcome.displayScore, scoreRecorded: outcome.scoreRecorded, message: outcome.message };
}

/* ── 풀던 중 기록 (draft) ──
 * 문제를 하나 끝낼 때마다 '지금까지 푼 기록'을 기기에 적어 둔다.
 * 끝까지 풀거나 '그만하기'를 누르면 지우고, 그 전에 탭이 닫히거나 새로고침되면(태블릿에서 다른 앱을 열었다
 * 돌아오면 브라우저가 페이지를 다시 불러오기도 한다) 다음에 앱을 열 때 '중도 포기' 기록으로 올린다.
 */
const DRAFT_KEY = 'draft';
const draft = {
  save(code, payload) { if (code && payload && payload.studentNo != null) LS.set(DRAFT_KEY, { code, payload, at: Date.now() }); },
  clear() { LS.del(DRAFT_KEY); }
};

/** 남아 있는 풀던 중 기록을 '중도 포기(또는 자유 연습)' 기록으로 저장한다 */
function recoverDraft() {
  const d = LS.get(DRAFT_KEY, null);
  if (!d || !d.code || !d.payload || !d.payload.totalQuestions) { draft.clear(); return Promise.resolve(null); }
  draft.clear();
  const p = Object.assign({}, d.payload);
  if (p.mode === 'challenge') { p.mode = 'aborted'; p.resultStatus = 'aborted'; }   // 끝까지 못 풀었으므로 점수 없음
  // 새 ID로 저장한다 — 혹시 다른 탭에서 같은 도전을 계속 풀고 있어도 그쪽 최종 점수가 막히지 않도록
  return saveResult(d.code, p, { ts: d.at, recovered: true }).catch(() => null);
}

/** 앱 시작 시 한 번 — 풀던 중 기록 복구 + 못 보낸 기록 재전송, 인터넷이 돌아오면 다시 시도 */
function startBackgroundSync() {
  recoverDraft().then(() => flushOutbox(true)).then(() => {
    const n = rejectedCount();
    if (n) console.error(`⚠️ 서버가 거부한 기록 ${n}건이 이 기기에 남아 있습니다`);
  });
  if (!isLocal()) window.addEventListener('online', () => flushOutbox());
}

/** 점수로 인정할 수 있는 기록인지 판정하고 점수를 돌려준다.
 *  도전인데 문제 수를 다 채우지 않은 기록(중도 포기)은 점수로 치지 않는다.
 *  — 예전에 '그만하기'로 저장돼 버린 가짜 만점 기록도 여기서 걸러진다.
 */
function scoreOf(r) {
  if (!r || r.score === null || r.score === undefined) return null;
  const s = Number(r.score);
  if (isNaN(s)) return null;
  const cfg = Levels.LEVEL_CONFIGS[r.level];
  if (r.mode === 'challenge' && cfg && typeof r.totalQuestions === 'number' && r.totalQuestions < cfg.chalQ) return null;
  return s;
}

/** 기록 목록 → { 레벨: 최고점 } */
function bestOf(rows) {
  const best = {};
  rows.forEach(r => {
    const s = scoreOf(r);
    if (s === null) return;
    if (!best[r.level] || s > best[r.level]) best[r.level] = s;
  });
  return Levels.applyBackfillPass(best);
}
function lastTsOf(rows) {
  return rows.reduce((m, r) => (scoreOf(r) !== null && r.ts > m ? r.ts : m), 0);
}

/* ── 랭킹용 최고점 요약 (classes/{code}/best/{번호}) ──
 * 학생이 자기 기록을 읽거나 점수를 저장할 때 갱신한다. 내용이 같으면 다시 쓰지 않는다.
 * 보안 규칙을 아직 배포하지 않아 쓰기가 막혀도 학생 화면에는 영향이 없다(랭킹만 대체 경로로). */
const syncedBest = {};
function syncBest(code, studentNo, best, lastTs) {
  if (isLocal()) return Promise.resolve();
  if (!Object.keys(best).length) return Promise.resolve();
  const no = String(studentNo), key = `${code}:${no}`;
  const sig = JSON.stringify(best);
  if (syncedBest[key] === sig) return Promise.resolve();
  syncedBest[key] = sig;
  return bestCol(code).doc(no).set({ studentNo: no, best, lastTs: lastTs || 0 })
    .then(() => { delete cache['rankbest:' + code]; })
    .catch(e => { delete syncedBest[key]; console.warn('최고점 요약 저장 실패', e); });
}

async function getBestScores(code, studentNo) {
  const rows = await loadMyResults(code, studentNo);
  const best = bestOf(rows);
  syncBest(code, studentNo, best, lastTsOf(rows));
  return best;
}

/** 레벨 화면용 — 최고점 + 통과 여부 + 레벨별 최근 문제 정오 (규칙은 levels.js computeProgress) */
async function getProgress(code, studentNo) {
  const rows = await loadMyResults(code, studentNo);
  const best = bestOf(rows);
  syncBest(code, studentNo, best, lastTsOf(rows));
  const p = Levels.computeProgress(rows, scoreOf);
  return { best, passed: p.passed, recent: p.recent, rows };
}

/* ═══ 반 보스 (규칙·계산은 game.js) ═══
 * 설정(game/state)은 교사만 쓰고, 학생 기기는 자기 기록으로 계산한 데미지 요약(wallet/{번호})만 쓴다.
 * 반 합계 = 번호별 요약의 합(학생 수만큼 읽기, 3분 캐시) — 반 전체 기록은 읽지 않는다.
 * 보안 규칙을 아직 배포하지 않아 읽기·쓰기가 막히면 보스가 안 보일 뿐, 나머지 화면에는 영향이 없다. */
const gameRef = code => db.collection('classes').doc(code).collection('game').doc('state');
const walletCol = code => db.collection('classes').doc(code).collection('wallet');
function cleanGame(g) {
  if (!g || typeof g !== 'object') return null;
  const coefs = Array.isArray(g.coefs) ? g.coefs.map(Number).filter(n => n > 0).slice(0, 60) : [];
  return { on: !!g.on, startTs: Number(g.startTs) || 0, base: Math.max(0, Math.round(Number(g.base) || 0)),
           coefs: coefs.length ? coefs : Game.DEFAULT_COEFS.slice(),
           exclude: Array.isArray(g.exclude) ? g.exclude.map(String).slice(0, 40) : [],
           adj: cleanAdj(g.adj) };
}
/** 칭찬 코인·코인 조정(G6) { 번호: [{ v, ts, k }] } — 이상한 값은 버린다 */
function cleanAdj(a) {
  const out = {};
  if (!a || typeof a !== 'object') return out;
  Object.keys(a).slice(0, 60).forEach(no => {
    const l = (Array.isArray(a[no]) ? a[no] : []).filter(x => x && Number.isFinite(Number(x.v)) && Number(x.ts) > 0)
      .map(x => ({ v: Math.round(Number(x.v)), ts: Number(x.ts), k: x.k === 'fix' || x.k === 'battle' ? x.k : 'praise' })).slice(-100);
    if (l.length) out[String(no)] = l;
  });
  return out;
}
async function getGame(code, force) {
  if (!code) return null;
  if (force) delete cache['game:' + code];
  return cached('game:' + code, async () => {
    if (isLocal()) return cleanGame((LS.get('classes', {})[code] || {}).game);
    try { const d = await gameRef(code).get(); return d.exists ? cleanGame(d.data()) : null; }
    catch (e) { console.warn('반 보스 설정 읽기 실패', e); return null; }
  });
}
/** 반 보스 설정 저장 — 교사 화면 */
async function setGame(code, g) {
  const v = cleanGame(g);
  if (isLocal()) { const all = LS.get('classes', {}); if (all[code]) { all[code].game = v; LS.set('classes', all); } }
  else await gameRef(code).set(v);
  delete cache['game:' + code]; delete cache['wallets:' + code];
  return v;
}
const syncedWallet = {};
/** 내 데미지 요약 저장 — merge 로 써서 막타 기록(kills)은 지우지 않는다. lastHit = 마지막으로 보스를 깎은 시각 */
function syncWallet(code, studentNo, dmg, startTs, lastHit) {
  if (isLocal()) return Promise.resolve();
  const no = String(studentNo), key = `${code}:${no}`, sig = `${startTs}:${dmg}`;
  if (syncedWallet[key] === sig) return Promise.resolve();
  syncedWallet[key] = sig;
  return walletCol(code).doc(no).set({ studentNo: no, dmg, startTs, lastHit: lastHit || 0, lastTs: Date.now() }, { merge: true })
    .catch(e => { delete syncedWallet[key]; console.warn('반 보스 데미지 저장 실패', e); });
}
/** 막타 기록을 내 요약에 덧붙인다 { s: 단계, ts, next: 바로 앞에 깎은 번호 } */
function saveKill(code, studentNo, kill) {
  const no = String(studentNo);
  if (isLocal()) {
    const l = LS.get(`cls.${code}.kills`, []); l.push(Object.assign({ studentNo: no }, kill)); LS.set(`cls.${code}.kills`, l.slice(-200));
    return Promise.resolve();
  }
  return walletCol(code).doc(no).set({ kills: firebase.firestore.FieldValue.arrayUnion(kill) }, { merge: true })
    .then(() => { delete cache['wallets:' + code]; })
    .catch(e => console.warn('막타 기록 저장 실패', e));
}
/** 번호별 데미지 요약 [{ studentNo, dmg, startTs, lastHit, kills:[{ s, ts, next }] }] */
async function loadWallets(code, force) {
  if (force) delete cache['wallets:' + code];
  return cached('wallets:' + code, async () => {
    if (isLocal()) {   // 로컬 모드는 요약을 따로 두지 않고 기록에서 바로 계산한다
      const game = await getGame(code), by = {}, kills = LS.get(`cls.${code}.kills`, []);
      LS.get(`cls.${code}.results`, []).forEach(r => { (by[String(r.studentNo)] = by[String(r.studentNo)] || []).push(r); });
      return Object.keys(by).map(no => {
        const d = Game.damageOf(by[no], game, scoreOf);
        return { studentNo: no, dmg: d.total, startTs: game ? game.startTs : 0, lastHit: d.events.length ? d.events[d.events.length - 1].ts : 0,
                 kills: kills.filter(k => String(k.studentNo) === no) };
      });
    }
    const snap = await walletCol(code).get();
    return snap.docs.map(d => ({ studentNo: String(d.data().studentNo || d.id), dmg: Number(d.data().dmg) || 0, startTs: Number(d.data().startTs) || 0,
                                 lastHit: Number(d.data().lastHit) || 0, kills: Array.isArray(d.data().kills) ? d.data().kills : [] }));
  }, WALLET_CACHE_MS);
}
/* ═══ 내 캐릭터 생김새 (그리기는 avatar.js) ═══
 * wallet/{번호}.look = { char: 0~8 } — 고른 그림 번호 하나. wallet/{번호}.nick = 별명(학생이 입력, 8자까지, avatar.js cleanNick).
 * 별명 길이 검사는 보안 규칙(validWallet)에도 있다(2026-12-17 C2 — 규칙 배포 필요).
 * wallet 문서가 아직 없으면(보스를 한 번도 안 깎음) 규칙이 요구하는 dmg·startTs 를 0 으로 함께 쓴다
 *   → 진짜 데미지는 다음 접속 때 syncWallet 이 다시 쓴다(아래에서 동기화 표시를 지워 둔다).
 * 기록 초기화(clearRecords)는 wallet 을 지우므로 생김새도 함께 사라진다 — 학생이 다시 만들면 된다. */
const looksCache = {};   // `${code}:${no}` → { look, nick } (이 탭에서 한 번만 읽는다)
/** 내 캐릭터와 별명 — { look: {char}|null, nick: '' } */
async function getLook(code, studentNo) {
  const no = String(studentNo), key = `${code}:${no}`;
  if (key in looksCache) return looksCache[key];
  let raw = null;
  if (isLocal()) raw = LS.get(`cls.${code}.looks`, {})[no] || null;
  else {
    try { const d = await walletCol(code).doc(no).get(); raw = d.exists ? { char: (d.data().look || {}).char, nick: d.data().nick } : null; }
    catch (e) { console.warn('캐릭터 읽기 실패', e); return { look: null, nick: '' }; }   // 실패는 캐시하지 않는다
  }
  const v = { look: Avatar.normalize(raw), nick: Avatar.cleanNick(raw && raw.nick) };
  looksCache[key] = v;
  return v;
}
/** 캐릭터·별명 저장. 별명이 비면 칸을 지운다 */
async function saveLook(code, studentNo, look, nick) {
  const no = String(studentNo), key = `${code}:${no}`, v = Avatar.toSave(look), n = Avatar.cleanNick(nick);
  if (isLocal()) {
    const all = LS.get(`cls.${code}.looks`, {}); all[no] = n ? Object.assign({ nick: n }, v) : v; LS.set(`cls.${code}.looks`, all);
  } else {
    const ref = walletCol(code).doc(no), d = await ref.get();
    const nickField = n ? n : firebase.firestore.FieldValue.delete();
    if (d.exists) await ref.set({ studentNo: no, look: v, nick: nickField }, { merge: true });
    else {
      const first = { studentNo: no, dmg: 0, startTs: 0, look: v }; if (n) first.nick = n;
      await ref.set(first, { merge: true }); delete syncedWallet[key];
    }
  }
  looksCache[key] = { look: v, nick: n };
  return looksCache[key];
}
/** 교사 화면 — 번호별 별명 [{ studentNo, nick }] (별명 있는 학생만, 번호 순) */
async function loadNicks(code) {
  let list = [];
  if (isLocal()) {
    const all = LS.get(`cls.${code}.looks`, {});
    list = Object.keys(all).map(no => ({ studentNo: no, nick: Avatar.cleanNick(all[no] && all[no].nick) }));
  } else {
    const snap = await walletCol(code).get();
    list = snap.docs.map(d => ({ studentNo: String(d.data().studentNo || d.id), nick: Avatar.cleanNick(d.data().nick) }));
  }
  return list.filter(x => x.nick).sort((a, b) => (Number(a.studentNo) - Number(b.studentNo)) || a.studentNo.localeCompare(b.studentNo));
}
/** 교사 화면 — 별명 지우기(학생은 다음에 새로 입력) */
async function clearNick(code, studentNo) {
  const no = String(studentNo);
  if (isLocal()) {
    const all = LS.get(`cls.${code}.looks`, {}); if (all[no]) { delete all[no].nick; LS.set(`cls.${code}.looks`, all); }
  } else await walletCol(code).doc(no).update({ nick: firebase.firestore.FieldValue.delete() });
  delete looksCache[`${code}:${no}`];
}

/* ═══ 상점·코스튬 (G4 — 규칙·숫자는 game.js) ═══
 * wallet/{번호} 의 items(가진 코스튬)·spent(쓴 코인)·equip({ c: 입은 것, t: 게임 시작 시각 }) — 규칙은 이미 열려 있어 다시 배포하지 않는다.
 * 사기·입기는 거래(transaction) 하나로 한다: 서버 값을 읽고 → 잔액·가진 것 확인 → 차감·지급을 함께 쓴다.
 *   → 두 탭에서 동시에 눌러도 한 번만 산다(뒤의 것은 서버 값을 다시 읽어 '이미 가짐'이 된다). 인터넷이 끊기면 아무것도 바뀌지 않는다.
 * 번 코인(earned)은 기록에서 다시 계산한 값을 화면이 넘겨준다(game.js coinsOf). */
const shopCache = {};   // `${code}:${no}` → 상점 상태
async function getShop(code, studentNo, game, force) {
  const no = String(studentNo), key = `${code}:${no}`;
  if (!force && shopCache[key] && shopCache[key].t === game.startTs) return shopCache[key].v;
  let w = null;
  if (isLocal()) w = LS.get(`cls.${code}.shop`, {})[no] || null;
  else { const d = await walletCol(code).doc(no).get(); w = d.exists ? d.data() : null; }
  const v = Game.shopOf(w, game);
  shopCache[key] = { t: game.startTs, v };
  return v;
}
function shopError(why) { const e = new Error(why); e.shop = why; return e; }
/** 상점 상태를 바꾸는 공통 거래 — change(지금 상태) 가 새 상태를 돌려주거나 shopError 를 던진다 */
async function changeShop(code, studentNo, game, change) {
  const no = String(studentNo), key = `${code}:${no}`;
  const toDoc = v => ({ items: v.items, spent: v.spent, boxes: v.boxes || 0, equip: { c: v.equip || '', t: game.startTs, p: v.pity || 0, pet: v.pet || '', a: v.aura || '', s: v.stand || '' } });
  let next;
  if (isLocal()) {
    const all = LS.get(`cls.${code}.shop`, {});
    next = change(Game.shopOf(all[no], game));
    all[no] = toDoc(next); LS.set(`cls.${code}.shop`, all);
  } else {
    const ref = walletCol(code).doc(no);
    next = await db.runTransaction(async tx => {
      const d = await tx.get(ref);
      const v = change(Game.shopOf(d.exists ? d.data() : null, game));
      // update 는 items 칸을 통째로 바꾼다(새로 시작 전의 것이 남지 않게). 문서가 없으면 규칙이 요구하는 칸을 0 으로 함께 쓴다
      if (d.exists) tx.update(ref, toDoc(v));
      else tx.set(ref, Object.assign({ studentNo: no, dmg: 0, startTs: 0 }, toDoc(v)));
      return v;
    });
    delete syncedWallet[key];
  }
  shopCache[key] = { t: game.startTs, v: next };
  return next;
}
/** 코스튬 사기 — 산 것은 바로 입는다. 실패하면 e.shop = 'owned' | 'coins' | 'unknown' */
function buyCostume(code, studentNo, game, earned, id) {
  return changeShop(code, studentNo, game, s => {
    const chk = Game.buyCheck(s, earned, id);
    if (!chk.ok) throw shopError(chk.why);
    return Game.afterBuy(s, id, Date.now());
  });
}
/** 랜덤 상자 열기(G5) — 뽑기도 거래 안에서 한다(서버 값으로 '가진 것 제외'·10번째 전설을 판단).
 *  돌려주는 값: 새 상점 상태 + got:{ id, grade }. 실패하면 e.shop = 'coins' | 'all' */
async function openBox(code, studentNo, game, earned) {
  let got = null;
  const v = await changeShop(code, studentNo, game, s => {
    const chk = Game.boxCheck(s, earned);
    if (!chk.ok) throw shopError(chk.why);
    got = Game.boxDraw(s, Math.random(), Math.random());
    if (!got) throw shopError('all');
    return Game.afterBox(s, got, Date.now());
  });
  return Object.assign({}, v, { got });
}
/** 펫 데리고 다니기·들여보내기(P1) — id 가 '' 면 들여보낸다. 가진 펫만 */
function wearPet(code, studentNo, game, id) {
  return changeShop(code, studentNo, game, s => {
    if (id && !(s.items[id] && Game.petOf(id))) throw shopError('notOwned');
    return Object.assign({}, s, { pet: id || '' });
  });
}
/** 빛·받침대 쓰기·빼기(D1) — kind 'aura' | 'stand', id 가 '' 면 뺀다. 가진 것만 */
function wearDecor(code, studentNo, game, kind, id) {
  return changeShop(code, studentNo, game, s => {
    const d = Game.decorOf(id);
    if (id && !(s.items[id] && d && d.decor === kind)) throw shopError('notOwned');
    return Object.assign({}, s, { [kind]: id || '' });
  });
}
/** 입기·벗기 — id 가 '' 면 벗는다. 가진 것만 입을 수 있다 */
function wearCostume(code, studentNo, game, id) {
  return changeShop(code, studentNo, game, s => {
    if (id && !s.items[id]) throw shopError('notOwned');
    return Object.assign({}, s, { equip: id || '' });
  });
}

/* ═══ 반 배틀 (경쟁 모드, 선생님 결정 2026-12-20 — 계산은 battle.js) ═══
 *   classes/{code}/battle/now        : { id, level, minutes, state:'open'|'running'|'done', openTs, startTs, endTs, prevRanks, ranks, rewards, coins }
 *                                      — 교사만 쓴다. 한 반에 배틀은 하나씩. 끝난 배틀의 ranks 가 다음 배틀의 prevRanks(지난번 순위)가 된다.
 *   classes/{code}/bentries/{id_번호} : { bid, studentNo, score, correct, wrong, joinedTs, lastTs, done } — 학생 기기가 쓴다(열림·진행 중일 때만)
 * 실시간: 학생은 battle/now 한 문서만 듣고(바뀔 때만 읽기), 교사 TV 는 이번 배틀 참가자 문서를 듣는다.
 * 학생 점수는 2초에 한 번만 보낸다 → 17명 × 4분이면 쓰기·읽기 각 2천 건 안팎(무료 하루 5만 건 안). */
const battleRef = code => db.collection('classes').doc(code).collection('battle').doc('now');
const bentriesCol = code => db.collection('classes').doc(code).collection('bentries');
function cleanBattle(b) {
  if (!b || typeof b !== 'object' || !b.id) return null;
  return Object.assign({}, b, { id: String(b.id), minutes: Battle.cleanMinutes(b.minutes), state: ['open', 'running', 'done'].includes(b.state) ? b.state : 'done',
    prevRanks: b.prevRanks && typeof b.prevRanks === 'object' ? b.prevRanks : {}, ranks: b.ranks && typeof b.ranks === 'object' ? b.ranks : {} });
}
async function getBattle(code) {
  if (isLocal()) return cleanBattle(LS.get(`cls.${code}.battle`, null));
  try { const d = await battleRef(code).get(); return d.exists ? cleanBattle(d.data()) : null; }
  catch (e) { console.warn('배틀 읽기 실패', e); return null; }
}
async function putBattle(code, b) {
  if (isLocal()) { LS.set(`cls.${code}.battle`, b); return cleanBattle(b); }
  await battleRef(code).set(b);
  return cleanBattle(b);
}
/** 배틀 열기(교사) — 학생 화면에 '참가' 버튼이 뜬다 */
async function openBattle(code, level, minutes) {
  const cur = await getBattle(code);
  const prevRanks = cur ? (cur.state === 'done' ? cur.ranks : cur.prevRanks) : {};
  return putBattle(code, { id: String(Date.now()), level: String(level), minutes: Battle.cleanMinutes(minutes), state: 'open',
                           openTs: Date.now(), startTs: 0, endTs: 0, prevRanks: prevRanks || {}, ranks: {}, rewards: {}, coins: false });
}
/** 시작(교사) — 지금부터 minutes 분 */
async function startBattle(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'open') throw new Error('열린 배틀이 없어요.');
  const now = Date.now();
  return putBattle(code, Object.assign({}, cur, { state: 'running', startTs: now, endTs: now + cur.minutes * 60000 }));
}
/** 지금 끝내기(교사) — 끝 시각을 지금으로 당긴다(정리는 finishBattle) */
async function endBattleNow(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'running') return cur;
  return putBattle(code, Object.assign({}, cur, { endTs: Math.min(cur.endTs, Date.now()) }));
}
/** 열기 취소(교사) — 시작 전 배틀을 지운다(지난번 순위는 그대로 남김) */
async function cancelBattle(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'open') return cur;
  return putBattle(code, Object.assign({}, cur, { state: 'done', ranks: cur.prevRanks || {}, rewards: {}, coins: false, canceled: true }));
}
/** 배틀 정리(교사) — 순위·보상을 적고, 게임이 켜져 있으면 코인을 칭찬·조정 목록(k:'battle')에 더한다 */
async function finishBattle(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'running') return cur;
  const entries = await loadBattleEntries(code, cur.id);
  const rw = Battle.rewards(entries, cur, cur.prevRanks), ranks = Battle.ranksOf(entries);
  let coins = false;
  const game = await getGame(code, true);
  if (Game.isOn(game)) {
    const by = {};
    Object.keys(rw).forEach(no => { const v = rw[no].total; if (v > 0) (by[v] = by[v] || []).push(no); });
    let adj = game.adj, ts = Date.now();
    Object.keys(by).forEach(v => { adj = Game.addAdj(adj, by[v], Number(v), 'battle', ts++); });
    if (Object.keys(by).length) await setGame(code, Object.assign({}, game, { adj }));
    coins = true;
  }
  return putBattle(code, Object.assign({}, cur, { state: 'done', ranks, rewards: rw, coins, doneTs: Date.now() }));
}
/** 배틀 문서 듣기 — cb(battle|null). 돌려주는 함수를 부르면 그만 듣는다 */
function watchBattle(code, cb, onErr) {
  if (isLocal()) {
    let last = '';
    const tick = () => { const v = LS.get(`cls.${code}.battle`, null), s = JSON.stringify(v); if (s !== last) { last = s; cb(cleanBattle(v)); } };
    tick(); const t = setInterval(tick, 700);
    return () => clearInterval(t);
  }
  return battleRef(code).onSnapshot(d => cb(d.exists ? cleanBattle(d.data()) : null), e => { console.warn('배틀 듣기 실패', e); if (onErr) onErr(e); else cb(null); });
}
const entryId = (bid, no) => `${bid}_${no}`;
function cleanEntry(d) {
  return { bid: String(d.bid), studentNo: String(d.studentNo), score: Number(d.score) || 0, correct: Number(d.correct) || 0, wrong: Number(d.wrong) || 0,
           joinedTs: Number(d.joinedTs) || 0, lastTs: Number(d.lastTs) || 0, done: !!d.done };
}
async function loadBattleEntries(code, bid) {
  if (isLocal()) return Object.values(LS.get(`cls.${code}.bentries`, {})).filter(e => e && String(e.bid) === String(bid)).map(cleanEntry);
  const snap = await bentriesCol(code).where('bid', '==', String(bid)).get();
  return snap.docs.map(d => cleanEntry(d.data()));
}
/** 참가자 듣기(교사 TV) — cb([entry]) */
function watchBattleEntries(code, bid, cb, onErr) {
  if (isLocal()) {
    let last = '';
    const tick = () => loadBattleEntries(code, bid).then(l => { const s = JSON.stringify(l); if (s !== last) { last = s; cb(l); } });
    tick(); const t = setInterval(tick, 700);
    return () => clearInterval(t);
  }
  return bentriesCol(code).where('bid', '==', String(bid)).onSnapshot(s => cb(s.docs.map(d => cleanEntry(d.data()))), e => { console.warn('참가자 듣기 실패', e); if (onErr) onErr(e); });
}
/** 참가(학생) — 이미 참가했으면(새로고침 등) 점수를 그대로 둔다 */
async function joinBattle(code, bid, studentNo) {
  const no = String(studentNo), id = entryId(bid, no), now = Date.now();
  const first = { bid: String(bid), studentNo: no, score: 0, correct: 0, wrong: 0, joinedTs: now, lastTs: now, done: false };
  if (isLocal()) {
    const all = LS.get(`cls.${code}.bentries`, {}); if (!all[id]) { all[id] = first; LS.set(`cls.${code}.bentries`, all); }
    return cleanEntry(all[id]);
  }
  const ref = bentriesCol(code).doc(id), d = await ref.get();
  if (d.exists) return cleanEntry(d.data());
  await ref.set(first);
  return first;
}
/** 내 점수 보내기(학생) — st = { score, correct, wrong }, done = 시간이 끝날 때까지 남아 있었음 */
async function sendBattleEntry(code, bid, studentNo, st, done) {
  const no = String(studentNo), id = entryId(bid, no);
  const v = { bid: String(bid), studentNo: no, score: Math.max(0, Math.min(Battle.MAX_SCORE, Math.round(Number(st.score) || 0))),
              correct: Math.max(0, Math.round(Number(st.correct) || 0)), wrong: Math.max(0, Math.round(Number(st.wrong) || 0)), lastTs: Date.now() };
  if (done) v.done = true;
  if (isLocal()) { const all = LS.get(`cls.${code}.bentries`, {}); all[id] = Object.assign({ joinedTs: Date.now(), done: false }, all[id] || {}, v); LS.set(`cls.${code}.bentries`, all); return; }
  await bentriesCol(code).doc(id).set(v, { merge: true });
}

/* ═══ 교사: 칭찬 코인·코인 조정·코인 표·학년 말 백업·게임 초기화 (G6) ═══ */
/** 칭찬·조정 더하기 — 서버의 지금 설정을 새로 읽어 덧붙인다(다른 탭에서 바꾼 것을 덮지 않게) */
async function addCoinAdj(code, nos, v, kind) {
  const g = await getGame(code, true);
  if (!g) throw new Error('게임 설정이 없습니다. 먼저 게임을 켜 주세요.');
  return setGame(code, Object.assign({}, g, { adj: Game.addAdj(g.adj, nos, v, kind, Date.now()) }));
}
async function removeCoinAdj(code, no, ts) {
  const g = await getGame(code, true);
  if (!g) return null;
  return setGame(code, Object.assign({}, g, { adj: Game.removeAdj(g.adj, no, ts) }));
}
/** wallet 문서 그대로(교사 화면·백업용) */
async function loadWalletDocs(code) {
  if (isLocal()) {
    const shop = LS.get(`cls.${code}.shop`, {}), looks = LS.get(`cls.${code}.looks`, {});
    const nos = [...new Set([...Object.keys(shop), ...Object.keys(looks)])];
    return nos.map(no => Object.assign({ studentNo: no }, shop[no] || {}, looks[no] ? { look: { char: looks[no].char }, nick: looks[no].nick } : {}));
  }
  const snap = await walletCol(code).get();
  return snap.docs.map(d => Object.assign({ studentNo: d.id }, d.data()));
}
/** 번호별 코인 표 [{ no, earned(기록에서 다시 계산, 칭찬·조정 포함), adj, spent, left, equip, boxes, owned }] — 번호만 */
async function getCoinTable(code) {
  const game = await getGame(code, true);
  if (!Game.isOn(game)) return [];
  const [rows, walletsRaw, boss] = await Promise.all([loadAllResults(code), loadWalletDocs(code), getBoss(code, null, { force: true })]);
  const by = {}, wal = {};
  rows.forEach(r => { const no = String(r.studentNo); (by[no] = by[no] || []).push(r); });
  walletsRaw.forEach(w => { wal[String(w.studentNo)] = w; });
  const nos = [...new Set([...Object.keys(by), ...Object.keys(wal), ...Object.keys(game.adj || {})])]
    .filter(no => !Game.isExcluded(game, no)).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  return nos.map(no => {
    const mine = Game.damageOf(by[no] || [], game, scoreOf);
    const c = Game.coinsOf(by[no] || [], game, scoreOf, (boss && boss.kills) || [], mine);
    const a = Game.adjOf(game, no), sh = Game.shopOf(wal[no], game);
    const earned = Math.max(0, c.total + a.total);
    return { no, earned, adj: a.total, adjList: a.list, spent: sh.spent, left: Game.balanceOf(earned, sh), equip: sh.equip, boxes: sh.boxes, owned: Object.keys(sh.items).length };
  });
}
/** 학년 말 백업 — 기록 전부 + 번호별 게임 요약 + 게임 설정. 이름·별명 없음(학생 명단은 읽지 않는다) */
async function makeBackup(code) {
  delete cache['results:' + code];
  const [rows, walletsRaw, game] = await Promise.all([loadAllResults(code), loadWalletDocs(code), getGame(code, true)]);
  return Game.makeBackup(code, rows, walletsRaw, game, Date.now());
}
/** 게임 초기화 — 번호별 게임 요약(wallet: 데미지·코인·코스튬·캐릭터·별명)을 지우고 게임을 끈다. 연습·도전 기록은 그대로.
 *  다시 켜면 그 시각부터 새로 센다(startTs 0 → 켤 때 정함). */
async function resetGame(code, onProgress) {
  let n = 0;
  if (isLocal()) {
    ['kills', 'looks', 'shop'].forEach(k => LS.del(`cls.${code}.${k}`));
  } else {
    for (;;) {
      const snap = await walletCol(code).limit(300).get();
      if (!snap.docs.length) break;
      for (const d of snap.docs) { await d.ref.delete(); n++; if (onProgress) onProgress(n); }
      if (snap.docs.length < 300) break;
    }
  }
  const g = await getGame(code, true);
  await setGame(code, { on: false, startTs: 0, base: g ? g.base : 0, coefs: Game.DEFAULT_COEFS.slice(), exclude: g ? g.exclude : [], adj: {} });
  Object.keys(syncedWallet).forEach(k => { if (k.startsWith(code + ':')) delete syncedWallet[k]; });
  Object.keys(shopCache).forEach(k => { if (k.startsWith(code + ':')) delete shopCache[k]; });
  Object.keys(looksCache).forEach(k => { if (k.startsWith(code + ':')) delete looksCache[k]; });
  delete cache['wallets:' + code];
  return n;
}
const KILL_FRESH_MS = 2 * 60 * 1000;   // 방금 푼 판(2분 안)만 막타인지 따진다 — 그 뒤에는 친구들 데미지가 달라져 판정이 흔들린다
const killChecked = {};
/** 반 보스 지금 상태 — 게임이 꺼져 있으면 null.
 *  studentNo 를 주면 그 학생 몫은 자기 기록으로 바로 계산해 넣고(방금 푼 판까지 반영) 요약도 갱신한다.
 *  방금 푼 판이 보스를 쓰러뜨렸으면 막타로 적는다(그때는 친구들 요약을 새로 읽어 정확히 따진다).
 *  돌려주는 값: { game, mine:{ total, events }, total, boss, list:[{ studentNo, dmg }], kills:[{ stage, by, next, pick, ts }] } */
async function getBoss(code, studentNo, opts) {
  const game = await getGame(code, opts && opts.force);
  if (!Game.isOn(game)) return null;
  const no = studentNo == null ? '' : String(studentNo);
  let mine = { total: 0, events: [] }, myRows = null;
  if (no && !Game.isExcluded(game, no)) {
    myRows = await loadMyResults(code, no);
    mine = Game.damageOf(myRows, game, scoreOf);
    if (mine.total > 0) await syncWallet(code, no, mine.total, game.startTs, mine.events[mine.events.length - 1].ts);
  }
  const fresh = mine.events.filter(e => Date.now() - e.ts < KILL_FRESH_MS && !killChecked[`${code}:${no}:${e.ts}`]);
  let wallets = [];
  try { wallets = await loadWallets(code, (opts && opts.force) || fresh.length > 0); } catch (e) { console.warn('반 보스 데미지 읽기 실패', e); }
  const counted = wallets.filter(w => w.startTs === game.startTs && !Game.isExcluded(game, w.studentNo));
  const others = counted.filter(w => w.studentNo !== no && w.dmg > 0);
  const list = others.map(w => ({ studentNo: w.studentNo, dmg: w.dmg }));
  if (mine.total > 0) list.push({ studentNo: no, dmg: mine.total });
  const r2 = v => Math.round(v * 100) / 100;
  const total = r2(list.reduce((a, w) => a + w.dmg, 0));
  const claims = [];
  counted.forEach(w => w.kills.forEach(k => claims.push({ studentNo: w.studentNo, s: k.s, ts: k.ts, next: k.next })));
  // 방금 푼 판이 보스를 쓰러뜨렸는가 — 내 데미지를 그 판까지만 더해 본다
  const othersSum = others.reduce((a, w) => a + w.dmg, 0);
  let run = 0;
  mine.events.forEach(e => {
    run += e.dmg;
    if (fresh.indexOf(e) === -1) return;
    killChecked[`${code}:${no}:${e.ts}`] = true;
    const before = Game.bossOf(r2(othersSum + run - e.dmg), game), after = Game.bossOf(r2(othersSum + run), game);
    if (after.killed <= before.killed || claims.some(c => Number(c.s) === before.stage && c.ts >= game.startTs)) return;
    const prev = others.filter(w => w.lastHit > 0).sort((a, b) => b.lastHit - a.lastHit)[0];
    const kill = { s: before.stage, ts: e.ts, next: prev ? prev.studentNo : '' };
    claims.push(Object.assign({ studentNo: no }, kill));
    saveKill(code, no, kill);
  });
  const kills = Game.resolveKills(claims, game.startTs);
  const coins = myRows ? Game.coinsOf(myRows, game, scoreOf, kills, mine) : null;   // 내 코인(G3) — 빠지는 번호·교사 화면은 null
  if (coins) { const a = Game.adjOf(game, no); coins.adj = a.total; coins.total = Math.max(0, coins.total + a.total); }   // 칭찬·조정(G6)
  return { game, mine, total, boss: Game.bossOf(total, game), list, kills, coins };
}

async function getHistory(code, studentNo) {
  const rows = await loadMyResults(code, studentNo);
  return rows
    .filter(r => scoreOf(r) !== null)
    .map(r => ({ ts:r.ts, label:fmtTime(r.ts), score:scoreOf(r), level:r.level }))
    .sort((a, b) => a.ts - b.ts);
}

/** 분수·소수 트랙 안의 순서(1~37). 기초 연산 B1~B10 은 0 → 랭킹·학생 비교에서 빠진다 */
const levelWeight = lv => Levels.LEVEL_ORDER.indexOf(lv) + 1;
function compareEntries(a, b) {
  let d = b.score - a.score;                        if (d) return d;
  d = levelWeight(b.level) - levelWeight(a.level);  if (d) return d;
  d = a.ts - b.ts;                                  if (d) return d;
  return String(a.studentNo).localeCompare(String(b.studentNo));
}

/** 반 전체 기록 → 학생별 { studentNo, best, lastTs } */
function summariesFromRows(rows) {
  const by = {};
  rows.forEach(r => {
    const score = scoreOf(r);
    if (score === null) return;
    const no = String(r.studentNo);
    const e = by[no] = by[no] || { studentNo:no, best:{}, lastTs:0 };
    if (!e.best[r.level] || score > e.best[r.level]) e.best[r.level] = score;
    if (r.ts > e.lastTs) e.lastTs = r.ts;
  });
  return Object.values(by).map(e => Object.assign(e, { best: Levels.applyBackfillPass(e.best) }));
}

async function loadBestSummaries(code) {
  return cached('rankbest:' + code, async () => {
    const snap = await bestCol(code).get();
    // 예전에 저장된 요약에도 L9-2 통과 인정을 똑같이 적용한다
    return snap.docs.map(d => ({ studentNo: String(d.data().studentNo || d.id), best: Levels.applyBackfillPass(Object.assign({}, d.data().best || {})), lastTs: d.data().lastTs || 0 }));
  }, RANK_CACHE_MS);
}

/** 랭킹 — 학생마다 레벨별 최고 점수를 모두 더한 '합계 점수' 순.
 *  같은 L22 라도 먼저 푼 순서가 아니라 L1~Ln 최고점 합이 큰 학생이 위로 온다.
 *  합계가 같으면 더 높은 레벨까지 간 학생, 그다음은 마지막 기록이 이른 학생.
 *
 *  학생 화면은 best 요약(학생 수만큼 읽기)으로 만든다.
 *  교사 화면(opts.full)은 반 전체 기록으로 정확히 계산하고, 그 결과로 모든 학생의 요약을 채워 둔다.
 */
async function getRanking(code, limit, opts) {
  const full = !!(opts && opts.full);
  let sums;
  if (isLocal() || full) {
    sums = summariesFromRows(await loadAllResults(code));
    if (full) sums.forEach(e => syncBest(code, e.studentNo, e.best, e.lastTs));
  } else {
    // 요약을 못 읽어도(보안 규칙 배포 전 등) 반 전체 기록으로 대신하지 않는다 — 그게 읽기 한도를 바닥낸 원인이었다.
    try { sums = await loadBestSummaries(code); }
    catch (e) { console.warn('랭킹 요약을 읽지 못했습니다', e); sums = []; }
  }
  const students = await getStudents(code);
  const names = {};
  students.forEach(s => names[String(s.number)] = s.name);
  const entries = sums.map(e => {
    const levels = Object.keys(e.best).filter(lv => levelWeight(lv) > 0);
    if (!levels.length) return null;
    const total = levels.reduce((sum, lv) => sum + Number(e.best[lv]), 0);
    const top = levels.reduce((a, b) => (levelWeight(b) > levelWeight(a) ? b : a), levels[0]);
    return { studentNo:e.studentNo, name:names[e.studentNo] || `학생 ${e.studentNo}`, total:parseFloat(total.toFixed(1)), level:top, levels:levels.length, ts:e.lastTs };
  }).filter(Boolean);
  entries.sort((a, b) => {
    let d = b.total - a.total;                         if (d) return d;
    d = levelWeight(b.level) - levelWeight(a.level);   if (d) return d;
    d = a.ts - b.ts;                                   if (d) return d;
    return String(a.studentNo).localeCompare(String(b.studentNo));
  });
  const ranked = entries.map((it, i) => ({ rank:`${i + 1}등`, name:it.name, level:it.level, levels:it.levels, score:it.total }));
  return limit ? ranked.slice(0, limit) : ranked;
}

/** 두 날짜의 기록만 읽는다 (dateKey 단일 필드 'in' 조건) */
async function loadResultsOnDates(code, keys) {
  if (isLocal()) return LS.get(`cls.${code}.results`, []);
  const snap = await resultsCol(code).where('dateKey', 'in', keys).get();
  return snap.docs.map(d => d.data());
}

async function getComparison(code, date1Key, date2Key) {
  const keys = date1Key === date2Key ? [date1Key] : [date1Key, date2Key];
  const [rows, students] = await Promise.all([loadResultsOnDates(code, keys), getStudents(code)]);
  const byStudent = {};
  rows.forEach(r => {
    const sc = scoreOf(r);
    if (sc === null) return;
    if (levelWeight(r.level) <= 0) return;   // 기초 연산(B1~B10)은 비교·랭킹에 넣지 않는다 — 분수·소수 트랙만
    const dk = r.dateKey || dateKey(new Date(r.ts));
    if (dk !== date1Key && dk !== date2Key) return;
    const no = String(r.studentNo);
    const e = { studentNo:no, level:r.level, score:sc, ts:r.ts };
    byStudent[no] = byStudent[no] || {};
    if (!byStudent[no][dk] || compareEntries(e, byStudent[no][dk]) < 0) byStudent[no][dk] = e;
  });
  return students.map(s => {
    const b = byStudent[String(s.number)] || {};
    const d1 = b[date1Key] || null, d2 = b[date2Key] || null;
    return {
      studentNo:s.number, name:s.name,
      score1: d1 ? d1.score : null, level1: d1 ? d1.level : '',
      score2: d2 ? d2.score : null, level2: d2 ? d2.level : '',
      diff: d1 && d2 ? parseFloat((d2.score - d1.score).toFixed(1)) : null
    };
  });
}

/** 교사 화면 '오늘' 탭 — 학생마다 오늘 목표(levels.js todayGoal = 학생 카드 = 학급 관리 사이트 '오늘 했다').
 *  기준이 지난 기록까지 봐야 해서 반 전체 기록을 읽는다(loadAllResults, 10분 캐시). force 면 캐시를 비우고 다시 읽는다.
 *  돌려주는 값: [{ no, goal: todayGoal 결과 | null(다 끝냄), today: 오늘 기록 수 }] — 이름은 넣지 않는다(번호만) */
async function getToday(code, basicStart, force) {
  if (force) delete cache['results:' + code];
  const [rows, students] = await Promise.all([loadAllResults(code), getStudents(code)]);
  const today = dateKey(new Date()), by = {};
  rows.forEach(r => { const no = String(r.studentNo); (by[no] = by[no] || []).push(r); });
  const nos = [...new Set([...students.map(s => String(s.number)), ...Object.keys(by)])].sort((a, b) => Number(a) - Number(b));
  return nos.map(no => {
    const mine = by[no] || [];
    const dk = r => r.dateKey || dateKey(new Date(r.ts));
    const todays = mine.filter(r => dk(r) === today);
    const goal = Levels.todayGoal(mine, (basicStart || {})[no] || null, today, scoreOf);
    return {
      no, goal,
      today: todays.length,
      // 살펴볼 점(수학 앱 조사 B안 ③) — 새 저장 칸 없이 기록에서 센다
      //  quit: 오늘 '틀린 직후 그만둔 판'(중도 포기 판 중 마지막 문제가 오답). 일찍 통과·3개 틀리면 다시는 빼고
      //  fixes: 오늘 '다시 해 보기'에서 고친 문제 수
      //  days: 지금 레벨(아직 통과 전)을 푼 날 수 — 3일 이상이면 표시
      quit: todays.filter(r => r.mode === 'aborted' && (!r.resultStatus || r.resultStatus === 'aborted') && /0$/.test(r.seq || '')).length,
      fixes: todays.reduce((a, r) => a + (Number(r.fixes) || 0), 0),
      days: goal && !goal.passed ? new Set(mine.filter(r => r.level === goal.level).map(dk)).size : 0
    };
  });
}

async function getAccessAlerts(code) {
  const cutoff = Date.now() - 24 * 3600 * 1000;
  let logs;
  if (isLocal()) logs = LS.get(`cls.${code}.logs`, []);
  else {
    const snap = await db.collection('classes').doc(code).collection('logs').where('ts', '>=', cutoff).get();
    logs = snap.docs.map(d => d.data());
  }
  const students = await getStudents(code);
  const names = {};
  students.forEach(s => names[String(s.number)] = s.name);
  const byStudent = {};
  logs.forEach(l => {
    if (!l.ts || l.ts < cutoff) return;
    (byStudent[String(l.studentNo)] = byStudent[String(l.studentNo)] || []).push(l.ts);
  });
  const alerts = [];
  Object.keys(byStudent).forEach(no => {
    const t = byStudent[no].sort((a, b) => a - b);
    if (t.length < 3) return;
    for (let i = 0; i + 2 < t.length; i++) {
      if (t[i + 2] - t[i] < 10 * 60 * 1000) {
        alerts.push({ studentNo:no, name:names[no] || `학생 ${no}`, count:t.length,
          message:`${no}번 ${names[no] || ''} — 10분 내 3회 이상 접속 (${fmtTime(t[i]).slice(-5)}경)` });
        break;
      }
    }
  });
  return alerts;
}

/* ═══ 기록 초기화 (담당 교사 전용) ═══
 * 학생 명단은 그대로 두고 연습·도전 기록과 접속 로그만 지운다.
 * 되돌릴 수 없으므로 호출하는 쪽에서 반드시 확인을 받아야 한다.
 */
async function clearRecords(code, onProgress) {
  let removed = { results: 0, logs: 0, logsBlocked: false };
  Object.keys(syncedBest).forEach(k => { if (k.startsWith(code + ':')) delete syncedBest[k]; });
  Object.keys(syncedWallet).forEach(k => { if (k.startsWith(code + ':')) delete syncedWallet[k]; });
  Object.keys(shopCache).forEach(k => { if (k.startsWith(code + ':')) delete shopCache[k]; });
  Object.keys(looksCache).forEach(k => { if (k.startsWith(code + ':')) delete looksCache[k]; });
  if (isLocal()) {
    removed.results = LS.get(`cls.${code}.results`, []).length;
    removed.logs = LS.get(`cls.${code}.logs`, []).length;
    LS.set(`cls.${code}.results`, []);
    LS.set(`cls.${code}.logs`, []);
    LS.del(`cls.${code}.kills`);
    LS.del(`cls.${code}.looks`);   // 서버에서는 wallet 과 함께 지워지는 것과 맞춘다
    LS.del(`cls.${code}.shop`);
    invalidate();
    return removed;
  }
  for (const col of ['results', 'best', 'wallet', 'logs']) {
    try {
      for (;;) {
        const snap = await db.collection('classes').doc(code).collection(col).limit(300).get();
        if (!snap.docs.length) break;
        for (const d of snap.docs) {
          await db.collection('classes').doc(code).collection(col).doc(d.id).delete();
          if (col === 'results' || col === 'logs') removed[col]++;
          if (onProgress) onProgress(removed);
        }
        if (snap.docs.length < 300) break;
      }
    } catch (e) {
      // 접속 로그 삭제를 막아 둔 예전 보안 규칙에서는 여기로 온다.
      // 점수와 무관하고 24시간 뒤 감시 대상에서 빠지므로 나머지는 계속 진행한다.
      // best(랭킹 요약) 삭제가 막혀도, 학생이 다시 접속하거나 교사 랭킹 탭을 열면 바른 값으로 덮어쓴다.
      if (col === 'logs') removed.logsBlocked = true;
      else if (col === 'best' || col === 'wallet') { /* 무시 — wallet(반 보스 요약)은 학생이 다시 접속하면 기록으로 다시 계산된다 */ }
      else throw e;
    }
  }
  invalidate();
  return removed;
}

/* ═══ 날짜 유틸 ═══ */
function pad(n) { return String(n).padStart(2, '0'); }
function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function fmtTime(ts) {
  const d = new Date(ts);
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

return {
  init, get mode() { return mode; }, isLocal, hashPin, dateKey, invalidate, rejectedCount,
  auth,
  listClasses, createClass, renameClass, archiveClass, getClass, setOffDays, setBasicStart,
  getStudents, upsertStudent, deleteStudent, bulkImport,
  verifyStudentPin, logAccess,
  getShop, buyCostume, wearCostume, wearPet, wearDecor, openBox,
  addCoinAdj, removeCoinAdj, getCoinTable, makeBackup, resetGame,
  loadWalletDocs, getBattle, openBattle, startBattle, endBattleNow, cancelBattle, finishBattle, watchBattle, loadBattleEntries, watchBattleEntries, joinBattle, sendBattleEntry,
  saveResult, saveDraft: draft.save, clearDraft: draft.clear, startBackgroundSync, flushOutbox,
  getGame, setGame, getBoss, getLook, saveLook, loadNicks, clearNick,
  getBestScores, getProgress, scoreOf, getHistory, getRanking, getComparison, getToday, getBasicProgress, getAccessAlerts, clearRecords
};
})();
