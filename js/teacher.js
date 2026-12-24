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
function loadRanking(full) {
  const btn = $('tRankingFullBtn');
  if (full && btn) { btn.disabled = true; btn.textContent = '계산 중...'; }
  DB.getRanking(currentClass.code, 0, { full: !!full })
    .then(list => App.renderRankingTable('tRankingBody', list, '아직 기록이 없습니다.'))
    .catch(() => App.renderRankingTable('tRankingBody', [], '불러오기 실패'))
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

/* ── 반 보스 (반 설정, Firestore classes/{code}/game/state — 규칙은 game.js) ──
 * 학생 수는 체력(= 학생 수 × 2) 계산에만 쓴다. 처음에는 명단 수에서 빼는 번호를 뺀 값을 채워 준다. */
let gameNow = null, gameStage = null;   // gameStage: 지금 보스 단계(불러오기 전에는 null)
function renderGame(force) {
  const code = currentClass.code;
  Promise.all([DB.getGame(code, force), DB.getStudents(code)]).then(([g, students]) => {
    if (!currentClass || currentClass.code !== code) return;
    gameNow = g;
    gameStage = null;
    const on = Game.isOn(g);
    $('gameState').textContent = on ? '· 켜짐' : '· 꺼짐';
    $('gameOnBtn').textContent = on ? '저장' : '켜기';
    $('gameOffBtn').classList.toggle('hidden', !on);
    $('gameRestartBtn').classList.toggle('hidden', !on);
    if (document.activeElement !== $('gameExclude')) $('gameExclude').value = g ? g.exclude.join(', ') : '';
    if (document.activeElement !== $('gameCoefs')) $('gameCoefs').value = (g && g.coefs ? g.coefs : Game.DEFAULT_COEFS).join(', ');
    // 한 번 시작한 게임을 꺼 둔 동안에는 지금 단계를 알 수 없으므로 계수를 잠근다(켠 뒤 바꾸기)
    $('gameCoefs').disabled = !on && !!(g && g.startTs);
    $('gameCoefs').title = $('gameCoefs').disabled ? '게임을 켠 뒤에 바꿀 수 있어요' : '';
    if (document.activeElement !== $('gameN')) {
      const ex = g ? g.exclude : [];
      $('gameN').value = g && g.base ? Math.round(g.base / 2) : (students.filter(st => ex.indexOf(String(st.number)) === -1).length || '');
    }
    renderYear(code);
    if (!on) { $('gameBoss').innerHTML = ''; $('gameNicks').innerHTML = ''; $('gameCoins').innerHTML = ''; return; }
    renderNicks(code);
    renderCoins(code);
    return DB.getBoss(code, null, { force }).then(b => {
      if (!b || !currentClass || currentClass.code !== code) return;
      gameStage = b.boss.stage;
      lastBoss = b.boss;
      const boss = b.boss, pct = Math.max(0, Math.min(100, (boss.hp / boss.max) * 100));
      // 계수 조정 안내 — 지금 보스가 오래 버티거나, 바로 앞 보스가 너무 빨리 쓰러졌을 때
      const isSD = d => SchoolDay.isSchoolDay(d, offDays());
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

/* ── 코인: 칭찬 코인·코인 조정·번호별 코인 표 (G6) ──
 * 칭찬 5~20, 조정 ±500(빼기 가능). 게임 설정(game/state.adj)에 적고, 학생 코인은 기록에서 다시 계산한 값에 더한다. 번호만 쓴다. */
function renderCoins(code) {
  const box = $('gameCoins');
  box.innerHTML = '<p class="text-xs text-slate-500">코인 표를 불러오는 중...</p>';
  DB.getCoinTable(code).then(list => {
    if (!currentClass || currentClass.code !== code) return;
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
        setTimeout(() => renderCoins(code), 800);
      }).catch(e => say('저장 실패: ' + ((e && e.message) || '')));
    };
    box.querySelectorAll('[data-praise]').forEach(b => b.onclick = () => give('praise', Number(b.dataset.praise)));
    box.querySelector('[data-fix]').onclick = () => give('fix', Number($('coinFix').value));
    box.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => {
      const [no, ts] = b.dataset.undo.split(':');
      b.disabled = true; b.textContent = '취소 중';
      DB.removeCoinAdj(code, no, Number(ts)).then(next => { gameNow = next; renderCoins(code); })
        .catch(e => { b.disabled = false; b.textContent = '취소'; say('취소 실패: ' + ((e && e.message) || '')); });
    });
  }).catch(e => { box.innerHTML = `<p class="text-xs text-red-500">코인 표를 불러오지 못했습니다: ${esc(e.message || e)}</p>`; });
}

/* ── 학년 말: 기록 백업 → 게임 초기화 (G6, 선생님 결정: 기록만 백업, 게임은 초기화) ──
 * 백업을 먼저 내려받아야 초기화 버튼이 열린다. 초기화는 번호별 게임 요약(데미지·코인·코스튬·캐릭터·별명)을 지우고 게임을 끈다.
 * 연습·도전 기록은 지우지 않는다. 백업 파일에는 이름·별명이 없다(번호만). */
let backupDone = '';
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function renderYear(code) {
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
      renderYear(code);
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
      renderGame(true);
      setTimeout(() => { const m = $('yearMessage'); if (m) { m.className = 'text-sm font-bold text-emerald-600'; m.textContent = `초기화했습니다 (번호별 요약 ${n}개 삭제, 게임 꺼짐). 기록은 그대로입니다.`; } }, 600);
    }).catch(e => { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '초기화 실패: ' + ((e && e.message) || ''); });
  };
}
/** 학생 별명 — 학생이 직접 입력(선생님 결정 2026-12-17). 진짜 이름이면 '지우기'로 지운다(학생은 다음에 새로 입력) */
function renderNicks(code) {
  const box = $('gameNicks');
  DB.loadNicks(code).then(list => {
    if (!currentClass || currentClass.code !== code) return;
    box.innerHTML = `<div class="text-sm font-black text-slate-700">학생 별명 <span class="text-xs font-normal text-slate-500">· 학생 본인과 이 화면에만 보입니다. 진짜 이름이면 지워 주세요.</span></div>
      ${list.length ? `<table class="w-full text-sm mt-1 bg-white rounded-lg overflow-hidden"><tbody>
        ${list.map(x => `<tr class="border-t"><td class="px-2 py-1 w-16 text-center font-bold">${esc(x.studentNo)}번</td><td class="px-2 py-1 font-bold">${esc(x.nick)}</td>
          <td class="px-2 py-1 w-20 text-right"><button class="px-2 py-1 text-xs font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50" data-no="${esc(x.studentNo)}">지우기</button></td></tr>`).join('')}
      </tbody></table>` : '<p class="text-xs text-slate-500 mt-1">아직 별명을 쓴 학생이 없습니다.</p>'}`;
    box.querySelectorAll('[data-no]').forEach(b => b.onclick = () => {
      b.disabled = true; b.textContent = '지우는 중';
      DB.clearNick(code, b.dataset.no).then(() => renderNicks(code))
        .catch(e => { b.disabled = false; b.textContent = '지우기'; alert('지우지 못했습니다: ' + ((e && e.message) || '')); });
    });
  }).catch(e => { box.innerHTML = `<p class="text-xs text-red-500">별명을 불러오지 못했습니다: ${esc(e.message || e)}</p>`; });
}
function gameSave(next, okText) {
  const msg = $('gameMessage');
  msg.className = 'text-sm font-bold text-gray-500'; msg.textContent = '저장 중...';
  return DB.setGame(currentClass.code, next).then(() => {
    msg.className = 'text-sm font-bold text-emerald-600'; msg.textContent = okText;
    setTimeout(() => msg.textContent = '', 3000);
    renderGame(true);
  }).catch(e => {
    msg.className = 'text-sm font-bold text-red-500';
    msg.textContent = /permission|insufficient/i.test(String(e && (e.code || e.message)))
      ? '저장 실패: 보안 규칙을 먼저 배포해야 합니다 (firebase deploy --only firestore:rules)'
      : '저장 실패: ' + ((e && e.message) || '');
  });
}
function saveGame(on) {
  const msg = $('gameMessage');
  const n = Math.round(Number($('gameN').value));
  if (on && !(n >= 1 && n <= 1000)) { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '학생 수를 적어 주세요.'; return; }
  const g = gameNow || {};
  // 처음 켤 때만 시작 시각을 정한다. 껐다 켜도 이어서 센다(새로 시작은 따로 버튼)
  const typed = Game.parseCoefs($('gameCoefs').value);
  if (on && $('gameCoefs').value.trim() && !typed.length) { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '단계 계수는 1, 1.1, 1.3 처럼 숫자를 쉼표로 적어 주세요.'; return; }
  // 이미 켜져 있으면 지금 단계까지는 계수를 그대로 둔다(깎은 체력·쓰러뜨린 보스 수가 바뀌지 않게)
  if (on && Game.isOn(g) && gameStage == null) { msg.className = 'text-sm font-bold text-red-500'; msg.textContent = '보스 정보를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.'; return; }
  const merged = !on && g.coefs ? { coefs: g.coefs, locked: false }   // 끌 때는 계수를 건드리지 않는다
    : Game.isOn(g) ? Game.mergeCoefs(g.coefs, typed, gameStage)
    : g.startTs ? { coefs: g.coefs || Game.DEFAULT_COEFS.slice(), locked: false }
    : { coefs: typed.length ? typed : Game.DEFAULT_COEFS.slice(), locked: false };
  const next = { on: !!on, startTs: g.startTs || Date.now(), base: n >= 1 ? n * 2 : (g.base || 0),
                 coefs: merged.coefs, exclude: Game.parseExclude($('gameExclude').value), adj: g.adj || {} };   // 칭찬·조정(G6)은 그대로
  gameSave(next, !on ? '껐습니다. 학생 화면에서 보스가 사라집니다.'
    : `저장했습니다 (1단계 체력 ${next.base})${merged.locked ? ` · ${gameStage}단계까지의 계수는 그대로 두었습니다` : ''}`);
}
/** 반 공동 섬을 화면 가득 — 수업 시작에 TV로 띄우는 용도. 번호·캐릭터 없이 섬만 */
let lastBoss = null;   // TV 화면 위 보스 막대용 — 반 보스 탭에서 읽은 값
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
function restartGame() {
  if (!gameNow) return;
  if (!confirm('보스를 1단계부터 새로 시작할까요?\n지금까지 깎은 체력은 0이 됩니다. 학생들의 연습·도전 기록은 지워지지 않습니다.')) return;
  gameStage = null;
  gameSave(Object.assign({}, gameNow, { startTs: Date.now() }), '1단계부터 새로 시작했습니다.');
}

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

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}

return {
  atTeacherPath, autoRoute, showLogin, exitToStudent, toggleMode, submitAuth, resetPassword, logout,
  createClass, backHome, copyLink, switchTab,
  saveStudent, bulkImport, clearRecords, loadRanking, loadComparison, updateCompareHeaders, compareDateChanged, setCompareAuto, saveOffDays, saveBasicStart, saveGame, restartGame, showIsland, loadBasic, loadToday, downloadToday, setGridTrack, printCards
};
})();
