/* avatar.js — 내 캐릭터(생김새) · 그리기만 담는다. 저장·읽기는 db.js (wallet/{번호}.look)
 *
 * 선생님 결정 (2026-12-17)
 *   - 캐릭터 기본 설정을 붙인다(v70 '수학 섬 탐험'에서 생김새 고르기만 가져옴). 팀·PIN 은 없음.
 *   - 저장은 작은 숫자 7개뿐: { skin, face, hair, hairColor, eyes, mouth, outfit }. 이름·글자는 저장하지 않는다.
 *   - 그림은 SVG 도형으로 그려 파일을 가볍게 한다(크롬북). 별명은 다음 PR(C2).
 */
(() => {
const SKINS = ['#FFE3CC', '#F6C9A4', '#E3A87C', '#C98B5E', '#9C6644', '#6F4A33'];
const HAIR_COLORS = ['#2B2220', '#5A3A24', '#8B5A2B', '#C98A3D', '#E8C36A', '#B04A3A', '#4F6BD8', '#8E5CC9'];
const OUTFITS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#0EA5E9', '#64748B'];

/** 고르는 칸 — 화면 순서대로. n = 고를 수 있는 개수 */
const PARTS = [
  { key: 'skin', label: '피부색', n: SKINS.length, color: i => SKINS[i] },
  { key: 'face', label: '얼굴', n: 4 },
  { key: 'hair', label: '머리 모양', n: 6 },
  { key: 'hairColor', label: '머리 색', n: HAIR_COLORS.length, color: i => HAIR_COLORS[i] },
  { key: 'eyes', label: '눈', n: 5 },
  { key: 'mouth', label: '입', n: 5 },
  { key: 'outfit', label: '옷 색', n: OUTFITS.length, color: i => OUTFITS[i] }
];
const KEYS = PARTS.map(p => p.key);
const DEFAULT_LOOK = { skin: 1, face: 0, hair: 0, hairColor: 1, eyes: 0, mouth: 0, outfit: 0 };

/** 저장된 값 → 범위 안의 정수만 남긴다. 칸이 하나도 없으면 null(아직 안 만듦) */
function normalize(v) {
  if (!v || typeof v !== 'object') return null;
  if (!KEYS.some(k => v[k] != null)) return null;
  const out = {};
  PARTS.forEach(p => {
    const n = Math.floor(Number(v[p.key]));
    out[p.key] = Number.isFinite(n) && n >= 0 && n < p.n ? n : DEFAULT_LOOK[p.key];
  });
  return out;
}

/* ── 그리기 (viewBox 0 0 100 100, 머리 중심 50,44) ── */
function facePath(i) {
  switch (i) {
    case 1: return '<ellipse cx="50" cy="45" rx="21" ry="26"/>';                        // 갸름
    case 2: return '<rect x="27" y="21" width="46" height="47" rx="17"/>';               // 네모
    case 3: return '<ellipse cx="50" cy="46" rx="26" ry="22"/>';                         // 넓적
    default: return '<circle cx="50" cy="45" r="24"/>';                                  // 동그라미
  }
}
/** 머리카락 — 뒤(얼굴 뒤)와 앞(이마 위) 두 겹 */
function hairParts(i, c) {
  const f = `fill="${c}"`;
  switch (i) {
    case 1: return { back: '', front: `<path ${f} d="M25 44 Q25 16 50 16 Q75 16 75 44 Q72 30 50 30 Q28 30 25 44Z"/>` };                // 바가지
    case 2: return { back: '', front: `<path ${f} d="M26 38 L30 18 L38 28 L44 12 L51 26 L58 12 L63 27 L71 17 L74 38 Q62 27 50 27 Q37 27 26 38Z"/>` };   // 뾰족
    case 3: return { back: `<path ${f} d="M22 46 Q20 14 50 14 Q80 14 78 46 L80 78 Q66 72 64 60 L36 60 Q34 72 20 78Z"/>`,
                     front: `<path ${f} d="M26 40 Q30 17 50 17 Q70 17 74 40 Q64 26 50 28 Q36 26 26 40Z"/>` };                            // 긴 머리
    case 4: return { back: `<circle ${f} cx="24" cy="30" r="9"/><circle ${f} cx="76" cy="30" r="9"/>`,
                     front: `<path ${f} d="M26 40 Q28 17 50 17 Q72 17 74 40 Q64 25 50 26 Q36 25 26 40Z"/>` };                             // 양 갈래
    case 5: return { back: '', front: `<path ${f} d="M30 32 Q34 19 50 19 Q66 19 70 32 Q60 26 50 26 Q40 26 30 32Z"/>` };                // 짧게 깎은
    default: return { back: '', front: `<path ${f} d="M26 40 Q26 17 50 17 Q74 17 74 40 Q70 30 60 28 Q56 34 46 30 Q36 28 26 40Z"/>` };   // 기본(앞머리)
  }
}
function eyesSVG(i) {
  const ink = '#2B2220';
  switch (i) {
    case 1: return `<path d="M38 46 Q42 41 46 46 M54 46 Q58 41 62 46" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;    // 웃는 눈
    case 2: return `<circle cx="42" cy="45" r="4.6" fill="${ink}"/><circle cx="58" cy="45" r="4.6" fill="${ink}"/>` +
                   `<circle cx="43.5" cy="43.5" r="1.6" fill="#fff"/><circle cx="59.5" cy="43.5" r="1.6" fill="#fff"/>`;                       // 반짝 큰 눈
    case 3: return `<path d="M38 44 Q42 49 46 44 M54 44 Q58 49 62 44" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;    // 졸린 눈
    case 4: return `<circle cx="42" cy="45" r="2.6" fill="${ink}"/><circle cx="58" cy="45" r="2.6" fill="${ink}"/>` +
                   `<g stroke="${ink}" stroke-width="2" fill="none"><circle cx="42" cy="45" r="7"/><circle cx="58" cy="45" r="7"/><path d="M49 45 H51"/></g>`;  // 안경
    default: return `<circle cx="42" cy="45" r="2.8" fill="${ink}"/><circle cx="58" cy="45" r="2.8" fill="${ink}"/>`;                               // 점 눈
  }
}
function mouthSVG(i) {
  const ink = '#2B2220';
  switch (i) {
    case 1: return `<path d="M42 55 Q50 66 58 55 Z" fill="#B4453A" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>`;   // 활짝
    case 2: return `<ellipse cx="50" cy="58" rx="3.6" ry="4.2" fill="#B4453A" stroke="${ink}" stroke-width="1.6"/>`;                 // 오
    case 3: return `<path d="M44 58 H56" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;                                 // 일자
    case 4: return `<path d="M43 56 Q50 62 57 56" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>` +
                   `<path d="M51 59 Q55 66 58 59" fill="#F0857A"/>`;                                                                  // 메롱
    default: return `<path d="M43 56 Q50 62 57 56" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;           // 웃음
  }
}

/** look → SVG 문자열. 값이 비어 있으면 기본 생김새로 그린다 */
function svg(look, size) {
  const v = normalize(look) || DEFAULT_LOOK, s = size || 96;
  const skin = SKINS[v.skin], hc = HAIR_COLORS[v.hairColor], oc = OUTFITS[v.outfit], hair = hairParts(v.hair, hc);
  return `<svg viewBox="0 0 100 100" width="${s}" height="${s}" role="img" aria-label="내 캐릭터" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 100 Q18 74 50 72 Q82 74 82 100Z" fill="${oc}"/>
    <path d="M42 72 Q50 80 58 72" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.4"/>
    ${hair.back}
    <g fill="${skin}">${facePath(v.face)}<circle cx="${v.face === 3 ? 23 : 26}" cy="47" r="4.5"/><circle cx="${v.face === 3 ? 77 : 74}" cy="47" r="4.5"/></g>
    ${hair.front}
    <circle cx="37" cy="53" r="3.4" fill="#F28B82" opacity=".45"/><circle cx="63" cy="53" r="3.4" fill="#F28B82" opacity=".45"/>
    ${eyesSVG(v.eyes)}${mouthSVG(v.mouth)}
  </svg>`;
}

/** 서버에 보낼 값 — 정수 7개만 */
function toSave(look) { return normalize(look) || Object.assign({}, DEFAULT_LOOK); }

/** 바꿀 수 있나 — 처음 만들기는 언제나, 바꾸기는 '오늘 목표' 달성 뒤(수학이 먼저, 꾸미기에 시간이 새지 않게).
 *  goal = Levels.todayGoal 결과. null 이면(모든 레벨을 끝냄) 언제나 바꿀 수 있다. rowsKnown=false(기록을 못 읽음)면 바꾸기 막음 */
function canEdit(hasLook, goal, rowsKnown) {
  if (!hasLook) return true;
  if (!rowsKnown) return false;
  return !goal || !!(goal.done || goal.passed);
}

window.Avatar = { PARTS, KEYS, DEFAULT_LOOK, normalize, svg, toSave, canEdit };
})();
