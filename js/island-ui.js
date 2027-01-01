/* island-ui.js — 반 공동 섬 전체 화면 · 섬 배경 · 구불길 SVG 징검다리 팝업 · 보스 체력 띠
 * 섬 구역/해금 계산은 island.js, 보스 계산은 game.js, 캐릭터 합성 그림은 figure-ui.js.
 */
(() => {
const L = () => window.Levels;
const escHTML = t => Utils.escHTML(t);

let islResize = null;

/** 반 보스 띠 (목록형 화면) — '오늘 할 것' 카드 위에 한 줄 */
function bossBandHTML(b, coinLeft) {
  const boss = b.boss, pct = Math.max(0, Math.min(100, (boss.hp / boss.max) * 100));
  return `<div class="boss-face" aria-hidden="true">${boss.icon}</div>
    <div class="boss-main">
      <div class="boss-k">우리 반 보스 · ${boss.stage}단계</div>
      <div class="boss-n">${boss.name}</div>
      <div class="boss-hp" role="img" aria-label="남은 체력 ${Game.fmt(boss.hp)} / ${boss.max}"><i style="width:${pct}%"></i></div>
      <div class="boss-num">남은 체력 <b>${Math.ceil(boss.hp)}</b> / ${boss.max}${b.mine.total > 0 ? ` · 내가 깎은 체력 ${Math.round(b.mine.total)}` : ''}</div>
      ${b.coins ? `<div class="coin-wallet" title="시작 선물 ${b.coins.gift} 포함"><span aria-hidden="true">🪙</span> 내 코인 <b>${coinLeft}</b></div>` : ''}
    </div>`;
}

function islandTopHTML(ctx) {
  const { state } = ctx;
  const b = state.boss, boss = b.boss, pct = Math.max(0, Math.min(100, (boss.hp / boss.max) * 100));
  return `<div class="ih-top">
    <div class="ih-hud-me">
      <button class="ih-me" type="button" data-act="avatar" aria-label="내 캐릭터">${FigureUI.myImg(state, 'av-face')}</button>
      <div class="ih-who"><b>${state.nick ? escHTML(state.nick) : state.studentNo + '번'}</b>${b.coins ? `<span class="ih-coin">🪙 ${ctx.coinLeft()}</span>` : ''}</div>
    </div>
    <div class="ih-hud-boss">
      <div class="ih-boss" role="img" aria-label="우리 반 보스 ${boss.name} 남은 체력 ${Math.ceil(boss.hp)} / ${boss.max}">
        <span class="ih-bicon" aria-hidden="true">${boss.icon}</span>
        <div class="ih-bmain"><div class="ih-bname">${boss.name}</div>
          <div class="ih-bline"><div class="boss-hp"><i style="width:${pct}%"></i></div><b class="ih-heart">❤️ ${Math.ceil(boss.hp)}</b></div></div>
      </div>
      <button class="ih-switch" type="button" onclick="App.backToStudents()" title="다른 번호로 바꾸기" aria-label="다른 번호로 바꾸기">🔢 다른 번호</button>
    </div>
  </div>`;
}

function islBoss(state) {
  const boss = state.boss && state.boss.boss;
  if (!boss) return null;
  return { icon: boss.icon, name: boss.name, hp: Math.ceil(boss.hp), pct: Math.max(0, Math.min(100, (boss.hp / boss.max) * 100)), art: Game.bossArt(boss.stage, false) };
}

function todayGoalChipHTML(ctx) {
  const { state } = ctx, Lv = L();
  if (!state.myRows) return '';
  const g = Lv.todayGoal(state.myRows, ctx.myStart(), DB.dateKey(new Date()), DB.scoreOf);
  if (!g) return '';
  if (g.passed || g.review.length || g.done) return `<div class="ih-goal done">✓ 오늘 목표 달성!</div>`;
  const txt = g.first ? (g.solved ? '1판 더 풀기' : '1판 풀기') : Lv.goalText(g.level, g.goal, true);
  return `<div class="ih-goal">🎯 오늘 목표 · ${txt}</div>`;
}

function todayGoHTML(ctx) {
  const next = ctx.todayLevels()[0] || null;
  if (!next) return `<div class="ih-go done">모든 레벨을 통과했어요! 🎉 구역을 눌러 다시 풀 수 있어요</div>`;
  return `<div class="ih-go-wrap">
    <button class="ih-go" type="button" data-act="today"><span class="ih-go-k">🔥 오늘 할 것</span>
      <b>${L().levelName(next)}</b> <span class="ih-go-l">${L().LEVEL_CONFIGS[next].label}</span></button>
    <button class="ih-go-info" type="button" data-act="todayInfo" title="예시 먼저 보기" aria-label="예시 먼저 보기">📖 예시</button>
  </div>`;
}

function bindIslandCommon(ctx, root) {
  const { state } = ctx;
  const av = root.querySelector('[data-act=avatar]');
  if (av) av.onclick = () => {
    if (!state.look || ShopUI.canEditLook()) { ShopUI.openAvatar(ctx, !state.look); return; }
    let tip = root.querySelector('.ih-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'ih-tip'; av.parentElement.appendChild(tip); }
    tip.textContent = '오늘 목표를 달성하면 캐릭터를 바꿀 수 있어요';
    clearTimeout(tip._t); tip._t = setTimeout(() => tip.remove(), 2500);
  };
  const sh = root.querySelector('[data-act=shop]');
  if (sh) { sh.onclick = () => ShopUI.openShop(ctx); sh.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ShopUI.openShop(ctx); } }; }
  const go = root.querySelector('[data-act=today]');
  if (go) go.onclick = () => {
    const next = ctx.todayLevels()[0];
    if (!next) return;
    if (L().isLevelUnlocked(next, state.progress.passed)) { state.level = next; ctx.startPractice('challenge'); }
    else ctx.selectLevel(next);
  };
  const info = root.querySelector('[data-act=todayInfo]');
  if (info) info.onclick = () => { const next = ctx.todayLevels()[0]; if (next) ctx.selectLevel(next); };
}

/** 섬 바탕 — 게임이 켜진 학생은 레벨 카드·문제 풀이·결과·상점 화면이 섬 위에 뜬 팝업처럼 보인다 */
function backdrop(on, state) {
  on = !!(on && state && state.studentNo && state.boss && window.Island);
  document.body.classList.toggle('on-isl', on);
  let bd = document.querySelector('body > .isl-backdrop');
  if (!on) { if (bd) bd.remove(); return; }
  if (bd) return;
  bd = document.createElement('div');
  bd.className = 'isl-backdrop'; bd.setAttribute('aria-hidden', 'true');
  bd.style.setProperty('--isl-bg', `url("${new URL(Island.BG.src, location.href).href}")`);
  document.body.prepend(bd);
}

/** 섬 입구 치우기 — 앱 카드(.app-shell)에 backdrop-filter 가 있어 body 에 붙인 요소를 정리한다 */
function dropHome() {
  document.querySelectorAll('body > .isl-home').forEach(e => e.remove());
  if (islResize) { window.removeEventListener('resize', islResize); islResize = null; }
}

function renderHome(ctx) {
  const { state } = ctx;
  const killed = state.boss.boss.killed, mine = ctx.currentTrack();
  const started = Island.startedTracks(state.progress.passed, L());
  const home = document.createElement('div');
  home.className = 'isl-home';
  home.style.setProperty('--isl-bg', `url("${new URL(Island.BG.src, location.href).href}")`);
  home.innerHTML = `${islandTopHTML(ctx)}
    <div class="ih-map">${Island.mapHTML(killed, { meTrack: mine, started, meImg: FigureUI.figHTML(state, ctx.myStart(), {}, 'isl-fig'), tap: true, shop: ctx.shopOpen(), boss: islBoss(state) })}</div>
    <div class="ih-bottom">
      <div class="ih-hud-left"><div class="ih-sum">🏝️ ${Island.reachSummary(mine, started)}</div>${todayGoalChipHTML(ctx)}</div>
      <div class="ih-hud-right">${todayGoHTML(ctx)}
        <div class="ih-links"><button type="button" onclick="App.backToStudents()">🔢 다른 번호</button></div>
      </div>
    </div>`;
  document.body.appendChild(home);
  bindIslandCommon(ctx, home);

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
    const enter = () => { state.islView = z.dataset.track; renderStones(ctx, home, z.dataset.track); };
    z.onclick = enter;
    z.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); } };
  });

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

