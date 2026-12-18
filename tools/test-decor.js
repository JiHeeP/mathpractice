/* 빛·받침대 점검 (D1) — `node tools/test-decor.js` */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['levels.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx);
const G = ctx.window.Game;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };
const T0 = Date.UTC(2026, 11, 18, 0);
const game = { on: true, startTs: T0, base: 34, coefs: G.DEFAULT_COEFS.slice(), exclude: [] };

console.log('목록');
const ids = G.DECORS.map(d => d.id);
check('빛 9 · 받침대 9, id 겹침 없음', G.DECORS.filter(d => d.decor === 'aura').length === 9 && G.DECORS.filter(d => d.decor === 'stand').length === 9
  && new Set(ids).size === 18);
check('코스튬·펫 id 와 안 겹침', ids.every(id => !G.costumeOf(id) && !G.petOf(id)));
check('칸마다 일반 3 · 희귀 3 · 전설 3', ['aura', 'stand'].every(k => ['common', 'rare', 'legend'].every(g =>
  G.DECORS.filter(d => d.decor === k && d.grade === g).length === 3)));
check('값 60/150/300 · 보스 공격 +5/10/20%', G.decorOf('aura_sun').price === 60 && G.decorOf('aura_leaf').price === 150 && G.decorOf('stand_gold').price === 300
  && G.decorOf('aura_sun').bonus === 0.05 && G.decorOf('stand_ice').bonus === 0.1 && G.decorOf('stand_gold').bonus === 0.2);
check('색은 # 6자리', G.DECORS.every(d => /^#[0-9a-f]{6}$/.test(d.c1) && /^#[0-9a-f]{6}$/.test(d.c2)));

console.log('보스 공격 배수 (선생님: 모든 아이템이 공격에 도움)');
check('빛만 일반 ×1.05 · 받침대만 전설 ×1.2', G.multOf('', '', 1, 'aura_sun', '') === 1.05 && G.multOf('', '', 1, '', 'stand_gold') === 1.2);
check('빛 자리에 받침대 id 를 넣으면 안 센다', G.multOf('', '', 1, 'stand_gold', '') === 1);
check('모두 전설(코스튬·어른 펫·빛·받침대) ×2.15, 상한 2.5 안', G.multOf('knight', 'pet_drako', 3, 'aura_gold', 'stand_star') === 2.15);
check('예전 호출 그대로', G.multOf('knight') === 1.5 && G.multOf('knight', 'pet_drako', 3) === 1.75);

console.log('사기·쓰기');
const s0 = G.shopOf(null, game);
check('처음 빛·받침대 없음', s0.aura === '' && s0.stand === '');
const s1 = G.afterBuy(s0, 'aura_sun', T0 + 1);
check('빛을 사면 바로 쓰고 다른 칸은 그대로', s1.aura === 'aura_sun' && s1.stand === '' && s1.equip === '' && s1.pet === '' && s1.spent === 60);
const s2 = G.afterBuy(s1, 'stand_grass', T0 + 2);
check('받침대를 사면 받침대 칸에', s2.stand === 'stand_grass' && s2.aura === 'aura_sun' && s2.spent === 120);
check('이미 가진 것은 못 산다', G.buyCheck(s2, 1000, 'aura_sun').why === 'owned');
const doc = { items: s2.items, spent: s2.spent, boxes: 0, equip: { c: '', t: T0, p: 0, pet: '', a: 'aura_sun', s: 'stand_grass' } };
const back = G.shopOf(doc, game);
check('저장한 뒤 다시 읽어도 그대로', back.aura === 'aura_sun' && back.stand === 'stand_grass');
check('칸이 바뀐 값(빛 칸에 받침대)은 무시', G.shopOf({ items: s2.items, spent: 0, equip: { c: '', t: T0, a: 'stand_grass', s: 'aura_sun' } }, game).aura === '');
check('새로 시작하면 0', G.shopOf(doc, Object.assign({}, game, { startTs: T0 + 1 })).aura === '');
check('랜덤 상자에 안 나옴', ['common', 'rare', 'legend'].every(g => G.leftByGrade(s2)[g].every(id => !G.decorOf(id))));
check('equip 칸 수 6 ≤ 규칙 8', Object.keys(doc.equip).length <= 8);

console.log(fails ? `\n실패 ${fails}건` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
