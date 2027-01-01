/* game.js — 반 보스 (반 전체가 함께 깎는 협동 보스) · 계산만 담는다. 저장·읽기는 db.js
 *
 * 규칙 (선생님 결정 2026-11-19~20)
 *   - 레벨을 '처음' 통과하면 보스에게 1 (기초 B·분수 L·소수·넓이 모두 같다. 이미 통과한 레벨은 0)
 *   - 잔타격: 그날 도전에서 맞힌 문제를 모두 더해 10개가 되는 순간 0.3 (하루 한 번)
 *   - 1단계 보스 체력 = 학생 수 × 2 (game.base). 쓰러지면 다음 단계, 체력 = base × 단계 계수
 *   - 보스는 주마다 초기화하지 않는다. '새로 시작'은 시작 시각(startTs)을 바꾸는 것 — 그 뒤 기록만 센다
 *
 * 데미지는 따로 적어 두지 않고 학생 자기 기록(results)에서 그때그때 다시 계산한다.
 *   → 저장이 늦거나 기기를 바꿔도 값이 같다. 반 합계는 번호별 요약(classes/{code}/wallet/{번호})을 더한다.
 * 막타: 보스를 쓰러뜨린 마지막 한 방을 친 학생. 교실 보상을 고른다(선생님 결정 2026-11-20).
 *   같은 학생이 두 번 연속 막타면 그 보스의 보상은 '다음 사람'(막타 바로 앞에 보스를 깎은 학생)이 고른다.
 * 나중에 꾸미기 배수가 들어오면 기록 한 줄의 mult 를 곱한다(없으면 1).
 */
