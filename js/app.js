/* app.js — 학생 흐름 (반 코드 → 학생 선택 → PIN → 레벨 → 연습) */
const App = (() => {
const L = window.Levels;

const state = {
  classCode: null, className: '',
  studentNo: null, studentName: '',
  level: null, bestScores: {},
  basicStart: {},   // 번호별 기초 트랙 시작점 — 교사 화면 설정에서 정한다(반 문서 basicStart). 없으면 시작점 없음
  progress: { passed: {}, recent: {} },   // 통과한 레벨 · 레벨별 최근 문제 정오 (규칙은 levels.js)
  boss: null,          // 반 보스 지금 상태 (DB.getBoss) — 게임이 꺼져 있으면 null
  look: null,          // 내 캐릭터 (DB.getLook) — 게임이 꺼져 있거나 아직 안 골랐으면 null
  nick: '',            // 내 별명 — 나와 교사 화면에만 보인다
  shop: null,          // 내 상점 상태 { items, spent, equip } (DB.getShop, G4) — 게임이 꺼져 있거나 코인이 없는 번호면 null
  loadFailed: false,  // 기록 읽기 실패 — 0점으로 덮어쓰지 않고 경고를 띄운다
  myRows: null,       // 이 학생 기록 전부 — '오늘 목표' 계산용 (못 읽었으면 null)
  islView: null       // 게임이 켜졌을 때 레벨 화면: null = 반 공동 섬(전체 화면) · 트랙 키 = 그 구역 징검다리 · 'list' = 예전 목록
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
  document.body.dataset.screen = ids[0] || '';   // 크롬북 넓은 화면에서 화면마다 폭을 다르게(css/app.css 'D2')
  if (!ids.includes('levelSelection')) dropIslandHome();
  if (!ids.includes('shopScreen')) { dropShopBar(); document.querySelectorAll('body > .bx-reveal').forEach(e => e.remove()); }   // 섬 입구는 body 에 붙어 있으므로 다른 화면으로 가면 치운다
  $('appHeader').classList.toggle('hidden', ids.includes('practiceArea'));
  islBackdrop(ids.includes('practiceArea') || ids.includes('modeSelection') || ids.includes('shopScreen'));
  if (ids.includes('levelSelection') && state.studentNo) Update.check();
  if (window.BattleUI && (ids.includes('levelSelection') || ids.includes('practiceArea'))) BattleUI.refresh();
  if (!ids.includes('practiceArea') && $('btNotice')) $('btNotice').remove();
}

/* ═══ 새 버전 자동 반영 ═══
 * 학생 기기는 탭을 며칠씩 열어 두어 새로 배포한 화면을 받지 못한다(2026-11-17 B3 입력 방향 사례).
 * 레벨 화면이 열릴 때(최대 3분에 한 번) 앱 파일들의 ETag 를 확인해, 처음 불러온 것과 다르면 새로고침한다.
 * 레벨 화면은 기록 저장이 끝난 뒤이므로 푼 기록은 잃지 않는다. 새로고침 뒤에는 같은 반·같은 번호로 바로 레벨 화면에 돌아온다
 * (이 탭에서 방금 확인한 학생이므로 비밀번호는 다시 묻지 않는다. 2분 안에 한 번만). */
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
  /** force 는 테스트 전용(3분 간격 무시) */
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
  /** 새로고침 직후라면 { c, n } — 한 번 읽으면 지운다 */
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

/** 학생이 바뀌면 앞 학생의 점수를 지운다 — 같은 기기에서 읽기에 실패했을 때 앞 학생 점수가 보이지 않도록 */
function resetStudent() {
  if (window.BattleUI) BattleUI.stop();
  state.studentNo = null; state.studentName = ''; state.look = null; state.nick = '';
  state.bestScores = {}; state.progress = { passed: {}, recent: {} }; state.loadFailed = false; state.myRows = null;
}

/* ═══ 부팅 ═══ */
function boot() {
  DB.init();
  if (DB.isLocal()) $('localBanner').classList.remove('hidden');
  DB.startBackgroundSync();   // 지난번에 풀다 끊긴 기록 · 못 보낸 기록을 다시 올린다

  const params = new URLSearchParams(location.search);
  // 교사 주소 /teacher (vercel.json rewrites). 예전 ?view=teacher 도 그대로 된다
  if (params.get('view') === 'teacher' || Teacher.atTeacherPath()) { Teacher.autoRoute(); return; }
  Update.start();
  const resume = Update.takeResume();
  if (resume) { resumeNo = resume.n; enterClass(resume.c, resume.n, true); return; }

  const code = (params.get('class') || remember.get() || '').toUpperCase().trim();
  const studentParam = params.get('student') || '';
  if (!code) { showClassEntry(); return; }
  enterClass(code, studentParam, !params.get('class'));
}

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

/* ═══ 학생 선택 ═══ */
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
        if (resumeNo === String(found.number)) { resumeNo = null; loadLevels(); return; }   // 새 버전 새로고침 직후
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
  go.classList.replace('bg-gray-300','btn-main');
  $('gameTitle').textContent = titleFor(no);
}

/* ═══ 학생 PIN ═══ */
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
  go.disabled = true; go.classList.replace('btn-main','bg-gray-300');
  loadStudents('');
}

/* ═══ 레벨 ═══ */
function loadLevels() {
  // 반 보스는 기록을 읽은 뒤에 계산한다(같은 기록 캐시를 쓴다). 실패해도 레벨 화면은 그대로 뜬다
  Promise.all([fetchBestScores().then(fetchBoss).then(fetchLook).then(fetchShop), refreshBasicStart()]).then(() => {
    // 게임이 켜져 있고 캐릭터가 아직 없으면 처음 한 번 만들기 화면 ('나중에'를 누르면 이 탭에서는 다시 묻지 않는다)
    // 반 배틀 듣기는 캐릭터 만들기 화면보다 먼저 건다(처음 만든 날 '참가하기'가 새로고침 전까지 안 뜨던 문제, 2026-12-21)
    if (window.BattleUI) BattleUI.studentWatch(state.classCode, state.studentNo);   // 반 배틀이 열리면 화면 위에 '참가하기'가 뜬다
    if (state.boss && !state.look && !avatarLater.get()) { openAvatar(true); return; }
    renderLevelButtons(); only('levelSelection');
  });
}

/* ═══ 내 캐릭터 (선생님 결정 2026-12-17 — 생김새만, 팀·PIN 없음. 그리기는 avatar.js, 저장은 wallet/{번호}.look) ═══
 * 게임(반 보스)이 켜져 있을 때만 보인다. 처음 만들기는 언제나, 바꾸기는 오늘 목표를 달성한 뒤. */
function fetchLook() {
  if (!state.boss || !state.classCode || !state.studentNo) { state.look = null; state.nick = ''; return Promise.resolve(); }
  return DB.getLook(state.classCode, state.studentNo)
    .then(v => { state.look = v.look; state.nick = v.nick || ''; })
    .catch(() => { state.look = null; state.nick = ''; });
}
const avatarLater = {
  key() { return `mp.avatarLater.${state.classCode}.${state.studentNo}`; },
  get() { try { return sessionStorage.getItem(avatarLater.key()) === '1'; } catch (e) { return false; } },
  set() { try { sessionStorage.setItem(avatarLater.key(), '1'); } catch (e) {} }
};
/** 캐릭터 바꾸기·상점 사기 — 게임이 켜져 있으면 언제나(선생님 결정 2026-12-20: 오늘 목표로 막지 않음) */
function canEditLook() { return true; }
let draftLook = null, draftNick = '', avatarFirst = false;
function openAvatar(first) {
  avatarFirst = !!first;
  draftLook = Object.assign({}, state.look || Avatar.DEFAULT_LOOK);
  draftNick = state.nick || '';
  renderAvatar();
  only('avatarScreen');
  window.scrollTo(0, 0);
}
function renderAvatar() {
  const box = $('avatarScreen');
  const opts = Avatar.CHARS.map((c, i) => {
    const on = draftLook.char === i;
    return `<button class="av-opt${on ? ' av-on' : ''}" data-i="${i}" aria-pressed="${on}" aria-label="캐릭터 ${i + 1}">${Avatar.img({ char: i })}</button>`;
  });
  box.innerHTML = `<div class="av-head">
      <h2 class="av-title">${avatarFirst ? '내 캐릭터를 골라요' : '내 캐릭터 바꾸기'}</h2>
      <div class="av-sub">${state.studentNo}번 · 마음에 드는 친구를 골라요</div>
    </div>
    <div class="av-preview">${Avatar.img(draftLook)}</div>
    <div class="av-opts">${opts.join('')}</div>
    <label class="av-nick">
      <span class="av-nick-k">별명 <small>(${Avatar.NICK_MAX}자까지 · 안 써도 돼요)</small></span>
      <span class="av-nick-warn">⚠️ 진짜 이름은 쓰지 않아요</span>
      <input id="avatarNick" type="text" maxlength="${Avatar.NICK_MAX + 4}" autocomplete="off" spellcheck="false" placeholder="예: 번개수달">
    </label>
    <div id="avatarMsg" class="av-msg"></div>
    <div class="av-btns">
      <button class="big-btn big-go" data-act="save">저장</button>
      <button class="av-later" data-act="later">${avatarFirst ? '나중에 고르기' : '그만두기'}</button>
    </div>`;
  const nickIn = $('avatarNick');
  nickIn.value = draftNick;
  nickIn.oninput = () => { draftNick = nickIn.value; };
  nickIn.onblur = () => { draftNick = Avatar.cleanNick(nickIn.value); nickIn.value = draftNick; };
  box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { draftLook = { char: Number(b.dataset.i) }; renderAvatar(); });
  box.querySelector('[data-act=save]').onclick = saveAvatar;
  box.querySelector('[data-act=later]').onclick = () => { if (avatarFirst) avatarLater.set(); closeAvatar(); };
}
function closeAvatar() { renderLevelButtons(); only('levelSelection'); window.scrollTo(0, 0); }
function saveAvatar() {
  const btn = $('avatarScreen').querySelector('[data-act=save]'), msg = $('avatarMsg');
  btn.disabled = true; btn.textContent = '저장 중...';
  DB.saveLook(state.classCode, state.studentNo, draftLook, draftNick).then(v => {
    state.look = v.look; state.nick = v.nick;
    // 처음 만든 날은 상점 상태를 아직 안 읽었다(fetchShop 은 캐릭터가 있어야 읽음) → 읽고 나서 섬을 그린다(상점 건물이 안 뜨던 문제)
    if (!state.shop) return fetchShop().then(closeAvatar, closeAvatar);
    closeAvatar();
  }).catch(e => {
    console.warn('캐릭터 저장 실패', e);
    btn.disabled = false; btn.textContent = '저장';
    msg.textContent = '저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요.';
  });
}

