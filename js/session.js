/* session.js — 연습/도전 세션 공통 뼈대 (헤더 · 타이머 · 결과 화면 · 점수 저장) */
(() => {
const S = {
  level: null, mode: null, cfg: null, engine: null,
  solved: 0, correct: 0, incorrect: 0,
  total: 0, timeLimit: 0, startAt: 0, timer: null, overtime: false,
  saved: false, onExit: null,
  seq: '',            // 이번 도전에서 푼 문제의 정오 ('1101…') — 통과 판정(최근 문제 창)에 쓴다
  recent: [],         // 이 레벨에서 가장 최근에 푼 문제들의 정오 (이전 도전 포함)
  wasPassed: false,   // 시작할 때 이미 통과한 레벨인가
  justPassed: false,  // 이번 도전 중에 통과했는가
  passedEarly: false, // 통과 기준을 채워 20문제 전에 판을 끝냈는가 (점수 없이 통과만 기록)
  failedOut: false,   // 기초 레벨에서 틀린 개수가 한도를 넘어 판이 끝났는가 → '다시 하기'
  runRule: false,     // 기초 레벨: 앞 판과 이어 붙이지 않고 이 판 안에서만 판정
  hints: 0,           // 이 판에서 쓴 힌트 수(복습 레벨, 한 판에 cfg.hints 번까지)
  fixes: 0,           // '다시 해 보기'(오답 뒤 비슷한 문제)에서 맞힌 수 — 통과·점수에 안 들어감(2026-12-18 B안 ①)
  pauseAt: 0,         // '다시 해 보기' 동안 시계를 멈춘 시각(0 = 안 멈춤)
  streak: 0,         // 지금 몇 개 연속 정답인가 — 콤보 배지(fx.js)만, 채점과 무관
  wrongs: []          // 이 판에서 틀린 문제 { q, mine, ans } — 결과 화면 '틀린 문제 다시 보기'용, 저장 안 함(B안 ②)
};

function start(level, mode, cfg, engine, onExit) {
  S.level = level; S.mode = mode; S.cfg = cfg; S.engine = engine; S.onExit = onExit;
  S.solved = 0; S.correct = 0; S.incorrect = 0; S.overtime = false; S.saved = false;
  S.seq = ''; S.streak = 0; S.hints = 0; S.fixes = 0; S.pauseAt = 0; S.wrongs = []; S.justPassed = false; S.passedEarly = false; S.failedOut = false;
  S.runRule = Levels.isRunRule(level);
  S.recent = mode === 'challenge' && !S.runRule ? App.recentOf(level).slice() : [];
  S.wasPassed = App.isPassed(level);
  guardNavigation();
  S.startAt = Date.now();
  S.battle = null;
  if (mode === 'challenge') { S.total = cfg.chalQ; S.timeLimit = cfg.chalTime; }
  else if (mode === 'battle') {   // 반 배틀 — 끝은 문제 수가 아니라 교사가 정한 끝 시각. 기록(results)에 저장하지 않는다
    S.total = 0; S.timeLimit = window.BattleUI ? BattleUI.secondsLeft() : 0; S.saved = true;
    S.battle = { score: 0, correct: 0, wrong: 0, streak: 0 };
  }
  else { S.total = 0; S.timeLimit = 0; }
}

const isChallenge = () => S.mode === 'challenge';
const isBattle = () => S.mode === 'battle';
const elapsed = () => Math.floor(((S.pauseAt || Date.now()) - S.startAt) / 1000);

/* ── 오답 뒤 '다시 해 보기' (수학 앱 조사 B안 ①, 선생님 선택 2026-12-18) ──
 * 틀리면 정답을 보여 준 뒤, 같은 레벨의 비슷한 문제(숫자만 바뀜)를 한 번 더 푼다.
 * 이 문제는 채점·통과·점수·코인에 안 들어가고(seq 그대로), 그동안 시계도 멈춘다. 맞히면 fixes 만 하나 늘린다.
 * 판이 끝나는 오답(다 풀었음·3개 틀리면 다시)과 복습 레벨(순서가 정해진 판)에는 붙이지 않는다. */
function canFix(done) { return !done && !isBattle() && !(S.cfg && (S.cfg.fullRun || S.cfg.hints)); }
function pauseClock() { if (isChallenge() && !S.pauseAt) S.pauseAt = Date.now(); }
function resumeClock() { if (S.pauseAt) { S.startAt += Date.now() - S.pauseAt; S.pauseAt = 0; } }
function fixDone(ok) { if (ok) S.fixes++; }
/** 틀린 문제 적어 두기(본 판 문제만, '다시 해 보기' 문제는 빼고). 결과 화면에서 접힌 목록으로 보여 준다 */
function noteWrong(q, mine, ans) { if (isChallenge() && S.wrongs.length < 30) S.wrongs.push({ q, mine, ans }); }
function wrongsHTML() {
  const w = S.wrongs;
  if (!w.length) return '';
  const rows = w.map((x, i) => `<li class="wr-item"><div class="wr-no">${i + 1}</div><div class="wr-q">${x.q}</div>
    <div class="wr-a"><span class="wr-mine">내 답 ${x.mine || '—'}</span><span class="wr-ans">정답 ${x.ans}</span></div></li>`).join('');
  return `<details class="wr-box"><summary>📝 틀린 문제 ${w.length}개 다시 보기</summary><ol class="wr-list">${rows}</ol></details>`;
}
const FIX_TAG = '<div class="fix-tag">✏️ 다시 해 보기 · 점수에 안 들어가요</div>';

/** 화면 상단 — 진행 막대(몇 번째 문제) · 시간 막대 · 그만하기(✕). 글자 대신 막대로 보여 준다 */
function headerHTML() {
  const x = '<button class="sx-x" onclick="Session.exit()" title="그만하기" aria-label="그만하기">✕</button>';
  if (isBattle()) {
    return `<div class="sx-top bt-top"><span class="bt-tag">⚔️ 반 배틀</span><span class="bt-score">⭐ <b id="btScore">0</b>점</span>
        <span id="btCombo" class="bt-combo"></span><span class="flex-1"></span>${x}</div>
      <div class="sx-clock" id="sessClock">⏱<div class="sx-bar"><b id="sessClockBar" style="width:100%"></b></div><span id="sessTimer">--</span></div>`;
  }
  const snd = window.Fx ? Fx.soundBtnHTML() : '';
  if (!isChallenge()) {
    return `<div class="sx-top"><span class="sx-num" id="sessSolved">${S.solved}문제</span>
      <span class="sx-free">🌱 연습 · 점수 없음</span><span class="flex-1"></span>${snd}${x}</div>`;
  }
  // 진행 막대 위를 내 얼굴이 걸어가고 끝에 🏁 (게임 켜진 학생만 얼굴, 2026-12-21 A안)
  const face = typeof App !== 'undefined' && App.myFace ? App.myFace() : '', p0 = pct(S.solved, S.total);
  return `<div class="sx-top"><span class="sx-num" id="sessSolved">${S.solved} / ${S.total}</span>
      <div class="sx-walk${face ? ' has-face' : ''}"><div class="sx-bar"><b id="sessProg" style="width:${p0}%"></b></div>
        ${face ? `<span class="sx-face" id="sessFace" style="left:${p0}%">${face}</span>` : ''}<span class="sx-flag" aria-hidden="true">🏁</span></div>${snd}${x}</div>
    <div class="sx-clock" id="sessClock">⏱<div class="sx-bar"><b id="sessClockBar" style="width:100%"></b></div><span id="sessTimer">--</span></div>
    <div id="sessWindow" class="mb-3">${windowHTML(S.level, S.recent, S.wasPassed || S.justPassed)}</div>`;
}
const pct = (a, b) => b ? Math.min(100, Math.round(a / b * 100)) : 0;
const mmss = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** '최근 문제' 막대 — 맞힌 문제는 초록, 틀린 문제는 빨강, 아직 안 푼 칸은 회색.
 *  그만두고 다시 시작해도 이 막대는 그대로 이어진다. */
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

function startTimer() {
  stopTimer();
  if (isBattle()) {
    const paintB = () => {
      const left = Math.max(0, S.timeLimit - elapsed());
      const el = document.getElementById('sessTimer'), bar = document.getElementById('sessClockBar');
      if (el) el.textContent = mmss(left);
      if (bar) bar.style.width = pct(left, S.timeLimit) + '%';
      if (left <= 0) { stopTimer(); if (window.BattleUI) BattleUI.timeUp(); }
    };
    paintB();
    S.timer = setInterval(paintB, 500);
    return;
  }
  if (!isChallenge()) return;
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
}
function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }

/** 시간 페널티 — 시작 시각을 앞당겨 경과시간에 가산한다 (도전 모드 전용) */
function penalize(sec) {
  if (!isChallenge()) return;
  S.startAt -= sec * 1000;
  const el = document.getElementById('sessClock');
  if (el) {
    el.classList.add('over');
    setTimeout(() => { if (S.timeLimit - elapsed() >= 0) el.classList.remove('over'); }, 900);
  }
}

/** 문제 1개 끝. 도전 모드에서 목표 문제 수를 채웠거나, 아직 통과 못 한 레벨의 통과 기준을 채웠으면 true.
 *  통과 기준은 앞 판까지 이어지는 최근 문제 창(levels.js computeProgress 와 같은 계산) — 18/20(과정형 9/10).
 *  이미 통과한 레벨은 끝까지 풀어야 점수(랭킹)가 매겨지므로 일찍 끝내지 않는다. */
/** 오답 뒤 '다음' 버튼 — 학생이 정답을 보고 눌러야 넘어간다(뮤즈 M-01 · 제미나이 G-11, 2026-12-18). Enter 로도 누른다 */
function waitNext(fbEl, go, label) {
  if (!fbEl) { go(); return; }
  if (isBattle()) return battleWait(fbEl, go);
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
    // 크롬북 768 높이에서 오답 뒤 버튼이 화면 밖으로 밀리던 문제(2026-12-21) — 버튼 줄이 보이게만 살짝 내린다
    try { fbEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
  }, 0);
}

