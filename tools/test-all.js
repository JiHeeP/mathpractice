/* 검사 전부 돌리기 — `node tools/test-all.js`
 * tools/test-*.js 를 하나씩 돌리고, 체험 페이지(demo.html)가 index.html 과 맞는지 본다.
 * 하나라도 실패하면 실패한 검사의 출력만 보여 주고 종료 코드 1.
 * PR 마다 자동으로 돈다(.github/workflows/test.yml). 합치기 전에 손으로 돌릴 때도 이것 하나면 된다.
 */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const dir = __dirname, self = path.basename(__filename);
const jobs = fs.readdirSync(dir).filter(f => /^test-.*\.js$/.test(f) && f !== self).sort().map(f => [f, [path.join(dir, f)]]);
jobs.push(['build-demo --check', [path.join(dir, 'build-demo.js'), '--check']]);
let fails = 0;
for (const [name, args] of jobs) {
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 120000 });
  const ok = r.status === 0;
  console.log((ok ? '  ✔ ' : '  ✘ ') + name);
  if (!ok) { fails++; console.log((r.stdout || '') + (r.stderr || '')); }
}
console.log(fails ? `\n${fails}개 실패 (전체 ${jobs.length}개)` : `\n모두 통과 (${jobs.length}개)`);
process.exit(fails ? 1 : 0);
