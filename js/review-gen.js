/* review-gen.js — 5학년 복습(R1 1학기 종합) 4지선다 유형 (선생님 결정 2026-12-18 · 안 A: 모두 4지선다)
 * 보기 만들기 도구는 generator.js 것을 그대로 쓴다(Gen._h). 여기서 만든 유형은 Gen.CHOICE_GENS 에 더해져
 * levels.js 의 blueprint(단원 순서) 대로 한 판이 된다. 분수 계산·최소공배수·통분은 b 레벨 생성기를 그대로 쓴다.
 * 오답 보기는 실제로 자주 하는 실수로 만든다(앞에서부터 계산, 괄호 무시, ÷2 빼먹기, 둘레와 넓이 헷갈림 …).
 * 문장은 짧게 — 한국어가 서툰 학생도 읽을 수 있게.
 */
(() => {
const { F, gcd, lcm, randInt, pick, shuffle, fracHTML, eqValue, fracText, josa } = window.Frac;
const { C, finalize, fracC, intC, decC, eqQ, SHAPE_GENS, AREA_NAMES, coprimeNumer, NEAR_REDUCE } = window.Gen._h;
const G = window.Gen.CHOICE_GENS;

const num = n => `<span class="qc-num">${n}</span>`;
const op = s => `<span class="q-op">${s}</span>`;
const cap = s => `<div class="pic-cap">${s}</div>`;
/** 정수 보기 채우기 — 정답 근처 수(0 이하 · 정답과 같은 수 제외) */
const nearInt = (ans, spread) => () => { const v = ans + pick([-1, 1]) * randInt(1, spread || 5); return v > 0 && v !== ans ? intC(v, false) : null; };
const ints = (vals, ans) => vals.filter(v => Number.isInteger(v) && v > 0 && v !== ans).map(v => intC(v, false));

/* ═══ 1단원 자연수의 혼합 계산 ═══
 * 식은 토막 배열 [수, 기호, 수, …, 괄호]로 만들고, 바른 값 · 앞에서부터 계산한 값 · 괄호를 무시한 값을 직접 계산한다.
 * 나눗셈은 늘 나누어떨어지고, 계산 중간에 음수가 나오지 않는 식만 낸다. */
const SYM = { '+': '+', '-': '−', '*': '×', '/': '÷' };
/** 토막(괄호 포함)을 계산 — 규칙대로(rule) 또는 앞에서부터(ltr). 안 되는 식(나누어떨어지지 않음, 음수)은 null */
function evalTokens(tokens, mode) {
  // 괄호 먼저
  const t = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === '(') {
      let j = i + 1, depth = 1;
      for (; j < tokens.length; j++) { if (tokens[j] === '(') depth++; if (tokens[j] === ')' && !--depth) break; }
      const v = evalTokens(tokens.slice(i + 1, j), mode);
      if (v === null) return null;
      t.push(v); i = j;
    } else t.push(tokens[i]);
  }
  const apply = (a, o, b) => {
    if (o === '+') return a + b;
    if (o === '-') return a - b < 0 ? null : a - b;
    if (o === '*') return a * b;
    return b && a % b === 0 ? a / b : null;
  };
  if (mode === 'ltr') {
    let v = t[0];
    for (let i = 1; i < t.length; i += 2) { v = apply(v, t[i], t[i + 1]); if (v === null) return null; }
    return v;
  }
  // 곱셈·나눗셈 먼저 (왼쪽부터), 그다음 덧셈·뺄셈 (왼쪽부터)
  const s = [t[0]];
  for (let i = 1; i < t.length; i += 2) {
    if (t[i] === '*' || t[i] === '/') { const v = apply(s.pop(), t[i], t[i + 1]); if (v === null) return null; s.push(v); }
    else s.push(t[i], t[i + 1]);
  }
  let v = s[0];
  for (let i = 1; i < s.length; i += 2) { v = apply(v, s[i], s[i + 1]); if (v === null) return null; }
  return v;
}
const showTokens = tokens => tokens.map(x => typeof x === 'number' ? num(x) : x === '(' || x === ')' ? `<span class="q-op">${x}</span>` : op(SYM[x])).join('');

