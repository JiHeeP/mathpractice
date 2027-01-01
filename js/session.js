/* session.js — 연습/도전/배틀 세션 진행 상태머신 (타이머 · 채점 흐름 · 최근 창 · 기록 저장 · 뒤로가기 가드)
 * 결과 화면 및 보스/코인 피드백 UI는 result-ui.js, 모드별 차이는 MODES 어댑터로 분리한다.
 */
(() => {
const S = {
  level: null, mode: null, cfg: null, engine: null,
  solved: 0, correct: 0, incorrect: 0,
  total: 0, timeLimit: 0, startAt: 0, timer: null, overtime: false,
  saved: false, onExit: null,
  seq: '',            // 이번 도전에서 푼 문제의 정오 ('1101…')
  recent: [],         // 이 레벨에서 가장 최근에 푼 문제들의 정오 (이전 도전 포함)
  wasPassed: false,   // 시작할 때 이미 통과한 레벨인가
  justPassed: false,  // 이번 도전 중에 통과했는가
  passedEarly: false, // 통과 기준을 채워 20문제 전에 판을 끝냈는가
  failedOut: false,   // 기초 레벨에서 틀린 개수가 한도를 넘어 판이 끝났는가
  runRule: false,     // 기초 레벨: 앞 판과 이어 붙이지 않고 이 판 안에서만 판정
  hints: 0,           // 이 판에서 쓴 힌트 수(복습 레벨)
  fixes: 0,           // '다시 해 보기'(오답 뒤 비슷한 문제)에서 맞힌 수
  pauseAt: 0,         // '다시 해 보기' 동안 시계를 멈춘 시각(0 = 안 멈춤)
  streak: 0,          // 연속 정답 수 — 콤보 배지(fx.js)용
  wrongs: [],         // 이 판에서 틀린 문제 { q, mine, ans }
  battle: null
};

const pct = (a, b) => Utils.pct(a, b);
const mmss = sec => Utils.mmss(sec);
const isChallenge = () => S.mode === 'challenge';
const isBattle = () => S.mode === 'battle';
const elapsed = () => Math.floor(((S.pauseAt || Date.now()) - S.startAt) / 1000);
const fxAnchor = () => {
  const pa = document.getElementById('practiceArea');
  return pa && (pa.querySelector('.qc-right') || pa.querySelector('#numFb, #quizFb, [id$=Fb]'));
};

/* ═══ 모드 어댑터 (challenge / battle / free) ═══ */
const MODES = {
  challenge: {
    init(cfg) { S.total = cfg.chalQ; S.timeLimit = cfg.chalTime; },
    header(x, snd) {
      const face = typeof App !== 'undefined' && App.myFace ? App.myFace() : '', p0 = pct(S.solved, S.total);
      const lv = window.Levels && S.level ? Levels.levelName(S.level) : '';
      return `<div class="sx-hud"><div class="sx-top">${lv ? `<span class="sx-lv">${lv}</span>` : ''}<span class="sx-num" id="sessSolved">${S.solved} / ${S.total}</span>
          <div class="sx-walk${face ? ' has-face' : ''}"><div class="sx-bar"><b id="sessProg" style="width:${p0}%"></b></div>
            ${face ? `<span class="sx-face" id="sessFace" style="left:${p0}%">${face}</span>` : ''}<span class="sx-flag" aria-hidden="true">🏁</span></div>${snd}${x}</div>
        <div class="sx-clock" id="sessClock">⏱<div class="sx-bar"><b id="sessClockBar" style="width:100%"></b></div><span id="sessTimer">--</span></div>
        <div id="sessWindow" class="mb-3">${windowHTML(S.level, S.recent, S.wasPassed || S.justPassed)}</div></div>`;
    },
    startTimer() {
      const paint = () => {
        const el = document.getElementById('sessTimer');
        if (!el) return;
        const clock = document.getElementById('sessClock'), bar = document.getElementById('sessClockBar');
        const left = S.timeLimit - elapsed();
        if (left >= 0) {
          el.textContent = mmss(left);
          if (bar) bar.style.width = pct(left, S.timeLimit) + '%';
          if (clock) clock.classList.remove('over');
        } else {
          S.overtime = true;
          el.textContent = '+' + mmss(-left);
          if (bar) bar.style.width = '100%';
          if (clock) clock.classList.add('over');
        }
      };
      paint();
      S.timer = setInterval(paint, 1000);
    },
    onProblemDone(ok) {
      S.streak = ok ? S.streak + 1 : 0;
      if (window.Fx) {
        if (ok) Fx.correct(fxAnchor(), S.streak, typeof App !== 'undefined' && !!App.gameOn);
        Fx.combo(S.streak);
      }
      S.seq += ok ? '1' : '0';
      S.recent.push(ok ? 1 : 0);
      const size = Levels.passWindow(S.level).size;
      if (S.recent.length > size) S.recent.shift();
      if (!S.wasPassed && !S.justPassed && Levels.windowPassed(S.level, S.recent)) S.justPassed = true;
      updateWindow();
      updateSolved();
      if (S.justPassed && !S.wasPassed && S.solved < S.total && !(S.cfg && S.cfg.fullRun)) S.passedEarly = true;
      if (S.runRule && !S.justPassed && S.incorrect >= Levels.failAt(S.level)) S.failedOut = true;
      const done = S.solved >= S.total || S.passedEarly || S.failedOut;
      if (!done && !S.saved) DB.saveDraft(App.classCode, buildPayload());
      return done;
    },
    waitNext: standardWait,
    finishHTML: () => ResultUI.finishHTML(S, elapsed()),
    saveResult: persistAndShowResult,
    onExit() { DB.clearDraft(); }
  },

  battle: {
    init() {
      S.total = 0;
      S.timeLimit = window.BattleUI ? BattleUI.secondsLeft() : 0;
      S.saved = true;
      S.battle = { score: 0, correct: 0, wrong: 0, streak: 0 };
    },
    header(x) {
      return `<div class="sx-hud sx-hud-bt"><div class="sx-top bt-top"><span class="bt-tag">⚔️ 반 배틀</span><span class="bt-score">⭐ <b id="btScore">0</b>점</span>
          <span id="btCombo" class="bt-combo"></span><span class="flex-1"></span>${x}</div>
        <div class="sx-clock" id="sessClock">⏱<div class="sx-bar"><b id="sessClockBar" style="width:100%"></b></div><span id="sessTimer">--</span></div></div>`;
    },
    startTimer() {
      const paintB = () => {
        const left = Math.max(0, S.timeLimit - elapsed());
        const el = document.getElementById('sessTimer'), bar = document.getElementById('sessClockBar');
        if (el) el.textContent = mmss(left);
        if (bar) bar.style.width = pct(left, S.timeLimit) + '%';
        if (left <= 0) { stopTimer(); if (window.BattleUI) BattleUI.timeUp(); }
      };
      paintB();
      S.timer = setInterval(paintB, 500);
    },
    onProblemDone(ok) {
      S.battle = Battle.answer(S.battle, ok);
      const sc = document.getElementById('btScore'), cb = document.getElementById('btCombo');
      if (sc) sc.textContent = S.battle.score;
      if (cb) cb.textContent = S.battle.bonus ? `🔥 ${S.battle.streak}연속 +${Battle.COMBO_BONUS}` : S.battle.streak >= 2 ? `🔥 ${S.battle.streak}연속` : '';
      if (window.BattleUI) BattleUI.onAnswer(S.battle);
      if (ok && window.Fx) Fx.correct(fxAnchor(), S.battle.streak, false);
      return S.timeLimit - elapsed() <= 0;
    },
    waitNext: battleWait,
    finishHTML: () => (window.BattleUI ? BattleUI.endHTML() : ''),
    saveResult() { if (window.BattleUI) BattleUI.timeUp(); },
    onExit() { if (window.BattleUI) BattleUI.leave(); }
  },

  free: {
    init() { S.total = 0; S.timeLimit = 0; },
    header(x, snd) {
      const lv = window.Levels && S.level ? Levels.levelName(S.level) : '';
      return `<div class="sx-hud"><div class="sx-top">${lv ? `<span class="sx-lv">${lv}</span>` : ''}<span class="sx-num" id="sessSolved">${S.solved}문제</span>
        <span class="sx-free">🌱 연습 · 점수 없음</span><span class="flex-1"></span>${snd}${x}</div></div>`;
    },
    startTimer() {},
    onProblemDone(ok) {
      S.streak = ok ? S.streak + 1 : 0;
      if (window.Fx) {
        if (ok) Fx.correct(fxAnchor(), S.streak, typeof App !== 'undefined' && !!App.gameOn);
        Fx.combo(S.streak);
      }
      updateSolved();
      if (!S.saved) DB.saveDraft(App.classCode, buildPayload());
      return false;
    },
    waitNext: standardWait,
    finishHTML: () => ResultUI.finishHTML(S, elapsed()),
    saveResult: persistAndShowResult,
    onExit() { DB.clearDraft(); }
  }
};
const adapter = () => MODES[S.mode] || MODES.free;

/* ═══ 세션 시작 · 공통 셸 ═══ */
function start(level, mode, cfg, engine, onExit) {
  S.level = level; S.mode = mode; S.cfg = cfg; S.engine = engine; S.onExit = onExit;
  S.solved = 0; S.correct = 0; S.incorrect = 0; S.overtime = false; S.saved = false;
  S.seq = ''; S.streak = 0; S.hints = 0; S.fixes = 0; S.pauseAt = 0; S.wrongs = [];
  S.justPassed = false; S.passedEarly = false; S.failedOut = false; S.battle = null;
  S.runRule = Levels.isRunRule(level);
  S.recent = mode === 'challenge' && !S.runRule ? App.recentOf(level).slice() : [];
  S.wasPassed = App.isPassed(level);
  guardNavigation();
  S.startAt = Date.now();
  adapter().init(cfg);
}

/** 4지선다·숫자입력 공통 문제 화면 껍데기 마운트 */
function mountShell(cfg, bodyId) {
  const area = document.getElementById('practiceArea');
  area.classList.remove('hidden');
  area.innerHTML = `${headerHTML()}${Scratch.wrap(cfg, `
    <div class="prac-card bg-white rounded-2xl shadow-lg border border-gray-100 p-5">
      <div class="prac-label text-center text-xs text-gray-400 font-black mb-4 tracking-widest">${cfg.label}</div>
      <div id="${bodyId}" class="prac-body"></div>
    </div>`)}`;
  Scratch.mount();
}

/* ── 오답 뒤 '다시 해 보기' ── */
function canFix(done) { return !done && !isBattle() && !(S.cfg && (S.cfg.fullRun || S.cfg.hints)); }
function pauseClock() { if (isChallenge() && !S.pauseAt) S.pauseAt = Date.now(); }
function resumeClock() { if (S.pauseAt) { S.startAt += Date.now() - S.pauseAt; S.pauseAt = 0; } }
function fixDone(ok) { if (ok) S.fixes++; }
function noteWrong(q, mine, ans) { if (isChallenge() && S.wrongs.length < 30) S.wrongs.push({ q, mine, ans }); }
const FIX_TAG = '<div class="fix-tag">✏️ 다시 해 보기 · 점수에 안 들어가요</div>';

/* ═══ 상단 바 · 최근 창 · 타이머 ═══ */
function headerHTML() {
  const x = '<button class="sx-x" onclick="Session.exit()" title="그만하기" aria-label="그만하기">✕</button>';
  const snd = window.Fx ? Fx.soundBtnHTML() : '';
  return adapter().header(x, snd);
}

function windowHTML(level, recent, passed) {
  const w = Levels.passWindow(level);
  const list = (recent || []).slice(-w.size);
  let dots = '';
  for (let i = 0; i < w.size; i++) {
    const v = list[i];
    dots += `<span class="pw-dot ${v === undefined ? '' : v ? 'pw-ok' : 'pw-no'}"></span>`;
  }
  const n = Levels.windowCorrect(list);
  const text = passed
    ? '✅ 통과한 레벨이에요'
    : Levels.isRunRule(level)
      ? `한 판 ${w.size}문제 중 <b>${n}개</b> 정답 · ${w.need}개면 통과 · ${Levels.failAt(level)}개 틀리면 다시`
      : `최근 ${w.size}문제 중 <b>${n}개</b> 정답 · ${w.need}개면 통과`;
  return `<div class="pw-wrap"><div class="pw-dots">${dots}</div><div class="pw-text">${text}</div></div>`;
}

function updateWindow() {
  const el = document.getElementById('sessWindow');
  if (el) el.innerHTML = windowHTML(S.level, S.recent, S.wasPassed || S.justPassed);
}

function updateSolved() {
  const el = document.getElementById('sessSolved');
  if (el) el.textContent = isChallenge() ? `${S.solved} / ${S.total}` : `${S.solved}문제`;
  const bar = document.getElementById('sessProg');
  if (bar) bar.style.width = pct(S.solved, S.total) + '%';
  const face = document.getElementById('sessFace');
  if (face) face.style.left = pct(S.solved, S.total) + '%';
}

function startTimer() { stopTimer(); adapter().startTimer(); }
function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }

function penalize(sec) {
  if (!isChallenge()) return;
  S.startAt -= sec * 1000;
  const el = document.getElementById('sessClock');
  if (el) {
    el.classList.add('over');
    setTimeout(() => { if (S.timeLimit - elapsed() >= 0) el.classList.remove('over'); }, 900);
  }
}

/* ═══ 오답 다음 대기 ═══ */
function standardWait(fbEl, go, label) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'fb-next btn-main'; b.textContent = label || '다음 ▶';
  let used = false;
  const run = () => { if (used) return; used = true; document.removeEventListener('keydown', key, true); go(); };
  const key = e => { if (e.key === 'Enter' && document.body.contains(b)) { e.preventDefault(); e.stopPropagation(); run(); } };
  b.onclick = run;
  fbEl.appendChild(b);
  document.addEventListener('keydown', key, true);
  setTimeout(() => {
    try { b.focus({ preventScroll: true }); } catch (e) {}
    try { fbEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
  }, 0);
}

function battleWait(fbEl, go) {
  let left = window.Battle ? Battle.WRONG_WAIT_SEC : 4;
  const w = document.createElement('div');
  w.className = 'bt-wrongwait';
  const paint = () => { w.textContent = `정답을 살펴봐요 · ${left}초 뒤 다음 문제`; };
  paint(); fbEl.appendChild(w);
  const tick = () => {
    if (!document.body.contains(w)) return;
    if (--left <= 0) { go(); return; }
    paint(); setTimeout(tick, 1000);
  };
  setTimeout(tick, 1000);
  setTimeout(() => { try { fbEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 0);
}

function waitNext(fbEl, go, label) {
  if (!fbEl) { go(); return; }
  adapter().waitNext(fbEl, go, label);
}

/* ═══ 정답 뒤 짧은 대기 (Space/Enter 빨리감기 지원 · 나갈 때 자동 취소) ═══ */
let cancelDelay = null;
function delayNext(ms, go) {
  if (cancelDelay) cancelDelay();
  let done = false;
  let tid = null, armId = null;
  const finish = run => {
    if (done) return;
    done = true;
    clearTimeout(tid); clearTimeout(armId);
    document.removeEventListener('keydown', onKey, true);
    if (cancelDelay === cancel) cancelDelay = null;
    if (run) go();
  };
  const cancel = () => finish(false);
  const onKey = e => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      const pa = document.getElementById('practiceArea');
      if (pa && !pa.classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); finish(true); }
    }
  };
  cancelDelay = cancel;
  tid = setTimeout(() => finish(true), ms);
  armId = setTimeout(() => { if (!done) document.addEventListener('keydown', onKey, true); }, 60);
}

