/* result-ui.js — 도전 완료 결과 화면 (통과/재도전/재풀이 카드 · 틀린 문제 목록 · 오늘 목표 · 반 보스 타격 · 코인 보상)
 * 세션 상태 관리는 session.js, 보스/코인 계산은 game.js, 저장은 db.js.
 */
(() => {
const mmss = sec => Utils.mmss(sec);

function wrongsHTML(wrongs) {
  const w = wrongs || [];
  if (!w.length) return '';
  const rows = w.map((x, i) => `<li class="wr-item"><div class="wr-no">${i + 1}</div><div class="wr-q">${x.q}</div>
    <div class="wr-a"><span class="wr-mine">내 답 ${x.mine || '—'}</span><span class="wr-ans">정답 ${x.ans}</span></div></li>`).join('');
  return `<details class="wr-box"><summary>📝 틀린 문제 ${w.length}개 다시 보기</summary><ol class="wr-list">${rows}</ol></details>`;
}

/** 도전 완료 화면 — 통과했으면 '다음 레벨로'가 큰 버튼, 아니면 '다시 도전'이 큰 버튼 */
function finishHTML(S, dur) {
  const over = S.overtime || dur > S.timeLimit;
  const next = App.levelAfter(S.level), nextName = next ? Levels.levelName(next) : '';
  const passed = S.passedEarly || S.justPassed;
  const note = '<div class="res-note text-sm text-gray-500"><span id="sessScoreNote">저장 중...</span><span id="sessScore" class="hidden"></span></div>';
  const pill = (k, v, cls) => `<div class="rc-pill${cls ? ' ' + cls : ''}"><span>${k}</span><b>${v}</b></div>`;
  const back = '<button onclick="Session.exit()" class="big-btn rc-home">섬으로</button>';

  // 못 통과 — '다시 도전!'과 맞힌 문제 먼저
  if (S.failedOut || (!passed && !S.wasPassed)) {
    const fig = typeof App !== 'undefined' && App.myFig ? App.myFig() : '';
    return `<div class="res-card res-retry bg-white p-4 rounded-2xl border border-gray-200 text-center">
      <div class="res-grid">
        <div class="res-left">
          <div class="rr-top">${fig ? `<div class="rr-fig" aria-hidden="true">${fig}</div>` : ''}
            <div class="rr-main"><div class="rr-title">다시 도전! 💪</div><div class="rr-sub">잠깐 쉬고 한 번 더 해 보자</div>
              <div class="rc-pills">${pill('맞힌 문제', '⭕ ' + S.correct)}${S.failedOut ? '' : pill('걸린 시간', '⏱ ' + mmss(dur), over ? 'rc-over' : '')}</div></div></div>
          ${note}
          <div id="sessGoal"></div>
          ${wrongsHTML(S.wrongs)}
        </div>
        <div class="res-right"><div id="sessBoss"></div></div>
      </div>
      <div class="res-btns rc-btns"><button onclick="Session.exit('again')" class="big-btn big-go">🔁 다시 도전</button>${back}</div>
    </div>`;
  }

  // 통과 — '○-○ CLEAR!' + 꽃가루 + 보스 타격 + 다음 돌로 폴짝
  if (passed) {
    const lvName = Levels.levelName(S.level);
    const conf = Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--d:${(i % 7) * 0.08}s;--r:${(i * 47) % 360}deg" class="c${i % 6}"></i>`).join('');
    const face = typeof App !== 'undefined' && App.myFace ? App.myFace() : '';
    const openLv = S.cfg && S.cfg.open;
    const hop = next ? `<div class="rc-hop" aria-label="${lvName} 통과 · 다음 ${nextName}">
        <span class="rc-st done">${lvName}<i>★</i></span><span class="rc-arrow" aria-hidden="true">➜</span>
        <span class="rc-st next">${face ? `<span class="rc-face">${face}</span>` : ''}${nextName}${openLv ? '' : '<i class="rc-lock" aria-hidden="true">🔓</i>'}</span></div>` : '';
    const buttons = next
      ? `<button onclick="Session.exit('next')" class="big-btn big-go">${nextName} 가기 👉</button><button onclick="Session.exit('again')" class="big-btn big-alt">한 번 더</button>`
      : `<button onclick="Session.exit('again')" class="big-btn big-go">🔥 한 번 더</button>`;
    return `<div class="res-card res-clear bg-white p-4 rounded-2xl border border-gray-200 text-center">
      <div class="rc-conf" aria-hidden="true">${conf}</div>
      <div class="res-grid">
        <div class="res-left">
          <div class="rc-title">${lvName} CLEAR!</div>
          <div class="rc-pills">${pill('맞힌 문제', '⭕ ' + S.correct)}${pill('걸린 시간', '⏱ ' + mmss(dur), over ? 'rc-over' : '')}</div>
          ${note}
          <div id="sessGoal"></div>
          ${wrongsHTML(S.wrongs)}
        </div>
        <div class="res-right"><div id="sessBoss"></div></div>
      </div>
      <div class="res-btns rc-btns">${hop}${buttons}${back}</div>
    </div>`;
  }

  // 이미 통과한 레벨을 끝까지 다시 푼 판
  const buttons = `<button onclick="Session.exit('again')" class="big-btn big-go">🔥 한 번 더</button>`;
  return `<div class="res-card res-again bg-white p-4 rounded-2xl border border-gray-200 text-center">
    <div class="res-grid">
      <div class="res-left">
        <div class="res-line"><b class="t-main">잘했어요!</b><span class="t-ok">⭕ ${S.correct}</span><span class="t-no">❌ ${S.incorrect}</span><span class="${over ? 't-no' : 't-main'}">⏱ ${mmss(dur)}</span></div>
        ${over ? '<div class="mb-2 text-sm font-bold t-no">시간이 지났어요</div>' : ''}
        ${note}
        <div id="sessGoal"></div>
        ${wrongsHTML(S.wrongs)}
      </div>
      <div class="res-right"><div id="sessBoss"></div></div>
    </div>
    <div class="res-btns rc-btns flex flex-col gap-3">${buttons}
      <button onclick="Session.exit()" class="big-btn rc-home">목록으로</button></div>
  </div>`;
}

function showScore(S, r) {
  const v = document.getElementById('sessScore'), n = document.getElementById('sessScoreNote');
  if (!v || !n) return;
  v.textContent = r && r.displayScore != null ? `${r.displayScore}점` : '기록 없음';
  n.textContent = r ? (r.scoreRecorded ? '기록이 저장되었어요.' : (r.message || '')) : '저장 실패';
  if (S.failedOut && r && !r.isError && !r.pending) n.textContent = '푼 문제는 기록되었어요.';
  else if ((S.passedEarly || S.justPassed) && r && !r.isError && !r.pending) n.textContent = '';
  n.className = r && r.isError ? 'font-bold t-no'
              : r && r.pending ? 'font-bold text-amber-600'
              : r && r.scoreRecorded ? 'font-bold t-ok'
              : 'text-gray-500';
}

function showGoal(isChallenge, payload, r) {
  const box = document.getElementById('sessGoal');
  if (!box || !r || r.isError || !isChallenge || typeof App === 'undefined' || !App.goalJustDone) return;
  if (!App.goalJustDone(Object.assign({}, payload, { ts: r.ts || Date.now() }))) return;
  box.innerHTML = `<div class="goal-hit">🎯 <b>오늘 목표 달성!</b></div>`;
}

function coinHTML(b, ts) {
  if (!b.coins) return '';
  const run = b.coins.runs.filter(x => x.ts === ts)[0], kill = b.coins.kills.filter(k => k.ts === ts)[0];
  const parts = [];
  if (run && run.pass) parts.push(`통과 보상 ${run.pass}`);
  if (run && run.correct) parts.push(`맞힌 문제 보상 ${run.correct}`);
  if (kill) parts.push(`보스 처치 보상 ${Game.COIN_KILL}`);
  if (!parts.length) return '';
  const got = (run ? run.coins : 0) + (kill ? Game.COIN_KILL : 0);
  return `<div class="coin-hit"><span aria-hidden="true">🪙</span> <b>+${got}</b> 코인 <span class="boss-hit-why">(${parts.join(' + ')})</span> · 내 코인 ${Math.max(0, b.coins.total - ((typeof App !== 'undefined' && App.coinSpent) || 0))}</div>`;
}

function lastHitHTML(b, ts) {
  const me = String(App.studentNo), k = (b.kills || []).filter(x => x.by === me && x.ts === ts)[0];
  if (!k) return '';
  return `<div class="boss-last">👑 막타! ${k.pick === me
    ? '이번 교실 보상은 내가 골라요. 선생님께 말해요.'
    : `두 번 연속 막타라서 이번 보상은 <b>${k.pick}번</b> 친구가 골라요.`}</div>`;
}

function showBoss(isChallenge, r) {
  if (!r || !r.ts || !isChallenge) return;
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
    const bar = box.querySelector('.boss-hp i');
    if (bar) setTimeout(() => { bar.style.width = pct(hp) + '%'; }, 450);
  }).catch(e => console.warn('반 보스 표시 실패', e));
}

window.ResultUI = { wrongsHTML, finishHTML, showScore, showGoal, showBoss };
})();
