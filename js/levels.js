/* levels.js — 레벨 정의 · 잠금 규칙 · 점수 계산
 * 트랙:
 *   기초 연산 B1~B10 — 숫자를 직접 써넣는다. 항상 열려 있다(앞 레벨을 통과하지 않아도 도전 가능).
 *   분수·소수 L1~L36 + L9-2 (37레벨) — 앞 레벨을 통과해야 다음 레벨 도전이 열린다.
 *   소수의 곱셈 D1~D6 — 앞 레벨을 통과해야 열린다(선생님 결정 2026-11-18). D1~D5 숫자 직접 입력, D6 4지선다.
 *     분수·소수 트랙 끝이나 중간에 붙이지 않고 따로 둔다 — 기존 잠금·만점·기록을 건드리지 않으려고.
 *     랭킹·학생 비교에는 넣지 않는다(db.js levelWeight 가 LEVEL_ORDER 만 센다).
 *   도형의 넓이 A1~A6 — 소수의 곱셈과 같은 규칙(앞 레벨 통과해야 열림). 그림(js/shapes.js)을 보고 넓이를 숫자로 쓴다.
 *   5학년 복습 R1(1학기 종합) — 잠금 없이 언제든(선생님 결정 2026-12-18). 단원 순서대로 4지선다 20문제(js/review-gen.js).
 *     '지금 트랙' · 오늘 할 것 · 오늘 목표 · 모두 끝냄 계산에는 넣지 않는다(open 트랙). 통과는 최근 20문제 중 18개,
 *     기초처럼 판 안에서 끝내지 않고(일찍 통과·3개 틀림) 20문제를 끝까지 푼다 — 몇 번째 문제가 어느 단원인지 고정이라 단원별 정답률을 낼 수 있게.
 */

/** 분수·소수 트랙의 순서. 잠금·랭킹의 '최고 레벨'이 이 순서를 쓴다. (이름은 예전 그대로 둔다) */
const LEVEL_ORDER = ['L1','L2','L3','L4','L5','L6','L7','L8','L9','L9-2','L10','L11',
                     'L12','L13','L14','L15','L16','L17','L18','L19','L20','L21','L22',
                     'L23','L24','L25','L26','L27',
                     'L28','L29','L30','L31','L32','L33','L34','L35','L36'];

/** 기초 연산 트랙 — 줄(뺄셈·곱셈·나눗셈·약수와 배수)마다 쉬운 것부터 */
const BASIC_LINES = Object.freeze({
  sub: ['B1'],
  mul: ['B2', 'B3', 'B4'],
  div: ['B5', 'B6', 'B7', 'B8'],
  fm:  ['B9', 'B10']
});
const BASIC_ORDER = [].concat(BASIC_LINES.sub, BASIC_LINES.mul, BASIC_LINES.div, BASIC_LINES.fm);

/** 소수의 곱셈 트랙 (5-2 4단원 순서) */
const DMUL_ORDER = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6'];
/** 도형의 넓이 트랙 (5-1 6단원 순서) */
const AREA_ORDER = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
/** 5학년 복습 — 단원마다 징검돌 하나(R11~R16 · R21~R26).
 *  선생님 결정 2026-12-18: 단원 안을 주제로 나눠 주제마다 5문제 · 학기 종합 돌은 뺌
 *  (R1 1학기 종합은 PR #56 으로 잠깐 운영에 나갔으므로 설정만 남겨 예전 기록을 읽는다 — 화면에는 안 보임) */
/*  선생님 결정 2026-12-20: 단원 돌 대신 단원 안 주제(테마)마다 한 단계 — 한 판 5문제, 5개 다 맞혀야 통과.
 *  속 이름 R1-1 … R1-17(1학기) · R2-1 … R2-16(2학기) = 아래 REVIEW_TOPICS 를 단원 순서 · 주제 순서로 편 번호.
 *  예전 단원 돌(R11~R16 · R21~R26)은 설정만 남겨(hidden) 예전 기록을 읽는다 — 화면 줄에는 없다 */
const REVIEW_ORDER  = Array.from({ length: 17 }, (_, i) => 'R1-' + (i + 1));
const REVIEW2_ORDER = Array.from({ length: 16 }, (_, i) => 'R2-' + (i + 1));
/** 예전 단원 돌(2026-12-18 ~ 12-20) — 기록 읽기용 */
const OLD_REVIEW_UNITS = ['R11', 'R12', 'R13', 'R14', 'R15', 'R16', 'R21', 'R22', 'R23', 'R24', 'R25', 'R26'];

/** 트랙 — 화면에 보이는 순서대로. open: true 면 레벨이 모두 항상 열려 있다 */
/*  화면 이름(선생님 결정 2026-11-20, 2026-12-18 숫자로): 트랙마다 번호 1~7, 트랙 안 순서대로 번호 — 1-1, 2-1, 2-2 …
 *  속 이름(B1 · L1 · D1 · A1)은 그대로 둔다. 기록 · 보안 규칙 · 기초 시작점 칸 · 학급 관리 사이트가 속 이름을 쓴다.
 *  분수 · 소수(L1~L36)는 화면에서 둘로 나눈다: b = L1~L22(분수 · 소수 기초), c = L23~L36(분수의 곱셈).
 *  잠금은 예전처럼 L 한 줄로 이어진다(L23 은 L22 를 통과해야 열림) — chainOf 참고. */
const FRAC_BASE = LEVEL_ORDER.slice(0, LEVEL_ORDER.indexOf('L23'));
const FRAC_MUL  = LEVEL_ORDER.slice(LEVEL_ORDER.indexOf('L23'));
const TRACKS = Object.freeze({
  basic: { letter: '1', label: '기초 연산', levels: BASIC_ORDER, open: true },
  frac:  { letter: '2', label: '분수 · 소수 기초', levels: FRAC_BASE, open: false },
  fmul:  { letter: '3', label: '분수의 곱셈', levels: FRAC_MUL, open: false },
  dmul:  { letter: '4', label: '소수의 곱셈', levels: DMUL_ORDER, open: false },
  area:  { letter: '5', label: '도형의 넓이', levels: AREA_ORDER, open: false },
  // extra: '지금 트랙 하나만 보임'(2026-11-20)의 예외 — 지금 트랙과 함께 늘 보인다
  review:  { letter: '6', label: '1학기 복습', levels: REVIEW_ORDER, open: true, extra: true },
  review2: { letter: '7', label: '2학기 복습', levels: REVIEW2_ORDER, open: true, extra: true }
});
const TRACK_KEYS = ['basic', 'frac', 'fmul', 'dmul', 'area', 'review', 'review2'];
/** 모든 레벨 (트랙 순서대로) */
const ALL_LEVELS = [].concat(...TRACK_KEYS.map(k => TRACKS[k].levels));

function trackOf(level) { return TRACK_KEYS.find(k => TRACKS[k].levels.indexOf(level) !== -1) || null; }
/** 잠금 · '다음 레벨'이 따라가는 줄 — b · c 는 화면만 나뉘고 L1~L36 한 줄로 이어진다 */
function chainOf(t) { return (t === 'frac' || t === 'fmul') ? LEVEL_ORDER : TRACKS[t].levels; }
/** 화면에 보이는 레벨 이름 — B3 → 1-3, L23 → 3-1, D1 → 4-1, A1 → 5-1 (모르는 이름은 그대로). 2026-12-18 선생님 요청으로 a1 → 1-1 */
function levelName(lv) {
  const t = trackOf(lv);
  if (!t && OLD_REVIEW_UNITS.indexOf(lv) !== -1) return '옛 ' + (Number(lv[1]) + 5) + '-' + lv[2] + '단원';   // 예전 단원 돌 기록
  if (!t) return lv || '-';
  return TRACKS[t].letter + '-' + (TRACKS[t].levels.indexOf(lv) + 1);
}
/** 같은 줄에서 바로 앞 레벨 — 줄의 첫 레벨이면 null */
function prevInTrack(level) {
  const t = trackOf(level); if (!t) return null;
  const list = chainOf(t), i = list.indexOf(level);
  return i > 0 ? list[i - 1] : null;
}
/** 같은 트랙에서 바로 다음 레벨 — 기초 트랙은 같은 줄 안에서만 (B4 다음은 B5가 아니라 없음) */
function nextInTrack(level) {
  const t = trackOf(level); if (!t) return null;
  let list = chainOf(t);
  if (t === 'basic') list = Object.values(BASIC_LINES).find(l => l.indexOf(level) !== -1);
  const i = list.indexOf(level);
  return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
}