/* ═══ 문제 완료 · 결과 저장 ═══ */
function problemDone(ok) {
  S.solved++;
  if (ok) S.correct++; else S.incorrect++;
  return adapter().onProblemDone(ok);
}

function finishHTML() {
  if (cancelDelay) cancelDelay();
  if (window.Fx) Fx.clearCombo();
  if (typeof Scratch !== 'undefined') Scratch.hide();
  stopTimer();
  return adapter().finishHTML();
}

function buildPayload() {
  const dur = elapsed();
  const m = isChallenge() && typeof App !== 'undefined' && Number(App.mult) > 1 ? { mult: Number(App.mult) } : {};
  const over = isChallenge() && (S.overtime || dur > S.timeLimit);
  const seq = isChallenge() && S.seq ? { seq: S.seq } : {};
  if (S.hints) seq.hints = S.hints;
  if (S.fixes) seq.fixes = S.fixes;
  return Object.assign(seq, m, {
    studentNo: App.studentNo,
    level: S.level,
    mode: !isChallenge() ? 'free' : (S.solved >= S.total ? 'challenge' : 'aborted'),
    totalQuestions: S.solved,
    correct: S.correct,
    incorrect: S.incorrect,
    accuracyPct: S.solved ? Math.round((S.correct / S.solved) * 100) : 0,
    durationSec: dur,
    timeLimit: S.timeLimit,
    isOvertime: over,
    resultStatus: !isChallenge() ? 'practice'
                : S.passedEarly ? 'passed_early'
                : S.failedOut ? 'failed_wrong'
                : S.solved < S.total ? 'aborted'
                : (over ? 'failed_overtime' : 'success')
  });
}

