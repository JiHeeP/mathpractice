/* teacher.js — 교사 화면 (로그인 · 반 목록 · 학생 비교 · 랭킹 · 설정[학생 관리 · 접속 카드 · 등교 안 하는 날 · 기록 초기화]) */
const Teacher = (() => {
const $ = id => document.getElementById(id);
let authMode = 'signin';          // 'signin' | 'signup'
let currentClass = null;          // { code, name }
let currentTab = 'comparison';
let autoOpened = false;          // 반이 하나뿐이면 로그인 직후 한 번만 바로 연다 ('← 내 반'으로 돌아왔을 땐 열지 않음)
let compareAuto = true;           // 비교 기준일을 '이전 등교일'로 자동 설정 중인가

/* ═══ 라우팅 ═══
 * 교사 주소는 /teacher (선생님 선택 2026-12-22). 주소는 편의일 뿐이고, 막는 것은 교사 로그인과 firestore.rules 의 isOwner 다. */
const atTeacherPath = () => /\/teacher$/.test(location.pathname);
/** 학생이 쓰는 주소의 경로 — /teacher 에서 만든 학생 링크가 교사 화면으로 가지 않게 뗀다 */
const studentPath = () => location.pathname.replace(/\/teacher$/, '/');
function autoRoute() {
  DB.auth.ready().then(u => { u ? showHome() : showLogin(); });
}
function showLogin() {
  const u = DB.auth.current();
  if (u) { showHome(); return; }
  App.only('teacherLogin');
  $('tAuthMessage').textContent = '';
  $('tEmail').focus();
}
function exitToStudent() {
  history.replaceState(null, '', studentPath());
  App.showClassEntry();
}

/* ═══ 로그인/가입 ═══ */
function toggleMode() {
  authMode = authMode === 'signin' ? 'signup' : 'signin';
  $('tAuthTitle').textContent = authMode === 'signin' ? '교사 로그인' : '교사 가입';
  $('tAuthBtn').textContent = authMode === 'signin' ? '로그인' : '가입하기';
  $('tAuthToggle').textContent = authMode === 'signin' ? '처음이신가요? 가입하기' : '계정이 있어요. 로그인하기';
  $('tAuthMessage').textContent = '';
}

function submitAuth() {
  const email = $('tEmail').value.trim(), pw = $('tPassword').value;
  const msg = $('tAuthMessage');
  if (!email || !pw) { msg.textContent = '이메일과 비밀번호를 입력해 주세요.'; return; }
  msg.className = 'min-h-6 mt-3 text-sm font-bold text-gray-500';
  msg.textContent = authMode === 'signin' ? '로그인 중...' : '가입 중...';
  const p = authMode === 'signin' ? DB.auth.signIn(email, pw) : DB.auth.signUp(email, pw);
  p.then(() => { msg.textContent = ''; showHome(); })
   .catch(e => { msg.className = 'min-h-6 mt-3 text-sm font-bold text-red-500'; msg.textContent = e.message; });
}

function resetPassword() {
  const email = $('tEmail').value.trim();
  const msg = $('tAuthMessage');
  if (!email) { msg.textContent = '위 칸에 이메일을 먼저 입력해 주세요.'; return; }
  DB.auth.resetPassword(email)
    .then(() => { msg.className = 'min-h-6 mt-3 text-sm font-bold text-emerald-600'; msg.textContent = '재설정 메일을 보냈습니다. 메일함을 확인해 주세요.'; })
    .catch(e => { msg.className = 'min-h-6 mt-3 text-sm font-bold text-red-500'; msg.textContent = e.message; });
}

function logout() {
  BattleUI.teacherClose();
  DB.auth.signOut().then(() => { currentClass = null; autoOpened = false; showLogin(); });
}

/* ═══ 교사 홈 (반 목록) ═══ */
function showHome() {
  App.only('teacherHome');
  const u = DB.auth.current();
  $('tHomeEmail').textContent = u ? u.email : '';
  $('tHomeMessage').textContent = '';
  const wrap = $('tClassList');
  wrap.innerHTML = '<div class="text-center text-gray-500 py-4">불러오는 중...</div>';
  DB.listClasses().then(list => {
    wrap.innerHTML = '';
    if (!list.length) {
      wrap.innerHTML = '<div class="text-center text-gray-400 py-4 text-sm">아직 반이 없어요. 아래에서 첫 반을 만들어 보세요!</div>';
      return;
    }
    if (list.length === 1 && !autoOpened) { autoOpened = true; openClass(list[0]); return; }
    autoOpened = true;
    list.forEach(c => {
      const b = document.createElement('button');
      b.className = 'w-full flex items-center justify-between px-4 py-3.5 bg-white border-2 border-slate-200 rounded-2xl hover:bg-slate-50 hover:border-slate-400 transition text-left';
      b.innerHTML = `<span class="font-black text-slate-800">${esc(c.name)}</span>
        <span class="text-xs font-mono tracking-widest text-slate-400">${c.code}</span>`;
      b.onclick = () => openClass(c);
      wrap.appendChild(b);
    });
  }).catch(e => { wrap.innerHTML = `<div class="text-center text-red-500 py-4 text-sm">반 목록을 불러오지 못했습니다.<br>${esc(e.message || '')}</div>`; });
}

function createClass() {
  const name = $('tNewClassName').value.trim();
  const msg = $('tHomeMessage');
  if (!name) { msg.textContent = '반 이름을 입력해 주세요.'; return; }
  msg.className = 'min-h-5 mt-2 text-sm font-bold text-gray-500'; msg.textContent = '만드는 중...';
  DB.createClass(name).then(c => {
    $('tNewClassName').value = '';
    msg.textContent = '';
    openClass(c);
  }).catch(e => { msg.className = 'min-h-5 mt-2 text-sm font-bold text-red-500'; msg.textContent = e.message; });
}

/* ═══ 반 화면 ═══ */
function openClass(c) {
  currentClass = Object.assign({ offDays: [], basicStart: {} }, c);
  compareAuto = true;
  $('compareDate1').value = ''; $('compareDate2').value = '';
  App.only('teacherClass');
  $('tClassName').textContent = c.name;
  $('tClassCode').textContent = c.code;
  $('tCopyMsg').textContent = '';
  switchTab('comparison');
  BattleUI.teacherResume(c.code);
}
function backHome() { BattleUI.teacherHide(); currentClass = null; showHome(); }

function studentLink(no) {
  const base = location.origin + studentPath();
  return `${base}?class=${currentClass.code}${no ? '&student=' + encodeURIComponent(no) : ''}`;
}

function copyLink() {
  const url = studentLink('');
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject())
    .then(() => { $('tCopyMsg').textContent = '✅ 링크가 복사되었습니다 — 학급 게시판·메신저에 붙여넣어 공유하세요'; setTimeout(() => $('tCopyMsg').textContent = '', 3000); })
    .catch(() => { prompt('아래 주소를 복사하세요', url); });
}

function switchTab(tab) {
  currentTab = tab;
  document.body.dataset.ttab = tab;   // 배틀 탭은 크롬북에서 넓게(css '반 배틀')
  ['today','comparison','basic','battle','ranking','settings'].forEach(t => {
    $(`tpanel-${t}`).classList.toggle('hidden', t !== tab);
    $(`ttab-${t}`).classList.toggle('ttab-on', t === tab);
  });
  if (tab === 'settings') { loadStudents(); renderOffDays(); renderBasicStart(); renderGame(); }
  if (tab === 'ranking') loadRanking();
  if (tab === 'basic') loadBasic();
  if (tab === 'today') loadToday();
  if (tab === 'comparison') { initCompareDates(); loadComparison(); }
  if (tab === 'battle') BattleUI.teacherOpen(currentClass.code); else BattleUI.teacherHide();   // 반 배틀 — 탭을 떠나면 듣기를 멈추되, 진행 중이면 순위 정리까지 뒤에서 마친다
}

/* ═══ 학생 관리 ═══ */
function loadStudents() {
  const tb = $('tStudentRows');
  tb.innerHTML = '<tr><td colspan="4" class="px-4 py-4 text-center text-gray-500">불러오는 중...</td></tr>';
  DB.getStudents(currentClass.code).then(list => {
    tb.innerHTML = '';
    if (!list.length) { tb.innerHTML = '<tr><td colspan="4" class="px-4 py-4 text-center text-gray-400">아직 학생이 없어요. 아래에서 추가하세요.</td></tr>'; return; }
    list.forEach(s => {
      const tr = document.createElement('tr');
      tr.className = 'border-b hover:bg-slate-50';
      tr.innerHTML = `<td class="px-3 py-2.5 text-center font-bold text-slate-700">${esc(s.number)}</td>
        <td class="px-3 py-2.5 font-medium text-gray-900">${esc(s.name)}</td>
        <td class="px-3 py-2.5 text-center">${s.pinHash
          ? '<span class="text-xs font-bold text-emerald-600">설정됨</span>'
          : '<span class="text-xs text-gray-400">없음</span>'}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <button class="text-xs px-2.5 py-1.5 bg-slate-100 rounded-lg font-bold text-slate-600 hover:bg-slate-200" data-act="edit">수정</button>
          <button class="text-xs px-2.5 py-1.5 bg-red-50 rounded-lg font-bold text-red-500 hover:bg-red-100 ml-1" data-act="del">삭제</button>
        </td>`;
      tr.querySelector('[data-act=edit]').onclick = () => { $('tStuNo').value = s.number; $('tStuName').value = s.name; $('tStuPin').value = ''; $('tStuPin').focus(); };
      tr.querySelector('[data-act=del]').onclick = () => removeStudent(s);
      tb.appendChild(tr);
    });
  }).catch(e => { tb.innerHTML = `<tr><td colspan="4" class="px-4 py-4 text-center text-red-500">불러오기 실패: ${esc(e.message || '')}</td></tr>`; });
}

function note(id, text, good) {
  const el = $(id);
  el.className = `min-h-6 mt-3 text-sm font-bold ${good ? 'text-emerald-600' : 'text-red-500'}`;
  el.textContent = text;
  if (good) setTimeout(() => { if (el.textContent === text) el.textContent = ''; }, 2500);
}

function saveStudent() {
  const number = $('tStuNo').value.trim(), name = $('tStuName').value.trim(), pin = $('tStuPin').value.trim();
  DB.upsertStudent(currentClass.code, { number, name, pin })
    .then(() => { $('tStuNo').value = ''; $('tStuName').value = ''; $('tStuPin').value = '';
                  note('tStudentsMessage', '저장했습니다.', true); loadStudents(); })
    .catch(e => note('tStudentsMessage', e.message));
}

function removeStudent(s) {
  if (!confirm(`${s.number}번 ${s.name} 학생을 명단에서 삭제할까요?\n(기록은 남지만 더 이상 접속할 수 없습니다)`)) return;
  DB.deleteStudent(currentClass.code, s.number)
    .then(() => { note('tStudentsMessage', '삭제했습니다.', true); loadStudents(); })
    .catch(e => note('tStudentsMessage', e.message));
}

function bulkImport() {
  const text = $('tBulkText').value;
  if (!text.trim()) { note('tStudentsMessage', '붙여넣을 명단이 비어 있습니다.'); return; }
  note('tStudentsMessage', '등록 중...', true);
  DB.bulkImport(currentClass.code, text)
    .then(n => { $('tBulkText').value = ''; note('tStudentsMessage', `${n}명을 등록했습니다.`, true); loadStudents(); })
    .catch(e => note('tStudentsMessage', e.message));
}

/** 기록 전체 삭제 — 반 이름을 직접 입력해야 실행된다 */
function clearRecords() {
  const btn = $('tClearBtn'), msg = $('tClearMessage');
  if (!confirm(`[${currentClass.name}] 의 모든 연습 기록과 점수를 삭제합니다.\n\n` +
               '· 학생 명단은 남습니다\n· 랭킹과 성장 그래프가 비워집니다\n· 모든 레벨이 다시 잠깁니다\n\n되돌릴 수 없습니다. 계속할까요?')) return;
  const typed = prompt(`확인을 위해 반 이름을 그대로 입력하세요:\n\n${currentClass.name}`);
  if (typed === null) return;
  if (typed.trim() !== currentClass.name) { note('tClearMessage', '반 이름이 일치하지 않아 취소했습니다.'); return; }

  btn.disabled = true;
  msg.className = 'min-h-6 mt-2 text-sm font-bold text-red-700';
  msg.textContent = '삭제 중...';
  DB.clearRecords(currentClass.code, p => { msg.textContent = `삭제 중... 기록 ${p.results}건 · 로그 ${p.logs}건`; })
    .then(r => {
      btn.disabled = false;
      const tail = r.logsBlocked
        ? ' (접속 로그는 보안 규칙에서 삭제가 막혀 있어 남아 있습니다 — 점수와는 무관합니다)'
        : `, 접속 로그 ${r.logs}건`;
      note('tClearMessage', `삭제 완료 — 연습 기록 ${r.results}건${tail}`, true);
      loadStudents();
    })
    .catch(e => { btn.disabled = false; note('tClearMessage', '삭제 실패: ' + (e.message || '')); });
}

/* ═══ 대시보드 ═══ */
/* 랭킹 탭을 열 때는 학생별 최고점 요약(best, 학생 수만큼 읽기)만 읽는다.
 * 반 전체 기록(4천 건 이상)으로 정확히 다시 계산하는 것은 버튼을 눌렀을 때만 — 하루 읽기 한도(5만 건) 보호.
 * 전체 계산을 하면 그 결과로 학생들의 요약도 바로잡힌다. */
function renderRankingTable(tbodyId, list, emptyMsg) {
  const tb = $(tbodyId);
  tb.innerHTML = '';
  if (!list.length) { tb.innerHTML = `<tr><td colspan="4" class="px-4 py-4 text-center text-gray-500">${emptyMsg}</td></tr>`; return; }
  list.forEach(it => {
    const medal = { '1등':'🥇', '2등':'🥈', '3등':'🥉' }[it.rank] || it.rank;
    const tr = document.createElement('tr');
    tr.className = 'border-b hover:bg-yellow-50';
    tr.innerHTML = `<td class="px-4 py-3 text-center font-bold text-gray-700">${medal}</td>
      <td class="px-4 py-3 font-medium text-gray-900">${esc(it.name)}</td>
      <td class="px-4 py-3 text-center"><span class="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">${Levels.levelName(it.level)}</span></td>
      <td class="px-4 py-3 text-right font-bold text-orange-600">${it.score}<div class="text-xs font-normal text-gray-400">${it.levels}개 레벨</div></td>`;
    tb.appendChild(tr);
  });
}

function loadRanking(full) {
  const btn = $('tRankingFullBtn');
  if (full && btn) { btn.disabled = true; btn.textContent = '계산 중...'; }
  DB.getRanking(currentClass.code, 0, { full: !!full })
    .then(list => renderRankingTable('tRankingBody', list, '아직 기록이 없습니다.'))
    .catch(() => renderRankingTable('tRankingBody', [], '불러오기 실패'))
    .finally(() => { if (btn) { btn.disabled = false; btn.textContent = '전체 기록으로 다시 계산'; } });
}

/* ── 비교 날짜: 대상일은 오늘, 기준일은 그 앞의 '이전 등교일'을 자동으로 잡는다.
 *    기준일을 손으로 고치면 자동을 멈추고, '자동으로' 버튼을 누르면 다시 켠다. */
function offDays() { return (currentClass && currentClass.offDays) || []; }

function initCompareDates() {
  const todayKey = DB.dateKey(new Date());
  if (!$('compareDate2').value) $('compareDate2').value = todayKey;
  $('compareDate1').max = todayKey;
  $('compareDate2').max = todayKey;
  if (compareAuto) applyAutoBaseline();
  renderOffDays();
  updateCompareHeaders();
}

function applyAutoBaseline() {
  const d2 = $('compareDate2').value || DB.dateKey(new Date());
  const prev = SchoolDay.prevSchoolDay(d2, offDays());
  if (prev) $('compareDate1').value = prev;
}

function compareDateChanged(which) {
  if (which === 1) compareAuto = false;
  else if (compareAuto) applyAutoBaseline();
  updateCompareHeaders();
}

function setCompareAuto() {
  compareAuto = true;
  applyAutoBaseline();
  updateCompareHeaders();
  loadComparison();
}

function updateCompareHeaders() {
  const f = s => { if (!s) return '—'; const p = s.split('-'); return `${+p[1]}/${+p[2]}`; };
  const d1 = $('compareDate1').value, d2 = $('compareDate2').value;
  $('compareHeader1').textContent = `${f(d1)} 최고`;
  $('compareHeader2').textContent = `${f(d2)} 최고`;
  const hint = $('compareHint');
  if (!hint) return;
  const parts = [];
  if (compareAuto) {
    parts.push(`<span>기준일 <b class="text-slate-700">${SchoolDay.label(d1)}</b> = ${SchoolDay.label(d2)}의 이전 등교일 (자동)</span>`);
  } else {
    parts.push(`<span>기준일을 직접 골랐습니다.</span>
      <button type="button" class="px-2 py-0.5 rounded-md border border-slate-300 bg-white font-bold text-slate-600 hover:bg-slate-100" onclick="Teacher.setCompareAuto()">↺ 이전 등교일로 자동</button>`);
  }
  const why2 = SchoolDay.whyOff(d2, offDays());
  if (why2) parts.push(`<span class="text-amber-600 font-bold">${SchoolDay.label(d2)}은 ${why2}이라 등교일이 아닙니다.</span>`);
  hint.innerHTML = parts.join('');
}

/* ── 트랙 현황 — 위의 단추로 트랙을 고른다. 고른 트랙의 기록만 읽는다(DB.getBasicProgress) ── */
const GRID_TRACKS = ['basic', 'frac', 'fmul', 'dmul', 'area', 'review', 'review2'];   // 1~7 구역 순서
let gridTrack = 'basic';
function setGridTrack(t) { gridTrack = t; loadBasic(); }
function loadBasic(force) {
  $('tGridTracks').innerHTML = GRID_TRACKS.map(t =>
    `<button class="ttab${t === gridTrack ? ' ttab-on' : ''}" onclick="Teacher.setGridTrack('${t}')">${Levels.TRACKS[t].letter}. ${Levels.TRACKS[t].label}</button>`).join('');
  $('tBasicLegend').classList.toggle('hidden', gridTrack !== 'basic');
  $('tTrackLegend').classList.toggle('hidden', gridTrack === 'basic');
  if (gridTrack === 'basic') return loadBasicGrid(force);
  return loadTrackGrid(gridTrack, force);
}

/* ═══ 오늘 — 번호 순 표: 지금 레벨 · 지난번 → 오늘 맞힌 개수 · 오늘 목표 · 오늘 통과 여부 (기준은 levels.js todayGoal)
 *  + 살펴볼 점(수학 앱 조사 B안 ③, 2026-12-18): 틀린 직후 나감 · 고친 문제 · 지금 레벨에 머문 날 수. CSV 내려받기(번호만) ═══ */
const STUCK_DAYS = 3;
let todayRows = [];
function loadToday(force) {
  const tb = $('tTodayBody'), code = currentClass.code;
  tb.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-center text-gray-500">불러오는 중...</td></tr>';
  DB.getToday(code, currentClass.basicStart, force).then(list => {
    if (currentTab !== 'today' || !currentClass || currentClass.code !== code) return;
    let nDone = 0, nTry = 0, nNone = 0, nLook = 0;
    const md = d => d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8))}` : '';
    todayRows = [];
    tb.innerHTML = list.map(it => {
      const g = it.goal;
      if (!g) { todayRows.push([it.no, '모든 레벨 끝냄', '', '', '', '', '', '', '']);
        return `<tr class="border-b"><td class="px-3 py-2 text-center font-bold">${esc(it.no)}</td>
        <td class="px-3 py-2 text-slate-400" colspan="5">모든 레벨 끝냄</td></tr>`; }
      const lv = `<b>${Levels.levelName(g.level)}</b> <span class="text-xs text-slate-500">${esc(Levels.LEVEL_CONFIGS[g.level].label)}</span>`;
      const prev = g.first ? '<span class="text-slate-400">처음</span>' : `<b>${g.prev}</b>/${g.size} <span class="text-xs text-slate-400">${md(g.prevDate)}</span>`;
      const now = g.passed ? `<b class="t-ok">${g.solved ? g.best + '/' + g.size : '통과'}</b>` : g.solved ? `<b>${g.best}</b>/${g.size}` : '<span class="text-slate-400">-</span>';
      const goal = g.first ? '1판 풀기' : Levels.goalText(g.level, g.goal);
      let st, cls;
      if (g.done) { st = g.passed ? '✓ 통과' : g.review.length ? `✓ 복습 ${g.review.map(Levels.levelName).join(', ')} 통과` : '✓ 달성'; cls = 'td-st-done'; nDone++; }
      else if (it.today) { st = g.solved ? '아직' : '다른 레벨만'; cls = 'td-st-try'; nTry++; }
      else { st = '기록 없음'; cls = 'td-st-none'; nNone++; }
      const stuck = it.days >= STUCK_DAYS;
      if (it.quit || stuck) nLook++;
      const look = [
        it.quit ? `<span class="td-look td-look-quit" title="오늘 틀린 문제 바로 뒤에 그만둔 판">틀린 직후 나감 ${it.quit}</span>` : '',
        stuck ? `<span class="td-look td-look-stuck" title="지금 레벨을 푼 날 수(아직 통과 전)">이 레벨 ${it.days}일째</span>` : '',
        it.fixes ? `<span class="td-look td-look-fix" title="오늘 '다시 해 보기'에서 고친 문제">고침 ${it.fixes}</span>` : ''
      ].join('');
      todayRows.push([it.no, Levels.levelName(g.level), g.first ? '처음' : `${g.prev}/${g.size}`, g.solved ? `${g.best}/${g.size}` : (g.passed ? '통과' : ''),
        goal, st, it.quit || 0, it.fixes || 0, it.days || 0]);
      return `<tr class="border-b hover:bg-slate-50${it.quit || stuck ? ' td-row-look' : ''}">
        <td class="px-3 py-2 text-center font-bold text-slate-700">${esc(it.no)}</td>
        <td class="px-3 py-2">${lv}</td>
        <td class="px-3 py-2 text-right whitespace-nowrap">${prev}</td>
        <td class="px-3 py-2 text-right whitespace-nowrap">${now}</td>
        <td class="px-3 py-2 text-right whitespace-nowrap">${goal}</td>
        <td class="px-3 py-2 text-center"><span class="td-st ${cls}">${st}</span>${look ? `<div class="td-looks">${look}</div>` : ''}</td></tr>`;
    }).join('') || '<tr><td colspan="6" class="px-4 py-4 text-center text-gray-500">학생이 없습니다.</td></tr>';
    $('tTodaySummary').textContent = `${DB.dateKey(new Date())} 기준 · 결석은 따로 빼지 않습니다. · 살펴볼 점: '틀린 직후 나감' = 오늘 오답 바로 뒤에 그만둔 판, '이 레벨 n일째' = 지금 레벨을 ${STUCK_DAYS}일 이상 푼 학생(아직 통과 전), '고침' = 오답 뒤 비슷한 문제를 맞힌 수.`;
    $('tTodayCards').innerHTML = `<div class="tc tc-done"><b>${nDone}</b>명<span>✓ 오늘 목표 달성</span></div>
      <div class="tc tc-try"><b>${nTry}</b>명<span>풀었지만 아직</span></div>
      <div class="tc tc-none"><b>${nNone}</b>명<span>오늘 기록 없음</span></div>
      <div class="tc tc-look"><b>${nLook}</b>명<span>👀 살펴볼 학생</span></div>`;
  }).catch(() => { tb.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-center text-red-500">불러오기 실패</td></tr>'; });
}
/** 오늘 표 CSV 내려받기 — 번호만(이름 없음). 엑셀에서 한글이 깨지지 않게 BOM 을 붙인다 */
function downloadToday() {
  if (!todayRows.length) return;
  const head = ['번호', '지금 레벨', '지난번', '오늘', '오늘 목표', '오늘 통과', '틀린 직후 나감', '고친 문제', '이 레벨 푼 날 수'];
  const q = v => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const csv = '\ufeff' + [head].concat(todayRows).map(r => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `today_${DB.dateKey(new Date())}.csv`;   // 파일 이름은 영어로(한글 이름이 일부 브라우저에서 download 로 바뀜)
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* 소수의 곱셈 · 도형의 넓이 — 번호 × 레벨. ✓ 통과 · 15/20 최근 문제 창 정답 수 · 테두리 = 지금 할 레벨(열린 레벨 중 통과 못 한 첫 레벨) */
function loadTrackGrid(track, force) {
  const L = Levels, code = currentClass.code, levels = L.TRACKS[track].levels;
  $('tBasicHead').innerHTML = `<tr class="bg-slate-200 text-xs text-slate-800">
      <th class="px-2 py-2 sticky left-0 bg-slate-200">번호</th>
      ${levels.map(lv => `<th class="px-1 py-2" title="${lv} · ${L.LEVEL_CONFIGS[lv].label}">${L.levelName(lv)}</th>`).join('')}
      <th class="px-2 py-2 border-l border-slate-300">통과</th></tr>`;
  const tb = $('tBasicBody'), span = levels.length + 2;
  tb.innerHTML = `<tr><td colspan="${span}" class="px-4 py-4 text-center text-gray-500">불러오는 중...</td></tr>`;
  Promise.all([DB.getBasicProgress(code, force, track), DB.getStudents(code)]).then(([prog, students]) => {
    if (gridTrack !== track) return;   // 불러오는 사이에 다른 트랙을 눌렀으면 버린다
    const nos = [...new Set([...students.map(s => String(s.number)), ...Object.keys(prog)])].sort((a, b) => Number(a) - Number(b));
    let anyTry = 0, anyPass = 0;
    tb.innerHTML = nos.map(no => {
      const p = prog[no] || { passed: {}, recent: {}, solved: {} };
      // 복습은 순서 없이 아무 단계나 풀어서 '지금 할 레벨' 테두리를 두지 않는다
      const now = L.TRACKS[track].extra ? null : levels.find(lv => !p.passed[lv] && L.isLevelUnlocked(lv, p.passed)) || null;
      const nPass = levels.filter(lv => p.passed[lv]).length;
      if (prog[no]) anyTry++;
      if (nPass) anyPass++;
      const cells = levels.map(lv => {
        let txt = '', cls = '';
        if (p.passed[lv]) { txt = '✓'; cls = 'bb-pass'; }
        else if (p.recent[lv] && p.recent[lv].length) { txt = `${L.windowCorrect(p.recent[lv])}/${L.shownSize(lv, p.recent[lv])}`; cls = 'bb-try'; }
        const tip = p.solved[lv] ? ` title="${L.levelName(lv)} · 푼 문제 ${p.solved[lv]}개"` : '';
        return `<td class="bb-cell ${cls}${lv === now && prog[no] ? ' bb-now' : ''}"${tip}>${txt}</td>`;
      }).join('');
      return `<tr class="border-b border-slate-100"><td class="px-2 py-2 text-center font-black sticky left-0 bg-white">${no}</td>${cells}
        <td class="px-2 py-2 text-center font-bold border-l border-slate-200">${nPass}/${levels.length}</td></tr>`;
    }).join('') || `<tr><td colspan="${span}" class="px-4 py-4 text-center text-gray-500">학생이 없습니다.</td></tr>`;
    $('tBasicSummary').textContent = `${L.TRACKS[track].label} — 시작한 학생 ${anyTry}명 · 하나라도 통과한 학생 ${anyPass}명`;
  }).catch(e => { tb.innerHTML = `<tr><td colspan="${span}" class="px-4 py-4 text-center text-red-500">불러오지 못했습니다: ${e.message || e}</td></tr>`; });
}

/* 기초 연산 통과 현황 (번호 × B1~B10) */
function loadBasicGrid(force) {
  const L = Levels, code = currentClass.code;
  const lineName = { sub: '뺄셈', mul: '곱셈', div: '나눗셈', fm: '약수·배수' };
  $('tBasicHead').innerHTML = `<tr class="bg-slate-200 text-xs text-slate-800">
      <th rowspan="2" class="px-2 py-2 sticky left-0 bg-slate-200">번호</th><th rowspan="2" class="px-2 py-2">묶음</th>
      ${Object.keys(L.BASIC_LINES).map(k => `<th colspan="${L.BASIC_LINES[k].length}" class="px-2 py-1 border-l border-slate-300">${lineName[k]}</th>`).join('')}
      <th rowspan="2" class="px-2 py-2 border-l border-slate-300">통과</th></tr>
    <tr class="bg-slate-100 text-xs text-slate-600">${L.BASIC_ORDER.map(lv =>
      `<th class="px-1 py-1 ${L.BASIC_LINES[Object.keys(L.BASIC_LINES).find(k => L.BASIC_LINES[k][0] === lv)] ? 'border-l border-slate-300' : ''}" title="${lv} · ${L.LEVEL_CONFIGS[lv].label}">${L.levelName(lv)}</th>`).join('')}</tr>`;
  const tb = $('tBasicBody');
  tb.innerHTML = `<tr><td colspan="${L.BASIC_ORDER.length + 3}" class="px-4 py-4 text-center text-gray-500">불러오는 중...</td></tr>`;
  Promise.all([DB.getBasicProgress(code, force), DB.getStudents(code)]).then(([prog, students]) => {
    if (gridTrack !== 'basic') return;
    const starts = currentClass.basicStart || {};
    const nos = [...new Set([...students.map(s => String(s.number)), ...Object.keys(starts), ...Object.keys(prog)])]
      .sort((a, b) => Number(a) - Number(b));
    const lineStart = lv => Object.keys(L.BASIC_LINES).some(k => L.BASIC_LINES[k][0] === lv);
    let anyPass = 0;
    tb.innerHTML = nos.map(no => {
      const p = prog[no] || { passed: {}, recent: {}, solved: {} };
      const st = starts[no] || null;
      const now = L.nextBasicLevel(st, p.passed);
      const nPass = L.BASIC_ORDER.filter(lv => p.passed[lv]).length;
      if (nPass) anyPass++;
      const cells = L.BASIC_ORDER.map(lv => {
        const edge = lineStart(lv) ? ' border-l border-slate-200' : '';
        const nowCls = lv === now ? ' bb-now' : '';
        let txt = '', cls = '';
        if (p.passed[lv]) { txt = '✓'; cls = 'bb-pass'; }
        else if (p.recent[lv] && p.recent[lv].length) { txt = `${L.windowCorrect(p.recent[lv])}/${L.shownSize(lv, p.recent[lv])}`; cls = 'bb-try'; }
        else if (L.basicSkipped(st, lv)) { txt = '⤼'; cls = 'bb-skip'; }
        const tip = p.solved[lv] ? ` title="${L.levelName(lv)} · 푼 문제 ${p.solved[lv]}개"` : '';
        return `<td class="bb-cell ${cls}${nowCls}${edge}"${tip}>${txt}</td>`;
      }).join('');
      return `<tr class="border-b border-slate-100"><td class="px-2 py-2 text-center font-black sticky left-0 bg-white">${no}</td>
        <td class="px-2 py-2 text-center font-bold text-slate-500">${st && st.g ? st.g : (st ? '·' : '<span class="text-slate-300">-</span>')}</td>${cells}
        <td class="px-2 py-2 text-center font-bold border-l border-slate-200">${nPass}/${L.BASIC_ORDER.length}</td></tr>`;
    }).join('') || `<tr><td colspan="${L.BASIC_ORDER.length + 3}" class="px-4 py-4 text-center text-gray-500">학생이 없습니다.</td></tr>`;
    const noStart = nos.filter(no => !starts[no]).length;
    $('tBasicSummary').textContent = `기초 레벨을 하나라도 통과한 학생 ${anyPass}명` + (noStart ? ` · 시작점이 없는 번호 ${noStart}개(B1부터 차례로 나옴)` : '');
  }).catch(e => { tb.innerHTML = `<tr><td colspan="${L.BASIC_ORDER.length + 3}" class="px-4 py-4 text-center text-red-500">불러오지 못했습니다: ${e.message || e}</td></tr>`; });
}

/* ── 기초 연산 시작점 (반 설정, Firestore classes/{code}.basicStart — 형식은 levels.js parseBasicStart) ── */
function renderBasicStart() {
  const map = (currentClass && currentClass.basicStart) || {};
  const n = Object.keys(map).length;
  $('basicStartCount').textContent = n ? `· ${n}명` : '';
  if (document.activeElement !== $('basicStartText')) $('basicStartText').value = Levels.formatBasicStart(map);
}
function saveBasicStart() {
  const msg = $('basicStartMessage');
  const { map, errors } = Levels.parseBasicStart($('basicStartText').value);
  if (errors.length) { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = errors[0] + (errors.length > 1 ? ` 외 ${errors.length - 1}건` : ''); return; }
  msg.className = 'text-sm font-bold text-gray-500'; msg.textContent = '저장 중...';
  DB.setBasicStart(currentClass.code, map).then(m => {
    currentClass.basicStart = m;
    msg.className = 'text-sm font-bold text-emerald-600'; msg.textContent = `저장했습니다 (${Object.keys(m).length}명)`;
    setTimeout(() => msg.textContent = '', 3000);
    renderBasicStart();
    if (currentTab === 'basic') loadBasic();
  }).catch(e => { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '저장 실패: ' + (e.message || ''); });
}

/* ── 반 보스 · 코인 · 별명 · 학년 말 백업 · TV 섬 (js/teacher-game-ui.js 에 분리) ── */
const gameCtx = {
  getClass: () => currentClass,
  isCurrent: code => !!(currentClass && currentClass.code === code),
  offDays
};
function renderGame(force) { TeacherGameUI.renderGame(gameCtx, force); }
function saveGame(on) { TeacherGameUI.saveGame(gameCtx, on); }
function restartGame() { TeacherGameUI.restartGame(gameCtx); }
function showIsland(killed) { TeacherGameUI.showIsland(killed); }

/* ── 등교 안 하는 날 (반 설정, Firestore classes/{code}.offDays) ── */
function renderOffDays() {
  const list = offDays();
  $('offDaysCount').textContent = list.length ? `· ${list.length}일 등록` : '';
  if (document.activeElement !== $('offDaysText')) $('offDaysText').value = list.join('\n');
}

function saveOffDays() {
  const msg = $('offDaysMessage');
  msg.className = 'text-sm font-bold text-gray-500'; msg.textContent = '저장 중...';
  DB.setOffDays(currentClass.code, $('offDaysText').value).then(list => {
    currentClass.offDays = list;
    msg.className = 'text-sm font-bold text-emerald-600'; msg.textContent = `저장했습니다 (${list.length}일)`;
    setTimeout(() => msg.textContent = '', 3000);
    renderOffDays();
    if (compareAuto) applyAutoBaseline();
    updateCompareHeaders();
    loadComparison();
  }).catch(e => { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '저장 실패: ' + (e.message || ''); });
}

function loadComparison() {
  updateCompareHeaders();
  const tb = $('tComparisonBody');
  tb.innerHTML = '<tr><td colspan="5" class="px-4 py-4 text-center text-gray-500">불러오는 중...</td></tr>';
  DB.getComparison(currentClass.code, $('compareDate1').value, $('compareDate2').value).then(list => {
    tb.innerHTML = '';
    if (!list.length) { tb.innerHTML = '<tr><td colspan="5" class="px-4 py-4 text-center text-gray-500">비교할 기록이 없습니다.</td></tr>'; return; }
    list.forEach(it => {
      const dc = it.diff === null ? 'text-gray-400' : it.diff > 0 ? 'text-emerald-600' : it.diff < 0 ? 'text-rose-600' : 'text-slate-600';
      const cell = (s, lv) => s === null ? '<span class="text-gray-400">-</span>'
        : `<div class="font-bold text-slate-800">${s}</div><div class="text-xs text-slate-500">${Levels.levelName(lv)}</div>`;
      const diff = it.diff === null ? '-' : it.diff > 0 ? `+${it.diff}` : `${it.diff}`;
      const tr = document.createElement('tr');
      tr.className = 'border-b hover:bg-slate-50';
      tr.innerHTML = `<td class="px-4 py-3 text-center font-bold text-slate-700">${esc(it.studentNo)}</td>
        <td class="px-4 py-3 font-medium text-gray-900">${esc(it.name)}</td>
        <td class="px-4 py-3 text-right">${cell(it.score1, it.level1)}</td>
        <td class="px-4 py-3 text-right">${cell(it.score2, it.level2)}</td>
        <td class="px-4 py-3 text-right font-bold ${dc}">${diff}</td>`;
      tb.appendChild(tr);
    });
  }).catch(() => { tb.innerHTML = '<tr><td colspan="5" class="px-4 py-4 text-center text-red-500">불러오기 실패</td></tr>'; });
}

/* ═══ 접속 카드 인쇄 ═══ */
function qrDataURL(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createDataURL(6, 2);
}

function printCards() {
  $('tCardsMessage').textContent = '';
  DB.getStudents(currentClass.code).then(list => {
    if (!list.length) { $('tCardsMessage').textContent = '학생이 없습니다. 먼저 명단을 등록해 주세요.'; return; }
    const cards = list.map(s => `
      <div class="card">
        <div class="head"><span class="no">${esc(s.number)}번</span><span class="name">${esc(s.name)}</span></div>
        <img class="qr" src="${qrDataURL(studentLink(s.number))}" alt="QR"/>
        <div class="url">${location.host}${studentPath()}<br/>반 코드 <b>${currentClass.code}</b> · 내 번호 <b>${esc(s.number)}</b></div>
        <div class="pin">${s.pinHash ? '비밀번호는 선생님이 알려주신 것' : '비밀번호 없음'}</div>
      </div>`).join('');
    const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"/>
<title>${esc(currentClass.name)} — 접속 카드</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#1f2937;padding:10mm;background:#fff}
h1{font-size:14pt;margin-bottom:2mm}.note{font-size:9pt;color:#6b7280;margin-bottom:5mm}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}
.card{border:1.5px dashed #d1d5db;border-radius:3mm;padding:4mm;text-align:center;break-inside:avoid}
.head{display:flex;justify-content:center;align-items:baseline;gap:2mm;margin-bottom:2mm}
.no{font-size:9pt;color:#9a3412;font-weight:700}.name{font-size:13pt;font-weight:800}
.qr{width:30mm;height:30mm}.url{font-size:8pt;color:#6b7280;line-height:1.5;margin:1.5mm 0}
.pin{font-size:9pt;color:#374151}
.toolbar{margin-bottom:5mm}.toolbar button{padding:3mm 6mm;font-size:11pt;font-weight:700;border:none;border-radius:2mm;background:#6366f1;color:#fff;cursor:pointer}
@media print{.toolbar{display:none}body{padding:6mm}}
</style></head><body>
<div class="toolbar"><button onclick="window.print()">🖨️ 인쇄</button></div>
<h1>${esc(currentClass.name)} — 접속 카드</h1>
<p class="note">잘라서 한 장씩 나눠 주세요. QR을 찍으면 자기 번호 화면으로 바로 들어갑니다.</p>
<div class="grid">${cards}</div>
</body></html>`;
    const w = window.open('', '_blank');
    if (!w) { $('tCardsMessage').textContent = '팝업이 차단되었습니다. 이 사이트의 팝업을 허용해 주세요.'; return; }
    w.document.write(html);
    w.document.close();
  }).catch(e => { $('tCardsMessage').textContent = '명단을 불러오지 못했습니다: ' + (e.message || ''); });
}

function esc(s) { return Utils.escHTML(s); }

return {
  atTeacherPath, autoRoute, showLogin, exitToStudent, toggleMode, submitAuth, resetPassword, logout,
  createClass, backHome, copyLink, switchTab,
  saveStudent, bulkImport, clearRecords, loadRanking, loadComparison, updateCompareHeaders, compareDateChanged, setCompareAuto, saveOffDays, saveBasicStart, saveGame, restartGame, showIsland, loadBasic, loadToday, downloadToday, setGridTrack, printCards
};
})();
