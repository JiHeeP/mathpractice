/* figure-ui.js — 캐릭터 · 코스튬 · 펫 · 빛/받침대 합성 렌더러 및 파생 상태 계산
 * 섬 · 상점 · 캐릭터 선택 · 결과 화면이 공통으로 쓰는 몸 전체/얼굴/배수 조합을 한 곳에 둔다.
 */
(() => {
function myImg(state, cls) {
  return Avatar.img(state.look, cls, state.shop ? state.shop.equip : '');
}

/** 데리고 다니는 펫 → { id, days: 산 날부터 목표 달성한 날 수, stage: 1 아기 · 2 청소년 · 3 어른 } | null */
function petOfStudent(state, myStart) {
  const sh = state.shop;
  if (!sh || !sh.pet) return null;
  const since = DB.dateKey(new Date(sh.items[sh.pet] || Date.now()));
  const days = Math.max(1, state.myRows ? Game.petDays(state.myRows, myStart, since, DB.scoreOf) : 1);
  return { id: sh.pet, days, stage: Game.petStage(days) };
}

function petImg(id, stage, cls) {
  const p = Game.petOf(id);
  return p ? `<img class="pet-img ${cls || ''}" src="${Game.petSrc(id, stage)}" alt="${p.name}" draggable="false">` : '';
}

function petNextText(p) {
  if (!p || p.stage >= 3) return '';
  const need = Game.PET_STAGE_DAYS[p.stage + 1] - p.days;
  return `오늘 목표를 ${need}번 더 달성하면 ${Game.PET_STAGE_KO[p.stage + 1]}이 돼요`;
}

/** 지금 배수 — 입은 코스튬 + 펫 + 빛 + 받침대 (undefined 면 지금 것) */
function multFor(state, myStart, costumeId, petId, auraId, standId) {
  const sh = state.shop || {}, p = petOfStudent(state, myStart);
  const d = (v, k) => (v === undefined ? sh[k] : v);
  const pid = d(petId, 'pet'), stage = p && p.id === pid ? p.stage : 1;
  return Game.multOf(d(costumeId, 'equip'), pid, stage, d(auraId, 'aura'), d(standId, 'stand'));
}

/** 뒤 빛 · 발밑 받침대 CSS 인라인 스타일 */
function decorStyle(d) {
  if (!d) return '';
  if (d.decor === 'aura') return d.fx === 'rainbow'
    ? 'background:conic-gradient(from 0deg,#f87171,#fbbf24,#4ade80,#60a5fa,#a78bfa,#f472b6,#f87171)'
    : `background:radial-gradient(circle,${d.c1} 0%,${d.c2} 45%,transparent 70%)`;
  return d.fx === 'rainbow'
    ? `background:linear-gradient(90deg,#f87171,#fbbf24,#4ade80,#60a5fa,#a78bfa);box-shadow:0 .35em 0 ${d.c2}`
    : `background:radial-gradient(ellipse at 50% 35%,#fff8 0%,${d.c1} 55%);box-shadow:0 .35em 0 ${d.c2}`;
}

/** 몸 전체 그림(D1) — 뒤 빛 · 발밑 받침대 · 캐릭터(코스튬) · 펫을 한 덩어리로. o 에 없는 칸은 지금 것 */
function figHTML(state, myStart, o, cls) {
  const sh = state.shop || {}, p = petOfStudent(state, myStart);
  const v = k => (o && o[k] !== undefined ? o[k] : sh[k]);
  const a = Game.decorOf(v('aura')), st = Game.decorOf(v('stand')), petId = v('pet');
  const stage = o && o.stage ? o.stage : p && p.id === petId ? p.stage : 1;
  const fx = d => (d && d.fx && d.fx !== 'rainbow' ? `<i class="fig-fx fx-${d.fx}" aria-hidden="true"></i>` : '');
  return `<span class="fig ${cls || ''}">
    ${a ? `<span class="fig-aura${a.fx === 'rainbow' ? ' rainbow' : ''}" style="${decorStyle(a)}"></span>${fx(a)}` : ''}
    ${st ? `<span class="fig-stand" style="${decorStyle(st)}">${fx(st)}</span>` : ''}
    <span class="fig-body">${Avatar.img(state.look, '', v('equip'))}</span>
    ${petId ? petImg(petId, stage, 'fig-pet') : ''}</span>`;
}

window.FigureUI = { myImg, petOfStudent, petImg, petNextText, multFor, decorStyle, figHTML };
})();