/** 레벨별 만점 — 숫자로 고정한다. 계산식으로 만들지 말 것.
 *  예전 기록의 점수·통과 판정이 이 값에 묶여 있어서, 레벨을 앞이나 중간에 끼워 넣어도 기존 값은 바뀌면 안 된다.
 *  (예전에는 'LEVEL_ORDER 안의 순서 × 5' 로 계산했다. 아래 값은 그때와 똑같다: L1 90점부터 레벨당 +5, L9-2 = 133)
 *  새 레벨을 넣을 때는 여기에 그 레벨의 만점을 새로 적는다.
 *  ⚠️ firestore.rules 의 validResult 가 score ≤ 300 으로 막고 있으므로 300을 넘는 만점은 규칙도 같이 고쳐야 한다. */
const LEVEL_MAX = Object.freeze({
  'L1': 90,  'L2': 95,  'L3': 100, 'L4': 105, 'L5': 110, 'L6': 115, 'L7': 120, 'L8': 125,
  'L9': 130, 'L9-2': 133, 'L10': 135, 'L11': 140, 'L12': 145, 'L13': 150, 'L14': 155,
  'L15': 160, 'L16': 165, 'L17': 170, 'L18': 175,
  'L19': 180, 'L20': 185, 'L21': 190, 'L22': 195,
  'L23': 200, 'L24': 205, 'L25': 210, 'L26': 215, 'L27': 220,
  'L28': 225, 'L29': 230, 'L30': 235, 'L31': 240, 'L32': 245, 'L33': 250, 'L34': 255, 'L35': 260, 'L36': 265,
  // 기초 연산 — 결과 화면에 보이는 점수만. 랭킹 합계에는 넣지 않는다(db.js getRanking 은 LEVEL_ORDER 레벨만 더함)
  'B1': 100, 'B2': 100, 'B3': 100, 'B4': 100, 'B5': 100, 'B6': 100, 'B7': 100, 'B8': 100, 'B9': 100, 'B10': 100,
  // 소수의 곱셈 — 기초와 같이 100점, 랭킹 합계에 넣지 않는다
  'D1': 100, 'D2': 100, 'D3': 100, 'D4': 100, 'D5': 100, 'D6': 100,
  // 도형의 넓이 — 같은 방식
  'A1': 100, 'A2': 100, 'A3': 100, 'A4': 100, 'A5': 100, 'A6': 100,
  // 5학년 복습 — 같은 방식(랭킹 합계에 넣지 않음)
  'R11': 100, 'R12': 100, 'R13': 100, 'R14': 100, 'R15': 100, 'R16': 100, 'R1': 100,
  'R21': 100, 'R22': 100, 'R23': 100, 'R24': 100, 'R25': 100, 'R26': 100,
  // 주제 단계(2026-12-20) R1-1~R1-17 · R2-1~R2-16 — 모두 100
  ...Object.fromEntries(REVIEW_ORDER.concat(REVIEW2_ORDER).map(lv => [lv, 100]))
});

/** 점수가 기록되지 않는 모드 — 'aborted' 는 도전을 끝까지 풀지 않고 그만둔 경우 */
const PRACTICE_MODES = ['free', 'step_free', 'free_choice', 'aborted'];

const GROUP_LABELS = {
  concept: '🎨 개념 이해',
  convert: '🔁 분수 · 소수 변환',
  same:    '🍕 분모가 같은 분수',
  common:  '🔗 최소공배수와 통분',
  diff:    '➕➖ 분모가 다른 분수',
  mixed:   '🎯 대분수',
  dec:     '🔢 소수 계산',
  mul:     '✖️ 분수의 곱셈 ① — 분수 × 자연수',
  mul2:    '✖️ 분수의 곱셈 ② — 자연수 × 분수 · 분수 × 분수',
  'b-sub': '➖ 뺄셈',
  'b-mul': '✖️ 곱셈',
  'b-div': '➗ 나눗셈',
  'b-fm':  '🔢 약수와 배수',
  'd-mul': '✖️ 소수의 곱셈',
  'd-mix': '🎯 소수의 곱셈 — 빠르게 풀기',
  'a-area': '📐 도형의 넓이',
  'a-mix':  '🎯 도형의 넓이 — 섞어서',
  'r-1':    '⛺ 1학기 복습',
  'r-2':    '🎡 2학기 복습'
};

/* 제한시간 = 문제 수 × 유형별 단가(초)
 *   개념 그림 12초 · 변환 15초 · 동분모 13초 · 통분 18초 · 소수 13~14초
 *   과정형 65~104초 (단계 수가 많아 4지선다보다 넉넉하게)
 *   분수의 곱셈 과정형 45~65초 (통분이 없어 단계가 적음) · 4지선다 16~24초
 *   대분수 × 대분수 과정형은 가분수 2번 + 큰 수 곱셈이라 90초 · 4지선다 30초
 */
const T = (q, per) => q * per;

const BTHEME = {bg:'bg-slate-50', border:'border-slate-200', hbg:'hover:bg-slate-100', lbl:'text-slate-800', descCls:'text-slate-600'};

/* 기초 연산 — engine 'num' (js/numinput.js): 보기 없이 숫자를 직접 써넣는다. 문제는 generator.js 의 type 으로 만든다.
 * 제한시간 단가: 한 줄 계산 20~25초 · 두 자리 곱셈 40초 · 큰 곱셈·나눗셈 50~60초 · 구구 나눗셈 8초 */
const BASIC_CONFIGS = {
  B1:  { group:'b-sub', engine:'num', type:'b-sub3',   chalQ:20, chalTime:T(20,25), open:true,
         label:'받아내림 있는 세 자리 뺄셈', desc:'일의 자리부터 — 모자라면 윗자리에서 10을 빌려 와요', theme:BTHEME },
  B2:  { group:'b-mul', engine:'num', type:'b-mul-1',  chalQ:20, chalTime:T(20,20), open:true,
         label:'(두·세 자리) × (한 자리)', desc:'일의 자리부터 곱하고 올림을 더해요', theme:BTHEME },
  B3:  { group:'b-mul', engine:'num', type:'b-mul-22', chalQ:10, chalTime:T(10,40), open:true,
         label:'(두 자리) × (두 자리)', desc:'일의 자리 곱 + 십의 자리 곱(한 칸 왼쪽)', theme:BTHEME },
  B4:  { group:'b-mul', engine:'num', type:'b-mul-32', chalQ:10, chalTime:T(10,60), open:true,
         label:'(세 자리) × (두 자리)', desc:'연습장에 세로로 써서 계산해요', theme:BTHEME },
  B5:  { group:'b-div', engine:'num', type:'b-div-99', chalQ:20, chalTime:T(20,8),  open:true,
         label:'곱셈구구 나눗셈', desc:'21 ÷ 7 = 3 — 곱셈구구를 거꾸로', theme:BTHEME },
  B6:  { group:'b-div', engine:'num', type:'b-div-21', chalQ:20, chalTime:T(20,25), open:true,
         label:'(두 자리) ÷ (한 자리)', desc:'몫과 나머지를 써요 — 나머지는 나누는 수보다 작아요', theme:BTHEME },
  B7:  { group:'b-div', engine:'num', type:'b-div-31', chalQ:10, chalTime:T(10,35), open:true,
         label:'(세 자리) ÷ (한 자리)', desc:'몫과 나머지를 써요', theme:BTHEME },
  B8:  { group:'b-div', engine:'num', type:'b-div-x2', chalQ:10, chalTime:T(10,60), open:true,
         label:'÷ (두 자리)', desc:'몫을 어림해서 곱해 보고 고쳐요 · 몫과 나머지', theme:BTHEME },
  B9:  { group:'b-fm',  engine:'num', type:'b-divisors', chalQ:10, chalTime:T(10,40), open:true,
         label:'약수 모두 쓰기', desc:'1과 자기 자신도 약수 — 짝을 지어 빠짐없이', theme:BTHEME },
  B10: { group:'b-fm',  engine:'num', type:'b-multiples', chalQ:10, chalTime:T(10,30), open:true,
         label:'배수와 공배수', desc:'배수 쓰기 · 공배수 · 최소공배수', theme:BTHEME }
};