/** 반 배틀 오답 — 정답을 4초 보여 주고 저절로 다음 문제. 찍고 빨리 넘기지 못하게 '다음' 버튼은 없다(2026-12-22) */
function battleWait(fbEl, go) {
  let left = window.Battle ? Battle.WRONG_WAIT_SEC : 4;
  const w = document.createElement('div');
  w.className = 'bt-wrongwait';
  const paint = () => { w.textContent = `정답을 살펴봐요 · ${left}초 뒤 다음 문제`; };
  paint(); fbEl.appendChild(w);
  const tick = () => {
    if (!document.body.contains(w)) return;   // 시간이 끝났거나 나갔으면 그만
    if (--left <= 0) { go(); return; }
    paint(); setTimeout(tick, 1000);
  };
  setTimeout(tick, 1000);
  setTimeout(() => { try { fbEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 0);
}

function problemDone(ok) {
  if (isBattle()) {
    S.solved++;
    if (ok) S.correct++; else S.incorrect++;
    S.battle = Battle.answer(S.battle, ok);
    const sc = document.getElementById('btScore'), cb = document.getElementById('btCombo');
    if (sc) sc.textContent = S.battle.score;
    if (cb) cb.textContent = S.battle.bonus ? `🔥 ${S.battle.streak}연속 +${Battle.COMBO_BONUS}` : S.battle.streak >= 2 ? `🔥 ${S.battle.streak}연속` : '';
    if (window.BattleUI) BattleUI.onAnswer(S.battle);
    if (ok && window.Fx) { const pa = document.getElementById('practiceArea'); Fx.correct(pa && (pa.querySelector('.qc-right') || pa.querySelector('#numFb, #quizFb, [id$=Fb]')), S.battle.streak, false); }
    return S.timeLimit - elapsed() <= 0;
  }
  S.solved++;
  if (ok) S.correct++; else S.incorrect++;
  // 손맛(fx.js) — 그림·소리만. 고른 칸(.qc-right) 또는 피드백 줄에서 별이 튄다
  S.streak = ok ? S.streak + 1 : 0;
  if (window.Fx) {
    const pa = document.getElementById('practiceArea');
    if (ok) Fx.correct(pa && (pa.querySelector('.qc-right') || pa.querySelector('#numFb, #quizFb, [id$=Fb]')), S.streak, typeof App !== 'undefined' && !!App.gameOn);
    Fx.combo(S.streak);
  }
  if (isChallenge()) {
    S.seq += ok ? '1' : '0';
    S.recent.push(ok ? 1 : 0);
    const size = Levels.passWindow(S.level).size;
    if (S.recent.length > size) S.recent.shift();
    if (!S.wasPassed && !S.justPassed && Levels.windowPassed(S.level, S.recent)) S.justPassed = true;
    updateWindow();
  }
  updateSolved();
  // 복습(cfg.fullRun)은 통과해도 20문제를 끝까지 — 몇 번째 문제가 어느 단원인지로 단원별 정답률을 낸다
  if (isChallenge() && S.justPassed && !S.wasPassed && S.solved < S.total && !(S.cfg && S.cfg.fullRun)) S.passedEarly = true;
  if (isChallenge() && S.runRule && !S.justPassed && S.incorrect >= Levels.failAt(S.level)) S.failedOut = true;
  const done = isChallenge() && (S.solved >= S.total || S.passedEarly || S.failedOut);
  // 풀던 중 탭이 닫히거나 새로고침돼도 여기까지 푼 기록이 남도록 기기에 적어 둔다 (끝나면 saveResult/exit 가 지운다)
  if (!done && !S.saved) DB.saveDraft(App.classCode, buildPayload());
  return done;
}

/** 도전 완료 화면 — 통과했으면 '다음 레벨로'가 큰 버튼, 아니면 '한 번 더'가 큰 버튼 */
function finishHTML() {
  if (window.Fx) Fx.clearCombo();
  if (typeof Scratch !== 'undefined') Scratch.hide();   // 결과 화면에서는 계산 연습장을 빼고 결과 칸을 전체 폭으로
  stopTimer();
  if (isBattle()) return window.BattleUI ? BattleUI.endHTML() : '';
  const dur = elapsed();
  const over = S.overtime || dur > S.timeLimit;
  const next = App.levelAfter(S.level), nextName = next ? Levels.levelName(next) : '';
  const passed = S.passedEarly || S.justPassed;
  const note = '<div class="res-note text-sm text-gray-500"><span id="sessScoreNote">저장 중...</span><span id="sessScore" class="hidden"></span></div>';
  const pill = (k, v, cls) => `<div class="rc-pill${cls ? ' ' + cls : ''}"><span>${k}</span><b>${v}</b></div>`;
  const back = '<button onclick="Session.exit()" class="big-btn rc-home">섬으로</button>';
  // ── 못 통과(게임 느낌, 선생님 선택 2026-12-21) — 빨간 큰 제목·'몇 개 맞혀야 통과' 문장 대신 '다시 도전!'과 맞힌 것 먼저
  if (S.failedOut || (!passed && !S.wasPassed)) {
    const fig = typeof App !== 'undefined' && App.myFig ? App.myFig() : '';
    return `<div class="res-card res-retry bg-white p-4 rounded-2xl border border-gray-200 text-center">
      <div class="rr-top">${fig ? `<div class="rr-fig" aria-hidden="true">${fig}</div>` : ''}
        <div class="rr-main"><div class="rr-title">다시 도전! 💪</div><div class="rr-sub">잠깐 쉬고 한 번 더 해 보자</div>
          <div class="rc-pills">${pill('맞힌 문제', '⭕ ' + S.correct)}${S.failedOut ? '' : pill('걸린 시간', '⏱ ' + mmss(dur), over ? 'rc-over' : '')}</div></div></div>
      ${note}
      <div id="sessGoal"></div>
      <div id="sessBoss"></div>
      ${wrongsHTML()}
      <div class="res-btns rc-btns"><button onclick="Session.exit('again')" class="big-btn big-go">🔁 다시 도전</button>${back}</div>
    </div>`;
  }
  // ── 통과: '○-○ CLEAR!' + 꽃가루 + 보스 타격(지금 모습 그대로, 선생님 2026-12-21) + 다음 돌로 폴짝
  if (passed) {
    const lvName = Levels.levelName(S.level);
    const conf = Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--d:${(i % 7) * 0.08}s;--r:${(i * 47) % 360}deg" class="c${i % 6}"></i>`).join('');
    const face = typeof App !== 'undefined' && App.myFace ? App.myFace() : '';
    const openLv = S.cfg && S.cfg.open;   // 기초 트랙은 원래 열려 있다
    const hop = next ? `<div class="rc-hop" aria-label="${lvName} 통과 · 다음 ${nextName}">
        <span class="rc-st done">${lvName}<i>★</i></span><span class="rc-arrow" aria-hidden="true">➜</span>
        <span class="rc-st next">${face ? `<span class="rc-face">${face}</span>` : ''}${nextName}${openLv ? '' : '<i class="rc-lock" aria-hidden="true">🔓</i>'}</span></div>` : '';
    const buttons = next
      ? `<button onclick="Session.exit('next')" class="big-btn big-go">${nextName} 가기 👉</button><button onclick="Session.exit('again')" class="big-btn big-alt">한 번 더</button>`
      : `<button onclick="Session.exit('again')" class="big-btn big-go">🔥 한 번 더</button>`;
    return `<div class="res-card res-clear bg-white p-4 rounded-2xl border border-gray-200 text-center">
      <div class="rc-conf" aria-hidden="true">${conf}</div>
      <div class="rc-title">${lvName} CLEAR!</div>
      <div class="rc-pills">${pill('맞힌 문제', '⭕ ' + S.correct)}${pill('걸린 시간', '⏱ ' + mmss(dur), over ? 'rc-over' : '')}</div>
      ${note}
      <div id="sessGoal"></div>
      <div id="sessBoss"></div>
      ${wrongsHTML()}
      <div class="res-btns rc-btns">${hop}${buttons}${back}</div>
    </div>`;
  }
  // ── 이미 통과한 레벨을 끝까지 다시 푼 판 — 예전 한 줄 모양
  const buttons = `<button onclick="Session.exit('again')" class="big-btn big-go">🔥 한 번 더</button>`;
  return `<div class="res-card bg-white p-4 rounded-2xl border border-gray-200 text-center">
    <div class="res-line"><b class="t-main">잘했어요!</b><span class="t-ok">⭕ ${S.correct}</span><span class="t-no">❌ ${S.incorrect}</span><span class="${over ? 't-no' : 't-main'}">⏱ ${mmss(dur)}</span></div>
    ${over ? '<div class="mb-2 text-sm font-bold t-no">시간이 지났어요</div>' : ''}
    ${note}
    <div id="sessGoal"></div>
    <div id="sessBoss"></div>
    ${wrongsHTML()}
    <div class="res-btns flex flex-col gap-3">${buttons}
      <button onclick="Session.exit()" class="text-sm font-bold text-gray-500 underline mt-1">목록으로</button></div>
  </div>`;
}

/** 저장용 payload (점수는 db.js 에서 계산) */
function buildPayload() {
  const dur = elapsed();
  // 입은 코스튬의 보스 데미지 배수(G4) — 게임이 켜져 있고 1보다 클 때만 기록에 덧붙인다(기존 항목은 그대로)
  const m = isChallenge() && typeof App !== 'undefined' && Number(App.mult) > 1 ? { mult: Number(App.mult) } : {};
  const over = isChallenge() && (S.overtime || dur > S.timeLimit);
  const seq = isChallenge() && S.seq ? { seq: S.seq } : {};
  if (S.hints) seq.hints = S.hints;   // 힌트를 쓴 판만 기록(교사 화면용). 통과 판정에는 쓰지 않는다
  if (S.fixes) seq.fixes = S.fixes;   // '다시 해 보기'에서 고친 수(교사 화면용). 통과 판정에는 쓰지 않는다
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
    // 일찍 통과한 판은 mode 'aborted'(점수 없음, seq 는 통과 판정에 들어감)로 두고 resultStatus 로만 구분한다.
    // mode 를 새로 만들지 않는 까닭: 예전 화면이 남은 기기·levels.js 의 통과 계산·서버 규칙을 그대로 쓰기 위해.
    resultStatus: !isChallenge() ? 'practice'
                : S.passedEarly ? 'passed_early'
                : S.failedOut ? 'failed_wrong'
                : S.solved < S.total ? 'aborted'
                : (over ? 'failed_overtime' : 'success')
  });
}

