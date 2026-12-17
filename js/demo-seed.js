/* demo-seed.js — 체험 페이지(demo.html) 전용. 운영 index.html 에서는 불러오지 않는다.
 *
 * 다른 AI·외부 검토자가 진짜 반 코드·진짜 기록 없이 화면을 직접 눌러 보게 하는 용도.
 *  1) 이 페이지의 localStorage·sessionStorage 키에 'demo:' 를 붙여, 같은 브라우저의 운영 화면 기록(보내지 못한 기록 등)과 섞이지 않게 한다.
 *  2) 가짜 반 DEMO(학생 1~18번 + 99번, 이름은 '학생N')와 가짜 기록을 넣고, 반 보스 게임을 켜 둔다.
 *  Firebase 스크립트를 싣지 않으므로 항상 로컬 모드 — 어디에도 저장·전송하지 않는다.
 */
(function () {
  ['getItem', 'setItem', 'removeItem'].forEach(fn => {
    const orig = Storage.prototype[fn];
    Storage.prototype[fn] = function (k, ...rest) { return orig.call(this, 'demo:' + k, ...rest); };
  });
  const DAY = 86400000, now = Date.now();
  const SEED_VER = '1';
  if (localStorage.getItem('mp.demoSeed') === SEED_VER + ':' + new Date(now).toDateString()) return;   // 하루 한 번 새로 깐다
  const kst = ts => new Date(ts + 9 * 3600000).toISOString().slice(0, 10);
  const Q = { B1:20,B2:20,B3:10,B4:10,B5:20,B6:20,B7:10,B8:10,B9:10,B10:10,L1:20,L2:20,L3:20,L4:20,L5:20,L6:20,L7:20,L8:20,L9:20,'L9-2':10,L10:20,L11:10,L12:20 };
  const order = Object.keys(Q);
  const reach = [0,3,10,11,12,5,10,13,8,10,2,11,14,10,6,0,9,12];   // 번호별 통과 레벨 수(가짜)
  const studs = [], rows = [], t0 = now - 6 * DAY;
  for (let n = 1; n <= 18; n++) studs.push({ number: String(n), name: '학생' + n, pinHash: '' });
  studs.push({ number: '99', name: '체험용', pinHash: '' });
  let k = 0;
  const pass = (no, cnt) => { for (let i = 0; i < cnt; i++) { const lv = order[i], day = t0 + Math.floor(i / 4) * DAY + (k++ % 50) * 60000;
    rows.push({ _id: 'd' + k, studentNo: no, level: lv, mode: 'challenge', seq: '1'.repeat(Q[lv]), ts: day, dateKey: kst(day), score: 100 }); } };
  for (let n = 1; n <= 17; n++) pass(String(n), reach[n]);
  pass('99', 12);
  rows.push({ _id: 'd-today', studentNo: '99', level: 'L3', mode: 'aborted', seq: '11101111', ts: now - 600000, dateKey: kst(now) });
  const set = (key, v) => localStorage.setItem('mp.' + key, JSON.stringify(v));
  Object.keys(localStorage).forEach(x => { if (x.indexOf('demo:mp.') === 0) localStorage.removeItem(x.slice(5)); });
  set('classes', { DEMO: { teacherUid: 'local', name: '체험 반', createdAt: 0, archived: false,
    game: { on: true, startTs: now - 7 * DAY, base: 34, coefs: [1, 1.1, 1.3, 1.6, 2, 2.5, 3, 4], exclude: ['18'] } } });
  set('cls.DEMO.students', studs); set('cls.DEMO.results', rows); set('cls.DEMO.logs', []);
  set('auth', { uid: 'local', email: 'demo@example.com' });
  localStorage.setItem('mp.demoSeed', SEED_VER + ':' + new Date(now).toDateString());
  const q = new URLSearchParams(location.search);
  if (!q.get('class') && !q.get('view')) history.replaceState(null, '', location.pathname + '?class=DEMO&student=99');
})();
