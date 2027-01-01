/* island-ui.js — 하늘섬 첫 화면 · 섬 배경 · 꽃밭 물길 징검다리 · 보스 체력 띠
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
  return `<div class="ih-top">
    <button class="ih-me" type="button" data-act="avatar" aria-label="내 캐릭터">${FigureUI.myImg(state, 'av-face')}</button>
    <div class="ih-chip ih-who"><b>${state.nick ? escHTML(state.nick) : state.studentNo + '번'}</b>${state.boss.coins ? `<span class="ih-coin">🪙 ${ctx.coinLeft()}</span>` : ''}</div>
    ${todayGoalChipHTML(ctx)}
    <button class="ih-chip ih-switch" type="button" onclick="App.backToStudents()" aria-label="다른 번호로 바꾸기">🔢 다른 번호</button>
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
  if (g.passed || g.review.length || g.done) return `<div class="ih-chip ih-goal done">✓ 오늘 목표 달성!</div>`;
  const txt = g.first ? (g.solved ? '1판 더 풀기' : '1판 풀기') : Lv.goalText(g.level, g.goal, true);
  return `<div class="ih-chip ih-goal">🎯 오늘 목표 · ${txt}</div>`;
}

function todayGoHTML(ctx) {
  const next = ctx.todayLevels()[0] || null;
  if (!next) return `<div class="ih-chip ih-alldone">모든 레벨을 통과했어요! 🎉 섬을 눌러 다시 풀 수 있어요</div>`;
  return `<button class="ih-go-info" type="button" data-act="todayInfo" title="예시 먼저 보기" aria-label="예시 먼저 보기">📖 예시</button>
    <button class="ih-go" type="button" data-act="today"><i aria-hidden="true">▶</i><span>오늘의 모험 ${L().levelName(next)}<small>${L().LEVEL_CONFIGS[next].label}</small></span></button>`;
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
  document.body.prepend(bd);
}

/** 섬 입구 치우기 — 앱 카드(.app-shell)에 backdrop-filter 가 있어 body 에 붙인 요소를 정리한다 */
function dropHome() {
  document.querySelectorAll('body > .isl-home').forEach(e => e.remove());
  if (islResize) { window.removeEventListener('resize', islResize); islResize = null; }
}

function renderHome(ctx) {
  const { state } = ctx, Lv = L(), passed = state.progress.passed;
  const mine = ctx.currentTrack(), lvs = mine ? Lv.TRACKS[mine].levels : [];
  const doneN = lvs.filter(lv => passed[lv] || Lv.basicSkipped(ctx.myStart(), lv)).length;
  const home = document.createElement('div');
  home.className = 'isl-home';
  home.innerHTML = `<div class="sk-rays" aria-hidden="true"></div><div class="sk-scene"></div>${islandTopHTML(ctx)}<div class="ih-bottom">${todayGoHTML(ctx)}</div>`;
  document.body.appendChild(home);
  bindIslandCommon(ctx, home);
  const scene = home.querySelector('.sk-scene');

  const press = el => {
    if (el.dataset.track) { state.islView = el.dataset.track; renderStones(ctx, home, el.dataset.track); return; }
    if (el.dataset.act === 'shop') { ShopUI.openShop(ctx); return; }
    home.querySelectorAll('.isl-lock-tip').forEach(t => t.remove());
    const tip = document.createElement('span'); tip.className = 'isl-lock-tip'; tip.textContent = '🔒 ' + el.dataset.lock;
    el.appendChild(tip); setTimeout(() => tip.remove(), 2500);
  };
  scene.onclick = e => { const el = e.target.closest('.tap'); if (el) press(el); };
  scene.onkeydown = e => { if (e.key !== 'Enter' && e.key !== ' ') return; const el = e.target.closest('.tap'); if (el) { e.preventDefault(); press(el); } };

  let shape = '';
  const fit = () => {
    if (!home.isConnected) return;
    const W = window.innerWidth, H = window.innerHeight, next = W / H >= 1.2 ? 'wide' : 'tall', lay = SkyIsland.LAYOUT[next];
    if (shape !== next) {
      shape = next;
      home.classList.toggle('wide', next === 'wide');
      scene.innerHTML = SkyIsland.html({ tall: next === 'tall', track: mine, started: Island.startedTracks(passed, Lv), part: lvs.length ? doneN / lvs.length : 1,
        meImg: FigureUI.figHTML(state, ctx.myStart(), {}, 'isl-fig'), shop: ctx.shopOpen(), boss: islBoss(state), killed: state.boss.boss.killed });
    }
    // 가로 화면은 높이에 맞춰 줄이되 세로가 남으면 섬 사이를 벌려 채운다
    const k = Math.min(W / lay.W, H / (lay.H * (next === 'wide' ? 1 : .86)));
    scene.style.width = lay.W + 'px'; scene.style.height = H / k + 'px';
    scene.style.transform = `translateX(${(W - lay.W * k) / 2}px) scale(${k})`;
  };
  islResize = fit;
  window.addEventListener('resize', fit);
  fit();
  return home;
}