(() => {
const PASS_DMG = 1, CHIP_DMG = 0.3, CHIP_NEED = 10;
const DEFAULT_COEFS = [1, 1.1, 1.3, 1.6, 2, 2.5, 3, 4];
const BOSSES = [['🦑', '꼴뚜기 대장'], ['👾', '외계 대장'], ['🐢', '거북 대왕'], ['🦀', '집게 장군'],
                ['🦈', '상어 선장'], ['🐊', '악어 대왕'], ['🦖', '공룡 대장'], ['🐲', '용 대왕']];
/** 보스 그림이 생기면 단계 번호를 여기에 적는다 — img/boss/boss_N.webp(보통)·boss_N_hurt.webp(아파함).
 *  적힌 번호가 없으면 위의 이모지 기호로 그린다(아파하는 장면은 흔들림·빨간 번쩍·숫자 튀기로). */
const BOSS_ART = [];
function bossArt(stage, hurt) {
  const n = ((stage - 1) % BOSSES.length) + 1;
  return BOSS_ART.includes(n) ? `img/boss/boss_${n}${hurt ? '_hurt' : ''}.webp` : '';
}
const r2 = v => Math.round(v * 100) / 100;

/** i번째(0부터) 보스의 계수 — 표를 넘어가면 마지막 값에서 1씩 커진다 */
function coefAt(coefs, i) {
  const c = Array.isArray(coefs) && coefs.length ? coefs : DEFAULT_COEFS;
  return i < c.length ? Number(c[i]) || 1 : (Number(c[c.length - 1]) || 1) + (i - c.length + 1);
}
function hpAt(game, i) { return Math.max(1, Math.round((Number(game && game.base) || 1) * coefAt(game && game.coefs, i))); }
function isOn(game) { return !!(game && game.on && Number(game.base) > 0 && Number(game.startTs) > 0); }
function isExcluded(game, studentNo) {
  return !!(game && Array.isArray(game.exclude) && game.exclude.map(String).indexOf(String(studentNo)) !== -1);
}
function dayOf(r) {
  if (r.dateKey) return String(r.dateKey);
  const d = new Date(r.ts), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 한 학생의 기록 → 게임 시작 뒤 보스에게 준 데미지
 *  돌려주는 값: { total, events:[{ ts, level, pass, chip, dmg }] }  (pass·chip 은 그 판에서 준 데미지, 없으면 0) */
function damageOf(rows, game, scoreOf) {
  const out = { total: 0, events: [] };
  if (!isOn(game)) return out;
  const L = window.Levels;
  const list = (rows || []).filter(r => r && L.LEVEL_CONFIGS[r.level] && (r.mode === 'challenge' || r.mode === 'aborted'))
    .slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const start = Number(game.startTs);
  let i = 0;
  while (i < list.length && (list[i].ts || 0) < start) i++;
  let passed = L.computeProgress(list.slice(0, i), scoreOf).passed;
  const dayCorrect = {};
  for (; i < list.length; i++) {
    const r = list[i], mult = Number(r.mult) > 0 ? Math.min(MULT_CAP, Number(r.mult)) : 1;
    let pass = 0, chip = 0;
    if (!passed[r.level]) {
      const after = L.computeProgress(list.slice(0, i + 1), scoreOf).passed;
      if (after[r.level]) pass = PASS_DMG * mult;
      passed = after;
    }
    const day = dayOf(r), before = dayCorrect[day] || 0, now = before + (Number(r.correct) || 0);
    dayCorrect[day] = now;
    if (before < CHIP_NEED && now >= CHIP_NEED) chip = CHIP_DMG * mult;
    if (pass || chip) {
      out.events.push({ ts: r.ts, level: r.level, pass: r2(pass), chip: r2(chip), dmg: r2(pass + chip), mult });
      out.total += pass + chip;
    }
  }
  out.total = r2(out.total);
  return out;
}

/** 반 합계 데미지 → 지금 보스 { stage(1부터), icon, name, max, hp, killed(쓰러뜨린 수) } */
function bossOf(total, game) {
  let left = Math.max(0, Number(total) || 0), i = 0;
  for (; i < 500; i++) {
    const hp = hpAt(game, i);
    if (left < hp - 1e-9) break;
    left -= hp;
  }
  const max = hpAt(game, i), b = BOSSES[i % BOSSES.length];
  return { stage: i + 1, icon: b[0], name: b[1], max, hp: r2(max - left), killed: i };
}

/** 막타 기록들 → 단계별 [{ stage, by(막타 번호), next(바로 앞에 깎은 번호), pick(보상 고르는 번호), ts }]
 *  claims = [{ studentNo, s(단계), ts, next }] — 학생 기기가 저마다 적으므로 같은 단계가 겹칠 수 있다. 가장 이른 것만 인정한다.
 *  바로 앞 단계와 막타가 같은 학생이면 next 가 고른다(next 가 없으면 그대로). */
function resolveKills(claims, startTs) {
  const by = {};
  (claims || []).forEach(c => {
    const s = Number(c && c.s), ts = Number(c && c.ts);
    if (!(s >= 1) || !(ts >= (Number(startTs) || 0)) || c.studentNo == null) return;
    if (!by[s] || ts < by[s].ts) by[s] = { stage: s, by: String(c.studentNo), next: c.next ? String(c.next) : '', ts };
  });
  const list = Object.keys(by).map(Number).sort((a, b) => a - b).map(s => by[s]);
  list.forEach(k => {
    const prev = by[k.stage - 1];
    k.pick = prev && prev.by === k.by && k.next ? k.next : k.by;
  });
  return list;
}

/** 방금 푼 판(freshEvents) 중 보스를 쓰러뜨린 막타를 순수 계산한다 (저장 부수효과 없음)
 *  - others: 나를 제외한 다른 학생 요약 [{ studentNo, dmg, lastHit }]
 *  - existingClaims: 이미 기록된 막타 주장 목록 [{ s, ts }]
 *  돌려주는 값: 새로 기록해야 할 막타 [{ s, ts, next }] */
function detectNewKills(game, mineEvents, freshEvents, others, existingClaims) {
  if (!isOn(game) || !Array.isArray(freshEvents) || !freshEvents.length) return [];
  const freshSet = new Set(freshEvents);
  const othersList = others || [];
  const othersSum = othersList.reduce((a, w) => a + (Number(w.dmg) || 0), 0);
  const prev = othersList.filter(w => w.lastHit > 0).sort((a, b) => b.lastHit - a.lastHit)[0];
  const claims = (existingClaims || []).slice();
  const out = [];
  let run = 0;
  (mineEvents || []).forEach(e => {
    run += Number(e.dmg) || 0;
    if (!freshSet.has(e)) return;
    const before = bossOf(r2(othersSum + run - e.dmg), game);
    const after = bossOf(r2(othersSum + run), game);
    if (after.killed <= before.killed || claims.some(c => Number(c.s) === before.stage && Number(c.ts) >= Number(game.startTs))) return;
    const kill = { s: before.stage, ts: e.ts, next: prev ? String(prev.studentNo) : '' };
    claims.push(kill);
    out.push(kill);
  });
  return out;
}

/** 화면에 쓰는 숫자 — 소수 첫째 자리까지, 필요 없는 0은 뺀다 (0.3 · 1 · 12.6) */
function fmt(v) { return String(Math.round((Number(v) || 0) * 10) / 10); }

/** '18, 99' 같은 글 → ['18','99'] */
function parseExclude(text) {
  return String(text || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 40);
}

/* ── 교사 '반 보스' 화면 (G2) ── */
/** '1, 1.1, 1.3' 같은 글 → 숫자 배열(0보다 크고 100 이하, 60개까지). 읽을 수 없으면 [] */
function parseCoefs(text) {
  return String(text || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean).map(Number)
    .filter(n => Number.isFinite(n) && n > 0 && n <= 100).map(n => Math.round(n * 100) / 100).slice(0, 60);
}
/** 계수 고치기 — 지금 단계(stage, 1부터)까지는 예전 값을 그대로 둔다.
 *  (이미 깎은 체력은 그대로인데 앞 단계 체력이 바뀌면 지금 단계·쓰러뜨린 보스 수가 달라지기 때문)
 *  돌려주는 값: { coefs, locked: 지금 단계까지 바꾸려다 무시된 칸이 있었나 } */
function mergeCoefs(oldCoefs, wanted, stage) {
  const old = Array.isArray(oldCoefs) && oldCoefs.length ? oldCoefs.map(Number) : DEFAULT_COEFS.slice();
  const keep = Math.max(1, Number(stage) || 1);
  const want = Array.isArray(wanted) && wanted.length ? wanted : old;
  const out = [];
  let locked = false;
  const n = Math.max(want.length, keep);
  for (let i = 0; i < n; i++) {
    if (i < keep) {
      const v = coefAt(old, i);
      if (want[i] != null && Math.abs(want[i] - v) > 1e-9) locked = true;
      out.push(v);
    } else out.push(want[i] != null ? want[i] : coefAt(want, i));
  }
  return { coefs: out.slice(0, 60), locked };
}
/** 지금 보스가 나온 때 — 1단계는 게임 시작, 그 뒤는 바로 앞 보스가 쓰러진 때(막타 기록). 모르면 null */
function stageStartTs(game, kills, stage) {
  if (Number(stage) <= 1) return Number(game && game.startTs) || null;
  const k = (kills || []).find(x => Number(x.stage) === Number(stage) - 1);
  return k ? Number(k.ts) : null;
}
/** fromTs 날부터 today 까지 등교일 수(두 날 모두 포함). isSchoolDay(date) 는 schoolday.js 를 넘겨 받는다 */
function schoolDaysSince(fromTs, today, isSchoolDay) {
  if (!fromTs) return 0;
  const a = new Date(fromTs), b = today instanceof Date ? today : new Date(today);
  let d = new Date(a.getFullYear(), a.getMonth(), a.getDate()), n = 0;
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  for (let i = 0; i < 400 && d <= end; i++) { if (isSchoolDay(d)) n++; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); }
  return n;
}
const STALL_DAYS = 8, FAST_DAYS = 2;
/* ── 코인 (G3, 설계 2026-11-19) ── 데미지처럼 기록에서 그때그때 다시 계산한다(따로 적지 않음) */
const COIN_PASS = 30, COIN_PER_CORRECT = 4, COIN_DAY_MAX = 10, COIN_KILL = 20, COIN_GIFT = 100;
/** 한 학생의 코인 — rows: 내 기록, kills: resolveKills 결과, mine: damageOf 결과(보스 처치 코인 판정용)
 *  - 레벨 처음 통과 30 (게임 시작 뒤, 이미 통과한 레벨은 0)
 *  - 아직 통과 못 한 레벨의 도전에서 맞힌 문제 4개당 1, 하루 10까지 (그 판이 통과한 판이어도 센다)
 *  - 보스 처치 20: 그 보스가 나와 있던 동안 한 번이라도 깎은 학생 모두
 *  - 시작 선물 100 (2026-12-18 선생님: 모두 100코인으로 시작)
 *  돌려주는 값: { total, gift, runs:[{ ts, pass, correct, coins }], kills:[{ stage, ts }] } */
function coinsOf(rows, game, scoreOf, kills, mine) {
  const out = { total: 0, gift: 0, runs: [], kills: [] };
  if (!isOn(game)) return out;
  out.gift = COIN_GIFT;
  const L = window.Levels;
  const list = (rows || []).filter(r => r && L.LEVEL_CONFIGS[r.level] && (r.mode === 'challenge' || r.mode === 'aborted'))
    .slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const start = Number(game.startTs);
  let i = 0;
  while (i < list.length && (list[i].ts || 0) < start) i++;
  let passed = L.computeProgress(list.slice(0, i), scoreOf).passed;
  const dayCorrect = {};
  let sum = 0;
  for (; i < list.length; i++) {
    const r = list[i];
    let pass = 0, correct = 0;
    if (!passed[r.level]) {
      const day = dayOf(r), before = dayCorrect[day] || 0, now = before + (Number(r.correct) || 0);
      dayCorrect[day] = now;
      correct = Math.min(COIN_DAY_MAX, Math.floor(now / COIN_PER_CORRECT)) - Math.min(COIN_DAY_MAX, Math.floor(before / COIN_PER_CORRECT));
      const after = L.computeProgress(list.slice(0, i + 1), scoreOf).passed;
      if (after[r.level]) pass = COIN_PASS;
      passed = after;
    }
    if (pass || correct) { out.runs.push({ ts: r.ts, pass, correct, coins: pass + correct }); sum += pass + correct; }
  }
  const hits = ((mine && mine.events) || []).map(e => Number(e.ts));
  (kills || []).forEach(k => {
    const from = stageStartTs(game, kills, k.stage) || start, to = Number(k.ts);
    if (hits.some(t => t >= from && t <= to)) { out.kills.push({ stage: k.stage, ts: to }); sum += COIN_KILL; }
  });
  out.total = sum + out.gift;
  return out;
}

/* ── 상점·코스튬 (G4, 선생님 결정 2026-12-18) ──
 * v70 '수학 섬 탐험'의 코스튬 33벌 중 '한 벌'을 입는다(모자·도구·망토 3칸 대신). 그림은 선생님이 직접 만든 것.
 * 등급마다 값과 보스 데미지 배수가 다르다: 일반 60코인 +10% · 희귀 150코인 +25% · 전설 300코인 +50%. 배수 상한 ×2.5.
 * 순서를 바꾸지 않는다(뒤에만 더한다). 저장은 코스튬 id 글자로 한다.
 * 저장(wallet/{번호}): items = { id: 산 시각 } · spent = 쓴 코인 · equip = { c: 입은 id('' = 안 입음), t: 게임 시작 시각 }
 *   equip.t 가 지금 게임 시작 시각(startTs)과 다르면 '새로 시작' 전의 것 → 가진 것·쓴 코인을 0 으로 본다(코인도 새로 세므로). */
const GRADES = {
  common: { ko: '일반', price: 60, bonus: 0.1 },
  rare:   { ko: '희귀', price: 150, bonus: 0.25 },
  legend: { ko: '전설', price: 300, bonus: 0.5 }
};
const MULT_CAP = 2.5;
const COSTUMES = [
  ['dinopj', '공룡 잠옷', '🦖', 'common'], ['bunnyhood', '토끼 후드', '🐰', 'common'], ['bearpj', '곰돌이 잠옷', '🐻', 'common'],
  ['cathood', '고양이 후드', '🐱', 'common'], ['rainbowexp', '무지개모자 탐험가', '🌈', 'common'], ['acornberet', '가을 도토리 베레모', '🍂', 'common'],
  ['winterhood', '겨울 털모자 후드', '❄️', 'common'], ['chef', '꼬마 요리사', '👩‍🍳', 'common'], ['detective', '꼬마 탐정', '🔍', 'common'],
  ['seabreeze', '바다 항해 모험가', '⚓', 'common'], ['dobok', '무술 도복', '🥋', 'common'],
  ['astronaut', '우주비행사', '🚀', 'rare'], ['ninja', '닌자', '🥷', 'rare'], ['pirate', '해적 선장', '🏴‍☠️', 'rare'],
  ['archaeologist', '고고학 탐험가', '🏺', 'rare'], ['redcloak', '빨간 망토', '🧺', 'rare'], ['herobolt', '번개 꼬마 히어로', '⚡', 'rare'],
  ['starsuper', '별빛 슈퍼영웅', '🌟', 'rare'], ['acrobat', '아크로바틱 히어로', '🕸️', 'rare'], ['robotpilot', '미래 로봇 파일럿', '🤖', 'rare'],
  ['lightsaber', '은하계 빛검 기사', '🗡️', 'rare'], ['greenhero', '숲초록 모험 용사', '🌿', 'rare'],
  ['knight', '기사 왕자', '🛡️', 'legend'], ['magicschool', '마법학교 망토 학생', '🎓', 'legend'], ['starwiz', '별빛 마법사', '🪄', 'legend'],
  ['gown', '공주 예복', '👑', 'legend'], ['iceprincess', '얼음 눈꽃 공주', '❄️', 'legend'], ['fairy', '숲의 요정', '🧚', 'legend'],
  ['aurora', '오로라 수호자', '🌌', 'legend'], ['dragon', '아기 용 기사', '🐉', 'legend'], ['starlight', '별빛 대마법사', '🪄', 'legend'],
  ['streak', '개근왕 챔피언', '🏆', 'legend'], ['grit', '노력의 명예 기사', '🎖️', 'legend']
].map(([id, name, emoji, grade]) => ({ id, name, emoji, grade, price: GRADES[grade].price, bonus: GRADES[grade].bonus }));
function costumeOf(id) { return COSTUMES.find(c => c.id === id) || null; }

/* ── 펫 (P1, 선생님 결정 2026-12-18) ──
 * v70 펫 16마리를 상점에서 골라 산다(값은 코스튬과 같음 60/150/300). 한 마리만 데리고 다닌다.
 * 선생님 "모든 아이템이 공격에 도움이 되게" → 펫도 등급별 보스 데미지 +5/10/20%, 어른이 되면 +5% 더.
 * 펫은 코인이 아니라 산 날부터 '오늘 목표를 달성한 날 수'로 자란다: 아기(1일~) → 청소년(4일~) → 어른(8일~).
 * 저장: items 에 'pet_<id>': 산 시각(코스튬과 같은 칸) · equip.pet = 데리고 다니는 펫 id */
const PET_BONUS = { common: 0.05, rare: 0.1, legend: 0.2 }, PET_ADULT_BONUS = 0.05;
const PET_STAGE_DAYS = [0, 1, 4, 8];   // [_, 아기, 청소년, 어른] 이 단계가 되는 목표 달성 날 수
const PET_STAGE_KO = ['', '아기', '청소년', '어른'];
const PETS = [
  ['pet_puff', '여우', '🦊', 'common'], ['pet_sprout', '토끼', '🐰', 'common'], ['pet_drop', '고양이', '🐱', 'common'],
  ['pet_pebble', '강아지', '🐶', 'common'], ['pet_chick', '햄스터', '🐹', 'common'],
  ['pet_bun', '판다', '🐼', 'rare'], ['pet_ember', '펭귄', '🐧', 'rare'], ['pet_fluff', '양', '🐑', 'rare'],
  ['pet_mush', '고슴도치', '🦔', 'rare'], ['pet_leafy', '거북', '🐢', 'rare'],
  ['pet_twinkle', '부엉이', '🦉', 'legend'], ['pet_luna', '수달', '🦦', 'legend'], ['pet_coral', '해파리', '🪼', 'legend'],
  ['pet_bolt', '곰', '🐻', 'legend'], ['pet_drako', '꼬마용', '🐉', 'legend'], ['pet_prism', '고래', '🐋', 'legend']
].map(([id, name, emoji, grade]) => ({ id, name, emoji, grade, pet: true, price: GRADES[grade].price, bonus: PET_BONUS[grade] }));
function petOf(id) { return PETS.find(c => c.id === id) || null; }

/* ── 빛·받침대 꾸미기 (D1, 선생님 결정 2026-12-18 "빛받침대 좋다") ──
 * 몸에 붙이는 아이템(날개·지팡이)은 코스튬마다 어긋나서 → 몸에 붙이지 않는 2칸: 뒤에 퍼지는 빛(aura), 발밑 받침대(stand).
 * 그림 없이 색으로 그린다(CSS). 값은 코스튬·펫과 같음(60/150/300), 보스 데미지 +5/10/20% (선생님 "모든 아이템이 공격에 도움").
 * 저장: items 에 'aura_<x>' · 'stand_<x>' : 산 시각 · equip.a = 빛 · equip.s = 받침대 */
const DECOR_BONUS = { common: 0.05, rare: 0.1, legend: 0.2 };
const DECORS = [
  // [id, 이름, 이모지, 등급, 색1, 색2, 꾸밈('' | 'spark' | 'rainbow' | 'star' | 'dots')]
  ['aura_sun', '햇살 빛', '🌞', 'common', '#fde047', '#fef9c3', ''], ['aura_sky', '하늘 빛', '💧', 'common', '#7dd3fc', '#e0f2fe', ''],
  ['aura_peach', '복숭아 빛', '🍑', 'common', '#fda4af', '#ffe4e6', ''],
  ['aura_leaf', '새싹 반짝 빛', '🌱', 'rare', '#4ade80', '#dcfce7', 'spark'], ['aura_lilac', '라일락 반짝 빛', '💜', 'rare', '#a78bfa', '#ede9fe', 'spark'],
  ['aura_flame', '불꽃 빛', '🔥', 'rare', '#fb923c', '#fde68a', 'spark'],
  ['aura_rainbow', '무지개 빛', '🌈', 'legend', '#f472b6', '#60a5fa', 'rainbow'], ['aura_star', '별빛', '🌟', 'legend', '#818cf8', '#e0e7ff', 'star'],
  ['aura_gold', '황금 빛', '👑', 'legend', '#f59e0b', '#fef3c7', 'star'],
  ['stand_grass', '풀밭 받침대', '🌿', 'common', '#86efac', '#16a34a', ''], ['stand_wood', '그루터기 받침대', '🪵', 'common', '#e4b47c', '#92400e', ''],
  ['stand_cloud', '구름 받침대', '☁️', 'common', '#ffffff', '#94a3b8', ''],
  ['stand_flower', '꽃밭 받침대', '🌸', 'rare', '#f9a8d4', '#be185d', 'dots'], ['stand_ice', '얼음 받침대', '🧊', 'rare', '#bae6fd', '#0369a1', 'spark'],
  ['stand_mush', '버섯 받침대', '🍄', 'rare', '#f87171', '#991b1b', 'dots'],
  ['stand_rainbow', '무지개 받침대', '🌈', 'legend', '#f472b6', '#7c3aed', 'rainbow'], ['stand_gold', '황금 받침대', '🏆', 'legend', '#fcd34d', '#b45309', 'star'],
  ['stand_star', '별 받침대', '⭐', 'legend', '#6366f1', '#312e81', 'star']
].map(([id, name, emoji, grade, c1, c2, fx]) => ({ id, name, emoji, grade, c1, c2, fx, decor: id.startsWith('aura_') ? 'aura' : 'stand',
  price: GRADES[grade].price, bonus: DECOR_BONUS[grade] }));
function decorOf(id) { return DECORS.find(c => c.id === id) || null; }
function itemOf(id) { return costumeOf(id) || petOf(id) || decorOf(id); }
function petStage(days) { const d = Number(days) || 0; return d >= PET_STAGE_DAYS[3] ? 3 : d >= PET_STAGE_DAYS[2] ? 2 : 1; }
function petSrc(id, stage) { return petOf(id) ? `img/pet/${id}_${Math.min(3, Math.max(1, Number(stage) || 1))}.webp` : ''; }
/** 펫의 보스 데미지 보너스 (어른이면 +5% 더) */
function petBonus(id, stage) { const p = petOf(id); return p ? r2(p.bonus + (Number(stage) >= 3 ? PET_ADULT_BONUS : 0)) : 0; }
/** 산 날(sinceDay 'YYYY-MM-DD')부터 오늘 목표를 달성한 날 수 — 기록에서 다시 계산(저장 없음) */
function petDays(rows, start, sinceDay, scoreOf) {
  const L = window.Levels, list = (rows || []).filter(r => r && r.dateKey);
  const days = [...new Set(list.map(r => String(r.dateKey)).filter(d => d >= sinceDay))].sort();
  return days.filter(d => {
    const g = L.todayGoal(list.filter(r => String(r.dateKey) <= d), start, d, scoreOf);
    return !g || g.done;
  }).length;
}
/** 입은 코스튬 + 펫 + 빛 + 받침대 → 보스 데미지 배수 (아무것도 없으면 1, 상한 2.5)
 *  모두 전설·어른 펫이어도 1 + 0.5 + 0.25 + 0.2 + 0.2 = 2.15 */
function multOf(equipId, petId, petStageNo, auraId, standId) {
  const c = costumeOf(equipId), a = decorOf(auraId), st = decorOf(standId);
  const add = (c ? c.bonus : 0) + petBonus(petId, petStageNo) + (a && a.decor === 'aura' ? a.bonus : 0) + (st && st.decor === 'stand' ? st.bonus : 0);
  return add ? Math.min(MULT_CAP, r2(1 + add)) : 1;
}
/** wallet 문서 → 지금 게임의 상점 상태 { items:{id:ts}, spent, equip:'', boxes: 연 상자 수, pity: 전설 없이 연 상자 수 } */
function shopOf(w, game) {
  const empty = { items: {}, spent: 0, equip: '', pet: '', aura: '', stand: '', boxes: 0, pity: 0 };
  if (!w || !game || !w.equip || Number(w.equip.t) !== Number(game.startTs)) return empty;
  const items = {};
  Object.keys(w.items || {}).forEach(id => { if (itemOf(id)) items[id] = Number(w.items[id]) || 1; });
  const equip = items[w.equip.c] && costumeOf(w.equip.c) ? String(w.equip.c) : '';
  const pet = items[w.equip.pet] && petOf(w.equip.pet) ? String(w.equip.pet) : '';
  const dec = (id, kind) => (items[id] && decorOf(id) && decorOf(id).decor === kind ? String(id) : '');
  const aura = dec(w.equip.a, 'aura'), stand = dec(w.equip.s, 'stand');
  const int = v => Math.max(0, Math.floor(Number(v) || 0));
  return { items, spent: Math.max(0, Number(w.spent) || 0), equip, pet, aura, stand, boxes: int(w.boxes), pity: Math.min(BOX_PITY - 1, int(w.equip.p)) };
}
/** 남은 코인 = 번 코인(기록에서 다시 계산) − 쓴 코인 */
function balanceOf(earned, shop) { return Math.max(0, (Number(earned) || 0) - ((shop && shop.spent) || 0)); }
/** 살 수 있나 → { ok, why: 'unknown' | 'owned' | 'coins', need } */
function buyCheck(shop, earned, id) {
  const c = itemOf(id);
  if (!c) return { ok: false, why: 'unknown' };
  if (shop && shop.items && shop.items[id]) return { ok: false, why: 'owned' };
  const left = balanceOf(earned, shop);
  if (left < c.price) return { ok: false, why: 'coins', need: c.price - left };
  return { ok: true, price: c.price };
}
/** 사고 난 뒤 상점 상태 (buyCheck 가 ok 일 때만 부른다). 산 것은 바로 입는다(펫이면 바로 데리고 다닌다) */
function afterBuy(shop, id, ts) {
  const items = Object.assign({}, shop.items); items[id] = ts || Date.now();
  const it = itemOf(id), put = it.pet ? { pet: id } : it.decor ? { [it.decor]: id } : { equip: id };
  return Object.assign({}, shop, { items, spent: shop.spent + it.price }, put);
}

/* ── 랜덤 상자 (G5, 설계 2026-11-19) ──
 * 40코인 · 일반 70% · 희귀 25% · 전설 5%. 이미 가진 것은 나오지 않는다(꽝 없음).
 * 어떤 등급을 다 모았으면 남은 등급끼리 비율을 다시 나눈다(예: 일반을 다 모으면 희귀 25:전설 5 = 83%:17%).
 * 전설 없이 9개를 열었으면 10번째는 전설(남은 전설이 있을 때). pity = 전설 없이 연 상자 수(0~9), wallet.equip.p 에 적는다. */
const BOX_PRICE = 40, BOX_PITY = 10;
const BOX_ODDS = { common: 0.70, rare: 0.25, legend: 0.05 };
/** 아직 없는 코스튬을 등급별로 */
function leftByGrade(shop) {
  const out = { common: [], rare: [], legend: [] };
  COSTUMES.forEach(c => { if (!(shop && shop.items && shop.items[c.id])) out[c.grade].push(c.id); });
  return out;
}
/** 상자를 열 수 있나 → { ok, why: 'all' | 'coins', need } */
function boxCheck(shop, earned) {
  const left = leftByGrade(shop);
  if (!left.common.length && !left.rare.length && !left.legend.length) return { ok: false, why: 'all' };
  const have = balanceOf(earned, shop);
  if (have < BOX_PRICE) return { ok: false, why: 'coins', need: BOX_PRICE - have };
  return { ok: true, price: BOX_PRICE };
}
/** 지금 상태에서 등급별 실제 확률(남은 것이 없는 등급은 0, 10번째 보장 반영) — 화면에 그대로 보여 준다 */
function boxOdds(shop) {
  const left = leftByGrade(shop), out = { common: 0, rare: 0, legend: 0 };
  if (left.legend.length && (shop.pity || 0) >= BOX_PITY - 1) { out.legend = 1; return out; }
  const g = Object.keys(BOX_ODDS).filter(k => left[k].length), sum = g.reduce((a, k) => a + BOX_ODDS[k], 0);
  g.forEach(k => { out[k] = BOX_ODDS[k] / sum; });
  return out;
}
/** 상자 하나 뽑기 — r1·r2 는 0 이상 1 미만 난수(검사에서 넣어 준다). 다 모았으면 null */
function boxDraw(shop, r1, r2) {
  const left = leftByGrade(shop), odds = boxOdds(shop);
  let grade = null, acc = 0;
  for (const k of ['legend', 'rare', 'common']) { acc += odds[k]; if (odds[k] > 0 && r1 < acc) { grade = k; break; } }
  if (!grade) grade = ['common', 'rare', 'legend'].filter(k => odds[k] > 0).pop() || null;   // 소수점 끝 오차
  if (!grade) return null;
  const list = left[grade], id = list[Math.min(list.length - 1, Math.floor(r2 * list.length))];
  return { id, grade };
}
/** 상자를 연 뒤 상태 (boxCheck 가 ok 일 때만). 나온 것은 가진 것에 더하고, 입은 것은 그대로 */
function afterBox(shop, got, ts) {
  const items = Object.assign({}, shop.items); items[got.id] = ts || Date.now();
  return Object.assign({}, shop, { items, spent: shop.spent + BOX_PRICE, boxes: (shop.boxes || 0) + 1,
                                   pity: got.grade === 'legend' ? 0 : Math.min(BOX_PITY - 1, (shop.pity || 0) + 1) });
}
/** 코스튬 그림 번호 — 캐릭터 9명(ch_5g 는 안경 쓴 5번)이 코스튬 8벌 세트를 나눠 쓴다 */
const CST_SET = [1, 2, 3, 4, 5, 5, 6, 7, 8];
function costumeSrc(charIdx, id) {
  const n = CST_SET[Number(charIdx)] || 1;
  return costumeOf(id) ? `img/cst/cst${n}_${id}.webp` : '';
}

/* ── 칭찬 코인·코인 조정 (G6) ──
 * 교사만 쓰는 game/state.adj = { 번호: [{ v: 더하는 코인(빼면 음수), ts, k: 'praise' | 'fix' }] } (규칙 이미 열려 있음).
 * 게임 시작 시각(startTs) 앞의 것은 세지 않는다('새로 시작'하면 코인과 함께 0). 번 코인 합은 0 아래로 내려가지 않는다. */
const PRAISE_MIN = 5, PRAISE_MAX = 20, FIX_MAX = 500, ADJ_KEEP = 100;
function adjOf(game, studentNo) {
  const list = (game && game.adj && game.adj[String(studentNo)]) || [];
  const start = Number(game && game.startTs) || 0;
  const ok = (Array.isArray(list) ? list : []).filter(a => a && Number(a.ts) >= start && Number.isFinite(Number(a.v)));
  return { total: ok.reduce((t, a) => t + Math.round(Number(a.v)), 0), list: ok };
}
/** '3, 5 12' → ['3','5','12'] (숫자만, 겹침 없이) */
function parseNos(text) {
  return String(text || '').split(/[\s,]+/).map(x => x.trim()).filter(x => /^\d{1,3}$/.test(x)).map(x => String(Number(x)))
    .filter((v, i, a) => a.indexOf(v) === i).slice(0, 40);
}
/** 교사 입력 확인 → { ok, why } — 칭찬은 5~20, 조정은 0이 아닌 정수 ±500 */
function adjCheck(kind, v) {
  const n = Number(v);
  if (!Number.isInteger(n)) return { ok: false, why: '코인은 정수로 적어 주세요.' };
  if (kind === 'praise' && (n < PRAISE_MIN || n > PRAISE_MAX)) return { ok: false, why: `칭찬 코인은 ${PRAISE_MIN}~${PRAISE_MAX}개예요.` };
  if (kind === 'fix' && (n === 0 || Math.abs(n) > FIX_MAX)) return { ok: false, why: `조정은 -${FIX_MAX}~${FIX_MAX} 사이, 0이 아닌 수로 적어 주세요.` };
  return { ok: true };
}
/** adj 에 더하기 — 새 adj 를 돌려준다(원본은 그대로). 번호마다 최근 100개까지만 남긴다 */
function addAdj(adj, nos, v, kind, ts) {
  const out = {};
  Object.keys(adj || {}).forEach(k => { out[k] = (adj[k] || []).slice(); });
  nos.forEach(no => { out[no] = (out[no] || []).concat([{ v: Math.round(Number(v)), ts, k: kind }]).slice(-ADJ_KEEP); });
  return out;
}
/** adj 에서 한 건 빼기(잘못 준 것 취소) */
function removeAdj(adj, no, ts) {
  const out = {};
  Object.keys(adj || {}).forEach(k => { const l = (adj[k] || []).filter(a => !(k === String(no) && Number(a.ts) === Number(ts))); if (l.length) out[k] = l; });
  return out;
}

/* ── 학년 말 백업 (G6) ── 기록과 게임 요약만. 이름·별명은 넣지 않는다(학생 명단은 읽지도 않음) */
const BACKUP_RESULT_KEYS = ['studentNo', 'level', 'mode', 'resultStatus', 'totalQuestions', 'correct', 'incorrect', 'accuracyPct',
                            'durationSec', 'timeLimit', 'isOvertime', 'score', 'seq', 'mult', 'ts', 'dateKey', 'recovered'];
const BACKUP_WALLET_KEYS = ['studentNo', 'dmg', 'startTs', 'lastHit', 'kills', 'look', 'items', 'spent', 'boxes', 'equip'];
const pickKeys = (o, keys) => { const r = {}; keys.forEach(k => { if (o && o[k] !== undefined) r[k] = o[k]; }); return r; };
function makeBackup(code, results, wallets, game, now) {
  return {
    kind: 'mathpractice-backup', version: 1, classCode: String(code || ''), exportedAt: new Date(now || Date.now()).toISOString(),
    note: '학생 이름·별명은 들어 있지 않습니다(번호만).',
    game: game ? pickKeys(game, ['on', 'startTs', 'base', 'coefs', 'exclude', 'adj']) : null,
    wallets: (wallets || []).map(w => pickKeys(w, BACKUP_WALLET_KEYS)),
    results: (results || []).map(r => pickKeys(r, BACKUP_RESULT_KEYS)).sort((a, b) => (a.ts || 0) - (b.ts || 0))
  };
}
/** 기록을 CSV 로 (엑셀에서 열기 좋게 BOM 은 내려받을 때 붙인다) */
function backupCSV(backup) {
  const cols = BACKUP_RESULT_KEYS.filter(k => k !== 'seq');
  const q = v => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  return [cols.join(',')].concat(backup.results.map(r => cols.map(k => q(r[k])).join(','))).join('\n');
}
   // 8등교일 넘게 버티면 '계수 낮추기', 2등교일 안에 쓰러지면 '계수 올리기' 안내

/** 한 학생의 총 번 코인 (기록 기반 코인 + 교사 칭찬·조정·배틀 보상, 0 미만 방지) */
function totalCoins(rows, game, scoreOf, kills, mine, studentNo) {
  const c = coinsOf(rows, game, scoreOf, kills, mine);
  const a = adjOf(game, studentNo);
  return Object.assign({}, c, { adj: a.total, adjList: a.list, total: Math.max(0, c.total + a.total) });
}

window.Game = { PASS_DMG, CHIP_DMG, CHIP_NEED, DEFAULT_COEFS, BOSSES, BOSS_ART, bossArt, STALL_DAYS, FAST_DAYS, coefAt, hpAt, isOn, isExcluded, damageOf, bossOf, resolveKills, detectNewKills, fmt, parseExclude,
                parseCoefs, mergeCoefs, stageStartTs, schoolDaysSince,
                COIN_PASS, COIN_PER_CORRECT, COIN_DAY_MAX, COIN_KILL, COIN_GIFT, coinsOf, totalCoins,
                GRADES, MULT_CAP, COSTUMES, costumeOf, multOf, PETS, PET_BONUS, PET_ADULT_BONUS, PET_STAGE_DAYS, PET_STAGE_KO, petOf, itemOf, petStage, petSrc, petBonus, petDays, DECORS, DECOR_BONUS, decorOf, shopOf, balanceOf, buyCheck, afterBuy, CST_SET, costumeSrc,
                BOX_PRICE, BOX_PITY, BOX_ODDS, leftByGrade, boxCheck, boxOdds, boxDraw, afterBox,
                PRAISE_MIN, PRAISE_MAX, FIX_MAX, adjOf, parseNos, adjCheck, addAdj, removeAdj, makeBackup, backupCSV, BACKUP_RESULT_KEYS };
})();
