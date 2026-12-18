/* review-gen2.js — 5학년 복습 R2(2학기 종합) 4지선다 유형 (선생님 결정 2026-12-18 · 안 A: 모두 4지선다)
 * 2학기 단원(2022 개정): 수의 범위와 어림하기 · 분수의 곱셈 · 합동과 대칭 · 소수의 곱셈 · 직육면체 · 평균과 가능성.
 * 분수의 곱셈 · 소수의 곱셈 계산은 c · d 레벨 생성기를 그대로 쓴다(generator.js). 여기는 새 유형만.
 * 그림(합동 삼각형 · 대칭 도형 · 직육면체 겨냥도)은 이 파일에서 SVG 로 그린다.
 * 오답 보기는 자주 하는 실수로 만든다(경계 수 포함/제외, 올림·버림 바꿔 씀, 대응변 잘못 짝짓기,
 * 보이는 모서리와 헷갈림, 합계를 평균으로 …). 문장은 짧게.
 */
(() => {
const { randInt, pick, shuffle, josa } = window.Frac;
const { C, finalize, intC } = window.Gen._h;
const G = window.Gen.CHOICE_GENS;

const cap = s => `<div class="pic-cap">${s}</div>`;
const ints = (vals, ans) => vals.filter(v => Number.isInteger(v) && v >= 0 && v !== ans).map(v => intC(v, false));
const comma = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const commaC = (n, correct) => C(`<span class="qc-num">${comma(n)}</span>`, 'i' + n, correct);
const unitC = (v, u, correct) => C(`<span class="qc-num">${v}</span> ${u}`, 'i' + v, correct);
const wordC = (w, correct) => C(`<span class="qc-word">${w}</span>`, 'w' + w, correct);
const svgWrap = (w, h, body) => `<div class="shape-wrap"><svg class="shape-svg rv-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg></div>`;
const NOTE = '<div class="shape-note">그림은 실제 크기와 달라요</div>';

/* ═══ 1단원 수의 범위와 어림하기 ═══ */
/** 범위에 드는 수 — 'a 이상 b 미만' 처럼 두 끝. 경계 수가 들어가는지가 핵심 */
function genRange() {
  const a = randInt(15, 60), b = a + randInt(4, 9);
  const lo = pick(['이상', '초과']), hi = pick(['이하', '미만']);
  const inside = v => (lo === '이상' ? v >= a : v > a) && (hi === '이하' ? v <= b : v < b);
  // 정답: 들어가는 경계 수가 있으면 그것을(헷갈리는 수), 없으면 가운데 수
  const inBound = [a, b].filter(inside);
  const ans = inBound.length && Math.random() < 0.7 ? pick(inBound) : randInt(a + 1, b - 1);
  const outs = [a, b].filter(v => !inside(v));                          // 빠지는 경계 수 = 가장 좋은 함정
  const more = shuffle([a - 1, b + 1, a - 2, b + 2]);
  const wrong = [...outs, ...more].filter(v => !inside(v)).slice(0, 3);
  return {
    hint: '이상·이하는 그 수가 <b>들어가고</b>, 초과·미만은 그 수가 <b>안 들어가요</b>.',
    display: cap(`<b>${a} ${lo}</b> <b>${b} ${hi}</b>인 수는?`),
    choices: finalize(intC(ans, true), ints(wrong, ans), () => null)
  };
}
const PLACE = { 10: '십', 100: '백', 1000: '천' };
const roundBy = (n, p, mode) => mode === '올림' ? Math.ceil(n / p) * p : mode === '버림' ? Math.floor(n / p) * p : Math.round(n / p) * p;
/** 올림 · 버림 · 반올림 — 오답 = 다른 방법으로 어림한 값 · 한 자리 아래/위까지 어림한 값 */
function genRound() {
  for (;;) {
    const p = pick([10, 100, 100, 1000]);
    const n = randInt(1000, 9999);
    if (n % p === 0) continue;
    const mode = pick(['올림', '버림', '반올림']);
    const ans = roundBy(n, p, mode);
    const other = ['올림', '버림', '반올림'].filter(m => m !== mode).map(m => roundBy(n, p, m));
    const place = [p / 10, p * 10].filter(q => q >= 10 && q <= 1000).map(q => roundBy(n, q, mode));
    const wrong = [...other, ...place].filter(v => v !== ans && v > 0 && v !== n);
    if (new Set(wrong).size < 2) continue;
    return {
      hint: mode === '반올림' ? `${PLACE[p]}의 자리 <b>바로 아래 자리</b> 숫자를 봐요. 0~4면 버리고, 5~9면 올려요.`
        : mode === '올림' ? `${PLACE[p]}의 자리 아래를 보고, 0이 아닌 수가 있으면 ${PLACE[p]}의 자리에 1을 더하고 아래는 모두 0으로 해요.`
        : `${PLACE[p]}의 자리 아래 수를 모두 0으로 바꿔요.`,
      display: cap(`<b>${comma(n)}</b>${josa(n, '을', '를')} <b>${mode}</b>하여 <b>${PLACE[p]}의 자리까지</b> 나타내면?`),
      choices: finalize(commaC(ans, true), wrong.map(v => commaC(v, false)),
        () => { const v = ans + pick([-1, 1]) * randInt(1, 3) * p; return v > 0 && v !== ans ? commaC(v, false) : null; })
    };
  }
}

/* ═══ 3단원 합동과 대칭 ═══ */
const fmtP = p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
const poly = (pts, extra) => `<polygon points="${pts.map(fmtP).join(' ')}" ${extra || 'fill="#fef3c7" stroke="#92400e" stroke-width="2.5" stroke-linejoin="round"'}/>`;
const txt = (p, s, extra) => `<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" text-anchor="middle" dominant-baseline="central" ${extra || 'font-size="17" font-weight="800" fill="#1f2937"'}>${s}</text>`;
const centroid = pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const away = (p, c, d) => { const dx = p[0] - c[0], dy = p[1] - c[1], L = Math.hypot(dx, dy) || 1; return [p[0] + dx / L * d, p[1] + dy / L * d]; };
const angDeg = (p, q, r) => {   // q 에서의 각
  const a = [p[0] - q[0], p[1] - q[1]], b = [r[0] - q[0], r[1] - q[1]];
  return Math.acos((a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b))) * 180 / Math.PI;
};
/** 세 변 a(ㄱㄴ) · b(ㄴㄷ) · c(ㄷㄱ)로 삼각형 꼭짓점 [ㄱ, ㄴ, ㄷ] — 모든 각이 28° 이상인 것만 */
function triFromSides(a, b, c) {
  const x = (a * a + b * b - c * c) / (2 * b), y2 = a * a - x * x;
  if (y2 <= 0) return null;
  const P = [[x, -Math.sqrt(y2)], [0, 0], [b, 0]];
  const angs = [angDeg(P[2], P[0], P[1]), angDeg(P[0], P[1], P[2]), angDeg(P[1], P[2], P[0])];
  return Math.min(...angs) < 28 ? null : { P, angs };
}
/** 점들을 box(w×h) 안에 맞춰 옮김 */
function fit(pts, x0, y0, w, h) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys), sw = Math.max(...xs) - minX, sh = Math.max(...ys) - minY;
  const k = Math.min(w / sw, h / sh), ox = x0 + (w - sw * k) / 2, oy = y0 + (h - sh * k) / 2;
  return pts.map(p => [ox + (p[0] - minX) * k, oy + (p[1] - minY) * k]);
}
/** 합동인 두 삼각형 — 대응변의 길이 또는 대응각의 크기 */
function genCongruent() {
  for (;;) {
    const a = randInt(4, 12), b = randInt(5, 13), c = randInt(4, 12);
    if (a === b || b === c || a === c) continue;
    const t = triFromSides(a, b, c);
    if (!t) continue;
    const L = fit(t.P, 30, 30, 140, 105);
    // 오른쪽 삼각형: 180° 돌리기 또는 뒤집기
    const flip = Math.random() < 0.5;
    const R0 = t.P.map(p => flip ? [-p[0], p[1]] : [-p[0], -p[1]]);
    const R = fit(R0, 230, 30, 140, 105);
    const cl = centroid(L), cr = centroid(R);
    const NL = ['ㄱ', 'ㄴ', 'ㄷ'], NR = ['ㄹ', 'ㅁ', 'ㅂ'];
    let body = poly(L) + poly(R);
    body += L.map((p, i) => txt(away(p, cl, 15), NL[i])).join('') + R.map((p, i) => txt(away(p, cr, 15), NR[i])).join('');
    const small = 'font-size="14" font-weight="800" fill="#b45309"';
    const askSide = Math.random() < 0.55;
    if (askSide) {
      const sides = [[0, 1, a], [1, 2, b], [2, 0, c]];                 // ㄱㄴ, ㄴㄷ, ㄷㄱ
      sides.forEach(([i, j, v]) => {   // 변의 바깥쪽(수직 방향)으로 띄워 선과 안 겹치게
        const m = [(L[i][0] + L[j][0]) / 2, (L[i][1] + L[j][1]) / 2], dx = L[j][0] - L[i][0], dy = L[j][1] - L[i][1], n = Math.hypot(dx, dy);
        let nx = -dy / n, ny = dx / n; if ((m[0] - cl[0]) * nx + (m[1] - cl[1]) * ny < 0) { nx = -nx; ny = -ny; }
        body += txt([m[0] + nx * (14 + 16 * Math.abs(nx)), m[1] + ny * 14], `${v}cm`, small);
      });
      const k = randInt(0, 2), [i, j, ans] = sides[k];
      const others = sides.filter((_, q) => q !== k).map(s => s[2]);
      return {
        hint: '두 삼각형을 겹쳐 봐요. ㄱ↔ㄹ, ㄴ↔ㅁ, ㄷ↔ㅂ 이 짝이에요. 대응변의 길이는 서로 같아요.',
        display: `<div class="pic-cap" style="font-size:1rem">두 삼각형은 <b>합동</b>이에요.</div>${svgWrap(400, 160, body)}
          <div class="shape-ask">변 <b>${NR[i]}${NR[j]}</b>은 몇 cm인가요?</div>${NOTE}`,
        choices: finalize(unitC(ans, 'cm', true), [...others, a + b + c].map(v => unitC(v, 'cm', false)),
          () => { const v = ans + pick([-1, 1]) * randInt(1, 3); return v > 0 && v !== ans ? unitC(v, 'cm', false) : null; })
      };
    }
    // 각: ㄱ · ㄴ 의 크기를 주고, 각 ㅁ(대응각 그대로) 또는 각 ㅂ(180 − 두 각)
    const A = Math.round(t.angs[0]), B = Math.round(t.angs[1]), Cc = 180 - A - B;
    if (A === B || B === Cc || A === Cc) continue;
    [[0, A], [1, B]].forEach(([i, v]) => { body += txt(away(L[i], cl, -26), `${v}°`, small); });
    const askLast = Math.random() < 0.5, ans = askLast ? Cc : B;
    return {
      hint: askLast ? '대응각의 크기는 같아요. 각 ㅂ의 짝은 각 ㄷ — 삼각형 세 각의 합은 180°예요.'
        : '두 삼각형을 겹쳐 봐요. 각 ㅁ의 짝(대응각)은 각 ㄴ이에요.',
      display: `<div class="pic-cap" style="font-size:1rem">두 삼각형은 <b>합동</b>이에요.</div>${svgWrap(400, 160, body)}
        <div class="shape-ask">각 <b>${askLast ? 'ㅂ' : 'ㅁ'}</b>은 몇 도인가요?</div>${NOTE}`,
      choices: finalize(unitC(ans, '°', true), [A, B, Cc, 180 - A, 180 - B].filter(v => v !== ans).map(v => unitC(v, '°', false)),
        () => { const v = ans + pick([-1, 1]) * randInt(5, 20); return v > 0 && v < 180 && v !== ans ? unitC(v, '°', false) : null; })
    };
  }
}