/* ═══ 상점·코스튬 (G4, 선생님 결정 2026-12-18 — 숫자·규칙은 game.js, 저장은 db.js) ═══
 * v70 코스튬 33벌 중 한 벌을 입는다. 등급마다 보스 공격 배수(+10/25/50%). 한 판의 배수는 기록에 mult 로 적는다.
 * 구경은 언제나, 사기·입기는 오늘 목표를 달성한 뒤(캐릭터 바꾸기와 같은 규칙 — 수학이 먼저). */
function fetchShop() {
  state.shop = null;
  const b = state.boss;
  if (!b || !b.coins || !state.look) return Promise.resolve();
  return DB.getShop(state.classCode, state.studentNo, b.game)
    .then(v => { state.shop = v; })
    .catch(e => { console.warn('상점 읽기 실패', e); state.shop = null; });
}
/** 내 캐릭터 그림 — 입은 코스튬이 있으면 그 그림 */

/** 랜덤 상자 칸(G5) — 값·지금 확률·10번째 전설까지 남은 수를 그대로 보여 준다 */
function boxHTML(sh, left, can) {
  const odds = Game.boxOdds(sh), chk = Game.boxCheck(sh, state.boss.coins.total);
  const pc = v => (v >= 0.995 ? '100' : v > 0 && v < 0.01 ? '1 미만' : String(Math.round(v * 100))) + '%';
  const toLegend = Game.BOX_PITY - (sh.pity || 0), legendLeft = Game.leftByGrade(sh).legend.length;
  const btn = chk.why === 'all' ? `<button class="big-btn sh-act" disabled>코스튬을 모두 모았어요! 🎉</button>`
    : !can ? `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 열 수 있어요</button>`
    : !chk.ok ? `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${Game.BOX_PRICE})</button>`
    : `<button class="big-btn big-go sh-act" data-act="box">🎁 🪙 ${Game.BOX_PRICE} 코인으로 상자 열기</button>`;
  return `<div class="bx-card">
    <div class="bx-top"><span class="bx-ico" aria-hidden="true">🎁</span>
      <div><div class="bx-t">랜덤 상자 <b>🪙 ${Game.BOX_PRICE}</b></div>
      <div class="bx-sub">이미 가진 것은 안 나와요 · 꼭 갖고 싶은 건 아래에서 골라 사요</div></div></div>
    <details class="bx-more"><summary aria-label="확률 보기">? 확률</summary>
      <div class="bx-odds"><span class="g-common">일반 ${pc(odds.common)}</span><span class="g-rare">희귀 ${pc(odds.rare)}</span><span class="g-legend">전설 ${pc(odds.legend)}</span></div>
      ${odds.legend > 0 && odds.legend < 0.995 ? `<div class="bx-sub">상자 100개를 열면 전설은 약 ${Math.round(odds.legend * 100)}개 나와요</div>` : ''}</details>
    ${legendLeft ? `<div class="bx-pity">${toLegend <= 1 ? '⭐ 이번 상자는 꼭 전설이에요!' : `전설이 안 나와도 앞으로 <b>${toLegend}개</b> 안에 꼭 전설이 나와요 · 지금까지 연 상자 ${sh.boxes || 0}개`}</div>` : ''}
    ${btn}
  </div>`;
}
/** 상자에서 나온 것 보여 주기 — 바로 입기 / 닫기 */
function showBoxReveal(got) {
  document.querySelectorAll('body > .bx-reveal').forEach(e => e.remove());
  const c = Game.costumeOf(got.id), G = Game.GRADES[got.grade];
  const el = document.createElement('div');
  // 여는 연출(게임 느낌, 선생님 선택 2026-12-21): 상자가 흔들림 → 빛 색으로 등급(흰 일반·파랑 희귀·금 전설) → 코스튬. 2초 안.
  // 움직임 줄이기 설정이면 바로 결과
  const calm = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  el.className = 'bx-reveal' + (calm ? '' : ' bx-anim');
  el.innerHTML = `<div class="bx-stage g-${got.grade}" aria-hidden="true"><span class="bx-glow"></span><span class="bx-box">🎁</span></div>
  <div class="bx-pop g-${got.grade}">
    <div class="bx-new">${got.grade === 'legend' ? '✨ 전설 ' : got.grade === 'rare' ? '희귀 ' : ''}새 코스튬!</div>
    <div class="bx-img">${Avatar.img(state.look, '', got.id)}</div>
    <div class="sh-pname">${c.emoji} ${c.name}</div>
    <div class="sh-pgrade g-${got.grade}">${G.ko} · 보스 공격 +${Math.round(G.bonus * 100)}%</div>
    <button class="big-btn big-go" data-act="wear">바로 입기</button>
    <button class="av-later" data-act="close">닫기</button></div>`;
  document.body.appendChild(el);
  if (!calm) {
    setTimeout(() => el.classList.add('bx-lit'), 700);                       // 빛 색 = 등급
    setTimeout(() => el.classList.add('bx-open'), got.grade === 'legend' ? 1500 : 1300);   // 코스튬 등장
  }
  const close = () => el.remove();
  el.querySelector('[data-act=close]').onclick = close;
  el.querySelector('[data-act=wear]').onclick = () => {
    const b = el.querySelector('[data-act=wear]'); b.disabled = true; b.textContent = '저장 중...';
    DB.wearCostume(state.classCode, state.studentNo, state.boss.game, got.id)
      .then(v => { state.shop = v; shopPick = got.id; close(); renderShop(); })
      .catch(() => { b.disabled = false; b.textContent = '바로 입기'; });
  };
}
function dropShopBar() { document.querySelectorAll('body > .sh-float').forEach(e => e.remove()); }
function myImg(cls) { return Avatar.img(state.look, cls, state.shop ? state.shop.equip : ''); }
/** 데리고 다니는 펫 → { id, days: 산 날부터 목표 달성한 날 수, stage: 1 아기 · 2 청소년 · 3 어른 } | null */
function myPet() {
  const sh = state.shop;
  if (!sh || !sh.pet) return null;
  const since = DB.dateKey(new Date(sh.items[sh.pet] || Date.now()));
  const days = Math.max(1, state.myRows ? Game.petDays(state.myRows, myStart(), since, DB.scoreOf) : 1);
  return { id: sh.pet, days, stage: Game.petStage(days) };
}
function petImg(id, stage, cls) {
  const p = Game.petOf(id);
  return p ? `<img class="pet-img ${cls || ''}" src="${Game.petSrc(id, stage)}" alt="${p.name}" draggable="false">` : '';
}
function myPetImg(cls) { const p = myPet(); return p ? petImg(p.id, p.stage, cls) : ''; }
/** 지금 배수 — 입은 코스튬 + 펫 + 빛 + 받침대 (undefined 면 지금 것) */
function myMult(costumeId, petId, auraId, standId) {
  const sh = state.shop || {}, p = myPet(), d = (v, k) => (v === undefined ? sh[k] : v);
  const pid = d(petId, 'pet'), stage = p && p.id === pid ? p.stage : 1;
  return Game.multOf(d(costumeId, 'equip'), pid, stage, d(auraId, 'aura'), d(standId, 'stand'));
}
/** 몸 전체 그림(D1) — 뒤 빛 · 발밑 받침대 · 캐릭터(코스튬) · 펫을 한 덩어리로. o 에 없는 칸은 지금 것 */
function decorStyle(d) {
  if (!d) return '';
  if (d.decor === 'aura') return d.fx === 'rainbow'
    ? 'background:conic-gradient(from 0deg,#f87171,#fbbf24,#4ade80,#60a5fa,#a78bfa,#f472b6,#f87171)'
    : `background:radial-gradient(circle,${d.c1} 0%,${d.c2} 45%,transparent 70%)`;
  return d.fx === 'rainbow'
    ? `background:linear-gradient(90deg,#f87171,#fbbf24,#4ade80,#60a5fa,#a78bfa);box-shadow:0 .35em 0 ${d.c2}`
    : `background:radial-gradient(ellipse at 50% 35%,#fff8 0%,${d.c1} 55%);box-shadow:0 .35em 0 ${d.c2}`;
}
function figHTML(o, cls) {
  const sh = state.shop || {}, p = myPet(), v = k => (o && o[k] !== undefined ? o[k] : sh[k]);
  const a = Game.decorOf(v('aura')), st = Game.decorOf(v('stand')), petId = v('pet');
  const stage = o && o.stage ? o.stage : p && p.id === petId ? p.stage : 1;
  const fx = d => (d && d.fx && d.fx !== 'rainbow' ? `<i class="fig-fx fx-${d.fx}" aria-hidden="true"></i>` : '');
  return `<span class="fig ${cls || ''}">
    ${a ? `<span class="fig-aura${a.fx === 'rainbow' ? ' rainbow' : ''}" style="${decorStyle(a)}"></span>${fx(a)}` : ''}
    ${st ? `<span class="fig-stand" style="${decorStyle(st)}">${fx(st)}</span>` : ''}
    <span class="fig-body">${Avatar.img(state.look, '', v('equip'))}</span>
    ${petId ? petImg(petId, stage, 'fig-pet') : ''}</span>`;
}
function petNext(p) {
  if (!p || p.stage >= 3) return '';
  const need = Game.PET_STAGE_DAYS[p.stage + 1] - p.days;
  return `오늘 목표를 ${need}번 더 달성하면 ${Game.PET_STAGE_KO[p.stage + 1]}이 돼요`;
}
/** 남은 코인 = 번 코인 − 쓴 코인 */
function coinLeft() { const b = state.boss; return b && b.coins ? Game.balanceOf(b.coins.total, state.shop) : 0; }
function shopOpen() { return !!(state.boss && state.boss.coins && state.look && state.shop); }
let shopPick = '', shopMsg = '';
function openShop() {
  if (!shopOpen()) return;
  shopPick = state.shop.equip || ''; shopMsg = '';
  renderShop(); only('shopScreen'); window.scrollTo(0, 0);
}
function renderShop() {
  const box = $('shopScreen'), sh = state.shop, left = coinLeft(), can = canEditLook();
  const cur = Game.costumeOf(sh.equip), pick = Game.itemOf(shopPick), pet = myPet(), curPet = pet && Game.petOf(pet.id);
  const pct = c => `+${Math.round(c.bonus * 100)}%`;
  const card = c => {
    const own = !!sh.items[c.id], on = sh.equip === c.id;
    const tag = on ? '<span class="sh-tag on">입는 중</span>' : own ? '<span class="sh-tag own">가짐</span>'
              : `<span class="sh-tag">🪙 ${c.price}</span>`;
    return `<button class="sh-card g-${c.grade}${shopPick === c.id ? ' sh-pick' : ''}" type="button" data-c="${c.id}" aria-pressed="${shopPick === c.id}">
      ${Avatar.img(state.look, 'sh-img', c.id)}<span class="sh-name">${c.emoji} ${c.name}</span>${tag}</button>`;
  };
  const sections = Object.keys(Game.GRADES).map(g => {
    const G = Game.GRADES[g], list = Game.COSTUMES.filter(c => c.grade === g);
    return `<div class="sh-sec g-${g}"><div class="sh-sh"><b>${G.ko}</b> 🪙 ${G.price} · 보스 공격 +${Math.round(G.bonus * 100)}%
      <span>${list.filter(c => sh.items[c.id]).length}/${list.length}</span></div>
      <div class="sh-grid">${list.map(card).join('')}</div></div>`;
  }).join('');
  // 펫(P1) — 데리고 다니는 펫은 지금 자란 모습, 나머지는 아기 모습
  const petCard = c => {
    const own = !!sh.items[c.id], on = sh.pet === c.id;
    const tag = on ? '<span class="sh-tag on">함께하는 중</span>' : own ? '<span class="sh-tag own">가짐</span>'
              : `<span class="sh-tag">🪙 ${c.price}</span>`;
    return `<button class="sh-card g-${c.grade}${shopPick === c.id ? ' sh-pick' : ''}" type="button" data-c="${c.id}" aria-pressed="${shopPick === c.id}">
      ${petImg(c.id, on && pet ? pet.stage : 1, 'sh-img sh-petimg')}<span class="sh-name">${c.emoji} ${c.name}</span>${tag}</button>`;
  };
  const petSections = `<h3 class="sh-h3" id="shCatPet">🐾 펫 <small>오늘 목표를 달성한 날마다 자라요 · 어른이 되면 보스 공격 +${Math.round(Game.PET_ADULT_BONUS * 100)}% 더</small></h3>` +
    Object.keys(Game.GRADES).map(g => {
      const G = Game.GRADES[g], list = Game.PETS.filter(c => c.grade === g);
      return `<div class="sh-sec g-${g}"><div class="sh-sh"><b>${G.ko}</b> 🪙 ${G.price} · 보스 공격 +${Math.round(Game.PET_BONUS[g] * 100)}%
        <span>${list.filter(c => sh.items[c.id]).length}/${list.length}</span></div>
        <div class="sh-grid">${list.map(petCard).join('')}</div></div>`;
    }).join('');
  // 빛·받침대(D1) — 카드에는 그 꾸미기를 한 내 모습
  const decCard = c => {
    const own = !!sh.items[c.id], on = sh[c.decor] === c.id;
    const tag = on ? '<span class="sh-tag on">쓰는 중</span>' : own ? '<span class="sh-tag own">가짐</span>'
              : `<span class="sh-tag">🪙 ${c.price}</span>`;
    return `<button class="sh-card g-${c.grade}${shopPick === c.id ? ' sh-pick' : ''}" type="button" data-c="${c.id}" aria-pressed="${shopPick === c.id}">
      ${figHTML({ [c.decor]: c.id, pet: '' }, 'sh-fig')}<span class="sh-name">${c.emoji} ${c.name}</span>${tag}</button>`;
  };
  const decSections = [['aura', '✨ 빛', '내 뒤에 퍼지는 빛'], ['stand', '🟢 받침대', '내 발밑 받침대']].map(([kind, title, sub]) =>
    `<h3 class="sh-h3" id="shCat-${kind}">${title} <small>${sub} · 하나씩 쓸 수 있어요</small></h3>` + Object.keys(Game.GRADES).map(g => {
      const G = Game.GRADES[g], list = Game.DECORS.filter(c => c.decor === kind && c.grade === g);
      return `<div class="sh-sec g-${g}"><div class="sh-sh"><b>${G.ko}</b> 🪙 ${G.price} · 보스 공격 +${Math.round(Game.DECOR_BONUS[g] * 100)}%
        <span>${list.filter(c => sh.items[c.id]).length}/${list.length}</span></div>
        <div class="sh-grid">${list.map(decCard).join('')}</div></div>`;
    }).join('')).join('');
  // 고른 것에 따라 아래 버튼 하나
  let act = '';
  if (pick && pick.decor) {
    const own = !!sh.items[pick.id], on = sh[pick.decor] === pick.id, chk = Game.buyCheck(sh, state.boss.coins.total, pick.id);
    const ov = pick.decor === 'aura' ? [undefined, undefined, pick.id] : [undefined, undefined, undefined, pick.id];
    if (!can) act = `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 ${own ? '쓸' : '살'} 수 있어요</button>`;
    else if (on) act = `<button class="big-btn sh-act sh-off" data-act="decoff">빼기</button>`;
    else if (own) act = `<button class="big-btn big-go sh-act" data-act="decwear">쓰기 (보스 공격 ×${myMult(...ov)})</button>`;
    else if (!chk.ok) act = `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${pick.price})</button>`;
    else act = `<button class="big-btn big-go sh-act" data-act="buy">${pick.emoji} ${pick.name} · 🪙 ${pick.price} 코인으로 사기</button>`;
  } else if (pick && pick.pet) {
    const own = !!sh.items[pick.id], on = sh.pet === pick.id, chk = Game.buyCheck(sh, state.boss.coins.total, pick.id);
    if (!can) act = `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 ${own ? '데리고 다닐' : '살'} 수 있어요</button>`;
    else if (on) act = `<button class="big-btn sh-act sh-off" data-act="petoff">집에 두기</button>`;
    else if (own) act = `<button class="big-btn big-go sh-act" data-act="petwear">데리고 다니기 (보스 공격 ×${myMult(undefined, pick.id)})</button>`;
    else if (!chk.ok) act = `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${pick.price})</button>`;
    else act = `<button class="big-btn big-go sh-act" data-act="buy">${pick.emoji} ${pick.name} · 🪙 ${pick.price} 코인으로 사기</button>`;
  } else if (pick) {
    const own = !!sh.items[pick.id], on = sh.equip === pick.id, chk = Game.buyCheck(sh, state.boss.coins.total, pick.id);
    if (!can) act = `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 ${own ? '입을' : '살'} 수 있어요</button>`;
    else if (on) act = `<button class="big-btn sh-act sh-off" data-act="off">벗기</button>`;
    else if (own) act = `<button class="big-btn big-go sh-act" data-act="wear">입기 (보스 공격 ×${myMult(pick.id)})</button>`;
    else if (!chk.ok) act = `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${pick.price})</button>`;
    else act = `<button class="big-btn big-go sh-act" data-act="buy">${pick.emoji} ${pick.name} · 🪙 ${pick.price} 코인으로 사기</button>`;
  }
  box.innerHTML = `<div class="sh-head">
      <button class="sh-back" type="button" data-act="back">← 돌아가기</button>
      <h2 class="av-title">🛍️ 상점</h2>
      <div class="sh-coin">🪙 남은 코인 <b>${left}</b></div>
    </div>
    ${!can ? `<div class="sh-lock"><span>🔒 오늘 목표를 하면 사고 입을 수 있어요. 구경은 지금 해도 돼요.</span>${todayLevels()[0] ? '<button type="button" class="sh-lock-go" data-act="today">🔥 오늘 할 것 하러 가기</button>' : ''}</div>` : ''}
    <div class="sh-body"><div class="sh-left"><div class="sh-top">
      <div class="sh-preview">${figHTML(!pick ? {} : pick.pet ? { pet: pick.id, stage: sh.pet === pick.id && pet ? pet.stage : 1 }
        : pick.decor ? { [pick.decor]: pick.id } : { equip: pick.id }, 'sh-bigfig')}</div>
      <div class="sh-info">
        ${pick ? `<div class="sh-pname">${pick.emoji} ${pick.name}</div>
          <div class="sh-pgrade g-${pick.grade}">${Game.GRADES[pick.grade].ko} · 보스 공격 ${pct(pick)}${pick.pet ? ` (어른이 되면 +${Math.round((pick.bonus + Game.PET_ADULT_BONUS) * 100)}%)` : ''}</div>`
               : `<div class="sh-pname">코스튬·펫·빛·받침대를 골라 봐요</div>`}
        <div class="sh-now">지금: ${cur ? `${cur.emoji} ${cur.name}` : '코스튬 없음'} · ${curPet ? `${curPet.emoji} ${curPet.name}(${Game.PET_STAGE_KO[pet.stage]})` : '펫 없음'}${
          sh.aura ? ` · ${Game.decorOf(sh.aura).emoji} ${Game.decorOf(sh.aura).name}` : ''}${sh.stand ? ` · ${Game.decorOf(sh.stand).emoji} ${Game.decorOf(sh.stand).name}` : ''} <b>(보스 공격 ×${myMult()})</b></div>
        ${pet && pet.stage < 3 ? `<div class="sh-rule">🐾 ${petNext(pet)}</div>` : ''}
        <div class="sh-rule">코스튬·펫·빛·받침대를 하나씩 함께할 수 있어요. 산 것은 언제든 다시 고를 수 있어요.</div>
      </div>
    </div><div class="sh-dock"></div></div>
    <div class="sh-right">
    <div class="sh-cats"><button type="button" data-cat="shCatCos">👕 코스튬</button><button type="button" data-cat="shCatPet">🐾 펫</button><button type="button" data-cat="shCat-aura">✨ 빛</button><button type="button" data-cat="shCat-stand">🟢 받침대</button></div>
    <div id="shCatBox">${boxHTML(sh, left, can)}</div>
    <div id="shCatCos"></div>${sections}
    ${petSections}
    ${decSections}
    </div></div>
    <button class="av-later" data-act="back">돌아가기</button>
    <div class="sh-space"></div>`;
  // 사기·입기 버튼은 화면 아래에 떠 있게(카드를 아래쪽에서 골라도 보이도록). 앱 카드에 backdrop-filter 가 있어 body 에 붙인다
  dropShopBar();
  if (act || shopMsg) {
    const bar = document.createElement('div');
    bar.className = 'sh-float';
    bar.innerHTML = `<div class="sh-bar">${shopMsg ? `<div id="shopMsg" class="sh-msg">${escHTML(shopMsg)}</div>` : ''}${act}</div>`;
    // 크롬북(넓은 화면)은 왼쪽 미리보기 아래에 고정 — 미리보기와 사기 버튼이 함께 보인다
    const dock = window.innerWidth >= 1024 && box.querySelector('.sh-dock');
    if (dock) dock.innerHTML = bar.innerHTML; else document.body.appendChild(bar);
  }
  const root = [box, document.querySelector('body > .sh-float')].filter(Boolean);
  const q = sel => root.map(r => r.querySelector(sel)).find(Boolean);
  box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { shopPick = b.dataset.c; shopMsg = ''; const y = window.scrollY; renderShop(); window.scrollTo(0, y); });
  box.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { const t = $(b.dataset.cat); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  box.querySelectorAll('[data-act=back]').forEach(b => b.onclick = () => { renderLevelButtons(); only('levelSelection'); window.scrollTo(0, 0); });
  const goToday = box.querySelector('[data-act=today]');
  if (goToday) goToday.onclick = () => { dropShopBar(); selectLevel(todayLevels()[0]); };
  const run = (btn, fn) => {
    btn.disabled = true; btn.textContent = '저장 중...';
    fn().then(v => { state.shop = v; shopMsg = ''; renderShop(); })
      .catch(e => {
        console.warn('상점 저장 실패', e);
        shopMsg = e && e.shop === 'coins' ? '코인이 모자라요.' : e && e.shop === 'owned' ? '이미 가진 거예요.'
                : '저장하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요. (코인은 빠지지 않았어요)';
        // 다른 탭에서 바꿨을 수 있으니 서버 값을 다시 읽는다
        DB.getShop(state.classCode, state.studentNo, state.boss.game, true).then(v => { state.shop = v; }).catch(() => {}).then(renderShop);
      });
  };
  const g = state.boss.game, earned = state.boss.coins.total;
  const buy = q('[data-act=buy]'), wear = q('[data-act=wear]'), off = q('[data-act=off]');
  if (buy) buy.onclick = () => run(buy, () => DB.buyCostume(state.classCode, state.studentNo, g, earned, shopPick));
  if (wear) wear.onclick = () => run(wear, () => DB.wearCostume(state.classCode, state.studentNo, g, shopPick));
  const box1 = box.querySelector('[data-act=box]');
  if (box1) box1.onclick = () => run(box1, () => DB.openBox(state.classCode, state.studentNo, g, earned).then(v => {
    shopPick = v.got.id; showBoxReveal(v.got); delete v.got; return v;
  }));
  if (off) off.onclick = () => run(off, () => DB.wearCostume(state.classCode, state.studentNo, g, ''));
  const pw = q('[data-act=petwear]'), po = q('[data-act=petoff]');
  if (pw) pw.onclick = () => run(pw, () => DB.wearPet(state.classCode, state.studentNo, g, shopPick));
  const dw = q('[data-act=decwear]'), dof = q('[data-act=decoff]'), dk = (Game.decorOf(shopPick) || {}).decor;
  if (dw) dw.onclick = () => run(dw, () => DB.wearDecor(state.classCode, state.studentNo, g, dk, shopPick));
  if (dof) dof.onclick = () => run(dof, () => DB.wearDecor(state.classCode, state.studentNo, g, dk, ''));
  if (po) po.onclick = () => run(po, () => DB.wearPet(state.classCode, state.studentNo, g, ''));
}
const escHTML = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** 레벨 화면 맨 위 한 줄 — 내 캐릭터 얼굴과 바꾸기 버튼 */
function meRowHTML() {
  const can = canEditLook();
  return `<div class="me-face">${myImg('av-face')}</div>
    <div class="me-main">
      <div class="me-k">${state.nick ? `${escHTML(state.nick)} <small>· ${state.studentNo}번</small>` : `${state.studentNo}번의 캐릭터`}</div>
      <div class="me-hint">${state.look ? '눌러서 바꿀 수 있어요' : '아직 안 골랐어요'}</div>
    </div>
    <button class="me-btn" data-act="avatar" ${can ? '' : 'disabled'}>${state.look ? '바꾸기' : '고르기'}</button>
    ${shopOpen() ? `<button class="me-btn me-shop" data-act="shop">🛍️ 상점</button>` : ''}`;
}

