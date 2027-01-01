/* level-ui.js — 오늘 목표 배지 · 목록형 레벨 화면 · 레벨 카드 · 예시 문제 렌더링
 * 단계 규칙은 levels.js, 섬 입구는 island-ui.js, 캐릭터/상점 버튼은 shop-ui.js.
 */
(() => {
const $ = id => document.getElementById(id);
const L = () => window.Levels;

/** 오늘 목표 한 줄 (선생님 결정 2026-11-24 — 카드의 숫자를 하나로) */
function goalHTML(ctx, next) {
  const { state } = ctx, Lv = L();
  if (!state.myRows) return '';
  const g = Lv.todayGoal(state.myRows, ctx.myStart(), DB.dateKey(new Date()), DB.scoreOf);
  if (!g) return '';
  const lv = g.level !== next ? `<b>${Lv.levelName(g.level)}</b> ` : '';
  if (g.passed) return `<div class="goal goal-done">✓ 오늘 목표 달성! <b>${Lv.levelName(g.level)}</b> 통과</div>`;
  if (g.review.length) return `<div class="goal goal-done">✓ 오늘 목표 달성! 복습 <b>${g.review.map(Lv.levelName).join(', ')}</b> 통과</div>`;
  if (g.done) {
    const how = g.first ? '1판 풀었어요' : `${g.prev}개 → ${g.best}개`;
    return `<div class="goal goal-done">✓ 오늘 목표 달성! (${how})</div>
      <div class="goal-sub">${lv}${Lv.goalText(g.level, g.need)}이면 통과예요. 더 해 봐요!</div>`;
  }
  if (g.first) {
    return `<div class="goal">오늘 목표: ${lv}<b>${g.solved ? '1판 더 풀기' : '1판 풀기'}</b></div>
      ${g.solved ? `<div class="goal-sub">판이 일찍 끝났어요. 오늘 ${g.solved}문제 풀었어요</div>` : ''}`;
  }
  return `<div class="goal">오늘 목표: ${lv}${Lv.goalText(g.level, g.goal, true)}</div>
    <div class="goal-sub">지난번 ${g.prev}개${g.solved ? ` · 오늘 최고 ${g.best}개` : ''}</div>`;
}

/** 오늘 할 것 화면 — 게임이 켜져 있으면 섬 입구(IslandUI), 아니면 목록형 레벨 칩 */
function renderLevelList(ctx) {
  const { state } = ctx, Lv = L();
  const container = $('levelList');
  container.innerHTML = '';
  IslandUI.dropHome();

  if (state.loadFailed) {
    const hasAny = Object.keys(state.bestScores).length > 0;
    const warn = document.createElement('div');
    warn.className = 'bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 text-sm text-amber-800 font-bold';
    warn.innerHTML = `⚠️ 기록을 불러오지 못했어요. ${hasAny ? '이 기기에 남아 있던 마지막 기록을 보여 주고 있어요.' : '잠겨 보여도 기록은 지워지지 않았어요.'}
      <button class="mt-2 w-full py-2 bg-amber-500 text-white rounded-xl font-bold hover:bg-amber-600 transition" onclick="App.retryLoadLevels()">🔄 다시 불러오기</button>`;
    container.appendChild(warn);
  }

  // 게임이 켜져 있으면 입구는 반 공동 섬 → 구역을 누르면 그 트랙 레벨이 징검다리로
  if (state.boss && window.Island && state.islView !== 'list') {
    const home = IslandUI.renderHome(ctx);
    if (state.islView && Lv.TRACKS[state.islView]) IslandUI.renderStones(ctx, home, state.islView);
    return;
  }

  if (state.boss) {
    if (window.Island) {
      const back = document.createElement('button');
      back.className = 'isl-back-btn'; back.type = 'button';
      back.innerHTML = '🏝️ 우리 반 섬으로';
      back.onclick = () => { state.islView = null; renderLevelList(ctx); window.scrollTo(0, 0); };
      container.appendChild(back);
    }
    const me = document.createElement('div');
    me.className = 'me-row';
    me.innerHTML = ShopUI.meRowHTML(ctx);
    const mb = me.querySelector('[data-act=avatar]');
    if (!mb.disabled) mb.onclick = () => ShopUI.openAvatar(ctx, !state.look);
    const sb = me.querySelector('[data-act=shop]');
    if (sb) sb.onclick = () => ShopUI.openShop(ctx);
    container.appendChild(me);
    const band = document.createElement('div');
    band.className = 'boss-band';
    band.innerHTML = IslandUI.bossBandHTML(state.boss, ctx.coinLeft());
    container.appendChild(band);
  }

  const today = ctx.todayLevels();
  const next = today[0] || null, second = today[1] || null;
  const card = document.createElement('div');
  card.className = 'next-card';
  if (next) {
    const cfg = Lv.LEVEL_CONFIGS[next];
    card.innerHTML = `<span class="next-k">오늘 할 것</span>
      ${goalHTML(ctx, next)}
      <button class="next-t" data-act="card"><b>${Lv.levelName(next)}</b>${cfg.label}</button>
      <button class="big-btn big-go" data-act="go">🔥 도전 시작</button>
      ${second ? `<button class="next-sub" data-act="second">그다음 <b>${Lv.levelName(second)}</b>${Lv.LEVEL_CONFIGS[second].label}</button>` : ''}`;
    card.querySelector('[data-act=card]').onclick = () => ctx.selectLevel(next);
    card.querySelector('[data-act=go]').onclick = () => { state.level = next; ctx.startPractice('challenge'); };
    if (second) card.querySelector('[data-act=second]').onclick = () => ctx.selectLevel(second);
  } else {
    card.innerHTML = `<span class="next-k">오늘 할 것</span>
      <div class="next-t">모든 레벨을 통과했어요! 🎉</div>
      <div class="text-sm font-bold t-main">아래에서 다시 풀고 싶은 레벨을 골라요.</div>`;
  }
  container.appendChild(card);

  const groupsOf = levels => {
    const groups = [];
    levels.forEach(lv => {
      const g = Lv.LEVEL_CONFIGS[lv].group;
      if (!groups.length || groups[groups.length - 1].key !== g) groups.push({ key: g, levels: [] });
      groups[groups.length - 1].levels.push(lv);
    });
    return groups;
  };
  const isSkipped = lv => Lv.basicSkipped(ctx.myStart(), lv);
  const isDone = lv => !!state.progress.passed[lv] || isSkipped(lv);
  const groupEl = g => {
    const done = g.levels.filter(isDone).length;
    const el = document.createElement('div');
    el.className = 'lv-grp';
    el.innerHTML = `<div class="lv-gh"><span>${Lv.GROUP_LABELS[g.key]}</span><span>${done}/${g.levels.length}</span></div><div class="lv-chips"></div>`;
    const chips = el.querySelector('.lv-chips');
    g.levels.forEach(lv => {
      const passed = !!state.progress.passed[lv];
      const skipped = !passed && isSkipped(lv);
      const unlocked = Lv.isLevelUnlocked(lv, state.progress.passed);
      const b = document.createElement('button');
      b.className = 'lv-chip ' + (lv === next ? 'now' : passed ? 'done' : skipped ? 'skip' : unlocked ? '' : 'lock');
      b.textContent = Lv.levelName(lv) + (passed ? ' ✓' : skipped ? ' ⤼' : unlocked ? '' : ' 🔒');
      b.title = Lv.LEVEL_CONFIGS[lv].label + (skipped ? ' (시작점 앞 — 건너뛰어도 돼요)' : '');
      b.onclick = () => ctx.selectLevel(lv);
      chips.appendChild(b);
    });
    return el;
  };

  const cur = ctx.currentTrack();
  Lv.TRACK_KEYS.filter(t => !cur || t === cur || Lv.TRACKS[t].extra).forEach(t => {
    const tr = Lv.TRACKS[t];
    const head = document.createElement('div');
    head.className = 'lv-track';
    head.textContent = `${tr.letter}. ${tr.label}` + (tr.open ? ' · 언제든 풀 수 있어요' : '');
    container.appendChild(head);
    const groups = groupsOf(tr.levels);
    const finished = tr.extra ? [] : groups.filter(g => g.levels.every(isDone));
    groups.filter(g => !finished.includes(g)).forEach(g => container.appendChild(groupEl(g)));
    if (finished.length) {
      const fold = document.createElement('details');
      fold.className = 'lv-fold';
      const first = finished[0].levels[0], lastG = finished[finished.length - 1];
      const last = lastG.levels[lastG.levels.length - 1];
      fold.innerHTML = `<summary>끝낸 레벨 ${Lv.levelName(first)}${last !== first ? '~' + Lv.levelName(last) : ''} 보기</summary><div></div>`;
      finished.forEach(g => fold.lastElementChild.appendChild(groupEl(g)));
      container.appendChild(fold);
    }
  });
}

/** 4지선다·숫자입력 레벨은 문제 하나를 만들어 정답과 함께 보여 준다. 과정형은 풀이 순서를 안내 */
function exampleHTML(lv, cfg) {
  if (cfg.engine === 'frac') {
    const op = cfg.op || '';
    const flow = op === 'common-steps' ? ['최소공배수', '첫째 분수 통분', '둘째 분수 통분']
      : /^diff-/.test(op) ? ['통분', '계산', '약분·답']
      : /^mixed-(add|sub)$/.test(op) ? ['가분수로', '통분', '계산', '약분·답']
      : null;                                         // 곱셈 과정형은 레벨마다 순서가 달라 안내하지 않는다
    if (!flow) return '';
    return `<div class="ex-box ex-steps"><span class="ex-lbl">풀이 순서</span>
      <div class="ex-flow">${flow.map(s => `<span class="ex-step">${s}</span>`).join('<span class="ex-arr">➜</span>')}</div>
      <div class="ex-ans">단계마다 한 칸씩 채워 풀어요</div></div>`;
  }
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

/** 레벨 카드 — 이름 · 짧은 설명 · 푼 예시 하나 · 최근 문제 점 · 도전 버튼 */
function renderLevelCard(ctx, lv) {
  const { state } = ctx, Lv = L();
  state.level = lv;
  const cfg = Lv.LEVEL_CONFIGS[lv];
  $('modeLevel').textContent = Lv.levelName(lv);
  const trEl = $('modeTrack');
  if (trEl) {
    const trKey = Lv.trackOf(lv), zone = window.Island && Island.zoneOf ? Island.zoneOf(trKey) : null;
    trEl.textContent = zone ? `${zone.no} ${zone.name}` : (Lv.TRACKS[trKey] ? Lv.TRACKS[trKey].label : '');
  }
  $('modeTitle').textContent = cfg.label;
  $('modeDesc').textContent = cfg.desc;
  $('modeExample').innerHTML = exampleHTML(lv, cfg);

  const unlocked = Lv.isLevelUnlocked(lv, state.progress.passed);
  const passed = !!state.progress.passed[lv];
  $('modeWindow').innerHTML = unlocked ? Session.windowHTML(lv, state.progress.recent[lv] || [], passed) : '';
  const btn = $('challengeBtn');
  if (unlocked) {
    btn.disabled = false;
    btn.onclick = () => ctx.startPractice('challenge');
    btn.className = 'big-btn big-go';
    btn.innerHTML = `🔥 도전 (${cfg.chalQ}문제)`;
  } else {
    const prev = Lv.getPrevLevelInfo(lv, state.progress);
    btn.disabled = true;
    btn.onclick = null;
    btn.className = 'big-btn big-lock';
    btn.innerHTML = `🔒 ${Lv.levelName(prev.level)} 먼저 통과해요<small>${Lv.levelName(prev.level)} 도전 최근 ${prev.size}문제 중 ${prev.need}개 · 지금 ${prev.correct}개</small>`;
  }
  ctx.only('modeSelection');
}

window.LevelUI = { goalHTML, renderLevelList, renderLevelCard, exampleHTML };
})();
