/* quiz.js — 4지선다 엔진
 * 문제는 generator.js 가 만든 { display, choices:[{html, correct, near}] } 를 그대로 표시한다.
 * 오답이면 정답을 보여 주고 학생이 '다음'을 눌러야 넘어간다. 오답 시간 감점(−10초)은 2026-12-18 검토 반영으로 뺐다
 * (오답은 이미 통과 판정에 들어가고, 시간 압박은 부진·다문화 학생에게 부담 — 뮤즈 M-05).
 */
const Quiz = (() => {
let level, cfg, queue, cur, waiting, lastQ = '', fixing = false;

function init(lv, mode, config, onExit) {
  level = lv; cfg = config; fixing = false;
  Session.start(lv, mode, config, 'choice', onExit);
  queue = [];
  render();
  Session.startTimer();
  nextQuestion();
}

function render() {
  const area = document.getElementById('practiceArea');
  area.classList.remove('hidden');
  area.innerHTML = `${Session.headerHTML()}${Scratch.wrap(cfg, `
    <div class="bg-white rounded-2xl shadow-lg border border-gray-100 p-5">
      <div class="text-center text-xs text-gray-400 font-black mb-4 tracking-widest">${cfg.label}</div>
      <div id="quizBody"></div>
    </div>`)}`;
  Scratch.mount();   // 종이 계산이 필요한 레벨(cfg.scratch)만 계산 연습장이 붙는다
}

function refill() { queue = Gen.generateChoiceSet(level, 20); }

function nextQuestion() {
  // 바로 앞 문제와 똑같은 문제는 건너뛴다(제미나이 G-11)
  for (let k = 0; k < 6; k++) {
    if (!queue.length) refill();
    cur = queue.shift();
    if (cur.display !== lastQ || cur.unit) break;   // 복습 판(단원 붙음)은 순서가 정해져 있어 건너뛰지 않는다
  }
  lastQ = cur.display;
  waiting = false;
  Scratch.clear();
  document.getElementById('quizBody').innerHTML = `
    ${fixing ? Session.FIX_TAG : ''}
    ${cur.unit ? `<div class="q-unit">${cur.unit}</div>` : ''}
    <div class="text-center mb-6"><div class="quiz-q">${cur.display}</div></div>
    ${hintHTML()}
    <div id="quizChoices" class="grid grid-cols-2 gap-3"></div>
    <div id="quizFb" class="min-h-8 mt-4 text-center font-bold text-lg"></div>`;
  const hb = document.getElementById('hintBtn');
  if (hb) hb.onclick = showHint;
  const grid = document.getElementById('quizChoices');
  cur.choices.forEach((c, i) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-choice';
    btn.innerHTML = c.html;
    btn.onclick = () => pick(i, btn);
    grid.appendChild(btn);
  });
}

/* 힌트 — 복습 레벨(cfg.hints)만. 한 판에 cfg.hints 번(선생님 요청 2026-12-18: 2번). 답을 고른 뒤에는 못 쓴다 */
const hintsLeft = () => Math.max(0, (cfg.hints || 0) - Session.state.hints);
function hintHTML() {
  if (!cfg.hints || !cur.hint) return '';
  const left = hintsLeft();
  return `<div class="hint-row"><button type="button" id="hintBtn" class="hint-btn"${left ? '' : ' disabled'}>💡 힌트 ${left ? `(${left}번 남음)` : '— 다 썼어요'}</button><div id="hintBox"></div></div>`;
}
function showHint() {
  if (waiting || !hintsLeft() || document.querySelector('#hintBox .hint-box')) return;
  Session.state.hints++;
  document.getElementById('hintBox').innerHTML = `<div class="hint-box">💡 ${cur.hint}</div>`;
  const hb = document.getElementById('hintBtn');
  hb.disabled = true; hb.textContent = `💡 힌트 (${hintsLeft()}번 남음)`;
}

function pick(i, btn) {
  if (waiting) return;
  waiting = true;
  const chosen = cur.choices[i];
  const ok = chosen.correct;

  document.querySelectorAll('.quiz-choice').forEach(b => b.disabled = true);
  const fb = document.getElementById('quizFb');

  if (ok) {
    btn.classList.add('qc-right');
    fb.innerHTML = '<span class="t-ok">정답입니다! ⭕</span>';
  } else {
    btn.classList.add('qc-wrong');
    document.querySelectorAll('.quiz-choice').forEach((b, j) => {
      if (cur.choices[j].correct) b.classList.add('qc-answer');
    });
    let msg = chosen.near
      ? `<span class="text-amber-600">${chosen.near} ❌</span>`
      : '<span class="t-no">틀렸습니다 ❌</span>';
    fb.innerHTML = msg + '<div class="text-sm text-gray-600 mt-1">초록 테두리가 정답이에요</div>';
  }

  if (fixing) return fixAnswered(ok, fb);
  if (!ok) Session.noteWrong(cur.display, chosen.html, (cur.choices.find(c => c.correct) || {}).html || '');
  const done = Session.problemDone(ok);
  const go = () => {
    if (done) {
      document.getElementById('quizBody').innerHTML = Session.finishHTML();
      Session.saveResult();
    } else nextQuestion();
  };
  if (ok) setTimeout(go, 700);
  else if (Session.canFix(done)) Session.waitNext(fb, startFix, '✏️ 비슷한 문제 한 번 더');
  else Session.waitNext(fb, go, done ? '결과 보기 ▶' : '다음 ▶');
}

/* 오답 뒤 '다시 해 보기' — 비슷한 문제 하나(채점 안 함, 시계 멈춤). session.js canFix 설명 참고 */
function startFix() { fixing = true; Session.pauseClock(); nextQuestion(); }
function fixAnswered(ok, fb) {
  Session.fixDone(ok);
  const back = () => { fixing = false; Session.resumeClock(); nextQuestion(); };
  if (ok) { fb.innerHTML = '<span class="t-ok">고쳤어요! ✓</span>'; setTimeout(back, 900); }
  else { fb.innerHTML += '<div class="text-sm text-gray-500 mt-1">괜찮아요. 정답을 보고 다음 문제로 가요</div>'; Session.waitNext(fb, back, '다음 ▶'); }
}

/* 키보드 1~4 — 보기 순서대로(왼쪽 위 1, 오른쪽 위 2, 왼쪽 아래 3, 오른쪽 아래 4). 풀이 화면이 보일 때만 */
document.addEventListener('keydown', e => {
  if (waiting || !cur || !document.getElementById('quizChoices')) return;
  const i = '1234'.indexOf(e.key);
  if (i === -1 || e.target.closest && e.target.closest('input, textarea')) return;
  const btn = document.querySelectorAll('.quiz-choice')[i];
  if (btn) { e.preventDefault(); pick(i, btn); }
});

/** 테스트 전용 — 현재 문제의 정답 보기 인덱스 */
function debugCorrectIndex() { return cur ? cur.choices.findIndex(c => c.correct) : -1; }

return { init, debugCorrectIndex };
})();
