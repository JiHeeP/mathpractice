/* 펫 점검 (P1) — `node tools/test-pet.js`
 * 브라우저 없이 js/levels.js · js/game.js 만 돌려 본다.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['levels.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx);
const L = ctx.window.Levels, G = ctx.window.Game;
const scoreOf = r => (r && r.score != null ? Number(r.score) : null);
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };
const T0 = Date.UTC(2026, 11, 18, 0);
const game = { on: true, startTs: T0, base: 34, coefs: G.DEFAULT_COEFS.slice(), exclude: [] };

console.log('펫 표');
check('펫 16마리, id 겹침 없음, 코스튬 id와도 안 겹침', G.PETS.length === 16 && new Set(G.PETS.map(p => p.id)).size === 16
  && G.PETS.every(p => !G.costumeOf(p.id)));
const n = g => G.PETS.filter(c => c.grade === g).length;
check('일반 5 · 희귀 5 · 전설 6', n('common') === 5 && n('rare') === 5 && n('legend') === 6);
check('값은 코스튬과 같다 60 · 150 · 300', G.petOf('pet_puff').price === 60 && G.petOf('pet_bun').price === 150 && G.petOf('pet_drako').price === 300);
check('그림 16마리 × 3단계 모두 있다', G.PETS.every(p => [1, 2, 3].every(k => fs.existsSync(path.join(__dirname, '..', G.petSrc(p.id, k))))));
check('모르는 펫은 그림 없음', G.petSrc('nope', 1) === '');

console.log('자람 (오늘 목표를 달성한 날 수)');
check('1일 아기 · 3일 아기 · 4일 청소년 · 7일 청소년 · 8일 어른', G.petStage(1) === 1 && G.petStage(3) === 1 && G.petStage(4) === 2
  && G.petStage(7) === 2 && G.petStage(8) === 3);
// a1(뺄셈 20문제) 한 판 18개 이상 = 처음 그날 목표 달성
const day = k => new Date(T0 + k * 86400000).toISOString().slice(0, 10);
const run = (lv, k, c) => ({ level: lv, mode: 'challenge', dateKey: day(k), ts: T0 + k * 86400000 + 1000, totalQuestions: 20, correct: c,
  seq: '1'.repeat(c) + '0'.repeat(20 - c), score: null });
const first = L.todayGoal([], null, day(0), scoreOf);
check('검사 준비: 첫 목표 레벨이 있다', !!first && !!first.level);
const lv = first.level;
const rows = [run(lv, 0, 10), run(lv, 1, 11), run(lv, 2, 11)];
check('0일 10개(처음 1판 풀기 → 달성), 1일 11개(+1 → 달성), 2일 11개(그대로 → 못 함) → 2일',
  G.petDays(rows, null, day(0), scoreOf) === 2);
check('산 날 앞의 기록은 세지 않는다', G.petDays(rows, null, day(1), scoreOf) === 1);
check('기록 없으면 0', G.petDays([], null, day(0), scoreOf) === 0);

console.log('보스 데미지 배수 (선생님: 모든 아이템이 공격에 도움)');
check('펫만: 일반 ×1.05 · 희귀 ×1.1 · 전설 ×1.2', G.multOf('', 'pet_puff', 1) === 1.05 && G.multOf('', 'pet_bun', 1) === 1.1 && G.multOf('', 'pet_drako', 1) === 1.2);
check('어른이 되면 +5% 더: 전설 어른 ×1.25', G.multOf('', 'pet_drako', 3) === 1.25 && G.multOf('', 'pet_drako', 2) === 1.2);
check('전설 코스튬 + 전설 어른 펫 = ×1.75 (상한 2.5 안)', G.multOf('knight', 'pet_drako', 3) === 1.75);
check('예전 호출(코스튬만)은 그대로', G.multOf('knight') === 1.5 && G.multOf('') === 1);

console.log('사기·데리고 다니기');
const s0 = G.shopOf(null, game);
check('처음 펫 없음', s0.pet === '');
const c1 = G.buyCheck(s0, 100, 'pet_puff');
check('100코인으로 일반 펫(60) 살 수 있다', c1.ok && c1.price === 60);
const s1 = G.afterBuy(s0, 'pet_puff', T0 + 5);
check('사면 바로 데리고 다니고, 입은 코스튬은 그대로', s1.pet === 'pet_puff' && s1.equip === '' && s1.spent === 60);
check('이미 가진 펫은 못 산다', G.buyCheck(s1, 1000, 'pet_puff').why === 'owned');
check('남은 40코인으로 희귀 펫(150) 못 산다 → 110 더', G.buyCheck(s1, 100, 'pet_bun').need === 110);
const doc = { items: s1.items, spent: s1.spent, boxes: 0, equip: { c: '', t: T0, p: 0, pet: 'pet_puff' } };
const back = G.shopOf(doc, game);
check('저장한 뒤 다시 읽어도 펫이 그대로', back.pet === 'pet_puff' && back.items.pet_puff === T0 + 5);
check('새로 시작(startTs 바뀜)하면 펫도 0', G.shopOf(doc, Object.assign({}, game, { startTs: T0 + 1 })).pet === '');
check('가지지 않은 펫 id 가 equip 에 있으면 무시', G.shopOf({ items: {}, spent: 0, equip: { c: '', t: T0, pet: 'pet_bun' } }, game).pet === '');
check('랜덤 상자에는 펫이 나오지 않는다', ['common', 'rare', 'legend'].every(g => G.leftByGrade(s1)[g].every(id => !G.petOf(id))));
const s2 = G.afterBox(s1, { id: 'dinopj', grade: 'common' }, T0 + 9);
check('상자를 열어도 펫은 그대로', s2.pet === 'pet_puff');

console.log(fails ? `\n실패 ${fails}건` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