/* ── 꽃밭 물길 징검다리 (선생님 결정 2027-01-01, 징검다리 B안) ── */
/** 물길 줄 수 — 크롬북은 1~3줄, 세로 화면은 한 줄에 돌 4개쯤 */
function roadLanes(n, wide) { return wide ? (n <= 6 ? 1 : n <= 12 ? 2 : 3) : Math.max(2, Math.ceil(n / 4)); }

/** 물길 모양: { d 경로, size 돌 너비, dir 마지막 줄 방향(1 오른쪽, -1 왼쪽), bw 끝 건물 너비, lanes 줄 수 }. 위쪽 이름표·아래쪽 시작 버튼 자리는 비워 둔다 */
function roadLayout(n, W, H, wide) {
  const lanes = roadLanes(n, wide), dir = lanes % 2 ? 1 : -1;
  const top = wide ? 205 : 190, bottom = H - (lanes === 1 ? H * .42 : wide ? (lanes === 2 ? 200 : 112) : 190);
  const gap = lanes > 1 ? (bottom - top) / (lanes - 1) : 0, pad = wide ? 125 : 62, turn = pad * (wide ? .8 : .45);
  const size = wide ? (lanes === 1 ? 122 * Math.min(1, W / 1366) : 92 * Math.min(1, W / 1200)) : Math.min(66, gap * .66), bw = size * (wide ? 2.35 : 1.7), q = v => v.toFixed(1);
  let d = `M-40 ${q(lanes === 1 ? bottom : top + 8)}`;
  for (let r = 0; r < lanes; r++) {
    const fwd = r % 2 === 0, y = lanes === 1 ? bottom : top + r * gap, x0 = fwd ? pad : W - pad;
    let x1 = fwd ? W - pad : pad;
    if (r === lanes - 1) x1 = lanes === 1 ? W - bw * .95 : fwd ? (wide ? W - 430 - bw * .92 : W * .66) : W * (wide ? .2 : .34);   // 끝에는 구역 건물이 선다
    const k = lanes === 1 ? 3 : wide ? 2 : 1, amp = lanes === 1 ? 62 : Math.min(26, gap * .15);
    if (r === 0) d += ` L${q(x0 - 30)} ${q(y)}`;
    for (let i = 0; i < k; i++) {
      const a = x0 + (x1 - x0) * i / k, b = x0 + (x1 - x0) * (i + 1) / k, w = (i % 2 ? 1 : -1) * amp;
      d += ` ${r === 0 && i === 0 ? `L${q(a)} ${q(y)} ` : ''}C${q(a + (b - a) * .35)} ${q(y + w)} ${q(a + (b - a) * .65)} ${q(y + w)} ${q(b)} ${q(y)}`;
    }
    if (r < lanes - 1) { const t = fwd ? turn : -turn; d += ` C${q(x1 + t)} ${q(y)} ${q(x1 + t)} ${q(y + gap)} ${q(x1)} ${q(y + gap)}`; }
  }
  return { d, size, dir, bw, lanes };
}