function persistAndShowResult() {
  S.saved = true;
  DB.clearDraft();
  const payload = buildPayload();
  const chal = isChallenge();
  DB.saveResult(App.classCode, payload)
    .then(r => {
      ResultUI.showScore(S, r);
      ResultUI.showGoal(chal, payload, r);
      ResultUI.showBoss(chal, r);
    })
    .catch(() => ResultUI.showScore(S, { displayScore: null, scoreRecorded: false, message: '점수 저장에 실패했습니다.', isError: true }));
}

function saveResult() { adapter().saveResult(); }

/* ═══ 뒤로 가기 · 창 닫기 가드 ═══ */
let guarded = false, leavingByBack = false;
function guardNavigation() {
  if (!guarded) {
    try { history.pushState({ mpSession: true }, ''); guarded = true; } catch (e) {}
  }
}
window.addEventListener('popstate', () => {
  if (!guarded) return;
  guarded = false;
  leavingByBack = true;
  exit();
  leavingByBack = false;
});
window.addEventListener('beforeunload', e => {
  if (!guarded || S.saved || S.solved === 0) return;
  e.preventDefault();
  e.returnValue = '';
});

function exit(after) {
  if (typeof after !== 'string') after = undefined;
  if (cancelDelay) cancelDelay();
  stopTimer();
  if (guarded && !leavingByBack && after !== 'again') {
    guarded = false;
    try { history.back(); } catch (e) {}
  }
  adapter().onExit();
  if (!S.saved && S.solved > 0) { S.saved = true; DB.saveResult(App.classCode, buildPayload()).catch(() => {}); }
  const area = document.getElementById('practiceArea');
  area.classList.add('hidden'); area.innerHTML = '';
  if (S.onExit) S.onExit(after);
}

window.Session = {
  state: S, start, mountShell, isChallenge, isBattle, elapsed,
  headerHTML, updateSolved, startTimer, stopTimer, penalize, waitNext, delayNext,
  canFix, pauseClock, resumeClock, fixDone, FIX_TAG, noteWrong,
  problemDone, finishHTML, saveResult, exit, windowHTML
};
})();