const LEVEL_CONFIGS = {
  L1:  { group:'concept', engine:'choice', type:'pic-frac',   chalQ:20, chalTime:T(20,12),
         label:'분수 개념 — 그림 보고 맞히기', desc:'색칠된 부분을 분수로 나타내기',
         theme:{bg:'bg-rose-50',   border:'border-rose-200',   hbg:'hover:bg-rose-100',   lbl:'text-rose-800',   descCls:'text-rose-600'} },
  L2:  { group:'concept', engine:'choice', type:'pic-dec',    chalQ:20, chalTime:T(20,12),
         label:'소수 개념 — 그림 보고 맞히기', desc:'색칠된 부분을 소수로 나타내기',
         theme:{bg:'bg-rose-50',   border:'border-rose-300',   hbg:'hover:bg-rose-100',   lbl:'text-rose-900',   descCls:'text-rose-700'} },

  L3:  { group:'convert', engine:'choice', type:'to-mixed',   chalQ:20, chalTime:T(20,15),
         label:'가분수 → 대분수', desc:'나누어 몫과 나머지로 바꾸기',
         theme:{bg:'bg-amber-50',  border:'border-amber-200',  hbg:'hover:bg-amber-100',  lbl:'text-amber-800',  descCls:'text-amber-600'} },
  L4:  { group:'convert', engine:'choice', type:'to-improper',chalQ:20, chalTime:T(20,15),
         label:'대분수 → 가분수', desc:'정수 × 분모 + 분자',
         theme:{bg:'bg-amber-50',  border:'border-amber-300',  hbg:'hover:bg-amber-100',  lbl:'text-amber-900',  descCls:'text-amber-700'} },
  L5:  { group:'convert', engine:'choice', type:'frac-to-dec',chalQ:20, chalTime:T(20,15),
         label:'분수 → 소수', desc:'분모가 10 · 100 · 1000인 분수 · 대분수 포함',
         theme:{bg:'bg-orange-50', border:'border-orange-200', hbg:'hover:bg-orange-100', lbl:'text-orange-800', descCls:'text-orange-600'} },
  L6:  { group:'convert', engine:'choice', type:'dec-to-frac',chalQ:20, chalTime:T(20,15),
         label:'소수 → 분수', desc:'분모가 10 · 100 · 1000인 분수로 · 대분수 포함',
         theme:{bg:'bg-orange-50', border:'border-orange-300', hbg:'hover:bg-orange-100', lbl:'text-orange-900', descCls:'text-orange-700'} },

  L7:  { group:'same',    engine:'choice', type:'same-add',   chalQ:20, chalTime:T(20,13),
         label:'분모가 같은 분수의 덧셈', desc:'분모는 그대로, 분자끼리 더하기',
         theme:{bg:'bg-green-50',  border:'border-green-200',  hbg:'hover:bg-green-100',  lbl:'text-green-800',  descCls:'text-green-600'} },
  L8:  { group:'same',    engine:'choice', type:'same-sub',   chalQ:20, chalTime:T(20,13),
         label:'분모가 같은 분수의 뺄셈', desc:'분모는 그대로, 분자끼리 빼기',
         theme:{bg:'bg-green-50',  border:'border-green-300',  hbg:'hover:bg-green-100',  lbl:'text-green-900',  descCls:'text-green-700'} },

  L9:  { group:'common',  engine:'choice', type:'lcm',        chalQ:20, chalTime:T(20,15),
         label:'최소공배수 구하기', desc:'통분의 준비 운동',
         theme:{bg:'bg-teal-50',   border:'border-teal-200',   hbg:'hover:bg-teal-100',   lbl:'text-teal-800',   descCls:'text-teal-600'} },
  'L9-2': { group:'common', engine:'frac', op:'common-steps', chalQ:10, chalTime:T(10,50),
         label:'통분 과정 연습', desc:'최소공배수 → 분모·분자에 같은 수 곱하기 → 통분한 분수 쓰기',
         theme:{bg:'bg-teal-50',   border:'border-teal-300',   hbg:'hover:bg-teal-100',   lbl:'text-teal-900',   descCls:'text-teal-700'} },
  L10: { group:'common',  engine:'choice', type:'common-denom',chalQ:20, chalTime:T(20,18),
         label:'분수 통분하기', desc:'최소공배수를 공통분모로',
         theme:{bg:'bg-teal-50',   border:'border-teal-300',   hbg:'hover:bg-teal-100',   lbl:'text-teal-900',   descCls:'text-teal-700'} },

  L11: { group:'diff',    engine:'frac',   op:'diff-add1',    chalQ:10, chalTime:T(10,70),
         label:'분모가 다른 분수의 덧셈 (과정)', desc:'합이 1을 넘는 진분수 — 통분 → 계산 → 대분수',
         theme:{bg:'bg-cyan-50',   border:'border-cyan-200',   hbg:'hover:bg-cyan-100',   lbl:'text-cyan-800',   descCls:'text-cyan-600'} },
  L12: { group:'diff',    engine:'choice', type:'diff-add1',  chalQ:20, chalTime:T(20,20),
         label:'분모가 다른 분수의 덧셈', desc:'4지선다로 빠르게 풀기',
         theme:{bg:'bg-cyan-50',   border:'border-cyan-300',   hbg:'hover:bg-cyan-100',   lbl:'text-cyan-900',   descCls:'text-cyan-700'} },
  L13: { group:'diff',    engine:'frac',   op:'diff-sub',     chalQ:10, chalTime:T(10,65),
         label:'분모가 다른 분수의 뺄셈 (과정)', desc:'통분 → 빼기 → 약분',
         theme:{bg:'bg-sky-50',    border:'border-sky-200',    hbg:'hover:bg-sky-100',    lbl:'text-sky-800',    descCls:'text-sky-600'} },
  L14: { group:'diff',    engine:'choice', type:'diff-sub',   chalQ:20, chalTime:T(20,19),
         label:'분모가 다른 분수의 뺄셈', desc:'4지선다로 빠르게 풀기',
         theme:{bg:'bg-sky-50',    border:'border-sky-300',    hbg:'hover:bg-sky-100',    lbl:'text-sky-900',    descCls:'text-sky-700'} },

  L15: { group:'mixed',   engine:'frac',   op:'mixed-add',    chalQ:8,  chalTime:T(8,104),
         label:'대분수의 덧셈 (과정)', desc:'가분수로 → 통분 → 계산 → 대분수',
         theme:{bg:'bg-indigo-50', border:'border-indigo-200', hbg:'hover:bg-indigo-100', lbl:'text-indigo-800', descCls:'text-indigo-600'} },
  L16: { group:'mixed',   engine:'choice', type:'mixed-add',  chalQ:15, chalTime:T(15,26),
         label:'대분수의 덧셈', desc:'4지선다로 빠르게 풀기',
         theme:{bg:'bg-indigo-50', border:'border-indigo-300', hbg:'hover:bg-indigo-100', lbl:'text-indigo-900', descCls:'text-indigo-700'} },
  L17: { group:'mixed',   engine:'frac',   op:'mixed-sub',    chalQ:8,  chalTime:T(8,104),
         label:'대분수의 뺄셈 (과정)', desc:'가분수로 → 통분 → 계산 → 대분수',
         theme:{bg:'bg-violet-50', border:'border-violet-200', hbg:'hover:bg-violet-100', lbl:'text-violet-800', descCls:'text-violet-600'} },
  L18: { group:'mixed',   engine:'choice', type:'mixed-sub',  chalQ:15, chalTime:T(15,26),
         label:'대분수의 뺄셈', desc:'4지선다로 빠르게 풀기',
         theme:{bg:'bg-violet-50', border:'border-violet-300', hbg:'hover:bg-violet-100', lbl:'text-violet-900', descCls:'text-violet-700'} },

  L19: { group:'dec',     engine:'choice', type:'dec-add',    chalQ:20, chalTime:T(20,13),
         label:'소수의 덧셈', desc:'소수점 아래 두 자리까지 · 자릿수 같음',
         theme:{bg:'bg-fuchsia-50',border:'border-fuchsia-200',hbg:'hover:bg-fuchsia-100',lbl:'text-fuchsia-800',descCls:'text-fuchsia-600'} },
  L20: { group:'dec',     engine:'choice', type:'dec-sub',    chalQ:20, chalTime:T(20,13),
         label:'소수의 뺄셈', desc:'소수점 아래 두 자리까지 · 자릿수 같음',
         theme:{bg:'bg-fuchsia-50',border:'border-fuchsia-300',hbg:'hover:bg-fuchsia-100',lbl:'text-fuchsia-900',descCls:'text-fuchsia-700'} },
  L21: { group:'dec',     engine:'choice', type:'dec-add-mix',chalQ:20, chalTime:T(20,14),
         label:'소수의 덧셈 (자릿수 다름)', desc:'소수점 자리를 맞춰 계산하기',
         theme:{bg:'bg-pink-50',   border:'border-pink-200',   hbg:'hover:bg-pink-100',   lbl:'text-pink-800',   descCls:'text-pink-600'} },
  L22: { group:'dec',     engine:'choice', type:'dec-sub-mix',chalQ:20, chalTime:T(20,14),
         label:'소수의 뺄셈 (자릿수 다름)', desc:'소수점 자리를 맞춰 계산하기',
         theme:{bg:'bg-pink-50',   border:'border-pink-300',   hbg:'hover:bg-pink-100',   lbl:'text-pink-900',   descCls:'text-pink-700'} },

  L23: { group:'mul',     engine:'frac',   op:'frac-mul-nat',        chalQ:10, chalTime:T(10,45),
         label:'진분수 × 자연수 (과정)', desc:'분모는 그대로, 분자 × 자연수 → 약분 → 대분수',
         theme:{bg:'bg-lime-50',   border:'border-lime-200',   hbg:'hover:bg-lime-100',   lbl:'text-lime-800',   descCls:'text-lime-600'} },
  L24: { group:'mul',     engine:'choice', type:'frac-mul-nat',      chalQ:10, chalTime:T(10,16), wasQ:20,
         label:'진분수 × 자연수 계산하기', desc:'4지선다로 빠르게 풀기 — 보기가 서로 비슷하니 꼼꼼히',
         theme:{bg:'bg-lime-50',   border:'border-lime-300',   hbg:'hover:bg-lime-100',   lbl:'text-lime-900',   descCls:'text-lime-700'} },
  L25: { group:'mul',     engine:'frac',   op:'mixed-mul-nat-split', chalQ:8,  chalTime:T(8,65),
         label:'대분수 × 자연수 (과정 ①)', desc:'자연수 부분과 분수 부분을 따로 곱해서 더하기',
         theme:{bg:'bg-emerald-50',border:'border-emerald-200',hbg:'hover:bg-emerald-100',lbl:'text-emerald-800',descCls:'text-emerald-600'} },
  L26: { group:'mul',     engine:'frac',   op:'mixed-mul-nat-improper', chalQ:8, chalTime:T(8,55),
         label:'대분수 × 자연수 (과정 ②)', desc:'대분수를 가분수로 바꿔서 곱하기',
         theme:{bg:'bg-emerald-50',border:'border-emerald-300',hbg:'hover:bg-emerald-100',lbl:'text-emerald-900',descCls:'text-emerald-700'} },
  L27: { group:'mul',     engine:'choice', type:'mixed-mul-nat',     chalQ:15, chalTime:T(15,24),
         label:'대분수 × 자연수 계산하기', desc:'4지선다로 빠르게 풀기 — 보기가 서로 비슷하니 꼼꼼히',
         theme:{bg:'bg-green-50',  border:'border-green-300',  hbg:'hover:bg-green-100',  lbl:'text-green-900',  descCls:'text-green-700'} },

  L28: { group:'mul2',    engine:'frac',   op:'nat-mul-frac',           chalQ:10, chalTime:T(10,45),
         label:'자연수 × 진분수 (과정)', desc:'분모는 그대로, 자연수 × 분자 → 약분 → 대분수',
         theme:{bg:'bg-yellow-50', border:'border-yellow-200', hbg:'hover:bg-yellow-100', lbl:'text-yellow-800', descCls:'text-yellow-700'} },
  L29: { group:'mul2',    engine:'choice', type:'nat-mul-frac',         chalQ:10, chalTime:T(10,16), wasQ:20,
         label:'자연수 × 진분수 계산하기', desc:'4지선다로 빠르게 풀기 — 보기가 서로 비슷하니 꼼꼼히',
         theme:{bg:'bg-yellow-50', border:'border-yellow-300', hbg:'hover:bg-yellow-100', lbl:'text-yellow-900', descCls:'text-yellow-800'} },
  L30: { group:'mul2',    engine:'frac',   op:'nat-mul-mixed-split',    chalQ:8,  chalTime:T(8,65),
         label:'자연수 × 대분수 (과정 ①)', desc:'자연수 부분과 분수 부분에 따로 곱해서 더하기',
         theme:{bg:'bg-orange-50', border:'border-orange-200', hbg:'hover:bg-orange-100', lbl:'text-orange-800', descCls:'text-orange-600'} },
  L31: { group:'mul2',    engine:'frac',   op:'nat-mul-mixed-improper', chalQ:8,  chalTime:T(8,55),
         label:'자연수 × 대분수 (과정 ②)', desc:'대분수를 가분수로 바꿔서 곱하기',
         theme:{bg:'bg-orange-50', border:'border-orange-300', hbg:'hover:bg-orange-100', lbl:'text-orange-900', descCls:'text-orange-700'} },
  L32: { group:'mul2',    engine:'choice', type:'nat-mul-mixed',        chalQ:15, chalTime:T(15,24),
         label:'자연수 × 대분수 계산하기', desc:'4지선다로 빠르게 풀기 — 보기가 서로 비슷하니 꼼꼼히',
         theme:{bg:'bg-orange-50', border:'border-orange-300', hbg:'hover:bg-orange-100', lbl:'text-orange-900', descCls:'text-orange-700'} },
  L33: { group:'mul2',    engine:'frac',   op:'frac-mul-frac',          chalQ:10, chalTime:T(10,50),
         label:'진분수 × 진분수 (과정)', desc:'분자끼리 · 분모끼리 곱하기 → 약분',
         theme:{bg:'bg-red-50',    border:'border-red-200',    hbg:'hover:bg-red-100',    lbl:'text-red-800',    descCls:'text-red-600'} },
  L34: { group:'mul2',    engine:'choice', type:'frac-mul-frac',        chalQ:10, chalTime:T(10,20), wasQ:20,
         label:'진분수 × 진분수 계산하기', desc:'4지선다로 빠르게 풀기',
         theme:{bg:'bg-red-50',    border:'border-red-300',    hbg:'hover:bg-red-100',    lbl:'text-red-900',    descCls:'text-red-700'} },
  L35: { group:'mul2',    engine:'frac',   op:'mixed-mul-mixed',        chalQ:8,  chalTime:T(8,90),
         label:'대분수 × 대분수 (과정)', desc:'두 대분수를 가분수로 → 분자끼리 · 분모끼리 곱하기 → 약분 → 대분수',
         theme:{bg:'bg-purple-50', border:'border-purple-200', hbg:'hover:bg-purple-100', lbl:'text-purple-800', descCls:'text-purple-600'} },
  L36: { group:'mul2',    engine:'choice', type:'mixed-mul-mixed',      chalQ:15, chalTime:T(15,30),
         label:'대분수 × 대분수 계산하기', desc:'4지선다로 빠르게 풀기 — 자연수끼리 · 분수끼리 곱하면 안 돼요',
         theme:{bg:'bg-purple-50', border:'border-purple-300', hbg:'hover:bg-purple-100', lbl:'text-purple-900', descCls:'text-purple-700'} }
};

