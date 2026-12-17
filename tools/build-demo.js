/* build-demo.js — index.html 로 체험 페이지 demo.html 을 만든다. `node tools/build-demo.js`
 * Firebase 스크립트 3줄과 firebase-config.js 를 빼고 js/demo-seed.js 를 맨 앞에 넣는다(항상 로컬 모드, 가짜 반 DEMO).
 * `node tools/build-demo.js --check` 는 demo.html 이 index.html 과 어긋났는지만 본다(검사용).
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const before = html;
html = html.replace(/[ \t]*<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+"><\/script>\r?\n/g, '')
           .replace('<script src="js/firebase-config.js"></script>', '<script src="js/demo-seed.js"></script>')
           .replace(/<title>([^<]*)<\/title>/, '<title>$1 (체험)</title>\n<meta name="robots" content="noindex"/>')
           .replace('<b>로컬 모드</b> — Firebase 설정이 없어 이 브라우저에만 기록이 저장됩니다.',
                    '<b>체험 페이지</b> — 가짜 반·가짜 기록입니다. 이 브라우저에만 저장되고 어디에도 보내지 않아요. 교사 화면: 주소 끝에 <code>?view=teacher</code>');
if (html === before || /gstatic|firebase-config/.test(html)) { console.error('index.html 구조가 바뀌어 체험 페이지를 만들 수 없습니다.'); process.exit(1); }
const out = path.join(ROOT, 'demo.html');
if (process.argv.includes('--check')) {
  const ok = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === html;
  console.log(ok ? '  ✔ demo.html 이 index.html 과 맞음' : '  ✘ demo.html 이 낡았음 → node tools/build-demo.js');
  process.exit(ok ? 0 : 1);
}
fs.writeFileSync(out, html); console.log('demo.html 만듦');