/** 기초 시작점을 반 문서에서 다시 읽는다 — 선생님이 설정을 바꾼 뒤 학생이 반에 다시 들어오지 않아도 반영되게.
 *  (반 문서는 60초 캐시라 레벨 화면을 자주 열어도 읽기는 1분에 한 번) */
function refreshBasicStart() {
  if (!state.classCode) return Promise.resolve();
  return DB.getClass(state.classCode)
    .then(cls => { if (cls) state.basicStart = cls.basicStart || {}; })
    .catch(() => {});
}

/** 반 보스 상태 읽기 — 게임이 꺼져 있거나 읽기에 실패하면 띠를 그리지 않는다 */
function fetchBoss() {
  if (!state.classCode || !state.studentNo) { state.boss = null; return Promise.resolve(); }
  return DB.getBoss(state.classCode, state.studentNo)
    .then(b => { state.boss = b; })
    .catch(e => { console.warn('반 보스 읽기 실패', e); state.boss = null; });
}

/** 반 보스 띠 — '오늘 할 것' 카드 위에 한 줄. 학생 화면에는 반 전체 체력만 보여 준다(친구별 데미지는 교사 화면에만) */
function bossBandHTML(b) {
  const boss = b.boss, pct = Math.max(0, Math.min(100, (boss.hp / boss.max) * 100));
  return `<div class="boss-face" aria-hidden="true">${boss.icon}</div>
    <div class="boss-main">
      <div class="boss-k">우리 반 보스 · ${boss.stage}단계</div>
      <div class="boss-n">${boss.name}</div>
      <div class="boss-hp" role="img" aria-label="남은 체력 ${Game.fmt(boss.hp)} / ${boss.max}"><i style="width:${pct}%"></i></div>
      <div class="boss-num">남은 체력 <b>${Math.ceil(boss.hp)}</b> / ${boss.max}${b.mine.total > 0 ? ` · 내가 깎은 체력 ${Math.round(b.mine.total)}` : ''}</div>
      ${b.coins ? `<div class="coin-wallet" title="시작 선물 ${b.coins.gift} 포함"><span aria-hidden="true">🪙</span> 내 코인 <b>${coinLeft()}</b></div>` : ''}
    </div>`;
}

