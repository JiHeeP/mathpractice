/* build-single-file.js — CSS·JS를 전부 집어넣은 HTML 한 개를 만든다.
 *
 *   node tools/build-single-file.js              → dist/5학년수학연산.html
 *   node tools/build-single-file.js --fragment   → dist/preview-fragment.html
 *
 * 만들어진 파일은 서버 없이 브라우저로 바로 열 수 있다(USB로 나눠 주기 좋음).
 * Firebase 스크립트는 빼기 때문에 항상 로컬 모드(localStorage)로 동작한다.
 * --fragment 는 <html>/<head>/<body> 껍데기를 뺀 형태로, 껍데기를 직접 씌우는 곳에 쓴다.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const fragment = process.argv.includes('--fragment');

const CSS = ['vendor/tailwind.css', 'css/app.css'];
const JS = [
  'vendor/chart.umd.js',
  'js/utils.js', 'js/fraction.js', 'js/decimal.js', 'js/pictures.js', 'js/shapes.js', 'js/levels.js', 'js/game.js', 'js/battle.js', 'js/avatar.js', 'js/island.js', 'js/sky-island.js', 'js/schoolday.js', 'js/generator.js', 'js/review-gen.js', 'js/review-gen2.js',
  'js/db.js', 'js/db-game.js', 'js/db-battle.js', 'js/fx.js', 'js/result-ui.js', 'js/session.js', 'js/numpad.js', 'js/step-frac.js', 'js/scratch.js', 'js/quiz.js', 'js/numinput.js', 'js/battle-ui.js', 'js/figure-ui.js', 'js/shop-ui.js', 'js/island-ui.js', 'js/level-ui.js', 'js/app.js'
];

const html = read('index.html');
const bodyOpen = html.match(/<body([^>]*)>/);
const bodyClass = (bodyOpen[1].match(/class="([^"]*)"/) || [, ''])[1];
let markup = html.slice(html.indexOf(bodyOpen[0]) + bodyOpen[0].length, html.lastIndexOf('</body>'));
markup = markup.replace(/[ \t]*<script[^>]*src="[^"]*"[^>]*><\/script>\r?\n?/g, '');

// 인라인 <script> 안에서 문서를 조기에 닫아 버리지 않도록 방어
const safe = js => js.replace(/<\/script/gi, '<\\/script');

// 글꼴(vendor/*.woff2)도 파일 안에 넣는다
const styles = CSS.map(read).join('\n').replace(/url\('\.\.\/(vendor\/[\w-]+\.woff2)'\)/g, (_, f) =>
  `url('data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, f)).toString('base64')}')`);
// 캐릭터 그림(img/char/*.webp)은 파일 안에 넣는다 — 서버 없이 열어도 보이도록
const charDir = path.join(ROOT, 'img', 'char');
const charData = {};
if (fs.existsSync(charDir)) fs.readdirSync(charDir).filter(f => f.endsWith('.webp')).forEach(f => {
  charData[f.replace(/\.webp$/, '')] = 'data:image/webp;base64,' + fs.readFileSync(path.join(charDir, f)).toString('base64');
});
const charPatch = `if (window.Avatar) Avatar.CHARS.forEach(c => { const d = ${JSON.stringify(charData)}[c.id]; if (d) c.src = d; });`;
// 섬 그림(img/island/*.webp)도 같은 방식
const islDir = path.join(ROOT, 'img', 'island');
const islData = {};
if (fs.existsSync(islDir)) fs.readdirSync(islDir).filter(f => f.endsWith('.webp')).forEach(f => {
  islData[f.replace(/\.webp$/, '')] = 'data:image/webp;base64,' + fs.readFileSync(path.join(islDir, f)).toString('base64');
});
const islPatch = `if (window.Island) { const d = ${JSON.stringify(islData)}; Object.keys(Island.SRC).forEach(k => { if (d[k]) Island.SRC[k] = d[k]; }); if (d[Island.BG.id]) Island.BG.src = d[Island.BG.id]; }`;
const skyPatch = `if (window.SkyIsland) { const d = ${JSON.stringify(Object.fromEntries(Object.entries(islData).filter(([k]) => /^(sky_|stone_)/.test(k))))}; Object.keys(SkyIsland.SRC).forEach(k => { if (d[k]) SkyIsland.SRC[k] = d[k]; }); }`;
const patches = { 'js/avatar.js': charPatch, 'js/island.js': islPatch, 'js/sky-island.js': skyPatch };
const scripts = JS.map(f => `/* ── ${f} ── */\n${safe(read(f))}${patches[f] ? '\n' + patches[f] : ''}`).join('\n');

/* 뷰어 테마가 어둡더라도 앱 고유의 밝은 배경을 그대로 쓴다 */
const groundCSS = `
:root { color-scheme: light; }
html, body { background: #fffbeb; margin: 0; }
.app-shell { min-height: 100vh; }`;

const head = `<title>5학년 수학 연산</title>
<style>${styles}</style>
<style>${groundCSS}</style>`;

const shell = `<div class="app-shell ${bodyClass.replace('min-h-full', '')}">${markup}</div>
<script>${scripts}</script>`;

const out = fragment
  ? `${head}\n${shell}\n`
  : `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
${head}
</head>
<body>
${shell}
</body>
</html>
`;

fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const file = fragment ? 'dist/preview-fragment.html' : 'dist/5학년수학연산.html';
fs.writeFileSync(path.join(ROOT, file), out);
console.log(`${file} — ${(Buffer.byteLength(out) / 1024).toFixed(0)}KB`);
