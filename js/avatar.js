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
  { key: 'eyes', label: '눈', n: 6 },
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

/* ── 그리기 (viewBox 0 0 100 100, 머리 중심 50,40 · 반지름 25) ──
 * 2026-12-17 선생님 "너무 허접해" → 외곽선·명암·하이라이트를 넣은 2등신 그림체로 다시 그림. 저장 값(칸·개수)은 그대로. */
function shade(hex, f) {   // f<0 어둡게, f>0 밝게 (-1~1)
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
  const m = c.map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
  return '#' + m.map(v => v.toString(16).padStart(2, '0')).join('');
}
const INK = '#3A2A24';
function faceShape(i, fill, line) {
  const a = `fill="${fill}" stroke="${line}" stroke-width="1.6"`;
  switch (i) {
    case 1: return `<path ${a} d="M50 14 C66 14 74 26 74 40 C74 56 63 68 50 68 C37 68 26 56 26 40 C26 26 34 14 50 14Z"/>`;   // 갸름(달걀)
    case 2: return `<path ${a} d="M30 18 C38 14 62 14 70 18 C76 22 76 30 76 42 C76 56 66 66 50 66 C34 66 24 56 24 42 C24 30 24 22 30 18Z"/>`;   // 네모
    case 3: return `<path ${a} d="M50 16 C68 16 78 26 78 40 C78 54 66 64 50 64 C34 64 22 54 22 40 C22 26 32 16 50 16Z"/>`;   // 넓적
    default: return `<circle ${a} cx="50" cy="40" r="25"/>`;                                                                  // 동그라미
  }
}
/** 머리카락 — back(얼굴 뒤) · front(이마 위) · shine(하이라이트) */
function hairParts(i, c) {
  const line = shade(c, -0.4), hi = shade(c, 0.45);
  const a = `fill="${c}" stroke="${line}" stroke-width="1.6" stroke-linejoin="round"`;
  const shine = d => `<path d="${d}" fill="none" stroke="${hi}" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>`;
  switch (i) {
    case 1: return { back: '',                                                                                     // 바가지
      front: `<path ${a} d="M23 45 C21 17 38 9 50 9 C62 9 79 17 77 45 L73.5 45 C73 35 68 30 50 30 C32 30 27 35 26.5 45Z"/>`, shine: shine('M34 18 Q42 13 50 13') };
    case 2: return { back: '',                                                                                     // 뾰족
      front: `<path ${a} d="M24 41 L20 25 L31 27 L28 13 L41 19 L47 5 L55 17 L68 9 L68 23 L80 22 L76 41 C71 31 61 27 50 28 C39 27 29 31 24 41Z"/>`, shine: shine('M38 21 Q44 17 50 18') };
    case 3: return {                                                                                               // 긴 머리
      back: `<path ${a} d="M22 42 C20 14 38 8 50 8 C62 8 80 14 78 42 L81 80 C73 84 66 78 66 66 L34 66 C34 78 27 84 19 80Z"/>`,
      front: `<path ${a} d="M25 41 C24 20 37 12 50 12 C63 12 76 20 75 41 C70 31 62 26 52 27 C46 31 38 31 33 29 C29 32 26 36 25 41Z"/>`, shine: shine('M35 19 Q43 14 52 15') };
    case 4: return {                                                                                               // 양 갈래
      back: `<circle ${a} cx="21" cy="27" r="9"/><circle ${a} cx="79" cy="27" r="9"/>` +
            `<circle cx="27" cy="31" r="2.6" fill="#F472B6"/><circle cx="73" cy="31" r="2.6" fill="#F472B6"/>`,
      front: `<path ${a} d="M25 41 C24 19 37 12 50 12 C63 12 76 19 75 41 C70 30 60 26 50 28 C40 26 30 30 25 41Z"/><path d="M50 13 V27" stroke="${line}" stroke-width="1.4"/>`,
      shine: shine('M35 20 Q41 15 46 15') + shine('M55 15 Q60 15 65 20') };
    case 5: return { back: '',                                                                                     // 짧게 깎은
      front: `<path ${a} d="M26 36 C27 19 39 13 50 13 C61 13 73 19 74 36 C67 28 59 25 50 25 C41 25 33 28 26 36Z"/>`, shine: shine('M37 19 Q44 16 51 16') };
    default: return { back: '',                                                                                    // 기본(옆 가르마)
      front: `<path ${a} d="M24 43 C21 19 37 10 51 10 C67 11 80 21 76 43 C73 34 67 28 59 27 C55 33 45 35 36 31 C31 34 27 38 24 43Z"/>`, shine: shine('M36 18 Q45 13 54 14') };
  }
}
function eyesSVG(i, brow) {
  const browL = `<path d="M37 33 Q41 30.5 45 33 M55 33 Q59 30.5 63 33" stroke="${brow}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const dot = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="4.4" fill="${INK}"/><circle cx="${x + 1.2}" cy="${y - 1.6}" r="1.4" fill="#fff"/><circle cx="${x - 1}" cy="${y + 1.6}" r=".7" fill="#fff"/>`;
  const happy = x => `<path d="M${x - 4} 43 Q${x} 38 ${x + 4} 43" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  switch (i) {
    case 1: return browL + happy(41) + happy(59);                                                                     // 웃는 눈
    case 2: return browL + [41, 59].map(x => `<ellipse cx="${x}" cy="42" rx="4.6" ry="5.4" fill="#fff" stroke="${INK}" stroke-width="1.2"/>` +   // 큰 눈
      `<circle cx="${x}" cy="42.6" r="3.6" fill="#7A4A2A"/><circle cx="${x}" cy="42.6" r="1.9" fill="${INK}"/><circle cx="${x + 1.3}" cy="41" r="1.2" fill="#fff"/>`).join('');
    case 3: return browL + [41, 59].map(x => `<path d="M${x - 4} 41 Q${x} 46 ${x + 4} 41Z" fill="${INK}"/><path d="M${x - 4.5} 41 H${x + 4.5}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`).join('');   // 졸린 눈
    case 4: return browL + dot(41, 42) + happy(59);                                                                   // 윙크
    case 5: return browL + dot(41, 42) + dot(59, 42) +                                                                // 안경
      `<g stroke="${INK}" stroke-width="1.8" fill="#fff" fill-opacity=".25"><circle cx="41" cy="42" r="7"/><circle cx="59" cy="42" r="7"/></g><path d="M48 41 Q50 39.5 52 41" stroke="${INK}" stroke-width="1.8" fill="none"/>`;
    default: return browL + dot(41, 42) + dot(59, 42);                                                                // 반짝 눈
  }
}
function mouthSVG(i) {
  switch (i) {
    case 1: return `<path d="M43 52 Q50 52 57 52 Q56 61 50 61 Q44 61 43 52Z" fill="#8E2F2A" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` +
                   `<path d="M46 58 Q50 55.5 54 58 Q52 60.6 50 60.6 Q48 60.6 46 58Z" fill="#F0857A"/><path d="M44.5 52.6 H55.5" stroke="#fff" stroke-width="1.6"/>`;   // 활짝
    case 2: return `<ellipse cx="50" cy="55" rx="3.2" ry="3.8" fill="#8E2F2A" stroke="${INK}" stroke-width="1.4"/>`;                 // 오
    case 3: return `<path d="M44 53 Q47 56.5 50 53 Q53 56.5 56 53" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;   // 고양이 입
    case 4: return `<path d="M44 53 Q50 58 56 53" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>` +
                   `<path d="M50 55.4 Q50.5 61 54 60.5 Q56.5 59.5 55 55" fill="#F0857A" stroke="${INK}" stroke-width="1.2"/>`;                 // 메롱
    default: return `<path d="M44 53 Q50 58.5 56 53" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;        // 웃음
  }
}

