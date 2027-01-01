/* db-game.js — 게임 데이터 저장소 (반 보스 · 지갑/막타 · 캐릭터/별명 · 상점 트랜잭션 · 칭찬 코인 · 학년 말 백업/초기화)
 * 코어 저장소(Firestore/localStorage/캐시)는 db.js (DB._core), 순수 규칙·계산은 game.js · avatar.js.
 */
(() => {
const C = DB._core;
const WALLET_CACHE_MS = 3 * 60 * 1000;
const KILL_FRESH_MS = 2 * 60 * 1000;

const gameRef = code => C.db().collection('classes').doc(code).collection('game').doc('state');
const walletCol = code => C.db().collection('classes').doc(code).collection('wallet');

const syncedWallet = {};
const looksCache = {};
const shopCache = {};
const killChecked = {};

function clearCodeCaches(code) {
  Object.keys(syncedWallet).forEach(k => { if (k.startsWith(code + ':')) delete syncedWallet[k]; });
  Object.keys(shopCache).forEach(k => { if (k.startsWith(code + ':')) delete shopCache[k]; });
  Object.keys(looksCache).forEach(k => { if (k.startsWith(code + ':')) delete looksCache[k]; });
  C.dropCache('wallets:' + code);
}

// DB.clearRecords 호출 시 게임 로컬/메모리 캐시도 함께 정리
C.onClear(code => {
  clearCodeCaches(code);
  if (C.isLocal()) ['kills', 'looks', 'shop'].forEach(k => C.LS.del(`cls.${code}.${k}`));
});

/* ═══ 반 보스 설정 · 지갑 요약 ═══ */
function cleanAdj(a) {
  const out = {};
  if (!a || typeof a !== 'object') return out;
  Object.keys(a).slice(0, 60).forEach(no => {
    const l = (Array.isArray(a[no]) ? a[no] : []).filter(x => x && Number.isFinite(Number(x.v)) && Number(x.ts) > 0)
      .map(x => ({ v: Math.round(Number(x.v)), ts: Number(x.ts), k: x.k === 'fix' || x.k === 'battle' ? x.k : 'praise' })).slice(-100);
    if (l.length) out[String(no)] = l;
  });
  return out;
}

function cleanGame(g) {
  if (!g || typeof g !== 'object') return null;
  const coefs = Array.isArray(g.coefs) ? g.coefs.map(Number).filter(n => n > 0).slice(0, 60) : [];
  return { on: !!g.on, startTs: Number(g.startTs) || 0, base: Math.max(0, Math.round(Number(g.base) || 0)),
           coefs: coefs.length ? coefs : Game.DEFAULT_COEFS.slice(),
           exclude: Array.isArray(g.exclude) ? g.exclude.map(String).slice(0, 40) : [],
           adj: cleanAdj(g.adj) };
}

async function getGame(code, force) {
  if (!code) return null;
  if (force) C.dropCache('game:' + code);
  return C.cached('game:' + code, async () => {
    if (C.isLocal()) return cleanGame((C.LS.get('classes', {})[code] || {}).game);
    try { const d = await gameRef(code).get(); return d.exists ? cleanGame(d.data()) : null; }
    catch (e) { console.warn('반 보스 설정 읽기 실패', e); return null; }
  });
}

async function setGame(code, g) {
  const v = cleanGame(g);
  if (C.isLocal()) { const all = C.LS.get('classes', {}); if (all[code]) { all[code].game = v; C.LS.set('classes', all); } }
  else await gameRef(code).set(v);
  C.dropCache('game:' + code); C.dropCache('wallets:' + code);
  return v;
}

function syncWallet(code, studentNo, dmg, startTs, lastHit) {
  if (C.isLocal()) return Promise.resolve();
  const no = String(studentNo), key = `${code}:${no}`, sig = `${startTs}:${dmg}`;
  if (syncedWallet[key] === sig) return Promise.resolve();
  syncedWallet[key] = sig;
  return walletCol(code).doc(no).set({ studentNo: no, dmg, startTs, lastHit: lastHit || 0, lastTs: Date.now() }, { merge: true })
    .catch(e => { delete syncedWallet[key]; console.warn('반 보스 데미지 저장 실패', e); });
}

function saveKill(code, studentNo, kill) {
  const no = String(studentNo);
  if (C.isLocal()) {
    const l = C.LS.get(`cls.${code}.kills`, []); l.push(Object.assign({ studentNo: no }, kill)); C.LS.set(`cls.${code}.kills`, l.slice(-200));
    return Promise.resolve();
  }
  return walletCol(code).doc(no).set({ kills: firebase.firestore.FieldValue.arrayUnion(kill) }, { merge: true })
    .then(() => { C.dropCache('wallets:' + code); })
    .catch(e => console.warn('막타 기록 저장 실패', e));
}

async function loadWallets(code, force) {
  if (force) C.dropCache('wallets:' + code);
  return C.cached('wallets:' + code, async () => {
    if (C.isLocal()) {
      const game = await getGame(code), by = {}, kills = C.LS.get(`cls.${code}.kills`, []);
      C.LS.get(`cls.${code}.results`, []).forEach(r => { (by[String(r.studentNo)] = by[String(r.studentNo)] || []).push(r); });
      return Object.keys(by).map(no => {
        const d = Game.damageOf(by[no], game, C.scoreOf);
        return { studentNo: no, dmg: d.total, startTs: game ? game.startTs : 0, lastHit: d.events.length ? d.events[d.events.length - 1].ts : 0,
                 kills: kills.filter(k => String(k.studentNo) === no) };
      });
    }
    const snap = await walletCol(code).get();
    return snap.docs.map(d => ({ studentNo: String(d.data().studentNo || d.id), dmg: Number(d.data().dmg) || 0, startTs: Number(d.data().startTs) || 0,
                                 lastHit: Number(d.data().lastHit) || 0, kills: Array.isArray(d.data().kills) ? d.data().kills : [] }));
  }, WALLET_CACHE_MS);
}

/* ═══ 내 캐릭터 생김새 · 별명 ═══ */
async function getLook(code, studentNo) {
  const no = String(studentNo), key = `${code}:${no}`;
  if (key in looksCache) return looksCache[key];
  let raw = null;
  if (C.isLocal()) raw = C.LS.get(`cls.${code}.looks`, {})[no] || null;
  else {
    try { const d = await walletCol(code).doc(no).get(); raw = d.exists ? { char: (d.data().look || {}).char, nick: d.data().nick } : null; }
    catch (e) { console.warn('캐릭터 읽기 실패', e); return { look: null, nick: '' }; }
  }
  const v = { look: Avatar.normalize(raw), nick: Avatar.cleanNick(raw && raw.nick) };
  looksCache[key] = v;
  return v;
}

async function saveLook(code, studentNo, look, nick) {
  const no = String(studentNo), key = `${code}:${no}`, v = Avatar.toSave(look), n = Avatar.cleanNick(nick);
  if (C.isLocal()) {
    const all = C.LS.get(`cls.${code}.looks`, {}); all[no] = n ? Object.assign({ nick: n }, v) : v; C.LS.set(`cls.${code}.looks`, all);
  } else {
    const ref = walletCol(code).doc(no), d = await ref.get();
    const nickField = n ? n : firebase.firestore.FieldValue.delete();
    if (d.exists) await ref.set({ studentNo: no, look: v, nick: nickField }, { merge: true });
    else {
      const first = { studentNo: no, dmg: 0, startTs: 0, look: v }; if (n) first.nick = n;
      await ref.set(first, { merge: true }); delete syncedWallet[key];
    }
  }
  looksCache[key] = { look: v, nick: n };
  return looksCache[key];
}

async function loadNicks(code) {
  let list = [];
  if (C.isLocal()) {
    const all = C.LS.get(`cls.${code}.looks`, {});
    list = Object.keys(all).map(no => ({ studentNo: no, nick: Avatar.cleanNick(all[no] && all[no].nick) }));
  } else {
    const snap = await walletCol(code).get();
    list = snap.docs.map(d => ({ studentNo: String(d.data().studentNo || d.id), nick: Avatar.cleanNick(d.data().nick) }));
  }
  return list.filter(x => x.nick).sort((a, b) => (Number(a.studentNo) - Number(b.studentNo)) || a.studentNo.localeCompare(b.studentNo));
}

async function clearNick(code, studentNo) {
  const no = String(studentNo);
  if (C.isLocal()) {
    const all = C.LS.get(`cls.${code}.looks`, {}); if (all[no]) { delete all[no].nick; C.LS.set(`cls.${code}.looks`, all); }
  } else await walletCol(code).doc(no).update({ nick: firebase.firestore.FieldValue.delete() });
  delete looksCache[`${code}:${no}`];
}

/* ═══ 상점 · 코스튬 · 펫 · 꾸미기 · 랜덤 상자 트랜잭션 ═══ */
async function getShop(code, studentNo, game, force) {
  const no = String(studentNo), key = `${code}:${no}`;
  if (!force && shopCache[key] && shopCache[key].t === game.startTs) return shopCache[key].v;
  let w = null;
  if (C.isLocal()) w = C.LS.get(`cls.${code}.shop`, {})[no] || null;
  else { const d = await walletCol(code).doc(no).get(); w = d.exists ? d.data() : null; }
  const v = Game.shopOf(w, game);
  shopCache[key] = { t: game.startTs, v };
  return v;
}

function shopError(why) { const e = new Error(why); e.shop = why; return e; }

async function changeShop(code, studentNo, game, change) {
  const no = String(studentNo), key = `${code}:${no}`;
  const toDoc = v => ({ items: v.items, spent: v.spent, boxes: v.boxes || 0, equip: { c: v.equip || '', t: game.startTs, p: v.pity || 0, pet: v.pet || '', a: v.aura || '', s: v.stand || '' } });
  let next;
  if (C.isLocal()) {
    const all = C.LS.get(`cls.${code}.shop`, {});
    next = change(Game.shopOf(all[no], game));
    all[no] = toDoc(next); C.LS.set(`cls.${code}.shop`, all);
  } else {
    const ref = walletCol(code).doc(no);
    next = await C.db().runTransaction(async tx => {
      const d = await tx.get(ref);
      const v = change(Game.shopOf(d.exists ? d.data() : null, game));
      if (d.exists) tx.update(ref, toDoc(v));
      else tx.set(ref, Object.assign({ studentNo: no, dmg: 0, startTs: 0 }, toDoc(v)));
      return v;
    });
    delete syncedWallet[key];
  }
  shopCache[key] = { t: game.startTs, v: next };
  return next;
}

function buyCostume(code, studentNo, game, earned, id) {
  return changeShop(code, studentNo, game, s => {
    const chk = Game.buyCheck(s, earned, id);
    if (!chk.ok) throw shopError(chk.why);
    return Game.afterBuy(s, id, Date.now());
  });
}

async function openBox(code, studentNo, game, earned) {
  let got = null;
  const v = await changeShop(code, studentNo, game, s => {
    const chk = Game.boxCheck(s, earned);
    if (!chk.ok) throw shopError(chk.why);
    got = Game.boxDraw(s, Math.random(), Math.random());
    if (!got) throw shopError('all');
    return Game.afterBox(s, got, Date.now());
  });
  return Object.assign({}, v, { got });
}

function wearPet(code, studentNo, game, id) {
  return changeShop(code, studentNo, game, s => {
    if (id && !(s.items[id] && Game.petOf(id))) throw shopError('notOwned');
    return Object.assign({}, s, { pet: id || '' });
  });
}

function wearDecor(code, studentNo, game, kind, id) {
  return changeShop(code, studentNo, game, s => {
    const d = Game.decorOf(id);
    if (id && !(s.items[id] && d && d.decor === kind)) throw shopError('notOwned');
    return Object.assign({}, s, { [kind]: id || '' });
  });
}

function wearCostume(code, studentNo, game, id) {
  return changeShop(code, studentNo, game, s => {
    if (id && !s.items[id]) throw shopError('notOwned');
    return Object.assign({}, s, { equip: id || '' });
  });
}

/* ═══ 교사: 칭찬 코인 · 코인 표 · 백업 · 게임 초기화 ═══ */
async function addCoinAdj(code, nos, v, kind) {
  const g = await getGame(code, true);
  if (!g) throw new Error('게임 설정이 없습니다. 먼저 게임을 켜 주세요.');
  return setGame(code, Object.assign({}, g, { adj: Game.addAdj(g.adj, nos, v, kind, Date.now()) }));
}

async function removeCoinAdj(code, no, ts) {
  const g = await getGame(code, true);
  if (!g) return null;
  return setGame(code, Object.assign({}, g, { adj: Game.removeAdj(g.adj, no, ts) }));
}

async function loadWalletDocs(code) {
  if (C.isLocal()) {
    const shop = C.LS.get(`cls.${code}.shop`, {}), looks = C.LS.get(`cls.${code}.looks`, {});
    const nos = [...new Set([...Object.keys(shop), ...Object.keys(looks)])];
    return nos.map(no => Object.assign({ studentNo: no }, shop[no] || {}, looks[no] ? { look: { char: looks[no].char }, nick: looks[no].nick } : {}));
  }
  const snap = await walletCol(code).get();
  return snap.docs.map(d => Object.assign({ studentNo: d.id }, d.data()));
}

async function getCoinTable(code) {
  const game = await getGame(code, true);
  if (!Game.isOn(game)) return [];
  const [rows, walletsRaw, boss] = await Promise.all([C.loadAllResults(code), loadWalletDocs(code), getBoss(code, null, { force: true })]);
  const by = {}, wal = {};
  rows.forEach(r => { const no = String(r.studentNo); (by[no] = by[no] || []).push(r); });
  walletsRaw.forEach(w => { wal[String(w.studentNo)] = w; });
  const nos = [...new Set([...Object.keys(by), ...Object.keys(wal), ...Object.keys(game.adj || {})])]
    .filter(no => !Game.isExcluded(game, no)).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  return nos.map(no => {
    const mine = Game.damageOf(by[no] || [], game, C.scoreOf);
    const c = Game.totalCoins(by[no] || [], game, C.scoreOf, (boss && boss.kills) || [], mine, no);
    const sh = Game.shopOf(wal[no], game);
    return { no, earned: c.total, adj: c.adj, adjList: c.adjList, spent: sh.spent, left: Game.balanceOf(c.total, sh), equip: sh.equip, boxes: sh.boxes, owned: Object.keys(sh.items).length };
  });
}

async function makeBackup(code) {
  C.dropCache('results:' + code);
  const [rows, walletsRaw, game] = await Promise.all([C.loadAllResults(code), loadWalletDocs(code), getGame(code, true)]);
  return Game.makeBackup(code, rows, walletsRaw, game, Date.now());
}

async function resetGame(code, onProgress) {
  let n = 0;
  if (C.isLocal()) {
    ['kills', 'looks', 'shop'].forEach(k => C.LS.del(`cls.${code}.${k}`));
  } else {
    for (;;) {
      const snap = await walletCol(code).limit(300).get();
      if (!snap.docs.length) break;
      for (const d of snap.docs) { await d.ref.delete(); n++; if (onProgress) onProgress(n); }
      if (snap.docs.length < 300) break;
    }
  }
  const g = await getGame(code, true);
  await setGame(code, { on: false, startTs: 0, base: g ? g.base : 0, coefs: Game.DEFAULT_COEFS.slice(), exclude: g ? g.exclude : [], adj: {} });
  clearCodeCaches(code);
  return n;
}

/* ═══ 반 보스 상태 조합 ═══ */
async function getBoss(code, studentNo, opts) {
  const game = await getGame(code, opts && opts.force);
  if (!Game.isOn(game)) return null;
  const no = studentNo == null ? '' : String(studentNo);
  let mine = { total: 0, events: [] }, myRows = null;
  if (no && !Game.isExcluded(game, no)) {
    myRows = await C.loadMyResults(code, no);
    mine = Game.damageOf(myRows, game, C.scoreOf);
    if (mine.total > 0) await syncWallet(code, no, mine.total, game.startTs, mine.events[mine.events.length - 1].ts);
  }
  const fresh = mine.events.filter(e => Date.now() - e.ts < KILL_FRESH_MS && !killChecked[`${code}:${no}:${e.ts}`]);
  let wallets = [];
  try { wallets = await loadWallets(code, (opts && opts.force) || fresh.length > 0); } catch (e) { console.warn('반 보스 데미지 읽기 실패', e); }
  const counted = wallets.filter(w => w.startTs === game.startTs && !Game.isExcluded(game, w.studentNo));
  const others = counted.filter(w => w.studentNo !== no && w.dmg > 0);
  const list = others.map(w => ({ studentNo: w.studentNo, dmg: w.dmg }));
  if (mine.total > 0) list.push({ studentNo: no, dmg: mine.total });
  const r2 = v => Math.round(v * 100) / 100;
  const total = r2(list.reduce((a, w) => a + w.dmg, 0));
  const claims = [];
  counted.forEach(w => w.kills.forEach(k => claims.push({ studentNo: w.studentNo, s: k.s, ts: k.ts, next: k.next })));
  fresh.forEach(e => { killChecked[`${code}:${no}:${e.ts}`] = true; });
  Game.detectNewKills(game, mine.events, fresh, others, claims).forEach(kill => {
    claims.push(Object.assign({ studentNo: no }, kill));
    saveKill(code, no, kill);
  });
  const kills = Game.resolveKills(claims, game.startTs);
  const coins = myRows ? Game.totalCoins(myRows, game, C.scoreOf, kills, mine, no) : null;
  return { game, mine, total, boss: Game.bossOf(total, game), list, kills, coins };
}

Object.assign(DB, {
  getGame, setGame, getBoss, getLook, saveLook, loadNicks, clearNick,
  getShop, buyCostume, wearCostume, wearPet, wearDecor, openBox,
  addCoinAdj, removeCoinAdj, getCoinTable, makeBackup, resetGame, loadWalletDocs
});
})();