/** 식 모양 — n = 수 자리, 숫자 범위는 자리마다 [lo, hi]. 나눗셈 앞 수는 나누어떨어지게 다시 뽑는다 */
const CALC_PLAIN = [
  // (앞에서부터 계산해도 값이 같은 식 — 'n × n − n', 'n − n + n' — 은 순서를 묻지 못하므로 넣지 않는다)
  ['n', '+', 'n', '*', 'n'], ['n', '-', 'n', '*', 'n'], ['n', '+', 'n', '/', 'n'],
  ['n', '-', 'n', '/', 'n'], ['n', '/', 'n', '*', 'n'], ['n', '+', 'n', '*', 'n', '-', 'n'], ['n', '*', 'n', '-', 'n', '*', 'n'],
  ['n', '*', 'n', '+', 'n', '/', 'n'], ['n', '-', 'n', '/', 'n', '+', 'n']
];
const CALC_PAREN = [
  ['(', 'n', '+', 'n', ')', '*', 'n'], ['n', '*', '(', 'n', '-', 'n', ')'], ['(', 'n', '-', 'n', ')', '/', 'n'],
  ['n', '-', '(', 'n', '+', 'n', ')'], ['n', '+', '(', 'n', '-', 'n', ')', '*', 'n'], ['n', '/', '(', 'n', '*', 'n', ')'],
  ['(', 'n', '+', 'n', ')', '/', 'n', '*', 'n'], ['n', '*', '(', 'n', '+', 'n', ')', '-', 'n'], ['n', '-', 'n', '*', '(', 'n', '-', 'n', ')']
];
function genCalc(paren) {
  for (let tries = 0; tries < 2000; tries++) {
    const shape = pick(paren ? CALC_PAREN : CALC_PLAIN);
    const tokens = shape.map((x, i) => {
      if (x !== 'n') return x;
      const before = shape[i - 1], after = shape[i + 1];
      if (before === '*' || after === '*') return randInt(2, 9);        // 곱하는 수는 한 자리
      if (before === '/') return randInt(2, 9);                           // 나누는 수도 한 자리
      return randInt(5, 60);
    });
    const ans = evalTokens(tokens, 'rule');
    if (ans === null || ans < 1 || ans > 300) continue;
    // 오답: 앞에서부터 계산 · 괄호를 지우고 계산 · 괄호를 지우고 앞에서부터
    const noParen = tokens.filter(x => x !== '(' && x !== ')');
    const traps = [evalTokens(noParen, 'ltr'), paren ? evalTokens(noParen, 'rule') : null, evalTokens(tokens, 'ltr')]
      .filter(v => v !== null && v !== ans);
    if (!traps.length) continue;                                          // 실수하면 값이 달라지는 식만 (순서가 중요한 식)
    return {
      hint: paren ? '( ) 안을 가장 먼저! 그다음 × ÷, 마지막에 + − 를 앞에서부터 계산해요.' : '× ÷ 를 먼저, + − 는 나중에 계산해요. 앞에서부터 차례로 하면 틀려요.',
      display: eqQ(showTokens(tokens)),
      choices: finalize(intC(ans, true), ints([...traps, ans + 10, ans - 10, ans + 1], ans), nearInt(ans, 9))
    };
  }
  throw new Error('혼합 계산 문제를 못 만듦');
}