/* 대칭 도형 — 60×60 칸 안의 꼭짓점. line: 선대칭, point: 점대칭, axes: 대칭축 수 */
const regular = (n, r) => Array.from({ length: n }, (_, i) => { const t = -Math.PI / 2 + i * 2 * Math.PI / n; return [30 + r * Math.cos(t), 32 + r * Math.sin(t)]; });
const SHAPES = {
  eqTri:   { name: '정삼각형',     pts: regular(3, 28), line: true,  point: false, axes: 3 },
  square:  { name: '정사각형',     pts: [[8, 8], [52, 8], [52, 52], [8, 52]], line: true, point: true, axes: 4 },
  rect:    { name: '직사각형',     pts: [[3, 16], [57, 16], [57, 44], [3, 44]], line: true, point: true, axes: 2 },
  rhom:    { name: '마름모',       pts: [[30, 2], [52, 30], [30, 58], [8, 30]], line: true, point: true, axes: 2 },
  regPent: { name: '정오각형',     pts: regular(5, 28), line: true,  point: false, axes: 5 },
  regHex:  { name: '정육각형',     pts: regular(6, 28), line: true,  point: true,  axes: 6 },
  isoTri:  { name: '이등변삼각형', pts: [[30, 3], [50, 56], [10, 56]], line: true, point: false, axes: 1 },
  kite:    { pts: [[30, 3], [50, 20], [30, 58], [10, 20]], line: true, point: false },
  isoTrap: { pts: [[18, 12], [42, 12], [57, 48], [3, 48]], line: true, point: false },
  house:   { pts: [[30, 4], [55, 26], [55, 56], [5, 56], [5, 26]], line: true, point: false },
  scalene: { pts: [[12, 6], [57, 52], [3, 40]], line: false, point: false },
  para:    { pts: [[20, 12], [58, 12], [40, 48], [2, 48]], line: false, point: true },
  quad:    { pts: [[8, 12], [48, 4], [57, 52], [16, 42]], line: false, point: false },
  rTrap:   { pts: [[4, 10], [32, 10], [56, 50], [4, 50]], line: false, point: false },
  zig:     { pts: [[4, 6], [40, 6], [40, 24], [56, 24], [56, 54], [20, 54], [20, 36], [4, 36]], line: false, point: true }
};
const shapeSVG = (key, size) => `<svg class="rv-pick" viewBox="-2 -2 64 64" width="${size}" height="${size}">${poly(SHAPES[key].pts, 'fill="#e0f2fe" stroke="#0369a1" stroke-width="2.5" stroke-linejoin="round"')}</svg>`;
const shapeC = (key, correct) => C(shapeSVG(key, 64), 's' + key, correct);
/** 선대칭도형 고르기 · 대칭축 수 */
function genLineSym() {
  if (Math.random() < 0.5) {
    const yes = pick(Object.keys(SHAPES).filter(k => SHAPES[k].line));
    const no = shuffle(Object.keys(SHAPES).filter(k => !SHAPES[k].line)).slice(0, 3);
    return {
      hint: '한 직선을 따라 접었을 때 완전히 겹치는 도형이 선대칭도형이에요.',
      display: cap('<b>선대칭도형</b>은 어느 것인가요?'),
      choices: shuffle([shapeC(yes, true), ...no.map(k => shapeC(k, false))])
    };
  }
  const key = pick(['eqTri', 'square', 'rect', 'rhom', 'regPent', 'regHex', 'isoTri']), s = SHAPES[key], ans = s.axes;
  return {
    hint: '도형을 접어서 완전히 겹치는 선을 모두 찾아요. 직사각형·마름모는 대각선으로 접으면 안 겹쳐요.',
    display: `${svgWrap(150, 150, `<g transform="scale(2.3) translate(2,1)">${poly(s.pts, 'fill="#e0f2fe" stroke="#0369a1" stroke-width="1.2" stroke-linejoin="round"')}</g>`)}
      <div class="shape-ask"><b>${s.name}</b>의 <b>대칭축</b>은 몇 개인가요?</div>`,
    choices: finalize(unitC(ans, '개', true), [s.pts.length, ans * 2, ans - 1, ans + 1, 1, 2, 4].filter(v => v > 0 && v !== ans).map(v => unitC(v, '개', false)), () => null)
  };
}
/** 점대칭도형 고르기 */
function genPointSym() {
  const yes = pick(Object.keys(SHAPES).filter(k => SHAPES[k].point));
  const no = shuffle(Object.keys(SHAPES).filter(k => !SHAPES[k].point)).slice(0, 3);
  return {
    hint: '한 점을 중심으로 180° 돌렸을 때 처음 모양과 완전히 겹치는 도형이 점대칭도형이에요.',
    display: cap('<b>점대칭도형</b>은 어느 것인가요?'),
    choices: shuffle([shapeC(yes, true), ...no.map(k => shapeC(k, false))])
  };
}

