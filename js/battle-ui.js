/* battle-ui.js — 반 배틀 화면 (학생: 참가·대기·문제·결과 / 교사: 열기·시작·TV 순위)
 * 계산은 battle.js, 저장은 db.js. 규칙 요약은 battle.js 머리말.
 * 학생 화면의 배틀 알림·대기·결과는 화면 위에 뜨는 팝업(.bt-pop)이다. 문제 풀이는 평소 문제 화면(practiceArea)에서 mode 'battle' 로 푼다.
 */
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const MEDAL = ['🥇', '🥈', '🥉'];

/* ═══ 학생 ═══ */
const st = { code: null, no: null, battle: null, unwatch: null, joined: '', playing: '', ended: '', dismissed: '', seen: '',
             score: null, sendT: 0, sendTimer: null, endTs: 0,
             // 게임 느낌 B(2026-12-21): 대기실 친구 얼굴(unE·entries·who), 시작 3-2-1(waited·cd)
             unE: null, eid: '', entries: [], who: {}, waited: '', cd: '', cdTimer: null };

function studentWatch(code, no) {
  if (st.code === code && st.no === String(no) && st.unwatch) return;
  stop();
  st.code = code; st.no = String(no);
  // 듣기가 끊기면(규칙 배포 전에 연 화면·인터넷 끊김) 5초 뒤 다시 듣는다 — 끊긴 채로 두면 배틀이 열려도 학생 화면에 안 뜬다
  st.unwatch = DB.watchBattle(code, b => { st.battle = b; studentPaint(); }, () => {
    st.unwatch = null;
    setTimeout(() => { if (st.code === code && st.no === String(no) && !st.unwatch) studentWatch(code, no); }, 5000);
  });
}
function stop() {
  if (st.unwatch) { try { st.unwatch(); } catch (e) {} }
  clearTimeout(st.sendTimer); clearTimeout(st.cdTimer); stopEntries();
  Object.assign(st, { code: null, no: null, battle: null, unwatch: null, joined: '', playing: '', ended: '', final: '', score: null, waited: '', cd: '' });
  pop(''); notice(null);
}
/** 화면 위 팝업 — html 이 비면 닫는다 */
function pop(html) {
  let el = $('btPop');
  if (!html) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'btPop'; el.className = 'bt-pop'; document.body.appendChild(el); }
  el.innerHTML = `<div class="bt-pop-box">${html}</div>`;
}
const levelLine = b => `<b>${esc(Levels.levelName(b.level))}</b> ${esc((Levels.LEVEL_CONFIGS[b.level] || {}).label || '')} · ${b.minutes}분`;

/** 대기실에서만 — 들어온 친구들 얼굴(번호·캐릭터). 점수·순위는 안 보여 준다 */
function watchEntries(b) {
  if (st.eid === b.id && st.unE) return;
  stopEntries();
  st.eid = b.id;
  st.unE = DB.watchBattleEntries(st.code, b.id, l => { st.entries = l || []; if (st.battle && st.battle.state === 'open' && st.joined === st.battle.id) studentPaint(); }, () => { st.unE = null; st.eid = ''; });
  DB.loadWalletDocs(st.code).then(ws => {
    const who = {};
    (ws || []).forEach(w => { who[String(w.studentNo)] = { look: w.look, cst: w.equip && w.equip.c }; });
    st.who = who; if (st.battle && st.battle.state === 'open' && st.joined === st.battle.id) studentPaint();
  }).catch(() => {});
}
function stopEntries() { if (st.unE) { try { st.unE(); } catch (e) {} } st.unE = null; st.eid = ''; st.entries = []; }
function lobbyHTML() {
  const nos = [...new Set(st.entries.map(e => String(e.no || e.studentNo || '')).filter(Boolean))]
    .sort((a, b) => (a === st.no ? -1 : b === st.no ? 1 : Number(a) - Number(b)));
  if (!nos.length) return '';
  const face = no => { const w = st.who[no]; return w && w.look ? Avatar.img(w.look, 'av-face', w.cst) : '🙂'; };
  return `<div class="bt-lobby"><div class="bt-lobby-n">들어온 친구 <b>${nos.length}명</b></div>
    <div class="bt-lobby-faces">${nos.map(no => `<span class="bt-lobby-p${no === st.no ? ' me' : ''}"><span class="bt-lobby-f">${face(no)}</span><small>${esc(no)}번</small></span>`).join('')}</div></div>`;
}
/** 시작 3-2-1 — 소리 없이 숫자만. 대기실에서 기다린 학생만(늦게 들어온 학생은 바로 시작) */
function countdown(b) {
  st.cd = b.id;
  let n = 3;
  const paint = () => pop(`<div class="bt-cd" aria-live="assertive"><div class="bt-cd-t">⚔️ 반 배틀</div><div class="bt-cd-n" key="${n}">${n}</div><div class="bt-cd-s">준비!</div></div>`);
  paint();
  const tick = () => {
    if (!st.battle || st.battle.id !== b.id || st.battle.state !== 'running') return;
    n--;
    if (n <= 0) { play(); return; }
    paint(); st.cdTimer = setTimeout(tick, 1000);
  };
  st.cdTimer = setTimeout(tick, 1000);
}

