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
check('비어 있으면 null (아직 안 고름)', A.normalize(null) === null && A.normalize({}) === null && A.normalize({ name: 'x' }) === null);
check('범위 밖·이상한 값은 첫 캐릭터로', A.normalize({ char: 99 }).char === 0 && A.normalize({ char: -1 }).char === 0 && A.normalize({ char: 'x' }).char === 0);
check('문자 숫자·소수는 정수로', A.normalize({ char: '3' }).char === 3 && A.normalize({ char: 2.7 }).char === 2);
const saved = A.toSave({ char: 4, name: '홍길동', nick: 'x' });
check('저장 값에는 char 하나만(이름·글자 없음)', Object.keys(saved).join() === 'char' && saved.char === 4);

console.log('그림 파일');
check('캐릭터 9명', A.CHARS.length === 9);
check('그림 파일이 모두 있음', A.CHARS.every(c => fs.existsSync(path.join(__dirname, '..', c.src))));
check('그림 파일 합계 300KB 이하', A.CHARS.reduce((t, c) => t + fs.statSync(path.join(__dirname, '..', c.src)).size, 0) < 300 * 1024);
check('img 태그', /^<img src="img\/char\/ch_3\.webp"/.test(A.img({ char: 2 })));

console.log('바꾸기 허용');
check('아직 없으면 언제나 고를 수 있음', A.canEdit(false, { done: false }, false));
check('있고 오늘 목표 전이면 못 바꿈', !A.canEdit(true, { done: false, passed: false }, true));
check('오늘 목표 달성하면 바꿈', A.canEdit(true, { done: true }, true) && A.canEdit(true, { passed: true }, true));
check('모든 레벨을 끝냈으면(목표 없음) 바꿈', A.canEdit(true, null, true));
check('기록을 못 읽었으면 바꾸기 막음', !A.canEdit(true, null, false));

console.log('별명');
check('8자까지 자름', A.cleanNick('가나다라마바사아자차') === '가나다라마바사아');
check('기호·줄바꿈·태그 지움', A.cleanNick('<b>번개\n수달!</b>') === 'b번개수달b');
check('띄어쓰기는 하나로, 앞뒤 공백 지움', A.cleanNick('  번개   수달 ') === '번개 수달');
check('영어·숫자 그대로', A.cleanNick('Star7') === 'Star7');
check('이모지 지움', A.cleanNick('수달🦦') === '수달');
check('빈 값', A.cleanNick(null) === '' && A.cleanNick('!!!') === '');
check('저장 값(toSave)에는 별명이 섞이지 않음', Object.keys(A.toSave({ char: 1, nick: '번개' })).join() === 'char');

console.log(fails ? `\n✘ ${fails}개 실패` : '\n✔ 모두 통과');
process.exit(fails ? 1 : 0);
