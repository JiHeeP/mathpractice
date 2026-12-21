/* fx.js — 문제 화면 '손맛' (선생님 선택 2026-12-21, 게임 느낌 A안)
 *   - 정답: 고른 칸이 통 튀고 ⭐·✨(게임 켜졌으면 🪙도)가 튐 — 1초 안에 끝남
 *   - 콤보: 3개 연속부터 '🔥 n연속' 배지, 3·5·10 에서 한 번 더 크게. 틀리면 조용히 사라짐("콤보 끝!" 같은 실패 연출 없음)
 *   - 소리: 기본 꺼짐. 학생이 🔇 를 눌러 켤 때만, 정답 소리만(오답 소리 없음). 이 기기에만 기억
 *   - '움직임 줄이기' 설정이면 튀는 것·흔들림은 하지 않는다
 * 채점·통과·점수와는 상관없다(그림만).
 */
(() => {
const KEY = 'mp.sound';
const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
function soundOn() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
function soundBtnHTML() {
  const on = soundOn();
  return `<button type="button" class="sx-snd" onclick="Fx.toggleSound(this)" aria-pressed="${on}" title="${on ? '소리 끄기' : '소리 켜기'}" aria-label="${on ? '소리 끄기' : '소리 켜기'}">${on ? '🔊' : '🔇'}</button>`;
}
function toggleSound(btn) {
  const on = !soundOn();
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
  if (btn) { btn.textContent = on ? '🔊' : '🔇'; btn.setAttribute('aria-pressed', on); btn.title = btn.ariaLabel = on ? '소리 끄기' : '소리 켜기'; }
  if (on) ding(0);
}
let ac = null;
/** 정답 소리 — 짧은 두 음(콤보가 길수록 조금 높게). 소리를 켠 학생만 */
function ding(streak) {
  if (!soundOn()) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime, up = Math.min(streak || 0, 10) * 18;
    [660 + up, 990 + up].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.08 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 0.18);
      o.connect(g).connect(ac.destination); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.2);
    });
  } catch (e) {}
}
/** 정답 — anchor(고른 칸) 둘레로 별이 튐 */
function correct(anchor, streak, coin) {
  ding(streak);
  if (!anchor || reduce()) return;
  anchor.classList.remove('fx-pop'); void anchor.offsetWidth; anchor.classList.add('fx-pop');
  const r = anchor.getBoundingClientRect();
  const bits = ['⭐', '✨', '⭐'].concat(coin ? ['🪙'] : []);
  bits.forEach((b, i) => {
    const s = document.createElement('span');
    s.className = 'fx-bit'; s.textContent = b; s.setAttribute('aria-hidden', 'true');
    const x = r.left + r.width * (0.15 + 0.7 * (i / Math.max(1, bits.length - 1))), y = r.top + r.height * 0.3;
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.setProperty('--dx', ((i - (bits.length - 1) / 2) * 26) + 'px');
    s.style.setProperty('--dy', (-46 - (i % 2) * 20) + 'px');
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 900);
  });
}
/** 콤보 배지 — practiceArea 안 오른쪽 위. n < 3 이면 조용히 사라짐 */
function combo(n) {
  const pa = document.getElementById('practiceArea');
  if (!pa) return;
  const host = pa.querySelector('.bg-white.rounded-2xl') || pa;   // 문제 카드 오른쪽 위 모서리에 붙인다
  let el = document.getElementById('fxCombo');
  if (n < 3) { if (el) { el.classList.add('fx-out'); setTimeout(() => el && el.remove(), 300); } return; }
  if (el && el.parentNode !== host) { el.remove(); el = null; }
  if (!el) { el = document.createElement('div'); el.id = 'fxCombo'; el.className = 'fx-combo'; el.setAttribute('aria-live', 'polite'); host.appendChild(el); }
  el.classList.remove('fx-out');
  el.textContent = `🔥 ${n}연속!`;
  if (!reduce() && (n === 3 || n === 5 || n === 10 || n % 10 === 0)) { el.classList.remove('fx-big'); void el.offsetWidth; el.classList.add('fx-big'); }
}
function clearCombo() { const el = document.getElementById('fxCombo'); if (el) el.remove(); }

window.Fx = { soundOn, soundBtnHTML, toggleSound, correct, combo, clearCombo };
})();
