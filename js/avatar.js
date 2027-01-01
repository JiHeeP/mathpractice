/* avatar.js — 내 캐릭터 · 그림 고르기만 담는다. 저장·읽기는 db.js (wallet/{번호}.look)
 *
 * 선생님 결정 (2026-12-17)
 *   - 캐릭터 기본 설정을 붙인다. 팀·PIN 은 없음. 별명은 다음 PR(C2).
 *   - 처음 그린 SVG 조합형은 "너무 허접해" → v70 '수학 섬 탐험'의 그림 캐릭터 9명 중 하나를 고르는 방식으로 바꿈.
 *   - 저장은 숫자 하나뿐: { char: 0~8 }. 이름·글자는 저장하지 않는다.
 *   - 그림 파일: img/char/*.webp (한 장 20KB 안팎, 모두 200KB 안팎). 한 파일 빌드에서는 그림을 파일 안에 넣는다.
 */
(() => {
/** 고를 수 있는 캐릭터 — 순서를 바꾸면 이미 저장된 번호가 다른 그림을 가리키므로 뒤에만 더한다 */
const CHARS = ['ch_1', 'ch_2', 'ch_3', 'ch_4', 'ch_5', 'ch_5g', 'ch_6', 'ch_7', 'ch_8']
  .map(id => ({ id, src: 'img/char/' + id + '.webp' }));
const DEFAULT_LOOK = { char: 0 };

/** 저장된 값 → { char } 또는 null(아직 안 만듦) */
function normalize(v) {
  if (!v || typeof v !== 'object' || v.char == null) return null;
  const n = Math.floor(Number(v.char));
  return { char: Number.isFinite(n) && n >= 0 && n < CHARS.length ? n : DEFAULT_LOOK.char };
}

/** look + costume → { src, fallback } (HTML 없이 그림 경로만 반환) */
function srcOf(look, costume) {
  const v = normalize(look) || DEFAULT_LOOK, base = CHARS[v.char].src;
  const cst = costume && window.Game && window.Game.costumeSrc ? window.Game.costumeSrc(v.char, costume) : '';
  return { src: cst || base, fallback: cst ? base : '' };
}

/** look → <img> 문자열 (cls: 'av-face' 면 CSS 가 얼굴 쪽만 잘라 크게 보여 준다) */
function img(look, cls, costume) {
  const { src, fallback } = srcOf(look, costume);
  if (fallback) return `<img src="${src}" alt="내 캐릭터" class="${cls || ''}" draggable="false" loading="lazy" onerror="this.onerror=null;this.src='${fallback}'">`;
  return `<img src="${src}" alt="내 캐릭터" class="${cls || ''}" draggable="false">`;
}

/** 서버에 보낼 값 — 숫자 하나만 */
function toSave(look) { return normalize(look) || Object.assign({}, DEFAULT_LOOK); }

/** 바꿀 수 있나 — 처음 만들기는 언제나, 바꾸기는 '오늘 목표' 달성 뒤(수학이 먼저, 꾸미기에 시간이 새지 않게).
 *  goal = Levels.todayGoal 결과. null 이면(모든 레벨을 끝냄) 언제나 바꿀 수 있다. rowsKnown=false(기록을 못 읽음)면 바꾸기 막음 */
function canEdit(hasLook, goal, rowsKnown) {
  if (!hasLook) return true;
  if (!rowsKnown) return false;
  return !goal || !!(goal.done || goal.passed);
}

/* ── 별명 (C2, 선생님 결정 2026-12-17: 학생이 직접 입력) ──
 * 안전장치: 8자까지 · 글자·숫자·띄어쓰기만 · "진짜 이름은 쓰지 않아요" 안내 · 교사 화면에서 지우기 · 다른 학생 화면에는 안 나옴 */
const NICK_MAX = 8;
function cleanNick(s) {
  let t = String(s == null ? '' : s);
  try { t = t.normalize('NFC'); } catch (e) {}
  t = t.replace(/[^\p{L}\p{N} ]/gu, '').replace(/ +/g, ' ').trim();
  return Array.from(t).slice(0, NICK_MAX).join('').trim();
}

window.Avatar = { CHARS, DEFAULT_LOOK, NICK_MAX, normalize, srcOf, img, toSave, canEdit, cleanNick };
})();