const STONE = { now: 'stone_now', done: 'stone_done', skip: 'stone_done', open: 'stone_open', lock: 'stone_lock' };
// 물길 옆 꽃밭 장식 — 빈 풀밭을 찾아 앞에서부터 놓는다: [그림, 너비]
const FLOWERS = [['isl_sakura', 108], ['isl_prop_fountain', 108], ['isl_prop_swing', 100], ['isl_sakura', 88], ['isl_prop_lamp', 92], ['isl_prop_post', 84], ['isl_sakura', 96]];

/* 구역마다 다른 땅(2027-01-01, 뮤즈·피클 사례 조사에서) — ground 땅 색(풀밭 그림의 밝기는 그대로 두고 색만 입힌다, 없으면 봄 풀밭) · veil 그 위에 덮는 얇은 색
 * · bank [그늘, 둑, 둑 무늬, 모래] · water [깊은 물, 얕은 물] · dots 땅에 흩뿌리는 작은 그림 색 · kind 그 모양 · night 밤 */
const LAND = {
  basic:   { bank: ['#6f9d20', '#c9a36a', '#a88958', '#eadfae'], water: ['#2f9fd6', '#58c6ec'], kind: 'flower', dots: ['#ffffff', '#ffe27a'] },
  frac:    { ground: '#5fc46a', bank: ['#2f8a4a', '#e7a9bf', '#c97f9b', '#ffe6ee'], water: ['#25a9b8', '#62d9dc'], kind: 'flower', dots: ['#ff9ec4', '#ffffff', '#ffd1e3'] },
  fmul:    { ground: '#8fc7f2', bank: ['#5b93c9', '#ffffff', '#cfe2f5', '#eef7ff'], water: ['#5b8df0', '#8fc0ff'], kind: 'puff', dots: ['#ffffff', '#f3f9ff'] },
  dmul:    { ground: '#f0c987', veil: 'rgba(255,236,190,.5)', bank: ['#c9975a', '#fff3d6', '#dfc08a', '#fffaf0'], water: ['#1298c9', '#3fd0e0'], kind: 'star', dots: ['#ff8f6b', '#ffffff', '#ffc2a8'] },
  area:    { ground: '#b9a2ea', bank: ['#7a62b8', '#d8d4e6', '#a9a2c4', '#f3f0fb'], water: ['#4a7fe0', '#86b4ff'], kind: 'flower', dots: ['#ffffff', '#ffe27a', '#8d6ae0'] },
  review:  { ground: '#4f9a5a', bank: ['#2b6238', '#a9794a', '#7d5630', '#e2c79a'], water: ['#1f8fb0', '#4fc3d0'], kind: 'flower', dots: ['#ffb84d', '#fff3d0'] },
  review2: { ground: '#4a4f9e', veil: 'rgba(24,26,92,.62)', bank: ['#23265c', '#8a7bd0', '#6355ab', '#cfc4ff'], water: ['#3a56c8', '#6f8cf2'], kind: 'glow', dots: ['#ffe98a', '#fff7cf'], night: true }
};
/** 작은 꽃·불가사리·구름·반딧불 하나 (svg 조각) */
function bitSVG(kind, x, y, r, c) {
  const at = `transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"`;
  if (kind === 'puff') return `<g ${at} fill="${c}" opacity=".8"><ellipse rx="${r * 2.4}" ry="${r}"/><circle cx="${-r * .6}" cy="${-r * .7}" r="${r}"/><circle cx="${r * .8}" cy="${-r * .5}" r="${r * .8}"/></g>`;
  if (kind === 'glow') return `<g ${at} fill="${c}"><circle r="${r * 1.9}" opacity=".22"/><circle r="${r * .6}"/></g>`;
  if (kind === 'star') return `<path ${at} style="fill:${c}" d="${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const a = i * Math.PI / 5 + x, q = i % 2 ? r * .5 : r * 1.3; return `${i ? 'L' : 'M'}${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`; }).join('')}Z"/>`;
  return `<g ${at}>${[0, 1, 2, 3, 4].map(i => `<circle cx="${(Math.cos(i * 1.257) * r * .8).toFixed(1)}" cy="${(Math.sin(i * 1.257) * r * .8).toFixed(1)}" r="${(r * .62).toFixed(1)}" fill="${c}"/>`).join('')}<circle r="${(r * .5).toFixed(1)}" fill="#ffc933"/></g>`;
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
  page.className = 'road-page';
  pop.appendChild(page);
  const lockedHTML = () => {
    const first = lvs.find(lv => !passed[lv] && !isSkipped(lv));
    const prev = first && Lv.getPrevLevelInfo(first, state.progress);
    if (!first || !prev) return `<div class="ih-chip road-name">🏁 다 건넜어요! 돌을 누르면 다시 풀 수 있어요</div>`;
    return `<div class="ih-chip road-name">🔒 ${Lv.levelName(prev.level)}까지 통과하면 ${Lv.levelName(first)}부터 열려요</div>
      <button type="button" class="ih-go" data-act="gotoprev" data-lv="${prev.level}"><span>👉 ${Lv.levelName(prev.level)} 보러 가기</span></button>`;
  };

  page.innerHTML = `
    <div class="road-board" aria-label="${zone ? zone.name : tr.label} 레벨 길"></div>
    <div class="ih-top road-head">
      <button type="button" class="ih-chip" data-act="island">← 섬으로</button>
      <div class="road-title">${zone ? `<b>${zone.no}</b>${zone.name}` : tr.label}</div>
      ${here && next && Lv.trackOf(next) === track ? todayGoalChipHTML(ctx) : ''}
      <div class="ih-chip road-count" aria-label="${lvs.length}개 중 ${doneN}개 건넜어요">★ ${doneN} / ${lvs.length}</div></div>
    <div class="ih-bottom road-info${here ? '' : ' shut'}">${here
      ? `<button type="button" class="ih-go-info" data-act="info">📖 예시</button>
         <button type="button" class="ih-go" data-act="start"><i aria-hidden="true">▶</i><span>${Lv.levelName(here)} 도전!<small>${escHTML(Lv.LEVEL_CONFIGS[here].label)}</small></span></button>`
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

  function draw() {
    if (!pop.isConnected) { window.removeEventListener('resize', draw); return; }
    const W = board.clientWidth, H = board.clientHeight;
    if (!W || !H) return;
    const wide = W >= 700, { d, size, dir, bw, lanes } = roadLayout(lvs.length, W, H, wide), k = Math.max(W / 1366, H / 641);
    const land = LAND[track] || LAND.basic;
    board.className = `road-board${wide ? '' : ' tall'}${land.night ? ' night' : ''}`;
    board.style.backgroundColor = land.ground || ''; board.style.backgroundBlendMode = land.ground ? 'normal, luminosity' : '';
    board.style.setProperty('--st', size + 'px');
    // 풀밭 바탕 = 봄 섬 그림의 풀밭 부분만 크게
    board.style.backgroundImage = `linear-gradient(${land.veil || 'transparent'}, ${land.veil || 'transparent'}), url("${Island.BG.src}")`;
    board.style.backgroundSize = `${2700 * k}px auto`;
    board.style.backgroundPosition = `${(W - 1366 * k) / 2 - 700 * k}px ${(H - 641 * k) / 2 - 900 * k}px`;
    const layer = (c, w, more) => `<path d="${d}" stroke="${c}" stroke-width="${(size * w).toFixed(0)}" ${more || ''}/>`;
    board.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
      <g class="road-bits"></g>${layer(land.bank[0], 1.13, 'stroke-opacity=".55" transform="translate(0 9)"')}${layer(land.bank[1], 1.04)}${layer(land.bank[2], 1.04, 'stroke-dasharray="3 30" stroke-linecap="butt"')}${layer(land.bank[3], .89)}${layer(land.water[0], .78)}${layer(land.water[1], .6)}
      <g class="road-bloom"></g><path d="${d}" class="road-mid"/></svg>`;
    const mid = board.querySelector('.road-mid'), len = mid.getTotalLength(), s0 = wide ? (lanes === 1 ? 235 : 155) : 92, s1 = len - size * .75;
    let html = '';
    const taken = [[0, 0, W, wide ? 84 : 120], [W - 430, H - 150, 430, 150]];   // 놓으면 안 되는 칸 [x, y, 너비, 높이]
    for (let t = 0; t <= len; t += 30) { const p = mid.getPointAtLength(t); taken.push([p.x - size * .5, p.y - size * .55, size, size * 1.1]); }
    // 물결 — 길을 따라 반짝이는 흰 줄(투명도만 움직여 크롬북에서도 가볍다)
    for (let i = 0, n = Math.round(len / 130); i < n; i++) {
      const t = (i + .5) / n * len, p = mid.getPointAtLength(t), e = mid.getPointAtLength(Math.min(len, t + 4)), a = Math.atan2(e.y - p.y, e.x - p.x) * 180 / Math.PI;
      html += `<i class="road-glint" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px;transform:rotate(${a.toFixed(0)}deg) translateY(${(i % 2 ? .22 : -.24) * size}px);animation-delay:${-i * .45}s"></i>`;
    }
    // 땅에 흩뿌린 작은 그림 + 건너온 만큼 물가에 피는 꽃(Pikmin Bloom 처럼 '내가 만든 길')
    let sd = 11; const rn = () => (sd = sd * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(rn() * a.length)];
    let bits = '', bloom = '';
    for (let i = 0, n = Math.round(W * H / 11000); i < n; i++) bits += bitSVG(land.kind, rn() * W, 60 + rn() * (H - 60), (3.5 + rn() * 3) * (wide ? 1 : .8), pick(land.dots));
    const lastDone = lvs.reduce((m, lv, i) => (passed[lv] || isSkipped(lv) ? i : m), -1);
    const reach = lastDone < 0 ? 0 : lastDone === lvs.length - 1 ? len : s0 + (s1 - s0) * (lastDone + .5) / Math.max(1, lvs.length - 1);
    for (let t = 6, i = 0; t < reach; t += size * .13, i++) {
      const p = mid.getPointAtLength(t), e = mid.getPointAtLength(Math.min(len, t + 3)), a = Math.atan2(e.y - p.y, e.x - p.x) + Math.PI / 2, o = (i % 2 ? 1 : -1) * size * (.47 + rn() * .2);
      bloom += bitSVG('flower', p.x + Math.cos(a) * o, p.y + Math.sin(a) * o, size * (.05 + rn() * .045), pick(['#ff7fb0', '#ffffff', '#ffd43b', '#b58cff', '#ff9b5e']));
    }
    board.querySelector('.road-bits').innerHTML = bits; board.querySelector('.road-bloom').innerHTML = bloom;
    const signs = [];
    let prevY = 0;
    lvs.forEach((lv, i) => {
      const t = lvs.length === 1 ? .5 : i / (lvs.length - 1), pt = mid.getPointAtLength(s0 + (s1 - s0) * t);
      const done = !!passed[lv], skipped = !done && isSkipped(lv), open = Lv.isLevelUnlocked(lv, passed);
      const cls = lv === here ? 'now' : done ? 'done' : skipped ? 'skip' : open ? 'open' : 'lock';
      const g = Lv.LEVEL_CONFIGS[lv].group;
      const newGroup = i > 0 && Lv.LEVEL_CONFIGS[lvs[i - 1]].group !== g || (i === 0 && lvs.some(x => Lv.LEVEL_CONFIGS[x].group !== g));
      const sign = wide && newGroup ? Lv.GROUP_LABELS[g] || '' : '', half = 20 + sign.length * 6, push = Math.max(half, Math.min(W - half, pt.x)) - pt.x, far = Math.abs(push) > 15 && i > 0 && Math.abs(pt.y - prevY) > size * .55, sx = far ? Math.sign(push) * (half + size * .6) : push;
      let up = far ? -size * .42 - 18 : Math.abs(push) > 15 ? 32 : 0;   // 화면 끝에서 안으로 밀린 이름표는 옆 돌을 피해 위로, 굽이에 선 돌의 것은 굽이 안쪽으로, 앞 이름표와 겹치면 한 칸 위로
      if (sign) {
        const box = () => [pt.x + sx - half, pt.y - size * .42 - 36 - up, half * 2 + (cls === 'now' ? half * 1.6 : 0), 40];
        if (signs.some(b => { const c = box(); return c[0] < b[0] + b[2] && b[0] < c[0] + c[2] && c[1] < b[1] + b[3] && b[1] < c[1] + c[3]; })) up = 38;
        signs.push(box()); taken.push(box());
      }
      if (cls === 'now') taken.push([pt.x - size, pt.y - size * 1.4, size * 2, size * 1.6]);
      html += `<div class="ped ${cls}" style="left:${pt.x.toFixed(1)}px;top:${pt.y.toFixed(1)}px">
        ${sign ? `<span class="ped-sign" style="--sx:${sx.toFixed(0)}px;--up:${up}px">${sign}</span>` : ''}
        ${cls === 'now' ? '<i class="ped-beam" aria-hidden="true"></i>' : ''}<button type="button" class="ped-cap" data-lv="${lv}" title="${escHTML(Lv.LEVEL_CONFIGS[lv].label)}" aria-label="${Lv.levelName(lv)} ${escHTML(Lv.LEVEL_CONFIGS[lv].label)}${done ? ' 통과' : open || skipped ? '' : ' 잠김'}">
          <img src="${SkyIsland.SRC[STONE[cls]]}" alt="" draggable="false"><span class="ped-n">${Lv.levelName(lv)}${done ? '<i>★</i>' : skipped ? '<i>⤼</i>' : ''}</span></button>
        ${lv === here ? `<span class="ped-me" style="left:${Math.max(-1.12 * size, 4 - pt.x).toFixed(0)}px">${FigureUI.figHTML(state, ctx.myStart(), {}, 'isl-fig')}</span>` : ''}</div>`;
      prevY = pt.y;
    });
    // 물길 끝 = 구역 건물
    const e = mid.getPointAtLength(len), bx = Math.max(4, Math.min(W - bw - 4, e.x + dir * bw * .42 - bw / 2));
    if (zone) html += `<img class="road-end" src="${Island.SRC[zone.id]}" alt="" draggable="false" style="left:${bx.toFixed(0)}px;bottom:${(H - e.y - size * .75).toFixed(0)}px;width:${bw.toFixed(0)}px">`;
    taken.push([bx, e.y + size * .75 - bw * 1.15, bw, bw * 1.15]);
    // 꽃밭 장식: 물길·이름표와 겹치지 않는 첫 자리에
    const placed = new Set();
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    [1, .72].forEach(z => FLOWERS.forEach(([id, w0], n) => {
      if (placed.has(n)) return;
      const w = w0 * z * (wide ? 1 : .62), h = w * (id === 'isl_sakura' ? 1.3 : 1);
      for (let i = 0; i < 160; i++) {
        const x = rnd() * (W - w), y = 80 + rnd() * (H - h - 90);
        if (taken.some(b => x < b[0] + b[2] && b[0] < x + w && y + h * .12 < b[1] + b[3] && b[1] < y + h)) continue;
        taken.push([x - 90, y - 20, w + 180, h + 40]);
        html += `<img class="road-deco" src="${Island.SRC[id]}" alt="" draggable="false" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;width:${w.toFixed(0)}px">`;
        placed.add(n);
        break;
      }
    }));
    board.insertAdjacentHTML('beforeend', html);
    board.querySelectorAll('.ped-cap').forEach(b => { b.onclick = () => ctx.selectLevel(b.dataset.lv); });
  }
  window.addEventListener('resize', draw);
  draw();
  requestAnimationFrame(draw);
}

window.IslandUI = { bossBandHTML, backdrop, dropHome, renderHome, renderStones, roadLanes, roadLayout };
})();
