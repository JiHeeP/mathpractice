/* scratch.js — 계산 연습장: 손가락·펜·마우스로 쓰는 그림판
 * 종이 계산이 필요한 레벨(levels.js 의 cfg.scratch)에서만 풀이 화면에 붙는다.
 *   넓은 화면(가로 900px 이상)은 문제 오른쪽, 좁은 화면은 아래.
 * 저장·전송하지 않는다(기록 아님). 다음 문제로 넘어가면 엔진이 clear() 를 불러 지운다.
 */
const Scratch = (() => {
  let cv = null, ctx = null, drawing = false, last = null, ro = null;
  const PENS = [
    { c: '#1f2937', name: '검정 펜' },
    { c: '#2563eb', name: '파랑 펜' },
    { c: '#dc2626', name: '빨강 펜' }
  ];
  let penColor = PENS[0].c;
  const FLIP_KEY = 'mp.scratchFlip';
  const getFlip = () => { try { return localStorage.getItem(FLIP_KEY) === '1'; } catch (e) { return false; } };
  const setFlip = on => {
    try { localStorage.setItem(FLIP_KEY, on ? '1' : '0'); } catch (e) {}
    document.body.classList.toggle('scratch-flip', on);
    const b = document.getElementById('scratchFlip');
    if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    requestAnimationFrame(fit);
  };
  /* 되돌리기 — 획을 긋기 직전(또는 지우기 직전) 그림을 쌓아 둔다. 최근 20개까지 */
  let undoStack = [];
  const UNDO_MAX = 20;
  function paintUndo() { const b = document.getElementById('scratchUndo'); if (b) b.disabled = !undoStack.length; }
  function snap() {
    if (!cv || !cv.width || !cv.height) return;
    undoStack.push(ctx.getImageData(0, 0, cv.width, cv.height));
    if (undoStack.length > UNDO_MAX) undoStack.shift();
    paintUndo();
  }
  function undo() {
    const img = undoStack.pop();
    if (img && cv && img.width === cv.width && img.height === cv.height) ctx.putImageData(img, 0, 0);
    paintUndo();
  }
  function setPen(c) {
    penColor = c;
    if (ctx) ctx.strokeStyle = penColor;
    document.querySelectorAll('#scratchPens .scratch-pen').forEach(b => {
      const on = b.dataset.c === c;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /** 문제 카드 HTML 을 연습장과 나란히 감싼다. 연습장이 없는 레벨이면 그대로 돌려준다 */
  function wrap(cfg, cardHTML) {
    if (!cfg || !cfg.scratch) { cv = null; return cardHTML; }
    const pens = PENS.map(p => `<button type="button" class="scratch-pen${p.c === penColor ? ' on' : ''}" data-c="${p.c}" style="--pen:${p.c}" aria-label="${p.name}" aria-pressed="${p.c === penColor}" title="${p.name}"></button>`).join('');
    return `<div class="num-layout">${cardHTML}
      <div class="scratch">
        <div class="scratch-head">
          <span class="scratch-title">✏️ 계산 연습장</span>
          <span id="scratchPens" class="scratch-pens" role="group" aria-label="펜 색">${pens}</span>
          <span class="scratch-acts">
            <button type="button" id="scratchFlip" class="scratch-clear scratch-flip-btn" aria-pressed="${getFlip()}" title="문제와 연습장 좌우 바꾸기">⇄ 좌우</button>
            <button type="button" id="scratchUndo" class="scratch-clear" disabled>↶ 되돌리기</button>
            <button type="button" id="scratchClear" class="scratch-clear">지우기</button>
          </span>
        </div>
        <canvas id="scratchCanvas"></canvas>
      </div></div>`;
  }
  /** wrap 한 HTML 을 화면에 넣은 뒤 부른다 */
  function mount() {
    const el = document.getElementById('scratchCanvas');
    setWide(!!el);
    if (!el) { cv = null; return; }
    document.body.classList.toggle('scratch-flip', getFlip());
    attach(el);
    document.getElementById('scratchClear').onclick = () => { snap(); clear(true); };
    document.getElementById('scratchUndo').onclick = undo;
    const flipBtn = document.getElementById('scratchFlip');
    if (flipBtn) flipBtn.onclick = () => setFlip(!document.body.classList.contains('scratch-flip'));
    document.querySelectorAll('#scratchPens .scratch-pen').forEach(b => { b.onclick = () => setPen(b.dataset.c); });
  }

  /* 연습장을 옆에 두려고 넓은 화면에서는 앱 틀을 넓힌다. 풀이 화면을 떠나면 원래대로 */
  function setWide(on) { document.body.classList.toggle('num-wide', on); if (!on) document.body.classList.toggle('scratch-flip', false); }
  // 주의: classList.remove 는 클래스가 없어도 class 속성을 다시 써서 아래 MutationObserver 가 끝없이 돈다(화면 멈춤) → toggle(…, false) 만 쓴다
  new MutationObserver(() => {
    const area = document.getElementById('practiceArea');
    if (area && (area.classList.contains('hidden') || !document.getElementById('scratchCanvas'))) setWide(false);
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });

  function fit() {
    if (!cv) return;
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!r.width || !r.height) return;
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width === w && cv.height === h) return;
    const keep = cv.width ? ctx.getImageData(0, 0, cv.width, cv.height) : null;
    cv.width = w; cv.height = h;
    undoStack = []; paintUndo();                     // 크기가 바뀌면 쌓아 둔 그림은 맞지 않는다
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = penColor;
    if (keep) ctx.putImageData(keep, 0, 0);
  }
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function down(e) { fit(); snap(); drawing = true; last = pos(e); cv.setPointerCapture && cv.setPointerCapture(e.pointerId); dot(last); e.preventDefault(); }
  function move(e) {
    if (!drawing) return;
    const p = pos(e);
    ctx.strokeStyle = penColor;
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last = p; e.preventDefault();
  }
  function up() { drawing = false; last = null; }
  function dot(p) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2); ctx.fillStyle = penColor; ctx.fill(); }
  function attach(el) {
    if (ro) { ro.disconnect(); ro = null; }
    cv = el; ctx = cv.getContext('2d'); cv.width = 0;
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => cv.addEventListener(t, up));
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => fit());
      ro.observe(cv);
    }
    requestAnimationFrame(fit);
  }
  /** keepUndo 가 아니면(다음 문제로 넘어갈 때) 되돌리기 기록도 비운다 */
  function clear(keepUndo) { if (!cv || !ctx) return; if (keepUndo !== true) { undoStack = []; paintUndo(); } fit(); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); }
  window.addEventListener('resize', fit);
  function clearIfAny() { if (cv && document.body.contains(cv)) clear(); }
  /** 판이 끝나 결과 화면이 뜰 때 — 연습장을 떼고 결과 칸이 전체 폭을 쓰게 한다(2026-12-21 선생님 요청: 크롬북에서 결과 칸이 좁아져 버튼이 잘림).
   *  연습장이 빠지면 위 MutationObserver 가 넓힌 앱 틀(num-wide)도 원래대로 돌린다 */
  function hide() {
    if (ro) { ro.disconnect(); ro = null; }
    const box = document.querySelector('#practiceArea .scratch');
    if (!box) return;
    const lay = box.parentElement;
    box.remove();
    if (lay && lay.classList.contains('num-layout')) lay.classList.remove('num-layout');
    cv = null; ctx = null; drawing = false; undoStack = [];
  }
  return { wrap, mount, clear: clearIfAny, hide };
})();
