/* 반 공동 섬(M1) 점검 — `node tools/test-island.js` */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'island.js'), 'utf8'), ctx);
const I = ctx.window.Island;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };
const count = (s, re) => (s.match(re) || []).length;

check('구역 5개, 트랙 a~e 순서', I.ZONES.map(z => z.letter).join('') === 'abcde');
check('처음(0마리)엔 a만 열림', I.openCount(0) === 1 && count(I.mapHTML(0), /class="isl-zone fog"/g) === 4);
check('보스 1마리마다 구역 하나 (2마리 → 3개)', I.openCount(2) === 3);
check('4마리면 다 열림, 장식 0', I.openCount(4) === 5 && I.extraCount(4) === 0);
check('그 뒤로는 장식이 하나씩 (6마리 → 2개)', I.extraCount(6) === 2 && count(I.mapHTML(6), /isl-extra/g) === 2);
check('장식이 다 생기면 다음 없음', I.extraCount(99) === I.EXTRAS.length && I.toNext(99) === 0);
check('이상한 값(음수·글자)은 0마리로', I.openCount(-3) === 1 && I.openCount('x') === 1);
check("안내 문구: 다음 구역 이름 + 안개가 걷혀요", I.summary(1).indexOf("'무지개 다리'의 안개가 걷혀요") !== -1 && I.summary(0).indexOf("'분수 정원'의 안개가 걷혀요") !== -1);
const me = I.mapHTML(0, { meTrack: 'dmul', meImg: '<img class="av-face">' });
check('내 캐릭터는 내 트랙 구역 한 곳에만 (안개 구역이어도)', count(me, /isl-me/g) === 1 && /data-zone="d"[\s\S]*?isl-me/.test(me) && !/data-zone="c"[^]*?isl-me[^]*data-zone="d"/.test(me));
check('캐릭터를 안 넘기면 아무도 안 그림(교사 TV 화면)', count(I.mapHTML(3, { big: true }), /isl-me/g) === 0);
check('지도에 번호가 없다', !/\d+번/.test(I.mapHTML(5, { meTrack: 'basic', meImg: '<img>' })));
check('누르기 켜면 구역마다 트랙 키가 붙는다', count(I.mapHTML(0, { tap: true }), /data-track="/g) === 5 && count(I.mapHTML(0), /data-track="/g) === 0);
check('학생 섬(누르기)에서는 안개 구역도 누를 수 있고 🌫️ 표시가 없다', count(I.mapHTML(0, { tap: true }), /isl-zone fog tap/g) === 4 && !/🌫️/.test(I.mapHTML(0, { tap: true })) && /🌫️/.test(I.mapHTML(0)));
check('트랙 → 구역 찾기', I.zoneOf('dmul').letter === 'd' && I.zoneOf('없음') === null);
check('그림 파일이 모두 있다', Object.values(I.SRC).every(s => fs.existsSync(path.join(__dirname, '..', s))) && fs.existsSync(path.join(__dirname, '..', I.BG.src)));

console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
process.exit(fails ? 1 : 0);