/** look → SVG 문자열. 값이 비어 있으면 기본 생김새로 그린다. faceOnly = 얼굴 쪽만 크게(작은 자리용) */
function svg(look, size, faceOnly) {
  const v = normalize(look) || DEFAULT_LOOK, s = size || 96;
  const skin = SKINS[v.skin], skinLine = shade(skin, -0.42), skinDark = shade(skin, -0.14);
  const hc = HAIR_COLORS[v.hairColor], oc = OUTFITS[v.outfit], ocLine = shade(oc, -0.38), ocDark = shade(oc, -0.16);
  const hair = hairParts(v.hair, hc), earX = v.face === 3 ? 22.5 : v.face === 1 ? 26.5 : 25.5;
  return `<svg viewBox="${faceOnly ? '14 2 72 72' : '0 0 100 100'}" width="${s}" height="${s}" role="img" aria-label="내 캐릭터" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="50" cy="99" rx="30" ry="3" fill="#000" opacity=".06"/>
    ${hair.back}
    <path d="M22 101 C22 82 33 71 50 71 C67 71 78 82 78 101Z" fill="${oc}" stroke="${ocLine}" stroke-width="1.6"/>
    <path d="M64 76 C72 81 76 90 76 101 L68 101 C68 92 67 84 64 76Z" fill="${ocDark}" opacity=".7"/>
    <rect x="44.5" y="60" width="11" height="13" rx="4" fill="${skinDark}" stroke="${skinLine}" stroke-width="1.4"/>
    <path d="M40 72 Q50 82 60 72" fill="#fff" stroke="${ocLine}" stroke-width="1.4"/>
    <circle cx="50" cy="87" r="1.6" fill="${ocLine}"/><circle cx="50" cy="95" r="1.6" fill="${ocLine}"/>
    <g fill="${skin}" stroke="${skinLine}" stroke-width="1.6"><circle cx="${earX}" cy="43" r="5"/><circle cx="${100 - earX}" cy="43" r="5"/></g>
    <path d="M${earX - 1.5} 41 Q${earX + 1} 43 ${earX - 1} 45 M${101.5 - earX} 41 Q${99 - earX} 43 ${101 - earX} 45" stroke="${skinLine}" stroke-width="1.1" fill="none" opacity=".6"/>
    ${faceShape(v.face, skin, skinLine)}
    <ellipse cx="62" cy="52" rx="9" ry="7" fill="${skinDark}" opacity=".25"/>
    ${hair.front}${hair.shine}
    <ellipse cx="35" cy="50" rx="4.2" ry="2.6" fill="#FF7B7B" opacity=".38"/><ellipse cx="65" cy="50" rx="4.2" ry="2.6" fill="#FF7B7B" opacity=".38"/>
    <path d="M49 48.5 Q50.5 49.6 49.4 50.6" stroke="${skinLine}" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".7"/>
    ${eyesSVG(v.eyes, shade(hc, -0.25))}${mouthSVG(v.mouth)}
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