/* ═══ 4단원 소수의 곱셈 — 곱의 소수점 위치 ═══ */
/** 정수 m × 10^(−e) 를 소수 글자로 (e 가 음수면 0을 붙임) */
function decText(m, e) {
  if (e <= 0) return String(m) + '0'.repeat(-e);
  let s = String(m).padStart(e + 1, '0');
  s = s.slice(0, s.length - e) + '.' + s.slice(s.length - e);
  return s.replace(/0+$/, '').replace(/\.$/, '');
}
function genDecPoint() {
  for (;;) {
    const m = randInt(12, 9999); if (m % 10 === 0) continue;
    const e = randInt(1, 3), A = decText(m, e);
    if (Number(A) >= 100) continue;
    const k = pick([1, 2, 3, -1, -2]);                                     // × 10^k
    const M = k > 0 ? '1' + '0'.repeat(k) : decText(1, -k);
    const ans = decText(m, e - k);
    const wrong = [decText(m, e - k + 1), decText(m, e - k - 1), decText(m, e + k)].filter(t => t !== ans);
    return {
      hint: k > 0 ? `× ${M}이면 소수점이 <b>오른쪽</b>으로 ${k}칸 옮겨져요(0의 수만큼).` : `× ${M}이면 소수점이 <b>왼쪽</b>으로 ${-k}칸 옮겨져요(소수점 아래 자리 수만큼).`,
      display: `<span class="qc-num">${A}</span><span class="q-op">×</span><span class="qc-num">${M}</span><span class="q-op">=</span><span class="text-gray-300">?</span>`,
      choices: finalize(C(`<span class="qc-num">${ans}</span>`, 'd' + ans, true), wrong.map(t => C(`<span class="qc-num">${t}</span>`, 'd' + t, false)), () => null)
    };
  }
}

