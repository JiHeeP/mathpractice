/* battle.js — 반 배틀(경쟁 모드) · 계산만 담는다. 저장·읽기는 db.js, 화면은 battle-ui.js
 *
 * 선생님 결정 (2026-12-20)
 *   - 클래스카드 '배틀'처럼: 교사가 열고 → 학생이 참가 → 교사가 시작. 반 전체가 '같은 레벨' 문제를 정해진 시간 동안 푼다.
 *   - 1인 점수 순위: 교사 TV 에 위 3명을 크게, 그 아래 전체 순위.
 *   - 코인: 처음부터 끝까지 참가 5 · 1·2·3위 50/40/30 · 지난번 배틀보다 순위가 오르면 +20.
 *   - 배틀 판은 통과·오늘 목표·레벨 진도·보스 데미지에 들어가지 않는다(기록 results 에 저장하지 않음).
 *
 *   - 틀리면 정답을 4초 보고 넘어간다. '같은 문제'는 레벨이 같다는 뜻이고 숫자는 기기마다 다르다(2026-12-22).
 *
 * 점수(클로드 초안, 선생님께 알림): 정답 100점 · 오답 0점(깎지 않음) · 3연속 정답마다 +20.
 * 순위: 점수가 같으면 같은 등수(1, 1, 3…). 0점은 등수·보상 없음.
 * 코인은 교사 화면이 배틀을 끝낼 때 게임 설정의 칭찬·조정 목록(game/state.adj)에 k:'battle' 로 더한다
 *   → 학생 코인은 지금처럼 기록 + adj 로 다시 계산된다(규칙·코인 계산 그대로).
 */
(() => {
const PTS = 100, COMBO_EVERY = 3, COMBO_BONUS = 20;
const JOIN_COIN = 5, RANK_COINS = [50, 40, 30], RANKUP_COIN = 20;
const MINUTES = [3, 4, 5, 7], DEFAULT_MIN = 4;
const FINAL_WAIT_MS = 8000;   // 시간이 끝난 뒤 학생 기기의 마지막 점수가 올라올 때까지 기다리는 시간
const SEND_EVERY_MS = 2000;   // 학생 점수를 서버에 보내는 간격(무료 요금제 읽기·쓰기 아끼기)
const MAX_SCORE = 50000;
const WRONG_WAIT_SEC = 4;       // 틀리면 정답을 보며 기다리는 시간 — 4개 중 고르는 레벨에서 찍기가 풀기보다 유리하지 않게(선생님 선택 2026-12-22)

/** 한 문제를 푼 뒤 점수 — st = { score, correct, wrong, streak } (원본은 그대로) */
function answer(st, ok) {
  const s = Object.assign({ score: 0, correct: 0, wrong: 0, streak: 0 }, st || {});
  if (!ok) return Object.assign(s, { wrong: s.wrong + 1, streak: 0 });
  const streak = s.streak + 1;
  const bonus = streak % COMBO_EVERY === 0 ? COMBO_BONUS : 0;
  return Object.assign(s, { score: Math.min(MAX_SCORE, s.score + PTS + bonus), correct: s.correct + 1, streak, bonus });
}

/** 참가자 목록 → 순위 [{ no, score, correct, rank }] — 점수 높은 순, 같은 점수는 같은 등수, 0점은 rank 0(등수 없음) */
function rankList(entries) {
  const list = (entries || []).filter(e => e && e.studentNo != null)
    .map(e => ({ no: String(e.studentNo), score: Math.max(0, Number(e.score) || 0), correct: Number(e.correct) || 0,
                 wrong: Number(e.wrong) || 0, joinedTs: Number(e.joinedTs) || 0, done: !!e.done }))
    .sort((a, b) => b.score - a.score || Number(a.no) - Number(b.no) || a.no.localeCompare(b.no));
  let rank = 0;
  list.forEach((e, i) => {
    if (e.score <= 0) { e.rank = 0; return; }
    if (i === 0 || e.score !== list[i - 1].score) rank = i + 1;
    e.rank = rank;
  });
  return list;
}

/** 처음부터 끝까지 참가했나 — 시작 전에 들어왔고(대기실), 시간이 끝날 때까지 남아 있었고(done), 한 문제라도 풀었음 */
function fullJoin(e, battle) {
  const start = Number(battle && battle.startTs) || 0;
  const tried = (Number(e && e.correct) || 0) + (Number(e && e.wrong) || 0) > 0;
  return !!(e && e.done && tried && start && Number(e.joinedTs) > 0 && Number(e.joinedTs) <= start);
}

/** 보상 — { 번호: { join, place, up, total, rank, prev } }
 *  prevRanks = 지난번 배틀의 { 번호: 등수 } (지난번에 등수가 없던 학생은 '순위 상승' 없음) */
function rewards(entries, battle, prevRanks) {
  const prev = prevRanks || {}, out = {};
  rankList(entries).forEach(e => {
    const join = fullJoin(e, battle) ? JOIN_COIN : 0;
    const place = e.rank >= 1 && e.rank <= RANK_COINS.length ? RANK_COINS[e.rank - 1] : 0;
    const p = Number(prev[e.no]) || 0;
    const up = e.rank > 0 && p > 0 && e.rank < p ? RANKUP_COIN : 0;
    out[e.no] = { join, place, up, total: join + place + up, rank: e.rank, prev: p };
  });
  return out;
}

/** 끝난 배틀의 등수 표 { 번호: 등수 } — 다음 배틀의 '지난번 순위'가 된다(0점은 빼고) */
function ranksOf(entries) {
  const out = {};
  rankList(entries).forEach(e => { if (e.rank > 0) out[e.no] = e.rank; });
  return out;
}

/** 보상 한 줄 설명 — '참가 5 · 2위 40 · 순위 올림 20' */
function rewardText(r) {
  if (!r || !r.total) return '';
  const parts = [];
  if (r.join) parts.push(`참가 ${r.join}`);
  if (r.place) parts.push(`${r.rank}위 ${r.place}`);
  if (r.up) parts.push(`순위 올림 ${r.up}`);
  return parts.join(' · ');
}

/** 아직 안 들어온 번호 — 명단 번호에서 참가한 번호와 게임에서 뺀 번호(18·99 등)를 뺀다 */
function missing(numbers, entries, exclude) {
  const out = new Set([...(entries || []).map(e => String(e.studentNo)), ...(exclude || []).map(String)]);
  return (numbers || []).map(String).filter(n => !out.has(n));
}

/** 교사가 고른 시간(분) 확인 */
function cleanMinutes(m) { const n = Number(m); return MINUTES.includes(n) ? n : DEFAULT_MIN; }

/** 남은 초 — 학생·교사 기기 시계가 조금 달라도 배틀 길이보다 길게 나오지 않게 */
function secondsLeft(battle, now) {
  if (!battle || battle.state !== 'running') return 0;
  const len = cleanMinutes(battle.minutes) * 60;
  const left = Math.ceil((Number(battle.endTs) - (now || Date.now())) / 1000);
  return Math.max(0, Math.min(len, left));
}

window.Battle = { PTS, COMBO_EVERY, COMBO_BONUS, JOIN_COIN, RANK_COINS, RANKUP_COIN, MINUTES, DEFAULT_MIN, FINAL_WAIT_MS, SEND_EVERY_MS, MAX_SCORE, WRONG_WAIT_SEC,
                  answer, rankList, fullJoin, rewards, ranksOf, rewardText, missing, cleanMinutes, secondsLeft };
})();
