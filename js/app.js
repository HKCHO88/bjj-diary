// 화면 구성 & 상호작용
(() => {
  const S = Store;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const COND = ['', '😫', '😕', '🙂', '😀', '🔥'];

  const fmtDate = s => { const d = S.parse(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`; };
  const fmtFull = s => s ? `${S.parse(s).getFullYear()}. ${fmtDate(s)}` : '-';
  const relDays = s => { const n = S.diffDays(S.today(), s); return n === 0 ? '오늘' : n === 1 ? '내일' : n < 0 ? `${-n}일 지남` : `${n}일 후`; };
  const catBadge = id => { const c = S.catInfo(id); return `<span class="badge" style="background:${c.color}">${esc(c.name)}</span>`; };
  const stars = n => `<span class="stars">${'★'.repeat(n || 1)}${'☆'.repeat(5 - (n || 1))}</span>`;
  const beltHTML = (beltId, stripes) => {
    const b = S.beltInfo(beltId);
    return `<div class="belt" style="background:${b.color}"><div class="bar" style="background:${b.bar}">${'<i class="stripe"></i>'.repeat(stripes || 0)}</div></div>`;
  };
  const beltName = b => `${S.beltInfo(b.belt).name} 벨트${b.stripes ? ` ${b.stripes}그랄` : ''}`;
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
  }

  // ---------- 라우팅 ----------
  let route = { tab: 'home' };
  let mounts = [], cleanups = [];
  const onMount = fn => mounts.push(fn);
  const TITLES = { home: '주짓수 기술일기', log: '출석 · 일기', tech: '기술 노트', techDetail: '기술 노트', review: '복습', me: '나의 주짓수' };

  function go(tab, params = {}) { route = { tab, ...params }; render(); window.scrollTo(0, 0); }
  function render() {
    cleanups.forEach(f => { try { f(); } catch (e) { /* 무시 */ } }); cleanups = []; mounts = [];
    const views = { home: viewHome, log: viewLog, tech: viewTech, techDetail: viewTechDetail, review: viewReview, me: viewMe };
    $('#main').innerHTML = (views[route.tab] || viewHome)();
    $('#title').textContent = TITLES[route.tab];
    const navTab = route.tab === 'techDetail' ? 'tech' : route.tab;
    $$('.nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === navTab));
    mounts.forEach(f => { const c = f(); if (typeof c === 'function') cleanups.push(c); });
  }
  $$('.nav button').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));

  // 화면 안의 버튼들은 data-act 속성으로 처리
  const actions = {};
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = actions[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el.dataset, el); }
  });

  // ---------- 모달 ----------
  let modalCleanup = null;
  function openModal(title, html, mount) {
    $('#sheet').innerHTML = `<div class="sheet-head"><b>${esc(title)}</b><button class="x" data-act="closeModal">✕</button></div>${html}`;
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
    modalCleanup = mount ? mount($('#sheet')) : null;
  }
  function closeModal() {
    if (typeof modalCleanup === 'function') modalCleanup();
    modalCleanup = null;
    $('#modal').hidden = true; $('#sheet').innerHTML = '';
    document.body.style.overflow = '';
  }
  actions.closeModal = closeModal;
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

  // ---------- 3D 뷰어 ----------
  function viewerHTML(id) {
    return `<div class="viewer" id="${id}"></div>
      <div class="viewer-cap" id="${id}-cap"></div>
      <div class="viewer-bar">
        <button class="btn sm" id="${id}-play">⏸</button>
        <input type="range" id="${id}-seek" min="0" max="1000" value="0">
        <button class="btn sm" id="${id}-speed">1x</button>
      </div>
      <div class="viewer-opts">
        <div class="seg" id="${id}-view"><button data-v="both" class="on">둘 다</button><button data-v="me">나만</button><button data-v="partner">상대만</button></div>
        <label class="ghost"><input type="checkbox" id="${id}-ghost"> 상대 반투명</label>
      </div>
      <div class="viewer-legend"><span><i style="background:#2f6bff"></i>나</span><span><i style="background:#f0662e"></i>상대</span><span><i style="background:#ffd23f"></i>지금 움직이는 팔다리</span></div>
      <p class="muted small">드래그로 돌려보기 · 핀치로 확대. 흐름을 보여주는 간이 애니메이션이에요.</p>`;
  }
  function mountViewer(root, id, preset) {
    const el = $('#' + id, root);
    if (!el) return null;
    if (!BJJ3D.available()) { el.innerHTML = '<div class="empty">3D를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</div>'; return null; }
    const seek = $('#' + id + '-seek', root);
    let dragging = false;
    const cur = S.currentBelt();
    const v = new BJJ3D.Viewer(el, {
      preset, beltColor: S.beltInfo(cur.belt).color,
      onCaption: (c, i, n, hi) => {
        const cap = $('#' + id + '-cap', root);
        if (cap) cap.innerHTML = `${i + 1}/${n} · ${esc(c)}${hi && hi.length ? ` <span class="hi-tag">${esc(hi.join(' · '))}</span>` : ''}`;
      },
      onTime: f => { if (!dragging) seek.value = Math.round(f * 1000); },
    });
    const viewSeg = $('#' + id + '-view', root);
    viewSeg.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      v.setView(b.dataset.v);
      $$('button', viewSeg).forEach(x => x.classList.toggle('on', x === b));
    };
    $('#' + id + '-ghost', root).onchange = e => v.setGhost(e.target.checked);
    if (v.preset.solo) { viewSeg.parentNode.hidden = true; }
    $('#' + id + '-play', root).onclick = e => { v.playing = !v.playing; e.target.textContent = v.playing ? '⏸' : '▶'; };
    const speeds = [0.5, 1, 1.5];
    $('#' + id + '-speed', root).onclick = e => { v.speed = speeds[(speeds.indexOf(v.speed) + 1) % 3]; e.target.textContent = v.speed + 'x'; };
    seek.addEventListener('input', () => { dragging = true; v.seek(seek.value / 1000); });
    seek.addEventListener('change', () => { dragging = false; });
    return () => v.dispose();
  }

  // ====================================================================
  // 홈
  // ====================================================================
  function viewHome() {
    const st = S.state;
    if (!st.profile.startDate && !st.techniques.length && !st.sessions.length) return viewWelcome();
    const cur = S.currentBelt();
    const days = st.profile.startDate ? S.diffDays(st.profile.startDate, S.today()) + 1 : 0;
    const attended = st.sessions.filter(s => s.status === 'attended');
    const month = S.today().slice(0, 7);
    const monthAtt = attended.filter(s => s.date.startsWith(month)).length;
    const due = S.dueTechniques();
    const ab = S.abilitiesAt();
    const power = Math.round(ab.reduce((a, x) => a + x.value, 0) / ab.length);

    // 이번 주 (월~일)
    const mon = S.addDays(S.today(), -((S.parse(S.today()).getDay() + 6) % 7));
    const week = [...Array(7)].map((_, i) => {
      const d = S.addDays(mon, i);
      const ss = st.sessions.filter(s => s.date === d);
      const cls = ss.some(s => s.status === 'attended') ? 'attended' : ss.some(s => s.status === 'missed') ? 'missed' : '';
      return `<div data-act="day" data-date="${d}"><i class="${cls}"></i>${DOW[S.parse(d).getDay()]}</div>`;
    }).join('');

    const recent = st.sessions.filter(s => s.status === 'attended' && (NotionSync.fullDiary(s) || (s.techniqueIds || []).length)).slice(-3).reverse();

    return `
      <div class="card">
        <div class="spread"><div><div class="muted small">${esc(st.profile.gym || '나의 주짓수')}</div>
          <b style="font-size:18px">${esc(beltName(cur))}</b></div>
          <div style="text-align:right"><div class="muted small">수련</div><b style="font-size:18px">${days ? 'D+' + days : '-'}</b></div></div>
        <div style="margin-top:10px">${beltHTML(cur.belt, cur.stripes)}</div>
      </div>
      <div class="grid3">
        <div class="stat"><b>${monthAtt}</b><span>이번 달 출석</span></div>
        <div class="stat"><b>${S.streak()}주</b><span>연속 출석</span></div>
        <div class="stat"><b>${power}</b><span>종합 능력치</span></div>
      </div>
      <h2>이번 주</h2>
      <div class="card"><div class="week">${week}</div><div class="muted small" style="margin-top:8px;text-align:center">요일을 누르면 바로 출석 체크</div></div>
      <div class="grid2">
        <button class="btn primary" data-act="newSession" data-date="${S.today()}">✍️ 오늘 기록하기</button>
        <button class="btn" data-act="goReview">🔁 복습 ${due.length}개</button>
      </div>
      <h2>최근 일기</h2>
      ${recent.length ? recent.map(sessionCard).join('') : '<div class="empty">아직 일기가 없어요. 오늘 배운 걸 기록해 보세요!</div>'}
    `;
  }
  function viewWelcome() {
    return `
      <div class="card" style="text-align:center;padding:28px 18px">
        <div style="font-size:44px">🥋</div>
        <h2 style="justify-content:center">주짓수 기술일기에 오신 걸 환영해요</h2>
        <p class="muted">배운 기술과 느낀 점을 기록하고, 3D로 다시 보고, 주기적으로 복습하세요.</p>
        <button class="btn primary block" data-act="editProfile">시작하기 (프로필 설정)</button>
        <div style="height:8px"></div>
        <button class="btn block" data-act="sample">샘플 데이터로 둘러보기</button>
      </div>`;
  }
  actions.goReview = () => go('review');
  actions.sample = () => {
    if (S.state.sessions.length && !confirm('지금 기록을 지우고 샘플 데이터로 바꿀까요?')) return;
    S.loadSample(); toast('샘플 데이터를 넣었어요'); go('home');
  };

  function sessionCard(s) {
    const techs = (s.techniqueIds || []).map(S.getTechnique).filter(Boolean);
    const status = s.status === 'attended' ? `<span class="badge" style="background:var(--good)">출석</span>`
      : s.status === 'missed' ? `<span class="badge" style="background:var(--bad)">결석</span>` : `<span class="badge" style="background:#556">휴식</span>`;
    return `<div class="card" data-act="editSession" data-id="${s.id}" style="cursor:pointer">
      <div class="spread"><b>${fmtDate(s.date)}</b><div class="row">${s.slot ? `<span class="muted small">${esc(s.slot)}</span>` : ''}${status}</div></div>
      ${techs.length ? `<div class="row wrap" style="margin-top:8px">${techs.map(t => `<span class="chip">${esc(t.name)}</span>`).join('')}</div>` : ''}
      ${s.status === 'missed' && s.missedReason ? `<div class="muted small" style="margin-top:6px">사유: ${esc(s.missedReason)}</div>` : ''}
      ${NotionSync.fullDiary(s) ? `<div class="pre" style="margin-top:8px">${esc(NotionSync.fullDiary(s))}</div>` : ''}
      ${s.status === 'attended' ? `<div class="muted small" style="margin-top:6px">컨디션 ${COND[s.condition || 3]} · 스파링 ${s.rounds || 0}라운드</div>` : ''}
    </div>`;
  }

  // ====================================================================
  // 출석 · 일기
  // ====================================================================
  function viewLog() {
    const st = S.state;
    const ym = route.month || S.today().slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate();
    const monthSessions = st.sessions.filter(s => s.date.startsWith(ym));
    const att = monthSessions.filter(s => s.status === 'attended');
    const missed = monthSessions.filter(s => s.status === 'missed');
    const rate = att.length + missed.length ? Math.round(att.length / (att.length + missed.length) * 100) : 0;
    const slotCount = {};
    att.forEach(s => { if (s.slot) slotCount[s.slot] = (slotCount[s.slot] || 0) + 1; });

    let cells = DOW.map(d => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < first.getDay(); i++) cells += '<div class="day out"></div>';
    for (let d = 1; d <= daysIn; d++) {
      const ds = `${ym}-${String(d).padStart(2, '0')}`;
      const ss = monthSessions.filter(s => s.date === ds);
      const cls = ss.some(s => s.status === 'attended') ? 'attended' : ss.some(s => s.status === 'missed') ? 'missed' : ss.length ? 'rest' : '';
      const slot = ss.find(s => s.status === 'attended' && s.slot);
      cells += `<div class="day ${cls} ${ds === S.today() ? 'today' : ''}" data-act="day" data-date="${ds}">${d}${slot ? `<small>${esc(slot.slot.split(' ')[0])}</small>` : ''}</div>`;
    }
    const prev = S.fmt(new Date(y, m - 2, 1)).slice(0, 7), next = S.fmt(new Date(y, m, 1)).slice(0, 7);

    return `
      <div class="spread" style="margin-bottom:10px">
        <button class="btn sm" data-act="month" data-m="${prev}">◀</button>
        <b style="font-size:17px">${y}년 ${m}월</b>
        <button class="btn sm" data-act="month" data-m="${next}">▶</button>
      </div>
      <div class="cal">${cells}</div>
      <div class="legend"><span><i style="background:#1d4b37"></i>출석</span><span><i style="background:#4a2029"></i>결석</span><span><i style="background:#2a3040"></i>휴식</span></div>
      <div class="grid3" style="margin-top:14px">
        <div class="stat"><b>${att.length}</b><span>출석</span></div>
        <div class="stat"><b>${missed.length}</b><span>결석</span></div>
        <div class="stat"><b>${rate}%</b><span>출석률</span></div>
      </div>
      ${Object.keys(slotCount).length ? `<div class="card" style="margin-top:10px"><div class="muted small" style="margin-bottom:6px">참석한 부</div>
        <div class="row wrap">${Object.entries(slotCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="chip">${esc(k)} · ${v}회</span>`).join('')}</div></div>` : ''}
      <h2>이 달의 기록</h2>
      ${monthSessions.length ? monthSessions.slice().reverse().map(sessionCard).join('') : '<div class="empty">날짜를 눌러 출석과 일기를 기록하세요.</div>'}
      <button class="fab" data-act="newSession" data-date="${S.today()}">＋</button>
    `;
  }
  actions.month = d => go('log', { month: d.m });
  actions.day = d => {
    const ss = S.state.sessions.filter(s => s.date === d.date);
    if (!ss.length) return openQuickCheck(d.date);
    openModal(fmtDate(d.date), ss.map(sessionCard).join('') +
      `<button class="btn block" data-act="newSession" data-date="${d.date}">＋ 이 날 기록 추가 (다른 부)</button>`);
  };
  actions.newSession = d => openSessionForm({ date: d.date || S.today() });

  // 빠른 출석 체크: 기술이나 일기 없이 한 번에 출석·결석·휴식만 기록
  function openQuickCheck(date) {
    const slots = [...S.state.profile.classSlots, '오픈매트'];
    const html = `
      <div class="muted small" style="margin-bottom:8px">✅ 출석 — 간 시간을 누르면 바로 저장돼요</div>
      <div class="grid2" id="q-slots">
        ${slots.map(x => `<button class="btn" data-slot="${esc(x)}">${esc(x)}</button>`).join('')}
        <button class="btn" data-slot="">시간 선택 안 함</button>
      </div>
      <div class="grid2" style="margin-top:14px">
        <button class="btn" id="q-missed">❌ 결석</button>
        <button class="btn" id="q-rest">😴 휴식</button>
      </div>
      <div style="height:14px"></div>
      <button class="btn primary block" id="q-full">✍️ 기술 · 일기까지 자세히 기록</button>`;
    openModal(fmtDate(date), html, root => {
      const quick = (status, slot) => {
        S.saveSession({ date, status, slot: slot || '', techniqueIds: [], rounds: 0, condition: 3, diary: '', missedReason: '' });
        if (status === 'attended') markStart(date);
        closeModal(); toast(status === 'attended' ? '출석 체크했어요 ✅' : status === 'missed' ? '결석으로 기록했어요' : '휴식으로 기록했어요'); render();
      };
      $('#q-slots', root).onclick = e => { const b = e.target.closest('button'); if (b) quick('attended', b.dataset.slot); };
      $('#q-missed', root).onclick = () => quick('missed');
      $('#q-rest', root).onclick = () => quick('rest');
      $('#q-full', root).onclick = () => { closeModal(); openSessionForm({ date }); };
    });
  }
  // 첫 출석일이 수련 시작일보다 빠르면 시작일을 당김
  function markStart(date) {
    const p = S.state.profile;
    if (!p.startDate || date < p.startDate) { p.startDate = date; S.save(); }
  }
  actions.editSession = d => openSessionForm(S.state.sessions.find(s => s.id === d.id));

  function openSessionForm(s) {
    const st = S.state;
    s = Object.assign({ status: 'attended', slot: '', techniqueIds: [], rounds: 0, condition: 3, diary: '', missedReason: '' }, s);
    const picked = new Set(s.techniqueIds);
    const slots = [...st.profile.classSlots, '오픈매트', '개인훈련'];
    if (s.slot && !slots.includes(s.slot)) slots.push(s.slot);

    const html = `
      <div class="field"><label>날짜</label><input type="date" id="f-date" value="${s.date}"></div>
      <div class="field"><label>상태</label><div class="seg" id="f-status">
        ${[['attended', '출석'], ['missed', '결석'], ['rest', '휴식']].map(([v, n]) => `<button type="button" data-v="${v}" class="${s.status === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div id="f-att">
        <div class="field"><label>참석한 부</label><select id="f-slot"><option value="">선택 안 함</option>
          ${slots.map(x => `<option ${x === s.slot ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
        <div class="field"><label>오늘 배운 기술 (눌러서 선택)</label>
          ${st.techniques.length > 8 ? '<input class="search" id="f-tsearch" placeholder="기술 검색" style="margin-bottom:8px">' : ''}
          <div class="tech-pick" id="f-techs">${st.techniques.slice().reverse().map(t =>
            `<span class="chip ${picked.has(t.id) ? 'on' : ''}" data-id="${t.id}">${esc(t.name)}</span>`).join('') || '<span class="muted small">아직 기술이 없어요. 아래에서 바로 추가할 수 있어요.</span>'}</div>
          <div class="row" style="margin-top:8px">
            <input class="search grow" id="f-newtech" placeholder="새 기술 이름 (예: 데라히바 스윕)">
            <select id="f-newcat" class="search" style="width:auto">${S.CATEGORIES.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
          </div>
          <div class="muted small" style="margin-top:4px">새 기술은 저장할 때 같이 만들어지고, 나중에 기술 노트에서 자세히 적을 수 있어요.</div>
        </div>
        <div class="grid2">
          <div class="field"><label>스파링 라운드</label><input type="number" id="f-rounds" min="0" max="30" value="${s.rounds || 0}" inputmode="numeric"></div>
          <div class="field"><label>컨디션</label><select id="f-cond">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === s.condition ? 'selected' : ''}>${COND[n]} ${n}</option>`).join('')}</select></div>
        </div>
      </div>
      <div class="field" id="f-missed"><label>못 간 이유</label><input id="f-reason" value="${esc(s.missedReason)}" placeholder="예: 야근, 부상"></div>
      ${NotionSync.diaryParts(s).length ? `<div class="field"><label>노션에서 온 일기</label><div class="pre card" style="margin:0;max-height:220px;overflow:auto">${esc(NotionSync.diaryParts(s).join('\n\n'))}</div>
        <div class="muted small" style="margin-top:4px">이 부분은 노션에서 고쳐 주세요. 아래에 쓰면 다음 동기화 때 노션에 새 페이지로 올라가요.</div></div>` : ''}
      <div class="field"><label>${NotionSync.diaryParts(s).length ? '덧붙일 일기' : '오늘의 일기 · 느낀 점'}</label><textarea id="f-diary" placeholder="스파링에서 잘 된 점, 막혔던 점, 다음에 시도할 것…">${esc(s.diary)}</textarea></div>
      <button class="btn primary block" id="f-save">저장</button>
      ${s.id ? '<div style="height:8px"></div><button class="btn danger block" id="f-del">이 기록 삭제</button>' : ''}`;

    openModal(s.id ? '기록 수정' : '출석 · 일기 기록', html, root => {
      let status = s.status;
      const sync = () => {
        $$('#f-status button', root).forEach(b => b.classList.toggle('on', b.dataset.v === status));
        $('#f-att', root).hidden = status !== 'attended';
        $('#f-missed', root).hidden = status !== 'missed';
      };
      sync();
      $('#f-status', root).onclick = e => { const b = e.target.closest('button'); if (b) { status = b.dataset.v; sync(); } };
      $('#f-techs', root).onclick = e => {
        const c = e.target.closest('.chip'); if (!c) return;
        picked.has(c.dataset.id) ? picked.delete(c.dataset.id) : picked.add(c.dataset.id);
        c.classList.toggle('on');
      };
      const ts = $('#f-tsearch', root);
      if (ts) ts.oninput = () => $$('#f-techs .chip', root).forEach(c => { c.hidden = !c.textContent.includes(ts.value.trim()); });
      $('#f-save', root).onclick = () => {
        const date = $('#f-date', root).value;
        if (!date) return alert('날짜를 입력해 주세요.');
        const newName = $('#f-newtech', root).value.trim();
        if (status === 'attended' && newName) {
          const t = S.saveTechnique({ name: newName, category: $('#f-newcat', root).value, position: '', steps: [], keyPoints: '', mistakes: '',
            video: '', anim: BJJ3D.CATEGORY_DEFAULT[$('#f-newcat', root).value] || 'standing', mastery: 1, learnedDate: date });
          picked.add(t.id);
        }
        S.saveSession({ id: s.id, date, status,
          slot: status === 'attended' ? $('#f-slot', root).value : '',
          techniqueIds: status === 'attended' ? [...picked] : [],
          rounds: Number($('#f-rounds', root).value) || 0, condition: Number($('#f-cond', root).value) || 3,
          diary: $('#f-diary', root).value.trim(), missedReason: status === 'missed' ? $('#f-reason', root).value.trim() : '' });
        if (status === 'attended') markStart(date);
        closeModal(); toast('저장했어요'); render();
      };
      const del = $('#f-del', root);
      if (del) del.onclick = () => { if (confirm('이 기록을 삭제할까요?')) { S.deleteSession(s.id); closeModal(); render(); } };
    });
  }

  // ====================================================================
  // 기술 목록
  // ====================================================================
  let techFilter = { cat: 'all', q: '', sort: 'recent' };
  function viewTech() {
    const st = S.state;
    let list = st.techniques.filter(t => (techFilter.cat === 'all' || t.category === techFilter.cat) &&
      (!techFilter.q || [t.name, t.position, t.keyPoints, (t.steps || []).join(' ')].join(' ').toLowerCase().includes(techFilter.q.toLowerCase())));
    const sorts = {
      recent: (a, b) => (b.learnedDate || '').localeCompare(a.learnedDate || ''),
      name: (a, b) => a.name.localeCompare(b.name, 'ko'),
      weak: (a, b) => (a.mastery || 1) - (b.mastery || 1),
      due: (a, b) => a.review.due.localeCompare(b.review.due),
    };
    list.sort(sorts[techFilter.sort]);
    const counts = {}; st.techniques.forEach(t => counts[t.category] = (counts[t.category] || 0) + 1);

    return `
      <input class="search" id="t-q" placeholder="🔍 기술 이름, 포지션, 메모 검색" value="${esc(techFilter.q)}">
      <div class="chips" style="margin:10px 0">
        <span class="chip ${techFilter.cat === 'all' ? 'on' : ''}" data-act="tcat" data-c="all">전체 ${st.techniques.length}</span>
        ${S.CATEGORIES.map(c => `<span class="chip ${techFilter.cat === c.id ? 'on' : ''}" data-act="tcat" data-c="${c.id}">${c.name} ${counts[c.id] || 0}</span>`).join('')}
      </div>
      <div class="spread" style="margin-bottom:10px"><span class="muted small">${list.length}개</span>
        <select id="t-sort" class="search" style="width:auto;padding:6px 10px;font-size:14px">
          ${[['recent', '최근 배운 순'], ['name', '이름순'], ['weak', '숙련도 낮은 순'], ['due', '복습 임박 순']].map(([v, n]) => `<option value="${v}" ${techFilter.sort === v ? 'selected' : ''}>${n}</option>`).join('')}
        </select></div>
      <div id="t-list">${list.length ? list.map(t => `
        <div class="list-item" data-act="openTech" data-id="${t.id}">
          <div class="grow"><div class="title">${esc(t.name)}</div>
            <div class="row small muted" style="margin-top:2px">${catBadge(t.category)} ${t.position ? esc(t.position) : ''}</div></div>
          <div style="text-align:right">${stars(t.mastery)}<div class="muted small">복습 ${relDays(t.review.due)}</div></div>
        </div>`).join('') : `<div class="empty">${st.techniques.length ? '조건에 맞는 기술이 없어요.' : '＋ 버튼으로 첫 기술을 기록해 보세요.'}</div>`}</div>
      <button class="fab" data-act="newTech">＋</button>`;
  }
  actions.tcat = d => { techFilter.cat = d.c; go('tech'); };
  actions.openTech = d => go('techDetail', { id: d.id });
  actions.newTech = () => openTechForm({});
  // 검색창/정렬은 입력 이벤트로
  document.addEventListener('input', e => {
    if (e.target.id === 't-q') {
      techFilter.q = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const q = $('#t-q'); q.focus(); q.setSelectionRange(pos, pos);
    }
  });
  document.addEventListener('change', e => { if (e.target.id === 't-sort') { techFilter.sort = e.target.value; render(); } });

  // ====================================================================
  // 기술 상세
  // ====================================================================
  let detailTab = '3d';
  function viewTechDetail() {
    const t = S.getTechnique(route.id);
    if (!t) return '<div class="empty">기술을 찾을 수 없어요.</div>';
    const sessions = S.state.sessions.filter(s => (s.techniqueIds || []).includes(t.id));
    const hist = t.review.history || [];
    const RL = { again: '다시', hard: '어려움', good: '좋음', easy: '쉬움' };
    if (detailTab === '3d') onMount(() => mountViewer(document, 'v-main', t.anim || BJJ3D.CATEGORY_DEFAULT[t.category]));
    else onMount(() => mountClips(t));
    onMount(() => { Videos.listByTech(t.id).then(l => { const c = $('#vid-count'); if (c) c.textContent = l.length ? l.length : ''; }).catch(() => {}); });
    return `
      <button class="btn sm" data-act="back">← 목록</button>
      <h2 style="margin-top:14px">${esc(t.name)}</h2>
      <div class="row wrap" style="margin-bottom:12px">${catBadge(t.category)} ${t.position ? `<span class="chip">${esc(t.position)}</span>` : ''} ${stars(t.mastery)}</div>
      <div class="seg" style="margin-bottom:10px">
        <button data-act="dtab" data-v="3d" class="${detailTab === '3d' ? 'on' : ''}">🧍 3D</button>
        <button data-act="dtab" data-v="video" class="${detailTab === 'video' ? 'on' : ''}">🎬 내 영상 <span id="vid-count" class="count"></span></button>
      </div>
      <div class="card">${detailTab === '3d' ? viewerHTML('v-main') : clipsHTML()}</div>
      <div class="card"><h3 style="margin-top:0">🥋 상세 움직임</h3><div id="steps-box">${stepsHTML(t)}</div></div>
      ${t.keyPoints ? `<div class="card"><h3 style="margin-top:0">💡 꼭 기억할 것</h3><div class="pre">${esc(t.keyPoints)}</div></div>` : ''}
      ${t.mistakes ? `<div class="card"><h3 style="margin-top:0">⚠️ 자주 하는 실수</h3><div class="pre">${esc(t.mistakes)}</div></div>` : ''}
      ${NotionSync.isLinked(t) && t.notion.url ? `<a class="btn block" href="${esc(t.notion.url)}" target="_blank" rel="noopener" style="margin-bottom:12px">📝 노션에서 보기 · 고치기</a>` : ''}
      ${t.video ? `<div class="card"><h3 style="margin-top:0">🎬 참고 영상</h3><a href="${esc(t.video)}" target="_blank" rel="noopener">${esc(t.video)}</a></div>` : ''}
      <div class="card"><h3 style="margin-top:0">🔁 복습</h3>
        <div class="grid3">
          <div class="stat"><b style="font-size:16px">${relDays(t.review.due)}</b><span>다음 복습</span></div>
          <div class="stat"><b>${hist.length}</b><span>복습 횟수</span></div>
          <div class="stat"><b>${t.review.interval || 0}일</b><span>현재 간격</span></div>
        </div>
        ${hist.length ? `<div class="muted small" style="margin-top:8px">최근: ${hist.slice(-5).reverse().map(h => `${h.date.slice(5)} ${RL[h.rating]}`).join(' · ')}</div>` : ''}
        <button class="btn primary block" style="margin-top:10px" data-act="reviewOne" data-id="${t.id}">지금 복습하기</button>
      </div>
      <div class="card"><h3 style="margin-top:0">📅 배운 · 연습한 날</h3>
        <div class="muted small">처음 배운 날: ${fmtFull(t.learnedDate)}</div>
        ${sessions.length ? `<div class="row wrap" style="margin-top:8px">${sessions.map(s => `<span class="chip" data-act="editSession" data-id="${s.id}">${fmtDate(s.date)}</span>`).join('')}</div>` : ''}</div>
      <div class="grid2"><button class="btn" data-act="editTech" data-id="${t.id}">✏️ 수정</button>
        <button class="btn danger" data-act="delTech" data-id="${t.id}">삭제</button></div>`;
  }
  actions.back = () => go('tech');
  actions.editTech = d => openTechForm(S.getTechnique(d.id));
  actions.delTech = d => {
    if (!confirm('이 기술을 삭제할까요? 일기에 연결된 기록과 이 기술의 영상도 함께 지워져요.')) return;
    S.deleteTechnique(d.id); Videos.removeByTech(d.id).catch(() => {}); go('tech');
  };
  actions.dtab = d => { detailTab = d.v; route.jump = null; render(); };

  // ---------- 상세 움직임 + 영상 시점 ----------
  const fmtSec = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  function stepsHTML(t) {
    const marks = t.stepMarks || {};
    if (!(t.steps || []).length) return '<div class="muted">아직 단계가 없어요. 수정에서 추가해 보세요.</div>';
    return `<ol class="steps">${t.steps.map((x, i) => `<li>${esc(x)}${marks[i]
      ? ` <button class="mark" data-act="jumpMark" data-i="${i}">▶ ${fmtSec(marks[i].s ?? marks[i].t)}</button>` : ''}</li>`).join('')}</ol>`;
  }
  actions.jumpMark = d => {
    const t = S.getTechnique(route.id), m = t && (t.stepMarks || {})[d.i];
    if (!m) return;
    if (detailTab === 'video' && clipCtl) { clipCtl.jump(m.videoId, m.t); clipCtl.scrollIntoView(); return; }
    detailTab = 'video'; route.jump = m; render();
  };

  // ---------- 내 영상 ----------
  let clipCtl = null;
  function clipsHTML() {
    return `<div id="clips">
      <div class="clip-stage" id="clip-stage"><video id="clip-video" muted playsinline webkit-playsinline autoplay></video>
        <div class="clip-empty" id="clip-empty">불러오는 중…</div></div>
      <div class="chips" id="clip-list" style="margin-top:10px"></div>
      <div class="viewer-opts">
        <div class="seg" id="clip-speed"><button data-v="0.25">0.25x</button><button data-v="0.5">0.5x</button><button data-v="1" class="on">1x</button></div>
        <button class="btn sm" id="clip-mirror">↔ 좌우 반전</button>
      </div>
      <div class="row" style="margin-top:10px">
        <button class="btn primary grow" id="clip-add">＋ 영상 추가</button>
        <button class="btn danger sm" id="clip-del" hidden>이 영상 삭제</button>
      </div>
      <div id="clip-marks"></div>
      <p class="muted small" style="margin-bottom:0">최대 ${Videos.MAX_SEC}초 구간을 잘라 작고 소리 없는 영상으로 이 기기에 저장해요.</p>
    </div>`;
  }
  function mountClips(t) {
    const video = $('#clip-video'), empty = $('#clip-empty');
    if (!video) return;
    let clips = [], cur = null, url = null, mirror = false, speed = 1, alive = true;

    const range = () => ({ s: cur.clipStart || 0, e: (cur.clipStart || 0) + cur.duration });
    // 원본 구간 저장(변환 불가 기기)도 같은 방식으로 반복되도록 직접 구간 반복
    const onTime = () => {
      if (!cur) return;
      const r = range();
      if (video.currentTime >= r.e - 0.02 || video.currentTime < r.s - 0.3) { video.currentTime = r.s; video.play().catch(() => {}); }
    };
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('ended', () => { if (cur) { video.currentTime = range().s; video.play().catch(() => {}); } });

    function select(id, at) {
      cur = clips.find(c => c.id === id) || clips[0] || null;
      if (url) { URL.revokeObjectURL(url); url = null; }
      empty.hidden = !!cur;
      video.hidden = !cur;
      $('#clip-del').hidden = !cur;
      if (!cur) {
        empty.innerHTML = '아직 영상이 없어요.<br><span class="small">아래 "＋ 영상 추가"로 연습 영상을 올려 보세요.</span>';
        video.removeAttribute('src'); renderList(); renderMarks(); return;
      }
      url = URL.createObjectURL(cur.blob);
      video.src = url;
      video.playbackRate = speed * (cur.rate || 1);
      video.onloadedmetadata = async () => {
        await Videos.fixDuration(video);
        video.currentTime = (cur.clipStart || 0) + (at || 0);
        video.playbackRate = speed * (cur.rate || 1);
        video.play().catch(() => {});
      };
      renderList(); renderMarks();
    }
    function renderList() {
      $('#clip-list').innerHTML = clips.map((c, i) => `<span class="chip ${cur && c.id === cur.id ? 'on' : ''}" data-clip="${c.id}">
        🎬 ${i + 1} · ${(c.duration / (c.rate || 1)).toFixed(1)}초 <span class="muted">${new Date(c.createdAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</span></span>`).join('');
    }
    function renderMarks() {
      const box = $('#clip-marks');
      if (!cur || !(t.steps || []).length) { box.innerHTML = ''; return; }
      const marks = t.stepMarks || {};
      box.innerHTML = `<h3>⏱ 단계에 영상 시점 연결</h3><p class="muted small" style="margin-top:0">원하는 장면에서 멈추고 "지금 시점"을 누르면 그 단계와 연결돼요.</p>` +
        t.steps.map((s, i) => {
          const m = marks[i];
          const here = m && m.videoId === cur.id;
          return `<div class="mark-row"><span class="grow">${i + 1}. ${esc(s)}</span>
            ${m ? `<button class="mark" data-jump="${i}">▶ ${fmtSec(m.s ?? m.t)}${here ? '' : ' (다른 영상)'}</button><button class="btn sm" data-unmark="${i}">✕</button>` : ''}
            <button class="btn sm" data-mark="${i}">지금 시점</button></div>`;
        }).join('');
    }
    function saveMarks(marks) {
      S.saveTechnique({ id: t.id, stepMarks: marks });
      Object.assign(t, S.getTechnique(t.id));
      $('#steps-box').innerHTML = stepsHTML(t);
      renderMarks();
    }
    function jump(videoId, at) {
      if (!cur || cur.id !== videoId) return select(videoId, at);
      video.currentTime = (cur.clipStart || 0) + at; video.play().catch(() => {});
    }

    $('#clip-list').onclick = e => { const c = e.target.closest('[data-clip]'); if (c) select(c.dataset.clip); };
    $('#clip-speed').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      speed = Number(b.dataset.v); if (cur) video.playbackRate = speed * (cur.rate || 1);
      $$('#clip-speed button').forEach(x => x.classList.toggle('on', x === b));
    };
    $('#clip-mirror').onclick = e => { mirror = !mirror; video.classList.toggle('mirror', mirror); e.target.classList.toggle('primary', mirror); };
    $('#clip-add').onclick = () => pickVideo(t, id => refresh(id));
    $('#clip-del').onclick = async () => {
      if (!cur || !confirm('이 영상을 삭제할까요?')) return;
      const id = cur.id;
      await Videos.remove(id);
      const marks = Object.assign({}, t.stepMarks || {});
      Object.keys(marks).forEach(k => { if (marks[k].videoId === id) delete marks[k]; });
      saveMarks(marks);
      refresh();
    };
    $('#clip-marks').onclick = e => {
      const b = e.target.closest('button'); if (!b || !cur) return;
      const marks = Object.assign({}, t.stepMarks || {});
      if (b.dataset.mark !== undefined) {
        const ft = Math.max(0, video.currentTime - (cur.clipStart || 0));
        marks[b.dataset.mark] = { videoId: cur.id, t: +ft.toFixed(2), s: +(ft / (cur.rate || 1)).toFixed(2) };
        saveMarks(marks); toast(`${Number(b.dataset.mark) + 1}단계에 ${fmtSec(marks[b.dataset.mark].s)} 연결`);
      } else if (b.dataset.unmark !== undefined) { delete marks[b.dataset.unmark]; saveMarks(marks); }
      else if (b.dataset.jump !== undefined) { const m = marks[b.dataset.jump]; jump(m.videoId, m.t); }
    };

    async function refresh(selectId) {
      try { clips = await Videos.listByTech(t.id); } catch (e) { empty.textContent = '영상 저장소를 열 수 없어요: ' + e.message; return; }
      if (!alive) return;
      const c = $('#vid-count'); if (c) c.textContent = clips.length || '';
      const j = route.jump; route.jump = null;
      if (j && clips.some(x => x.id === j.videoId)) select(j.videoId, j.t);
      else select(selectId || (cur && clips.some(x => x.id === cur.id) ? cur.id : clips[0] && clips[0].id));
    }
    clipCtl = { jump, scrollIntoView: () => $('#clip-stage').scrollIntoView({ behavior: 'smooth', block: 'center' }) };
    refresh();
    return () => { alive = false; clipCtl = null; video.pause(); video.removeAttribute('src'); video.load(); if (url) URL.revokeObjectURL(url); };
  }

  // 영상 고르기 → 구간 선택 → 변환 → 저장
  function pickVideo(t, done) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'video/*';
    inp.onchange = () => { const f = inp.files[0]; if (f) openClipEditor(t, f, done); };
    inp.click();
  }
  async function openClipEditor(t, file, done) {
    const srcUrl = URL.createObjectURL(file);
    let v;
    try { v = await Videos.loadVideo(srcUrl); } catch (e) { URL.revokeObjectURL(srcUrl); return alert(e.message); }
    const dur = v.duration;
    const maxLen = Math.min(Videos.MAX_SEC, dur);
    const canEncode = !!Videos.recorderMime();
    let start = 0, len = maxLen, abort = null, wake = null;

    openModal('영상 구간 자르기', `
      <div class="clip-stage" id="ed-stage"></div>
      <div class="field" style="margin-top:12px"><label>시작 <b id="ed-start-l"></b></label>
        <input type="range" id="ed-start" min="0" max="${Math.max(0, dur - 0.5).toFixed(2)}" step="0.05" value="0"></div>
      <div class="field"><label>길이 <b id="ed-len-l"></b> (최대 ${Videos.MAX_SEC}초)</label>
        <input type="range" id="ed-len" min="0.5" max="${maxLen.toFixed(2)}" step="0.05" value="${maxLen.toFixed(2)}"></div>
      <div class="field"><label>메모 (선택)</label><input id="ed-title" placeholder="예: 오른쪽 암바 드릴"></div>
      ${canEncode ? '' : '<p class="small" style="color:var(--warn)">이 기기는 영상 변환을 지원하지 않아 원본을 그대로 저장하고 고른 구간만 반복 재생해요 (용량이 커요).</p>'}
      <div class="progress" id="ed-prog" hidden><i style="width:0%"></i></div>
      <p class="muted small" id="ed-msg">원본 ${v.videoWidth}×${v.videoHeight} · ${dur.toFixed(1)}초 · ${(file.size / 1048576).toFixed(1)}MB</p>
      <div class="grid2"><button class="btn" id="ed-preview">▶ 구간 미리보기</button><button class="btn primary" id="ed-save">✂️ 자르고 저장</button></div>`,
    root => {
      v.className = 'ed-video';
      $('#ed-stage', root).appendChild(v);
      const lbl = () => {
        $('#ed-start-l', root).textContent = fmtSec(start);
        $('#ed-len-l', root).textContent = `${len.toFixed(1)}초 (${fmtSec(start)} ~ ${fmtSec(Math.min(dur, start + len))})`;
      };
      const clampLen = () => { len = Math.min(len, Math.min(Videos.MAX_SEC, dur - start)); $('#ed-len', root).value = len; };
      lbl(); v.currentTime = 0.01;
      let previewing = false;
      const stopPreview = () => { previewing = false; v.pause(); $('#ed-preview', root).textContent = '▶ 구간 미리보기'; };
      v.addEventListener('timeupdate', () => { if (previewing && v.currentTime >= start + len) { v.currentTime = start; } });
      $('#ed-start', root).oninput = e => { start = Number(e.target.value); clampLen(); lbl(); stopPreview(); v.currentTime = start; };
      $('#ed-len', root).oninput = e => { len = Math.max(0.5, Math.min(Number(e.target.value), dur - start)); lbl(); stopPreview(); v.currentTime = Math.min(dur, start + len); };
      $('#ed-preview', root).onclick = e => {
        if (previewing) return stopPreview();
        previewing = true; v.currentTime = start; v.play().catch(() => {}); e.target.textContent = '⏸ 멈춤';
      };
      $('#ed-save', root).onclick = async () => {
        stopPreview();
        const btns = $$('#ed-save, #ed-preview, #ed-start, #ed-len', root);
        btns.forEach(b => b.disabled = true);
        const prog = $('#ed-prog', root), msg = $('#ed-msg', root);
        try {
          let data;
          if (canEncode) {
            prog.hidden = false;
            msg.textContent = '변환 중… 화면을 켜 둔 채로 기다려 주세요.';
            try { wake = navigator.wakeLock && await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
            abort = new AbortController();
            data = await Videos.transcode(v, start, len, { signal: abort.signal, onProgress: p => { $('i', prog).style.width = Math.round(p * 100) + '%'; } });
          } else {
            data = Videos.rawClip(file, start, len, v);
          }
          const clip = await Videos.addClip(t.id, data, $('#ed-title', root).value.trim());
          abort = null;
          closeModal();
          toast(`저장했어요 · ${(data.blob.size / 1048576).toFixed(1)}MB`);
          done && done(clip.id);
        } catch (e) {
          if (abort) msg.textContent = '실패: ' + e.message;
          prog.hidden = true; btns.forEach(b => b.disabled = false);
        } finally {
          if (wake) { wake.release().catch(() => {}); wake = null; }
        }
      };
      return () => { if (abort) abort.abort(); v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(srcUrl); };
    });
  }
  actions.reviewOne = d => go('review', { queue: [d.id], i: 0, revealed: false });

  function openTechForm(t) {
    const isNew = !t.id;
    t = Object.assign({ name: '', category: 'guard', position: '', steps: [], keyPoints: '', mistakes: '', video: '', anim: '', mastery: 1, learnedDate: S.today() }, t);
    const lock = NotionSync.isLinked(t) ? 'readonly style="opacity:.6"' : '';
    const html = `
      ${lock ? `<div class="card small" style="margin-top:0">📝 이 기술은 노션과 연결돼 있어요. 이름 · 움직임 · 기억할 것 · 실수는 <a href="${esc(t.notion.url || '#')}" target="_blank" rel="noopener">노션에서</a> 고쳐 주세요. 숙련도 · 날짜 · 영상 링크는 여기서 고쳐도 노션에 반영돼요.</div>` : ''}
      <div class="field"><label>기술 이름</label><input id="t-name" value="${esc(t.name)}" placeholder="예: 클로즈드 가드 암바" ${lock}></div>
      <div class="grid2">
        <div class="field"><label>분류</label><select id="t-cat">${S.CATEGORIES.map(c => `<option value="${c.id}" ${c.id === t.category ? 'selected' : ''}>${c.name}</option>`).join('')}</select></div>
        <div class="field"><label>포지션</label><input id="t-pos" list="poslist" value="${esc(t.position)}" placeholder="예: 클로즈드 가드">
          <datalist id="poslist">${S.POSITIONS.map(p => `<option value="${esc(p)}">`).join('')}</datalist></div>
      </div>
      <div class="field"><label>상세 움직임 (한 줄에 한 단계)</label><textarea id="t-steps" rows="5" ${lock} placeholder="1. 상대 소매를 잡는다&#10;2. 발을 골반에 댄다&#10;3. …">${esc((t.steps || []).join('\n'))}</textarea></div>
      <div class="field"><label>꼭 기억할 것</label><textarea id="t-key" ${lock} placeholder="디테일, 관장님 팁">${esc(t.keyPoints)}</textarea></div>
      <div class="field"><label>자주 하는 실수</label><textarea id="t-mis" ${lock} style="min-height:70px">${esc(t.mistakes)}</textarea></div>
      <div class="field"><label>3D 동작</label><select id="t-anim">
        ${BJJ3D.presetList().map(p => `<option value="${p.id}" ${p.id === t.anim ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
        <div class="muted small" style="margin-top:4px">가장 비슷한 흐름을 골라 주세요. 분류를 바꾸면 자동으로 추천돼요.</div></div>
      <div class="grid2">
        <div class="field"><label>처음 배운 날</label><input type="date" id="t-date" value="${t.learnedDate || S.today()}"></div>
        <div class="field"><label>숙련도</label><select id="t-mas">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === t.mastery ? 'selected' : ''}>${'★'.repeat(n)} ${['배움', '드릴 가능', '가끔 성공', '자주 성공', '주무기'][n - 1]}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>참고 영상 링크 (선택)</label><input id="t-video" type="url" value="${esc(t.video)}" placeholder="https://youtube.com/…"></div>
      <button class="btn primary block" id="t-save">저장</button>`;
    openModal(isNew ? '새 기술 기록' : '기술 수정', html, root => {
      if (!t.anim) $('#t-anim', root).value = BJJ3D.CATEGORY_DEFAULT[t.category];
      let animTouched = !!t.anim && !isNew;
      $('#t-anim', root).onchange = () => { animTouched = true; };
      $('#t-cat', root).onchange = e => { if (!animTouched) $('#t-anim', root).value = BJJ3D.CATEGORY_DEFAULT[e.target.value]; };
      $('#t-save', root).onclick = () => {
        const name = $('#t-name', root).value.trim();
        if (!name) return alert('기술 이름을 입력해 주세요.');
        const steps = $('#t-steps', root).value.split('\n').map(x => x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
        // 단계 문장이 그대로 남아 있으면 영상 시점 연결도 따라가게 (순서가 바뀌어도 유지)
        const oldMarks = t.stepMarks || {}, stepMarks = {};
        Object.keys(oldMarks).forEach(i => { const n = steps.indexOf((t.steps || [])[i]); if (n >= 0) stepMarks[n] = oldMarks[i]; });
        const saved = S.saveTechnique({ id: t.id, name, category: $('#t-cat', root).value, position: $('#t-pos', root).value.trim(),
          steps, stepMarks,
          keyPoints: $('#t-key', root).value.trim(), mistakes: $('#t-mis', root).value.trim(), video: $('#t-video', root).value.trim(),
          anim: $('#t-anim', root).value, mastery: Number($('#t-mas', root).value), learnedDate: $('#t-date', root).value || S.today() });
        closeModal(); toast('저장했어요'); go('techDetail', { id: saved.id });
      };
    });
  }

  // ====================================================================
  // 복습
  // ====================================================================
  function viewReview() {
    if (route.queue) return viewReviewCard();
    const due = S.dueTechniques();
    const upcoming = S.state.techniques.filter(t => t.review.due > S.today() && t.review.due <= S.addDays(S.today(), 7))
      .sort((a, b) => a.review.due.localeCompare(b.review.due));
    return `
      <div class="card" style="text-align:center">
        <div class="muted">오늘 복습할 기술</div>
        <div style="font-size:42px;font-weight:800">${due.length}</div>
        <button class="btn primary block" data-act="startReview" ${due.length ? '' : 'disabled'}>복습 시작</button>
        <div style="height:8px"></div>
        <button class="btn block" data-act="randomReview" ${S.state.techniques.length ? '' : 'disabled'}>🎲 아무거나 5개 복습</button>
      </div>
      <p class="muted small">잘 기억할수록 복습 간격이 길어지고, 헷갈리면 다시 짧아져요 (간격 반복 학습).</p>
      ${due.length ? `<h2>오늘</h2>${due.map(reviewRow).join('')}` : ''}
      <h2>다가오는 7일</h2>
      ${upcoming.length ? upcoming.map(reviewRow).join('') : '<div class="empty">예정된 복습이 없어요.</div>'}`;
  }
  const reviewRow = t => `<div class="list-item" data-act="openTech" data-id="${t.id}"><div class="grow"><div class="title">${esc(t.name)}</div>
    <div class="small">${catBadge(t.category)}</div></div><div class="muted small">${relDays(t.review.due)}</div></div>`;
  actions.startReview = () => go('review', { queue: S.dueTechniques().map(t => t.id), i: 0, revealed: false });
  actions.randomReview = () => {
    const ids = S.state.techniques.map(t => t.id).sort(() => Math.random() - 0.5).slice(0, 5);
    go('review', { queue: ids, i: 0, revealed: false });
  };

  function viewReviewCard() {
    const { queue, i } = route;
    if (i >= queue.length) {
      return `<div class="card flash"><div style="font-size:44px">🎉</div><div class="name">복습 완료!</div>
        <p class="muted">${queue.length}개 기술을 복습했어요. 매트 위에서 써먹어 봐요.</p>
        <button class="btn primary block" data-act="goReviewHome">확인</button></div>`;
    }
    const t = S.getTechnique(queue[i]);
    if (!t) { route.i++; return viewReviewCard(); }
    const pct = Math.round(i / queue.length * 100);
    const iv = r => { const n = S.previewInterval(t, r); return n <= 1 ? '1일' : n < 30 ? n + '일' : Math.round(n / 30) + '달'; };
    if (route.revealed) onMount(() => mountViewer(document, 'v-rev', t.anim || BJJ3D.CATEGORY_DEFAULT[t.category]));
    return `
      <div class="spread small muted" style="margin-bottom:6px"><span>${i + 1} / ${queue.length}</span><button class="btn sm" data-act="goReviewHome">그만하기</button></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="card flash" style="margin-top:12px">
        ${catBadge(t.category)}
        <div class="name">${esc(t.name)}</div>
        <div class="muted">${esc(t.position || '')}</div>
        ${route.revealed ? '' : `<p>머릿속으로 순서를 떠올려 보세요.<br><span class="muted small">어디를 잡고, 어떻게 움직이고, 어떻게 끝내나요?</span></p>
          <button class="btn primary block" data-act="reveal">정답 보기</button>`}
      </div>
      ${route.revealed ? `
        <div class="card">${(t.steps || []).length ? `<ol class="steps">${t.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '<div class="muted">기록된 단계가 없어요.</div>'}
          ${t.keyPoints ? `<div class="pre" style="margin-top:8px">💡 ${esc(t.keyPoints)}</div>` : ''}</div>
        <div class="card">${viewerHTML('v-rev')}</div>
        <p class="muted small" style="text-align:center">얼마나 잘 기억났나요?</p>
        <div class="rate">
          <button class="btn danger" data-act="rate" data-r="again">다시<small>${iv('again')}</small></button>
          <button class="btn" data-act="rate" data-r="hard">어려움<small>${iv('hard')}</small></button>
          <button class="btn" data-act="rate" data-r="good" style="background:#1d4b37">좋음<small>${iv('good')}</small></button>
          <button class="btn primary" data-act="rate" data-r="easy">쉬움<small>${iv('easy')}</small></button>
        </div>` : ''}`;
  }
  actions.reveal = () => { route.revealed = true; render(); };
  actions.rate = d => { S.review(route.queue[route.i], d.r); route.i++; route.revealed = false; render(); window.scrollTo(0, 0); };
  actions.goReviewHome = () => go('review');

  // ====================================================================
  // 나 (프로필, 벨트, 능력치, 성장, 실력 체크, 백업)
  // ====================================================================
  function viewMe() {
    const st = S.state, p = st.profile;
    const cur = S.currentBelt();
    const ab = S.abilitiesAt();
    const power = Math.round(ab.reduce((a, x) => a + x.value, 0) / ab.length);
    const attended = st.sessions.filter(s => s.status === 'attended');
    const totalRounds = attended.reduce((a, s) => a + (s.rounds || 0), 0);
    const ck = checklistSummary();

    onMount(() => drawRadar(ab));
    onMount(() => drawGrowth());

    return `
      <div class="card">
        <div class="spread"><div><b style="font-size:17px">${esc(p.name || '나')}</b><div class="muted small">${esc(p.gym || '체육관 미설정')}</div></div>
          <button class="btn sm" data-act="editProfile">설정</button></div>
        <div class="muted small" style="margin-top:8px">주짓수 시작: ${fmtFull(p.startDate)}${p.startDate ? ` · D+${S.diffDays(p.startDate, S.today()) + 1}` : ''}</div>
        <div class="grid3" style="margin-top:10px">
          <div class="stat"><b>${attended.length}</b><span>총 출석</span></div>
          <div class="stat"><b>${st.techniques.length}</b><span>아는 기술</span></div>
          <div class="stat"><b>${totalRounds}</b><span>스파링 라운드</span></div>
        </div>
      </div>

      <h2>벨트 <button class="btn sm" data-act="addBelt">＋ 승급 기록</button></h2>
      <div class="card">
        <div class="spread" style="margin-bottom:8px"><b>${esc(beltName(cur))}</b><span class="muted small">${cur.date ? fmtFull(cur.date) : ''}</span></div>
        ${beltHTML(cur.belt, cur.stripes)}
        ${st.belts.length ? `<div style="margin-top:12px">${st.belts.slice().reverse().map((b, i, arr) => {
          const prev = arr[i + 1];
          const gap = prev ? S.diffDays(prev.date, b.date) : null;
          return `<div class="spread" style="padding:6px 0;border-top:1px solid var(--line)">
            <div class="row"><div style="width:44px">${beltHTML(b.belt, b.stripes).replace('height:', '')}</div><span>${esc(beltName(b))}</span></div>
            <div class="row"><span class="muted small">${b.date}${gap !== null ? ` (+${gap}일)` : ''}</span><button class="btn sm" data-act="delBelt" data-id="${b.id}">✕</button></div></div>`;
        }).join('')}</div>` : '<div class="muted small" style="margin-top:8px">승급 기록을 추가해 보세요.</div>'}
      </div>

      <h2>능력치 <span class="muted small">종합 ${power}</span></h2>
      <div class="card"><div class="chart-box"><canvas id="c-radar"></canvas></div>
        <p class="muted small">기술 수 × 숙련도 × 복습 횟수로 분야별 점수를 계산해요. 꾸준함은 최근 60일 출석과 드릴 기록이에요.</p></div>

      <h2>성장 그래프</h2>
      <div class="card"><div class="chart-box"><canvas id="c-growth"></canvas></div></div>

      <h2>실력 체크 <button class="btn sm" data-act="openChecklist">체크하기</button></h2>
      <div class="card" data-act="openChecklist" style="cursor:pointer">
        <b>${esc(ck.verdict)}</b>
        ${ck.levels.map(l => `<div style="margin-top:10px"><div class="spread small"><span>${esc(l.level)}</span><span>${l.pct}%</span></div>
          <div class="progress"><i style="width:${l.pct}%"></i></div></div>`).join('')}
        <p class="muted small" style="margin-bottom:0">필수 기술을 "배움 / 스파링에서 사용"으로 체크하면 현재 수준을 진단해요.</p>
      </div>

      <h2>노션 동기화</h2>
      ${notionCardHTML()}

      <h2>데이터</h2>
      <div class="card">
        <p class="muted small" style="margin-top:0">기록과 영상은 이 기기에만 저장돼요. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 꼭 백업하세요.</p>
        <div class="grid2"><button class="btn" data-act="exportData">⬇️ 기록만 백업</button><button class="btn" data-act="exportFull">🎬 영상 포함 백업</button></div>
        <div style="height:8px"></div>
        <div class="grid2"><button class="btn" data-act="importData">⬆️ 백업 불러오기</button><button class="btn" data-act="diagnose">🩺 기기 점검</button></div>
        <div style="height:8px"></div>
        <div class="grid2"><button class="btn" data-act="sample">샘플 데이터</button><button class="btn danger" data-act="resetData">전체 초기화</button></div>
      </div>`;
  }

  actions.editProfile = () => {
    const p = S.state.profile;
    openModal('프로필 설정', `
      <div class="field"><label>이름 (닉네임)</label><input id="p-name" value="${esc(p.name)}"></div>
      <div class="field"><label>체육관</label><input id="p-gym" value="${esc(p.gym)}"></div>
      <div class="field"><label>주짓수 시작한 날</label><input type="date" id="p-start" value="${p.startDate}"></div>
      <div class="field"><label>수업 시간표 (부) — 한 줄에 하나</label><textarea id="p-slots">${esc(p.classSlots.join('\n'))}</textarea></div>
      ${S.state.belts.length ? '' : `<div class="field"><label>현재 벨트</label><div class="grid2">
        <select id="p-belt">${S.BELTS.map(b => `<option value="${b.id}">${b.name}</option>`).join('')}</select>
        <select id="p-stripe">${[0, 1, 2, 3, 4].map(n => `<option value="${n}">${n}그랄</option>`).join('')}</select></div></div>`}
      <button class="btn primary block" id="p-save">저장</button>`, root => {
      $('#p-save', root).onclick = () => {
        const start = $('#p-start', root).value;
        Object.assign(p, { name: $('#p-name', root).value.trim(), gym: $('#p-gym', root).value.trim(), startDate: start,
          classSlots: $('#p-slots', root).value.split('\n').map(x => x.trim()).filter(Boolean) });
        S.save();
        const bs = $('#p-belt', root);
        if (bs) S.addBelt({ belt: bs.value, stripes: Number($('#p-stripe', root).value), date: start || S.today() });
        closeModal(); toast('저장했어요'); render();
      };
    });
  };
  actions.addBelt = () => {
    const cur = S.currentBelt();
    const nextStripe = cur.stripes < 4 ? { belt: cur.belt, stripes: cur.stripes + 1 }
      : { belt: (S.BELTS[S.BELTS.findIndex(b => b.id === cur.belt) + 1] || S.BELTS[4]).id, stripes: 0 };
    openModal('승급 기록', `
      <div class="grid2"><div class="field"><label>벨트</label><select id="b-belt">${S.BELTS.map(b => `<option value="${b.id}" ${b.id === nextStripe.belt ? 'selected' : ''}>${b.name}</option>`).join('')}</select></div>
        <div class="field"><label>그랄(스트라이프)</label><select id="b-stripe">${[0, 1, 2, 3, 4].map(n => `<option value="${n}" ${n === nextStripe.stripes ? 'selected' : ''}>${n}그랄</option>`).join('')}</select></div></div>
      <div class="field"><label>승급한 날</label><input type="date" id="b-date" value="${S.today()}"></div>
      <button class="btn primary block" id="b-save">🎉 기록하기</button>`, root => {
      $('#b-save', root).onclick = () => {
        S.addBelt({ belt: $('#b-belt', root).value, stripes: Number($('#b-stripe', root).value), date: $('#b-date', root).value || S.today() });
        closeModal(); toast('승급 축하해요! 🥋'); render();
      };
    });
  };
  actions.delBelt = d => { if (confirm('이 승급 기록을 삭제할까요?')) { S.deleteBelt(d.id); render(); } };

  // ---------- 차트 ----------
  const chartColors = { grid: 'rgba(255,255,255,.08)', text: '#aab3c5' };
  function drawRadar(ab) {
    const el = $('#c-radar'); if (!el) return;
    if (typeof Chart === 'undefined') { el.parentNode.innerHTML = '<div class="empty">그래프를 불러오지 못했어요 (인터넷 필요).</div>'; return; }
    const prev = S.abilitiesAt(S.addDays(S.today(), -90));
    const c = new Chart(el, {
      type: 'radar',
      data: { labels: ab.map(a => a.name), datasets: [
        { label: '지금', data: ab.map(a => a.value), borderColor: '#4f8cff', backgroundColor: 'rgba(79,140,255,.25)', pointBackgroundColor: '#4f8cff', borderWidth: 2 },
        { label: '3개월 전', data: prev.map(a => a.value), borderColor: 'rgba(170,179,197,.7)', backgroundColor: 'rgba(170,179,197,.08)', borderDash: [4, 4], pointRadius: 0, borderWidth: 1.5 },
      ]},
      options: { maintainAspectRatio: false, plugins: { legend: { labels: { color: chartColors.text, boxWidth: 12 } } },
        scales: { r: { min: 0, max: 100, ticks: { display: false, stepSize: 25 }, grid: { color: chartColors.grid }, angleLines: { color: chartColors.grid },
          pointLabels: { color: '#dfe5f0', font: { size: 12 } } } } },
    });
    return () => c.destroy();
  }
  function drawGrowth() {
    const el = $('#c-growth'); if (!el) return;
    if (typeof Chart === 'undefined') { el.parentNode.innerHTML = '<div class="empty">그래프를 불러오지 못했어요 (인터넷 필요).</div>'; return; }
    const st = S.state;
    const firstDate = [st.profile.startDate, ...st.sessions.map(s => s.date), ...st.techniques.map(t => t.learnedDate)].filter(Boolean).sort()[0];
    if (!firstDate) { el.parentNode.innerHTML = '<div class="empty">기록이 쌓이면 성장 그래프가 그려져요.</div>'; return; }
    const months = [];
    const d = S.parse(firstDate); d.setDate(1);
    const end = S.parse(S.today());
    while (d <= end) { months.push(S.fmt(d).slice(0, 7)); d.setMonth(d.getMonth() + 1); }
    const lastDay = ym => { const [y, m] = ym.split('-').map(Number); const e = S.fmt(new Date(y, m, 0)); return e > S.today() ? S.today() : e; };
    const monthly = months.map(ym => st.sessions.filter(s => s.status === 'attended' && s.date.startsWith(ym)).length);
    const techs = months.map(ym => st.techniques.filter(t => (t.learnedDate || t.createdAt) <= lastDay(ym)).length);
    const power = months.map(ym => { const a = S.abilitiesAt(lastDay(ym)); return Math.round(a.reduce((x, y) => x + y.value, 0) / a.length); });
    const belts = months.map(ym => st.belts.filter(b => b.date.startsWith(ym)).map(beltName).join(', '));
    const c = new Chart(el, {
      data: { labels: months.map(m => `${Number(m.slice(5))}월`), datasets: [
        { type: 'bar', label: '월 출석', data: monthly, backgroundColor: 'rgba(43,182,115,.55)', borderRadius: 4, yAxisID: 'y' },
        { type: 'line', label: '아는 기술', data: techs, borderColor: '#ff8a3d', backgroundColor: '#ff8a3d', tension: .3, yAxisID: 'y' },
        { type: 'line', label: '종합 능력치', data: power, borderColor: '#4f8cff', backgroundColor: '#4f8cff', tension: .3, yAxisID: 'y1' },
      ]},
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { color: chartColors.text, boxWidth: 12 } },
          tooltip: { callbacks: { footer: items => belts[items[0].dataIndex] ? '🥋 ' + belts[items[0].dataIndex] : '' } } },
        scales: { x: { ticks: { color: chartColors.text }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: chartColors.text, precision: 0 }, grid: { color: chartColors.grid } },
          y1: { position: 'right', min: 0, max: 100, ticks: { color: '#7fa6ff' }, grid: { display: false } } } },
    });
    return () => c.destroy();
  }

  // ---------- 실력 체크 ----------
  function checklistSummary() {
    const st = S.state;
    const levels = S.CHECKLIST.map(g => {
      const total = g.items.length * 2;
      const got = g.items.reduce((a, [id]) => a + (st.checklist[id] || 0), 0);
      return { level: g.level, pct: Math.round(got / total * 100) };
    });
    const [b, m] = levels.map(l => l.pct);
    const verdict = b < 25 ? '입문 단계 — 기본기를 쌓는 중이에요'
      : b < 60 ? '기초 다지는 중 — 화이트벨트 커리큘럼 진행 중'
      : b < 85 ? '블루벨트 준비 단계 — 기초 기술 대부분을 익혔어요'
      : m < 40 ? '블루벨트 수준 — 기초가 탄탄해요. 중급 가드를 넓혀 보세요'
      : m < 80 ? '퍼플벨트를 향해 — 중급 기술을 쌓는 중이에요' : '퍼플벨트 수준 — 자신만의 게임이 생겼어요';
    return { levels, verdict };
  }
  actions.openChecklist = () => {
    const st = S.state;
    const names = st.techniques.map(t => t.name);
    const LV = ['모름', '배움', '스파링 사용'];
    const html = `<p class="muted small" style="margin-top:0">항목을 누를 때마다 모름 → 배움 → 스파링 사용으로 바뀌어요. 📝 표시는 기술 노트에 기록된 기술이에요.</p>` +
      S.CHECKLIST.map(g => `<h3>${esc(g.level)}</h3><div class="card" style="padding:4px 14px">${g.items.map(([id, name, cat, kws]) => {
        const v = st.checklist[id] || 0;
        const noted = names.some(n => kws.some(k => n.includes(k)));
        return `<div class="check-item" data-ck="${id}"><span class="lv l${v}">${LV[v]}</span>
          <span class="grow">${esc(name)} ${noted ? '📝' : ''}</span>${catBadge(cat)}</div>`;
      }).join('')}</div>`).join('');
    openModal('실력 체크', html, root => {
      root.addEventListener('click', e => {
        const it = e.target.closest('[data-ck]'); if (!it) return;
        const v = ((st.checklist[it.dataset.ck] || 0) + 1) % 3;
        S.setChecklist(it.dataset.ck, v);
        const lv = $('.lv', it); lv.className = `lv l${v}`; lv.textContent = LV[v];
      });
      return () => render();
    });
  };

  // ---------- 백업 ----------
  // 아이폰(특히 홈 화면 앱)에서는 다운로드 링크가 잘 안 되므로 공유 시트("파일에 저장")를 우선 사용
  async function saveFile(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  actions.exportData = () => saveFile(new Blob([S.exportJSON()], { type: 'application/json' }), `bjj-diary-${S.today()}.json`);
  actions.exportFull = async () => {
    try {
      const list = await Videos.all();
      const size = list.reduce((a, v) => a + v.blob.size, 0);
      if (size > 150 * 1048576 && !confirm(`영상이 ${(size / 1048576).toFixed(0)}MB라 백업 파일이 커요 (약 ${(size * 1.37 / 1048576).toFixed(0)}MB). 계속할까요?`)) return;
      toast('백업 파일 만드는 중…');
      const payload = JSON.stringify({ format: 'bjj-diary-full', version: 1, exportedAt: new Date().toISOString(),
        state: S.state, videos: await Videos.exportAll() });
      await saveFile(new Blob([payload], { type: 'application/json' }), `bjj-diary-full-${S.today()}.json`);
    } catch (e) { alert('백업 실패: ' + e.message); }
  };
  actions.importData = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.format === 'bjj-diary-full') {
          if (!confirm(`영상 포함 백업이에요 (영상 ${data.videos.length}개). 지금 기록과 영상을 모두 이 백업으로 바꿀까요?`)) return;
          S.importJSON(JSON.stringify(data.state));
          await Videos.importAll(data.videos);
        } else {
          if (!confirm('기록만 있는 백업이에요. 지금 기록을 이 백업으로 바꿀까요? (이 기기의 영상은 그대로 둬요)')) return;
          S.importJSON(JSON.stringify(data));
        }
        toast('불러왔어요'); go('home');
      } catch (e) { alert('불러오기 실패: ' + e.message); }
    };
    inp.click();
  };
  actions.resetData = async () => {
    if (confirm('모든 기록과 영상을 지울까요? 되돌릴 수 없어요.') && confirm('정말 삭제할까요? 백업을 먼저 해 두는 걸 추천해요.')) {
      S.reset(); await Videos.clear().catch(() => {}); go('home');
    }
  };
  actions.diagnose = async () => {
    openModal('기기 점검', '<div class="empty">확인 중…</div>');
    const rows = await Videos.diagnose();
    if ($('#modal').hidden) return;
    $('#sheet').innerHTML = `<div class="sheet-head"><b>기기 점검</b><button class="x" data-act="closeModal">✕</button></div>
      <div class="card" style="padding:4px 14px">${rows.map(([k, v, ok]) => `<div class="check-item" style="cursor:default">
        <span class="grow">${esc(k)}</span><span class="small" style="color:${ok ? 'var(--good)' : 'var(--warn)'}">${esc(v)}</span></div>`).join('')}</div>
      <p class="muted small">아이폰은 홈 화면에 추가한 앱으로 쓰면 저장 공간이 더 안정적이에요. 홈 화면 앱과 Safari 탭은 저장소가 서로 달라서, 한쪽에 저장한 기록·영상은 다른 쪽에 보이지 않아요.</p>`;
  };

  // ---------- 노션 동기화 ----------
  function notionCardHTML() {
    const c = NotionSync.config(), last = (S.state.notion || {}).lastSync;
    if (!c) return `<div class="card"><p class="muted small" style="margin-top:0">노션 "나의 주짓수 데이터베이스"와 기록을 주고받아요. 연결 코드가 있으면 연결할 수 있어요.</p>
      <button class="btn block" data-act="notionSetup">🔗 노션 연결하기</button></div>`;
    return `<div class="card">
      <div class="spread"><span class="small">마지막 동기화</span><span class="muted small" id="notion-last">${last ? new Date(last).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '아직 안 함'}</span></div>
      <div style="height:8px"></div>
      <button class="btn primary block" data-act="notionSync" id="notion-btn">🔄 지금 동기화</button>
      <p class="muted small" style="margin-bottom:0">앱을 열 때도 자동으로 동기화해요. 기술 본문과 일기는 노션에서 고치고, 숙련도 · 날짜 · 영상 링크 · 컨디션 · 라운드 · 부는 어느 쪽에서 고쳐도 돼요. 복습 기록 · 연습 영상 · 벨트는 이 기기에만 있어요.</p>
      <div style="height:8px"></div><button class="btn sm" data-act="notionOff">연결 해제</button></div>`;
  }
  actions.notionSetup = () => {
    openModal('노션 연결', `
      <div class="field"><label>연결 코드</label><textarea id="n-code" rows="3" placeholder="https://….workers.dev|비밀번호" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
        <div class="muted small" style="margin-top:4px">컴퓨터에서 복사한 연결 코드를 그대로 붙여넣으세요. 이 코드는 노션 일기를 여는 열쇠라 다른 사람에게 보내지 마세요.</div></div>
      <button class="btn primary block" id="n-save">연결하고 동기화</button>`, root => {
      $('#n-save', root).onclick = () => {
        const m = $('#n-code', root).value.trim().match(/^(https:\/\/\S+?)\s*\|\s*(\S+)$/);
        if (!m) return alert('연결 코드 모양이 달라요. "https://…|비밀번호" 한 줄을 그대로 붙여넣어 주세요.');
        NotionSync.setConfig({ url: m[1], key: m[2] }); closeModal(); runNotionSync(false);
      };
    });
  };
  actions.notionOff = () => {
    if (!confirm('이 기기에서 노션 연결을 해제할까요? 기록은 그대로 남아요.')) return;
    NotionSync.setConfig(null); render();
  };
  actions.notionSync = () => runNotionSync(false);
  async function runNotionSync(quiet) {
    if (!NotionSync.config() || NotionSync.running) return;
    const btn = () => $('#notion-btn');
    try {
      const r = await NotionSync.sync(msg => { if (btn()) { btn().disabled = true; btn().textContent = msg; } });
      const parts = [r.added && `새 기록 ${r.added}`, r.pulled && `노션에서 바뀐 것 ${r.pulled}`, r.created && `노션에 새로 올림 ${r.created}`, r.pushed && `노션에 반영 ${r.pushed}`].filter(Boolean);
      if (!quiet || parts.length) toast(parts.length ? '동기화: ' + parts.join(', ') : '동기화 완료 (바뀐 것 없음)');
      if ($('#modal').hidden) render();
    } catch (e) {
      if (!quiet) alert('동기화 실패: ' + e.message);
      if (btn()) { btn().disabled = false; btn().textContent = '🔄 지금 동기화'; }
    }
  }

  render();
  if (NotionSync.config() && navigator.onLine) runNotionSync(true);
})();