/* 소수의 곱셈 — D1~D5 는 숫자 직접 입력(소수점 키), D6 는 4지선다(소수점 위치를 잘못 찍은 보기).
 * 제한시간 단가: 소수 × 자연수 25초 · 소수 × 소수 35초 · 자릿수 다른 소수 × 소수 50초 · 소수점 옮기기 15초 · 4지선다 20초
 * 통과는 분수·소수 트랙과 같은 '최근 문제 창'(10문제 레벨은 10문제 중 9개).
 * 2026-12-20 선생님 결정: D1·D2·D5·D6 도 20 → 10문제(4구역 모두 10문제) — 예전 20문제 판은 wasQ 로 20문제 중 18개 */
const DTHEME = {bg:'bg-sky-50', border:'border-sky-200', hbg:'hover:bg-sky-100', lbl:'text-sky-800', descCls:'text-sky-600'};
const DMUL_CONFIGS = {
  D1: { group:'d-mul', engine:'num', type:'d-mul-dn', chalQ:10, chalTime:T(10,25), wasQ:20,
        label:'(소수) × (자연수)', desc:'자연수처럼 곱하고, 곱하는 소수의 자릿수만큼 소수점을 찍어요', theme:DTHEME },
  D2: { group:'d-mul', engine:'num', type:'d-mul-nd', chalQ:10, chalTime:T(10,25), wasQ:20,
        label:'(자연수) × (소수)', desc:'자연수처럼 곱하고, 소수의 자릿수만큼 소수점을 찍어요', theme:DTHEME },
  D3: { group:'d-mul', engine:'num', type:'d-mul-11', chalQ:10, chalTime:T(10,35), wasQ:20,
        label:'(소수) × (소수)', desc:'소수 한 자리 × 소수 한 자리 = 소수 두 자리 — 자리가 모자라면 앞에 0을 채워요', theme:DTHEME },
  D4: { group:'d-mul', engine:'num', type:'d-mul-21', chalQ:10, chalTime:T(10,50),
        label:'자릿수가 다른 소수의 곱셈', desc:'두 소수의 소수점 아래 자릿수를 더한 만큼 소수점을 찍어요', theme:DTHEME },
  D5: { group:'d-mul', engine:'num', type:'d-mul-shift', chalQ:10, chalTime:T(10,15), wasQ:20,
        label:'곱의 소수점 위치', desc:'× 10 · 100 · 1000 은 오른쪽으로, × 0.1 · 0.01 · 0.001 은 왼쪽으로', theme:DTHEME },
  D6: { group:'d-mix', engine:'choice', type:'dec-mul', chalQ:10, chalTime:T(10,20), wasQ:20,
        label:'소수의 곱셈 계산하기', desc:'4지선다로 빠르게 풀기 — 소수점 위치가 다른 보기를 조심해요', theme:DTHEME }
};