/** 도전 완료 시 결과 저장 → 점수 표시 */
function saveResult() {
  if (isBattle()) { if (window.BattleUI) BattleUI.timeUp(); return; }
  S.saved = true;
  DB.clearDraft();
  const payload = buildPayload();
  DB.saveResult(App.classCode, payload)
    .then(r => { showScore(r); showGoal(payload, r); showBoss(r); })
    .catch(() => showScore({ displayScore: null, scoreRecorded: false, message: '점수 저장에 실패했습니다.', isError: true }));
}

/** 이 판으로 오늘 목표를 막 달성했으면 알려 준다(제미나이 G-02). 게임이 켜져 있으면 상점·캐릭터 바꾸기가 열린 것도 알린다 */
function showGoal(payload, r) {
  const box = document.getElementById('sessGoal');
  if (!box || !r || r.isError || !isChallenge() || typeof App === 'undefined' || !App.goalJustDone) return;
  if (!App.goalJustDone(Object.assign({}, payload, { ts: r.ts || Date.now() }))) return;
  box.innerHTML = `<div class="goal-hit">🎯 <b>오늘 목표 달성!</b></div>`;
}

/** 결과 화면의 반 보스 칸 — 이번 판으로 보스를 깎았을 때만 보여 준다(통과 1, 그날 맞힌 문제 10개째 0.3).
 *  게임이 꺼져 있거나 읽기에 실패하면 아무것도 그리지 않는다. */
