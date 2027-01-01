/* sky-island.js — 학생 첫 화면 '하늘섬' 그림 (선생님 결정 2027-01-01, 메인 A안)
 *
 * 구역마다 떠 있는 섬 하나. 지금 푸는 구역이 가장 크고 가깝고, 다음 구역은 하늘 저편에 작게 보인다.
 * 섬 사이 디딤돌은 지금 구역에서 통과한 레벨만큼 금빛으로 켜진다.
 * 여기서는 그릴 HTML 만 만든다(DOM 없음). 구역·열림 규칙은 island.js, 누르기·크기 맞추기는 island-ui.js.
 * 교사 TV 의 '우리 반 섬'은 지금까지처럼 island.js mapHTML 을 쓴다.
 */
(() => {
const IMG = 'img/island/';
const SRC = {};
['sky_rock_a', 'sky_rock_b', 'sky_cloud_a', 'sky_cloud_b', 'stone_now', 'stone_lock', 'stone_done', 'stone_open'].forEach(k => { SRC[k] = IMG + k + '.webp'; });

// 건물마다: bw 건물 너비(섬 너비의 몇 배) · b 밑동 높이(풀밭 세로 반지름의 몇 배 아래) · hero 가장 큰 섬에 섰을 때 너비(px)
const ART = {
  v64_cabin:       { bw: .76, b: 1.45, hero: 285 },
  isl_proj_garden: { bw: .73, b: 1.25, hero: 300 },
  isl_proj_bridge: { bw: .9,  b: 1.35, hero: 340 },
  isl_prop_beacon: { bw: .9,  b: 1.25, hero: 310 },
  isl_proj_castle: { bw: .74, b: 1.15, hero: 232 },
  isl_prop_tent:   { bw: .83, b: 1.5 },
  isl_proj_wheel:  { bw: .76, b: 1.45 },
  v50_shop:        { bw: .82, b: 1.45 }
};

/* 자리표 — [x, y, 섬 너비]. x·y = 풀밭 가운데. W×H 는 그림판 크기이고, 세로는 화면 비율에 맞춰 % 로 늘어난다.
 * done[n] = 지난 구역 n개일 때 가까운 것부터의 자리, ahead[k] = 앞으로 갈 구역 k번째 자리 */
const LAYOUT = {
  wide: {
    W: 1366, H: 641, hero: [600, 440, 410],
    done: [[], [[228, 300, 280]], [[228, 318, 262], [405, 192, 150]], [[228, 318, 262], [405, 192, 150], [630, 104, 128]], [[228, 318, 262], [405, 192, 150], [640, 100, 128], [1000, 300, 205]]],
    ahead: [[1000, 300, 205], [905, 128, 140], [640, 112, 130], [380, 190, 140]],
    camp: [165, 520, 180], wheel: [1240, 385, 190], shop: [925, 482, 165], boss: [1240, 185, 130],
    extras: [[345, 560, 104], [56, 205, 100], [776, 236, 88], 'lamp', [1080, 480, 84], 'tree'],
    clouds: [[-40, 70, 360], [330, 20, 250], [1110, 20, 380], [560, 190, 230], [1040, 200, 260]],
    bank: [[-150, 575, 560], [300, 560, 560], [700, 545, 600], [1080, 500, 560]]
  },
  tall: {
    W: 640, H: 1200, hero: [330, 735, 400],
    done: [[], [[140, 480, 230]], [[140, 490, 215], [130, 300, 150]], [[140, 490, 215], [130, 300, 150], [305, 300, 130]], [[140, 490, 215], [130, 300, 150], [305, 300, 130], [480, 470, 180]]],
    ahead: [[490, 470, 190], [330, 330, 145], [140, 268, 130], [120, 470, 135]],
    camp: [115, 970, 170], wheel: [508, 885, 170], shop: [320, 972, 150], boss: [530, 290, 130],
    extras: [[60, 830, 84], [590, 620, 84], [330, 480, 80], 'lamp', [600, 800, 74], 'tree'],
    clouds: [[-60, 170, 300], [380, 110, 320], [200, 420, 260], [-90, 640, 260], [430, 760, 300]],
    bank: [[-160, 1080, 460], [180, 1060, 460], [360, 1090, 420]]
  }
};

const top = (y, L) => `top:${(y / L.H * 100).toFixed(2)}%`;
/** 섬 하나 — o: { cls, attrs, tag, hero, haze, inner, z } */
function islet(L, at, img, o) {
  const [x, y, w] = at, ry = w * .17, a = ART[img] || { bw: .8, b: 1.4 }, bw = o.hero ? a.hero : w * a.bw;
  return `<div class="sk-isl ${o.cls || ''}" style="left:${Math.round(x - w / 2)}px;${top(y, L)};margin-top:${-Math.round(ry)}px;width:${w}px;height:${Math.round(w * .6)}px;z-index:${o.z || 5};--w:${w}px;--haze:${o.haze || 0};animation-delay:${-(x % 7)}s"${o.attrs || ''}>
    <img class="sk-rock" src="${SRC[x % 2 ? 'sky_rock_b' : 'sky_rock_a']}" alt="" draggable="false">${o.back || ''}
    <img class="sk-b" src="${o.src}" alt="" draggable="false" style="width:${Math.round(bw)}px;bottom:${Math.round(w * .6 - ry * a.b)}px">${o.inner || ''}${o.tag || ''}</div>`;
}

/** 섬 사이 디딤돌 — 두 풀밭 가장자리 사이에 놓고 앞에서부터 lit 개를 금빛으로 */
function hops(L, a, b, part, far) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), c = dx / len, s = dy / len;
  const edge = w => 1 / Math.sqrt(Math.pow(c / (w * .5), 2) + Math.pow(s / (w * .19), 2));
  const s0 = edge(a[2]), s1 = len - edge(b[2]);
  if (s1 - s0 < 24) return '';
  const k0 = Math.min(62, a[2] * .17), k1 = Math.min(62, b[2] * .17), n = Math.max(1, Math.min(5, Math.round((s1 - s0) / ((k0 + k1) * .46)))), lit = Math.floor(part * n + 1e-9);
  let h = '';
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1), d = s0 + (s1 - s0) * t, w = k0 + (k1 - k0) * t, on = i <= lit;
    h += `<img class="sk-hop${on ? ' lit' : ''}" src="${SRC[on ? 'stone_now' : 'stone_lock']}" alt="" draggable="false" style="left:${(a[0] + c * d - w / 2).toFixed(0)}px;${top(a[1] + s * d - Math.sin(Math.PI * t) * 12, L)};margin-top:${-Math.round(w * .35)}px;width:${w.toFixed(0)}px;z-index:4;animation-delay:${-i * .35}s${on ? '' : `;opacity:${far ? .5 : .75}`}">`;
  }
  return h;
}