/* 도형의 넓이 — 모두 숫자 직접 입력. 그림에 길이가 적혀 있고, 단위(cm² · m²)는 답 칸 옆에 미리 적어 둔다(선생님 결정 2026-11-18).
 * 제한시간 단가: 직사각형 25초 · 평행사변형~사다리꼴 40초 · 섞어서 45초 */
const ATHEME = {bg:'bg-teal-50', border:'border-teal-200', hbg:'hover:bg-teal-100', lbl:'text-teal-800', descCls:'text-teal-600'};
const AREA_CONFIGS = {
  A1: { group:'a-area', engine:'num', type:'a-rect',  chalQ:20, chalTime:T(20,25),
        label:'직사각형 · 정사각형의 넓이', desc:'(가로) × (세로) · 정사각형은 (한 변) × (한 변)', theme:ATHEME },
  A2: { group:'a-area', engine:'num', type:'a-para',  chalQ:10, chalTime:T(10,40), wasQ:20,
        label:'평행사변형의 넓이', desc:'(밑변) × (높이) — 높이는 밑변과 수직인 점선이에요', theme:ATHEME },
  A3: { group:'a-area', engine:'num', type:'a-tri',   chalQ:10, chalTime:T(10,40), wasQ:20,
        label:'삼각형의 넓이', desc:'(밑변) × (높이) ÷ 2 — 높이가 삼각형 밖에 있을 때도 있어요', theme:ATHEME },
  A4: { group:'a-area', engine:'num', type:'a-rhom',  chalQ:10, chalTime:T(10,40), wasQ:20,
        label:'마름모의 넓이', desc:'(한 대각선) × (다른 대각선) ÷ 2', theme:ATHEME },
  A5: { group:'a-area', engine:'num', type:'a-trap',  chalQ:10, chalTime:T(10,40), wasQ:20,
        label:'사다리꼴의 넓이', desc:'(윗변 + 아랫변) × (높이) ÷ 2', theme:ATHEME },
  A6: { group:'a-mix',  engine:'num', type:'a-mix',   chalQ:10, chalTime:T(10,45), wasQ:20,
        label:'여러 가지 도형의 넓이', desc:'모양을 보고 알맞은 방법을 골라 넓이를 구해요', theme:ATHEME }
};
/* 5학년 복습 — 4지선다, 한 판 = blueprint 순서대로(단원 순서). 문제 유형(t)은 generator.js · review-gen.js 의 4지선다 생성기.
 * 단원 이름은 2022 개정 교과서(2026 5-1 목차 확인 2026-12-18). 제한시간 = 유형별 단가 합.
 * fullRun: 일찍 통과로 판을 끝내지 않는다(단원별 정답률 때문에 20문제 끝까지) */
const REVIEW_UNITS = {
  R1: ['자연수의 혼합 계산', '약수와 배수', '대응 관계', '약분과 통분', '분수의 덧셈과 뺄셈', '다각형의 둘레와 넓이'],
  R2: ['수의 범위와 어림하기', '분수의 곱셈', '합동과 대칭', '소수의 곱셈', '직육면체', '평균과 가능성']
};
/** 단원 안 주제 — [유형, 주제 이름]. 단원 징검돌 한 판 = 주제마다 5문제씩 차례로 */
const REVIEW_TOPICS = {
  R1: [
    [['r-calc', '괄호 없는 식'], ['r-calc-p', '괄호 있는 식']],
    [['r-gcd', '최대공약수'], ['lcm', '최소공배수'], ['r-fm', '약수·배수 찾기']],
    [['r-corr-table', '대응표 완성'], ['r-corr-rule', '대응 관계 식']],
    [['r-reduce', '약분'], ['common-denom', '통분'], ['r-cmp-frac', '분수의 크기 비교'], ['r-cmp-fd', '분수와 소수 비교']],
    [['diff-add1', '진분수의 덧셈'], ['diff-sub', '진분수의 뺄셈'], ['mixed-add', '대분수의 덧셈'], ['mixed-sub', '대분수의 뺄셈']],
    [['r-perim', '둘레'], ['r-area', '넓이']]
  ],
  R2: [
    [['r-range', '이상·이하·초과·미만'], ['r-round', '올림·버림·반올림']],
    [['frac-mul-nat', '(분수) × (자연수)'], ['nat-mul-frac', '(자연수) × (분수)'], ['frac-mul-frac', '진분수의 곱셈'], ['mixed-mul-mixed', '대분수의 곱셈']],
    [['r-congr', '합동인 도형'], ['r-line-sym', '선대칭도형'], ['r-point-sym', '점대칭도형']],
    [['dec-mul', '소수의 곱셈'], ['r-dec-point', '곱의 소수점 위치']],
    [['r-cuboid-count', '면·모서리·꼭짓점'], ['r-cuboid-view', '겨냥도'], ['r-cuboid-face', '평행한 면·수직인 면']],
    [['r-mean', '평균'], ['r-chance', '일이 일어날 가능성']]
  ]
};
const PER_TOPIC = 5;
const REVIEW_SEC = { 'r-calc': 35, 'r-calc-p': 35, 'r-gcd': 25, 'lcm': 15, 'r-fm': 20, 'r-corr-table': 25, 'r-corr-rule': 25,
  'r-reduce': 20, 'common-denom': 18, 'r-cmp-frac': 30, 'r-cmp-fd': 30,
  'diff-add1': 20, 'diff-sub': 19, 'mixed-add': 26, 'mixed-sub': 26, 'r-perim': 25, 'r-area': 35,
  'r-range': 25, 'r-round': 30, 'frac-mul-nat': 16, 'nat-mul-frac': 16, 'frac-mul-frac': 20, 'mixed-mul-mixed': 35,
  'r-congr': 30, 'r-line-sym': 20, 'r-point-sym': 20, 'dec-mul': 25, 'r-dec-point': 20,
  'r-cuboid-count': 20, 'r-cuboid-view': 20, 'r-cuboid-face': 30, 'r-mean': 40, 'r-chance': 20 };
const bp = rows => [].concat(...rows.map((ts, i) => ts.map(t => ({ u: i + 1, t }))));
/** 1학기 종합(R1, 화면에서 뺌 2026-12-18) 20문제 — 예전 기록용 */
const R1_BP = bp([
  ['r-calc', 'r-calc', 'r-calc-p', 'r-calc-p'],
  ['r-gcd', 'lcm', 'r-fm'],
  ['r-corr-table', 'r-corr-rule'],
  ['r-reduce', 'common-denom', 'r-cmp-frac', 'r-cmp-fd'],
  ['diff-add1', 'diff-sub', 'mixed-add', 'mixed-sub'],
  ['r-perim', 'r-area', 'r-area']
]);
const RTHEME = {bg:'bg-amber-50', border:'border-amber-200', hbg:'hover:bg-amber-100', lbl:'text-amber-800', descCls:'text-amber-600'};
const secOf = b => b.reduce((s, x) => s + REVIEW_SEC[x.t], 0);
const REVIEW_CONFIGS = {
  R1: { group:'r-1', engine:'choice', type:'review', blueprint:R1_BP, units:REVIEW_UNITS.R1, sem:1,
        chalQ:R1_BP.length, chalTime:secOf(R1_BP), open:true, fullRun:true, hints:2,
        label:'1학기 종합', desc:'1학기 6단원을 차례로 — 단원마다 2~4문제', theme:RTHEME, hidden:true }
};
/* 예전 단원 징검돌 R11~R16 · R21~R26 (2026-12-18 ~ 12-20) — 주제마다 5문제. 화면에서 뺐고(hidden) 예전 기록을 읽는 데만 쓴다 */
['R1', 'R2'].forEach(sem => REVIEW_TOPICS[sem].forEach((topics, i) => {
  const blueprint = [].concat(...topics.map(([t, topic]) => Array.from({ length: PER_TOPIC }, () => ({ u: i + 1, t, topic }))));
  REVIEW_CONFIGS[sem + (i + 1)] = { group: sem === 'R1' ? 'r-1' : 'r-2', engine:'choice', type:'review', blueprint,
    units: REVIEW_UNITS[sem], sem: sem === 'R1' ? 1 : 2, unitOnly: i + 1,
    chalQ: blueprint.length, chalTime: secOf(blueprint), open:true, fullRun:true, hints:2,
    label: `${i + 1}단원 ${REVIEW_UNITS[sem][i]}`, desc: topics.map(x => x[1]).join(' · ') + ` — 주제마다 ${PER_TOPIC}문제`, theme:RTHEME, hidden:true };
}));
/* 주제 단계 R1-1 … · R2-1 … (선생님 결정 2026-12-20) — 한 판 = 그 주제 5문제, 5개 다 맞혀야 통과(passWindow: 5 − 0).
 * 문제 위 띠에는 '단원 · 주제'가 보인다. 힌트는 한 판 2번 그대로 */