function showBoss(r) {
  if (!r || !r.ts || !isChallenge()) return;
  DB.getBoss(App.classCode, App.studentNo).then(b => {
    const box = document.getElementById('sessBoss');
    if (!b || !box) return;
    const ev = b.mine.events.filter(e => e.ts === r.ts)[0];
    const cHTML = coinHTML(b, r.ts);
    if (!ev) { if (cHTML) box.innerHTML = `<div class="boss-hit">${cHTML}</div>`; return; }
    const boss = b.boss, before = Game.bossOf(b.total - ev.dmg, b.game);
    const killed = boss.stage > before.stage;
    const shown = killed ? before : boss, hp = killed ? 0 : boss.hp;
    const why = ev.pass && ev.chip ? '통과 + 오늘 10문제' : ev.pass ? '레벨 통과' : '오늘 10문제 맞힘';
    const multTxt = ev.mult > 1 ? ` · 코스튬 ×${Game.fmt(ev.mult)}` : '';
    const pct = v => Math.max(0, Math.min(100, (v / shown.max) * 100));
    const art = Game.bossArt(shown.stage, true);
    box.innerHTML = `<div class="boss-hit">
      <div class="boss-stage${killed ? ' ko' : ''}" aria-hidden="true">
        <div class="boss-fig">${art ? `<img src="${art}" alt="" draggable="false">` : `<span class="boss-emo">${shown.icon}</span>`}<span class="boss-ouch">${killed ? '💫' : '💢'}</span></div>
        <span class="boss-dmg">−${Game.fmt(ev.dmg)}</span>
      </div>
      <div class="boss-hit-k"><span aria-hidden="true">${shown.icon}</span> ${shown.name}에게 <b>−${Game.fmt(ev.dmg)}</b> <span class="boss-hit-why">${why}${multTxt}</span></div>
      <div class="boss-hp"><i style="width:${pct(before.hp)}%"></i></div>
      <div class="boss-num">${killed ? `🎉 쓰러뜨렸어요! 다음 보스 ${boss.icon} ${boss.name} 등장` : `남은 체력 <b>${Math.ceil(hp)}</b> / ${shown.max}`}</div>
      ${lastHitHTML(b, r.ts)}
      ${cHTML}
    </div>`;
    // 체력 막대는 깎이기 전에서 시작해 맞는 순간 줄어든다
    const bar = box.querySelector('.boss-hp i');
    if (bar) setTimeout(() => { bar.style.width = pct(hp) + '%'; }, 450);
  }).catch(e => console.warn('반 보스 표시 실패', e));
}

