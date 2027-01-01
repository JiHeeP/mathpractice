/* teacher-game-ui.js — 교사 화면의 게임 관리 UI (반 보스 설정/현황 · 칭찬 코인/조정 · 별명 관리 · 학년 말 백업/초기화 · TV 섬 전체 화면)
 * 계산은 game.js · island.js · schoolday.js, 저장은 db-game.js.
 */
(() => {
const $ = id => document.getElementById(id);
const esc = s => Utils.escHTML(s);

let gameNow = null, gameStage = null, lastBoss = null, backupDone = '';

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function renderGame(ctx, force) {
  const cls = ctx.getClass();
  if (!cls) return;
  const code = cls.code;
  Promise.all([DB.getGame(code, force), DB.getStudents(code)]).then(([g, students]) => {
    if (!ctx.isCurrent(code)) return;
    gameNow = g;
    gameStage = null;
    const on = Game.isOn(g);
    $('gameState').textContent = on ? '· 켜짐' : '· 꺼짐';
    $('gameOnBtn').textContent = on ? '저장' : '켜기';
    $('gameOffBtn').classList.toggle('hidden', !on);
    $('gameRestartBtn').classList.toggle('hidden', !on);
    if (document.activeElement !== $('gameExclude')) $('gameExclude').value = g ? g.exclude.join(', ') : '';
    if (document.activeElement !== $('gameCoefs')) $('gameCoefs').value = (g && g.coefs ? g.coefs : Game.DEFAULT_COEFS).join(', ');
    $('gameCoefs').disabled = !on && !!(g && g.startTs);
    $('gameCoefs').title = $('gameCoefs').disabled ? '게임을 켠 뒤에 바꿀 수 있어요' : '';
    if (document.activeElement !== $('gameN')) {
      const ex = g ? g.exclude : [];
      $('gameN').value = g && g.base ? Math.round(g.base / 2) : (students.filter(st => ex.indexOf(String(st.number)) === -1).length || '');
    }
    renderYear(ctx, code);
    if (!on) { $('gameBoss').innerHTML = ''; $('gameNicks').innerHTML = ''; $('gameCoins').innerHTML = ''; return; }
    renderNicks(ctx, code);
    renderCoins(ctx, code);
    return DB.getBoss(code, null, { force }).then(b => {
      if (!b || !ctx.isCurrent(code)) return;
      gameStage = b.boss.stage;
      lastBoss = b.boss;
      const boss = b.boss, pct = Math.max(0, Math.min(100, (boss.hp / boss.max) * 100));
      const isSD = d => SchoolDay.isSchoolDay(d, ctx.offDays());
      const since = Game.schoolDaysSince(Game.stageStartTs(g, b.kills, boss.stage), new Date(), isSD);
      let tip = '';
      if (since > Game.STALL_DAYS) tip = `지금 보스가 <b>${since}등교일째</b> 버티고 있어요. 다음 단계 계수를 낮추는 걸 생각해 보세요.`;
      else if (boss.stage > 1) {
        const prevStart = Game.stageStartTs(g, b.kills, boss.stage - 1), prevEnd = Game.stageStartTs(g, b.kills, boss.stage);
        const took = prevStart && prevEnd ? Game.schoolDaysSince(prevStart, new Date(prevEnd), isSD) : 0;
        if (took && took <= Game.FAST_DAYS) tip = `바로 앞 보스가 <b>${took}등교일 만에</b> 쓰러졌어요. 다음 단계 계수를 올리는 걸 생각해 보세요.`;
      }
      const ranked = b.list.slice().sort((x, y) => (Number(x.studentNo) - Number(y.studentNo)) || String(x.studentNo).localeCompare(String(y.studentNo)));
      const dmgTable = ranked.length ? `<details class="mt-2"><summary class="text-sm font-bold text-slate-700 cursor-pointer">번호별 깎은 체력 (${ranked.length}명) <span class="text-xs font-normal text-slate-500">· 교사 화면에만</span></summary>
          <div class="grid grid-cols-4 gap-2 mt-1">${ranked.map(x => `<div class="bg-white rounded-lg px-2 py-1 text-center text-sm"><span class="text-xs text-slate-500">${esc(x.studentNo)}번</span> <b>${Game.fmt(x.dmg)}</b></div>`).join('')}</div></details>` : '';
      $('gameBoss').innerHTML = `<div class="boss-band">
        <div class="boss-face" aria-hidden="true">${boss.icon}</div>
        <div class="boss-main"><div class="boss-k">${boss.stage}단계 · 쓰러뜨린 보스 ${boss.killed}마리</div><div class="boss-n">${boss.name}</div>
          <div class="boss-hp"><i style="width:${pct}%"></i></div>
          <div class="boss-num">남은 체력 <b>${Game.fmt(boss.hp)}</b> / ${boss.max} · 지금까지 깎은 체력 ${Game.fmt(b.total)} · 참여 ${b.list.length}명</div></div></div>
        <p class="text-xs text-slate-500 mt-1">시작: ${new Date(g.startTs).toLocaleString('ko-KR')} · 지금 보스 ${since > 0 ? since + '등교일째' : '오늘 처음 나옴'} · 다른 학생의 데미지는 몇 분 늦게 반영됩니다.</p>
        ${tip ? `<p class="text-sm text-amber-800 bg-yellow-100 rounded-lg px-2 py-1 mt-1">💡 ${tip}</p>` : ''}
        ${window.Island ? `<div class="flex flex-wrap items-center gap-2 mt-2 text-sm"><span>🏝️ <b>우리 반 섬</b> · ${Island.summary(boss.killed)}</span>
          <button class="px-3 py-1 rounded-lg bg-slate-700 text-white font-bold hover:bg-slate-800" onclick="Teacher.showIsland(${boss.killed})">크게 보기(TV)</button></div>` : ''}
        ${dmgTable}
        ${b.kills.length ? `<table class="w-full text-sm mt-2 bg-white rounded-lg overflow-hidden"><thead><tr class="text-xs text-slate-500 bg-slate-100">
            <th class="px-2 py-1 text-left">쓰러뜨린 보스</th><th class="px-2 py-1">막타</th><th class="px-2 py-1">보상 고르는 번호</th><th class="px-2 py-1">때</th></tr></thead><tbody>
          ${b.kills.slice().reverse().map(k => { const bs = Game.BOSSES[(k.stage - 1) % Game.BOSSES.length]; return `<tr class="border-t">
            <td class="px-2 py-1">${k.stage}단계 ${bs[0]} ${bs[1]}</td><td class="px-2 py-1 text-center font-bold">${esc(k.by)}번</td>
            <td class="px-2 py-1 text-center font-black">${esc(k.pick)}번${k.pick !== k.by ? ' <span class="text-xs font-normal text-slate-500">(두 번 연속 → 다음 사람)</span>' : ''}</td>
            <td class="px-2 py-1 text-center text-xs text-slate-500">${new Date(k.ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td></tr>`; }).join('')}
          </tbody></table>
          <p class="text-xs text-slate-500 mt-1">같은 학생이 두 번 연속 막타면, 그 보스는 막타 바로 앞에 보스를 깎은 학생이 보상을 고릅니다.</p>` : ''}`;
    });
  }).catch(e => { $('gameBoss').innerHTML = `<p class="text-sm text-red-500">불러오지 못했습니다: ${esc(e.message || e)}</p>`; });
}

function renderCoins(ctx, code) {
  const box = $('gameCoins');
  box.innerHTML = '<p class="text-xs text-slate-500">코인 표를 불러오는 중...</p>';
  DB.getCoinTable(code).then(list => {
    if (!ctx.isCurrent(code)) return;
    const g = gameNow || {}, log = [];
    Object.keys(g.adj || {}).forEach(no => Game.adjOf(g, no).list.forEach(a => log.push(Object.assign({ no }, a))));
    log.sort((a, b) => b.ts - a.ts);
    const cn = c => Game.costumeOf(c);
    box.innerHTML = `<div class="text-sm font-black text-slate-700">🪙 코인 <span class="text-xs font-normal text-slate-500">· 번 코인은 기록에서 다시 계산합니다. 칭찬·조정만 따로 적어 둡니다.</span></div>
      <div class="flex flex-wrap items-center gap-2 mt-1 text-sm">
        <label class="font-bold text-slate-600">번호 <input id="coinNos" type="text" placeholder="예: 3, 7, 12" class="px-2 py-1.5 rounded-lg border border-slate-300 font-mono" style="width:9rem"/></label>
        <span class="font-bold text-slate-600">칭찬</span>
        ${[5, 10, 15, 20].map(v => `<button class="px-3 py-1.5 bg-amber-500 text-white rounded-lg font-bold hover:bg-amber-600" data-praise="${v}">+${v}</button>`).join('')}
        <label class="font-bold text-slate-600">조정 <input id="coinFix" type="number" step="1" placeholder="-30" class="w-20 px-2 py-1.5 rounded-lg border border-slate-300 text-center font-bold"/></label>
        <button class="px-3 py-1.5 bg-slate-700 text-white rounded-lg font-bold hover:bg-slate-800" data-fix="1">조정</button>
        <span id="coinMessage" class="text-sm font-bold"></span>
      </div>
      ${list.length ? `<details class="mt-2"><summary class="text-sm font-bold text-slate-700 cursor-pointer">번호별 코인 (${list.length}명) <span class="text-xs font-normal text-slate-500">· 교사 화면에만</span></summary>
        <table class="w-full text-sm mt-1 bg-white rounded-lg overflow-hidden"><thead><tr class="text-xs text-slate-500 bg-slate-100">
          <th class="px-2 py-1">번호</th><th class="px-2 py-1">번 코인</th><th class="px-2 py-1">칭찬·조정</th><th class="px-2 py-1">쓴 코인</th><th class="px-2 py-1">남은</th><th class="px-2 py-1 text-left">입은 코스튬</th><th class="px-2 py-1">가진 수</th><th class="px-2 py-1">상자</th></tr></thead><tbody>
        ${list.map(x => `<tr class="border-t text-center"><td class="px-2 py-1 font-bold">${esc(x.no)}번</td><td class="px-2 py-1">${x.earned}</td>
          <td class="px-2 py-1">${x.adj ? (x.adj > 0 ? '+' : '') + x.adj : ''}</td><td class="px-2 py-1">${x.spent || ''}</td><td class="px-2 py-1 font-black">${x.left}</td>
          <td class="px-2 py-1 text-left">${x.equip && cn(x.equip) ? `${cn(x.equip).emoji} ${esc(cn(x.equip).name)} <span class="text-xs text-slate-500">×${Game.multOf(x.equip)}</span>` : ''}</td>
          <td class="px-2 py-1">${x.owned || ''}</td><td class="px-2 py-1">${x.boxes || ''}</td></tr>`).join('')}
        </tbody></table></details>` : ''}
      ${log.length ? `<details class="mt-2"><summary class="text-sm font-bold text-slate-700 cursor-pointer">칭찬·조정 기록 (${log.length}건)</summary>
        <table class="w-full text-sm mt-1 bg-white rounded-lg overflow-hidden"><tbody>
        ${log.slice(0, 60).map(a => `<tr class="border-t"><td class="px-2 py-1 w-16 text-center font-bold">${esc(a.no)}번</td>
          <td class="px-2 py-1">${a.k === 'fix' ? '조정' : a.k === 'battle' ? '⚔️ 배틀' : '칭찬'} <b>${a.v > 0 ? '+' : ''}${a.v}</b></td>
          <td class="px-2 py-1 text-xs text-slate-500">${new Date(a.ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
          <td class="px-2 py-1 w-20 text-right"><button class="px-2 py-1 text-xs font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50" data-undo="${esc(a.no)}:${a.ts}">취소</button></td></tr>`).join('')}
        </tbody></table></details>` : ''}`;
    const msg = $('coinMessage');
    const say = (t, ok) => { msg.className = 'text-sm font-bold ' + (ok ? 'text-emerald-600' : 'text-red-500'); msg.textContent = t; };
    const give = (kind, v) => {
      const nos = Game.parseNos($('coinNos').value);
      if (!nos.length) return say('번호를 적어 주세요.');
      const chk = Game.adjCheck(kind, v);
      if (!chk.ok) return say(chk.why);
      msg.className = 'text-sm font-bold text-gray-500'; msg.textContent = '저장 중...';
      DB.addCoinAdj(code, nos, v, kind).then(next => {
        gameNow = next;
        say(`${nos.join(', ')}번에게 ${kind === 'fix' ? '조정' : '칭찬'} ${v > 0 ? '+' : ''}${v} 코인`, true);
        setTimeout(() => renderCoins(ctx, code), 800);
      }).catch(e => say('저장 실패: ' + ((e && e.message) || '')));
    };
    box.querySelectorAll('[data-praise]').forEach(b => b.onclick = () => give('praise', Number(b.dataset.praise)));
    box.querySelector('[data-fix]').onclick = () => give('fix', Number($('coinFix').value));
    box.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => {
      const [no, ts] = b.dataset.undo.split(':');
      b.disabled = true; b.textContent = '취소 중';
      DB.removeCoinAdj(code, no, Number(ts)).then(next => { gameNow = next; renderCoins(ctx, code); })
        .catch(e => { b.disabled = false; b.textContent = '취소'; say('취소 실패: ' + ((e && e.message) || '')); });
    });
  }).catch(e => { box.innerHTML = `<p class="text-xs text-red-500">코인 표를 불러오지 못했습니다: ${esc(e.message || e)}</p>`; });
}

function renderYear(ctx, code) {
  const box = $('gameYear');
  const ready = backupDone === code;
  box.innerHTML = `<details class="bg-white border border-slate-200 rounded-lg"><summary class="px-3 py-2 text-sm font-black text-slate-700 cursor-pointer">📦 학년 말 정리 <span class="text-xs font-normal text-slate-500">· 기록 백업 → 게임 초기화</span></summary>
    <div class="px-3 pb-3 text-sm">
      <p class="text-xs text-slate-600 mb-2">① 기록을 내려받습니다(JSON 한 개 + 엑셀용 CSV 한 개). 학생 이름·별명은 들어 있지 않고 번호만 있습니다.<br/>
        ② 게임 초기화는 번호별 게임 요약(보스 데미지·코인·코스튬·캐릭터·별명)을 지우고 게임을 끕니다. <b>연습·도전 기록은 지워지지 않습니다.</b></p>
      <div class="flex flex-wrap items-center gap-2">
        <button class="px-4 py-2 bg-emerald-500 text-white rounded-lg font-bold hover:bg-emerald-600" data-act="backup">① 기록 백업 내려받기</button>
        <button class="px-4 py-2 rounded-lg font-bold ${ready ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-slate-200 text-slate-400'}" data-act="reset" ${ready ? '' : 'disabled'}>② 게임 초기화</button>
        <span id="yearMessage" class="text-sm font-bold"></span>
      </div></div></details>`;
  const msg = $('yearMessage');
  box.querySelector('[data-act=backup]').onclick = () => {
    msg.className = 'text-sm font-bold text-gray-500'; msg.textContent = '기록을 모으는 중...';
    DB.makeBackup(code).then(bk => {
      const day = DB.dateKey(new Date());
      download(`mathpractice_backup_${code}_${day}.json`, JSON.stringify(bk, null, 1), 'application/json');
      download(`mathpractice_records_${code}_${day}.csv`, '\ufeff' + Game.backupCSV(bk), 'text/csv');
      backupDone = code;
      renderYear(ctx, code);
      const m = $('yearMessage'); m.className = 'text-sm font-bold text-emerald-600';
      m.textContent = `내려받았습니다 (기록 ${bk.results.length}건, 번호 ${bk.wallets.length}개). 파일을 열어 확인한 뒤 초기화하세요.`;
      box.querySelector('details').open = true;
    }).catch(e => { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '백업 실패: ' + ((e && e.message) || ''); });
  };
  box.querySelector('[data-act=reset]').onclick = () => {
    if (backupDone !== code) return;
    if (!confirm('게임을 초기화할까요?\n보스 데미지·코인·코스튬·캐릭터·별명이 모두 지워지고 게임이 꺼집니다.\n연습·도전 기록은 그대로 남습니다.')) return;
    if (!confirm('정말 초기화합니다. 되돌릴 수 없습니다. 백업 파일을 확인하셨나요?')) return;
    msg.className = 'text-sm font-bold text-gray-500'; msg.textContent = '지우는 중...';
    DB.resetGame(code, n => { msg.textContent = `지우는 중... ${n}`; }).then(n => {
      backupDone = '';
      renderGame(ctx, true);
      setTimeout(() => { const m = $('yearMessage'); if (m) { m.className = 'text-sm font-bold text-emerald-600'; m.textContent = `초기화했습니다 (번호별 요약 ${n}개 삭제, 게임 꺼짐). 기록은 그대로입니다.`; } }, 600);
    }).catch(e => { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '초기화 실패: ' + ((e && e.message) || ''); });
  };
}

function renderNicks(ctx, code) {
  const box = $('gameNicks');
  DB.loadNicks(code).then(list => {
    if (!ctx.isCurrent(code)) return;
    box.innerHTML = `<div class="text-sm font-black text-slate-700">학생 별명 <span class="text-xs font-normal text-slate-500">· 학생 본인과 이 화면에만 보입니다. 진짜 이름이면 지워 주세요.</span></div>
      ${list.length ? `<table class="w-full text-sm mt-1 bg-white rounded-lg overflow-hidden"><tbody>
        ${list.map(x => `<tr class="border-t"><td class="px-2 py-1 w-16 text-center font-bold">${esc(x.studentNo)}번</td><td class="px-2 py-1 font-bold">${esc(x.nick)}</td>
          <td class="px-2 py-1 w-20 text-right"><button class="px-2 py-1 text-xs font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50" data-no="${esc(x.studentNo)}">지우기</button></td></tr>`).join('')}
      </tbody></table>` : '<p class="text-xs text-slate-500 mt-1">아직 별명을 쓴 학생이 없습니다.</p>'}`;
    box.querySelectorAll('[data-no]').forEach(b => b.onclick = () => {
      b.disabled = true; b.textContent = '지우는 중';
      DB.clearNick(code, b.dataset.no).then(() => renderNicks(ctx, code))
        .catch(e => { b.disabled = false; b.textContent = '지우기'; alert('지우지 못했습니다: ' + ((e && e.message) || '')); });
    });
  }).catch(e => { box.innerHTML = `<p class="text-xs text-red-500">별명을 불러오지 못했습니다: ${esc(e.message || e)}</p>`; });
}

function gameSave(ctx, next, okText) {
  const cls = ctx.getClass();
  if (!cls) return;
  const msg = $('gameMessage');
  msg.className = 'text-sm font-bold text-gray-500'; msg.textContent = '저장 중...';
  return DB.setGame(cls.code, next).then(() => {
    msg.className = 'text-sm font-bold text-emerald-600'; msg.textContent = okText;
    setTimeout(() => msg.textContent = '', 3000);
    renderGame(ctx, true);
  }).catch(e => {
    msg.className = 'text-sm font-bold text-red-500';
    msg.textContent = /permission|insufficient/i.test(String(e && (e.code || e.message)))
      ? '저장 실패: 보안 규칙을 먼저 배포해야 합니다 (firebase deploy --only firestore:rules)'
      : '저장 실패: ' + ((e && e.message) || '');
  });
}

function saveGame(ctx, on) {
  const msg = $('gameMessage');
  const n = Math.round(Number($('gameN').value));
  if (on && !(n >= 1 && n <= 1000)) { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '학생 수를 적어 주세요.'; return; }
  const g = gameNow || {};
  const typed = Game.parseCoefs($('gameCoefs').value);
  if (on && $('gameCoefs').value.trim() && !typed.length) { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '단계 계수는 1, 1.1, 1.3 처럼 숫자를 쉼표로 적어 주세요.'; return; }
  if (on && Game.isOn(g) && gameStage == null) { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '보스 정보를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.'; return; }
  const merged = !on && g.coefs ? { coefs: g.coefs, locked: false }
    : Game.isOn(g) ? Game.mergeCoefs(g.coefs, typed, gameStage)
    : g.startTs ? { coefs: g.coefs || Game.DEFAULT_COEFS.slice(), locked: false }
    : { coefs: typed.length ? typed : Game.DEFAULT_COEFS.slice(), locked: false };
  const next = { on: !!on, startTs: g.startTs || Date.now(), base: n >= 1 ? n * 2 : (g.base || 0),
                 coefs: merged.coefs, exclude: Game.parseExclude($('gameExclude').value), adj: g.adj || {} };
  gameSave(ctx, next, !on ? '껐습니다. 학생 화면에서 보스가 사라집니다.'
    : `저장했습니다 (1단계 체력 ${next.base})${merged.locked ? ` · ${gameStage}단계까지의 계수는 그대로 두었습니다` : ''}`);
}

function showIsland(killed) {
  const ov = document.createElement('div');
  ov.className = 'isl-overlay';
  const boss = lastBoss && lastBoss.killed === killed ? lastBoss : null;
  const bar = boss ? `<div class="isl-ov-boss"><span aria-hidden="true">${boss.icon}</span><b>${boss.stage}단계 ${esc(boss.name)}</b>
      <div class="boss-hp"><i style="width:${Math.max(0, Math.min(100, boss.hp / boss.max * 100))}%"></i></div>
      <em>남은 체력 ${Math.ceil(boss.hp)} / ${boss.max}</em></div>` : '';
  ov.innerHTML = `<div class="isl-ov-box"><div class="isl-ov-head"><b>🏝️ 우리 반 섬</b><span>${Island.summary(killed)}</span>
      <button type="button" class="isl-ov-x" aria-label="닫기">✕</button></div>${bar}${Island.mapHTML(killed, { big: true })}</div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  ov.onclick = e => { if (e.target === ov || e.target.closest('.isl-ov-x')) close(); };
  document.addEventListener('keydown', onKey);
  document.body.appendChild(ov);
}

function restartGame(ctx) {
  if (!gameNow) return;
  if (!confirm('보스를 1단계부터 새로 시작할까요?\n지금까지 깎은 체력은 0이 됩니다. 학생들의 연습·도전 기록은 지워지지 않습니다.')) return;
  gameStage = null;
  gameSave(ctx, Object.assign({}, gameNow, { startTs: Date.now() }), '1단계부터 새로 시작했습니다.');
}

window.TeacherGameUI = { renderGame, saveGame, restartGame, showIsland };
})();