['R1', 'R2'].forEach(sem => {
  let k = 0;
  REVIEW_TOPICS[sem].forEach((topics, i) => topics.forEach(([t, topic]) => {
    const blueprint = Array.from({ length: PER_TOPIC }, () => ({ u: i + 1, t, topic }));
    REVIEW_CONFIGS[`${sem}-${++k}`] = { group: sem === 'R1' ? 'r-1' : 'r-2', engine:'choice', type:'review', blueprint,
      units: REVIEW_UNITS[sem], sem: sem === 'R1' ? 1 : 2, unitOnly: i + 1, topic,
      chalQ: blueprint.length, chalTime: secOf(blueprint), open:true, fullRun:true, hints:2,
      label: topic, desc: `${i + 1}단원 ${REVIEW_UNITS[sem][i]} — ${PER_TOPIC}문제, 다 맞히면 통과`, theme:RTHEME };
  }));
});
Object.assign(LEVEL_CONFIGS, BASIC_CONFIGS, DMUL_CONFIGS, AREA_CONFIGS, REVIEW_CONFIGS);

/** 계산 연습장(js/scratch.js)을 붙이는 레벨 — 중간 계산을 종이에 적어야 하는데 화면이 대신 보여 주지 않는 레벨.
 *  선생님 승인 2026-11-17: '필요' 20개. 단계 풀이(과정형)는 풀이판이 중간값을 채워 주므로 넣지 않았다.
 *  B5(구구 나눗셈)·그림·자리 옮기기·동분모처럼 암산으로 되는 레벨도 뺐다. */
const SCRATCH_LEVELS = ['B1', 'B2', 'B3', 'B4', 'B6', 'B7', 'B8', 'B9', 'B10',
                        'L9', 'L10', 'L12', 'L14', 'L16', 'L18', 'L21', 'L22', 'L27', 'L32', 'L36',
                        'D1', 'D2', 'D3', 'D4', 'D6',    // 소수의 곱셈(2026-11-18): D5 는 소수점만 옮기면 되어 뺐다
                        'A2', 'A3', 'A4', 'A5', 'A6',    // 도형의 넓이(2026-11-18): A1 은 곱셈 한 번이라 뺐다
                        'L15',   // 대분수의 덧셈 과정(b16) — 선생님 요청 2026-12-18. 과정형 중 처음으로 붙인다
                        'R1', 'R11', 'R12', 'R14', 'R15', 'R16', 'R21', 'R22', 'R24', 'R26'];   // 5학년 복습(2026-12-18): 계산이 있는 단원·종합
// 주제 단계(2026-12-20): 예전에 연습장이 붙던 단원의 주제는 모두 연습장
REVIEW_ORDER.concat(REVIEW2_ORDER).forEach(lv => { const c = LEVEL_CONFIGS[lv]; if (SCRATCH_LEVELS.indexOf(lv.slice(0, 2) + c.unitOnly) !== -1) SCRATCH_LEVELS.push(lv); });
SCRATCH_LEVELS.forEach(lv => { LEVEL_CONFIGS[lv].scratch = true; });

/* ═══ 잠금 ═══
 * 다음 레벨의 '도전 연습'은 이전 레벨을 '통과'해야 열린다.
 *
 * 통과 = 그 레벨 도전에서 가장 최근에 푼 문제들 중 정해진 개수 이상을 맞힘
 *   4지선다 레벨(문제 15~20개): 최근 20문제 중 18개
 *   과정형 레벨(문제 8~10개):   최근 10문제 중 9개
 * 도중에 '그만하기'로 나가도 그때까지 푼 문제는 그대로 남는다.
 * 그래서 한 문제 틀렸다고 그만두고 새로 시작해도 틀린 문제가 사라지지 않는다.
 * (예전 규칙: 한 판을 오답 2개 이하로 완주. 틀리면 그만두고 다시 시작하는 일이 기록의 70%를 차지했다)
 *
 * 한 번 통과한 레벨은 계속 통과로 남는다. 시간은 통과 여부에 넣지 않는다(점수에는 그대로 반영).
 * 자유 연습은 언제나 열려 있고 통과 계산에 들어가지 않는다.
 */
function allowedWrong(level) { return (LEVEL_CONFIGS[level].chalQ <= 10) ? 1 : 2; }

/** 통과 판정에 쓰는 '최근 문제' 창 — { size: 보는 문제 수, need: 맞혀야 하는 개수 }
 *  기초 레벨(판 안 규칙)은 한 판의 문제 수 그대로: 20문제 중 18개, 10문제 중 9개 */
function passWindow(level) {
  if (isRunRule(level)) { const size = LEVEL_CONFIGS[level].chalQ; return { size, need: size - allowedWrong(level) }; }
  // 복습(R…)은 판 길이가 10·15·20 — 최근 한 판 길이만큼 보고 10문제마다 1개까지 틀려도 통과
  if (LEVEL_CONFIGS[level].type === 'review') { const size = LEVEL_CONFIGS[level].chalQ; return { size, need: size - Math.floor(size / 10) }; }
  const size = (LEVEL_CONFIGS[level].chalQ <= 10) ? 10 : 20;
  return { size, need: size - allowedWrong(level) };
}

/* ═══ 기초 레벨은 '한 판 안' 규칙 (선생님 결정 2026-11-17 — 완전 숙달) ═══
 * 여러 판을 이어 붙이지 않는다. 한 판에서
 *   20문제 레벨: 18개 맞히면 그 자리에서 통과 · 3개 틀리면 바로 끝나고 '다시 하기'
 *   10문제 레벨(B3·B4·B7·B8·B9·B10): 9개 맞히면 통과 · 2개 틀리면 바로 다시 하기
 */
function isRunRule(level) { return Object.prototype.hasOwnProperty.call(BASIC_CONFIGS, level); }   // 기초만 (복습도 열려 있지만 최근 창 규칙)
/** 한 판에서 이만큼 틀리면 판이 끝난다 (기초 레벨만) */
function failAt(level) { return allowedWrong(level) + 1; }
function windowCorrect(recent) { return (recent || []).reduce((n, v) => n + (v ? 1 : 0), 0); }
function windowPassed(level, recent) { return windowCorrect(recent) >= passWindow(level).need; }
/** 기초 한 판 판정. 판이 지금 문제 수보다 길면 예전에 더 긴 판으로 푼 기록이다
 *  (B3: 2026-11-19 20문제 → 10문제). 그런 판은 그때 규칙(20문제 중 18개)으로 본다 —
 *  안 그러면 예전에 '다시 하기'로 끝난 판(예: 9개 맞히고 3개 틀림)이 새 기준 9개로 통과가 돼 버린다. */
function runPassed(level, run) {
  if (run.length <= LEVEL_CONFIGS[level].chalQ) return windowPassed(level, run);
  return windowCorrect(run) >= 20 - 2;
}
/** 교사 화면 'n/□'의 분모 — 예전 긴 판이 가장 최근 판이면 20으로 보여 준다 */
function shownSize(level, run) {
  const size = passWindow(level).size;
  return (isRunRule(level) && run && run.length > size) ? 20 : size;
}

/** 예전 규칙의 통과 점수 — 문제별 정오(seq)가 없는 예전 기록에만 쓴다 */
/* 점수만 있는 예전 기록(seq 없음)의 통과 점수. 20문제였다가 10문제로 줄인 레벨(wasQ)은 예전 기록이 20문제 판이므로
 * 그때 기준(오답 2개까지 = 만점 − 4)을 그대로 쓴다 — 안 그러면 예전에 통과한 기록이 문제 수를 줄였다고 통과가 아니게 된다 */
function unlockThreshold(level) {
  const cfg = LEVEL_CONFIGS[level], q = (cfg && cfg.wasQ) || (cfg && cfg.chalQ) || 20;
  return LEVEL_MAX[level] - (q <= 10 ? 1 : 2) * 2;
}

const SEQ_RE = /^[01]{1,400}$/;

/** 한 학생의 기록 → { passed: {레벨: true}, recent: {레벨: [1,0,1,...]} }
 *  - seq(문제별 정오, '1101…')가 있는 도전·중도 포기 기록: 시간 순서대로 이어 붙여 최근 창으로 판정
 *  - seq 가 없는 예전 기록: 예전 규칙(완주한 판의 점수가 통과 점수 이상)으로 판정 → 이미 통과한 레벨은 그대로 인정
 *  scoreOf(r) 는 점수로 인정되는 기록이면 점수를, 아니면 null 을 돌려주는 함수(db.js)
 */