/** 이번 판으로 번 코인 — 통과 30 · 맞힌 문제 4개당 1(하루 10) · 이 판으로 보스를 쓰러뜨렸으면 처치 20 */
function coinHTML(b, ts) {
  if (!b.coins) return '';
  const run = b.coins.runs.filter(x => x.ts === ts)[0], kill = b.coins.kills.filter(k => k.ts === ts)[0];
  const parts = [];
  if (run && run.pass) parts.push(`통과 보상 ${run.pass}`);
  if (run && run.correct) parts.push(`맞힌 문제 보상 ${run.correct}`);   // 맞힌 개수가 아니라 4개당 1코인으로 받은 코인
  if (kill) parts.push(`보스 처치 보상 ${Game.COIN_KILL}`);
  if (!parts.length) return '';
  const got = (run ? run.coins : 0) + (kill ? Game.COIN_KILL : 0);
  return `<div class="coin-hit"><span aria-hidden="true">🪙</span> <b>+${got}</b> 코인 <span class="boss-hit-why">(${parts.join(' + ')})</span> · 내 코인 ${Math.max(0, b.coins.total - ((typeof App !== 'undefined' && App.coinSpent) || 0))}</div>`;
}

/** 막타를 친 판이면 보상을 누가 고르는지 알려 준다 (두 번 연속 막타면 다음 사람이 고른다) */
function lastHitHTML(b, ts) {
  const me = String(App.studentNo), k = (b.kills || []).filter(x => x.by === me && x.ts === ts)[0];
  if (!k) return '';
  return `<div class="boss-last">👑 막타! ${k.pick === me
    ? '이번 교실 보상은 내가 골라요. 선생님께 말해요.'
    : `두 번 연속 막타라서 이번 보상은 <b>${k.pick}번</b> 친구가 골라요.`}</div>`;
}