/* ── 구불길 징검다리 SVG 경로 계산 ── */
function roadLanes(n, wide) { return wide ? (n <= 6 ? 1 : n <= 12 ? 2 : 3) : (n <= 4 ? 1 : n <= 10 ? 2 : n <= 16 ? 3 : 4); }

function roadLayout(n, W, H, wide) {
  const lanes = roadLanes(n, wide);
  const A = wide ? W : H, B = wide ? H : W;
  const endPad = lanes === 1 ? 70 : Math.min(130, A * .14), turn = endPad * .75;
  const sidePad = lanes === 1 ? B / 2 : Math.min(wide ? 88 : 60, B * (wide ? .26 : .16));
  const gap = lanes === 1 ? 0 : (B - 2 * sidePad) / (lanes - 1);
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

function renderStones(ctx, home, track) {
  const { state } = ctx, Lv = L();
  const tr = Lv.TRACKS[track], zone = Island.zoneOf(track), next = ctx.todayLevels()[0] || null;
  const passed = state.progress.passed, lvs = tr.levels;
  const isSkipped = lv => Lv.basicSkipped(ctx.myStart(), lv);
  const hereIdx = lvs.findIndex(lv => !passed[lv] && !isSkipped(lv) && Lv.isLevelUnlocked(lv, passed));
  const here = hereIdx === -1 ? null : lvs[hereIdx];
  const doneN = lvs.filter(lv => passed[lv] || isSkipped(lv)).length;

  home.querySelectorAll('.stone-pop').forEach(e => e.remove());
  const pop = document.createElement('div');
  pop.className = 'stone-pop';
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true');
  const page = document.createElement('div');
  page.className = 'stone-page road-page';
  pop.appendChild(page);
  const goal = here && next && Lv.trackOf(next) === track ? LevelUI.goalHTML(ctx, next) : '';

  const lockedHTML = () => {
    const first = lvs.find(lv => !passed[lv] && !isSkipped(lv));
    const prev = first && Lv.getPrevLevelInfo(first, state.progress);
    if (!first || !prev) return `<div class="road-name"><b>🏁 다 건넜어요!</b> 받침대를 누르면 다시 풀 수 있어요</div>`;
    return `<div class="road-name"><b>🔒 아직 잠겨 있어요</b> ${Lv.levelName(prev.level)}까지 통과하면 ${Lv.levelName(first)}부터 열려요</div>
      <button type="button" class="stone-start" data-act="gotoprev" data-lv="${prev.level}">👉 ${Lv.levelName(prev.level)} 보러 가기</button>`;
  };

  page.innerHTML = `
    <div class="stone-head">
      <button type="button" class="stone-back-wide" data-act="island">← 섬으로</button>
      <div class="stone-title">${zone ? `<img src="${Island.SRC[zone.id]}" alt="" draggable="false">` : ''}
        <div><b>${zone ? zone.no + ' ' + zone.name : tr.label}</b><span>${lvs.length}개 중 ${doneN}개 건넜어요${doneN ? ' ★' : ''}</span></div></div>
      <button type="button" class="stone-x" data-act="island" aria-label="섬으로 돌아가기">✕</button></div>
    <div class="road-board" aria-label="${zone ? zone.name : tr.label} 레벨 길"></div>
    <div class="road-info">${here
      ? `<div class="road-name"><b>${Lv.levelName(here)}</b> ${escHTML(Lv.LEVEL_CONFIGS[here].label)}${goal ? `<div class="road-goal">${goal}</div>` : ''}</div>
         <div class="road-acts"><button type="button" class="stone-info" data-act="info">📖 예시 보기</button><button type="button" class="stone-start" data-act="start">🔥 도전 시작</button></div>`
      : lockedHTML()}</div>`;
  home.appendChild(pop);

  const board = page.querySelector('.road-board');
  const close = () => { state.islView = null; pop.remove(); document.removeEventListener('keydown', onEsc); window.removeEventListener('resize', draw); };
  const onEsc = e => { if (!pop.isConnected) { document.removeEventListener('keydown', onEsc); return; } if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onEsc);
  page.querySelectorAll('[data-act=island]').forEach(b => { b.onclick = close; });
  const st = page.querySelector('[data-act=start]');
  if (st) st.onclick = () => { state.level = here; ctx.startPractice('challenge'); };
  const infoBtn = page.querySelector('[data-act=info]');
  if (infoBtn) infoBtn.onclick = () => ctx.selectLevel(here);
  const gp = page.querySelector('[data-act=gotoprev]');
  if (gp) gp.onclick = () => { const t = Lv.trackOf(gp.dataset.lv); if (t && t !== track) { pop.remove(); state.islView = t; renderStones(ctx, home, t); } else ctx.selectLevel(gp.dataset.lv); };
  pop.onclick = e => { if (e.target === pop) close(); };

  function draw() {
    if (!pop.isConnected) { window.removeEventListener('resize', draw); return; }
    const wide = board.clientWidth >= 520;
    board.className = `road-board lanes-${roadLanes(lvs.length, wide)}${wide ? '' : ' tall'}`;
    const W = board.clientWidth, H = board.clientHeight;
    if (!W || !H) return;
    const { d } = roadLayout(lvs.length, W, H, wide);
    board.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
      <path d="${d}" class="road-edge"/><path d="${d}" class="road-top"/><path d="${d}" class="road-mid"/></svg>`;
    const mid = board.querySelector('.road-mid'), len = mid.getTotalLength(), ext = wide ? 40 : 18, s0 = ext + 30, s1 = len - ext - 30;
    let html = '';
    lvs.forEach((lv, i) => {
      const t = lvs.length === 1 ? .5 : i / (lvs.length - 1), pt = mid.getPointAtLength(s0 + (s1 - s0) * t);
      const done = !!passed[lv], skipped = !done && isSkipped(lv), open = Lv.isLevelUnlocked(lv, passed);
      const cls = lv === here ? 'now' : done ? 'done' : skipped ? 'skip' : open ? 'open' : 'lock';
      const g = Lv.LEVEL_CONFIGS[lv].group;
      const newGroup = i > 0 && Lv.LEVEL_CONFIGS[lvs[i - 1]].group !== g || (i === 0 && lvs.some(x => Lv.LEVEL_CONFIGS[x].group !== g));
      html += `<div class="ped ${cls}" style="left:${pt.x.toFixed(1)}px;top:${pt.y.toFixed(1)}px">
        ${newGroup ? `<span class="ped-sign">${Lv.GROUP_LABELS[g] || ''}</span>` : ''}
        ${lv === here ? `<span class="stone-me">${FigureUI.myImg(state, 'av-face')}</span>` : ''}
        <button type="button" class="ped-cap" data-lv="${lv}" title="${escHTML(Lv.LEVEL_CONFIGS[lv].label)}">
          <span class="ped-n">${Lv.levelName(lv)}</span><i>${done ? '★' : skipped ? '⤼' : open ? '' : '🔒'}</i></button></div>`;
    });
    const e = mid.getPointAtLength(len);
    html += `<div class="ped-flag" style="left:${e.x.toFixed(1)}px;top:${e.y.toFixed(1)}px">🏁</div>`;
    board.insertAdjacentHTML('beforeend', html);
    board.querySelectorAll('.ped-cap').forEach(b => { b.onclick = () => ctx.selectLevel(b.dataset.lv); });
  }
  window.addEventListener('resize', draw);
  draw();
  requestAnimationFrame(draw);
}

window.IslandUI = { bossBandHTML, backdrop, dropHome, renderHome, renderStones, roadLanes, roadLayout };
})();