/* ═══ 5단원 직육면체 ═══ 겨냥도: 보이는 모서리는 실선, 보이지 않는 모서리 3개는 점선 */
function cuboidSVG(w, h, d, opts) {
  const o = opts || {}, x0 = 40, y0 = 30 + d * 0.55, dx = d * 0.8, dy = -d * 0.55;
  const F = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];          // 앞면: 왼위, 오위, 오아래, 왼아래
  const B = F.map(p => [p[0] + dx, p[1] + dy]);                                   // 뒷면
  const line = (p, q, dash) => `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" stroke="#374151" stroke-width="2.5"${dash ? ' stroke-dasharray="6 5" stroke-opacity=".7"' : ''}/>`;
  let s = '';
  if (o.shade === 'front') s += poly(F, 'fill="#fde68a" stroke="none"');
  if (o.shade === 'top') s += poly([F[0], F[1], B[1], B[0]], 'fill="#fde68a" stroke="none"');
  if (o.shade === 'side') s += poly([F[1], B[1], B[2], F[2]], 'fill="#fde68a" stroke="none"');
  // 보이지 않는 모서리: 뒤 왼아래 꼭짓점 B[3] 에서 나가는 3개
  s += line(B[3], B[0], true) + line(B[3], B[2], true) + line(B[3], F[3], true);
  s += [[F[0], F[1]], [F[1], F[2]], [F[2], F[3]], [F[3], F[0]], [F[0], B[0]], [F[1], B[1]], [F[2], B[2]], [B[0], B[1]], [B[1], B[2]]].map(([p, q]) => line(p, q)).join('');
  if (o.labels) {
    const lab = 'font-size="15" font-weight="800" fill="#b45309"';
    s += txt([(F[2][0] + F[3][0]) / 2, F[2][1] + 14], `${o.labels[0]}cm`, lab);
    s += txt([F[0][0] - 26, (F[0][1] + F[3][1]) / 2], `${o.labels[1]}cm`, lab);                  // 높이: 앞면 왼쪽 모서리 옆
    s += txt([(F[2][0] + B[2][0]) / 2 + 22, (F[2][1] + B[2][1]) / 2 + 4], `${o.labels[2]}cm`, lab);
  }
  const W = x0 + w + dx + 60, H = y0 + h + 30;
  return svgWrap(Math.round(W), Math.round(H), s);
}
const cubeDims = () => { const w = randInt(110, 170), h = randInt(70, 110), d = randInt(55, 85); return [w, h, d]; };
const COUNT_Q = [
  ['직육면체의 <b>면</b>은 몇 개인가요?', 6], ['직육면체의 <b>모서리</b>는 몇 개인가요?', 12], ['직육면체의 <b>꼭짓점</b>은 몇 개인가요?', 8],
  ['정육면체의 <b>면</b>은 몇 개인가요?', 6], ['정육면체의 <b>모서리</b>는 몇 개인가요?', 12], ['정육면체의 <b>꼭짓점</b>은 몇 개인가요?', 8],
  ['직육면체에서 <b>한 꼭짓점</b>에서 만나는 <b>모서리</b>는 몇 개인가요?', 3], ['직육면체에서 <b>한 꼭짓점</b>에서 만나는 <b>면</b>은 몇 개인가요?', 3]
];
function genCuboidCount() {
  const [q, ans] = pick(COUNT_Q);
  return {
    hint: '면은 6개, 모서리는 12개, 꼭짓점은 8개예요. 한 꼭짓점에는 모서리 3개, 면 3개가 모여요.',
    display: cuboidSVG(...cubeDims()) + `<div class="shape-ask">${q}</div>`,
    choices: finalize(unitC(ans, '개', true), [3, 4, 6, 8, 12, 24].filter(v => v !== ans).map(v => unitC(v, '개', false)), () => null)
  };
}
const VIEW_Q = [
  ['<b>보이지 않는 모서리</b>', 3, [9, 12, 4, 6]], ['<b>보이는 모서리</b>', 9, [3, 12, 8, 6]],
  ['<b>보이지 않는 꼭짓점</b>', 1, [7, 8, 3, 2]], ['<b>보이는 꼭짓점</b>', 7, [8, 1, 6, 4]],
  ['<b>보이는 면</b>', 3, [6, 2, 4, 1]], ['<b>보이지 않는 면</b>', 3, [6, 2, 1, 4]]
];
function genCuboidView() {
  const [what, ans, traps] = pick(VIEW_Q);
  return {
    hint: '겨냥도에서 보이는 모서리는 실선, 보이지 않는 모서리는 점선으로 그려요. 점선 3개가 모이는 곳이 보이지 않는 꼭짓점이에요.',
    display: cuboidSVG(...cubeDims()) + `<div class="shape-ask">직육면체의 겨냥도에서 ${what}은 몇 개인가요?</div>`,
    choices: finalize(unitC(ans, '개', true), traps.map(v => unitC(v, '개', false)), () => null)
  };
}
/** 색칠한 면과 평행한 면 · 수직인 면, 또는 모든 모서리 길이의 합 */
function genCuboidFace() {
  if (Math.random() < 0.4) {
    let a, b, c; do { a = randInt(3, 12); b = randInt(2, 10); c = randInt(2, 9); } while (a === b || b === c || a === c);
    const ans = 4 * (a + b + c), s = a + b + c;
    return {
      hint: '직육면체에는 길이가 같은 모서리가 4개씩 3묶음 있어요. (세 모서리의 합) × 4.',
      display: cuboidSVG(150, 90, 70, { labels: [a, b, c] }) + `<div class="shape-ask">직육면체의 <b>모든 모서리 길이의 합</b>은 몇 cm인가요?</div>${NOTE}`,
      choices: finalize(unitC(ans, 'cm', true), [s, 2 * s, 3 * s, a * b * c].filter(v => v !== ans).map(v => unitC(v, 'cm', false)), () => null)
    };
  }
  const par = Math.random() < 0.5, ans = par ? 1 : 4;
  return {
    hint: par ? '마주 보는 면은 서로 평행해요. 평행한 면은 한 쌍뿐이에요.' : '색칠한 면과 만나는 면은 모두 수직이에요. 마주 보는 면만 빼고 세어 봐요.',
    display: cuboidSVG(...cubeDims(), { shade: pick(['front', 'top', 'side']) }) +
      `<div class="shape-ask">색칠한 면과 <b>${par ? '평행한' : '수직인'}</b> 면은 몇 개인가요?</div>`,
    choices: finalize(unitC(ans, '개', true), [1, 2, 3, 4, 5, 6].filter(v => v !== ans).map(v => unitC(v, '개', false)), () => null).slice(0, 4)
  };
}