/** 최고점 읽기. 실패하면 빈 기록으로 덮지 않는다 — 화면에 있던 점수나 기기 백업을 그대로 쓴다.
 *  (예전에는 실패 = 빈 기록이라, Firestore 읽기 한도가 바닥나면 다 푼 학생도 '초기화'된 것처럼 보였다) */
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
      state.myRows = null; // 오늘 목표는 기록 전부가 있어야 셀 수 있어서, 못 읽으면 보여 주지 않는다
      if (Object.keys(state.bestScores).length) return;
      const b = bestBackup.get() || {};
      if (b.best && b.passed) {
        state.bestScores = b.best;
        state.progress = { passed: b.passed, recent: b.recent || {} };
      } else {
        // 예전 형식의 백업(레벨 최고점만) — 예전 규칙의 통과 점수로 통과 여부를 되살린다
        state.bestScores = b;
        const passed = {};
        Object.keys(b).forEach(lv => { if (L.LEVEL_CONFIGS[lv] && b[lv] >= L.unlockThreshold(lv)) passed[lv] = true; });
        state.progress = { passed, recent: {} };
      }
    });
}

function retryLoadLevels() {
  $('levelList').innerHTML = '<div class="text-center text-sm text-gray-500 py-4">다시 불러오는 중...</div>';
  DB.invalidate();
  loadLevels();
}

