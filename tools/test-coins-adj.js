/* 칭찬 코인·코인 조정·학년 말 백업 점검 (G6) — `node tools/test-coins-adj.js` */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['levels.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx);
const G = ctx.window.Game;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };
const T0 = 1000000;

console.log('칭찬·조정 입력');
check('칭찬 5~20만 (4·21 거부, 5·20 통과)', !G.adjCheck('praise', 4).ok && !G.adjCheck('praise', 21).ok && G.adjCheck('praise', 5).ok && G.adjCheck('praise', 20).ok);
check('조정은 0 아닌 정수 ±500 (-30 통과, 0·501·1.5 거부)', G.adjCheck('fix', -30).ok && !G.adjCheck('fix', 0).ok && !G.adjCheck('fix', 501).ok && !G.adjCheck('fix', 1.5).ok);
check("번호 '3, 7 12,3,abc' → 3·7·12", G.parseNos('3, 7 12,3,abc').join() === '3,7,12');
check("'03' 은 '3' 으로", G.parseNos('03').join() === '3');

console.log('더하기·빼기');
let adj = G.addAdj({}, ['3', '7'], 10, 'praise', T0 + 1);
adj = G.addAdj(adj, ['3'], -4, 'fix', T0 + 2);
const game = { on: true, startTs: T0, base: 34, adj };
check('3번 = 10 − 4 = 6, 7번 = 10', G.adjOf(game, '3').total === 6 && G.adjOf(game, 7).total === 10);
check('원본 adj 는 바뀌지 않음', G.addAdj(adj, ['9'], 5, 'praise', T0 + 3) !== adj && !adj['9']);
check('취소하면 그 한 건만 빠짐', G.adjOf(Object.assign({}, game, { adj: G.removeAdj(adj, '3', T0 + 2) }), '3').total === 10);
check('마지막 한 건을 취소하면 번호 칸도 빠짐', !('7' in G.removeAdj(adj, '7', T0 + 1)));
check("'새로 시작' 앞의 칭찬은 세지 않음", G.adjOf(Object.assign({}, game, { startTs: T0 + 5 }), '3').total === 0);
let many = {}; for (let i = 0; i < 130; i++) many = G.addAdj(many, ['1'], 5, 'praise', T0 + i + 1);
check('번호마다 최근 100건까지만', many['1'].length === 100);

console.log('학년 말 백업');
const results = [{ studentNo: '3', level: 'B1', mode: 'challenge', correct: 20, incorrect: 0, ts: 5, name: '홍길동', score: 100 },
                 { studentNo: '7', level: 'B2', mode: 'aborted', correct: 3, incorrect: 1, ts: 2 }];
const wallets = [{ studentNo: '3', dmg: 1.3, nick: '번개수달', look: { char: 2 }, items: { knight: 1 }, spent: 300, equip: { c: 'knight', t: T0 } }];
const bk = G.makeBackup('ABC123', results, wallets, game, Date.UTC(2027, 1, 20));
const text = JSON.stringify(bk);
check('이름(name)·별명(nick)이 백업에 없다', !/홍길동|번개수달|"name"|"nick"/.test(text));
check('기록 2건이 시각 순서로', bk.results.length === 2 && bk.results[0].ts === 2);
check('게임 요약(코스튬·쓴 코인)과 칭찬 기록은 남는다', bk.wallets[0].items.knight === 1 && bk.wallets[0].spent === 300 && bk.game.adj['3'].length === 2);
const csv = G.backupCSV(bk);
check('CSV 첫 줄은 칸 이름, 기록 2줄', csv.split('\n').length === 3 && csv.startsWith('studentNo,level,mode'));
check('CSV 에도 이름 없음', !/홍길동/.test(csv));

console.log(fails ? `\n✘ ${fails}개 실패` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