/** 하늘섬 HTML. o: { tall, track(지금 트랙 키·없으면 다 끝냄), started, part(지금 구역에서 통과한 비율 0~1), meImg, shop, boss:{icon,name,hp,pct,art}, killed } */
function html(o) {
  const I = window.Island, Z = I.ZONES, L = o.tall ? LAYOUT.tall : LAYOUT.wide;
  const open = I.reachOf(o.track, o.started), found = Z.findIndex(z => z.track === o.track), m = found === -1 ? Z.length - 1 : found;
  const at = Z.map((z, i) => (i === m ? L.hero : i < m ? L.done[m][m - 1 - i] : L.ahead[i - m - 1]));
  const label = (z, lit, me) => `<span class="sk-tag"><b>${z.no}</b>${z.name}${lit ? '' : ' 🔒'}</span>`;
  const ex = I.EXTRAS.slice(0, I.extraCount(o.killed)).map((e, i) => ({ src: I.SRC[e.id], at: L.extras[i] }));
  const onHero = k => { const e = ex.find(v => v.at === k); return e ? `<img class="sk-${k}" src="${e.src}" alt="" draggable="false">` : ''; };
  let h = L.clouds.map(([x, y, w], i) => `<img class="sk-cloud" src="${SRC[i % 2 ? 'sky_cloud_b' : 'sky_cloud_a']}" alt="" style="left:${x}px;${top(y, L)};width:${w}px;animation-duration:${55 + i * 7}s">`).join('');
  Z.forEach((z, i) => { if (i + 1 < Z.length) h += hops(L, at[i], at[i + 1], i + 1 < open ? 1 : i === m ? o.part || 0 : 0, i > m); });
  Z.forEach((z, i) => {
    const lit = i < open, hero = i === m, prev = Z[i - 1];
    h += islet(L, at[i], z.id, {
      src: I.SRC[z.id], hero, z: hero ? 9 : i < m ? 6 : 5, haze: lit ? 0 : Math.min(.6, .2 + .15 * (i - m)),
      cls: `sk-zone tap${hero ? ' hero' : ''}${lit ? '' : ' lock'}${at[i][2] < 170 ? ' far' : ''}`,
      attrs: ` role="button" tabindex="0" aria-label="${z.no} ${z.name} ${lit ? '들어가기' : '잠김'}" ` + (lit ? `data-track="${z.track}"` : `data-lock="${prev.no} ${prev.name}${I.iGa(prev.name)} 끝나면 열려요"`),
      back: hero ? onHero('tree') : '', inner: hero ? onHero('lamp') + (o.meImg ? `<span class="sk-me">${o.meImg}</span>` : '') : '',
      tag: label(z, lit)
    });
  });
  [[I.REVIEW_ZONES[0], L.camp, 12], [I.REVIEW_ZONES[1], L.wheel, 10]].forEach(([z, p, zi]) => {
    h += islet(L, p, z.id, { src: I.SRC[z.id], z: zi, cls: 'sk-zone tap review', attrs: ` role="button" tabindex="0" aria-label="${z.no} ${z.name} 들어가기" data-track="${z.track}"`, tag: label(z, true) });
  });
  if (o.shop) h += islet(L, L.shop, I.SHOP.id, { src: I.SRC[I.SHOP.id], z: 11, cls: 'tap shop', attrs: ` role="button" tabindex="0" aria-label="${I.SHOP.name} 들어가기" data-act="shop"`, tag: `<span class="sk-tag">🛍️ ${I.SHOP.name}</span>` });
  ex.forEach(e => { if (Array.isArray(e.at)) h += islet(L, e.at, '', { src: e.src, z: 5, cls: 'extra' }); });
  const b = o.boss;
  if (b) h += `<div class="sk-boss" style="left:${L.boss[0] - L.boss[2] / 2}px;${top(L.boss[1], L)};width:${L.boss[2]}px" role="img" aria-label="우리 반 보스 ${b.name} 남은 체력 ${b.hp}">
      <div class="sk-bhp"><b>${b.name} ❤️ ${b.hp}</b><i><u style="width:${b.pct}%"></u></i></div>
      <div class="sk-bfig">${b.art ? `<img src="${b.art}" alt="" draggable="false">` : `<span>${b.icon}</span>`}</div><img class="sk-bcloud" src="${SRC.sky_cloud_b}" alt=""></div>`;
  h += L.bank.map(([x, y, w], i) => `<img class="sk-cloud bank" src="${SRC.sky_cloud_a}" alt="" style="left:${x}px;bottom:${L.H - y - Math.round(w * .397)}px;width:${w}px;animation-duration:${70 + i * 8}s">`).join('');
  return h;
}

window.SkyIsland = { html, LAYOUT, SRC };
})();
