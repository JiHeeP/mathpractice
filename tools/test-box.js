/* 랜덤 상자 점검 (G5) — `node tools/test-box.js`
 * 브라우저 없이 js/levels.js · js/game.js 만 돌려 본다. 난수는 고정 씨앗을 써서 매번 같은 결과가 나온다.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['levels.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx);
const G = ctx.window.Game;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const fresh = () => ({ items: {}, spent: 0, equip: '', boxes: 0, pity: 0 });

console.log('값과 확률');
check('상자 40코인 · 일반 70 · 희귀 25 · 전설 5', G.BOX_PRICE === 40 && G.BOX_ODDS.common === 0.7 && G.BOX_ODDS.rare === 0.25 && G.BOX_ODDS.legend === 0.05);
check('코인 39개로는 못 엶', (c => !c.ok && c.why === 'coins' && c.need === 1)(G.boxCheck(fresh(), 39)));
check('코인 40개면 엶', G.boxCheck(fresh(), 40).ok);

console.log('1만 번 (새 지갑에서 한 번씩 — 등급 비율)');
const n = { common: 0, rare: 0, legend: 0 };
for (let i = 0; i < 10000; i++) n[G.boxDraw(fresh(), rnd(), rnd()).grade]++;
console.log(`    일반 ${n.common} · 희귀 ${n.rare} · 전설 ${n.legend}`);
check('일반 70% ± 1.5', Math.abs(n.common / 100 - 70) <= 1.5);
check('희귀 25% ± 1.5', Math.abs(n.rare / 100 - 25) <= 1.5);
check('전설 5% ± 1', Math.abs(n.legend / 100 - 5) <= 1);

console.log('10번째 전설 보장 (1만 명이 상자를 계속 연다)');
let worst = 0, okPity = true, firstLegend = [];
for (let k = 0; k < 10000; k++) {
  let s = fresh(), since = 0;
  for (let i = 0; i < 20; i++) {
    const got = G.boxDraw(s, rnd(), rnd());
    s = G.afterBox(s, got, i + 1);
    since = got.grade === 'legend' ? 0 : since + 1;
    if (since >= G.BOX_PITY) okPity = false;
    worst = Math.max(worst, since);
    if (got.grade === 'legend' && firstLegend.length === k) firstLegend.push(i + 1);
  }
}
check('전설 없이 10개 연속은 한 번도 없음', okPity && worst <= 9);
check('첫 전설은 늦어도 10번째', Math.max(...firstLegend) === 10);
const p9 = Object.assign(fresh(), { pity: 9 });
check('pity 9 면 전설 100%', G.boxOdds(p9).legend === 1 && G.boxDraw(p9, 0.999, 0.5).grade === 'legend');

console.log('중복 없음');
let s = fresh(), ids = [];
for (let i = 0; i < 33; i++) { const got = G.boxDraw(s, rnd(), rnd()); ids.push(got.id); s = G.afterBox(s, got, i + 1); }
check('33번 열면 33벌이 모두 다르다', new Set(ids).size === 33);
check('다 모으면 더 못 엶 (all)', G.boxCheck(s, 9999).why === 'all' && G.boxDraw(s, 0.5, 0.5) === null);
check('쓴 코인 33 × 40 = 1320, 연 상자 33', s.spent === 1320 && s.boxes === 33);
const noCommon = fresh(); G.COSTUMES.filter(c => c.grade === 'common').forEach(c => { noCommon.items[c.id] = 1; });
const o = G.boxOdds(noCommon);
check('일반을 다 모으면 희귀 83% · 전설 17%', o.common === 0 && Math.abs(o.rare - 0.25 / 0.3) < 1e-9 && Math.abs(o.legend - 0.05 / 0.3) < 1e-9);
check('그때 뽑아도 일반은 안 나옴', [0, 0.3, 0.9, 0.9999].every(r => G.boxDraw(noCommon, r, 0.5).grade !== 'common'));
const noLegend = fresh(); G.COSTUMES.filter(c => c.grade === 'legend').forEach(c => { noLegend.items[c.id] = 1; }); noLegend.pity = 9;
check('전설을 다 모았으면 10번째 보장 없이 남은 등급에서', G.boxOdds(noLegend).legend === 0 && G.boxDraw(noLegend, 0.99, 0.5).grade !== 'legend');
const worn = Object.assign(fresh(), { items: { knight: 1 }, equip: 'knight' });
check('상자를 열어도 입은 옷은 그대로', G.afterBox(worn, { id: 'dinopj', grade: 'common' }, 1).equip === 'knight');

console.log('저장 값');
const T0 = 1000, game = { startTs: T0 };
check('equip.p 가 pity, boxes 가 연 상자 수로 읽힌다', (v => v.pity === 4 && v.boxes === 7)(G.shopOf({ items: {}, spent: 0, boxes: 7, equip: { c: '', t: T0, p: 4 } }, game)));
check('pity 이상한 값은 0~9 안으로', G.shopOf({ equip: { c: '', t: T0, p: 99 } }, game).pity === 9 && G.shopOf({ equip: { c: '', t: T0, p: -3 } }, game).pity === 0);

console.log(fails ? `\n✘ ${fails}개 실패` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