/** 평소 문제를 풀던 학생에게 — 문제를 가리지 않는 한 줄 알림(2026-12-22). 풀던 판을 그만둘지는 학생이 고른다 */
function notice(b) {
  let el = $('btNotice');
  const area = $('practiceArea');
  if (!b || area.classList.contains('hidden')) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'btNotice'; el.className = 'bt-notice'; el.setAttribute('role', 'status'); area.parentNode.insertBefore(el, area); }
  const html = `<span>⚔️ <b>${b.state === 'open' ? '반 배틀이 열렸어요!' : '반 배틀 하는 중!'}</b> 이 판을 마치고 들어와도 돼요</span>
    <button type="button" onclick="BattleUI.goNow()">그만하고 배틀 가기</button>`;
  if (el.dataset.k !== b.id + b.state) { el.dataset.k = b.id + b.state; el.innerHTML = html; }
}
/** 풀던 판을 ✕ 와 똑같이 끝내고(푼 기록은 남음) 레벨 화면으로 — 거기서 '참가하기'가 뜬다 */
function goNow() { notice(null); Session.exit(); }

function studentPaint() {
  const b = st.battle;
  const inProblems = !$('practiceArea').classList.contains('hidden');
  const canJoin = b && (b.state === 'open' || (b.state === 'running' && Battle.secondsLeft(b) > 3));
  notice(inProblems && canJoin && st.playing !== b.id && st.dismissed !== b.id + b.state ? b : null);
  if (!b) { if (!st.playing) pop(''); return; }
  // 끝난 배틀 — 내가 한 배틀이면 결과(순위·코인)
  if (b.state === 'done') {
    if (st.playing === b.id || st.ended === b.id || (st.final === b.id && st.dismissed !== b.id + b.state)) { showFinal(b); return; }
    pop(''); return;
  }
  if (st.playing === b.id) {   // 문제 푸는 중 — 시간은 session.js 가 센다. 교사가 '지금 끝내기'를 누르면 끝 시각만 당긴다
    const left = Battle.secondsLeft(b);
    if (b.state === 'running' && left < secondsLeft()) { st.endTs = Date.now() + left * 1000; Session.state.timeLimit = Session.elapsed() + left; }
    return;
  }
  if (inProblems) return;            // 평소 도전을 푸는 중에는 끼어들지 않는다(끝나고 레벨 화면에 오면 뜬다)
  if (st.dismissed === b.id + b.state) { pop(''); return; }
  if (b.state !== 'open' && st.unE) stopEntries();
  if (b.state === 'open') {
    if (st.joined === b.id) {
      st.waited = b.id; watchEntries(b);
      pop(`<div class="bt-pop-title">⚔️ 반 배틀 대기실</div><div class="bt-pop-lv">${levelLine(b)}</div>
        ${lobbyHTML()}
        <div class="bt-pop-wait"><span class="bt-dot"></span>선생님이 시작하면 3-2-1 하고 시작해요</div>
        <ul class="bt-pop-rule"><li>정답 ${Battle.PTS}점 · 틀려도 깎지 않지만 정답을 ${Battle.WRONG_WAIT_SEC}초 보고 넘어가요</li><li>${Battle.COMBO_EVERY}개 연속 맞히면 +${Battle.COMBO_BONUS}점</li>
        <li>끝까지 하면 ${Battle.JOIN_COIN}코인 · 1·2·3위 ${Battle.RANK_COINS.join('/')} · 지난번보다 순위가 오르면 +${Battle.RANKUP_COIN}</li></ul>`);
      return;
    }
    pop(`<div class="bt-pop-title">⚔️ 반 배틀이 열렸어요!</div><div class="bt-pop-lv">${levelLine(b)}</div>
      <p class="bt-pop-sub">우리 반 모두 같은 레벨을 풀어요. 처음부터 끝까지 하면 ${Battle.JOIN_COIN}코인!</p>
      <button type="button" class="big-btn big-go" onclick="BattleUI.join()">참가하기</button>
      <button type="button" class="bt-pop-later" onclick="BattleUI.later()">나중에</button>`);
    return;
  }
  if (b.state === 'running') {
    if (Battle.secondsLeft(b) <= 3) { pop(''); return; }
    if (st.joined === b.id) {
      if (st.cd === b.id) return;                                   // 3-2-1 세는 중
      if (st.waited === b.id && Battle.secondsLeft(b) > 10) { countdown(b); return; }
      play(); return;
    }
    pop(`<div class="bt-pop-title">⚔️ 반 배틀 하는 중</div><div class="bt-pop-lv">${levelLine(b)} · ${mmss(Battle.secondsLeft(b))} 남음</div>
      <p class="bt-pop-sub">지금 들어가도 점수와 순위 보상을 받을 수 있어요(참가 코인은 처음부터 한 사람만).</p>
      <button type="button" class="big-btn big-go" onclick="BattleUI.join()">지금 참가하기</button>
      <button type="button" class="bt-pop-later" onclick="BattleUI.later()">나중에</button>`);
  }
}
function later() { if (st.battle) st.dismissed = st.battle.id + st.battle.state; pop(''); }
function join() {
  const b = st.battle;
  if (!b) return;
  DB.joinBattle(st.code, b.id, st.no).then(e => {
    st.joined = b.id; st.score = { score: e.score, correct: e.correct, wrong: e.wrong, streak: 0 };
    studentPaint();
  }).catch(() => pop(`<div class="bt-pop-title">참가하지 못했어요</div><p class="bt-pop-sub">인터넷을 확인하고 다시 눌러 주세요.</p>
    <button type="button" class="big-btn big-go" onclick="BattleUI.join()">다시 참가하기</button>`));
}
/** 문제 시작 — 평소 문제 화면을 mode 'battle' 로 연다 */
function play() {
  const b = st.battle, cfg = Levels.LEVEL_CONFIGS[b.level];
  if (!cfg) return;
  st.playing = b.id; st.ended = ''; st.endTs = Date.now() + Battle.secondsLeft(b) * 1000;
  pop('');
  App.only('practiceArea'); notice(null);
  const back = () => App.backToLevels();
  if (cfg.engine === 'choice') Quiz.init(b.level, 'battle', cfg, back);
  else if (cfg.engine === 'num') NumInput.init(b.level, 'battle', cfg, back);
  else StepFrac.init(b.level, 'battle', cfg, back);
  // 이어서 들어온 경우(새로고침) 서버에 있던 점수부터
  if (st.score && st.score.score) { Session.state.battle = Object.assign({}, st.score); const sc = $('btScore'); if (sc) sc.textContent = st.score.score; }
}
function secondsLeft() { return Math.max(0, Math.ceil((st.endTs - Date.now()) / 1000)); }
/** 한 문제 끝 — 2초에 한 번만 서버로 */
function onAnswer(s) {
  st.score = s;
  const wait = Battle.SEND_EVERY_MS - (Date.now() - st.sendT);
  clearTimeout(st.sendTimer);
  st.sendTimer = setTimeout(send, Math.max(0, wait));
}
function send(done) {
  if (!st.code || !st.battle || !st.score) return Promise.resolve();
  st.sendT = Date.now();
  return DB.sendBattleEntry(st.code, st.battle.id, st.no, st.score, done).catch(e => console.warn('배틀 점수 보내기 실패', e));
}
/** 시간 끝 — 마지막 점수를 '끝까지 함'과 함께 보내고 결과를 기다린다 */
function timeUp() {
  const b = st.battle;
  if (!b || st.ended === b.id) return;
  st.ended = b.id;
  Session.stopTimer();
  clearTimeout(st.sendTimer);
  st.score = Session.state.battle || st.score;
  send(true);
  const area = $('practiceArea');
  area.innerHTML = endHTML();
}
function endHTML() {
  const s = st.score || { score: 0, correct: 0, wrong: 0 };
  return `<div class="bt-end"><div class="bt-end-title">⏰ 끝!</div>
    <div class="bt-end-score">⭐ ${s.score}점</div><div class="bt-end-sub">맞힌 문제 ${s.correct}개</div>
    <div class="bt-end-wait"><span class="bt-dot"></span>선생님 화면에서 순위를 정리하고 있어요…</div></div>`;
}
/** 순위·코인 결과 팝업 — 1·2·3위는 메달을 크게, 나머지는 '끝까지 했어요!'와 내 기록(점수·맞힌 개수·코인)이 먼저, 등수는 작게 */
function showFinal(b) {
  const mine = (b.rewards || {})[st.no];
  const rank = mine ? mine.rank : 0;
  const s = st.score || {};
  const coinPill = mine && mine.total ? `<span class="bt-fp bt-fp-coin">🪙 +${mine.total}</span>` : '';
  const coinWhy = mine && mine.total ? `<div class="bt-final-sub">${esc(Battle.rewardText(mine))}</div>` : '';
  const upNote = mine && mine.up ? `<div class="bt-final-up">📈 지난번 ${mine.prev}위 → 이번 ${rank}위! 순위가 올랐어요</div>` : '';
  const coinOff = b.coins ? '' : '<div class="bt-final-sub">(게임이 꺼져 있어 코인은 쌓이지 않았어요)</div>';
  const pills = `<div class="bt-final-pills"><span class="bt-fp">⭐ ${Number(s.score) || 0}점</span><span class="bt-fp">⭕ ${Number(s.correct) || 0}개</span>${coinPill}</div>`;
  // 문제 화면이 열려 있으면 닫고 레벨 화면으로
  if (!$('practiceArea').classList.contains('hidden')) Session.exit();
  st.playing = ''; st.ended = ''; st.final = b.id;
  const top = rank >= 1 && rank <= 3;
  const head = top
    ? `<div class="bt-final-medal bt-m${rank}">${MEDAL[rank - 1]}</div><div class="bt-final-rank">${rank}위!</div>`
    : `<div class="bt-final-done">🏁 끝까지 했어요!</div>`;
  const small = !top && rank ? `<div class="bt-final-small">이번 순위 ${rank}위</div>` : '';
  pop(`<div class="bt-pop-title">⚔️ 반 배틀 결과</div>
    ${head}${pills}${coinWhy}${upNote}${small}${coinOff}
    <button type="button" class="big-btn big-go" onclick="BattleUI.closeFinal()">확인</button>`);
}
function closeFinal() { if (st.battle) st.dismissed = st.battle.id + st.battle.state; pop(''); }
/** 문제 화면에서 ✕ — 배틀에서 나감(점수는 그대로, '끝까지 참가'는 못 받음) */
function leave() {
  if (st.ended && st.battle && st.ended === st.battle.id) return;
  clearTimeout(st.sendTimer);
  send(false);
  if (st.battle) st.dismissed = st.battle.id + st.battle.state;
  st.playing = '';
}

