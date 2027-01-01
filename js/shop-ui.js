/* shop-ui.js — 내 캐릭터 고르기/바꾸기 · 상점(코스튬/펫/빛/받침대) · 랜덤 상자 화면
 * 계산·규칙은 game.js · avatar.js, 저장은 db.js, 합성 그림은 figure-ui.js.
 */
(() => {
const $ = id => document.getElementById(id);
const escHTML = t => Utils.escHTML(t);

function avatarLaterKey(state) { return `mp.avatarLater.${state.classCode}.${state.studentNo}`; }
const avatarLater = {
  get(state) { try { return sessionStorage.getItem(avatarLaterKey(state)) === '1'; } catch (e) { return false; } },
  set(state) { try { sessionStorage.setItem(avatarLaterKey(state), '1'); } catch (e) {} }
};

/** 캐릭터 바꾸기·상점 사기 — 게임이 켜져 있으면 언제나(선생님 결정 2026-12-20: 오늘 목표로 막지 않음) */
function canEditLook() { return true; }

/* ═══ 내 캐릭터 화면 ═══ */
let draftLook = null, draftNick = '', avatarFirst = false;

function openAvatar(ctx, first) {
  avatarFirst = !!first;
  draftLook = Object.assign({}, ctx.state.look || Avatar.DEFAULT_LOOK);
  draftNick = ctx.state.nick || '';
  renderAvatar(ctx);
  ctx.only('avatarScreen');
  window.scrollTo(0, 0);
}

function renderAvatar(ctx) {
  const { state } = ctx;
  const box = $('avatarScreen');
  const opts = Avatar.CHARS.map((c, i) => {
    const on = draftLook.char === i;
    return `<button class="av-opt${on ? ' av-on' : ''}" data-i="${i}" aria-pressed="${on}" aria-label="캐릭터 ${i + 1}">${Avatar.img({ char: i })}</button>`;
  });
  box.innerHTML = `<div class="av-head">
      <h2 class="av-title">${avatarFirst ? '내 캐릭터를 골라요' : '내 캐릭터 바꾸기'}</h2>
      <div class="av-sub">${state.studentNo}번 · 마음에 드는 친구를 골라요</div>
    </div>
    <div class="av-preview">${Avatar.img(draftLook)}</div>
    <div class="av-opts">${opts.join('')}</div>
    <label class="av-nick">
      <span class="av-nick-k">별명 <small>(${Avatar.NICK_MAX}자까지 · 안 써도 돼요)</small></span>
      <span class="av-nick-warn">⚠️ 진짜 이름은 쓰지 않아요</span>
      <input id="avatarNick" type="text" maxlength="${Avatar.NICK_MAX + 4}" autocomplete="off" spellcheck="false" placeholder="예: 번개수달">
    </label>
    <div id="avatarMsg" class="av-msg"></div>
    <div class="av-btns">
      <button class="big-btn big-go" data-act="save">저장</button>
      <button class="av-later" data-act="later">${avatarFirst ? '나중에 고르기' : '그만두기'}</button>
    </div>`;
  const nickIn = $('avatarNick');
  nickIn.value = draftNick;
  nickIn.oninput = () => { draftNick = nickIn.value; };
  nickIn.onblur = () => { draftNick = Avatar.cleanNick(nickIn.value); nickIn.value = draftNick; };
  box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { draftLook = { char: Number(b.dataset.i) }; renderAvatar(ctx); });
  box.querySelector('[data-act=save]').onclick = () => saveAvatar(ctx);
  box.querySelector('[data-act=later]').onclick = () => { if (avatarFirst) avatarLater.set(state); closeAvatar(ctx); };
}

function closeAvatar(ctx) { ctx.showLevelHome(); }

function saveAvatar(ctx) {
  const { state } = ctx;
  const btn = $('avatarScreen').querySelector('[data-act=save]'), msg = $('avatarMsg');
  btn.disabled = true; btn.textContent = '저장 중...';
  DB.saveLook(state.classCode, state.studentNo, draftLook, draftNick).then(v => {
    state.look = v.look; state.nick = v.nick;
    // 처음 만든 날은 상점 상태를 아직 안 읽었다(fetchShop 은 캐릭터가 있어야 읽음) → 읽고 나서 섬을 그린다
    if (!state.shop) return ctx.fetchShop().then(() => closeAvatar(ctx), () => closeAvatar(ctx));
    closeAvatar(ctx);
  }).catch(e => {
    console.warn('캐릭터 저장 실패', e);
    btn.disabled = false; btn.textContent = '저장';
    msg.textContent = '저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요.';
  });
}

/* ═══ 상점 · 코스튬 · 펫 · 빛/받침대 · 랜덤 상자 ═══ */
let shopPick = '', shopMsg = '';

function dropShopBar() { document.querySelectorAll('body > .sh-float').forEach(e => e.remove()); }
function dropBoxReveal() { document.querySelectorAll('body > .bx-reveal').forEach(e => e.remove()); }

function boxHTML(ctx, sh, left, can) {
  const odds = Game.boxOdds(sh), chk = Game.boxCheck(sh, ctx.state.boss.coins.total);
  const pc = v => (v >= 0.995 ? '100' : v > 0 && v < 0.01 ? '1 미만' : String(Math.round(v * 100))) + '%';
  const toLegend = Game.BOX_PITY - (sh.pity || 0), legendLeft = Game.leftByGrade(sh).legend.length;
  const btn = chk.why === 'all' ? `<button class="big-btn sh-act" disabled>코스튬을 모두 모았어요! 🎉</button>`
    : !can ? `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 열 수 있어요</button>`
    : !chk.ok ? `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${Game.BOX_PRICE})</button>`
    : `<button class="big-btn big-go sh-act" data-act="box">🎁 🪙 ${Game.BOX_PRICE} 코인으로 상자 열기</button>`;
  return `<div class="bx-card">
    <div class="bx-top"><span class="bx-ico" aria-hidden="true">🎁</span>
      <div><div class="bx-t">랜덤 상자 <b>🪙 ${Game.BOX_PRICE}</b></div>
      <div class="bx-sub">이미 가진 것은 안 나와요 · 꼭 갖고 싶은 건 아래에서 골라 사요</div></div></div>
    <details class="bx-more"><summary aria-label="확률 보기">? 확률</summary>
      <div class="bx-odds"><span class="g-common">일반 ${pc(odds.common)}</span><span class="g-rare">희귀 ${pc(odds.rare)}</span><span class="g-legend">전설 ${pc(odds.legend)}</span></div>
      ${odds.legend > 0 && odds.legend < 0.995 ? `<div class="bx-sub">상자 100개를 열면 전설은 약 ${Math.round(odds.legend * 100)}개 나와요</div>` : ''}</details>
    ${legendLeft ? `<div class="bx-pity">${toLegend <= 1 ? '⭐ 이번 상자는 꼭 전설이에요!' : `전설이 안 나와도 앞으로 <b>${toLegend}개</b> 안에 꼭 전설이 나와요 · 지금까지 연 상자 ${sh.boxes || 0}개`}</div>` : ''}
    ${btn}
  </div>`;
}

function showBoxReveal(ctx, got) {
  const { state } = ctx;
  dropBoxReveal();
  const c = Game.costumeOf(got.id), G = Game.GRADES[got.grade];
  const el = document.createElement('div');
  // 여는 연출(게임 느낌, 선생님 선택 2026-12-21): 상자가 흔들림 → 빛 색으로 등급 → 코스튬. 움직임 줄이기 설정이면 바로 결과
  const calm = Utils.prefersReducedMotion();
  el.className = 'bx-reveal' + (calm ? '' : ' bx-anim');
  el.innerHTML = `<div class="bx-stage g-${got.grade}" aria-hidden="true"><span class="bx-glow"></span><span class="bx-box">🎁</span></div>
  <div class="bx-pop g-${got.grade}">
    <div class="bx-new">${got.grade === 'legend' ? '✨ 전설 ' : got.grade === 'rare' ? '희귀 ' : ''}새 코스튬!</div>
    <div class="bx-img">${Avatar.img(state.look, '', got.id)}</div>
    <div class="sh-pname">${c.emoji} ${c.name}</div>
    <div class="sh-pgrade g-${got.grade}">${G.ko} · 보스 공격 +${Math.round(G.bonus * 100)}%</div>
    <button class="big-btn big-go" data-act="wear">바로 입기</button>
    <button class="av-later" data-act="close">닫기</button></div>`;
  document.body.appendChild(el);
  if (!calm) {
    setTimeout(() => el.classList.add('bx-lit'), 700);
    setTimeout(() => el.classList.add('bx-open'), got.grade === 'legend' ? 1500 : 1300);
  }
  const close = () => el.remove();
  el.querySelector('[data-act=close]').onclick = close;
  el.querySelector('[data-act=wear]').onclick = () => {
    const b = el.querySelector('[data-act=wear]'); b.disabled = true; b.textContent = '저장 중...';
    DB.wearCostume(state.classCode, state.studentNo, state.boss.game, got.id)
      .then(v => { state.shop = v; shopPick = got.id; close(); renderShop(ctx); })
      .catch(() => { b.disabled = false; b.textContent = '바로 입기'; });
  };
}

function openShop(ctx) {
  if (!ctx.shopOpen()) return;
  shopPick = ctx.state.shop.equip || ''; shopMsg = '';
  renderShop(ctx); ctx.only('shopScreen'); window.scrollTo(0, 0);
}

function renderShop(ctx) {
  const { state } = ctx;
  const start = ctx.myStart();
  const box = $('shopScreen'), sh = state.shop, left = ctx.coinLeft(), can = canEditLook();
  const cur = Game.costumeOf(sh.equip), pick = Game.itemOf(shopPick);
  const pet = FigureUI.petOfStudent(state, start), curPet = pet && Game.petOf(pet.id);
  const myMult = (c, p, a, s) => FigureUI.multFor(state, start, c, p, a, s);
  const figHTML = (o, cls) => FigureUI.figHTML(state, start, o, cls);
  const pct = c => `+${Math.round(c.bonus * 100)}%`;

  const card = c => {
    const own = !!sh.items[c.id], on = sh.equip === c.id;
    const tag = on ? '<span class="sh-tag on">입는 중</span>' : own ? '<span class="sh-tag own">가짐</span>'
              : `<span class="sh-tag">🪙 ${c.price}</span>`;
    return `<button class="sh-card g-${c.grade}${shopPick === c.id ? ' sh-pick' : ''}" type="button" data-c="${c.id}" aria-pressed="${shopPick === c.id}">
      ${Avatar.img(state.look, 'sh-img', c.id)}<span class="sh-name">${c.emoji} ${c.name}</span>${tag}</button>`;
  };
  const sections = Object.keys(Game.GRADES).map(g => {
    const G = Game.GRADES[g], list = Game.COSTUMES.filter(c => c.grade === g);
    return `<div class="sh-sec g-${g}"><div class="sh-sh"><b>${G.ko}</b> 🪙 ${G.price} · 보스 공격 +${Math.round(G.bonus * 100)}%
      <span>${list.filter(c => sh.items[c.id]).length}/${list.length}</span></div>
      <div class="sh-grid">${list.map(card).join('')}</div></div>`;
  }).join('');

  const petCard = c => {
    const own = !!sh.items[c.id], on = sh.pet === c.id;
    const tag = on ? '<span class="sh-tag on">함께하는 중</span>' : own ? '<span class="sh-tag own">가짐</span>'
              : `<span class="sh-tag">🪙 ${c.price}</span>`;
    return `<button class="sh-card g-${c.grade}${shopPick === c.id ? ' sh-pick' : ''}" type="button" data-c="${c.id}" aria-pressed="${shopPick === c.id}">
      ${FigureUI.petImg(c.id, on && pet ? pet.stage : 1, 'sh-img sh-petimg')}<span class="sh-name">${c.emoji} ${c.name}</span>${tag}</button>`;
  };
  const petSections = `<h3 class="sh-h3" id="shCatPet">🐾 펫 <small>오늘 목표를 달성한 날마다 자라요 · 어른이 되면 보스 공격 +${Math.round(Game.PET_ADULT_BONUS * 100)}% 더</small></h3>` +
    Object.keys(Game.GRADES).map(g => {
      const G = Game.GRADES[g], list = Game.PETS.filter(c => c.grade === g);
      return `<div class="sh-sec g-${g}"><div class="sh-sh"><b>${G.ko}</b> 🪙 ${G.price} · 보스 공격 +${Math.round(Game.PET_BONUS[g] * 100)}%
        <span>${list.filter(c => sh.items[c.id]).length}/${list.length}</span></div>
        <div class="sh-grid">${list.map(petCard).join('')}</div></div>`;
    }).join('');

  const decCard = c => {
    const own = !!sh.items[c.id], on = sh[c.decor] === c.id;
    const tag = on ? '<span class="sh-tag on">쓰는 중</span>' : own ? '<span class="sh-tag own">가짐</span>'
              : `<span class="sh-tag">🪙 ${c.price}</span>`;
    return `<button class="sh-card g-${c.grade}${shopPick === c.id ? ' sh-pick' : ''}" type="button" data-c="${c.id}" aria-pressed="${shopPick === c.id}">
      ${figHTML({ [c.decor]: c.id, pet: '' }, 'sh-fig')}<span class="sh-name">${c.emoji} ${c.name}</span>${tag}</button>`;
  };
  const decSections = [['aura', '✨ 빛', '내 뒤에 퍼지는 빛'], ['stand', '🟢 받침대', '내 발밑 받침대']].map(([kind, title, sub]) =>
    `<h3 class="sh-h3" id="shCat-${kind}">${title} <small>${sub} · 하나씩 쓸 수 있어요</small></h3>` + Object.keys(Game.GRADES).map(g => {
      const G = Game.GRADES[g], list = Game.DECORS.filter(c => c.decor === kind && c.grade === g);
      return `<div class="sh-sec g-${g}"><div class="sh-sh"><b>${G.ko}</b> 🪙 ${G.price} · 보스 공격 +${Math.round(Game.DECOR_BONUS[g] * 100)}%
        <span>${list.filter(c => sh.items[c.id]).length}/${list.length}</span></div>
        <div class="sh-grid">${list.map(decCard).join('')}</div></div>`;
    }).join('')).join('');

  let act = '';
  if (pick && pick.decor) {
    const own = !!sh.items[pick.id], on = sh[pick.decor] === pick.id, chk = Game.buyCheck(sh, state.boss.coins.total, pick.id);
    const ov = pick.decor === 'aura' ? [undefined, undefined, pick.id] : [undefined, undefined, undefined, pick.id];
    if (!can) act = `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 ${own ? '쓸' : '살'} 수 있어요</button>`;
    else if (on) act = `<button class="big-btn sh-act sh-off" data-act="decoff">빼기</button>`;
    else if (own) act = `<button class="big-btn big-go sh-act" data-act="decwear">쓰기 (보스 공격 ×${myMult(...ov)})</button>`;
    else if (!chk.ok) act = `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${pick.price})</button>`;
    else act = `<button class="big-btn big-go sh-act" data-act="buy">${pick.emoji} ${pick.name} · 🪙 ${pick.price} 코인으로 사기</button>`;
  } else if (pick && pick.pet) {
    const own = !!sh.items[pick.id], on = sh.pet === pick.id, chk = Game.buyCheck(sh, state.boss.coins.total, pick.id);
    if (!can) act = `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 ${own ? '데리고 다닐' : '살'} 수 있어요</button>`;
    else if (on) act = `<button class="big-btn sh-act sh-off" data-act="petoff">집에 두기</button>`;
    else if (own) act = `<button class="big-btn big-go sh-act" data-act="petwear">데리고 다니기 (보스 공격 ×${myMult(undefined, pick.id)})</button>`;
    else if (!chk.ok) act = `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${pick.price})</button>`;
    else act = `<button class="big-btn big-go sh-act" data-act="buy">${pick.emoji} ${pick.name} · 🪙 ${pick.price} 코인으로 사기</button>`;
  } else if (pick) {
    const own = !!sh.items[pick.id], on = sh.equip === pick.id, chk = Game.buyCheck(sh, state.boss.coins.total, pick.id);
    if (!can) act = `<button class="big-btn sh-act" disabled>오늘 목표를 달성하면 ${own ? '입을' : '살'} 수 있어요</button>`;
    else if (on) act = `<button class="big-btn sh-act sh-off" data-act="off">벗기</button>`;
    else if (own) act = `<button class="big-btn big-go sh-act" data-act="wear">입기 (보스 공격 ×${myMult(pick.id)})</button>`;
    else if (!chk.ok) act = `<button class="big-btn sh-act" disabled>코인 ${chk.need}개 더 모아요 (🪙 ${pick.price})</button>`;
    else act = `<button class="big-btn big-go sh-act" data-act="buy">${pick.emoji} ${pick.name} · 🪙 ${pick.price} 코인으로 사기</button>`;
  }

  box.innerHTML = `<div class="sh-head">
      <button class="sh-back" type="button" data-act="back">← 돌아가기</button>
      <h2 class="av-title">🛍️ 상점</h2>
      <div class="sh-cats"><button type="button" data-cat="shCatCos">👕 코스튬</button><button type="button" data-cat="shCatPet">🐾 펫</button><button type="button" data-cat="shCat-aura">✨ 빛</button><button type="button" data-cat="shCat-stand">🟢 받침대</button></div>
      <div class="sh-coin">🪙 남은 코인 <b>${left}</b></div>
    </div>
    ${!can ? `<div class="sh-lock"><span>🔒 오늘 목표를 하면 사고 입을 수 있어요. 구경은 지금 해도 돼요.</span>${ctx.todayLevels()[0] ? '<button type="button" class="sh-lock-go" data-act="today">🔥 오늘 할 것 하러 가기</button>' : ''}</div>` : ''}
    <div class="sh-body"><div class="sh-left"><div class="sh-top">
      <div class="sh-preview">${figHTML(!pick ? {} : pick.pet ? { pet: pick.id, stage: sh.pet === pick.id && pet ? pet.stage : 1 }
        : pick.decor ? { [pick.decor]: pick.id } : { equip: pick.id }, 'sh-bigfig')}</div>
      <div class="sh-info">
        ${pick ? `<div class="sh-pname">${pick.emoji} ${pick.name}</div>
          <div class="sh-pgrade g-${pick.grade}">${Game.GRADES[pick.grade].ko} · 보스 공격 ${pct(pick)}${pick.pet ? ` (어른이 되면 +${Math.round((pick.bonus + Game.PET_ADULT_BONUS) * 100)}%)` : ''}</div>`
               : `<div class="sh-pname">코스튬·펫·빛·받침대를 골라 봐요</div>`}
        <div class="sh-now">지금: ${cur ? `${cur.emoji} ${cur.name}` : '코스튬 없음'} · ${curPet ? `${curPet.emoji} ${curPet.name}(${Game.PET_STAGE_KO[pet.stage]})` : '펫 없음'}${
          sh.aura ? ` · ${Game.decorOf(sh.aura).emoji} ${Game.decorOf(sh.aura).name}` : ''}${sh.stand ? ` · ${Game.decorOf(sh.stand).emoji} ${Game.decorOf(sh.stand).name}` : ''} <b>(보스 공격 ×${myMult()})</b></div>
        ${pet && pet.stage < 3 ? `<div class="sh-rule">🐾 ${FigureUI.petNextText(pet)}</div>` : ''}
        <div class="sh-rule">코스튬·펫·빛·받침대를 하나씩 함께할 수 있어요. 산 것은 언제든 다시 고를 수 있어요.</div>
      </div>
    </div><div class="sh-dock"></div></div>
    <div class="sh-right">
    <div id="shCatBox">${boxHTML(ctx, sh, left, can)}</div>
    <div id="shCatCos"></div>${sections}
    ${petSections}
    ${decSections}
    </div></div>
    <button class="av-later sh-foot-back" data-act="back">돌아가기</button>
    <div class="sh-space"></div>`;

  dropShopBar();
  if (act || shopMsg) {
    const bar = document.createElement('div');
    bar.className = 'sh-float';
    bar.innerHTML = `<div class="sh-bar">${shopMsg ? `<div id="shopMsg" class="sh-msg">${escHTML(shopMsg)}</div>` : ''}${act}</div>`;
    const dock = window.innerWidth >= 1024 && box.querySelector('.sh-dock');
    if (dock) dock.innerHTML = bar.innerHTML; else document.body.appendChild(bar);
  }
  const root = [box, document.querySelector('body > .sh-float')].filter(Boolean);
  const q = sel => root.map(r => r.querySelector(sel)).find(Boolean);
  box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
    shopPick = b.dataset.c; shopMsg = '';
    const y = window.scrollY, sr = box.querySelector('.sh-right'), rt = sr ? sr.scrollTop : 0;
    renderShop(ctx);
    window.scrollTo(0, y);
    const sr2 = box.querySelector('.sh-right');
    if (sr2) sr2.scrollTop = rt;
  });
  box.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { const t = $(b.dataset.cat); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  box.querySelectorAll('[data-act=back]').forEach(b => b.onclick = () => ctx.showLevelHome());
  const goToday = box.querySelector('[data-act=today]');
  if (goToday) goToday.onclick = () => { dropShopBar(); ctx.selectLevel(ctx.todayLevels()[0]); };

  const run = (btn, fn) => {
    btn.disabled = true; btn.textContent = '저장 중...';
    fn().then(v => { state.shop = v; shopMsg = ''; renderShop(ctx); })
      .catch(e => {
        console.warn('상점 저장 실패', e);
        shopMsg = e && e.shop === 'coins' ? '코인이 모자라요.' : e && e.shop === 'owned' ? '이미 가진 거예요.'
                : '저장하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요. (코인은 빠지지 않았어요)';
        DB.getShop(state.classCode, state.studentNo, state.boss.game, true).then(v => { state.shop = v; }).catch(() => {}).then(() => renderShop(ctx));
      });
  };
  const g = state.boss.game, earned = state.boss.coins.total;
  const buy = q('[data-act=buy]'), wear = q('[data-act=wear]'), off = q('[data-act=off]');
  if (buy) buy.onclick = () => run(buy, () => DB.buyCostume(state.classCode, state.studentNo, g, earned, shopPick));
  if (wear) wear.onclick = () => run(wear, () => DB.wearCostume(state.classCode, state.studentNo, g, shopPick));
  const box1 = box.querySelector('[data-act=box]');
  if (box1) box1.onclick = () => run(box1, () => DB.openBox(state.classCode, state.studentNo, g, earned).then(v => {
    shopPick = v.got.id; showBoxReveal(ctx, v.got); delete v.got; return v;
  }));
  if (off) off.onclick = () => run(off, () => DB.wearCostume(state.classCode, state.studentNo, g, ''));
  const pw = q('[data-act=petwear]'), po = q('[data-act=petoff]');
  if (pw) pw.onclick = () => run(pw, () => DB.wearPet(state.classCode, state.studentNo, g, shopPick));
  const dw = q('[data-act=decwear]'), dof = q('[data-act=decoff]'), dk = (Game.decorOf(shopPick) || {}).decor;
  if (dw) dw.onclick = () => run(dw, () => DB.wearDecor(state.classCode, state.studentNo, g, dk, shopPick));
  if (dof) dof.onclick = () => run(dof, () => DB.wearDecor(state.classCode, state.studentNo, g, dk, ''));
  if (po) po.onclick = () => run(po, () => DB.wearPet(state.classCode, state.studentNo, g, ''));
}

/** 레벨 화면(목록 모드) 맨 위 한 줄 — 내 캐릭터 얼굴과 바꾸기·상점 버튼 */
function meRowHTML(ctx) {
  const { state } = ctx, can = canEditLook();
  return `<div class="me-face">${FigureUI.myImg(state, 'av-face')}</div>
    <div class="me-main">
      <div class="me-k">${state.nick ? `${escHTML(state.nick)} <small>· ${state.studentNo}번</small>` : `${state.studentNo}번의 캐릭터`}</div>
      <div class="me-hint">${state.look ? '눌러서 바꿀 수 있어요' : '아직 안 골랐어요'}</div>
    </div>
    <button class="me-btn" data-act="avatar" ${can ? '' : 'disabled'}>${state.look ? '바꾸기' : '고르기'}</button>
    ${ctx.shopOpen() ? `<button class="me-btn me-shop" data-act="shop">🛍️ 상점</button>` : ''}`;
}

window.ShopUI = { avatarLater, canEditLook, openAvatar, openShop, dropShopBar, dropBoxReveal, meRowHTML };
})();