function computeProgress(rows, scoreOf) {
  const passed = {}, recent = {}, seen = {};
  (rows || []).slice().sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach(r => {
    const lv = r && r.level;
    if (!LEVEL_CONFIGS[lv]) return;
    if (r.mode !== 'challenge' && r.mode !== 'aborted') return;
    seen[lv] = true;
    if (typeof r.seq === 'string' && SEQ_RE.test(r.seq) && isRunRule(lv)) {
      // 기초: 판마다 따로 판정. 레벨 화면 막대에는 가장 최근 판을 보여 준다
      const run = recent[lv] = [...r.seq].map(c => (c === '1' ? 1 : 0));
      if (!passed[lv] && runPassed(lv, run)) passed[lv] = true;
    } else if (typeof r.seq === 'string' && SEQ_RE.test(r.seq)) {
      // wasQ: 20문제였다가 10문제로 줄인 레벨(2026-11-19 D3·A2~A6, 2026-12-20 L24·L29·L34·D1·D2·D5·D6). 예전 20문제 판은 그때 규칙(최근 20문제 중 18개)으로 본다 —
      // 안 그러면 예전 판의 마지막 10문제만 보고 지난 기록이 새로 통과가 돼 버린다. 화면 막대는 맨 끝에서 지금 창 크기로 자른다
      const cfg = LEVEL_CONFIGS[lv], old = !!(cfg.wasQ && r.seq.length > cfg.chalQ);
      const w = old ? { size: 20, need: 18 } : passWindow(lv);
      const h = recent[lv] = recent[lv] || [];
      for (let i = 0; i < r.seq.length; i++) {
        h.push(r.seq[i] === '1' ? 1 : 0);
        if (h.length > Math.max(20, w.size)) h.shift();
        if (!passed[lv] && windowCorrect(h.slice(-w.size)) >= w.need) passed[lv] = true;
      }
    } else if (r.seq === undefined || r.seq === null) {
      const s = scoreOf ? scoreOf(r) : null;
      if (s !== null && s >= unlockThreshold(lv)) passed[lv] = true;
    }
  });
  // 나중에 끼워 넣은 레벨: 그 뒤 레벨을 이미 통과한 학생은 통과로 인정 (아래 applyBackfillPass 와 같은 취지)
  BACKFILLED_LEVELS.forEach(lv => {
    if (passed[lv]) return;
    const idx = LEVEL_ORDER.indexOf(lv);
    if (Object.keys(passed).some(l => LEVEL_ORDER.indexOf(l) > idx)) passed[lv] = true;
  });
  Object.keys(recent).forEach(lv => { if (!isRunRule(lv)) recent[lv] = recent[lv].slice(-passWindow(lv).size); });
  return { passed, recent };
}

function isLevelUnlocked(level, passed) {
  const cfg = LEVEL_CONFIGS[level];
  if (cfg && cfg.open) return true;                // 기초 트랙은 항상 열림
  const prev = prevInTrack(level);
  if (!prev) return true;                          // 트랙의 첫 레벨(L1)은 항상 열림
  return !!(passed && passed[prev]);
}
function getPrevLevelInfo(level, progress) {
  if (LEVEL_CONFIGS[level] && LEVEL_CONFIGS[level].open) return null;
  const prev = prevInTrack(level);
  if (!prev) return null;
  const w = passWindow(prev);
  return { level: prev, size: w.size, need: w.need, correct: windowCorrect(progress && progress.recent && progress.recent[prev]) };
}

/* ═══ 나중에 끼워 넣은 레벨의 '통과 인정' ═══
 * L9-2 는 L9 와 L10 사이에 나중에 넣은 레벨이다. 그 전에 이미 L10 이후로 넘어간 학생은
 * L9-2 를 풀 기회가 없었는데도 L10 도전이 잠겨 버린다.
 * 그래서 L9-2 를 통과하지 못했더라도 그 뒤 레벨 점수가 하나라도 있으면 L9-2 를 만점으로 인정한다.
 * (지금은 L9-2 를 통과해야 L10 도전이 열리므로 새로 시작하는 학생에게는 해당되지 않는다)
 * 여기서는 랭킹 합계용 점수(best)를 채우고, 잠금 해제용 통과 여부는 computeProgress 가 같은 방식으로 채운다.
 */
const BACKFILLED_LEVELS = ['L9-2'];

function applyBackfillPass(best) {
  BACKFILLED_LEVELS.forEach(lv => {
    if ((best[lv] || 0) >= unlockThreshold(lv)) return;
    const idx = LEVEL_ORDER.indexOf(lv);
    if (Object.keys(best).some(l => LEVEL_ORDER.indexOf(l) > idx)) best[lv] = LEVEL_MAX[lv];
  });
  return best;
}

/* ═══ 점수 계산 ═══
 * 만점에서 오답 2점씩 차감. 제한시간의 80%를 넘기면 최대 10점까지 서서히 감점,
 * 제한시간을 초과하면 추가 감점. (4지선다 도전의 오답 +10초 페널티는 duration에 이미 반영됨)
 */
function calculateScore(d) {
  if (PRACTICE_MODES.indexOf(d.mode) !== -1) return null;

  const incorrect = Number(d.incorrect) || 0;
  const duration  = Number(d.durationSec) || 0;
  const timeLimit = Number(d.timeLimit) || 0;
  const maxScore  = LEVEL_MAX[d.level] || 85;
  const isOvertime = d.isOvertime === true || d.resultStatus === 'failed_overtime';

  let score = maxScore - incorrect * 2;

  if (timeLimit > 0) {
    const pt = timeLimit * 0.8;
    if (duration > pt && duration <= timeLimit) score -= ((duration - pt) / (timeLimit - pt)) * 10;
    else if (duration > timeLimit) score -= 10;
  }
  if (isOvertime && timeLimit > 0) {
    const over = Math.max(0, duration - timeLimit);
    score -= 12 + Math.min(3, (over / timeLimit) * 12);
  }
  return parseFloat(Math.min(maxScore, Math.max(0, score)).toFixed(1));
}

function buildScoreOutcome(d) {
  const s = calculateScore(d);
  if (s === null) return { displayScore: null, recordedScore: null, scoreRecorded: false, message: '연습 모드는 점수가 기록되지 않습니다.' };
  return { displayScore: s, recordedScore: s, scoreRecorded: true, message: '점수가 기록되었습니다.' };
}

/* ═══ 기초 트랙 시작점 (교사 화면 설정 → 반 문서 classes/{code}.basicStart) ═══
 * 한 줄에 한 학생: '번호 뺄셈 곱셈 나눗셈 묶음'  예) 3 B1 B2 B6 가
 *   뺄셈 B1 · 곱셈 B2~B4 · 나눗셈 B5~B8 중 시작할 레벨, 그 줄을 이미 통과했으면 '-' (또는 '통과')
 *   묶음(가·나·다·라)은 '오늘 할 것' 순서를 정한다 — 가: B3 통과 전까지 기초만 · 나: 기초 먼저 · 다·라(또는 없음): 분수 먼저
 *   '#' 뒤는 메모로 무시한다. 학생 이름은 쓰지 않는다(번호만).
 */
const START_LINES = ['sub', 'mul', 'div'];
function parseBasicStart(text) {
  const map = {}, errors = [];
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const t = line.split(/[\s,]+/);
    const no = t[0];
    if (!/^\d{1,3}$/.test(no)) { errors.push(`${i + 1}째 줄: 번호가 숫자가 아니에요`); return; }
    if (t.length < 4) { errors.push(`${i + 1}째 줄: 뺄셈·곱셈·나눗셈 시작점 3개가 필요해요`); return; }
    const e = {};
    for (let k = 0; k < 3; k++) {
      const v = t[k + 1].toUpperCase().replace('통과', '-');
      const line = START_LINES[k];
      if (v !== '-' && BASIC_LINES[line].indexOf(v) === -1) {
        errors.push(`${i + 1}째 줄: '${t[k + 1]}' 는 ${['뺄셈(B1)', '곱셈(B2~B4)', '나눗셈(B5~B8)'][k]} 레벨이 아니에요`); return;
      }
      e[line] = v;
    }
    if (t[4]) {
      if (['가', '나', '다', '라'].indexOf(t[4]) === -1) { errors.push(`${i + 1}째 줄: 묶음은 가·나·다·라 중 하나예요`); return; }
      e.g = t[4];
    }
    map[String(Number(no))] = e;
  });
  return { map, errors };
}
/** 시작점 앞이거나 '-'(통과)로 정한 줄의 레벨인가. start = basicStart[번호] (없으면 false) */
function basicSkipped(start, lv) {
  if (!start) return false;
  const line = Object.keys(BASIC_LINES).find(k => BASIC_LINES[k].indexOf(lv) !== -1);
  if (!line || line === 'fm') return false;
  const st = start[line];
  if (st === '-') return true;
  const list = BASIC_LINES[line];
  return list.indexOf(st) > list.indexOf(lv);
}
/** 기초 트랙에서 다음에 할(아직 통과 못 한) 레벨. 뺄셈 → 곱셈 → 나눗셈 → 약수와 배수 순.
 *  시작점이 없으면 각 줄의 처음부터 본다. 다 통과했으면 null */