/* ═══ 교사 ═══ */
const tc = { code: null, battle: null, entries: [], who: {}, unB: null, unE: null, eid: '', tick: null, finishing: false, nos: [], exclude: [] };

function teacherOpen(code) {
  if (tc.code === code && tc.tick) { tc.hidden = false; teacherPaint(); return; }   // 뒤에서 돌던 배틀 — 그대로 이어서 보여 준다
  teacherClose();
  tc.code = code;
  // 입은 코스튬도 TV 얼굴에 보이게(2026-12-21) — 게임을 새로 시작하기 전 코스튬은 shopOf 가 걸러 준다
  Promise.all([DB.loadWalletDocs(code), DB.getGame(code).catch(() => null)]).then(([ws, game]) => {
    tc.who = {};
    (ws || []).forEach(w => { tc.who[String(w.studentNo)] = { nick: Avatar.cleanNick(w.nick), look: Avatar.normalize(w.look), cst: game ? Game.shopOf(w, game).equip : '' }; });
    teacherPaint();
  }).catch(() => {});
  // 안 들어온 번호 — 명단에서 번호만 쓴다(이름은 화면에 안 냄). 못 읽으면 그 줄만 안 보인다
  Promise.all([DB.getStudents(code), DB.getGame(code).catch(() => null)]).then(([l, g]) => {
    if (tc.code !== code) return;
    tc.nos = (l || []).map(s => String(s.number)); tc.exclude = ['99'].concat((g && g.exclude) || []); teacherPaint();
  }).catch(() => {});
  watchTeacher(code);
  tc.tick = setInterval(() => { if (tc.battle && tc.battle.state === 'running') { teacherPaint(); maybeFinish(); } }, 1000);
}
/** 교사 듣기 — 끊기면 화면에 알리고 4초 뒤 다시 듣는다(2026-12-20 '배틀 열기를 눌러도 대기실이 안 뜸' 수정) */
function watchTeacher(code) {
  tc.unB = DB.watchBattle(code, b => { tc.err = ''; setBattle(b); }, e => {
    tc.unB = null; tc.err = '배틀 정보를 못 받고 있어요 (' + ((e && (e.code || e.message)) || '연결 끊김') + ') · 다시 연결하는 중…';
    teacherPaint();
    setTimeout(() => { if (tc.code === code && !tc.unB) watchTeacher(code); }, 4000);
  });
}
function setBattle(b) {
  tc.battle = b;
  if (tc.hidden && (!b || b.state === 'done')) { teacherClose(); return; }
  if (b && b.id !== tc.eid) {
    if (tc.unE) tc.unE();
    tc.eid = b.id; tc.entries = [];
    const code = tc.code;
    tc.unE = DB.watchBattleEntries(code, b.id, l => { tc.entries = l; teacherPaint(); }, () => { tc.eid = ''; tc.unE = null; setTimeout(() => { if (tc.code === code && tc.battle) setBattle(tc.battle); }, 4000); });
  }
  teacherPaint();
}
/** 다른 탭·반 목록으로 갈 때 — 배틀이 진행 중이면 듣기를 남겨 두고 정리까지 마친 뒤 닫는다(2026-12-22, 학생이 '순위를 정리하고 있어요'에서 멈추던 문제) */
function teacherHide() {
  if (!tc.battle || tc.battle.state !== 'running') { teacherClose(); return; }
  tc.hidden = true; tc.full = false; teacherPaint();
}
/** 반을 열 때 — 새로고침 등으로 정리 못 한 배틀이 있으면 뒤에서 이어 정리한다 */
function teacherResume(code) {
  if (tc.code === code) return;
  DB.getBattle(code).then(b => { if (b && b.state === 'running' && !tc.code) { teacherOpen(code); tc.hidden = true; } }).catch(() => {});
}
function teacherClose() {
  const tv = $('btTV'); if (tv) tv.remove(); tc.full = false;
  if (tc.unB) tc.unB(); if (tc.unE) tc.unE(); clearInterval(tc.tick);
  Object.assign(tc, { code: null, battle: null, entries: [], unB: null, unE: null, eid: '', tick: null, finishing: false, err: '', hidden: false, nos: [], exclude: [] });
}
/** 시간이 끝나고 FINAL_WAIT_MS 가 지나면 정리(순위·보상·코인) */
function maybeFinish() {
  const b = tc.battle;
  if (!b || b.state !== 'running' || tc.finishing) return;
  if (Date.now() < Number(b.endTs) + Battle.FINAL_WAIT_MS) return;
  tc.finishing = true;
  DB.finishBattle(tc.code).then(() => { tc.finishing = false; })
    .catch(e => { failed('순위를 정리하지 못했어요. 5초 뒤 다시 해요')(e); setTimeout(() => { tc.finishing = false; }, 5000); });
}
function nameHTML(no) {
  const w = tc.who[no] || {};
  return `<span class="bt-face">${w.look ? Avatar.img(w.look, 'av-face', w.cst) : '🙂'}</span><span class="bt-no">${esc(no)}번</span>${w.nick ? `<span class="bt-nick">${esc(w.nick)}</span>` : ''}`;
}
/** TV '크게 보기'의 전체 순위 — 두 줄로 나눠 한 화면에 다 들어오게(2026-12-22, 17명이 화면 밖으로 잘리던 문제). 줄 높이는 화면에 맞춰 나뉜다 */
function gridHTML(list, rw) {
  const two = list.length > 8, rows = two ? Math.ceil(list.length / 2) : list.length;
  return `<div class="bt-grid${two ? ' two' : ''}" style="--rows:${rows}">${list.map(e => {
    const r = rw && rw[e.no];
    return `<div class="bt-gr${e.rank && e.rank <= 3 ? ' top' : ''}"><span class="bt-rk">${e.rank || '-'}</span><span class="bt-who">${nameHTML(e.no)}</span>
      <span class="bt-sc">${e.score}</span><span class="bt-cr">${e.correct}개</span>${rw ? `<span class="bt-rw">${r ? (r.up ? '📈 ' : '') + (r.total ? '+' + r.total : '') : ''}</span>` : ''}</div>`;
  }).join('')}</div>`;
}
/** 안 들어온 번호 한 줄 — TV 크게 보기에는 넣지 않는다(교사 화면에서만) */
function missingHTML() {
  if (!tc.nos.length) return '';
  const miss = Battle.missing(tc.nos, tc.entries, tc.exclude);
  return miss.length ? `<div class="bt-miss"><b>아직 안 들어온 번호 ${miss.length}명</b>${miss.map(n => `<span>${esc(n)}</span>`).join('')}</div>`
    : '<div class="bt-miss bt-all">✓ 모두 들어왔어요</div>';
}
function boardHTML(entries, rw, big) {
  const list = Battle.rankList(entries);
  if (!list.length) return '<div class="bt-empty">아직 참가한 학생이 없어요</div>';
  const top = list.filter(e => e.rank >= 1 && e.rank <= 3);
  const podium = top.length ? `<div class="bt-podium">${top.map(e => `<div class="bt-pod bt-pod-${e.rank}">
      <div class="bt-pod-medal">${MEDAL[e.rank - 1]}</div><div class="bt-pod-who">${nameHTML(e.no)}</div>
      <div class="bt-pod-score">${e.score}<small>점</small></div>${rw && rw[e.no] && rw[e.no].total ? `<div class="bt-pod-coin">🪙 +${rw[e.no].total}</div>` : ''}</div>`).join('')}</div>` : '';
  if (big) return podium + gridHTML(list, rw);
  const rows = list.map(e => {
    const r = rw && rw[e.no];
    return `<tr class="${e.rank && e.rank <= 3 ? 'bt-row-top' : ''}"><td class="bt-rk">${e.rank || '-'}</td><td class="bt-who">${nameHTML(e.no)}</td>
      <td class="bt-sc">${e.score}</td><td class="bt-cr">${e.correct}개</td>
      <td class="bt-rw">${r ? (r.up ? '📈 ' : '') + (r.total ? '+' + r.total : '') : (e.done ? '✓' : '')}</td></tr>`;
  }).join('');
  return `${podium}<table class="bt-table"><thead><tr><th>순위</th><th>학생</th><th>점수</th><th>정답</th><th>${rw ? '코인' : ''}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function levelOptions(sel) {
  return Levels.TRACK_KEYS.filter(k => !Levels.TRACKS[k].extra).map(k => {
    const t = Levels.TRACKS[k];
    return `<optgroup label="${t.letter}. ${esc(t.label)}">${t.levels.map(lv => `<option value="${lv}"${lv === sel ? ' selected' : ''}>${esc(Levels.levelName(lv))} ${esc(Levels.LEVEL_CONFIGS[lv].label)}</option>`).join('')}</optgroup>`;
  }).join('');
}
let pickLv = '', pickMin = Battle.DEFAULT_MIN;
function teacherPaint() {
  const el = $('tBattle');
  if (!el || !tc.code) return;
  const b = tc.battle;
  const errBox = tc.err ? `<div class="bt-err">⚠️ ${esc(tc.err)}</div>` : '';
  const form = errBox + `<div class="bt-form"><label>레벨 <select id="btLevel" onchange="BattleUI.pick(this.value, null)">${levelOptions(pickLv || (b && b.level) || 'L3')}</select></label>
      <label>시간 <select id="btMin" onchange="BattleUI.pick(null, this.value)">${Battle.MINUTES.map(m => `<option value="${m}"${m === pickMin ? ' selected' : ''}>${m}분</option>`).join('')}</select></label>
      <button type="button" class="bt-btn bt-go" onclick="BattleUI.open()">⚔️ 배틀 열기</button></div>
    <p class="bt-help">열면 학생 화면에 '참가하기'가 떠요. 모두 들어오면 '시작'을 누르세요. 코인: 끝까지 ${Battle.JOIN_COIN} · 1·2·3위 ${Battle.RANK_COINS.join('/')} · 지난번보다 순위 오르면 +${Battle.RANKUP_COIN}. 배틀 판은 통과·오늘 목표에 들어가지 않아요.</p>`;
  // TV 는 진행 중과 끝난 뒤 시상 화면에서만 — 끝나도 선생님이 '닫기'를 누를 때까지 그대로 둔다(2026-12-22)
  if (!b || b.state === 'open' || b.canceled) tc.full = false;
  let tv = $('btTV');
  if (tc.full && !tv) { tv = document.createElement('div'); tv.id = 'btTV'; document.body.appendChild(tv); }
  if (!tc.full && tv) { tv.remove(); tv = null; }
  if (!b || b.state === 'done') {
    const last = b && !b.canceled ? `<div class="bt-last"><div class="bt-h">지난 배틀 결과 · ${levelLine(b)}${b.coins ? '' : ' · <span class="t-no">게임이 꺼져 있어 코인은 안 줬어요</span>'}
      <button type="button" class="bt-btn bt-ghost bt-last-full" onclick="BattleUI.full()">크게 보기</button></div>${boardHTML(tc.entries, b.rewards)}</div>` : '';
    el.innerHTML = form + last;
    if (tv) tv.innerHTML = `<div class="bt-tv bt-full bt-award"><div class="bt-tv-head"><b>🏆 반 배틀 결과</b><span>${levelLine(b)}</span><span class="flex-1"></span>
      <button type="button" class="bt-btn bt-ghost" onclick="BattleUI.full()">닫기</button></div>${boardHTML(tc.entries, b.coins ? b.rewards : null, true)}</div>`;
    return;
  }
  if (b.state === 'open') {
    const list = tc.entries.map(e => `<span class="bt-chip">${nameHTML(e.studentNo)}</span>`).join('') || '<span class="bt-empty">아직 아무도 안 들어왔어요</span>';
    el.innerHTML = `<div class="bt-h">⚔️ 대기실 · ${levelLine(b)}</div>
      <div class="bt-big-n">${tc.entries.length}<small>명 들어옴</small></div><div class="bt-chips">${list}</div>${missingHTML()}
      <div class="bt-actions"><button type="button" class="bt-btn bt-go" onclick="BattleUI.start()">▶ 시작</button>
      <button type="button" class="bt-btn bt-ghost" onclick="BattleUI.cancel()">열기 취소</button></div>`;
    return;
  }
  const left = Battle.secondsLeft(b);
  const ending = left <= 0;
  // '크게 보기'는 화면 틀(app-shell) 밖 body 에 붙인다(틀의 흐림 효과 때문에 안에서는 화면 전체를 덮지 못함)
  const host = tc.full ? tv : el;
  if (tc.full) el.innerHTML = '<div class="bt-empty">TV 화면으로 크게 보는 중이에요</div>';
  host.innerHTML = `<div class="bt-tv${tc.full ? ' bt-full' : ''}">
    <div class="bt-tv-head"><b>⚔️ 반 배틀</b><span>${levelLine(b)}</span><span class="flex-1"></span>
      <span class="bt-tv-clock${left <= 30 ? ' bt-hurry' : ''}">${ending ? '정리 중…' : mmss(left)}</span>
      <button type="button" class="bt-btn bt-ghost" onclick="BattleUI.full()">${tc.full ? '작게' : '크게 보기'}</button>
      ${ending ? '' : '<button type="button" class="bt-btn bt-ghost" onclick="BattleUI.endNow()">지금 끝내기</button>'}</div>
    ${boardHTML(tc.entries, null, tc.full)}</div>`;
  if (!tc.full) host.innerHTML = errBox + host.innerHTML + missingHTML();
}
function pick(lv, m) { if (lv) pickLv = lv; if (m) pickMin = Battle.cleanMinutes(m); }
function open() {
  const lv = ($('btLevel') || {}).value || pickLv, m = Battle.cleanMinutes(($('btMin') || {}).value || pickMin);
  // 알림창은 일부 브라우저(자동화·차단 설정)에서 안 뜰 수 있어 화면에도 적는다. 연 결과는 듣기를 기다리지 않고 바로 그린다
  tc.err = '';
  DB.openBattle(tc.code, lv, m).then(b => { if (b) setBattle(b); })
    .catch(e => { tc.err = '배틀을 열지 못했어요: ' + ((e && (e.code || e.message)) || e); teacherPaint(); });
}
const failed = what => e => { tc.err = what + ': ' + ((e && (e.code || e.message)) || e); teacherPaint(); };
function start() { tc.err = ''; DB.startBattle(tc.code).then(b => { if (b) setBattle(b); }).catch(failed('시작하지 못했어요')); }
function cancel() { tc.err = ''; DB.cancelBattle(tc.code).then(b => { if (b) setBattle(b); }).catch(failed('취소하지 못했어요')); }
function endNow() { if (confirm('지금 배틀을 끝낼까요?')) DB.endBattleNow(tc.code).catch(e => alert(e.message || e)); }
function full() { tc.full = !tc.full; teacherPaint(); }

window.BattleUI = { studentWatch, stop, refresh: () => { if (st.code) studentPaint(); }, join, later, play, secondsLeft, onAnswer, timeUp, endHTML, closeFinal, leave,
                    goNow, teacherOpen, teacherHide, teacherResume, teacherClose, pick, open, start, cancel, endNow, full };
})();
