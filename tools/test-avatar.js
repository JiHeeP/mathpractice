/* 내 캐릭터 점검 — `node tools/test-avatar.js`
 * 브라우저 없이 js/avatar.js 만 돌려 본다.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'avatar.js'), 'utf8'), ctx);
const A = ctx.window.Avatar;
let fails = 0;
const check = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fails++; };

console.log('저장 값');
check('칸은 7개 (피부색·얼굴·머리 모양·머리 색·눈·입·옷 색)', A.KEYS.join() === 'skin,face,hair,hairColor,eyes,mouth,outfit');
check('비어 있으면 null (아직 안 만듦)', A.normalize(null) === null && A.normalize({}) === null && A.normalize({ name: 'x' }) === null);
const n = A.normalize({ skin: 99, face: -1, hair: '2', hairColor: 3.7, eyes: 'abc', mouth: 4, outfit: 7, name: '홍길동', nick: 'x' });
check('범위 밖·이상한 값은 기본값으로', n.skin === A.DEFAULT_LOOK.skin && n.face === A.DEFAULT_LOOK.face && n.eyes === A.DEFAULT_LOOK.eyes);
check('문자 숫자·소수는 정수로', n.hair === 2 && n.hairColor === 3);
check('저장 값에는 7칸 말고 아무것도 없음(이름·글자 없음)', Object.keys(A.toSave(n)).join() === A.KEYS.join());
check('저장 값은 모두 정수', A.KEYS.every(k => Number.isInteger(A.toSave(n)[k])));

console.log('그리기');
let allOk = true;
A.PARTS.forEach(p => { for (let i = 0; i < p.n; i++) {
  const s = A.svg(Object.assign({}, A.DEFAULT_LOOK, { [p.key]: i }), 48);
  if (!/^<svg[\s\S]*<\/svg>$/.test(s.trim()) || /undefined|NaN/.test(s)) allOk = false;
} });
check('모든 선택지가 SVG 로 그려짐 (undefined·NaN 없음)', allOk);
check('크기 지정', /width="48"/.test(A.svg(null, 48)));

console.log('바꾸기 허용');
check('아직 없으면 언제나 만들 수 있음', A.canEdit(false, { done: false }, false));
check('있고 오늘 목표 전이면 못 바꿈', !A.canEdit(true, { done: false, passed: false }, true));
check('오늘 목표 달성하면 바꿈', A.canEdit(true, { done: true }, true) && A.canEdit(true, { passed: true }, true));
check('모든 레벨을 끝냈으면(목표 없음) 바꿈', A.canEdit(true, null, true));
check('기록을 못 읽었으면 바꾸기 막음', !A.canEdit(true, null, false));

console.log(fails ? `\n✘ ${fails}개 실패` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