/** 같은 트랙(기초는 같은 줄)에서 바로 다음 레벨 (결과 화면의 '다음 레벨로' 버튼) */
function levelAfter(lv) { return L.nextInTrack(lv); }

/* ═══ 기초 트랙 시작점 ═══
 * 반 문서의 basicStart = { '번호': { sub, mul, div, g } }  (값: 'B1'~'B8' 또는 '-' = 그 줄은 통과)
 * 약수와 배수(B9·B10)는 모두가 거친다. 묶음 g(가·나·다·라)는 기록용 — 지금은 기초를 다 끝내야 다음 트랙이 보인다(2026-11-20)
 */
const myStart = () => state.basicStart[String(state.studentNo)] || null;
const isSkippedByStart = lv => L.basicSkipped(myStart(), lv);
const nextBasic = () => L.nextBasicLevel(myStart(), state.progress.passed);
/** 지금 푸는 트랙과 그 트랙에서 할 레벨 — 규칙은 levels.js currentTrack · nextInTrackFor */
const currentTrack = () => L.currentTrack(myStart(), state.progress.passed);
const nextInCurrent = t => L.nextInTrackFor(t, myStart(), state.progress.passed);
/** 오늘 할 것 — 지금 트랙의 레벨 하나('그다음' 줄 없음). 다 끝냈으면 빈 목록 */
function todayLevels() {
  const t = currentTrack();
  return t ? [nextInCurrent(t)].filter(Boolean) : [];
}

/** 오늘 목표 한 줄 (선생님 결정 2026-11-24 — 카드의 숫자를 하나로).
 *  기준은 levels.js todayGoal = 학급 관리 사이트의 '오늘 했다'. 시작 전 카드에는 점(지난 판)과 통과 기준을 두지 않는다
 *  — 지난번 끝내지 못한 판의 점과 '0개 정답'이 함께 보여 헷갈렸다. 점과 통과 기준은 푸는 화면에 그대로 있다. */
function goalHTML(next) {
  if (!state.myRows) return '';
  const g = L.todayGoal(state.myRows, myStart(), DB.dateKey(new Date()), DB.scoreOf);
  if (!g) return '';
  const lv = g.level !== next ? `<b>${L.levelName(g.level)}</b> ` : '';
  if (g.passed) return `<div class="goal goal-done">✓ 오늘 목표 달성! <b>${L.levelName(g.level)}</b> 통과</div>`;
  if (g.review.length) return `<div class="goal goal-done">✓ 오늘 목표 달성! 복습 <b>${g.review.map(L.levelName).join(', ')}</b> 통과</div>`;
  if (g.done) {
    const how = g.first ? '1판 풀었어요' : `${g.prev}개 → ${g.best}개`;
    return `<div class="goal goal-done">✓ 오늘 목표 달성! (${how})</div>
      <div class="goal-sub">${lv}${L.goalText(g.level, g.need)}이면 통과예요. 더 해 봐요!</div>`;
  }
  if (g.first) {
    return `<div class="goal">오늘 목표: ${lv}<b>${g.solved ? '1판 더 풀기' : '1판 풀기'}</b></div>
      ${g.solved ? `<div class="goal-sub">판이 일찍 끝났어요. 오늘 ${g.solved}문제 풀었어요</div>` : ''}`;
  }
  return `<div class="goal">오늘 목표: ${lv}${L.goalText(g.level, g.goal, true)}</div>
    <div class="goal-sub">지난번 ${g.prev}개${g.solved ? ` · 오늘 최고 ${g.best}개` : ''}</div>`;
}

/** 오늘 할 것 화면 — 맨 위에 다음 도전 하나를 크게, 아래에 레벨 칩. 다 끝낸 묶음은 접어 둔다.
 *  잠긴 레벨도 누르면 카드에서 무엇을 먼저 통과해야 하는지 보여 준다. 잠금 계산은 levels.js 그대로.
 *  (자유 연습 버튼은 2026-11-17 선생님 결정으로 뺐다 — 학생 화면은 '도전' 하나. 예전 free 기록은 그대로 남고 읽힌다) */
function renderLevelButtons() {
  const container = $('levelList');
  container.innerHTML = '';
  dropIslandHome();

  if (state.loadFailed) {
    const hasAny = Object.keys(state.bestScores).length > 0;
    const warn = document.createElement('div');
    warn.className = 'bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 text-sm text-amber-800 font-bold';
    warn.innerHTML = `⚠️ 기록을 불러오지 못했어요. ${hasAny ? '이 기기에 남아 있던 마지막 기록을 보여 주고 있어요.' : '잠겨 보여도 기록은 지워지지 않았어요.'}
      <button class="mt-2 w-full py-2 bg-amber-500 text-white rounded-xl font-bold hover:bg-amber-600 transition" onclick="App.retryLoadLevels()">🔄 다시 불러오기</button>`;
    container.appendChild(warn);
  }

  // 게임이 켜져 있으면 입구는 반 공동 섬(선생님 요청 2026-12-18) → 구역을 누르면 그 트랙 레벨이 징검다리로
  if (state.boss && window.Island && state.islView !== 'list') {
    const home = renderIslandHome(container);
    if (state.islView && L.TRACKS[state.islView]) renderStones(home, state.islView);   // 징검다리는 섬 위 팝업
    return;
  }

  if (state.boss) {
    if (window.Island) {
      const back = document.createElement('button');
      back.className = 'isl-back-btn'; back.type = 'button';
      back.innerHTML = '🏝️ 우리 반 섬으로';
      back.onclick = () => { state.islView = null; renderLevelButtons(); window.scrollTo(0, 0); };
      container.appendChild(back);
    }
    const me = document.createElement('div');
    me.className = 'me-row';
    me.innerHTML = meRowHTML();
    const mb = me.querySelector('[data-act=avatar]');
    if (!mb.disabled) mb.onclick = () => openAvatar(!state.look);
    const sb = me.querySelector('[data-act=shop]');
    if (sb) sb.onclick = openShop;
    container.appendChild(me);
    const band = document.createElement('div');
    band.className = 'boss-band';
    band.innerHTML = bossBandHTML(state.boss);
    container.appendChild(band);
  }

  const today = todayLevels();
  const next = today[0] || null, second = today[1] || null;
  const card = document.createElement('div');
  card.className = 'next-card';
  if (next) {
    const cfg = L.LEVEL_CONFIGS[next];
    card.innerHTML = `<span class="next-k">오늘 할 것</span>
      ${goalHTML(next)}
      <button class="next-t" data-act="card"><b>${L.levelName(next)}</b>${cfg.label}</button>
      <button class="big-btn big-go" data-act="go">🔥 도전 시작</button>
      ${second ? `<button class="next-sub" data-act="second">그다음 <b>${L.levelName(second)}</b>${L.LEVEL_CONFIGS[second].label}</button>` : ''}`;
    card.querySelector('[data-act=card]').onclick = () => selectLevel(next);
    card.querySelector('[data-act=go]').onclick = () => { state.level = next; startPractice('challenge'); };
    if (second) card.querySelector('[data-act=second]').onclick = () => selectLevel(second);
  } else {
    card.innerHTML = `<span class="next-k">오늘 할 것</span>
      <div class="next-t">모든 레벨을 통과했어요! 🎉</div>
      <div class="text-sm font-bold t-main">아래에서 다시 풀고 싶은 레벨을 골라요.</div>`;
  }
  container.appendChild(card);

  // 트랙별로, 그 안에서 묶음(그룹)별로 칩을 만든다
  const groupsOf = levels => {
    const groups = [];
    levels.forEach(lv => {
      const g = L.LEVEL_CONFIGS[lv].group;
      if (!groups.length || groups[groups.length - 1].key !== g) groups.push({ key: g, levels: [] });
      groups[groups.length - 1].levels.push(lv);
    });
    return groups;
  };
  const isDone = lv => !!state.progress.passed[lv] || isSkippedByStart(lv);
  const groupEl = g => {
    const done = g.levels.filter(isDone).length;
    const el = document.createElement('div');
    el.className = 'lv-grp';
    el.innerHTML = `<div class="lv-gh"><span>${L.GROUP_LABELS[g.key]}</span><span>${done}/${g.levels.length}</span></div><div class="lv-chips"></div>`;
    const chips = el.querySelector('.lv-chips');
    g.levels.forEach(lv => {
      const passed = !!state.progress.passed[lv];
      const skipped = !passed && isSkippedByStart(lv);
      const unlocked = L.isLevelUnlocked(lv, state.progress.passed);
      const b = document.createElement('button');
      b.className = 'lv-chip ' + (lv === next ? 'now' : passed ? 'done' : skipped ? 'skip' : unlocked ? '' : 'lock');
      b.textContent = L.levelName(lv) + (passed ? ' ✓' : skipped ? ' ⤼' : unlocked ? '' : ' 🔒');
      b.title = L.LEVEL_CONFIGS[lv].label + (skipped ? ' (시작점 앞 — 건너뛰어도 돼요)' : '');
      b.onclick = () => selectLevel(lv);
      chips.appendChild(b);
    });
    return el;
  };

  const cur = currentTrack();
  // 지금 트랙 하나 + 늘 보이는 복습 줄(f, extra — 선생님 결정 2026-12-18)
  L.TRACK_KEYS.filter(t => !cur || t === cur || L.TRACKS[t].extra).forEach(t => {
    const tr = L.TRACKS[t];
    const head = document.createElement('div');
    head.className = 'lv-track';
    head.textContent = `${tr.letter}. ${tr.label}` + (tr.open ? ' · 언제든 풀 수 있어요' : '');
    container.appendChild(head);
    const groups = groupsOf(tr.levels);
    const finished = tr.extra ? [] : groups.filter(g => g.levels.every(isDone));   // 복습은 통과해도 접지 않는다(다시 풀기 좋게)
    groups.filter(g => !finished.includes(g)).forEach(g => container.appendChild(groupEl(g)));
    if (finished.length) {
      const fold = document.createElement('details');
      fold.className = 'lv-fold';
      const first = finished[0].levels[0], lastG = finished[finished.length - 1];
      const last = lastG.levels[lastG.levels.length - 1];
      fold.innerHTML = `<summary>끝낸 레벨 ${L.levelName(first)}${last !== first ? '~' + L.levelName(last) : ''} 보기</summary><div></div>`;
      finished.forEach(g => fold.lastElementChild.appendChild(groupEl(g)));
      container.appendChild(fold);
    }
  });
}

