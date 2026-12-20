/* test-review.js — 5학년 복습(f 1학기 · g 2학기) 점검 (node tools/test-review.js)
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
for (const f of ['js/fraction.js', 'js/decimal.js', 'js/pictures.js', 'js/shapes.js', 'js/levels.js', 'js/generator.js', 'js/review-gen.js', 'js/review-gen2.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const L = ctx.Levels, G = ctx.Gen;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };

console.log('트랙 · 규칙');
const cfg = L.LEVEL_CONFIGS.R1;
const R1s = L.TRACKS.review.levels, R2s = L.TRACKS.review2.levels;
check('6 줄 = 주제 단계 17개(R1-1~R1-17) → 6-1~6-17', R1s.length === 17 && R1s[0] === 'R1-1' && L.levelName('R1-1') === '6-1' && L.levelName('R1-17') === '6-17');
check('7 줄 = 주제 단계 16개(R2-1~R2-16) → 7-1~7-16', R2s.length === 16 && L.levelName('R2-16') === '7-16' && !L.LEVEL_CONFIGS.R2);
check('주제 단계 수 = 단원별 주제 수 합, 순서 = 단원 순서 · 주제 순서', ['R1', 'R2'].every(sem => { const flat = [].concat(...L.REVIEW_TOPICS[sem]); const lvs = sem === 'R1' ? R1s : R2s;
  return flat.length === lvs.length && lvs.every((lv, i) => L.LEVEL_CONFIGS[lv].topic === flat[i][1] && L.LEVEL_CONFIGS[lv].blueprint.every(b => b.t === flat[i][0])); }));
check('예전 단원 돌(R11~R26) 기록은 읽히지만 화면 줄에는 없음 · 이름은 "옛 6-1단원"', ['R11','R16','R21','R26'].every(lv => L.LEVEL_CONFIGS[lv].hidden && L.ALL_LEVELS.indexOf(lv) === -1 && L.trackOf(lv) === null)
  && L.levelName('R11') === '옛 6-1단원' && L.levelName('R26') === '옛 7-6단원');
check('예전 R1(1학기 종합) 기록은 읽히지만 화면 줄에는 없음', L.LEVEL_CONFIGS.R1.hidden && L.ALL_LEVELS.indexOf('R1') === -1 && L.trackOf('R1') === null);
const REV = R1s.concat(R2s);
const rows0 = (lv, seqs) => seqs.map((seq, i) => ({ level: lv, mode: 'challenge', ts: i + 1, seq }));
check('속 이름 8자 이하', REV.every(lv => lv.length <= 8));
check('잠금 없음', REV.every(lv => L.isLevelUnlocked(lv, {}) && L.getPrevLevelInfo(lv, {}) === null));
check('기초 레벨은 그대로 한 판 규칙, 복습은 아님', L.BASIC_ORDER.every(lv => L.isRunRule(lv)) && !L.isRunRule('L1') && REV.every(lv => !L.isRunRule(lv)));
check('예전 단원 징검돌 = 주제 수 × 5문제', ['R1', 'R2'].every(sem => L.REVIEW_TOPICS[sem].every((tp, i) => L.LEVEL_CONFIGS[sem + (i + 1)].chalQ === tp.length * 5)));
check('주제 단계 = 한 판 5문제 · 5개 다 맞혀야 통과(2026-12-20)', REV.every(lv => L.LEVEL_CONFIGS[lv].chalQ === 5 && L.passWindow(lv).size === 5 && L.passWindow(lv).need === 5));
check('주제 단계: 5개 → 통과 · 4개 → 아님 · 오늘 목표 문구 "1판 5개 이상 정답"', !!L.computeProgress(rows0('R1-1', ['11111']), () => null).passed['R1-1'] && !L.computeProgress(rows0('R1-1', ['11110']), () => null).passed['R1-1'] && L.goalText('R1-1', 5) === '1판 5개 이상 정답');
check('통과 = 최근 한 판 길이에서 10문제마다 1개까지 틀림(10→9 · 15→14 · 20→18)', [['R11', 10, 9], ['R12', 15, 14], ['R14', 20, 18], ['R1', 20, 18], ['R23', 15, 14]].every(([lv, n, k]) => L.passWindow(lv).size === n && L.passWindow(lv).need === k));
check('모두 끝까지 풂(fullRun) · 힌트 2번 · 4지선다 · 만점 100', REV.every(lv => { const c = L.LEVEL_CONFIGS[lv]; return c.fullRun && c.hints === 2 && c.engine === 'choice' && L.LEVEL_MAX[lv] === 100 && L.LEVEL_ORDER.indexOf(lv) === -1; }));
check('제한시간: 종합 8~11분, 주제 단계 1~4분', cfg.chalTime >= 480 && cfg.chalTime <= 660 && REV.every(lv => { const t = L.LEVEL_CONFIGS[lv].chalTime; return t >= 60 && t <= 240; }));
const allBasic = Object.fromEntries(L.BASIC_ORDER.map(l => [l, true]));
const allLocked = Object.fromEntries([].concat(L.LEVEL_ORDER, L.DMUL_ORDER, L.AREA_ORDER).map(l => [l, true]));
check('복습을 안 풀어도 다 끝낸 학생의 지금 트랙은 null', L.currentTrack(null, Object.assign({}, allBasic, allLocked)) === null);
check('기초를 끝낸 학생의 지금 트랙은 b(복습이 끼어들지 않음)', L.currentTrack(null, allBasic) === 'frac');
const rows = (lv, seqs) => seqs.map((seq, i) => ({ level: lv, mode: i < seqs.length - 1 ? 'aborted' : 'challenge', ts: i + 1, seq }));
check('종합: 최근 20문제 18개 → 통과 (판을 이어서)', !!L.computeProgress(rows('R1', ['1111111111', '1111111011']), () => null).passed.R1);
check('종합: 20문제 중 17개 → 통과 아님', !L.computeProgress(rows('R1', ['11111111110111111010']), () => null).passed.R1);
check('단원(10문제): 9개 통과 · 8개 아님', !!L.computeProgress(rows('R11', ['1111111110']), () => null).passed.R11 && !L.computeProgress(rows('R11', ['1111111100']), () => null).passed.R11);

console.log('한 판');
for (const [lv, c] of [['R1', cfg]]) {
  const set = G.generateChoiceSet(lv, 20);
  check(`${lv} 종합 20문제, 단원 순서 1→6, 단원마다 2~4문제`, set.length === 20 && set.every((q, i) => i === 0 || q.u >= set[i - 1].u) && [1, 2, 3, 4, 5, 6].every(u => { const n = set.filter(q => q.u === u).length; return n >= 2 && n <= 4; }));
  check(`${lv} 단원 이름 띠 · 문제마다 힌트`, set[0].unit === `1단원 ${c.units[0]}` && set.every(q => typeof q.hint === 'string' && q.hint.length > 5 && !/undefined|NaN/.test(q.hint)));
}
const u = G.generateChoiceSet('R12', 15);
check('R12 단원 판: 주제마다 5문제 차례로, 띠에 주제 이름', u.length === 15 && u.slice(0, 5).every(q => q.t === 'r-gcd') && u.slice(5, 10).every(q => q.t === 'lcm') && u[0].unit === '2단원 약수와 배수 · 최대공약수');
check('모든 주제 단계 · 예전 단원 판이 만들어지고 힌트가 있음', REV.concat(['R11','R12','R13','R14','R15','R16','R21','R22','R23','R24','R25','R26']).every(lv => { const set = G.generateChoiceSet(lv, 20); return set.length === L.LEVEL_CONFIGS[lv].chalQ && set.every(q => q.hint && q.choices.length === 4); }));

console.log('대칭 도형 모양 (그림 좌표로 직접 확인)');
const SH = ctx.Review2.SHAPES, close = (P, Q) => P.every(p => Q.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.6));
const ctr = P => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
const axesOf = P => { const c = ctr(P), hits = []; for (let a = 0; a < 180; a += 0.5) { const t = a * Math.PI / 180, ux = Math.cos(t), uy = Math.sin(t);
  const R = P.map(([x, y]) => { const dx = x - c[0], dy = y - c[1], d = dx * ux + dy * uy; return [c[0] + 2 * d * ux - dx, c[1] + 2 * d * uy - dy]; });
  if (close(R, P) && !hits.some(h => Math.abs(h - a) < 3 || Math.abs(h - a) > 177)) hits.push(a); } return hits.length; };
const pointSym = P => { const c = ctr(P); return close(P.map(([x, y]) => [2 * c[0] - x, 2 * c[1] - y]), P); };
check('선대칭 표시가 실제 모양과 같음', Object.keys(SH).every(k => (axesOf(SH[k].pts) > 0) === SH[k].line || console.log('     ', k)));
check('점대칭 표시가 실제 모양과 같음', Object.keys(SH).every(k => pointSym(SH[k].pts) === SH[k].point || console.log('     ', k)));
check('대칭축 수가 실제 모양과 같음', Object.keys(SH).filter(k => SH[k].axes).every(k => axesOf(SH[k].pts) === SH[k].axes || console.log('     ', k, axesOf(SH[k].pts))));

console.log('유형별 2,000문제');
const types = [...new Set([].concat(...REV.map(lv => L.LEVEL_CONFIGS[lv].blueprint)).map(x => x.t))];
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
      } else if (t === 'r-range') {
        const m = d.match(/(\d+) (이상|초과) (\d+) (이하|미만)/), a = +m[1], b = +m[3];
        const ins = x => (m[2] === '이상' ? x >= a : x > a) && (m[4] === '이하' ? x <= b : x < b);
        if (!ins(v(right.html)) || q.choices.filter(c => !c.correct).some(c => ins(v(c.html)))) bad = `범위 ${d}`;
      } else if (t === 'r-round') {
        const m = d.match(/([\d,]+) ?[을를] (올림|버림|반올림) ?하여 (십|백|천)의 자리/), n = +m[1].replace(/,/g, ''), p = { 십: 10, 백: 100, 천: 1000 }[m[3]];
        const want = m[2] === '올림' ? Math.ceil(n / p) * p : m[2] === '버림' ? Math.floor(n / p) * p : Math.round(n / p) * p;
        if (want !== Number(strip(right.html).replace(/,/g, ''))) bad = `어림 ${d}`;
      } else if (t === 'r-dec-point') {
        const [A, M] = d.replace(/=.*$/, '').split('×').map(x => Number(x.trim()));
        if (Math.abs(A * M - Number(strip(right.html))) > 1e-9 * Math.max(1, A * M)) bad = `소수점 ${d} → ${strip(right.html)}`;
      } else if (t === 'r-mean') {
        const nums = (d.match(/\d+(?=[ ]|$)/g) || []).map(Number);
        const row = d.split(')')[1] || '', vals = ((row.match(/^\s*((?:(?:\d+|\?)\s+)+)/) || ['', ''])[1].match(/\d+|\?/g) || []);
        const known = vals.filter(x => x !== '?').map(Number), n = /\d모둠|\d반|\d회|[월화수목금]/.test(d) ? vals.length : 0;
        const x = v(right.html);
        if (vals.includes('?')) { const m = +d.match(/평균이 (\d+)/)[1]; if (known.reduce((s, y) => s + y, 0) + x !== m * vals.length) bad = `평균 역 ${d}`; }
        else if (known.reduce((s, y) => s + y, 0) !== x * vals.length) bad = `평균 ${d}`;
      } else if (t === 'r-congr') {
        const x = v(right.html); if (!(x > 0 && x < 180)) bad = `합동 ${d}`;
      }
    }
    if (bad) console.log('     예:', t, bad);
  }
  check(`${t}`, !bad);
});

console.log('\n' + (fails ? `✘ ${fails}개 실패` : '✔ 모두 통과'));
process.exit(fails ? 1 : 0);