function showScore(r) {
  const v = document.getElementById('sessScore'), n = document.getElementById('sessScoreNote');
  if (!v || !n) return;
  v.textContent = r && r.displayScore != null ? `${r.displayScore}점` : '기록 없음';
  // 학생 화면에는 점수를 보이지 않는다(제미나이 G-02 · 뮤즈 M-10 — '8개 맞혔는데 76점'이 헷갈림). 점수는 그대로 기록돼 교사 화면에서 쓴다
  n.textContent = r ? (r.scoreRecorded ? '기록이 저장되었어요.' : (r.message || '')) : '저장 실패';
  // 일찍 통과한 판: 저장이 정상이면 '통과 기록됨'. 점수는 20문제를 다 푼 판에만 매겨진다
  if (S.failedOut && r && !r.isError && !r.pending) n.textContent = '푼 문제는 기록되었어요.';
  else if ((S.passedEarly || S.justPassed) && r && !r.isError && !r.pending) n.textContent = '';   // 통과 화면은 정보를 줄인다(선생님 2026-12-20) — 저장 실패·대기만 보인다
  n.className = r && r.isError ? 'font-bold t-no'
              : r && r.pending ? 'font-bold text-amber-600'
              : r && r.scoreRecorded ? 'font-bold t-ok'
              : 'text-gray-500';
}

