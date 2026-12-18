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
check('기초(a) 푸는 학생은 a만 열림', I.reachOf('basic') === 1 && count(I.mapHTML(0, { meTrack: 'basic' }), /class="isl-zone fog"/g) === 4);
check('b 푸는 학생은 a·b 열림, c 푸는 학생은 3개', I.reachOf('frac') === 2 && I.reachOf('fmul') === 3);
check('b를 풀어도 e에 통과 기록이 있으면 a~e 모두 열림', I.reachOf('frac', ['basic', 'area']) === 5 && I.reachOf('frac', ['dmul']) === 4 && count(I.mapHTML(0, { meTrack: 'frac', started: ['dmul'] }), /isl-zone fog/g) === 1);
check('다 끝낸 학생(트랙 없음)은 모두 열림', I.reachOf(null) === 5 && count(I.mapHTML(0, { meTrack: null }), /isl-zone fog/g) === 0);
check('교사 TV(학생 없음)는 모두 밝게', count(I.mapHTML(0, { big: true }), /isl-zone fog/g) === 0);
check('보스 1마리마다 장식 하나 (2마리 → 2개)', I.extraCount(2) === 2 && count(I.mapHTML(2), /isl-extra/g) === 2);
check('장식이 다 생기면 다음 없음', I.extraCount(99) === I.EXTRAS.length && I.toNext(99) === 0);
check('이상한 값(음수·글자)은 0마리로', I.extraCount(-3) === 0 && I.extraCount('x') === 0);
check("학생 띠: '1 기초 마을이 끝나면 '분수 정원'이 열려요'", I.reachSummary('basic').indexOf("기초 마을이 끝나면 '분수 정원'이 열려요") !== -1 && I.reachSummary('fmul').indexOf("'소수 등대'가 열려요") !== -1);
const tapB = I.mapHTML(0, { meTrack: 'frac', tap: true });
check('잠긴 구역은 들어가기 대신 잠김 안내(data-lock), 열린 구역만 data-track', count(tapB, /data-track="/g) === 2 && /data-zone="c"[^>]*data-lock="2 분수 정원이 끝나면 열려요"/.test(tapB));
const me = I.mapHTML(0, { meTrack: 'dmul', meImg: '<img class="av-face">' });
check('내 캐릭터는 내 트랙 구역 한 곳에만 (안개 구역이어도)', count(me, /isl-me/g) === 1 && /data-zone="d"[\s\S]*?isl-me/.test(me) && !/data-zone="c"[^]*?isl-me[^]*data-zone="d"/.test(me));
check('캐릭터를 안 넘기면 아무도 안 그림(교사 TV 화면)', count(I.mapHTML(3, { big: true }), /isl-me/g) === 0);
check('지도에 번호가 없다', !/\d+번/.test(I.mapHTML(5, { meTrack: 'basic', meImg: '<img>' })));
check('누르기 끄면 트랙 키 없음', count(I.mapHTML(0), /data-track="/g) === 0);
check('화면 구역 이름은 숫자 1~7 (글자 a~g 아님)', /isl-no">1<\/b>기초 마을/.test(I.mapHTML(0)) && /isl-no">6<\/b>1학기 복습 캠프/.test(I.mapHTML(0)) && !/isl-name">[a-g] /.test(I.mapHTML(0)));
check('트랙 → 구역 찾기', I.zoneOf('dmul').letter === 'd' && I.zoneOf('없음') === null);
check('그림 파일이 모두 있다', Object.values(I.SRC).every(s => fs.existsSync(path.join(__dirname, '..', s))) && fs.existsSync(path.join(__dirname, '..', I.BG.src)));

console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
process.exit(fails ? 1 : 0);
