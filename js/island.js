/* island.js — 반 공동 섬 (M1, 선생님 결정 2026-12-17 'A 반 공동 섬')
 *
 * 섬 하나에 구역 5개(a 기초 · b 분수·소수 기초 · c 분수의 곱셈 · d 소수의 곱셈 · e 넓이).
 * 구역은 학생 본인의 진도로 열린다(a 다 건너면 b, … — 2026-12-18 선생님 요청). 반 보스를 쓰러뜨릴 때마다 장식이 하나씩 생긴다.
 * 새로 저장하는 것은 없다 — 쓰러뜨린 보스 수(Game.bossOf().killed)로만 그린다.
 * 학생 화면에는 내 캐릭터 하나만, 지금 푸는 트랙 구역에 선다(다른 학생 캐릭터·번호는 그리지 않음).
 * 그림은 선생님이 만든 v70 그림(img/island/*.webp).
 */
(() => {
const IMG = 'img/island/';
const BG = { id: 'v54_bg_spring', src: IMG + 'v54_bg_spring.webp' };
// x·y: 섬 그림 위 가운데 자리(%) · w: 너비(%) · no: 화면에 보이는 구역 번호(선생님 요청 2026-12-18, 글자 a~g 대신) · letter: 속 이름(CSS용)
const ZONES = [
  { track: 'basic', letter: 'a', no: 1, name: '기초 마을',   id: 'v64_cabin',        x: 22, y: 50, w: 17 },
  { track: 'frac',  letter: 'b', no: 2, name: '분수 정원',   id: 'isl_proj_garden',  x: 48, y: 42, w: 19 },
  { track: 'fmul',  letter: 'c', no: 3, name: '무지개 다리', id: 'isl_proj_bridge',  x: 77, y: 60, w: 19 },
  { track: 'dmul',  letter: 'd', no: 4, name: '소수 등대',   id: 'isl_prop_beacon',  x: 30, y: 75, w: 16 },
  { track: 'area',  letter: 'e', no: 5, name: '넓이 성',     id: 'isl_proj_castle',  x: 58, y: 75, w: 17 }
];
// 구역이 다 열린 뒤 보스를 쓰러뜨릴 때마다 하나씩
const EXTRAS = [
  { id: 'isl_prop_fountain', x: 86, y: 38, w: 10 },
  { id: 'isl_prop_goldtree', x: 9,  y: 70, w: 10 },
  { id: 'isl_prop_swing',    x: 90, y: 60, w: 9 },
  { id: 'isl_prop_lamp',     x: 34, y: 45, w: 6 },
  { id: 'isl_prop_post',     x: 72, y: 88, w: 6 },
  { id: 'isl_sakura',        x: 12, y: 88, w: 8 }
];
// 복습 구역(선생님 요청 2026-12-18 "섬 아래 1학기·2학기 복습 테마, 다른 구역과 똑같이") — 보스와 상관없이 늘 열려 있다.
// 아직 레벨이 없는 트랙(2학기 복습 R2)은 '준비 중'으로 그린다. 관람차·텐트는 장식(EXTRAS)에서 빼서 여기 쓴다
const REVIEW_ZONES = [
  { track: 'review',  letter: 'f', no: 6, name: '1학기 복습 캠프',   id: 'isl_prop_tent',  x: 44, y: 67, w: 11 },
  { track: 'review2', letter: 'g', no: 7, name: '2학기 복습 관람차', id: 'isl_proj_wheel', x: 86, y: 76, w: 11 }
];
// 코스튬 상점(G4) — 섬 위 건물 하나. 게임이 켜지고 코인이 있는 학생에게만 보인다(선생님 요청 2026-12-18: 상점도 섬 그림 안에)
const SHOP = { id: 'v50_shop', name: '코스튬 상점', x: 65, y: 45, w: 12 };
// 섬 위 반 보스 자리(오른쪽 위 풀밭) — 구역·상점·장식과 겹치지 않는 곳
const BOSS_SPOT = { x: 76, y: 40, w: 8 };
const SRC = {};
[BG, SHOP].concat(ZONES, REVIEW_ZONES, EXTRAS).forEach(z => { SRC[z.id] = IMG + z.id + '.webp'; });
const src = id => SRC[id];

/* 구역 열림은 '학생 본인의 진도'로 정한다(선생님 요청 2026-12-18): a 기초 마을을 다 건너면 b 분수 정원이 열리고, b → c → d → e 순서.
 *   지금 푸는 트랙(levels.js currentTrack, a→b→c→d→e 순서와 같음)까지 열림. 다 끝낸 학생은 모두 열림.
 * 반 보스는 섬 장식 담당 — 쓰러뜨릴 때마다 장식이 하나씩 생긴다(구역과는 상관없음). */
/** 학생이 지금 푸는 트랙 → 열린 구역 수(1~5). 트랙이 없으면(다 끝냄) 5 */
/*   이미 뒤 구역(d·e 등)에서 푼 기록이 있으면 그 구역과 앞 구역도 모두 열림(선생님 요청 2026-12-18) — started: 푼 기록이 있는 트랙 키 목록 */
const reachOf = (track, started) => {
  const i = ZONES.findIndex(z => z.track === track);
  if (i === -1) return ZONES.length;
  const far = ZONES.reduce((m, z, k) => ((started || []).indexOf(z.track) !== -1 ? k : m), -1);
  return Math.max(i, far) + 1;
};
/** 생긴 장식 수 = 쓰러뜨린 보스 수 */
const extraCount = killed => Math.max(0, Math.min(EXTRAS.length, Number(killed) || 0));
/** 다음 장식까지 남은 보스 수 — 더 생길 것이 없으면 0 */
const toNext = killed => (extraCount(killed) < EXTRAS.length ? 1 : 0);
/** 받침 있으면 '이', 없으면 '가' */
const iGa = w => { const c = String(w).charCodeAt(String(w).length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '이' : '가'; };
/** 한 줄 설명(반 보스 → 장식) — 교사 화면 */
function summary(killed) {
  const ex = extraCount(killed);
  return ex < EXTRAS.length ? `장식 ${ex}/${EXTRAS.length} · 보스를 쓰러뜨릴 때마다 섬에 장식이 하나씩 생겨요` : '장식이 모두 생겼어요';
}
/** 한 줄 설명(내 진도 → 구역) — 학생 섬 아래 띠 */
function reachSummary(track, started) {
  const r = reachOf(track, started), now = ZONES[r - 1], next = ZONES[r];
  if (!next) return `구역 ${ZONES.length}/${ZONES.length} 모두 열림`;
  return `구역 ${r}/${ZONES.length} 열림 · ${now.no} ${now.name}${iGa(now.name)} 끝나면 '${next.name}'${iGa(next.name)} 열려요`;
}

/** 섬 지도 HTML. opts: { meTrack: 내 트랙 키(열린 구역도 이걸로 정함 — 없으면 모두 열림), started: 푼 기록이 있는 트랙 키 목록, meImg: 내 캐릭터 <img> HTML, big: 교사 TV용, tap: 구역을 눌러 들어가기, shop: 상점 건물 } */
function mapHTML(killed, opts) {
  const o = opts || {}, open = o.meTrack !== undefined ? reachOf(o.meTrack, o.started) : ZONES.length, ex = extraCount(killed);
  const pos = z => `left:${z.x}%;top:${z.y}%;width:${z.w}%`;
  const zones = ZONES.map((z, i) => {
    const lit = i < open, me = o.meTrack === z.track;   // 안개 낀 구역이어도 내가 거기서 풀고 있으면 선다
    const prev = ZONES[i - 1];
    const tap = !o.tap ? '' : lit ? ` role="button" tabindex="0" aria-label="${z.no} ${z.name} 들어가기" data-track="${z.track}"`
      : ` role="button" tabindex="0" aria-label="${z.no} ${z.name} 잠김" data-lock="${prev ? `${prev.no} ${prev.name}${iGa(prev.name)} 끝나면 열려요` : ''}"`;
    return `<div class="isl-zone${lit ? '' : ' fog'}${o.tap ? ' tap' : ''}${me && o.meImg ? ' mine' : ''}" style="${pos(z)}" data-zone="${z.letter}"${tap}>
      <img src="${src(z.id)}" alt="" draggable="false">
      <span class="isl-name">${me && o.meImg ? '📍 ' : ''}<b class="isl-no">${z.no}</b>${z.name}${lit ? '' : ' 🔒'}</span>
      ${me && o.meImg ? `<span class="isl-me">${o.meImg}<i>나</i></span>` : ''}
    </div>`;
  }).join('');
  const ready = z => !!(window.Levels && window.Levels.TRACKS[z.track]);
  const reviews = REVIEW_ZONES.map(z => {
    const ok = ready(z), tap = o.tap && ok ? ` role="button" tabindex="0" aria-label="${z.no} ${z.name} 들어가기" data-track="${z.track}"` : '';
    return `<div class="isl-zone isl-review${ok ? '' : ' soon'}${o.tap && ok ? ' tap' : ''}" style="${pos(z)}" data-zone="${z.letter}"${tap}>
      <img src="${src(z.id)}" alt="" draggable="false">
      <span class="isl-name"><b class="isl-no">${z.no}</b>${z.name}${ok ? '' : ' · 준비 중'}</span></div>`;
  }).join('');
  const shop = o.shop ? `<div class="isl-zone tap isl-shop" style="${pos(SHOP)}" role="button" tabindex="0" aria-label="${SHOP.name} 들어가기" data-act="shop">
      <img src="${src(SHOP.id)}" alt="" draggable="false"><span class="isl-name">🛍️ ${SHOP.name}</span></div>` : '';
  // 반 보스가 섬에 서 있다(학생 섬, 2026-12-21) — 머리 위에 남은 체력 하나만
  const bs = o.boss ? `<div class="isl-boss" style="${pos(BOSS_SPOT)}" role="img" aria-label="반 보스 ${o.boss.name} 남은 체력 ${o.boss.hp}">
      <div class="isl-bhp"><span>❤️ ${o.boss.hp}</span><i><b style="width:${o.boss.pct}%"></b></i></div>
      <div class="isl-bfig">${o.boss.art ? `<img src="${o.boss.art}" alt="" draggable="false">` : `<span>${o.boss.icon}</span>`}</div></div>` : '';
  const extras = EXTRAS.slice(0, ex).map(e => `<img class="isl-extra" src="${src(e.id)}" alt="" draggable="false" style="${pos(e)}">`).join('');
  return `<div class="isl-map${o.big ? ' big' : ''}" role="img" aria-label="우리 반 섬: ${summary(killed)}">
    <img class="isl-bg" src="${BG.src}" alt="" draggable="false">${extras}${shop}${reviews}${zones}${bs}</div>`;
}

/** 통과한 레벨 기록 → 섬에서 열린 것으로 칠 트랙 키 목록
 *  - 통과한 레벨이 하나라도 있는 구역
 *  - 기초(1구역)가 남아 있어도 2·3구역을 다 통과했으면 다음 구역(4구역 등)도 '지금 단계'로 연다(2026-12-21).
 *    단, 2구역은 원래대로 1구역(기초)을 끝내야 열린다(앞 구역이 기초가 아닐 때만). */
function startedTracks(passed, levelsRef) {
  const L = levelsRef || window.Levels;
  if (!L) return [];
  const p = passed || {};
  const started = ZONES.map(z => z.track).filter(t => L.TRACKS[t].levels.some(lv => p[lv]));
  const front = L.TRACK_KEYS.find(t => !L.TRACKS[t].open && L.TRACKS[t].levels.some(lv => !p[lv]));
  if (front && ZONES.findIndex(z => z.track === front) >= 2 && started.indexOf(front) === -1) started.push(front);
  return started;
}

const zoneOf = track => ZONES.concat(REVIEW_ZONES).find(z => z.track === track) || null;

window.Island = { zoneOf, iGa, ZONES, REVIEW_ZONES, EXTRAS, SHOP, BG, SRC, reachOf, startedTracks, extraCount, toNext, summary, reachSummary, mapHTML };
})();