/* ── 풀던 중 '뒤로 가기'·창 닫기 막기 ──
 * 태블릿의 뒤로 가기(스와이프)나 브라우저 뒤로 가기를 누르면 예전에는 앱을 그냥 떠나 버려서
 * 풀던 기록이 0건으로 사라졌다. 이제 연습을 시작할 때 기록 한 칸을 쌓아 두고,
 * 뒤로 가기를 누르면 페이지를 떠나는 대신 '그만하기'와 똑같이 처리한다(푼 만큼 저장 → 레벨 화면).
 * 창을 닫거나 새로고침하려 하면 브라우저가 한 번 더 묻는다(지원하는 브라우저에서만).
 */
let guarded = false, leavingByBack = false;
function guardNavigation() {
  if (!guarded) {
    try { history.pushState({ mpSession: true }, ''); guarded = true; } catch (e) {}
  }
}
window.addEventListener('popstate', () => {
  if (!guarded) return;
  guarded = false;                 // 쌓아 둔 칸이 이미 빠졌다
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
  if (typeof after !== 'string') after = undefined;   // 'again' | 'next' | 없음
  stopTimer();
  // '한 번 더'는 곧바로 새 도전을 시작하므로 쌓아 둔 칸을 그대로 넘겨준다.
  // (history.back() 은 비동기라, 치우고 바로 새 칸을 쌓으면 뒤늦은 '뒤로'가 새 도전을 끝내 버린다)
  if (guarded && !leavingByBack && after !== 'again') {   // '그만하기'·'목록으로'로 나갈 때는 쌓아 둔 칸을 치운다
    guarded = false;
    try { history.back(); } catch (e) {}
  }
  // 자유 연습과 중도 포기한 도전도 '푼 기록'은 남긴다.
  // 둘 다 점수가 null 이라 랭킹에는 영향이 없다. 중도 포기한 도전의 문제별 정오(seq)는 통과 판정에 그대로 들어간다.
  if (isBattle()) { if (window.BattleUI) BattleUI.leave(); }
  else DB.clearDraft();
  if (!S.saved && S.solved > 0) { S.saved = true; DB.saveResult(App.classCode, buildPayload()).catch(() => {}); }
  const area = document.getElementById('practiceArea');
  area.classList.add('hidden'); area.innerHTML = '';
  if (S.onExit) S.onExit(after);
}

window.Session = {
  state: S, start, isChallenge, isBattle, elapsed,
  headerHTML, updateSolved, startTimer, stopTimer, penalize, waitNext,
  canFix, pauseClock, resumeClock, fixDone, FIX_TAG, noteWrong,
  problemDone, finishHTML, saveResult, exit, windowHTML
};
})();