/* ── 반 공동 섬 입구 (M1-2, 선생님 요청 2026-12-18) ──
 * 01 게임이 켜지면 첫 화면이 섬 전체 화면. 위: 내 캐릭터·코인·보스 한 줄, 아래: 오늘 할 것 바로가기(수학이 한 번에 닿게)
 * 02 구역을 누르면 그 트랙 레벨이 징검다리로 나열된다. 돌을 누르면 기존 레벨 카드 */
function islandTopHTML() {
  const b = state.boss, boss = b.boss, pct = Math.max(0, Math.min(100, (boss.hp / boss.max) * 100));
  return `<div class="ih-top">
    <button class="ih-me" type="button" data-act="avatar" aria-label="내 캐릭터">${myImg('av-face')}</button>
    <div class="ih-who"><b>${state.nick ? escHTML(state.nick) : state.studentNo + '번'}</b>${b.coins ? `<span class="ih-coin">🪙 ${coinLeft()}</span>` : ''}</div>
    <div class="ih-boss" role="img" aria-label="우리 반 보스 ${boss.name} 남은 체력 ${Math.ceil(boss.hp)} / ${boss.max}">
      <span class="ih-bicon" aria-hidden="true">${boss.icon}</span>
      <div class="ih-bmain"><div class="ih-bname">${boss.name}</div>
        <div class="ih-bline"><div class="boss-hp"><i style="width:${pct}%"></i></div><b class="ih-heart">❤️ ${Math.ceil(boss.hp)}</b></div></div>
    </div>
  </div>`;
}
/** 섬 위에 서 있는 반 보스(게임 느낌 B, 선생님 선택 2026-12-21) — 그림이 생기면 그림, 아니면 기호 */
function islBoss() {
  const boss = state.boss && state.boss.boss;
  if (!boss) return null;
  return { icon: boss.icon, name: boss.name, hp: Math.ceil(boss.hp), pct: Math.max(0, Math.min(100, (boss.hp / boss.max) * 100)), art: Game.bossArt(boss.stage, false) };
}
function todayGoHTML() {
  const next = todayLevels()[0] || null;
  if (!next) return `<div class="ih-go done">모든 레벨을 통과했어요! 🎉 구역을 눌러 다시 풀 수 있어요</div>`;
  return `<button class="ih-go" type="button" data-act="today"><span class="ih-go-k">🔥 오늘 할 것</span>
    <b>${L.levelName(next)}</b> <span class="ih-go-l">${L.LEVEL_CONFIGS[next].label}</span></button>`;
}
function bindIslandCommon(root) {
  // 캐릭터 바꾸기는 예전 화면과 같은 규칙 — 처음 고르기는 언제든, 바꾸기는 오늘 목표를 달성한 뒤
  const av = root.querySelector('[data-act=avatar]');
  if (av) av.onclick = () => {
    if (!state.look || canEditLook()) { openAvatar(!state.look); return; }
    let tip = root.querySelector('.ih-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'ih-tip'; av.parentElement.appendChild(tip); }
    tip.textContent = '오늘 목표를 달성하면 캐릭터를 바꿀 수 있어요';
    clearTimeout(tip._t); tip._t = setTimeout(() => tip.remove(), 2500);
  };
  const sh = root.querySelector('[data-act=shop]');
  if (sh) { sh.onclick = openShop; sh.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openShop(); } }; }
  const go = root.querySelector('[data-act=today]');
  if (go) go.onclick = () => { const next = todayLevels()[0]; if (next) selectLevel(next); };
}
let islResize = null;
/** 섬 바탕 — 게임이 켜진 학생은 레벨 카드·문제 풀이·결과·보상 화면이 섬 위에 뜬 팝업처럼 보인다(선생님 요청 2026-12-20).
 *  섬 그림을 body 맨 뒤에 깔고 앱 카드를 그 위에 띄운다. 게임이 꺼져 있으면 예전 그대로(밝은 바탕) */
function islBackdrop(on) {
  on = !!(on && state.studentNo && state.boss && window.Island);
  document.body.classList.toggle('on-isl', on);
  let bd = document.querySelector('body > .isl-backdrop');
  if (!on) { if (bd) bd.remove(); return; }
  if (bd) return;
  bd = document.createElement('div');
  bd.className = 'isl-backdrop'; bd.setAttribute('aria-hidden', 'true');
  bd.style.setProperty('--isl-bg', `url("${new URL(Island.BG.src, location.href).href}")`);
  document.body.prepend(bd);
}
/** 섬 입구 치우기 — 앱 카드(.app-shell)에 backdrop-filter 가 있어 그 안의 position:fixed 는 화면을 채우지 못하므로 body 에 붙인다 */
function dropIslandHome() {
  document.querySelectorAll('body > .isl-home').forEach(e => e.remove());
  if (islResize) { window.removeEventListener('resize', islResize); islResize = null; }
}
function renderIslandHome(container) {
  const killed = state.boss.boss.killed, mine = currentTrack();
  // 통과한 레벨이 있는 트랙 — 그 구역과 앞 구역은 섬에서 열림
  const passed = state.progress.passed;
  const started = Island.ZONES.map(z => z.track).filter(t => L.TRACKS[t].levels.some(lv => passed[lv]));
  // 기초(1구역)가 남아 있어도 2·3구역을 다 통과했으면 다음 구역(4)은 '지금 단계'라 열림(선생님 요청 2026-12-21:
  //   이미 d 단계면 a·b·c 는 열려 있어야 한다). 기초 말고 아직 다 못 건넌 첫 구역까지 연다
  const front = L.TRACK_KEYS.find(t => !L.TRACKS[t].open && L.TRACKS[t].levels.some(lv => !passed[lv]));
  //   단, 2구역은 원래대로 1구역(기초)을 끝내야 열린다 — front 앞 구역이 기초가 아닐 때(=2구역 이상을 다 건넜을 때)만
  if (front && Island.ZONES.findIndex(z => z.track === front) >= 2 && started.indexOf(front) === -1) started.push(front);
  const home = document.createElement('div');
  home.className = 'isl-home';
  home.style.setProperty("--isl-bg", `url("${new URL(Island.BG.src, location.href).href}")`);   // 변수의 url 은 css 파일 기준으로 풀리므로 절대 주소로
  home.innerHTML = `${islandTopHTML()}
    <div class="ih-map">${Island.mapHTML(killed, { meTrack: mine, started, meImg: figHTML({}, 'isl-fig'), tap: true, shop: shopOpen(), boss: islBoss() })}</div>
    <div class="ih-bottom"><div class="ih-sum">🏝️ ${Island.reachSummary(mine, started)}</div>${todayGoHTML()}
      <div class="ih-links"><button type="button" onclick="App.backToStudents()">🔢 다른 번호</button></div></div>`;
  document.body.appendChild(home);
  bindIslandCommon(home);
  // 아직 안 열린 구역(내 진도 기준) — 누르면 '앞 구역이 끝나면 열려요' 말풍선만
  home.querySelectorAll('.isl-zone[data-lock]').forEach(z => {
    const tell = () => {
      home.querySelectorAll('.isl-lock-tip').forEach(t => t.remove());
      const tip = document.createElement('span'); tip.className = 'isl-lock-tip'; tip.textContent = '🔒 ' + z.dataset.lock;
      z.appendChild(tip); setTimeout(() => tip.remove(), 2500);
    };
    z.onclick = tell;
    z.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tell(); } };
  });
  home.querySelectorAll('.isl-zone[data-track]').forEach(z => {
    const enter = () => { state.islView = z.dataset.track; renderStones(home, z.dataset.track); };
    z.onclick = enter;
    z.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); } };
  });
  // 지도는 3:2 그대로, 남은 칸 안에 꽉 차게(가로·세로 중 먼저 닿는 쪽에 맞춘다)
  // 가로 화면(크롬북, 선생님 요청 2026-12-18)은 섬 그림이 화면을 꽉 채우고 위·아래 띠가 그 위에 뜬다.
  //   3:2 비율은 그대로 두고 화면을 덮을 만큼 키운 뒤 아래에 붙인다(잘리는 쪽은 하늘 위쪽) → 구역 자리(%)가 어긋나지 않는다
  const fit = () => {
    const box = home.querySelector('.ih-map'), map = box && box.querySelector('.isl-map');
    if (!map || !box.isConnected) return;
    const W = window.innerWidth, H = window.innerHeight, wide = W / H >= 1.2;
    home.classList.toggle('wide', wide);
    if (wide) {
      const w = Math.ceil(Math.max(W, H * 1.5));
      map.style.width = w + 'px'; map.style.left = Math.floor((W - w) / 2) + 'px';
      return;
    }
    map.style.left = '';
    const w = Math.min(box.clientWidth, box.clientHeight * 1.5);
    map.style.width = Math.max(200, Math.floor(w)) + 'px';
  };
  islResize = fit;
  window.addEventListener('resize', fit);
  requestAnimationFrame(fit);
  return home;
}
/** 징검다리 — 오른쪽으로 나열하고 지금 레벨과 앞뒤 2개씩(5개)만 보인다(선생님 요청 2026-12-18).
 *  ◀ ▶(또는 키보드 ← →, 밀기)로 한 칸씩 옮긴다. 레벨 카드에서 돌아오면 보던 자리 그대로 */
