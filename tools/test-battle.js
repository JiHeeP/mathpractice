/* 반 배틀(경쟁 모드) 점수·순위·보상 점검 — `node tools/test-battle.js` */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'battle.js'), 'utf8'), ctx);
const B = ctx.window.Battle;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };

console.log('점수');
let s = {};
s = B.answer(s, true); s = B.answer(s, true);
check('정답 2개 = 200점', s.score === 200 && s.streak === 2);
s = B.answer(s, true);
check('3연속이면 +20 → 320점', s.score === 320 && s.bonus === 20);
s = B.answer(s, false);
check('오답은 깎지 않고 연속만 끊김', s.score === 320 && s.streak === 0 && s.wrong === 1);
s = B.answer(B.answer(B.answer(s, true), true), true);
check('다시 3연속이면 또 +20 → 640', s.score === 640);
const s0 = { score: 100, correct: 1, wrong: 0, streak: 1 }; B.answer(s0, true);
check('원본은 바뀌지 않음', s0.score === 100);

check('오답 뒤 4초 기다림', B.WRONG_WAIT_SEC === 4);

console.log('순위');
const E = (no, score, extra) => Object.assign({ studentNo: String(no), score, correct: score / 100, joinedTs: 5, done: true }, extra || {});
const list = B.rankList([E(3, 500), E(7, 800), E(1, 500), E(9, 0), E(12, 300)]);
check('점수 높은 순, 같은 점수는 같은 등수(1·2·2·4)', list.map(e => e.no + ':' + e.rank).join() === '7:1,1:2,3:2,12:4,9:0');
check('0점은 등수 없음', list.find(e => e.no === '9').rank === 0);

console.log('보상 (선생님 결정: 참가 5 · 1·2·3위 50/40/30 · 순위 오르면 +20)');
const battle = { startTs: 10 };
const ents = [E(1, 900), E(2, 700), E(3, 500), E(4, 300, { joinedTs: 20 }), E(5, 200, { done: false }), E(6, 0)];
const rw = B.rewards(ents, battle, { 1: 1, 2: 5, 4: 9, 5: 2 });
check('1위: 참가 5 + 50, 지난번도 1위라 상승 없음 = 55', rw['1'].total === 55 && rw['1'].up === 0);
check('2위: 5 + 40 + 지난번 5위→2위 20 = 65', rw['2'].total === 65 && rw['2'].up === 20);
check('3위: 5 + 30, 지난번 기록 없으면 상승 없음 = 35', rw['3'].total === 35);
check('늦게 들어온 4번: 참가 0, 9위→4위 상승 20', rw['4'].join === 0 && rw['4'].up === 20 && rw['4'].total === 20);
check('끝까지 안 남은 5번: 참가 0, 2위→5위 하락 0', rw['5'].total === 0);
check('0점·한 문제도 안 푼 6번: 아무것도 없음', rw['6'].total === 0 && rw['6'].rank === 0);
const allWrong = B.rewards([E(8, 0, { correct: 0, wrong: 6 })], battle, {});
check('다 틀렸어도 끝까지 풀었으면 참가 5', allWrong['8'].total === 5);
const tie = B.rewards([E(1, 500), E(2, 500), E(3, 400)], battle, {});
check('공동 1위 둘 다 50, 다음은 3위 30', tie['1'].place === 50 && tie['2'].place === 50 && tie['3'].rank === 3 && tie['3'].place === 30);
check('보상 문구', B.rewardText(rw['2']) === '참가 5 · 2위 40 · 순위 올림 20');
check('다음 배틀의 지난번 순위표(0점 빼고)', JSON.stringify(B.ranksOf(ents)) === JSON.stringify({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }));

console.log('안 들어온 번호');
check('명단에서 참가한 번호와 뺀 번호(18·99)를 뺌', B.missing(['1', '2', '3', '18', '99'], [E(2, 0)], ['99', '18']).join() === '1,3');
check('참가자가 없으면 모두', B.missing([1, 2], [], []).join() === '1,2');

console.log('시간');
check('분은 3·4·5·7만, 그 밖은 4', B.cleanMinutes(5) === 5 && B.cleanMinutes(10) === 4);
const run = { state: 'running', minutes: 4, endTs: 1000000 };
check('남은 초 — 끝 시각까지', B.secondsLeft(run, 1000000 - 30000) === 30);
check('시계가 달라도 배틀 길이보다 길지 않게', B.secondsLeft(run, 1000000 - 999999) === 240);
check('끝났거나 열림 상태면 0', B.secondsLeft(run, 1000000 + 5) === 0 && B.secondsLeft({ state: 'open' }) === 0);

console.log(fails ? `\n✘ ${fails}개 실패` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
