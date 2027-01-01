/* db-battle.js — 반 배틀 실시간 데이터 저장소 (battle/now · bentries)
 * 코어 저장소는 db.js (DB._core), 배틀 계산은 battle.js, 보상 코인 적립은 db-game.js(DB.getGame/setGame).
 */
(() => {
const C = DB._core;
const battleRef = code => C.db().collection('classes').doc(code).collection('battle').doc('now');
const bentriesCol = code => C.db().collection('classes').doc(code).collection('bentries');

function cleanBattle(b) {
  if (!b || typeof b !== 'object' || !b.id) return null;
  return Object.assign({}, b, {
    id: String(b.id), minutes: Battle.cleanMinutes(b.minutes),
    state: ['open', 'running', 'done'].includes(b.state) ? b.state : 'done',
    prevRanks: b.prevRanks && typeof b.prevRanks === 'object' ? b.prevRanks : {},
    ranks: b.ranks && typeof b.ranks === 'object' ? b.ranks : {}
  });
}

async function getBattle(code) {
  if (C.isLocal()) return cleanBattle(C.LS.get(`cls.${code}.battle`, null));
  try { const d = await battleRef(code).get(); return d.exists ? cleanBattle(d.data()) : null; }
  catch (e) { console.warn('배틀 읽기 실패', e); return null; }
}

async function putBattle(code, b) {
  if (C.isLocal()) { C.LS.set(`cls.${code}.battle`, b); return cleanBattle(b); }
  await battleRef(code).set(b);
  return cleanBattle(b);
}

async function openBattle(code, level, minutes) {
  const cur = await getBattle(code);
  const prevRanks = cur ? (cur.state === 'done' ? cur.ranks : cur.prevRanks) : {};
  return putBattle(code, { id: String(Date.now()), level: String(level), minutes: Battle.cleanMinutes(minutes), state: 'open',
                           openTs: Date.now(), startTs: 0, endTs: 0, prevRanks: prevRanks || {}, ranks: {}, rewards: {}, coins: false });
}

async function startBattle(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'open') throw new Error('열린 배틀이 없어요.');
  const now = Date.now();
  return putBattle(code, Object.assign({}, cur, { state: 'running', startTs: now, endTs: now + cur.minutes * 60000 }));
}

async function endBattleNow(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'running') return cur;
  return putBattle(code, Object.assign({}, cur, { endTs: Math.min(cur.endTs, Date.now()) }));
}

async function cancelBattle(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'open') return cur;
  return putBattle(code, Object.assign({}, cur, { state: 'done', ranks: cur.prevRanks || {}, rewards: {}, coins: false, canceled: true }));
}

async function finishBattle(code) {
  const cur = await getBattle(code);
  if (!cur || cur.state !== 'running') return cur;
  const entries = await loadBattleEntries(code, cur.id);
  const rw = Battle.rewards(entries, cur, cur.prevRanks), ranks = Battle.ranksOf(entries);
  let coins = false;
  const game = await DB.getGame(code, true);
  if (Game.isOn(game)) {
    const by = {};
    Object.keys(rw).forEach(no => { const v = rw[no].total; if (v > 0) (by[v] = by[v] || []).push(no); });
    let adj = game.adj, ts = Date.now();
    Object.keys(by).forEach(v => { adj = Game.addAdj(adj, by[v], Number(v), 'battle', ts++); });
    if (Object.keys(by).length) await DB.setGame(code, Object.assign({}, game, { adj }));
    coins = true;
  }
  return putBattle(code, Object.assign({}, cur, { state: 'done', ranks, rewards: rw, coins, doneTs: Date.now() }));
}

function watchBattle(code, cb, onErr) {
  if (C.isLocal()) {
    let last = '';
    const tick = () => { const v = C.LS.get(`cls.${code}.battle`, null), s = JSON.stringify(v); if (s !== last) { last = s; cb(cleanBattle(v)); } };
    tick(); const t = setInterval(tick, 700);
    return () => clearInterval(t);
  }
  return battleRef(code).onSnapshot(d => cb(d.exists ? cleanBattle(d.data()) : null), e => { console.warn('배틀 듣기 실패', e); if (onErr) onErr(e); else cb(null); });
}

const entryId = (bid, no) => `${bid}_${no}`;
function cleanEntry(d) {
  return { bid: String(d.bid), studentNo: String(d.studentNo), score: Number(d.score) || 0, correct: Number(d.correct) || 0, wrong: Number(d.wrong) || 0,
           joinedTs: Number(d.joinedTs) || 0, lastTs: Number(d.lastTs) || 0, done: !!d.done };
}

async function loadBattleEntries(code, bid) {
  if (C.isLocal()) return Object.values(C.LS.get(`cls.${code}.bentries`, {})).filter(e => e && String(e.bid) === String(bid)).map(cleanEntry);
  const snap = await bentriesCol(code).where('bid', '==', String(bid)).get();
  return snap.docs.map(d => cleanEntry(d.data()));
}

function watchBattleEntries(code, bid, cb, onErr) {
  if (C.isLocal()) {
    let last = '';
    const tick = () => loadBattleEntries(code, bid).then(l => { const s = JSON.stringify(l); if (s !== last) { last = s; cb(l); } });
    tick(); const t = setInterval(tick, 700);
    return () => clearInterval(t);
  }
  return bentriesCol(code).where('bid', '==', String(bid)).onSnapshot(s => cb(s.docs.map(d => cleanEntry(d.data()))), e => { console.warn('참가자 듣기 실패', e); if (onErr) onErr(e); });
}

async function joinBattle(code, bid, studentNo) {
  const no = String(studentNo), id = entryId(bid, no), now = Date.now();
  const first = { bid: String(bid), studentNo: no, score: 0, correct: 0, wrong: 0, joinedTs: now, lastTs: now, done: false };
  if (C.isLocal()) {
    const all = C.LS.get(`cls.${code}.bentries`, {}); if (!all[id]) { all[id] = first; C.LS.set(`cls.${code}.bentries`, all); }
    return cleanEntry(all[id]);
  }
  const ref = bentriesCol(code).doc(id), d = await ref.get();
  if (d.exists) return cleanEntry(d.data());
  await ref.set(first);
  return first;
}

async function sendBattleEntry(code, bid, studentNo, st, done) {
  const no = String(studentNo), id = entryId(bid, no);
  const v = { bid: String(bid), studentNo: no, score: Math.max(0, Math.min(Battle.MAX_SCORE, Math.round(Number(st.score) || 0))),
              correct: Math.max(0, Math.round(Number(st.correct) || 0)), wrong: Math.max(0, Math.round(Number(st.wrong) || 0)), lastTs: Date.now() };
  if (done) v.done = true;
  if (C.isLocal()) { const all = C.LS.get(`cls.${code}.bentries`, {}); all[id] = Object.assign({ joinedTs: Date.now(), done: false }, all[id] || {}, v); C.LS.set(`cls.${code}.bentries`, all); return; }
  await bentriesCol(code).doc(id).set(v, { merge: true });
}

Object.assign(DB, {
  getBattle, openBattle, startBattle, endBattleNow, cancelBattle, finishBattle,
  watchBattle, loadBattleEntries, watchBattleEntries, joinBattle, sendBattleEntry
});
})();
