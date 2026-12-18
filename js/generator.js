/* generator.js — 37레벨 문제 생성
 * 4지선다 문제는 { display, choices:[{html, key, correct, near}] } 형태로 만든다.
 *   - correct: 정답 보기 표시
 *   - near   : 값은 맞지만 형태가 틀린 보기(약분 안 함, 최소공배수 아님 등)에 붙는 안내문
 * 과정(step) 문제는 { op, A, B, sign } 형태 그대로 StepFrac 에 넘긴다.
 */
(() => {
const {
  F, gcd, lcm, randInt, pick, shuffle,
  reduce, isReduced, eqValue, eqExact, add, sub, mul, addRaw, subRaw, mulRaw,
  toMixed, fromMixed, isImproper, isWhole,
  fracHTML, mixedHTML, fracText, mixedText
} = window.Frac;
const { D, addD, subD, normD, eqD, textD, fracToDec, decToFrac } = window.Dec;
const Pic = window.Pic;

/* ═══════════ 공통 헬퍼 ═══════════ */

/** 분모 d와 서로소인 분자 (1 ≤ n < d) */
function coprimeNumer(d) {
  const cands = [];
  for (let n = 1; n < d; n++) if (gcd(n, d) === 1) cands.push(n);
  return cands.length ? pick(cands) : 1;
}

/** 통분 연습에 좋은 분모 짝 (절반쯤은 서로소가 아니게) */
function pickTwoDenoms(maxLcm) {
  const cap = maxLcm || 60;
  for (let t = 0; t < 80; t++) {
    const b = randInt(2, 12), d = randInt(2, 12);
    if (b === d) continue;
    if (lcm(b, d) > cap) continue;
    if (Math.random() < 0.5 && gcd(b, d) === 1) continue;
    return [b, d];
  }
  return [4, 6];
}

const C = (html, key, correct, near) => ({ html, key: String(key), correct: !!correct, near: near || null });

/** 정답 1개 + 오답 후보들로 보기 4개를 완성 (key 중복 제거, 부족하면 filler 로 채움) */
function finalize(correctC, cands, filler) {
  const out = [correctC];
  const seen = new Set([correctC.key]);
  const push = c => { if (c && !seen.has(c.key)) { seen.add(c.key); out.push(c); } };
  cands.forEach(push);
  let guard = 0;
  while (out.length < 4 && guard++ < 100) push(filler());
  return shuffle(out.slice(0, 4));
}

const fracC  = (f, correct, near) => C(fracHTML(f), 'f' + fracText(f), correct, near);
const mixC   = (f, correct, near) => C(mixedHTML(f), 'm' + mixedText(f), correct, near);
const intC   = (n, correct) => C(`<span class="qc-num">${n}</span>`, 'i' + n, correct);
const decC   = (t, correct) => C(`<span class="qc-num">${t}</span>`, 'd' + t, correct);

const eqQ = inner => `${inner}<span class="q-op">=</span><span class="text-gray-300">?</span>`;

const NEAR_REDUCE = '값은 맞아요! 하지만 <b>기약분수</b>를 골라야 해요';
const NEAR_MIXED  = '값은 맞아요! 하지만 <b>대분수</b>로 나타낸 것을 골라야 해요';

/* ═══════════ L1 · L2 그림 개념 ═══════════ */

function genPicFrac() {
  if (Math.random() < 0.4) return genPicMixedFrac();   // 40%는 대분수 그림
  const kind = pick(['pie', 'bar', 'dots']);
  const d = kind === 'pie' ? randInt(2, 10) : kind === 'bar' ? randInt(2, 10) : pick([4, 6, 8, 9, 10, 12]);
  const n = randInt(1, d - 1);
  const svg = Pic[kind](n, d);
  const ans = F(n, d);                               // 그림 그대로 (약분하지 않은 표기가 정답)
  const cands = [F(d - n, d), F(n, n + d), F(Math.min(n + 1, d - 1) === n ? n - 1 : n + 1, d), F(n, d + 1), F(n, d - 1)]
    .filter(f => f.n >= 1 && f.d >= 2 && f.n < f.d && !eqValue(f, ans))
    .map(f => fracC(f, false));
  return {
    display: `<div class="pic-q">${svg}</div><div class="pic-cap">색칠한 부분을 분수로 나타내면?</div>`,
    choices: finalize(fracC(ans, true), cands,
      () => { const dd = randInt(2, 12), nn = randInt(1, dd - 1); const f = F(nn, dd); return eqValue(f, ans) ? null : fracC(f, false); })
  };
}

/** 대분수 그림 — 꽉 채운 도형 w개 + 일부만 색칠한 도형 1개 */
function genPicMixedFrac() {
  const kind = pick(['pie', 'bar']);
  const d = randInt(2, 8), n = randInt(1, d - 1);
  const w = randInt(1, kind === 'pie' ? 3 : 2);
  const full = Pic[kind](d, d), part = Pic[kind](n, d);
  const shapes = Array(w).fill(full).concat(part).join('');
  const wrap = kind === 'bar' ? 'pic-col' : 'pic-multi';
  const ans = fromMixed(w, n, d);                    // 그림 그대로의 대분수 (w와 n/d)
  const cands = [
    fracC(ans, false, NEAR_MIXED),                   // 가분수로 읽은 보기 (값은 같음)
    mixC(fromMixed(w + 1, n, d), false),
    w > 1 ? mixC(fromMixed(w - 1, n, d), false) : null,
    n + 1 < d ? mixC(fromMixed(w, n + 1, d), false) : null,
    n > 1 ? mixC(fromMixed(w, n - 1, d), false) : null,
    mixC(fromMixed(w, d - n, d), false)              // 색칠 안 된 쪽을 센 보기
  ].filter(Boolean).filter(c => !c.correct && c.key !== 'm' + mixedText(ans));
  return {
    display: `<div class="${wrap}">${shapes}</div><div class="pic-cap">색칠한 부분을 <b>대분수</b>로 나타내면?</div>`,
    choices: finalize(mixC(ans, true), cands,
      () => { const f = fromMixed(randInt(1, 4), randInt(1, d - 1), d); return eqValue(f, ans) ? null : mixC(f, false); })
  };
}

function genPicDec() {
  if (Math.random() < 0.4) return genPicMixedDec();    // 40%는 1을 넘는 소수 그림
  if (Math.random() < 0.5) {
    const k = randInt(1, 9);                          // 0.1 단위 막대
    const ans = textD(D(k, 1));
    const cands = [textD(D(k, 2)), textD(D(10 - k, 1)), textD(D(k === 9 ? 8 : k + 1, 1)), String(k)]
      .filter(t => t !== ans).map(t => decC(t, false));
    return {
      display: `<div class="pic-q">${Pic.tenthsBar(k)}</div><div class="pic-cap">색칠한 부분을 소수로 나타내면?</div>`,
      choices: finalize(decC(ans, true), cands, () => decC(textD(D(randInt(1, 9), 1)), false))
    };
  }
  const k = randInt(1, 99);                           // 10×10 격자 (0.01 단위)
  const ans = textD(D(k, 2));
  const cands = [textD(D(k, 1)), textD(D(100 - k, 2)), textD(D(k === 99 ? 98 : k + 1, 2)), textD(D(k, 3))]
    .filter(t => t !== ans).map(t => decC(t, false));
  return {
    display: `<div class="pic-q">${Pic.hundredthsGrid(k)}</div><div class="pic-cap">색칠한 부분을 소수로 나타내면?</div>`,
    choices: finalize(decC(ans, true), cands, () => decC(textD(D(randInt(1, 99), 2)), false))
  };
}

/** 1을 넘는 소수 그림 — 꽉 채운 그림 w개 + 일부만 색칠한 그림 1개 */
function genPicMixedDec() {
  if (Math.random() < 0.5) {
    const w = randInt(1, 2), k = randInt(1, 9);        // 0.1 막대: w.k
    const shapes = Array(w).fill(Pic.tenthsBar(10)).concat(Pic.tenthsBar(k)).join('');
    const ans = textD(D(w * 10 + k, 1));
    const cands = [
      textD(D(k, 1)),                                  // 정수부 빠뜨림
      textD(D(w * 10 + k, 2)),                         // 1.3 → 0.13
      textD(D((w + 1) * 10 + k, 1)), w > 1 ? textD(D((w - 1) * 10 + k, 1)) : null,
      textD(D(w * 10 + (k === 9 ? 8 : k + 1), 1))
    ].filter(t => t && t !== ans).map(t => decC(t, false));
    return {
      display: `<div class="pic-col">${shapes}</div><div class="pic-cap">색칠한 부분을 소수로 나타내면?</div>`,
      choices: finalize(decC(ans, true), cands, () => decC(textD(D(randInt(11, 39), 1)), false))
    };
  }
  const w = randInt(1, 2), k = randInt(1, 99);         // 10×10 격자: w.kk
  const shapes = Array(w).fill(Pic.hundredthsGrid(100)).concat(Pic.hundredthsGrid(k)).join('');
  const ans = textD(D(w * 100 + k, 2));
  const cands = [
    textD(D(k, 2)),                                    // 정수부 빠뜨림
    textD(D(w * 100 + k, 3)),                          // 소수점 위치 실수
    textD(D((w + 1) * 100 + k, 2)),
    textD(D(w * 100 + (k === 99 ? 98 : k + 1), 2)),
    k % 10 !== 0 ? textD(D(w * 10 + Math.round(k / 10), 1)) : null
  ].filter(t => t && t !== ans).map(t => decC(t, false));
  return {
    display: `<div class="pic-multi">${shapes}</div><div class="pic-cap">색칠한 부분을 소수로 나타내면?</div>`,
    choices: finalize(decC(ans, true), cands, () => decC(textD(D(randInt(101, 299), 2)), false))
  };
}

/* ═══════════ L3 · L4 가분수 ↔ 대분수 ═══════════ */

function mkConvertParts() {
  const d = randInt(2, 9), w = randInt(1, 8), r = coprimeNumer(d);
  return { d, w, r, improper: fromMixed(w, r, d) };
}

function genToMixed() {
  const { d, w, r, improper } = mkConvertParts();
  const cands = [
    fromMixed(r, Math.min(w, d - 1) || 1, d),                       // 몫·나머지 뒤바꿈
    fromMixed(w + 1, r, d), w > 1 ? fromMixed(w - 1, r, d) : null,
    r + 1 < d ? fromMixed(w, r + 1, d) : null, r > 1 ? fromMixed(w, r - 1, d) : null
  ].filter(Boolean).filter(f => !eqValue(f, improper)).map(f => mixC(f, false));
  return {
    display: eqQ(`${fracHTML(improper)}<span class="q-op">→</span><span class="q-hint">대분수</span>`),
    choices: finalize(mixC(improper, true), cands,
      () => mixC(fromMixed(randInt(1, 9), coprimeNumer(d), d), false))
  };
}

function genToImproper() {
  const { d, w, r, improper } = mkConvertParts();
  const cands = [F(w + r, d), F(w * d - r, d), F(w * r + d, d), F(w * d + r, d + 1), F(w * d + r - 1, d)]
    .filter(f => f.n >= 1 && !eqValue(f, improper)).map(f => fracC(f, false));
  return {
    display: eqQ(`${mixedHTML(improper)}<span class="q-op">→</span><span class="q-hint">가분수</span>`),
    choices: finalize(fracC(improper, true), cands,
      () => fracC(F(randInt(d + 1, 9 * d), d), false))
  };
}

/* ═══════════ L5 · L6 분수 ↔ 소수 ═══════════ */

/** L5·L6 은 분모를 10·100·1000 으로만 쓴다 — 소수 자릿수와 그대로 대응된다 */
const TENTH_DENOMS = [10, 100, 1000];
const POW10 = [1, 10, 100, 1000];

function mkDecFrac(opts) {
  const o = opts || {};
  const d = pick(o.denoms || TENTH_DENOMS);
  // 끝자리가 0인 분자(520/1000 등)는 소수 자릿수가 줄어 분모와 어긋나므로 쓰지 않는다
  let n;
  if (o.anyNumer) { do { n = randInt(1, d - 1); } while (n % 10 === 0); }
  else n = coprimeNumer(d);
  const w = Math.random() < 0.4 ? randInt(1, 5) : 0;  // 40%는 대분수
  const frac = w ? fromMixed(w, n, d) : F(n, d);
  return { frac, dec: fracToDec(frac, 3), w, n, d };
}

function genFracToDec() {
  const { frac, dec, w, n, d } = mkDecFrac({ denoms: TENTH_DENOMS, anyNumer: true });
  const ans = textD(dec);
  const p = Math.max(1, dec.p);
  const shift = k => textD(normD(D(dec.v, Math.min(3, Math.max(0, dec.p + k)))));
  const cands = [
    shift(1), shift(-1),                               // 소수점 자리를 한 칸 틀린 답
    w ? textD(fracToDec(F(n, d), 3)) : null,           // 대분수에서 정수부를 빠뜨린 답
    textD(addD(dec, D(1, p))),
    textD(subD(dec, D(1, p)))
  ].filter(t => t && t !== ans && /^\d+(\.\d+)?$/.test(t)).map(t => decC(t, false));
  const shown = w ? mixedHTML(frac) : fracHTML(frac);
  return {
    display: eqQ(`${shown}<span class="q-op">→</span><span class="q-hint">소수</span>`),
    choices: finalize(decC(ans, true), cands,
      () => { const alt = mkDecFrac({ denoms: TENTH_DENOMS, anyNumer: true }); const t = textD(alt.dec);
              return t === ans ? null : decC(t, false); })
  };
}

function genDecToFrac() {
  /* 소수를 먼저 정하고, 그 자릿수에 그대로 대응하는 분모(10·100·1000)를 정답으로 삼는다.
     끝자리가 0인 소수는 만들지 않아 자릿수와 분모가 항상 1:1로 맞는다. */
  const p = pick([1, 2, 3]);
  const d = POW10[p];
  let n;
  do { n = randInt(1, d - 1); } while (n % 10 === 0);
  const w = Math.random() < 0.4 ? randInt(1, 5) : 0;   // 40%는 1보다 큰 소수
  const dec = D(w * d + n, p);
  const answer = w ? fromMixed(w, n, d) : F(n, d);
  const correct = w ? mixC(answer, true) : fracC(answer, true);

  // 분자가 분모보다 크면 대분수 표기가 뒤틀리므로 진분수 범위만 보기로 쓴다
  const asChoice = (ww, nn, dd, near) =>
    (nn >= 1 && dd >= 2 && nn < dd)
      ? (ww ? mixC(fromMixed(ww, nn, dd), false, near) : fracC(F(nn, dd), false, near))
      : null;

  /* 보기는 모두 분모가 10·100·1000 인 형태로만 낸다.
     약분한 분수(21/50 같은)는 헷갈리기만 하므로 아예 내지 않는다. */
  const cands = [
    p < 3 ? asChoice(w, n, POW10[p + 1]) : null,        // 분모를 한 칸 크게
    p > 1 ? asChoice(w, n, POW10[p - 1]) : null,        // 분모를 한 칸 작게
    w ? fracC(F(n, d), false, '정수 부분을 빠뜨렸어요') : null,
    asChoice(w, n + 1, d),
    n > 1 ? asChoice(w, n - 1, d) : null,
    asChoice(w, n + 2, d),
    n > 2 ? asChoice(w, n - 2, d) : null
  ].filter(c => c && c.key !== correct.key);

  return {
    display: eqQ(`<span class="qc-num">${textD(dec)}</span><span class="q-op">→</span><span class="q-hint">분수</span>`),
    choices: finalize(correct, cands, () => {
      const alt = randInt(1, d - 1);
      return alt === n ? null : asChoice(w, alt, d);
    })
  };
}

/* ═══════════ 분수 계산 (step 문제 생성) ═══════════ */

function genSameAdd() {
  const d = randInt(3, 12);
  const a = randInt(1, d - 2), b = randInt(1, d - a - 1);
  return { op:'same-add', A:F(a, d), B:F(b, d), sign:'+' };
}
function genSameSub() {
  const d = randInt(3, 12);
  const a = randInt(2, d - 1), b = randInt(1, a - 1);
  return { op:'same-sub', A:F(a, d), B:F(b, d), sign:'−' };
}

/** 이분모 진분수 덧셈 — 합이 1을 넘고 정수는 아님 */
function genDiffAdd1() {
  for (let t = 0; t < 300; t++) {
    const [b, d] = pickTwoDenoms(36);
    const a = coprimeNumer(b), c = coprimeNumer(d);
    const r = addRaw(F(a, b), F(c, d));
    if (r.n <= r.d || r.n % r.d === 0) continue;      // 1 초과 + 비정수
    return { op:'diff-add1', A:F(a, b), B:F(c, d), sign:'+' };
  }
  return { op:'diff-add1', A:F(3, 4), B:F(5, 6), sign:'+' };
}

function genDiffSub() {
  for (let t = 0; t < 300; t++) {
    const [b, d] = pickTwoDenoms(36);
    const a = coprimeNumer(b), c = coprimeNumer(d);
    const r = subRaw(F(a, b), F(c, d));
    if (r.n <= 0) continue;
    return { op:'diff-sub', A:F(a, b), B:F(c, d), sign:'−' };
  }
  return { op:'diff-sub', A:F(3, 4), B:F(1, 6), sign:'−' };
}

function genMixedCalc(isAdd) {
  for (let t = 0; t < 300; t++) {
    const [b, d] = pickTwoDenoms(36);
    const A = fromMixed(randInt(1, 5), coprimeNumer(b), b);
    const B = fromMixed(randInt(1, 4), coprimeNumer(d), d);
    const r = isAdd ? add(A, B) : sub(A, B);
    if (r.n <= 0 || isWhole(r) || !isImproper(r)) continue;   // 답도 대분수가 되도록
    return { op: isAdd ? 'mixed-add' : 'mixed-sub', A, B, sign: isAdd ? '+' : '−', mixedInput:true };
  }
  return isAdd ? { op:'mixed-add', A:fromMixed(1,1,2), B:fromMixed(2,1,3), sign:'+', mixedInput:true }
               : { op:'mixed-sub', A:fromMixed(3,1,2), B:fromMixed(1,2,3), sign:'−', mixedInput:true };
}

/* ── 분수의 곱셈 (L23~L27) ──
 * 자연수 곱하는 수는 B = F(k, 1) 로 담아 두어 기존 표기·정답 함수를 그대로 쓴다.
 * 답이 정수로 딱 떨어지면(2/3 × 3 = 2) 대분수 단계가 어색하므로 내지 않는다.
 */

/** 진분수 × 자연수 (L23 과정 · L24 4지선다)
 *  natFirst 이면 자연수 × 진분수 (L28 · L29) — 곱은 같고 보여 주는 순서만 바뀐다. A 에는 늘 분수를 담는다. */
function genFracMulNat(natFirst) {
  const nf = !!natFirst;
  for (let t = 0; t < 300; t++) {
    const d = randInt(2, 12), n = coprimeNumer(d), k = randInt(2, 9);
    if (isWhole(F(n * k, d))) continue;
    return { op:'frac-mul-nat', A:F(n, d), B:F(k, 1), k, sign:'×', natFirst:nf };
  }
  return { op:'frac-mul-nat', A:F(3, 4), B:F(5, 1), k:5, sign:'×', natFirst:nf };
}

/** 대분수 × 자연수 (L25 따로 곱하기 · L26 가분수로 · L27 4지선다)
 *  natFirst 이면 자연수 × 대분수 (L30 · L31 · L32) */
function genMixedMulNat(op, natFirst) {
  const nf = !!natFirst;
  for (let t = 0; t < 300; t++) {
    const d = randInt(2, 10), n = coprimeNumer(d), w = randInt(1, 4), k = randInt(2, 8);
    if (isWhole(F(n * k, d))) continue;                 // 분수 부분의 곱이 정수가 되면 다시
    return { op, A:fromMixed(w, n, d), B:F(k, 1), k, sign:'×', mixedInput:true, natFirst:nf };
  }
  return { op, A:fromMixed(2, 1, 3), B:F(4, 1), k:4, sign:'×', mixedInput:true, natFirst:nf };
}

/** 진분수 × 진분수 (L33 과정 · L34 4지선다) — 절반쯤은 곱한 뒤 약분이 필요하게 */
function genFracMulFrac() {
  for (let t = 0; t < 300; t++) {
    const b = randInt(2, 9), d = randInt(2, 9);
    const A = F(coprimeNumer(b), b), B = F(coprimeNumer(d), d);
    const raw = mulRaw(A, B);
    const needReduce = gcd(raw.n, raw.d) > 1;
    if (Math.random() < 0.5 && !needReduce) continue;
    return { op:'frac-mul-frac', A, B, sign:'×' };
  }
  return { op:'frac-mul-frac', A:F(2, 3), B:F(3, 4), sign:'×' };
}

/** 대분수 × 대분수 (L35 과정 · L36 4지선다)
 *  수가 너무 커지지 않게 정수 부분 1~3 · 분모 2~6, 약분 전 분자 200 이하. 답이 정수면 다시 */
function genMixedMulMixed() {
  for (let t = 0; t < 300; t++) {
    const b = randInt(2, 6), d = randInt(2, 6);
    const A = fromMixed(randInt(1, 3), coprimeNumer(b), b);
    const B = fromMixed(randInt(1, 2), coprimeNumer(d), d);
    const raw = mulRaw(A, B);
    if (raw.n > 200 || isWhole(raw)) continue;
    return { op:'mixed-mul-mixed', A, B, sign:'×', mixedInput:true };
  }
  return { op:'mixed-mul-mixed', A:fromMixed(1, 1, 2), B:fromMixed(2, 1, 3), sign:'×', mixedInput:true };
}

/** 과정 문제의 정답 */
function fracAnswer(p) {
  switch (p.op) {
    case 'same-add': case 'diff-add1': case 'mixed-add': return add(p.A, p.B);
    case 'same-sub': case 'diff-sub':  case 'mixed-sub': return sub(p.A, p.B);
    case 'frac-mul-nat': case 'mixed-mul-nat-split': case 'mixed-mul-nat-improper':
    case 'mixed-mul-nat': case 'frac-mul-frac': case 'mixed-mul-mixed': return mul(p.A, p.B);
    default: return F(0, 1);
  }
}

/* ═══════════ 분수 계산 4지선다 ═══════════ */

/** 분모가 같은 덧셈·뺄셈 (L7·L8)
 *  이 단계의 목표는 '분모는 그대로 두고 분자끼리 계산' 이므로 약분은 다루지 않는다.
 *  약분하지 않은 답이 정답이고, 값이 같은 보기(기약분수 등)는 아예 내지 않는다.
 */
function sameDenomCalcQuestion(p) {
  const d = p.A.d;
  const n = p.sign === '+' ? p.A.n + p.B.n : p.A.n - p.B.n;
  const ans = F(n, d);

  const raw = [];
  if (p.sign === '+') raw.push(F(n, d * 2));                    // 분모끼리도 더해버림
  const opp = p.sign === '+' ? p.A.n - p.B.n : p.A.n + p.B.n;   // 연산을 반대로 함
  raw.push(F(opp, d));
  [1, -1, 2, -2].forEach(k => raw.push(F(n + k, d)));           // 분자를 잘못 셈

  const cands = raw
    .filter(f => f.n >= 1 && f.d >= 2 && f.n < f.d && !eqValue(f, ans))
    .map(f => fracC(f, false));

  return {
    display: eqQ(`${fracHTML(p.A)}<span class="q-op">${p.sign}</span>${fracHTML(p.B)}`),
    choices: finalize(fracC(ans, true), cands, () => {
      // 분모가 작으면 같은 분모만으로는 보기가 모자라므로 분모도 살짝 바꿔 채운다
      const dd = pick([d, d, d * 2, d + 1, d + 2]);
      const f = F(randInt(1, dd - 1), dd);
      return eqValue(f, ans) ? null : fracC(f, false);
    })
  };
}

/** 답이 진분수인 계산 (L14) */
function properCalcQuestion(p) {
  const ans = fracAnswer(p);
  const raw = p.sign === '+' ? addRaw(p.A, p.B) : subRaw(p.A, p.B);
  const cands = [];
  if (!eqExact(raw, ans)) cands.push(fracC(raw, false, NEAR_REDUCE));
  if (p.sign === '+') {
    const w = reduce(F(p.A.n + p.B.n, p.A.d + p.B.d));            // 분모끼리도 더함
    if (!eqValue(w, ans)) cands.push(fracC(w, false));
    const s = subRaw(p.A, p.B); if (s.n > 0 && !eqValue(reduce(s), ans)) cands.push(fracC(reduce(s), false));
  } else {
    const w = addRaw(p.A, p.B); if (!eqValue(reduce(w), ans) && reduce(w).n < reduce(w).d) cands.push(fracC(reduce(w), false));
    const nd = Math.abs(p.A.d - p.B.d) || p.A.d;
    const w2 = F(Math.abs(p.A.n - p.B.n) || 1, nd); if (w2.n < w2.d && !eqValue(w2, ans)) cands.push(fracC(reduce(w2), false));
  }
  if (ans.n + 1 < ans.d) cands.push(fracC(F(ans.n + 1, ans.d), false));
  cands.push(fracC(F(ans.n, ans.d + 1), false));
  return {
    display: eqQ(`${fracHTML(p.A)}<span class="q-op">${p.sign}</span>${fracHTML(p.B)}`),
    choices: finalize(fracC(ans, true), cands,
      () => { const dd = randInt(3, 14); const f = F(coprimeNumer(dd), dd); return eqValue(f, ans) ? null : fracC(f, false); })
  };
}

/** 답이 대분수인 계산 (L12·L16·L18) */
function mixedCalcQuestion(p) {
  const ans = fracAnswer(p);                          // 기약 가분수
  const raw = p.sign === '+' ? addRaw(p.A, p.B) : subRaw(p.A, p.B);
  const m = toMixed(ans);
  const shown = p.mixedInput ? mixedHTML : fracHTML;
  const cands = [fracC(ans, false, NEAR_MIXED)];      // 가분수 그대로 쓴 보기
  if (!eqExact(raw, ans)) cands.push(fracC(raw, false, NEAR_MIXED));
  cands.push(mixC(fromMixed(m.w + 1, m.n, m.d), false));
  if (m.w > 1) cands.push(mixC(fromMixed(m.w - 1, m.n, m.d), false));
  if (m.n + 1 < m.d && gcd(m.n + 1, m.d) === 1) cands.push(mixC(fromMixed(m.w, m.n + 1, m.d), false));
  if (m.n > 1 && gcd(m.n - 1, m.d) === 1) cands.push(mixC(fromMixed(m.w, m.n - 1, m.d), false));
  return {
    display: eqQ(`${shown(p.A)}<span class="q-op">${p.sign}</span>${shown(p.B)}`),
    choices: finalize(mixC(ans, true), cands,
      () => mixC(fromMixed(randInt(1, 6), coprimeNumer(m.d), m.d), false))
  };
}

/* ── 분수 × 자연수 4지선다 (L24 · L27) ──
 * 오답은 정답과 값이 가까운 것들로 고른다 (분자 ±1 · 정수부 ±1 · 분모 ±1 · 자연수 부분에만 곱함 …).
 * 값이 같지만 형태가 틀린 보기(가분수 그대로 · 약분 안 함)는 near 안내와 함께 섞는다.
 */

/** 정답 근처 값의 후보를 만들어 가까운 순으로 고른다 — 값 순으로 정렬한 뒤 앞쪽 몇 개에서 무작위로 */
function nearChoices(ans, pool, count) {
  const v = f => f.n / f.d;
  const seen = new Set(['m' + mixedText(ans)]);
  const list = [];
  pool.forEach(f => {
    if (!f || f.n < 1 || f.d < 2) return;
    const r = reduce(f);
    if (isWhole(r) || eqValue(r, ans)) return;
    const key = 'm' + mixedText(r);
    if (seen.has(key)) return;
    seen.add(key); list.push(r);
  });
  const dist = f => Math.abs(v(f) - v(ans));
  list.sort((a, b) => dist(a) - dist(b));
  const close = list.filter(f => dist(f) <= 1);                     // 정답과 1 이내인 것만 섞어 고른다
  const chosen = close.length >= count ? shuffle(close.slice(0, count + 2)).slice(0, count) : list.slice(0, count);
  return chosen.map(f => mixC(f, false));
}

/** 분수 × 자연수 문제 표기 — natFirst 이면 자연수 × 분수 */
const mulNatQ = (fracPart, k, natFirst) => natFirst
  ? `<span class="qc-num">${k}</span><span class="q-op">×</span>${fracPart}`
  : `${fracPart}<span class="q-op">×</span><span class="qc-num">${k}</span>`;

/** 진분수 × 자연수 (L24 · L29) */
function fracMulNatQuestion(p) {
  const ans = fracAnswer(p);                          // 기약 (진분수 또는 가분수)
  const raw = F(p.A.n * p.k, p.A.d), k = p.k;
  const m = toMixed(ans);
  const pool = [
    F(ans.n + 1, ans.d), F(ans.n - 1, ans.d),                       // 분자 ±1 (같은 분모)
    F(ans.n, ans.d + 1), ans.d > 2 ? F(ans.n, ans.d - 1) : null,    // 분모 ±1
    m.w >= 1 ? fromMixed(m.w + 1, m.n, m.d) : null,                 // 정수부 ±1
    m.w >= 2 ? fromMixed(m.w - 1, m.n, m.d) : null,
    F(p.A.n + k, p.A.d),                                            // 자연수를 분자에 더함
    F(p.A.n * k, p.A.d + k),                                        // 분모에도 더해 버림
    F(p.A.n, p.A.d * k),                                            // 자연수를 분모에 곱해 버림
    m.w >= 1 ? fromMixed(m.w, 1, m.d + 1) : F(1, ans.d + 1),        // 분모 하나 큰 이웃값
    m.w >= 1 ? fromMixed(m.w, m.d, m.d + 1) : F(ans.d, ans.d + 1)
  ];
  const near = nearChoices(ans, pool, 3);
  const form = [];                                                  // 값은 같지만 형태가 틀린 보기
  if (isImproper(ans)) form.push(fracC(ans, false, NEAR_MIXED));
  if (!eqExact(raw, ans)) form.push(fracC(raw, false, isImproper(raw) ? NEAR_MIXED : NEAR_REDUCE));
  // 형태 오답은 3개 중 최대 1개만 (나머지는 값이 가까운 보기)
  const cands = (form.length && Math.random() < 0.5) ? [pick(form)].concat(near) : near.concat(form);
  return {
    display: eqQ(mulNatQ(fracHTML(p.A), k, p.natFirst)),
    choices: finalize(mixC(ans, true), cands,
      () => { const f = F(coprimeNumer(ans.d + 1) + (m.w || 0) * (ans.d + 1), ans.d + 1); return eqValue(f, ans) ? null : mixC(f, false); })
  };
}

/** 대분수 × 자연수 (L27 · L32) */
function mixedMulNatQuestion(p) {
  const ans = fracAnswer(p);                          // 기약 가분수
  const raw = mulRaw(p.A, p.B);                       // 약분 전 (가분수 분자 × 자연수)
  const m = toMixed(ans), am = toMixed(p.A), k = p.k;
  const pool = [
    fromMixed(m.w, m.n + 1, m.d), fromMixed(m.w, m.n - 1, m.d),     // 분자 ±1
    fromMixed(m.w + 1, m.n, m.d), m.w > 1 ? fromMixed(m.w - 1, m.n, m.d) : null,   // 정수부 ±1
    fromMixed(m.w, m.n, m.d + 1), m.d > 2 && m.n < m.d - 1 ? fromMixed(m.w, m.n, m.d - 1) : null,  // 분모 ±1
    fromMixed(am.w * k, am.n, am.d),                                // 자연수 부분에만 곱함
    fromMixed(am.w * k, am.n + k, am.d),                            // 분수 부분에 곱 대신 더함
    fromMixed(m.w, 1, m.d + 1), fromMixed(m.w, m.d, m.d + 1)        // 분모 하나 큰 이웃값
  ];
  const near = nearChoices(ans, pool, 3);
  const form = [fracC(ans, false, NEAR_MIXED)];
  if (!eqExact(raw, ans)) form.push(fracC(raw, false, NEAR_MIXED));
  const cands = Math.random() < 0.5 ? [pick(form)].concat(near) : near.concat(form);
  return {
    display: eqQ(mulNatQ(mixedHTML(p.A), k, p.natFirst)),
    choices: finalize(mixC(ans, true), cands,
      () => { const f = fromMixed(m.w, coprimeNumer(m.d + 1), m.d + 1); return eqValue(f, ans) ? null : mixC(f, false); })
  };
}

/** 진분수 × 진분수 (L34) — 답은 늘 1보다 작은 기약분수
 *  오답: 약분 안 한 답 · 분자·분모를 더해 버림 · 분모는 그대로 둠 · 엇갈려 곱함 · 분자/분모 ±1 */
function fracMulFracQuestion(p) {
  const { A, B } = p;
  const ans = fracAnswer(p);
  const raw = mulRaw(A, B);
  const form = !eqExact(raw, ans) ? [fracC(raw, false, NEAR_REDUCE)] : [];
  const wrong = [
    F(A.n + B.n, A.d + B.d),                 // 분자끼리·분모끼리 더함
    F(A.n * B.n, A.d),                       // 분모는 그대로 둠 (앞 분수 분모)
    F(A.n * B.n, B.d),                       // 〃 (뒤 분수 분모)
    F(A.n * B.d, A.d * B.n),                 // 엇갈려 곱함 (나눗셈과 헷갈림)
    F(ans.n + 1, ans.d), F(ans.n - 1, ans.d), F(ans.n, ans.d + 1), F(ans.n, ans.d - 1)
  ].filter(f => f.n >= 1 && f.d >= 2 && f.n < f.d)
   .map(reduce)
   .filter(f => !eqValue(f, ans));
  const cands = form.concat(shuffle(wrong).map(f => fracC(f, false)));
  return {
    display: eqQ(`${fracHTML(A)}<span class="q-op">×</span>${fracHTML(B)}`),
    choices: finalize(fracC(ans, true), cands,
      () => { const dd = ans.d + randInt(1, 6); const f = F(coprimeNumer(dd), dd); return eqValue(f, ans) ? null : fracC(f, false); })
  };
}

/** 대분수 × 대분수 (L36)
 *  가장 흔한 실수 '자연수끼리, 분수끼리 따로 곱하기'를 늘 보기로 넣고, 나머지는 값이 가까운 보기 */
function mixedMulMixedQuestion(p) {
  const ans = fracAnswer(p);                          // 기약 가분수
  const raw = mulRaw(p.A, p.B);
  const m = toMixed(ans), a = toMixed(p.A), b = toMixed(p.B);
  const cands = [];
  const split = add(F(a.w * b.w, 1), F(a.n * b.n, a.d * b.d));     // 자연수끼리 · 분수끼리 곱함
  if (!eqValue(split, ans) && !isWhole(split)) cands.push(mixC(split, false));
  const pool = [
    fromMixed(m.w, m.n + 1, m.d), fromMixed(m.w, m.n - 1, m.d),     // 분자 ±1
    fromMixed(m.w + 1, m.n, m.d), m.w > 1 ? fromMixed(m.w - 1, m.n, m.d) : null,   // 정수부 ±1
    fromMixed(m.w, m.n, m.d + 1), m.d > 2 && m.n < m.d - 1 ? fromMixed(m.w, m.n, m.d - 1) : null,  // 분모 ±1
    add(F(a.w * b.w, 1), F(a.n * b.n + 1, a.d * b.d))               // 따로 곱한 값의 이웃
  ];
  const near = nearChoices(ans, pool, 2);
  const form = [fracC(ans, false, NEAR_MIXED)];
  if (!eqExact(raw, ans)) form.push(fracC(raw, false, NEAR_MIXED));
  const rest = Math.random() < 0.5 ? [pick(form)].concat(near) : near.concat(form);
  return {
    display: eqQ(`${mixedHTML(p.A)}<span class="q-op">×</span>${mixedHTML(p.B)}`),
    choices: finalize(mixC(ans, true), cands.concat(rest),
      () => { const f = fromMixed(m.w, coprimeNumer(m.d + 1), m.d + 1); return eqValue(f, ans) ? null : mixC(f, false); })
  };
}

/* ═══════════ L9 최소공배수 · L9-2 최소공배수 통분 연습 · L10 통분 ═══════════ */

function genLcm() {
  let a, b;
  do { a = randInt(2, 12); b = randInt(2, 12); } while (a === b || (Math.random() < 0.5 && gcd(a, b) === 1));
  const L = lcm(a, b);
  const cands = [a * b !== L ? a * b : null, gcd(a, b) !== L ? gcd(a, b) : null, a + b !== L ? a + b : null,
                 L * 2, L / 2 === Math.floor(L / 2) && L / 2 > 1 ? L / 2 : null]
    .filter(v => v && v !== L).map(v => intC(v, false));
  return {
    display: eqQ(`<span class="qc-num">${a}</span><span class="q-mid">${window.Frac.josa(a,'과','와')}</span><span class="qc-num">${b}</span><span class="q-mid">의 최소공배수</span>`),
    choices: finalize(intC(L, true), cands, () => { const v = L + pick([-2,-1,1,2,3]) * randInt(1,3); return v > 1 && v !== L ? intC(v, false) : null; })
  };
}

const pairC = (f1, f2, correct, near) =>
  C(`${fracHTML(f1)}<span class="pair-sep">${window.Frac.fracJosa(f1,'과','와')}</span>${fracHTML(f2)}`,
    'p' + fracText(f1) + '|' + fracText(f2), correct, near);

/** 통분 결과 보기 4개 (정답: 최소공배수로 통분한 한 쌍) — L10 4지선다와 L9-2 마지막 단계가 함께 쓴다 */
function commonDenomChoices(a, b, c, d) {
  const L = lcm(b, d), x = a * (L / b), y = c * (L / d);
  const cands = [
    pairC(F(a, L), F(c, L), false),                                  // 분자를 안 바꿈
    pairC(F(y, L), F(x, L), false),                                  // 분자 뒤바뀜
    b * d !== L ? pairC(F(a * d, b * d), F(c * b, b * d), false,
      '통분은 맞아요! 하지만 <b>최소공배수</b>로 통분한 것을 골라야 해요') : null,
    pairC(F(x, L), F(c, L), false)                                   // 한쪽만 바꿈
  ].filter(Boolean);
  return finalize(pairC(F(x, L), F(y, L), true), cands,
    () => pairC(F(x + randInt(1, 3), L), F(y, L), false));
}

function genCommonDenom() {
  const [b, d] = pickTwoDenoms(48);
  const a = coprimeNumer(b), c = coprimeNumer(d);
  return {
    display: `<div class="pic-cap mb-2">두 분수를 <b>최소공배수</b>로 통분하면?</div>` +
             `${fracHTML(F(a, b))}<span class="pair-sep">${window.Frac.fracJosa(F(a,b),'과','와')}</span>${fracHTML(F(c, d))}`,
    choices: commonDenomChoices(a, b, c, d)
  };
}

/** 통분 과정 연습 (L9-2) — 분모가 서로소가 아닌 짝을 자주 내서 '최소공배수 ≠ 분모의 곱'을 느끼게 한다 */
function genCommonSteps() {
  let b, d;
  do { [b, d] = pickTwoDenoms(48); } while (gcd(b, d) === 1 && Math.random() < 0.7);
  const a = coprimeNumer(b), c = coprimeNumer(d);
  return { op:'common-steps', A:F(a, b), B:F(c, d), sign:'+' };
}

/* ═══════════ L19~L22 소수 계산 ═══════════ */

/** p자리 소수 (끝자리 0 아님) */
function randDec(p, maxWhole) {
  let v;
  do { v = randInt(1, (maxWhole || 9) * Math.pow(10, p) - 1); } while (v % 10 === 0);
  return D(v, p);
}

function decQuestion(isAdd, mixedPlaces) {
  let A, B, res;
  for (let t = 0; t < 200; t++) {
    if (mixedPlaces) {
      const pa = pick([1, 2]), pb = pa === 1 ? 2 : pick([1, 2]);
      if (pa === pb) continue;
      A = randDec(pa, 9); B = randDec(pb, 9);
    } else {
      const p = pick([1, 2]);
      A = randDec(p, 9); B = randDec(p, 9);
    }
    res = isAdd ? addD(A, B) : subD(A, B);
    if (res.v <= 0) continue;
    if (normD(res).p === 0) continue;                 // 답이 정수가 되면 다시
    break;
  }
  const ans = textD(res);
  const p = Math.max(A.p, B.p);
  const mis = isAdd ? A.v + B.v : Math.abs(A.v - B.v);              // 자리 안 맞추고 계산한 실수
  const cands = [
    textD(D(mis, p)), textD(D(mis, Math.min(3, p + 1))),
    textD(normD(D(res.v, Math.min(3, res.p + 1)))), textD(normD(D(res.v * 10, res.p))),
    textD(addD(res, D(1, p))), textD(subD(res, D(1, p)))
  ].filter(t => t !== ans && !/^-/.test(t)).map(t => decC(t, false));
  return {
    display: eqQ(`<span class="qc-num">${textD(A)}</span><span class="q-op">${isAdd ? '+' : '−'}</span><span class="qc-num">${textD(B)}</span>`),
    choices: finalize(decC(ans, true), cands,
      () => { const t = textD(addD(res, D(randInt(-20, 20) || 3, 2))); return t !== ans && !/^-/.test(t) ? decC(t, false) : null; })
  };
}

/* ═══════════ 레벨 → 생성기 매핑 ═══════════ */

const CHOICE_GENS = {
  'pic-frac':    genPicFrac,
  'pic-dec':     genPicDec,
  'to-mixed':    genToMixed,
  'to-improper': genToImproper,
  'frac-to-dec': genFracToDec,
  'dec-to-frac': genDecToFrac,
  'same-add':    () => sameDenomCalcQuestion(genSameAdd()),
  'same-sub':    () => sameDenomCalcQuestion(genSameSub()),
  'lcm':         genLcm,
  'common-denom':genCommonDenom,
  'diff-add1':   () => mixedCalcQuestion(genDiffAdd1()),
  'diff-sub':    () => properCalcQuestion(genDiffSub()),
  'mixed-add':   () => mixedCalcQuestion(genMixedCalc(true)),
  'mixed-sub':   () => mixedCalcQuestion(genMixedCalc(false)),
  'dec-add':     () => decQuestion(true,  false),
  'dec-sub':     () => decQuestion(false, false),
  'dec-add-mix': () => decQuestion(true,  true),
  'dec-sub-mix': () => decQuestion(false, true),
  'frac-mul-nat':  () => fracMulNatQuestion(genFracMulNat()),
  'mixed-mul-nat': () => mixedMulNatQuestion(genMixedMulNat('mixed-mul-nat')),
  'nat-mul-frac':  () => fracMulNatQuestion(genFracMulNat(true)),
  'nat-mul-mixed': () => mixedMulNatQuestion(genMixedMulNat('mixed-mul-nat', true)),
  'frac-mul-frac': () => fracMulFracQuestion(genFracMulFrac()),
  'mixed-mul-mixed': () => mixedMulMixedQuestion(genMixedMulMixed()),
  'dec-mul':       decMulQuestion
};

function generateChoiceSet(level, count) {
  const cfg = window.Levels.LEVEL_CONFIGS[level];
  if (cfg.blueprint) return blueprintSet(cfg);
  const gen = CHOICE_GENS[cfg.type];
  const qs = [];
  for (let i = 0; i < count; i++) qs.push(gen());
  return qs;
}

/** 복습(R1·R2) 한 판 — blueprint 순서(단원 순서) 그대로. 문제마다 단원 이름(unit)을 붙인다.
 *  바로 앞 문제와 똑같은 문제가 나오면 다시 뽑는다(quiz.js 는 단원이 붙은 문제는 건너뛰지 않으므로 순서가 안 밀린다) */
/** 복습 힌트 — 유형마다 한두 문장(답은 알려 주지 않고 푸는 순서만). 생성기가 q.hint 를 주면 그것을 쓴다 */
const REVIEW_HINTS = {
  'lcm': '큰 수의 배수를 차례로 써 봐요. 작은 수로도 나누어떨어지는 첫 수가 최소공배수예요.',
  'common-denom': '두 분모의 최소공배수를 공통분모로 해요. 분모에 곱한 수만큼 분자에도 곱해요.',
  'diff-add1': '통분 → 분자끼리 더하기 → 약분. 1보다 크면 대분수로 바꿔요.',
  'diff-sub': '통분 → 분자끼리 빼기 → 기약분수로 약분해요.',
  'mixed-add': '자연수끼리, 분수끼리 더해요. 분수는 먼저 통분해요.',
  'mixed-sub': '분수끼리 뺄 수 없으면 자연수에서 1을 빌려 와요(받아내림).',
  'frac-mul-nat': '분자와 자연수를 곱해요. 분모는 그대로! 약분할 수 있으면 먼저 약분해요.',
  'nat-mul-frac': '자연수와 분자를 곱해요. 분모는 그대로! 약분할 수 있으면 먼저 약분해요.',
  'frac-mul-frac': '분자는 분자끼리, 분모는 분모끼리 곱해요. 곱하기 전에 약분하면 쉬워요.',
  'mixed-mul-mixed': '대분수를 가분수로 바꾼 다음, 분자끼리·분모끼리 곱해요.',
  'dec-mul': '자연수처럼 곱한 다음, 두 수의 소수점 아래 자리 수를 더한 만큼 소수점을 찍어요.'
};
function blueprintSet(cfg) {
  let last = '';
  return cfg.blueprint.map(slot => {
    const gen = CHOICE_GENS[slot.t];
    if (!gen) throw new Error(`복습 문제 유형을 모름: ${slot.t}`);
    let q;
    for (let k = 0; k < 6; k++) { q = gen(); if (q.display !== last) break; }
    last = q.display;
    return Object.assign(q, { unit: `${slot.u}단원 ${cfg.units[slot.u - 1]}` + (slot.topic ? ` · ${slot.topic}` : ''), topic: slot.topic || '', u: slot.u, t: slot.t, hint: q.hint || REVIEW_HINTS[slot.t] || '' });
  });
}

function generateStepProblem(level) {
  const cfg = window.Levels.LEVEL_CONFIGS[level];
  switch (cfg.op) {
    case 'common-steps': return genCommonSteps();
    case 'diff-add1': return genDiffAdd1();
    case 'diff-sub':  return genDiffSub();
    case 'mixed-add': return genMixedCalc(true);
    case 'mixed-sub': return genMixedCalc(false);
    case 'frac-mul-nat':           return genFracMulNat();
    case 'mixed-mul-nat-split':    return genMixedMulNat('mixed-mul-nat-split');
    case 'mixed-mul-nat-improper': return genMixedMulNat('mixed-mul-nat-improper');
    case 'nat-mul-frac':           return genFracMulNat(true);
    case 'nat-mul-mixed-split':    return genMixedMulNat('mixed-mul-nat-split', true);
    case 'nat-mul-mixed-improper': return genMixedMulNat('mixed-mul-nat-improper', true);
    case 'frac-mul-frac':          return genFracMulFrac();
    case 'mixed-mul-mixed':        return genMixedMulMixed();
    // 예전에는 모르는 유형이 조용히 뺄셈 문제로 바뀌었다. 레벨 설정이 틀린 것이므로 바로 드러나게 한다
    default: throw new Error(`과정 문제 유형을 모름: ${level} / ${cfg && cfg.op}`);
  }
}

/* ═══════════ 기초 연산 (숫자 직접 입력, js/numinput.js) ═══════════
 * 문제 = { display: HTML, fields: [{ label, ans, list? }] }
 *   ans  : 정답 숫자 (list 이면 숫자 배열 — 순서 상관없이 같은 수들을 다 쓰면 정답)
 *   label: 칸 이름 ('몫', '나머지' 등). 칸이 하나면 비워 둔다
 */
const opHTML = (a, op, b) => `<span>${a}</span><span class="q-op">${op}</span><span>${b}</span><span class="q-op">=</span>`;
const one = (display, ans) => ({ display, fields: [{ label: '', ans }] });
const divQR = (a, b) => ({ display: opHTML(a, '÷', b),
  fields: [{ label: '몫', ans: Math.floor(a / b) }, { label: '나머지', ans: a % b }] });

/** 세로셈으로 보여 줄 문제 — vert 가 있으면 numinput.js 가 세로로 쓰고, 답을 자릿수 칸에 일의 자리부터 채우게 한다 */
const vertOne = (a, op, b, ans) => { const p = one(opHTML(a, op, b), ans); p.fields[0].vert = { a, op, b }; return p; };

/** 받아내림이 한 번 이상 있는 세 자리 − 세 자리 (답은 양수) */
function genSub3() {
  for (;;) {
    const a = randInt(200, 999), b = randInt(100, a - 1);
    const borrowOnes = (a % 10) < (b % 10);
    const borrowTens = (Math.floor(a / 10) % 10) - (borrowOnes ? 1 : 0) < (Math.floor(b / 10) % 10);
    if ((borrowOnes || borrowTens) && a - b >= 10) { const p = vertOne(a, '−', b, a - b); p.fields[0].vert.rtl = true; return p; }   // B1만 일의 자리부터
  }
}
function genMul1() {   // (두·세 자리) × (한 자리)
  const a = Math.random() < 0.5 ? randInt(12, 99) : randInt(102, 999), b = randInt(2, 9);
  return vertOne(a, '×', b, a * b);
}
function nonRound(lo, hi) { for (;;) { const n = randInt(lo, hi); if (n % 10) return n; } }
function genMul22() { const a = nonRound(12, 99), b = nonRound(12, 99); return vertOne(a, '×', b, a * b); }
function genMul32() { const a = nonRound(102, 999), b = nonRound(12, 99); return vertOne(a, '×', b, a * b); }
function genDiv99() {   // 몫은 늘 한 자리(2~9) — auto: 숫자 하나를 누르면 바로 채점(numinput.js)
  const b = randInt(2, 9), q = randInt(2, 9), p = one(opHTML(b * q, '÷', b), q);
  p.fields[0].auto = true;
  return p;
}
function genDiv21() {   // 두 자리 ÷ 한 자리, 몫이 두 자리일 때가 많게
  for (;;) { const b = randInt(2, 9), a = randInt(10, 99); if (Math.floor(a / b) >= 3) return divQR(a, b); }
}
function genDiv31() { const b = randInt(2, 9), a = randInt(100, 999); return divQR(a, b); }
function genDivX2() {   // ÷ 두 자리 — 예: 458 ÷ 17 = 26 … 16
  for (;;) {
    const b = randInt(11, 49), q = randInt(2, 39), r = randInt(0, b - 1), a = b * q + r;
    if (a >= 50 && a <= 999) return divQR(a, b);
  }
}
function divisorsOf(n) { const d = []; for (let i = 1; i <= n; i++) if (n % i === 0) d.push(i); return d; }
function genDivisors() {   // 약수가 4개 이상인 6~60
  for (;;) {
    const n = randInt(6, 60), d = divisorsOf(n);
    if (d.length >= 4) return { display: `<span>${n}의 약수를 모두 쓰세요</span>`, fields: [{ label: '', ans: d, list: true, grow: true }] };   // grow: 개수를 미리 보여 주지 않고 쓰는 만큼 칸이 늘어남
  }
}
function genMultiples() {
  const kind = pick(['mult', 'common', 'lcm']);
  if (kind === 'mult') {
    const a = randInt(3, 15);
    return { display: `<span>${a}의 배수를 작은 수부터 4개 쓰세요</span>`, fields: [{ label: '', ans: [a, 2 * a, 3 * a, 4 * a], list: true }] };
  }
  let a, b;
  do { a = randInt(2, 12); b = randInt(2, 12); } while (a === b || a % b === 0 || b % a === 0);
  const m = lcm(a, b);
  if (kind === 'common') return { display: `<span>${a}${window.Frac.josa(a, '과', '와')} ${b}의 공배수를 작은 수부터 3개 쓰세요</span>`, fields: [{ label: '', ans: [m, 2 * m, 3 * m], list: true }] };
  return { display: `<span>${a}${window.Frac.josa(a, '과', '와')} ${b}의 최소공배수는?</span>`, fields: [{ label: '', ans: m }] };
}
/* ═══════════ 소수의 곱셈 D1~D6 ═══════════
 * 소수를 { v: 정수값, p: 소수점 아래 자릿수 } 로 다룬다(decimal.js) — 부동소수점 오차 없음.
 * 숫자 입력 문제 = { display, fields: [{ label:'', ans: 숫자, dec: true, raw, places }] }
 *   ans    : 정답(끝자리 0을 지운 값). 학생이 6.0 · 1.20 처럼 써도 값이 같으면 정답(선생님 결정 2026-11-18)
 *   raw/places : 자연수처럼 곱한 값 · 소수점 아래 자릿수 — 도움 칸 정답(켜면 채점, numinput.js)
 */
/** 끝자리가 0이 아닌 p자리 소수, 정수 부분은 0 ~ maxWhole */
function decP(p, maxWhole, minV) {
  for (;;) { const v = randInt(minV || 1, (maxWhole + 1) * Math.pow(10, p) - 1); if (v % 10) return D(v, p); }
}
const mulD = (a, b) => D(a.v * b.v, a.p + b.p);
const decField = (A, B, aFirst) => {
  const r = mulD(A, B), x = aFirst ? A : B, y = aFirst ? B : A;
  return { display: opHTML(textD(x), '×', textD(y)),
    fields: [{ label: '', ans: Number(textD(r)), dec: true, raw: r.v, places: r.p }], A: x, B: y, r };
};
/** D1·D2 — (소수) × (자연수). 소수 한 자리가 대부분, 두 자리도 섞는다. 답이 자연수가 되면 다시 */
function genDecNat(natFirst) {
  for (;;) {
    const p = Math.random() < 0.75 ? 1 : 2;
    const A = decP(p, p === 1 ? 9 : 5);
    const n = (p === 1 && Math.random() < 0.2) ? randInt(11, 25) : randInt(2, 9);
    const q = decField(A, D(n, 0), !natFirst);
    if (normD(q.r).p > 0) return q;
  }
}
/** D3 — (소수 한 자리) × (소수 한 자리). 약 10%는 0.2 × 0.3 = 0.06 처럼 소수점 뒤에 0을 채우는 답 */
function genDec11() {
  if (Math.random() < 0.1) {
    for (;;) { const a = randInt(2, 9), b = randInt(1, 4); if (a * b < 10) return decField(D(a, 1), D(b, 1), Math.random() < 0.5); }
  }
  for (;;) {
    const A = Math.random() < 0.3 ? decP(1, 0) : decP(1, 9, 11);
    const B = Math.random() < 0.3 ? decP(1, 0) : decP(1, 5, 11);
    const q = decField(A, B, Math.random() < 0.5);
    if (normD(q.r).p > 0) return q;
  }
}
/** D4 — (소수 두 자리) × (소수 한 자리). 예: 1.25 × 0.4, 0.36 × 2.5 */
function genDec21() {
  for (;;) {
    const A = decP(2, 5, 11), B = decP(1, 4, 2);
    const q = decField(A, B, Math.random() < 0.6);
    if (normD(q.r).p > 0) return q;
  }
}
/** D5 — × 10 · 100 · 1000 / × 0.1 · 0.01 · 0.001. 답은 소수점 아래 세 자리까지 */
function genDecShift() {
  for (;;) {
    let A, M;
    if (Math.random() < 0.5) {
      A = decP(randInt(1, 3), 99); M = D(pick([10, 100, 1000]), 0);
    } else {
      A = Math.random() < 0.5 ? D(nonRound(2, 999), 0) : decP(1, 99);
      M = D(1, pick([1, 2, 3]));
    }
    const r = mulD(A, M);
    if (normD(r).p > 3) continue;
    return decField(A, M, Math.random() < 0.7);
  }
}
/** D6 — 4지선다. D1~D4 문제 중 하나 + 소수점 위치를 잘못 찍은 보기 */
function decMulQuestion() {
  const g = pick([() => genDecNat(false), () => genDecNat(true), genDec11, genDec11, genDec21]);
  const q = g(), raw = q.r.v, P = q.r.p, ans = textD(q.r);
  const wrong = [P - 1, P + 1, Math.max(q.A.p, q.B.p), P - 2, P + 2]   // 자릿수 하나 덜/더 · 덧셈처럼 자리 맞춤 · 두 자리 차이
    .filter(k => k >= 0 && k <= 5).map(k => textD(D(raw, k)));
  const cands = [...new Set(wrong)].filter(t => t !== ans).map(t => decC(t, false));
  return {
    display: eqQ(`<span class="qc-num">${textD(q.A)}</span><span class="q-op">×</span><span class="qc-num">${textD(q.B)}</span>`),
    choices: finalize(decC(ans, true), cands,
      () => { const t = textD(D(raw + (randInt(1, 9) * pick([1, -1])) * Math.pow(10, randInt(0, 1)), P)); return t !== ans && !/^-/.test(t) ? decC(t, false) : null; })
  };
}

/* ═══════════ 도형의 넓이 A1~A6 ═══════════
 * 문제 = { display: 그림(SVG) + 물음, fields: [{ label:'', ans: 넓이, unit:'cm²' }], shape, dims }
 * 답은 늘 자연수(÷2 가 있는 도형은 나누어떨어지게). 25%는 m 단위.
 * 함정 숫자(옆변)는 shapes.js 가 그린 모양에서 잰 길이 — 늘 높이보다 길다.
 */
const AREA_NAMES = { rect: '직사각형', square: '정사각형', para: '평행사변형', tri: '삼각형', rhom: '마름모', trap: '사다리꼴' };
function areaQ(shape, u, svg, ans, dims, named) {
  const ask = named ? `${AREA_NAMES[shape]}의 넓이는 몇 ${u}²인가요?` : `도형의 넓이는 몇 ${u}²인가요?`;
  return { display: `<div class="shape-wrap">${svg}</div><div class="shape-ask">${ask}</div><div class="shape-note">그림은 실제 크기와 달라요</div>`,
    fields: [{ label: '', ans, unit: `${u}²` }], shape, dims };
}
const evenProduct = (lo1, hi1, lo2, hi2) => { for (;;) { const a = randInt(lo1, hi1), b = randInt(lo2, hi2); if ((a * b) % 2 === 0) return [a, b]; } };
const unitPick = () => (Math.random() < 0.25 ? 'm' : 'cm');
const SHAPE_GENS = {
  rect(named) {
    const u = unitPick();
    if (Math.random() < 0.3) { const s = randInt(3, 15); return areaQ('square', u, window.Shapes.rect(s, s, u, true).svg, s * s, { s }, named); }
    let w, h; do { w = randInt(3, 15); h = randInt(2, 12); } while (w === h);
    return areaQ('rect', u, window.Shapes.rect(w, h, u, false).svg, w * h, { w, h }, named);
  },
  para(named) {
    const u = unitPick(), b = randInt(4, 15), h = randInt(3, 12), g = window.Shapes.parallelogram(b, h, u);
    return areaQ('para', u, g.svg, b * h, { b, h, side: g.side }, named);
  },
  tri(named) {
    const u = unitPick(), [b, h] = evenProduct(4, 16, 3, 14);
    const r = Math.random(), apex = r < 0.2 ? -Math.round(b * 0.3) : r < 0.35 ? Math.round(b * 1.3) : Math.round(b * (0.2 + Math.random() * 0.6));
    const g = window.Shapes.triangle(b, h, apex, u);
    return areaQ('tri', u, g.svg, b * h / 2, { b, h, side: g.side, apex }, named);
  },
  rhom(named) {
    const u = unitPick(); let d1, d2; do { [d1, d2] = evenProduct(4, 16, 4, 16); } while (d1 === d2);
    return areaQ('rhom', u, window.Shapes.rhombus(d1, d2, u).svg, d1 * d2 / 2, { d1, d2 }, named);
  },
  trap(named) {
    const u = unitPick();
    for (;;) {
      const a = randInt(2, 12), b = randInt(a + 2, 18), h = randInt(2, 12);
      if (((a + b) * h) % 2) continue;
      const g = window.Shapes.trapezoid(a, b, h, u);
      return areaQ('trap', u, g.svg, (a + b) * h / 2, { a, b, h, side: g.side }, named);
    }
  }
};

const NUM_GENS = {
  'b-sub3': genSub3, 'b-mul-1': genMul1, 'b-mul-22': genMul22, 'b-mul-32': genMul32,
  'b-div-99': genDiv99, 'b-div-21': genDiv21, 'b-div-31': genDiv31, 'b-div-x2': genDivX2,
  'b-divisors': genDivisors, 'b-multiples': genMultiples,
  'd-mul-dn': () => genDecNat(false), 'd-mul-nd': () => genDecNat(true), 'd-mul-11': genDec11,
  'd-mul-21': genDec21, 'd-mul-shift': genDecShift,
  'a-rect': () => SHAPE_GENS.rect(true), 'a-para': () => SHAPE_GENS.para(true), 'a-tri': () => SHAPE_GENS.tri(true),
  'a-rhom': () => SHAPE_GENS.rhom(true), 'a-trap': () => SHAPE_GENS.trap(true),
  'a-mix':  () => SHAPE_GENS[pick(['rect', 'para', 'tri', 'rhom', 'trap'])](false)   // 섞어서 — 도형 이름을 알려 주지 않는다
};

function generateNumProblem(level) {
  const cfg = window.Levels.LEVEL_CONFIGS[level];
  const gen = cfg && NUM_GENS[cfg.type];
  if (!gen) throw new Error(`기초 문제 유형을 모름: ${level} / ${cfg && cfg.type}`);
  return gen();
}

window.Gen = { generateStepProblem, generateChoiceSet, generateNumProblem, fracAnswer, divisorsOf,
  // 복습 생성기(js/review-gen.js)가 보기 만들기 도구를 같이 쓰고, 새 유형을 CHOICE_GENS 에 더한다
  CHOICE_GENS, _h: { C, finalize, fracC, mixC, intC, decC, eqQ, SHAPE_GENS, AREA_NAMES, coprimeNumer, NEAR_REDUCE } };
})();
