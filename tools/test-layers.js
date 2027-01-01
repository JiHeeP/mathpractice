/* 레이어·스크립트 동기화 점검 — `node tools/test-layers.js`
 * 1) index.html 의 학생용 js/*.js 목록과 tools/build-single-file.js 의 JS 목록이 순서까지 맞는지 확인
 * 2) index.html 이 가리키는 로컬 js/*.js 파일이 모두 존재하는지 확인
 * 3) 순수 도메인 레이어(levels.js · game.js · battle.js)가 DOM(document.)이나 DB 에 의존하지 않는지 확인
 * 4) 공용 유틸(js/utils.js) 동작 점검
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

let fails = 0;
const check = (name, cond, detail) => {
  console.log((cond ? '  ✔ ' : '  ✘ ') + name + (!cond && detail ? ` (${detail})` : ''));
  if (!cond) fails++;
};

console.log('스크립트 목록 및 파일 존재');
const indexHtml = read('index.html');
const indexScripts = [...indexHtml.matchAll(/<script\s+src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
check('index.html 의 모든 js/*.js 파일이 실제로 존재', indexScripts.every(f => fs.existsSync(path.join(ROOT, f))),
  indexScripts.filter(f => !fs.existsSync(path.join(ROOT, f))).join(', '));

// build-single-file.js 는 학생 오프라인 빌드이므로 firebase-config.js · teacher*.js 를 뺀 목록과 정확히 일치해야 한다
const bsf = read('tools/build-single-file.js');
const bsfMatch = bsf.match(/const JS = \[([\s\S]*?)\];/);
const bsfJs = bsfMatch ? [...bsfMatch[1].matchAll(/'(js\/[^']+)'/g)].map(m => m[1]) : [];
const expectedStudentJs = indexScripts.filter(f => f !== 'js/firebase-config.js' && !/^js\/teacher/.test(f));
check('index.html 학생 스크립트 순서 = build-single-file.js JS 목록',
  JSON.stringify(expectedStudentJs) === JSON.stringify(bsfJs),
  `\n    index: ${JSON.stringify(expectedStudentJs)}\n    build: ${JSON.stringify(bsfJs)}`);

console.log('순수 도메인 레이어 경계');
for (const f of ['js/utils.js', 'js/levels.js', 'js/game.js', 'js/battle.js']) {
  const src = read(f);
  check(`${f}: DOM(document.) 직접 참조 없음`, !/\bdocument\./.test(src));
  check(`${f}: DB 직접 참조 없음`, !/\bDB\./.test(src));
}

console.log('공용 유틸 (js/utils.js)');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read('js/utils.js'), ctx);
const U = ctx.window.Utils;
check('escHTML 특수문자 치환', U.escHTML(`<a href="x">'&'</a>`) === '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
check('mmss 형식', U.mmss(0) === '0:00' && U.mmss(65) === '1:05' && U.mmss(-5) === '0:00');
check('dateKey 형식', U.dateKey(new Date(2026, 0, 5)) === '2026-01-05');
check('pct 범위 0~100', U.pct(5, 20) === 25 && U.pct(30, 20) === 100 && U.pct(0, 0) === 0);
check('r2 소수 둘째 자리 반올림', U.r2(1.236) === 1.24 && U.r2(0.1 + 0.2) === 0.3);

console.log('단계 도메인 추가 규칙 (js/levels.js)');
vm.runInContext(read('js/levels.js'), ctx);
const L = ctx.window.Levels;
check('scoreOf: 완주 도전만 인정, 미완주 도전은 null',
  L.scoreOf({ level: 'L1', mode: 'challenge', totalQuestions: 20, score: 88 }) === 88
  && L.scoreOf({ level: 'L1', mode: 'challenge', totalQuestions: 5, score: 88 }) === null
  && L.scoreOf({ level: 'L1', mode: 'free', totalQuestions: 20, score: null }) === null);
check('bestOf: 레벨별 최고점 + 백필(L9-2)',
  L.bestOf([{ level: 'L10', mode: 'challenge', totalQuestions: 20, score: 135, ts: 1 }])[ 'L9-2' ] === L.LEVEL_MAX['L9-2']);
check('levelWeight: 분수·소수 트랙만 양수, 기초/복습은 0', L.levelWeight('L1') === 1 && L.levelWeight('B1') === 0 && L.levelWeight('R11') === 0);
{
  const r1 = { level: 'B1', mode: 'aborted', seq: '111111111111111111', totalQuestions: 18, ts: 100, dateKey: '2026-12-31' };
  check('goalJustDone: 방금 판으로 오늘 목표 처음 달성 시 true', L.goalJustDone([r1], r1, null, '2026-12-31') === true);
  const r2 = { level: 'B1', mode: 'aborted', seq: '111111111111111111', totalQuestions: 18, ts: 200, dateKey: '2026-12-31' };
  check('goalJustDone: 이미 달성한 뒤 추가 판은 false', L.goalJustDone([r1, r2], r2, null, '2026-12-31') === false);
}
{
  const mine = [
    { level: 'B1', mode: 'aborted', resultStatus: 'aborted', seq: '110', fixes: 2, dateKey: '2026-12-31', ts: 1 },
    { level: 'B1', mode: 'aborted', resultStatus: 'failed_wrong', seq: '1000', fixes: 1, dateKey: '2026-12-31', ts: 2 },
    { level: 'B1', mode: 'challenge', seq: '111110', dateKey: '2026-12-30', ts: 0 }
  ];
  const ins = L.todayInsights(mine, { level: 'B1', passed: false }, '2026-12-31');
  check('todayInsights: 오늘 판 수 · 오답 직후 포기 · 다시 해 보기 · 푼 날 수', ins.today === 2 && ins.quit === 1 && ins.fixes === 3 && ins.days === 2);
}

console.log('게임 도메인 추가 규칙 (js/game.js · js/island.js · js/avatar.js)');
vm.runInContext(read('js/game.js'), ctx);
vm.runInContext(read('js/island.js'), ctx);
vm.runInContext(read('js/avatar.js'), ctx);
const G = ctx.window.Game, I = ctx.window.Island, A = ctx.window.Avatar;
{
  const g = { on: true, startTs: 1000, base: 10, coefs: [1, 2], exclude: [], adj: { '3': [{ v: 15, ts: 2000, k: 'praise' }] } };
  const ev = { ts: 3000, dmg: 2 };
  const kills = G.detectNewKills(g, [ev], [ev], [{ studentNo: '7', dmg: 9, lastHit: 2500 }], []);
  check('detectNewKills: 체력 10 보스를 9+2로 쓰러뜨리면 1단계 막타 감지 및 직전 타격자 기록',
    kills.length === 1 && kills[0].s === 1 && kills[0].ts === 3000 && kills[0].next === '7');
  check('detectNewKills: 이미 막타가 기록된 단계는 중복 생성 안 함',
    G.detectNewKills(g, [ev], [ev], [{ studentNo: '7', dmg: 9, lastHit: 2500 }], [{ s: 1, ts: 2900 }]).length === 0);
  const tc = G.totalCoins([], g, L.scoreOf, [], { total: 0, events: [] }, '3');
  check('totalCoins: 기본 선물 100 + 칭찬 15 = 115', tc.total === 115 && tc.adj === 15);
}
{
  // 기초(1구역)가 남아 있어도 2·3구역을 다 통과했으면 4구역(dmul)까지 열림
  const passed23 = {};
  L.TRACKS.frac.levels.concat(L.TRACKS.fmul.levels).forEach(lv => { passed23[lv] = true; });
  const st = I.startedTracks(passed23, L);
  check('Island.startedTracks: 2·3구역 완료 시 4구역(dmul)까지 열림', st.includes('dmul') && I.reachOf('basic', st) === 4);
  check('Island.startedTracks: 1구역만 안 끝난 초기는 1구역만 열림', I.reachOf('basic', I.startedTracks({}, L)) === 1);
}
check('Avatar.srcOf: 코스튬 없으면 기본 경로, 있으면 코스튬+fallback',
  A.srcOf({ char: 0 }).src === 'img/char/ch_1.webp' && A.srcOf({ char: 0 }).fallback === ''
  && A.srcOf({ char: 0 }, 'knight').src === 'img/cst/cst1_knight.webp' && A.srcOf({ char: 0 }, 'knight').fallback === 'img/char/ch_1.webp');

console.log('데이터 계층 조합 (db.js + db-game.js + db-battle.js)');
{
  const store = {};
  const dbCtx = {
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    addEventListener() {}, console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, Math, JSON, Object, Array, String, Number, Set,
    crypto: { subtle: {}, getRandomValues: a => a }
  };
  dbCtx.window = dbCtx.self = dbCtx;
  vm.createContext(dbCtx);
  for (const f of ['js/utils.js', 'js/levels.js', 'js/game.js', 'js/battle.js', 'js/avatar.js', 'js/schoolday.js', 'js/db.js', 'js/db-game.js', 'js/db-battle.js']) {
    vm.runInContext(read(f) + '\n;if (typeof DB !== "undefined") this.DB = DB;', dbCtx, { filename: f });
  }
  const D = dbCtx.DB;
  D.init();
  const required = ['init', 'isLocal', 'saveResult', 'getProgress', 'getToday', 'getRanking', 'clearRecords',
    'getGame', 'setGame', 'getBoss', 'getLook', 'saveLook', 'getShop', 'buyCostume', 'openBox', 'addCoinAdj', 'getCoinTable', 'makeBackup', 'resetGame',
    'getBattle', 'openBattle', 'startBattle', 'finishBattle', 'watchBattle', 'joinBattle', 'sendBattleEntry'];
  const missing = required.filter(k => typeof D[k] !== 'function');
  check('DB 퍼사드에 코어·게임·배틀 메서드 모두 결합됨', missing.length === 0, missing.join(', '));
  check('DB.isLocal() 로컬 모드 정상 초기화', D.isLocal() === true && D.mode === 'local');
}

console.log('연습장 화면 멈춤 방지 (js/scratch.js)');
{
  // setWide 는 class 변화를 지켜보는 MutationObserver 안에서 불린다. classList.remove/add 는 바뀐 것이 없어도 알림을 내서 끝없이 돈다
  const body = (read('js/scratch.js').match(/function setWide\(on\) \{[^\n]*/) || [''])[0];
  check('setWide 는 classList.toggle 만 쓴다', /classList\.toggle/.test(body) && !/classList\.(remove|add)\(/.test(body));
}

console.log(fails ? `\n✘ ${fails}개 실패` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
