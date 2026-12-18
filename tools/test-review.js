/* test-review.js — 5학년 복습(R1 1학기 종합) 점검 (node tools/test-review.js)
 * 브라우저 없이 levels.js · generator.js · review-gen.js 만 돌려 본다.
 *   - 트랙 f: 잠금 없음, '지금 트랙'·오늘 목표·모두 끝냄 계산에서 빠짐, 최근 20문제 중 18개, 랭킹 제외
 *   - 한 판 = blueprint 순서(단원 순서) 20문제, 단원 이름이 붙음
 *   - 유형마다 2,000문제: 보기 4개 · 정답 1개 · 보기 중복 없음 · 정답 값이 맞음(직접 다시 계산)
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { console, Math, JSON, Object, Array, String, Number, Error, Set, Map };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['js/fraction.js', 'js/decimal.js', 'js/pictures.js', 'js/shapes.js', 'js/levels.js', 'js/generator.js', 'js/review-gen.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const L = ctx.Levels, G = ctx.Gen;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };

console.log('트랙 · 규칙');
const cfg = L.LEVEL_CONFIGS.R1;
check('f 줄 = R1, 화면 이름 f1, 8자 이하', L.TRACKS.review.letter === 'f' && L.TRACKS.review.levels.join() === 'R1' && L.levelName('R1') === 'f1');
check('잠금 없음', L.isLevelUnlocked('R1', {}) && L.getPrevLevelInfo('R1', {}) === null);
check('기초처럼 한 판 규칙이 아님 → 최근 20문제 중 18개', !L.isRunRule('R1') && L.passWindow('R1').size === 20 && L.passWindow('R1').need === 18);
check('기초 레벨은 그대로 한 판 규칙', L.BASIC_ORDER.every(lv => L.isRunRule(lv)) && !L.isRunRule('L1') && !L.isRunRule('D1'));
check('20문제 · 끝까지 풂(fullRun) · 연습장', cfg.chalQ === 20 && cfg.fullRun && cfg.scratch && cfg.engine === 'choice');
check('제한시간 = 유형별 단가 합(8~10분)', cfg.chalTime >= 480 && cfg.chalTime <= 600);
const allBasic = Object.fromEntries(L.BASIC_ORDER.map(l => [l, true]));
const allLocked = Object.fromEntries([].concat(L.LEVEL_ORDER, L.DMUL_ORDER, L.AREA_ORDER).map(l => [l, true]));
check('R1 을 안 풀어도 다 끝낸 학생의 지금 트랙은 null', L.currentTrack(null, Object.assign({}, allBasic, allLocked)) === null);
check('기초를 끝낸 학생의 지금 트랙은 b(복습이 끼어들지 않음)', L.currentTrack(null, allBasic) === 'frac');
check('만점 100 · 랭킹 합계 제외', L.LEVEL_MAX.R1 === 100 && L.LEVEL_ORDER.indexOf('R1') === -1);
const rows = seqs => seqs.map((seq, i) => ({ level: 'R1', mode: i < seqs.length - 1 ? 'aborted' : 'challenge', ts: i + 1, seq }));
check('최근 20문제 18개 → 통과 (판을 이어서)', !!L.computeProgress(rows(['1111111111', '1111111011']), () => null).passed.R1);
check('20문제 중 17개 → 통과 아님', !L.computeProgress(rows(['11111111110111111010']), () => null).passed.R1);

console.log('한 판');
const set = G.generateChoiceSet('R1', 20);
check('20문제, 단원 순서 1→6', set.length === 20 && set.every((q, i) => i === 0 || q.u >= set[i - 1].u) && set[0].u === 1 && set[19].u === 6);
check('단원 이름 띠', set[0].unit === '1단원 자연수의 혼합 계산' && set[19].unit === '6단원 다각형의 둘레와 넓이');
check('힌트: 한 판 2번, 문제마다 힌트 문장', cfg.hints === 2 && set.every(q => typeof q.hint === 'string' && q.hint.length > 5 && !/undefined|NaN/.test(q.hint)));
check('단원마다 2~4문제, 6단원 모두', [1, 2, 3, 4, 5, 6].every(u => { const n = set.filter(q => q.u === u).length; return n >= 2 && n <= 4; }));

console.log('유형별 2,000문제');
const types = [...new Set(cfg.blueprint.map(x => x.t))];
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
types.forEach(t => {
  let bad = '';
  for (let i = 0; i < 2000 && !bad; i++) {
    const q = G.CHOICE_GENS[t]();
    if (!q || !q.display || !Array.isArray(q.choices)) { bad = '모양'; break; }
    if (q.choices.length !== 4) bad = `보기 ${q.choices.length}개: ${strip(q.display)}`;
    else if (q.choices.filter(c => c.correct).length !== 1) bad = '정답 개수';
    else if (new Set(q.choices.map(c => c.key)).size !== 4) bad = '보기 중복';
    else if (/NaN|undefined|null|Infinity/.test(q.display + q.choices.map(c => c.html).join(''))) bad = 'NaN';
    else {
      const right = q.choices.find(c => c.correct), d = strip(q.display), v = s => Number(strip(s).split(' ')[0]);
      if (t === 'r-calc' || t === 'r-calc-p') {
        const expr = d.replace(/=.*$/, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
        const val = Function(`return (${expr})`)();
        if (val !== v(right.html)) bad = `계산 ${expr} = ${val}, 정답 ${strip(right.html)}`;
      } else if (t === 'r-gcd') {
        const [a, b] = d.match(/\d+/g).map(Number), g = (x, y) => (y ? g(y, x % y) : x);
        if (g(a, b) !== v(right.html)) bad = `최대공약수 ${d}`;
      } else if (t === 'r-fm') {
        const [n] = d.match(/\d+/).map(Number), x = v(right.html), others = q.choices.filter(c => !c.correct).map(c => v(c.html));
        if (/약수가 아닌/.test(d) ? (n % x === 0 || others.some(o => n % o)) : (x % n || others.some(o => o % n === 0))) bad = `약수·배수 ${d}`;
      } else if (t === 'r-corr-table') {
        const nums = d.match(/\d+/g).map(Number);   // ○ 4개, △ 4개, N
        const xs = nums.slice(0, 4), ys = nums.slice(4, 8), N = nums[8], k = ys[1] - ys[0];
        const mul = ys[0] === xs[0] * (ys[0] / xs[0]) && ys.every((y, i) => y === xs[i] * (ys[0] / xs[0]));
        const add = ys.every((y, i) => y - xs[i] === ys[0] - xs[0]);
        const want = add ? N + (ys[0] - xs[0]) : mul ? N * (ys[0] / xs[0]) : NaN;
        if (want !== v(right.html) || !(k > 0)) bad = `대응 표 ${d}`;
      } else if (t === 'r-corr-rule') {
        const nums = d.match(/\d+/g).map(Number), ys = nums.slice(4, 8);
        const m = strip(right.html).match(/△ = ○ ([×+]) (\d+)/), k = Number(m[2]);
        if (![1, 2, 3, 4].every((x, i) => (m[1] === '×' ? x * k : x + k) === ys[i])) bad = `대응 식 ${d}`;
        const wrongOk = q.choices.filter(c => !c.correct).some(c => { const w = strip(c.html).match(/^△ = ○ ([×+]) (\d+)$/); return w && [1, 2, 3, 4].every((x, i) => (w[1] === '×' ? x * +w[2] : x + +w[2]) === ys[i]); });
        if (wrongOk) bad = `오답 식이 표와 맞음 ${d}`;
      }
    }
    if (bad) console.log('     예:', t, bad);
  }
  check(`${t}`, !bad);
});

console.log('\n' + (fails ? `✘ ${fails}개 실패` : '✔ 모두 통과'));
process.exit(fails ? 1 : 0);