/* ═══ 2단원 약수와 배수 ═══ */
function genGcd() {
  let g, m, n;
  do { g = randInt(2, 12); m = randInt(1, 8); n = randInt(2, 9); } while (m === n || gcd(m, n) !== 1 || g * Math.max(m, n) > 99 || g * Math.min(m, n) < 4);
  const a = g * m, b = g * n, small = [];
  for (let k = 1; k < g; k++) if (g % k === 0) small.push(k);           // 공약수지만 '가장 큰' 것이 아님
  return {
    hint: '두 수를 모두 나누어떨어지게 하는 수(공약수) 중에서 가장 큰 수예요.',
    display: eqQ(`${num(a)}<span class="q-mid">${josa(a, '과', '와')}</span>${num(b)}<span class="q-mid">의 최대공약수</span>`),
    choices: finalize(intC(g, true), ints([pick(small), lcm(a, b) <= 999 ? lcm(a, b) : null, g * 2, Math.min(a, b)], g), nearInt(g, 3))
  };
}
/** 약수가 아닌 것 / 배수인 것 고르기 */
function genFactorMultiple() {
  if (Math.random() < 0.5) {
    const N = pick([12, 18, 20, 24, 28, 30, 32, 36, 40, 42, 45, 48, 54, 56, 60, 63, 72, 80, 84, 90, 96]);
    const divs = []; for (let k = 2; k < N; k++) if (N % k === 0) divs.push(k);
    let x; do { x = randInt(3, Math.min(N - 1, 30)); } while (N % x === 0);
    const wrong = shuffle(divs).slice(0, 3);
    return {
      hint: `${N}${josa(N, '을', '를')} 나누었을 때 나머지가 생기는 수를 찾아요.`,
      display: cap(`<b>${N}</b>의 <b>약수가 아닌</b> 것은?`),
      choices: finalize(intC(x, true), wrong.map(v => intC(v, false)), () => null)
    };
  }
  const k = randInt(3, 9), m = k * randInt(3, 12);
  const wrong = [pick([m + 1, m - 1])];                                    // 배수 바로 옆 수
  while (wrong.length < 3) { const v = randInt(10, 99); if (v % k && wrong.indexOf(v) === -1) wrong.push(v); }
  return {
    hint: `${k}로 나누어떨어지는 수가 ${k}의 배수예요.`,
    display: cap(`<b>${k}</b>의 <b>배수</b>인 것은?`),
    choices: finalize(intC(m, true), ints(wrong, m), () => null)
  };
}

/* ═══ 3단원 대응 관계 ═══ ○와 △의 표 */
function corrRule() {
  const k = randInt(2, 9), kind = pick(['*', '+', '+', '*']);
  return { k, kind, f: x => (kind === '*' ? x * k : x + k) };
}
function corrTable(r, xs, blank) {
  const cell = v => `<td>${v}</td>`;
  return `<table class="corr-t"><tr><th>○</th>${xs.map(cell).join('')}</tr>
    <tr><th>△</th>${xs.map((x, i) => cell(i === blank ? '?' : r.f(x))).join('')}</tr></table>`;
}
function genCorrTable() {
  const r = corrRule(), start = randInt(1, 3), xs = [start, start + 1, start + 2, start + 3], N = randInt(7, 12);
  const ans = r.f(N);
  const other = r.kind === '*' ? N + r.k : N * r.k;                       // 규칙을 반대로(× ↔ +) 쓴 값
  return {
    hint: '△가 ○보다 몇 큰지, 또는 ○의 몇 배인지 표에서 먼저 찾아요.',
    display: `<div class="corr-q">${corrTable(r, xs)}</div>${cap(`○가 <b>${N}</b>일 때 △는?`)}`,
    choices: finalize(intC(ans, true), ints([other, r.f(N - 1), r.f(N + 1), ans + r.k], ans), nearInt(ans, 4))
  };
}
function genCorrRule() {
  const r = corrRule(), xs = [1, 2, 3, 4];
  const ruleC = (txt, ok) => C(`<span class="qc-rule">${txt}</span>`, 'r' + txt, ok);
  const right = r.kind === '*' ? `△ = ○ × ${r.k}` : `△ = ○ + ${r.k}`;
  // 함정: 첫 칸(○=1)만 맞는 식 · ○와 △를 바꾼 식 · 수를 하나 틀린 식
  const traps = r.kind === '*'
    ? [`△ = ○ + ${r.k - 1}`, `○ = △ × ${r.k}`, `△ = ○ × ${r.k + 1}`, `△ = ○ + ${r.k}`]
    : [`△ = ○ × ${r.k + 1}`, `○ = △ + ${r.k}`, `△ = ○ + ${r.k + 1}`, `△ = ○ × ${r.k}`];
  return {
    hint: '표의 모든 칸에 맞아야 해요. 첫 칸만 보지 말고 ○에 2, 3, 4를 넣어 확인해요.',
    display: `<div class="corr-q">${corrTable(r, xs)}</div>${cap('○와 △의 대응 관계를 식으로 나타내면?')}`,
    choices: finalize(ruleC(right, true), traps.filter(t => !/[+×] 1$/.test(t) && t !== right).map(t => ruleC(t, false)), () => null)
  };
}

