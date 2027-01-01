/* 하늘섬 첫 화면 점검 — `node tools/test-sky.js` */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), ctx = { window: {} };
vm.createContext(ctx);
['island.js', 'sky-island.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), ctx));
const S = ctx.window.SkyIsland, I = ctx.window.Island;
let fails = 0;
const check = (n, ok) => { console.log((ok ? '  ✔ ' : '  ✘ ') + n); if (!ok) fails++; };
const count = (s, re) => (s.match(re) || []).length;
const base = { started: [], part: 0, meImg: '<img class="me">', shop: true, killed: 0, boss: null };
const at = (track, o) => S.html(Object.assign({}, base, { track }, o));

check('기초만 푸는 학생: 1구역과 복습 둘만 들어가고 넷은 잠김', count(at('basic'), /data-track="/g) === 3 && count(at('basic'), /data-lock="/g) === 4);
check('2구역 학생: 3구역은 "2 분수 정원이 끝나면 열려요"', at('frac').includes('data-lock="2 분수 정원이 끝나면 열려요"'));
check('뒤 구역을 통과한 적이 있으면 거기까지 열림(island.js 규칙 그대로)', count(at('frac', { started: ['area'] }), /data-lock="/g) === 0);
check('다 끝낸 학생은 잠긴 섬 없음', count(at(null), /data-lock="/g) === 0);
I.ZONES.concat([{ track: null }]).forEach(z => [false, true].forEach(tall => {
  const h = at(z.track, { tall, killed: 6 });
  check(`${z.track || '다 끝냄'}${tall ? ' 세로' : ''}: 가장 큰 섬 하나, 내 캐릭터 하나, 장식 6개, 빈 자리 없음`,
    count(h, /sk-zone tap hero/g) === 1 && count(h, /class="sk-me"/g) === 1 && count(h, /sk-isl extra/g) + count(h, /class="sk-(lamp|tree)"/g) === 6 && !/NaN|undefined/.test(h));
}));
const lit = p => count(at('frac', { part: p }), /sk-hop lit/g);
check('디딤돌: 통과한 만큼 늘고, 다 통과하기 전에는 끝까지 켜지지 않음', lit(0) <= lit(.5) && lit(.5) < lit(1) && lit(.99) < lit(1));
check('코인 없는 학생에게는 상점이 안 보임', !at('frac', { shop: false }).includes('data-act="shop"'));
check('학생 번호가 그림에 없다', !/\d+번/.test(at('frac', { killed: 6 })));
check('그림 파일이 모두 있다', Object.values(S.SRC).every(s => fs.existsSync(path.join(ROOT, s))));
console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
process.exit(fails ? 1 : 0);