/* ── 구불길 징검다리 — 구역의 레벨이 모두 한 길 위 받침대로 놓임 (보드게임 지도처럼) ── */
/** 길 모양: 넓은 판은 가로로 굽이치고(1~3줄), 좁은 판(폰)은 세로로 굽이친다. → { d, pts:[{x,y}] } */
function roadLanes(n, wide) { return wide ? (n <= 6 ? 1 : n <= 12 ? 2 : 3) : (n <= 4 ? 1 : n <= 10 ? 2 : n <= 16 ? 3 : 4); }
function roadLayout(n, W, H, wide) {
  const lanes = roadLanes(n, wide);
  // 가로 기준(A=길이 방향, B=줄 방향)으로 만든 뒤 좁은 판이면 x·y를 바꾼다
  const A = wide ? W : H, B = wide ? H : W;
  const endPad = lanes === 1 ? 70 : Math.min(130, A * .14), turn = endPad * .75;
  const sidePad = lanes === 1 ? B / 2 : Math.min(wide ? 88 : 60, B * (wide ? .26 : .16));
  const gap = lanes === 1 ? 0 : (B - 2 * sidePad) / (lanes - 1);
  const segs = [];   // [kind, ...pts] 가로 기준 좌표
  const P = (a, b) => wide ? `${a.toFixed(1)} ${b.toFixed(1)}` : `${b.toFixed(1)} ${a.toFixed(1)}`;
  let d = '';
  for (let r = 0; r < lanes; r++) {
    const y = lanes === 1 ? B / 2 : sidePad + r * gap, fwd = r % 2 === 0;
    const a0 = fwd ? endPad : A - endPad, a1 = fwd ? A - endPad : endPad;
    const ext = wide ? 40 : 18;
    if (r === 0) d += `M${P(a0 - (fwd ? ext : -ext), y)} L${P(a0, y)}`;
    if (lanes === 1) {
      const k = Math.max(2, Math.round((A - 2 * endPad) / 220)), amp = Math.min(60, B * .22);
      for (let i = 0; i < k; i++) {
        const p = a0 + (a1 - a0) * i / k, q = a0 + (a1 - a0) * (i + 1) / k, w = (i % 2 ? 1 : -1) * amp;
        d += ` C${P(p + (q - p) * .35, y + w)} ${P(p + (q - p) * .65, y + w)} ${P(q, y)}`;
      }
    } else {
      const w = Math.min(22, gap * .12);
      d += ` C${P(a0 + (a1 - a0) * .3, y - w)} ${P(a0 + (a1 - a0) * .7, y + w)} ${P(a1, y)}`;
    }
    if (r < lanes - 1) { const t = fwd ? turn : -turn; d += ` C${P(a1 + t, y)} ${P(a1 + t, y + gap)} ${P(a1, y + gap)}`; }
    else d += ` L${P(a1 + (fwd ? ext : -ext), y)}`;
  }
  return { d, wide };
}