/* ═══ 4단원 약분과 통분 ═══ */
function genReduce() {
  const d = randInt(2, 12), n = coprimeNumer(d), g = pick([2, 3, 4, 5, 6, 8, 9]);
  if (n * g > 99 || d * g > 99) return genReduce();
  const ans = F(n, d), half = [];
  for (let h = 2; h < g; h++) if (g % h === 0) half.push(F(n * g / h, d * g / h));   // 덜 약분한 분수(값은 같음)
  const cands = [
    half.length ? fracC(pick(half), false, NEAR_REDUCE) : null,
    fracC(F(n * g, d), false), fracC(F(n, d * g), false),                // 분자만·분모만 나눔
    n + 1 < d ? fracC(F(n + 1, d), false) : null
  ].filter(Boolean);
  return {
    hint: '분자와 분모를 둘의 최대공약수로 나눠요. 더 나눌 수 없을 때까지!',
    display: `${cap('<b>기약분수</b>로 나타내면?')}${fracHTML(F(n * g, d * g))}`,
    choices: finalize(fracC(ans, true), cands, () => { const dd = randInt(2, 12), f = F(coprimeNumer(dd), dd); return eqValue(f, ans) ? null : fracC(f, false); })
  };
}
const val = f => f.n / f.d;
/** 가장 큰(작은) 분수 — 분모가 다른 진분수 4개, 값은 모두 다름 */
function genCmpFrac() {
  const big = Math.random() < 0.6;
  for (;;) {
    const fs = [];
    while (fs.length < 4) {
      const d = randInt(3, 12), f = F(coprimeNumer(d), d);
      if (fs.every(g => !eqValue(g, f) && g.d !== f.d)) fs.push(f);
    }
    const sorted = fs.slice().sort((a, b) => val(a) - val(b));
    if (val(sorted[3]) - val(sorted[2]) < 0.03 || val(sorted[1]) - val(sorted[0]) < 0.03) continue;   // 너무 붙은 것은 빼기
    const ans = big ? sorted[3] : sorted[0];
    return {
      hint: '분모를 같게(통분) 만든 뒤 분자를 비교해요. 분자가 같으면 분모가 작을수록 커요.',
      display: cap(`<b>가장 ${big ? '큰' : '작은'}</b> 분수는?`),
      choices: finalize(fracC(ans, true), fs.filter(f => f !== ans).map(f => fracC(f, false)), () => null)
    };
  }
}
/** 분수와 소수 — 가장 큰 수 (분수 2개 · 소수 2개). 분수의 분자를 소수처럼 읽은 함정을 하나 넣는다 */
function genCmpFracDec() {
  const DEN = [2, 4, 5, 10, 20, 25];
  for (;;) {
    const items = [];
    while (items.length < 2) {
      const d = pick(DEN), f = F(coprimeNumer(d), d);
      if (items.every(x => Math.abs(x.v - val(f)) > 1e-9)) items.push({ v: val(f), c: fracC(f, false), f });
    }
    const n0 = items[0].f.n;
    const decs = [n0 < 10 ? n0 / 10 : n0 / 100, randInt(1, 99) / 100];      // 분자 숫자를 그대로 소수로(3/4 → 0.3)
    decs.forEach(v => { if (v > 0 && v < 1 && items.every(x => Math.abs(x.v - v) > 1e-9)) items.push({ v, c: decC(String(v), false) }); });
    if (items.length < 4) continue;
    const s = items.slice().sort((a, b) => a.v - b.v);
    if (s[3].v - s[2].v < 0.02) continue;
    const top = s[3];
    top.c = Object.assign({}, top.c, { correct: true });
    return { hint: '분수를 소수로 바꿔 비교해요. 분모를 10이나 100으로 만들어요(예: 3/4 = 75/100 = 0.75).',
      display: cap('<b>가장 큰</b> 수는?'), choices: shuffle(items.map(x => x.c)) };
  }
}

