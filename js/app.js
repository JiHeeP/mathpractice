/* app.js — 학생 흐름 셸 (부팅 · 자동 업데이트 · 반/학생/PIN 인증 · 상태/데이터 로드 · 화면 라우팅)
 * 각 화면 렌더링은 figure-ui.js · shop-ui.js · island-ui.js · level-ui.js 로 분리한다.
 */
const App = (() => {
const L = window.Levels;

const state = {
  classCode: null, className: '',
  studentNo: null, studentName: '',
  level: null, bestScores: {},
  basicStart: {},   // 번호별 기초 트랙 시작점 — 반 문서 basicStart
  progress: { passed: {}, recent: {} },   // 통과한 레벨 · 레벨별 최근 문제 정오
  boss: null,       // 반 보스 지금 상태 (DB.getBoss) — 게임이 꺼져 있으면 null
  look: null,       // 내 캐릭터 (DB.getLook) — 게임이 꺼져 있거나 아직 안 골랐으면 null
  nick: '',         // 내 별명 — 나와 교사 화면에만 보인다
  shop: null,       // 내 상점 상태 { items, spent, equip } (DB.getShop)
  loadFailed: false,// 기록 읽기 실패 — 0점으로 덮어쓰지 않고 경고를 띄운다
  myRows: null,     // 이 학생 기록 전부 — '오늘 목표' 계산용 (못 읽었으면 null)
  islView: null     // 게임이 켜졌을 때 레벨 화면: null = 반 공동 섬 · 트랙 키 = 그 구역 징검다리 · 'list' = 예전 목록
};

const $ = id => document.getElementById(id);
const show = id => $(id).classList.remove('hidden');
const hide = id => $(id).classList.add('hidden');
const SCREENS = ['classEntry','studentSelection','studentPinScreen','levelSelection','avatarScreen','shopScreen','modeSelection',
                 'practiceArea',
                 'teacherLogin','teacherHome','teacherClass'];

/** 화면 하나만 보이기. 문제를 푸는 동안에는 위쪽 제목줄도 숨겨 문제가 화면 위로 올라오게 한다 */
function only(...ids) {
  SCREENS.forEach(hide); ids.forEach(show);
  document.body.dataset.screen = ids[0] || '';
  if (!ids.includes('levelSelection')) IslandUI.dropHome();
  if (!ids.includes('shopScreen')) { ShopUI.dropShopBar(); ShopUI.dropBoxReveal(); }
  $('appHeader').classList.toggle('hidden', ids.includes('practiceArea'));
  IslandUI.backdrop(ids.includes('practiceArea') || ids.includes('modeSelection') || ids.includes('shopScreen'), state);
  if (ids.includes('levelSelection') && state.studentNo) Update.check();
  if (window.BattleUI && (ids.includes('levelSelection') || ids.includes('practiceArea'))) BattleUI.refresh();
  if (!ids.includes('practiceArea') && $('btNotice')) $('btNotice').remove();
}

/* ═══ 새 버전 자동 반영 ═══ */
const Update = (() => {
  const GAP = 3 * 60 * 1000;
  let base = null, last = 0, busy = false;
  const files = () => [location.pathname || '/', 'css/app.css',
    ...[...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src')).filter(u => /^js\//.test(u))];
  function sig() {
    return Promise.all(files().map(u => fetch(u, { method: 'HEAD', cache: 'no-store' })
      .then(r => r.ok ? (r.headers.get('etag') || r.headers.get('last-modified') || '') : '')
      .catch(() => ''))).then(list => list.some(Boolean) ? list.join('|') : null);
  }
  function start() { sig().then(s => { base = s; last = Date.now(); }); }
  function check(force) {
    if (!base || busy || (!force && Date.now() - last < GAP)) return;
    busy = true; last = Date.now();
    sig().then(s => {
      busy = false;
      if (!s || s === base || !state.studentNo || !$('practiceArea').classList.contains('hidden')) return;
      try { sessionStorage.setItem('mp.resume', JSON.stringify({ c: state.classCode, n: String(state.studentNo), t: Date.now() })); } catch (e) {}
      location.reload();
    }).catch(() => { busy = false; });
  }
  function takeResume() {
    try {
      const r = JSON.parse(sessionStorage.getItem('mp.resume') || 'null');
      sessionStorage.removeItem('mp.resume');
      return r && Date.now() - r.t < 2 * 60 * 1000 ? r : null;
    } catch (e) { return null; }
  }
  return { start, check, takeResume };
})();
let resumeNo = null;
const titleFor = no => `${no}번 · 5학년 수학 연산`;

const remember = {
  get() { try { return localStorage.getItem('mp.lastClass') || ''; } catch (e) { return ''; } },
  set(v) { try { localStorage.setItem('mp.lastClass', v); } catch (e) {} },
  clear() { try { localStorage.removeItem('mp.lastClass'); } catch (e) {} }
};

/** 마지막으로 서버에서 확인한 레벨 최고점·통과 여부 — 기록 읽기가 실패했을 때만 꺼내 쓴다 */
const bestBackup = {
  key() { return `mp.best.${state.classCode}.${state.studentNo}`; },
  get() { try { return JSON.parse(localStorage.getItem(bestBackup.key())) || null; } catch (e) { return null; } },
  set(v) { try { localStorage.setItem(bestBackup.key(), JSON.stringify(v)); } catch (e) {} }
};

/** 학생이 바뀌면 앞 학생의 점수를 지운다 */
function resetStudent() {
  if (window.BattleUI) BattleUI.stop();
  state.studentNo = null; state.studentName = ''; state.look = null; state.nick = ''; state.shop = null;
  state.bestScores = {}; state.progress = { passed: {}, recent: {} }; state.loadFailed = false; state.myRows = null;
}

/* ═══ 파생 상태 셀렉터 & View 컨텍스트 ═══ */
const myStart = () => state.basicStart[String(state.studentNo)] || null;
const currentTrack = () => L.currentTrack(myStart(), state.progress.passed);
const nextInCurrent = t => L.nextInTrackFor(t, myStart(), state.progress.passed);
function todayLevels() { const t = currentTrack(); return t ? [nextInCurrent(t)].filter(Boolean) : []; }
function coinLeft() { const b = state.boss; return b && b.coins ? Game.balanceOf(b.coins.total, state.shop) : 0; }
function shopOpen() { return !!(state.boss && state.boss.coins && state.look && state.shop); }
function levelAfter(lv) { return L.nextInTrack(lv); }
function showLevelHome() { renderLevelButtons(); only('levelSelection'); window.scrollTo(0, 0); }

const viewCtx = {
  state, only, myStart, currentTrack, todayLevels, coinLeft, shopOpen,
  selectLevel, startPractice, fetchShop, showLevelHome
};

/* ═══ 부팅 ═══ */
function boot() {
  DB.init();
  if (DB.isLocal()) $('localBanner').classList.remove('hidden');
  DB.startBackgroundSync();

  const params = new URLSearchParams(location.search);
  if (params.get('view') === 'teacher' || (typeof Teacher !== 'undefined' && Teacher.atTeacherPath())) { Teacher.autoRoute(); return; }
  Update.start();
  const resume = Update.takeResume();
  if (resume) { resumeNo = resume.n; enterClass(resume.c, resume.n, true); return; }

  const code = (params.get('class') || remember.get() || '').toUpperCase().trim();
  const studentParam = params.get('student') || '';
  if (!code) { showClassEntry(); return; }
  enterClass(code, studentParam, !params.get('class'));
}

/* ═══ 반 코드 · 학생 선택 · PIN ═══ */
function showClassEntry(msg) {
  only('classEntry');
  $('classBadge').classList.add('hidden');
  $('gameTitle').textContent = '5학년 수학 연산';
  $('classCodeMessage').textContent = msg || '';
  $('classCodeInput').value = '';
  $('classCodeInput').focus();
}

function submitClassCode() {
  const code = $('classCodeInput').value.toUpperCase().trim();
  if (code.length !== 6) { $('classCodeMessage').textContent = '반 코드는 6자리입니다.'; return; }
  $('classCodeMessage').textContent = '확인 중...';
  enterClass(code, '', false);
}

function enterClass(code, studentParam, silentFail) {
  DB.getClass(code).then(cls => {
    if (!cls) {
      if (silentFail) { remember.clear(); showClassEntry(); }
      else showClassEntry('반을 찾을 수 없어요. 코드를 다시 확인해 주세요.');
      return;
    }
    state.classCode = cls.code;
    state.className = cls.name;
    state.basicStart = cls.basicStart || {};
    remember.set(cls.code);
    const badge = $('classBadge');
    badge.textContent = `${cls.name} · 코드 ${cls.code}`;
    badge.classList.remove('hidden');
    loadStudents(studentParam);
  }).catch(() => showClassEntry('반 정보를 불러오지 못했습니다. 잠시 후 다시 해주세요.'));
}

function leaveClass() {
  remember.clear();
  state.classCode = null;
  resetStudent();
  history.replaceState(null, '', location.pathname);
  showClassEntry();
}

function loadStudents(studentParam) {
  only('studentSelection');
  DB.getStudents(state.classCode).then(list => {
    renderStudentButtons(list);
    if (studentParam) {
      const found = list.find(s => String(s.number) === String(studentParam));
      if (found) {
        resetStudent();
        state.studentNo = found.number; state.studentName = found.name;
        $('gameTitle').textContent = titleFor(found.number);
        if (resumeNo === String(found.number)) { resumeNo = null; loadLevels(); return; }
        DB.verifyStudentPin(state.classCode, found.number, '').then(r => {
          if (r.ok) loadLevels(); else goToPin();
        });
      }
    }
  }).catch(err => {
    $('studentButtons').innerHTML =
      `<div class="col-span-full text-red-500 text-sm py-4">학생 명단을 불러오지 못했습니다.<br><span class="text-xs text-gray-400">${err.message || err}</span></div>`;
  });
}

function renderStudentButtons(list) {
  const wrap = $('studentButtons');
  wrap.innerHTML = '';
  if (!list.length) { wrap.innerHTML = '<div class="col-span-full text-gray-500 py-4">아직 등록된 학생이 없어요. 선생님께 알려주세요!</div>'; return; }
  list.forEach(s => {
    const b = document.createElement('button');
    b.className = 'p-2 bg-white border border-gray-200 rounded-lg text-sm font-bold stu-btn transition break-keep';
    b.textContent = `${s.number}. ${s.name}`;
    b.onclick = () => selectStudent(s.number, s.name, b);
    wrap.appendChild(b);
  });
}

function selectStudent(no, name, btn) {
  resetStudent();
  state.studentNo = no; state.studentName = name;
  document.querySelectorAll('#studentButtons button').forEach(b => b.classList.remove('stu-on'));
  btn.classList.add('stu-on');
  const go = $('goToPinBtn');
  go.disabled = false;
  go.classList.replace('bg-gray-300', 'btn-main');
  $('gameTitle').textContent = titleFor(no);
}

function goToPin() {
  only('studentPinScreen');
  $('studentPinTitle').textContent = `${state.studentNo}번, 비밀번호를 써요`;
  $('studentPinInput').value = '';
  $('studentPinMessage').textContent = '';
  $('studentPinInput').focus();
}

function submitStudentPin() {
  const pin = $('studentPinInput').value.trim();
  const msg = $('studentPinMessage'), btn = $('studentPinSubmitBtn');
  msg.textContent = '확인 중...'; msg.className = 'h-6 mt-3 text-sm font-bold text-gray-500';
  btn.disabled = true; btn.textContent = '확인 중...';
  DB.verifyStudentPin(state.classCode, state.studentNo, pin).then(r => {
    btn.disabled = false; btn.textContent = '확인';
    if (!r.ok) { msg.textContent = r.message || '인증 실패'; msg.className = 'h-6 mt-3 text-sm font-bold text-red-500'; return; }
    msg.textContent = '';
    loadLevels();
  }).catch(() => {
    btn.disabled = false; btn.textContent = '확인';
    msg.textContent = '인증 중 오류가 발생했습니다.'; msg.className = 'h-6 mt-3 text-sm font-bold text-red-500';
  });
}

function backToStudents() {
  resetStudent();
  $('gameTitle').textContent = '5학년 수학 연산';
  const go = $('goToPinBtn');
  go.disabled = true; go.classList.replace('btn-main', 'bg-gray-300');
  loadStudents('');
}

/* ═══ 학생 데이터 로드 ═══ */
function refreshBasicStart() {
  if (!state.classCode) return Promise.resolve();
  return DB.getClass(state.classCode)
    .then(cls => { if (cls) state.basicStart = cls.basicStart || {}; })
    .catch(() => {});
}

function fetchBestScores() {
  return DB.getProgress(state.classCode, state.studentNo)
    .then(p => {
      state.bestScores = p.best || {};
      state.progress = { passed: p.passed || {}, recent: p.recent || {} };
      state.myRows = p.rows || null;
      state.loadFailed = false;
      bestBackup.set({ best: state.bestScores, passed: state.progress.passed, recent: state.progress.recent });
    })
    .catch(err => {
      console.warn('기록 읽기 실패', err);
      state.loadFailed = true;
      state.myRows = null;
      if (Object.keys(state.bestScores).length) return;
      const b = bestBackup.get() || {};
      if (b.best && b.passed) {
        state.bestScores = b.best;
        state.progress = { passed: b.passed, recent: b.recent || {} };
      } else {
        state.bestScores = b;
        const passed = {};
        Object.keys(b).forEach(lv => { if (L.LEVEL_CONFIGS[lv] && b[lv] >= L.unlockThreshold(lv)) passed[lv] = true; });
        state.progress = { passed, recent: {} };
      }
    });
}

function fetchBoss() {
  if (!state.classCode || !state.studentNo) { state.boss = null; return Promise.resolve(); }
  return DB.getBoss(state.classCode, state.studentNo)
    .then(b => { state.boss = b; })
    .catch(e => { console.warn('반 보스 읽기 실패', e); state.boss = null; });
}

function fetchLook() {
  if (!state.boss || !state.classCode || !state.studentNo) { state.look = null; state.nick = ''; return Promise.resolve(); }
  return DB.getLook(state.classCode, state.studentNo)
    .then(v => { state.look = v.look; state.nick = v.nick || ''; })
    .catch(() => { state.look = null; state.nick = ''; });
}

function fetchShop() {
  state.shop = null;
  const b = state.boss;
  if (!b || !b.coins || !state.look) return Promise.resolve();
  return DB.getShop(state.classCode, state.studentNo, b.game)
    .then(v => { state.shop = v; })
    .catch(e => { console.warn('상점 읽기 실패', e); state.shop = null; });
}

/* ═══ 레벨 · 연습 진입/복귀 ═══ */
function loadLevels() {
  Promise.all([fetchBestScores().then(fetchBoss).then(fetchLook).then(fetchShop), refreshBasicStart()]).then(() => {
    if (window.BattleUI) BattleUI.studentWatch(state.classCode, state.studentNo);
    if (state.boss && !state.look && !ShopUI.avatarLater.get(state)) { ShopUI.openAvatar(viewCtx, true); return; }
    renderLevelButtons(); only('levelSelection');
  });
}

function retryLoadLevels() {
  $('levelList').innerHTML = '<div class="text-center text-sm text-gray-500 py-4">다시 불러오는 중...</div>';
  DB.invalidate();
  loadLevels();
}

function renderLevelButtons() { LevelUI.renderLevelList(viewCtx); }
function selectLevel(lv) { LevelUI.renderLevelCard(viewCtx, lv); }

function startPractice(mode) {
  const cfg = L.LEVEL_CONFIGS[state.level];
  only('practiceArea');
  const back = after => backToLevels(after);
  if (cfg.engine === 'choice')   Quiz.init(state.level, mode, cfg, back);
  else if (cfg.engine === 'num') NumInput.init(state.level, mode, cfg, back);
  else                           StepFrac.init(state.level, mode, cfg, back);
}

function backToLevels(after) {
  const lv = state.level;
  Promise.all([fetchBestScores().then(fetchBoss), refreshBasicStart()]).then(() => {
    renderLevelButtons();
    if (after === 'again' && lv) { state.level = lv; startPractice('challenge'); }
    else if (after === 'next' && levelAfter(lv)) selectLevel(levelAfter(lv));
    else only('levelSelection');
  });
}

return {
  boot,
  checkUpdate: force => Update.check(force),
  get classCode() { return state.classCode; },
  get className() { return state.className; },
  get studentNo() { return state.studentNo; },
  get studentName() { return state.studentName; },
  get mult() { return state.boss && state.shop ? FigureUI.multFor(state, myStart()) : 1; },
  get coinSpent() { return state.shop ? state.shop.spent : 0; },
  get gameOn() { return !!state.boss; },
  myFace() { return state.boss && state.look ? FigureUI.myImg(state, 'av-face') : ''; },
  myFig() { return state.boss && state.look ? FigureUI.myImg(state, '') : ''; },
  goalJustDone(row) {
    if (!state.myRows || !row) return false;
    const today = DB.dateKey(new Date());
    return L.goalJustDone(state.myRows, Object.assign({ dateKey: DB.dateKey(new Date(row.ts)) }, row), myStart(), today, DB.scoreOf);
  },
  recentOf(lv) { return state.progress.recent[lv] || []; },
  isPassed(lv) { return !!state.progress.passed[lv]; },
  only, showClassEntry, submitClassCode, leaveClass,
  goToPin, submitStudentPin, backToStudents,
  selectLevel, startPractice, backToLevels, retryLoadLevels, levelAfter
};
})();

document.addEventListener('DOMContentLoaded', App.boot);