/* ═══ 6단원 평균과 가능성 ═══ */
const MEAN_CTX = [
  { head: '요일', cols: ['월', '화', '수', '목', '금'], what: '읽은 쪽수', u: '쪽', lo: 12, hi: 40 },
  { head: '모둠', cols: ['1모둠', '2모둠', '3모둠', '4모둠', '5모둠'], what: '모은 빈 병', u: '개', lo: 15, hi: 45 },
  { head: '회', cols: ['1회', '2회', '3회', '4회', '5회'], what: '줄넘기', u: '번', lo: 20, hi: 60 },
  { head: '반', cols: ['1반', '2반', '3반', '4반', '5반'], what: '학생 수', u: '명', lo: 20, hi: 28 }
];
function meanTable(ctx, vals, blankAt) {
  const cell = v => `<td>${v}</td>`;
  return `<table class="corr-t rv-mean"><tr><th>${ctx.head}</th>${vals.map((_, i) => cell(ctx.cols[i])).join('')}</tr>
    <tr><th>${ctx.what}(${ctx.u})</th>${vals.map((v, i) => cell(i === blankAt ? '?' : v)).join('')}</tr></table>`;
}
function genMean() {
  for (;;) {
    const ctx = pick(MEAN_CTX), n = pick([4, 5]), m = randInt(ctx.lo + 3, ctx.hi - 3);
    const vals = Array.from({ length: n }, () => randInt(ctx.lo, ctx.hi));
    const diff = m * n - vals.reduce((s, v) => s + v, 0);
    vals[n - 1] += diff;
    if (vals[n - 1] < ctx.lo || vals[n - 1] > ctx.hi || new Set(vals).size < 3) continue;
    const sum = m * n;
    if (Math.random() < 0.35) {           // 평균을 알 때 모르는 자료 하나
      const k = randInt(0, n - 1), ans = vals[k], rest = sum - ans;
      return {
        hint: '(평균) × (자료 수) = (합계). 합계에서 아는 수를 모두 빼요.',
        display: `<div class="shape-wrap">${meanTable(ctx, vals, k)}</div><div class="shape-ask">${ctx.what}의 <b>평균이 ${m}${ctx.u}</b>일 때, ?는 얼마인가요?</div>`,
        choices: finalize(unitC(ans, ctx.u, true), [m, sum, ans + n, ans - n].filter(v => v > 0 && v !== ans).map(v => unitC(v, ctx.u, false)),
          () => { const v = ans + pick([-1, 1]) * randInt(1, 4); return v > 0 && v !== ans ? unitC(v, ctx.u, false) : null; })
      };
    }
    const wrong = [sum, Number.isInteger(sum / (n - 1)) ? sum / (n - 1) : null, Math.max(...vals), m + 1, m - 1].filter(v => v && v !== m);
    return {
      hint: '자료를 모두 더한 다음, 자료의 수로 나눠요.',
      display: `<div class="shape-wrap">${meanTable(ctx, vals, -1)}</div><div class="shape-ask">${ctx.what}의 <b>평균</b>은 몇 ${ctx.u}인가요?</div>`,
      choices: finalize(unitC(m, ctx.u, true), wrong.map(v => unitC(v, ctx.u, false)), () => null)
    };
  }
}
const CHANCE_W = ['불가능하다', '~아닐 것 같다', '반반이다', '~일 것 같다', '확실하다'];
const CHANCE_EV = [
  ['주사위를 굴리면 <b>7</b>이 나올', 0], ['주사위를 굴리면 <b>6 이하</b>의 수가 나올', 4], ['주사위를 굴리면 <b>짝수</b>가 나올', 2],
  ['주사위를 굴리면 <b>1</b>이 나올', 1], ['주사위를 굴리면 <b>1이 아닌</b> 수가 나올', 3], ['동전을 던지면 <b>그림 면</b>이 나올', 2],
  ['빨간 공만 4개 든 주머니에서 <b>빨간 공</b>을 꺼낼', 4], ['빨간 공만 4개 든 주머니에서 <b>파란 공</b>을 꺼낼', 0],
  ['빨간 공 3개, 파란 공 1개가 든 주머니에서 <b>빨간 공</b>을 꺼낼', 3], ['빨간 공 3개, 파란 공 1개가 든 주머니에서 <b>파란 공</b>을 꺼낼', 1],
  ['빨간 공 2개, 파란 공 2개가 든 주머니에서 <b>빨간 공</b>을 꺼낼', 2], ['12월 다음 달이 <b>1월</b>일', 4], ['내일 해가 <b>서쪽</b>에서 뜰', 0]
];
function genChance() {
  const [ev, k] = pick(CHANCE_EV);
  const wrong = shuffle([0, 1, 2, 3, 4].filter(i => i !== k)).sort((x, y) => Math.abs(x - k) - Math.abs(y - k)).slice(0, 3);
  return {
    hint: '절대 안 일어나면 ‘불가능하다’, 꼭 일어나면 ‘확실하다’, 반쯤이면 ‘반반이다’예요.',
    display: cap(`${ev} 가능성을 말로 나타내면?`),
    choices: shuffle([wordC(CHANCE_W[k], true), ...wrong.map(i => wordC(CHANCE_W[i], false))])
  };
}

Object.assign(G, {
  'r-range': genRange, 'r-round': genRound,
  'r-congr': genCongruent, 'r-line-sym': genLineSym, 'r-point-sym': genPointSym,
  'r-dec-point': genDecPoint,
  'r-cuboid-count': genCuboidCount, 'r-cuboid-view': genCuboidView, 'r-cuboid-face': genCuboidFace,
  'r-mean': genMean, 'r-chance': genChance
});
window.Review2 = { roundBy, decText, SHAPES, triFromSides };   // 점검 스크립트용
})();