/* ═══ 6단원 다각형의 둘레와 넓이 ═══ */
const REG = { 3: '정삼각형', 4: '정사각형', 5: '정오각형', 6: '정육각형', 8: '정팔각형' };
function genPerimeter() {
  const u = 'cm', k = pick(['reg', 'reg', 'rect', 'para', 'rhom']);
  let text, ans, traps;
  if (k === 'reg') {
    const n = pick([3, 4, 5, 6, 8]), s = randInt(3, 15);
    text = `한 변이 <b>${s} ${u}</b>인 <b>${REG[n]}</b>의 둘레`; ans = n * s; traps = [s * (n - 1), s * (n + 1), s + n, s * s];
  } else if (k === 'rect') {
    let w, h; do { w = randInt(4, 20); h = randInt(2, 15); } while (w === h);
    text = `가로 <b>${w} ${u}</b>, 세로 <b>${h} ${u}</b>인 <b>직사각형</b>의 둘레`; ans = 2 * (w + h); traps = [w + h, w * h, 2 * w + h];
  } else if (k === 'para') {
    let a, b; do { a = randInt(4, 18); b = randInt(3, 14); } while (a === b);
    text = `두 변이 <b>${a} ${u}</b>, <b>${b} ${u}</b>인 <b>평행사변형</b>의 둘레`; ans = 2 * (a + b); traps = [a + b, a * b, 4 * a];
  } else {
    const s = randInt(3, 16);
    text = `한 변이 <b>${s} ${u}</b>인 <b>마름모</b>의 둘레`; ans = 4 * s; traps = [2 * s, s * s, 3 * s];
  }
  const withU = v => C(`<span class="qc-num">${v}</span> ${u}`, 'i' + v, v === ans);
  return {
    hint: '둘레는 모든 변의 길이를 더한 것이에요. 정다각형은 (한 변) × (변의 수).',
    display: cap(`${text}는 몇 ${u}인가요?`),
    choices: finalize(withU(ans), traps.filter(v => v > 0 && v !== ans).map(withU), () => { const v = ans + pick([-1, 1]) * randInt(1, 6); return v > 0 && v !== ans ? withU(v) : null; })
  };
}
/** 넓이 — 도형의 넓이(e 레벨) 그림을 그대로 쓰고 보기만 4지선다로. 오답 = ÷2 빼먹기 · 옆변 길이 쓰기 · 둘레 */
function genArea() {
  const shape = pick(['rect', 'para', 'tri', 'tri', 'rhom', 'trap']);
  const q = SHAPE_GENS[shape](true), ans = q.fields[0].ans, unit = q.fields[0].unit, d = q.dims;
  const half = v => (v % 2 === 0 ? v / 2 : null);
  const traps = {
    rect: () => d.s ? [4 * d.s, 2 * d.s, d.s + d.s * 2] : [2 * (d.w + d.h), d.w + d.h, d.w * d.h * 2],
    square: () => [4 * d.s, 2 * d.s],
    para: () => [d.b * d.side, half(d.b * d.h), 2 * (d.b + d.side)],
    tri: () => [d.b * d.h, half(d.b * d.side), d.b * d.side],
    rhom: () => [d.d1 * d.d2, 2 * (d.d1 + d.d2), d.d1 + d.d2],
    trap: () => [(d.a + d.b) * d.h, half((d.a + d.b) * d.side), d.a * d.b]
  }[q.shape]();
  const withU = v => C(`<span class="qc-num">${v}</span> ${unit}`, 'i' + v, v === ans);
  const HINT = { rect: '(가로) × (세로)', square: '(한 변) × (한 변)', para: '(밑변) × (높이) — 높이는 점선이에요',
    tri: '(밑변) × (높이) ÷ 2 — 높이는 점선이에요', rhom: '(한 대각선) × (다른 대각선) ÷ 2', trap: '(윗변 + 아랫변) × (높이) ÷ 2' };
  return {
    hint: `${AREA_NAMES[q.shape]}의 넓이 = ${HINT[q.shape]}`,
    display: q.display,
    choices: finalize(withU(ans), traps.filter(v => Number.isInteger(v) && v > 0 && v !== ans).map(withU),
      () => { const v = ans + pick([-1, 1]) * randInt(2, 12); return v > 0 && v !== ans ? withU(v) : null; })
  };
}

Object.assign(G, {
  'r-calc': () => genCalc(false), 'r-calc-p': () => genCalc(true),
  'r-gcd': genGcd, 'r-fm': genFactorMultiple,
  'r-corr-table': genCorrTable, 'r-corr-rule': genCorrRule,
  'r-reduce': genReduce, 'r-cmp-frac': genCmpFrac, 'r-cmp-fd': genCmpFracDec,
  'r-perim': genPerimeter, 'r-area': genArea
});
window.Review = { evalTokens };   // 점검 스크립트용
})();