function nextBasicLevel(start, passed) {
  return BASIC_ORDER.find(lv => !(passed && passed[lv]) && !basicSkipped(start, lv)) || null;
}
function formatBasicStart(map) {
  return Object.keys(map || {}).sort((a, b) => Number(a) - Number(b))
    .map(no => { const e = map[no]; return [no, e.sub, e.mul, e.div, e.g || ''].join(' ').trim(); }).join('\n');
}

/* ═══ 학생 화면에 보이는 트랙 (선생님 결정 2026-11-20) ═══
 * 지금 푸는 트랙 하나만 보인다. 순서: a 기초 연산 → b 분수·소수 기초 → c 분수의 곱셈 → d 소수의 곱셈 → e 도형의 넓이.
 * 통과 못 한 레벨이 남은 첫 트랙이 '지금'. 기초는 시작점(basicStart)을 따른다.
 * 모든 트랙을 끝냈으면 null — 그때는 전부 보여 다시 풀 수 있게 한다. */
function currentTrack(start, passed) {
  if (nextBasicLevel(start, passed || {})) return 'basic';
  return TRACK_KEYS.find(t => !TRACKS[t].open && TRACKS[t].levels.some(lv => !(passed && passed[lv]))) || null;
}
/** 그 트랙에서 지금 할 레벨 — 기초는 시작점 규칙, 나머지는 아직 통과 못 한 레벨 중 열린 첫 레벨 */
function nextInTrackFor(track, start, passed) {
  if (!track) return null;
  if (track === 'basic') return nextBasicLevel(start, passed || {});
  return TRACKS[track].levels.find(lv => !(passed && passed[lv]) && isLevelUnlocked(lv, passed)) || null;
}

/* ═══ 오늘 목표 (선생님 결정 2026-11-24) ═══
 * 학급 관리 사이트(classcheckprogram mathpractice.js judgeHitDay)의 '오늘 했다'와 같은 기준이다.
 *   - 오늘 할 레벨은 어제까지의 통과 기록으로 정한다(기초 먼저 → 지금 트랙의 열린 첫 레벨).
 *   - 그 레벨을 오늘 통과하면 목표 달성.
 *   - 아니면, 그날 그 레벨을 푼 문제(도전·중도 포기·일찍 통과, 시간 순서로 이어 붙임)의
 *     연속 창(20 또는 10문제) 안에서 가장 많이 맞힌 개수가, 그 레벨을 마지막으로 푼 날보다 1개 이상 많으면 달성.
 *   - 그 레벨을 처음 푸는 날이면 창 크기만큼(20 또는 10문제) 풀면 달성.
 *   - 복습(6·7구역) 단계를 오늘 처음 통과해도 달성(선생님 요청 2026-12-24). 이미 통과한 복습을 다시 푼 것은 세지 않는다.
 *   창 크기가 다른 날(문제 수를 줄이기 전 예전 긴 판을 푼 날)끼리는 비교하지 않는다.
 *   어느 한쪽 규칙을 바꾸면 다른 쪽도 같이 바꿔야 한다.
 */
function bestWindowCount(seq, size) {
  if (seq.length <= size) return windowCorrect([...seq].map(c => (c === '1' ? 1 : 0)));
  let n = 0, best = 0;
  for (let i = 0; i < seq.length; i++) {
    n += seq[i] === '1' ? 1 : 0;
    if (i >= size) n -= seq[i - size] === '1' ? 1 : 0;
    if (i >= size - 1 && n > best) best = n;
  }
  return best;
}
/** 한 레벨의 날짜별 {c: 연속 창 최고 맞힌 개수, n: 푼 문제 수, s: 창 크기} */
function hitsByDate(rows, level) {
  const cfg = LEVEL_CONFIGS[level], seqs = {}, old = {};
  (rows || []).filter(r => r && r.level === level && r.dateKey && (r.mode === 'challenge' || r.mode === 'aborted')
    && typeof r.seq === 'string' && SEQ_RE.test(r.seq))
    .sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : (a.ts || 0) - (b.ts || 0)))
    .forEach(r => {
      seqs[r.dateKey] = (seqs[r.dateKey] || '') + r.seq;
      if ((isRunRule(level) || cfg.wasQ) && r.seq.length > cfg.chalQ) old[r.dateKey] = true;
    });
  const out = {};
  Object.keys(seqs).forEach(d => {
    const s = old[d] ? 20 : passWindow(level).size;
    out[d] = { c: bestWindowCount(seqs[d], s), n: seqs[d].length, s };
  });
  return out;
}
/** 오늘 목표 문구 (선생님 결정 2026-11-25): '1판 n개 이상 정답'.
 *  한 판 문제 수가 판정 창보다 적은 레벨(8문제 → 창 10, 15문제 → 창 20)은 한 판으로는 n개를 못 채워서 '이어 푼 10문제에서'로 쓴다.
 *  bold 면 n개를 굵게 */
function goalText(level, n, bold) {
  const num = bold ? `<b>${n}개</b>` : `${n}개`;
  const w = passWindow(level);
  return LEVEL_CONFIGS[level].chalQ >= w.size ? `1판 ${num} 이상 정답` : `이어 푼 ${w.size}문제에서 ${num} 이상 정답`;
}
/** 오늘 목표. rows = 이 학생 기록 전부, start = basicStart[번호], today = 'YYYY-MM-DD'
 *  → null(모든 레벨 끝) | { level, size, need, done, passed, review, first, goal, best, solved, prev, prevDate }
 *    review: 오늘 처음 통과한 복습 레벨 이름들(없으면 빈 배열) */
function todayGoal(rows, start, today, scoreOf) {
  const before = (rows || []).filter(r => r && r.dateKey && r.dateKey < today);
  const passedBefore = computeProgress(before, scoreOf).passed;
  const level = nextInTrackFor(currentTrack(start, passedBefore), start, passedBefore);
  if (!level) return null;
  const w = passWindow(level);
  const g = { level, size: w.size, need: w.need, passed: false, done: false, review: [], first: false, goal: 0, best: 0, solved: 0, prev: null, prevDate: '' };
  const hits = hitsByDate(rows, level), now = hits[today];
  if (now) { g.best = now.c; g.solved = now.n; }
  const prevDate = Object.keys(hits).filter(d => d < today && hits[d].s === w.size).sort().pop();
  if (prevDate) {
    g.prev = hits[prevDate].c; g.prevDate = prevDate;
    g.goal = Math.min(g.prev + 1, w.size);
    g.done = !!now && now.c > g.prev;
  } else {
    g.first = true; g.goal = w.size;
    g.done = !!now && now.n >= w.size;
  }
  const passedNow = computeProgress(rows, scoreOf).passed;
  if (passedNow[level]) g.passed = g.done = true;   // 오늘 통과 (점수 없는 일찍 통과 포함)
  g.review = Object.keys(passedNow).filter(lv => LEVEL_CONFIGS[lv].type === 'review' && !passedBefore[lv]);
  if (g.review.length) g.done = true;               // 오늘 복습 단계를 처음 통과
  return g;
}

function getLevelLabel(lv) { return levelName(lv); }

window.Levels = {
  LEVEL_ORDER, BASIC_LINES, BASIC_ORDER, DMUL_ORDER, AREA_ORDER, REVIEW_ORDER, REVIEW2_ORDER, REVIEW_UNITS, REVIEW_TOPICS, REVIEW_SEC, TRACKS, TRACK_KEYS, ALL_LEVELS, SCRATCH_LEVELS,
  trackOf, levelName, prevInTrack, nextInTrack, currentTrack, nextInTrackFor, isRunRule, shownSize, failAt, parseBasicStart, formatBasicStart, basicSkipped, nextBasicLevel, LEVEL_MAX, LEVEL_CONFIGS, GROUP_LABELS, PRACTICE_MODES, allowedWrong, unlockThreshold,
  passWindow, windowCorrect, windowPassed, computeProgress, todayGoal, goalText,
  isLevelUnlocked, getPrevLevelInfo, calculateScore, buildScoreOutcome, getLevelLabel,
  applyBackfillPass
};
