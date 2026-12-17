/* 상점·코스튬 점검 (G4) — `node tools/test-shop.js`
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

console.log('코스튬 표');
check('코스튬 33벌, id 겹침 없음', G.COSTUMES.length === 33 && new Set(G.COSTUMES.map(c => c.id)).size === 33);
const n = g => G.COSTUMES.filter(c => c.grade === g).length;
check('일반 11 · 희귀 11 · 전설 11', n('common') === 11 && n('rare') === 11 && n('legend') === 11);
check('값 60 · 150 · 300', G.GRADES.common.price === 60 && G.GRADES.rare.price === 150 && G.GRADES.legend.price === 300);
check('그림 파일이 8세트 × 33벌 모두 있다', [1, 2, 3, 4, 5, 6, 7, 8].every(k => G.COSTUMES.every(c =>
  fs.existsSync(path.join(__dirname, '..', 'img', 'cst', `cst${k}_${c.id}.webp`)))));
check('안경 쓴 5번(ch_5g)은 5번 세트를 쓴다', G.costumeSrc(5, 'knight') === 'img/cst/cst5_knight.webp' && G.costumeSrc(8, 'knight') === 'img/cst/cst8_knight.webp');
check('모르는 코스튬은 그림 없음', G.costumeSrc(0, 'nope') === '');

console.log('데미지 배수');
check('안 입음 ×1 · 일반 ×1.1 · 희귀 ×1.25 · 전설 ×1.5', G.multOf('') === 1 && G.multOf('dinopj') === 1.1 && G.multOf('ninja') === 1.25 && G.multOf('knight') === 1.5);
check('상한 ×2.5 (기록에 더 큰 값이 적혀도 2.5로 센다)', G.MULT_CAP === 2.5);
const row = (lv, seq, ts, mult) => Object.assign({ level: lv, mode: 'aborted', seq, ts, dateKey: new Date(ts).toISOString().slice(0, 10),
  totalQuestions: seq.length, correct: (seq.match(/1/g) || []).length, incorrect: 0, score: null }, mult ? { mult } : {});
const passSeq = '1'.repeat(18);
const d1 = G.damageOf([row('B1', passSeq, T0 + 1000, 1.5)], game, scoreOf);
check('전설 입고 통과 + 10문제 → (1 + 0.3) × 1.5 = 1.95', d1.total === 1.95 && d1.events[0].mult === 1.5);
const d2 = G.damageOf([row('B1', passSeq, T0 + 1000, 9)], game, scoreOf);
check('mult 9 로 적힌 기록도 ×2.5 까지만', d2.total === 3.25);
const d3 = G.damageOf([row('B1', passSeq, T0 + 1000)], game, scoreOf);
check('mult 없는 기록은 예전 그대로 1.3', d3.total === 1.3);

console.log('사기');
const fresh = G.shopOf(null, game);
check('처음에는 가진 것 없음, 쓴 코인 0', Object.keys(fresh.items).length === 0 && fresh.spent === 0 && fresh.equip === '');
check('코인 59개로 60짜리 못 삼', (c => !c.ok && c.why === 'coins' && c.need === 1)(G.buyCheck(fresh, 59, 'dinopj')));
check('코인 60개면 삼', G.buyCheck(fresh, 60, 'dinopj').ok);
check('모르는 코스튬은 못 삼', G.buyCheck(fresh, 999, 'nope').why === 'unknown');
const a1 = G.afterBuy(fresh, 'dinopj', T0 + 5);
check('사면 쓴 코인 +60, 바로 입음', a1.spent === 60 && a1.equip === 'dinopj' && a1.items.dinopj === T0 + 5);
check('남은 코인 = 번 코인 − 쓴 코인 (100 − 60 = 40)', G.balanceOf(100, a1) === 40);
check('같은 것은 다시 못 삼(두 탭에서 눌러도 두 번째는 이미 가짐)', G.buyCheck(a1, 1000, 'dinopj').why === 'owned');
check('남은 코인 40으로 60짜리 못 삼', G.buyCheck(a1, 100, 'bearpj').why === 'coins');
check('남은 코인은 0 아래로 안 내려감', G.balanceOf(10, a1) === 0);

console.log('저장 값 읽기');
const doc = { items: a1.items, spent: 60, equip: { c: 'dinopj', t: T0 } };
check('지금 게임의 것이면 그대로', (s => s.spent === 60 && s.equip === 'dinopj' && s.items.dinopj)(G.shopOf(doc, game)));
check("'새로 시작'(startTs 바뀜) 전의 것은 0으로 본다", (s => s.spent === 0 && !s.items.dinopj && s.equip === '')(G.shopOf(doc, Object.assign({}, game, { startTs: T0 + 1 }))));
check('가지지 않은 것을 입었다고 적혀 있으면 안 입음', G.shopOf({ items: {}, spent: 0, equip: { c: 'knight', t: T0 } }, game).equip === '');
check('모르는 id 는 버린다', Object.keys(G.shopOf({ items: { zzz: 1, ninja: 2 }, spent: 150, equip: { c: 'ninja', t: T0 } }, game).items).join() === 'ninja');

console.log(fails ? `\n✘ ${fails}개 실패` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