function renderStones(home, track) {
  const tr = L.TRACKS[track], zone = Island.zoneOf(track), next = todayLevels()[0] || null;
  const passed = state.progress.passed, lvs = tr.levels;
  const hereIdx = lvs.findIndex(lv => !passed[lv] && !isSkippedByStart(lv) && L.isLevelUnlocked(lv, passed));
  const here = hereIdx === -1 ? null : lvs[hereIdx];
  const doneN = lvs.filter(lv => passed[lv] || isSkippedByStart(lv)).length;
  home.querySelectorAll('.stone-pop').forEach(e => e.remove());
  const pop = document.createElement('div');
  pop.className = 'stone-pop';
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true');
  const page = document.createElement('div');
  page.className = 'stone-page road-page';
  pop.appendChild(page);
  const goal = here && next && L.trackOf(next) === track ? goalHTML(next) : '';
  // 풀 수 있는 레벨이 없을 때: 다 건넜는지, 아니면 앞 구역을 먼저 통과해야 하는지(c1 은 b23 통과 뒤 열림) 구분한다
  //   예전에는 둘 다 '다 건넜어요!'라고 떠서 c 구역이 고장 난 것처럼 보였다(2026-12-18)
  const lockedHTML = () => {
    const first = lvs.find(lv => !passed[lv] && !isSkippedByStart(lv));
    const prev = first && L.getPrevLevelInfo(first, state.progress);
    if (!first || !prev) return `<div class="road-name"><b>🏁 다 건넜어요!</b> 받침대를 누르면 다시 풀 수 있어요</div>`;
    return `<div class="road-name"><b>🔒 아직 잠겨 있어요</b> ${L.levelName(prev.level)}까지 통과하면 ${L.levelName(first)}부터 열려요</div>
      <button type="button" class="stone-start" data-act="gotoprev" data-lv="${prev.level}">👉 ${L.levelName(prev.level)} 보러 가기</button>`;
  };
  page.innerHTML = `
    <div class="stone-head">
      <div class="stone-title">${zone ? `<img src="${Island.SRC[zone.id]}" alt="" draggable="false">` : ''}
        <div><b>${zone ? zone.no + ' ' + zone.name : tr.label}</b><span>${lvs.length}개 중 ${doneN}개 건넜어요${doneN ? ' ★' : ''}</span></div></div>
      <button type="button" class="stone-x" data-act="island" aria-label="섬으로 돌아가기">✕</button></div>
    <div class="road-board" aria-label="${zone ? zone.name : tr.label} 레벨 길"></div>
    <div class="road-info">${here
      ? `<div class="road-name"><b>${L.levelName(here)}</b> ${escHTML(L.LEVEL_CONFIGS[here].label)}${goal ? `<div class="road-goal">${goal}</div>` : ''}</div>
         <button type="button" class="stone-start" data-act="start">🔥 시작</button>`
      : lockedHTML()}</div>`;
  home.appendChild(pop);
  const board = page.querySelector('.road-board');
  const close = () => { state.islView = null; pop.remove(); document.removeEventListener('keydown', onEsc); window.removeEventListener('resize', draw); };
  const onEsc = e => { if (!pop.isConnected) { document.removeEventListener('keydown', onEsc); return; } if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onEsc);
  page.querySelector('[data-act=island]').onclick = close;
  const st = page.querySelector('[data-act=start]');
  if (st) st.onclick = () => selectLevel(here);
  const gp = page.querySelector('[data-act=gotoprev]');
  if (gp) gp.onclick = () => { const t = L.trackOf(gp.dataset.lv); if (t && t !== track) { pop.remove(); state.islView = t; renderStones(home, t); } else selectLevel(gp.dataset.lv); };
  pop.onclick = e => { if (e.target === pop) close(); };   // 바깥(섬)을 누르면 닫힘

  function draw() {
    if (!pop.isConnected) { window.removeEventListener('resize', draw); return; }
    const wide = board.clientWidth >= 520;   // 폰처럼 좁으면 세로로 굽이치는 길
    board.className = `road-board lanes-${roadLanes(lvs.length, wide)}${wide ? '' : ' tall'}`;
    const W = board.clientWidth, H = board.clientHeight;
    if (!W || !H) return;
    const { d } = roadLayout(lvs.length, W, H, wide);
    const ns = 'http://www.w3.org/2000/svg';
    board.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
      <path d="${d}" class="road-edge"/><path d="${d}" class="road-top"/><path d="${d}" class="road-mid"/></svg>`;
    const mid = board.querySelector('.road-mid'), len = mid.getTotalLength(), ext = wide ? 40 : 18, s0 = ext + 30, s1 = len - ext - 30;
    let html = '';
    lvs.forEach((lv, i) => {
      const t = lvs.length === 1 ? .5 : i / (lvs.length - 1), pt = mid.getPointAtLength(s0 + (s1 - s0) * t);
      const done = !!passed[lv], skipped = !done && isSkippedByStart(lv), open = L.isLevelUnlocked(lv, passed);
      const cls = lv === here ? 'now' : done ? 'done' : skipped ? 'skip' : open ? 'open' : 'lock';
      const g = L.LEVEL_CONFIGS[lv].group, newGroup = i > 0 && L.LEVEL_CONFIGS[lvs[i - 1]].group !== g || (i === 0 && lvs.some(x => L.LEVEL_CONFIGS[x].group !== g));
      html += `<div class="ped ${cls}" style="left:${pt.x.toFixed(1)}px;top:${pt.y.toFixed(1)}px">
        ${newGroup ? `<span class="ped-sign">${L.GROUP_LABELS[g] || ''}</span>` : ''}
        ${lv === here ? `<span class="stone-me">${myImg('av-face')}</span>` : ''}
        <button type="button" class="ped-cap" data-lv="${lv}" title="${escHTML(L.LEVEL_CONFIGS[lv].label)}">
          <span class="ped-n">${L.levelName(lv)}</span><i>${done ? '★' : skipped ? '⤼' : open ? '' : '🔒'}</i></button></div>`;
    });
    const e = mid.getPointAtLength(len);
    html += `<div class="ped-flag" style="left:${e.x.toFixed(1)}px;top:${e.y.toFixed(1)}px">🏁</div>`;
    board.insertAdjacentHTML('beforeend', html);
    board.querySelectorAll('.ped-cap').forEach(b => { b.onclick = () => selectLevel(b.dataset.lv); });
  }
  window.addEventListener('resize', draw);
  draw();
}

/** 레벨 카드 — 이름 · 짧은 설명 · 푼 예시 하나 · 최근 문제 점 · 도전 버튼 */
function selectLevel(lv) {
  state.level = lv;
  const cfg = L.LEVEL_CONFIGS[lv];
  $('modeLevel').textContent = L.levelName(lv);
  $('modeTitle').textContent = cfg.label;
  $('modeDesc').textContent = cfg.desc;
  $('modeExample').innerHTML = exampleHTML(lv, cfg);

  const unlocked = L.isLevelUnlocked(lv, state.progress.passed);
  const passed = !!state.progress.passed[lv];
  $('modeWindow').innerHTML = unlocked ? Session.windowHTML(lv, state.progress.recent[lv] || [], passed) : '';
  const btn = $('challengeBtn');
  if (unlocked) {
    btn.disabled = false;
    btn.onclick = () => startPractice('challenge');
    btn.className = 'big-btn big-go';
    btn.innerHTML = `🔥 도전 (${cfg.chalQ}문제)`;
  } else {
    const prev = L.getPrevLevelInfo(lv, state.progress);
    btn.disabled = true;
    btn.onclick = null;
    btn.className = 'big-btn big-lock';
    btn.innerHTML = `🔒 ${L.levelName(prev.level)} 먼저 통과해요<small>${L.levelName(prev.level)} 도전 최근 ${prev.size}문제 중 ${prev.need}개 · 지금 ${prev.correct}개</small>`;
  }
  only('modeSelection');
}

/** 4지선다 레벨은 문제 하나를 만들어 정답과 함께 보여 준다 (설명을 덜 읽어도 할 일이 보이게). 과정형은 생략 */
function exampleHTML(lv, cfg) {
  if (cfg.engine === 'num') {
    try {
      const q = Gen.generateNumProblem(lv);
      const ans = q.fields.map(f => (f.label ? f.label + ' ' : '') + (f.list ? f.ans.join(', ') : f.ans) + (f.unit ? ' ' + f.unit : '')).join(' · ');
      return `<div class="ex-box"><span class="ex-lbl">예시</span><div class="quiz-q num-q">${q.display}</div>
        <div class="ex-ans">정답 ➜ ${ans}</div></div>`;
    } catch (e) { return ''; }
  }
  if (cfg.engine !== 'choice') return '';
  try {
    const q = Gen.generateChoiceSet(lv, 1)[0];
    const ans = q.choices.find(c => c.correct);
    if (!ans) return '';
    return `<div class="ex-box"><span class="ex-lbl">예시</span><div class="quiz-q">${q.display}</div>
      <div class="ex-ans">정답 ➜ ${ans.html}</div></div>`;
  } catch (e) { return ''; }
}

function startPractice(mode) {
  const cfg = L.LEVEL_CONFIGS[state.level];
  only('practiceArea');
  const back = after => backToLevels(after);
  if (cfg.engine === 'choice')   Quiz.init(state.level, mode, cfg, back);
  else if (cfg.engine === 'num') NumInput.init(state.level, mode, cfg, back);
  else                           StepFrac.init(state.level, mode, cfg, back);
}

/** 연습이 끝나고 돌아올 때. after = 'again'(한 번 더) | 'next'(다음 레벨 카드) | 없음(목록) */
function backToLevels(after) {
  // 방금 저장한 기록은 db.js 가 캐시에 덧붙여 두므로 캐시를 비우지 않는다 (비우면 기록을 전부 다시 읽음)
  const lv = state.level;
  Promise.all([fetchBestScores().then(fetchBoss), refreshBasicStart()]).then(() => {
    renderLevelButtons();
    if (after === 'again' && lv) { state.level = lv; startPractice('challenge'); }
    else if (after === 'next' && levelAfter(lv)) selectLevel(levelAfter(lv));
    else only('levelSelection');
  });
}

/** 순위 표 렌더 (교사 화면에서도 재사용) — 점수는 레벨별 최고점의 합계, 레벨은 도달한 최고 레벨 */
function renderRankingTable(tbodyId, list, emptyMsg) {
  const tb = $(tbodyId);
  tb.innerHTML = '';
  if (!list.length) { tb.innerHTML = `<tr><td colspan="4" class="px-4 py-4 text-center text-gray-500">${emptyMsg}</td></tr>`; return; }
  list.forEach(it => {
    const medal = { '1등':'🥇', '2등':'🥈', '3등':'🥉' }[it.rank] || it.rank;
    const tr = document.createElement('tr');
    tr.className = 'border-b hover:bg-yellow-50';
    tr.innerHTML = `<td class="px-4 py-3 text-center font-bold text-gray-700">${medal}</td>
      <td class="px-4 py-3 font-medium text-gray-900">${it.name}</td>
      <td class="px-4 py-3 text-center"><span class="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">${L.levelName(it.level)}</span></td>
      <td class="px-4 py-3 text-right font-bold text-orange-600">${it.score}<div class="text-xs font-normal text-gray-400">${it.levels}개 레벨</div></td>`;
    tb.appendChild(tr);
  });
}

return {
  boot,
  checkUpdate: force => Update.check(force),   // 테스트 전용
  get classCode() { return state.classCode; },
  get className() { return state.className; },
  get studentNo() { return state.studentNo; },
  get studentName() { return state.studentName; },
  /** 이번 판 보스 공격 배수(입은 코스튬 + 펫) — 게임이 꺼져 있거나 안 입었으면 1 */
  get mult() { return state.boss && state.shop ? myMult() : 1; },
  /** 쓴 코인 — 결과 화면의 '내 코인'을 남은 코인으로 보여 주려고 */
  get coinSpent() { return state.shop ? state.shop.spent : 0; },
  /** 게임(반 보스)이 켜져 있는지 — 결과 화면 문구용 */
  get gameOn() { return !!state.boss; },
  /** 문제 화면 진행 막대 위를 걸어가는 내 얼굴(게임 켜짐·캐릭터 있음일 때만, 2026-12-21 A안) */
  myFace() { return state.boss && state.look ? myImg('av-face') : ''; },
  /** 결과 화면 '다시 도전!' 옆 내 캐릭터 몸 전체(게임 켜짐·캐릭터 있음일 때만) */
  myFig() { return state.boss && state.look ? myImg('') : ''; },
  /** 방금 저장한 판(row)으로 오늘 목표를 막 달성했는지. 기록을 못 읽었으면 false */
  goalJustDone(row) {
    if (!state.myRows || !row) return false;
    const today = DB.dateKey(new Date()), start = myStart();
    const before = state.myRows.filter(r => r && r.ts !== row.ts);
    const g0 = L.todayGoal(before, start, today, DB.scoreOf);
    const g1 = L.todayGoal(before.concat([Object.assign({ dateKey: DB.dateKey(new Date(row.ts)) }, row)]), start, today, DB.scoreOf);
    return !!(g0 && g1 && !g0.done && g1.done);
  },
  recentOf(lv) { return state.progress.recent[lv] || []; },
  isPassed(lv) { return !!state.progress.passed[lv]; },
  only, showClassEntry, submitClassCode, leaveClass,
  goToPin, submitStudentPin, backToStudents,
  selectLevel, startPractice, backToLevels, retryLoadLevels, levelAfter,
  renderRankingTable
};
})();

document.addEventListener('DOMContentLoaded', App.boot);
