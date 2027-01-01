/* utils.js — 공용 순수 유틸 (HTML 이스케이프 · 시간/날짜 형식 · 숫자 보정 · 모션 설정)
 * DOM/DB 에 의존하지 않는 작은 공용 함수를 한 곳에 둔다.
 */
(() => {
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escHTML(s) { return String(s ?? '').replace(/[&<>"']/g, c => ESC_MAP[c]); }

const pad2 = n => String(n).padStart(2, '0');
function mmss(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}
function dateKey(d) {
  const dt = d instanceof Date ? d : new Date(d || Date.now());
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}
function fmtTime(ts) {
  const d = new Date(ts);
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function pct(a, b) { return b ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0; }
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
function prefersReducedMotion() {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch (e) { return false; }
}

window.Utils = { escHTML, pad2, mmss, dateKey, fmtTime, pct, r2, prefersReducedMotion };
})();
