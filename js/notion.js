// 노션 "나의 주짓수 데이터베이스" 양방향 동기화
//
// 원칙
// - 노션 페이지 1개 = 기술 노트 1개 + 그날 출석·일기의 일부
// - 본문(단계, 기억할 것, 실수, 일기)은 노션이 원본: 노션 -> 앱. 앱에서 쓴 새 기록은 노션에 새 페이지로 올라간 뒤부터 노션에서 고친다.
// - 숙련도, 날짜, 유튜브 링크, 감정/컨디션, 라운드, 부: 양방향. 양쪽에서 고쳤으면 나중에 고친 쪽.
// - 복습 기록, 연습 영상, 벨트, 프로필은 앱에만.
const NotionSync = (() => {
  const CFG_KEY = 'bjj-diary-notion'; // { url, key } — 백업 파일에 들어가지 않게 따로 저장
  const P = { title: '이름', tags: '포지션', mastery: '숙련도', date: '날짜', video: '유튜브 링크', video2: '유튜브 링크 2',
    video3: '유튜브 링크 3', emo: '감정/컨디션', fact: '오늘의 팩트 성과', rounds: '라운드', slot: '부' };
  const SESSION_ONLY = /수련 일기$/;

  // ---------- 설정 ----------
  const config = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY)); } catch (e) { return null; } };
  function setConfig(c) {
    if (c) localStorage.setItem(CFG_KEY, JSON.stringify({ url: c.url.trim().replace(/\/+$/, ''), key: c.key.trim() }));
    else localStorage.removeItem(CFG_KEY);
  }

  async function call(path, body) {
    const c = config();
    if (!c) throw new Error('노션 동기화가 설정되지 않았어요.');
    let res;
    try {
      res = await fetch(c.url + path, { method: 'POST', headers: { Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}) });
    } catch (e) { throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `서버 오류 (${res.status})`);
    return d;
  }

  // ---------- 노션 속성 읽기/쓰기 ----------
  const txt = p => p ? (p[p.type] || []).map(t => t.plain_text || '').join('') : '';
  const sel = p => p && p.select ? p.select.name : null;
  const multi = p => p && p.multi_select ? p.multi_select.map(o => o.name) : [];
  const dateOf = p => p && p.date && p.date.start ? p.date.start.slice(0, 10) : '';
  const urlOf = p => (p && p.url) || '';
  const num = p => p && typeof p.number === 'number' ? p.number : null;
  const rt = s => { const out = []; s = String(s || ''); for (let i = 0; i < s.length; i += 2000) out.push({ type: 'text', text: { content: s.slice(i, i + 2000) } }); return out; };

  const MASTERY_IN = { '연습필요': 2, '스파링적용중': 3, '내주특기': 5 };
  const masteryOut = m => m <= 2 ? '연습필요' : m <= 4 ? '스파링적용중' : '내주특기';
  const sameMastery = (opt, m) => !opt ? false : masteryOut(MASTERY_IN[opt] || 2) === masteryOut(m);
  const COND_IN = [['🔥', 5], ['🌱', 4], ['😭', 2], ['🔋', 1], ['🤬', 1]];
  const condIn = opt => { if (!opt) return 3; const f = COND_IN.find(([e]) => opt.startsWith(e)); return f ? f[1] : 3; };
  const COND_OUT = { 5: '🔥', 4: '🌱', 2: '😭', 1: '🔋' };
  const condOut = (c, schema) => { const e = COND_OUT[c]; if (!e) return null; return ((schema[P.emo] || {}).options || []).find(o => o.startsWith(e)) || null; };

  const CAT_TAG = { guard: '가드(Guard)', pass: '가드패스(Pass)', sub: '서브미션(Submission)', sweep: '스윕(Sweep)',
    takedown: '스탠딩/테이크다운(Standing)', escape: '이스케이프/방어(Escape)', control: '탑 컨트롤(Top Control)' };
  const TAG_CAT = Object.fromEntries(Object.entries(CAT_TAG).map(([k, v]) => [v, k]));
  const TITLE_CAT = [['이스케이프', 'escape'], ['테이크다운', 'takedown'], ['스윕', 'sweep'], ['패스', 'pass'], ['초크', 'sub'], ['암바', 'sub'],
    ['오모플라타', 'sub'], ['앵클락', 'sub'], ['초이바', 'sub'], ['백테이크', 'control'], ['가드', 'guard']];

  // ---------- 노션 본문 -> 앱 ----------
  // 노션 템플릿에 처음부터 들어 있던 예시 문장 (직접 쓴 내용이 아니므로 가져오지 않음)
  const TEMPLATE = new Set([
    '상체를 들면 목이 따이므로 숙일 것', '베이스 발이 들리면 뒤집히므로 주의할 것',
    '오늘 유색 벨트 형님들한테 가드 다 뚫리고 바보가 된 기분이었다. 나만 실력이 안 느는 것 같아서 속상하고 짜증이 났다.',
    '상대가 패스하러 들어올 때 내 발바닥이 상대 골반에 닿지 않고 허공에 떠 있었음. (프레임 부재)',
    '상대가 사이드를 잡았을 때 새우빼기를 하지 않고 상체 힘으로만 밀어내려고 하다가 체력이 다 빠짐.',
    '다음엔 가드가 뚫리기 전에 무조건 무릎과 팔꿈치를 붙여 공간을 주지 않기.', '밀렸다고 짜증 내지 말고 이스케이프 타이밍에만 집중하기.',
    '오늘 스파링하면서 느낀 주관적인 감정, 자책, 부끄러움, 기쁨 등을 필터링 없이 솔직하게 다 적으세요. (뇌에서 스트레스를 비워내는 과정입니다.)',
    '위의 감정을 지우고, 철저히 제3자의 시선으로 "왜 그런 결과가 나왔는지" 물리적인 원인과 해결책만 적으세요.',
    '즉시 상대 손목을 컨트롤하고 반대 방향으로 전환', '상대가 내 골반을 밀며 도망갈 때:',
  ]);
  const clean = s => String(s || '').replace(/\[(https?:\/\/[^\]]+)\]\(\1\)/g, '$1').replace(/\*\*/g, '').trim().replace(/^[->]\s*/, '').trim();
  const junk = t => !t || TEMPLATE.has(t) || /\(예: .*\)$/.test(t) || /^\[(상황|대응)\d*\]$/.test(t);
  const sentences = s => s.split(/(?<=[.!?~])\s+(?=\S)/).map(x => x.trim()).filter(Boolean);
  const looksLikeHeading = t => t.length < 40 && !/[.!?~]$/.test(t);

  function sections(lines) {
    const body = {}; let sec = null;
    for (const l of lines) {
      if (/^heading_/.test(l.t)) {
        const h = l.x;
        sec = h.includes('핵심 디테일') ? 'detail' : h.includes('꼭 기억할 것') ? 'keys' : h.includes('IF - THEN') ? 'ifthen'
          : h.includes('실수') ? 'mistake' : h.includes('Emotion') ? 'emotion' : h.includes('Fact') ? 'fact' : null;
        continue;
      }
      if (sec && l.t !== 'divider' && (l.x || '').trim()) (body[sec] = body[sec] || []).push(l);
    }
    // 번호 목록은 노션 화면처럼 "1. " 번호를 붙여 둠 (단계 칸에서는 다시 떼어 냄)
    for (const list of Object.values(body)) {
      let n = 0;
      list.forEach(l => { if (l.t === 'numbered_list_item' && l.d === 0) { n++; l.n = n; } else if (l.d === 0) n = 0; });
    }
    return body;
  }

  function parsePage(page, lines) {
    const pr = page.props;
    const title = txt(pr[P.title]).trim();
    const name = title.replace(/\s*\/\s*/g, ' / ').trim();
    const body = sections(lines);
    // 단계 & 기억할 것
    const steps = [], keys = []; let group = '';
    const prefix = () => group ? `[${group}] ` : '';
    const addSteps = s => { const ss = sentences(s); if (group && ss.length) ss[0] = prefix() + ss[0]; steps.push(...ss); };
    const detail = body.detail || [];
    detail.forEach((l, i) => {
      const t = clean(l.x).replace(/^\d+\.\s+/, '');
      const next = clean((detail[i + 1] || {}).x);
      if (junk(t)) return;
      const m = t.match(/^(기본 셋업|체중 이동)\s*:?\s*(.*)$/);
      if (m) {
        const v = m[2].trim();
        if (junk(v)) return;
        if (m[1] === '기본 셋업') addSteps(v); else keys.push(`${prefix()}체중 이동: ${v}`);
      } else if (looksLikeHeading(t) && (l.t !== 'numbered_list_item' || /^(기본 셋업|체중 이동)/.test(next))) group = t;
      else addSteps(t);
    });
    const numbered = l => (l.n ? l.n + '. ' : '') + clean(l.x);
    for (const l of body.keys || []) { const t = numbered(l); if (!junk(clean(l.x))) keys.push(t); }
    const ift = [];
    for (const l of body.ifthen || []) {
      const t = clean(l.x), m = t.match(/^\[(상황|대응)\d*\]\s*(.*)$/);
      if (m) { if (!junk(m[2])) ift.push((m[1] === '상황' ? '만약 ' : '→ ') + m[2]); } else if (!junk(t)) ift.push(t);
    }
    if (ift.length) keys.push('', '🔄 상황별 대응', ...ift);
    const links = [urlOf(pr[P.video2]), urlOf(pr[P.video3])].filter(Boolean);
    if (links.length) keys.push('', ...links.map((u, i) => `참고 영상 ${i + 2}: ${u}`));
    const mistakes = (body.mistake || []).map(l => clean(l.x)).filter(t => !junk(t));
    // 일기
    const emo = sel(pr[P.emo]), fact = txt(pr[P.fact]).trim();
    const d = [];
    if (emo) d.push(`기분: ${emo}`);
    if (fact) d.push(`오늘의 성과: ${fact}`);
    const feel = (body.emotion || []).filter(l => !junk(clean(l.x).replace(/^내 생각:\s*/, ''))).map(l => numbered(l).replace(/^(\d+\. )?내 생각:\s*/, '$1'));
    if (feel.length) d.push('', '🧠 감정', ...feel);
    const facts = [], fb = []; let mode = null;
    for (const l of body.fact || []) {
      let t = clean(l.x);
      if (/^상황\d* \(Fact\):/.test(t)) { mode = 'f'; t = t.split(':').slice(1).join(':').trim(); if (t === '가드가 뚫린 물리적 원인 분석') continue; }
      else if (/^피드백\d* \(Action\):/.test(t)) { mode = 'a'; t = t.split(':').slice(1).join(':').trim(); if (t === '다음 수련 때 바꿀 행동') continue; }
      if (junk(t)) continue;
      (mode === 'a' ? fb : facts).push(t);
    }
    if (facts.length) d.push('', '📌 팩트', ...facts.map(x => '- ' + x));
    if (fb.length) d.push('', '✅ 다음에 바꿀 것', ...fb.map(x => '- ' + x));
    let cat = (TITLE_CAT.find(([k]) => name.includes(k)) || [])[1];
    if (!cat) cat = TAG_CAT[multi(pr[P.tags])[0]] || 'guard';
    return { name, title, cat, steps, keyPoints: keys.join('\n').trim(), mistakes: mistakes.join('\n'),
      diary: d.join('\n').trim(), sessionOnly: SESSION_ONLY.test(title) && !steps.length && !keys.length && !mistakes.length };
  }

  // ---------- 앱 -> 노션 본문 ----------
  const blk = (type, text, extra) => ({ object: 'block', type, [type]: { rich_text: rt(text), ...(extra || {}) } });
  function buildBody(t, diary) {
    const out = [];
    if (t) {
      out.push(blk('heading_3', '💡 핵심 디테일'));
      if ((t.steps || []).length) { out.push(blk('bulleted_list_item', '기본 셋업:')); t.steps.forEach(s => out.push(blk('numbered_list_item', s))); }
      if (t.keyPoints) { out.push(blk('heading_3', '📝 꼭 기억할 것')); t.keyPoints.split('\n').filter(x => x.trim()).forEach(x => out.push(blk('bulleted_list_item', x))); }
      if (t.mistakes) { out.push(blk('heading_3', '⚠️ 절대 하지 말아야 할 실수')); t.mistakes.split('\n').filter(x => x.trim()).forEach(x => out.push(blk('to_do', x, { checked: false }))); }
    }
    const lines = String(diary || '').split('\n').filter(x => x.trim());
    if (lines.length) {
      out.push({ object: 'block', type: 'divider', divider: {} }, blk('heading_2', '🧠 주짓수 멘탈 케어 일기'), blk('heading_3', '1. 감정 털어내기 (Emotion)'));
      lines.forEach((x, i) => out.push(blk('bulleted_list_item', i === 0 ? '내 생각: ' + x : x)));
    }
    return out.slice(0, 100);
  }

  // 앱 일기를 노션에 올린 뒤, 노션에서 다시 읽었을 때와 같은 모양으로
  const asNotionDiary = d => { const l = String(d || '').split('\n').filter(x => x.trim()); return l.length ? ['🧠 감정', ...l].join('\n') : ''; };

  // ---------- 상태 도우미 ----------
  const meta = () => { const st = Store.state; st.notion = st.notion || {}; st.notion.ignore = st.notion.ignore || []; return st.notion; };
  const nowISO = () => new Date().toISOString();
  const norm = s => String(s || '').replace(/[\s/]+/g, '');
  const diaryParts = s => Object.values(s.notionPages || {}).filter(Boolean);
  const fullDiary = s => [...diaryParts(s), s.diary].filter(Boolean).join('\n\n');
  const isLinked = t => !!(t && t.notion && t.notion.id);

  function sessionFor(date) {
    const st = Store.state;
    let s = st.sessions.find(x => x.date === date && x.status === 'attended');
    if (!s) {
      s = { id: Store.uid(), date, status: 'attended', slot: '', techniqueIds: [], rounds: 0, condition: 3, diary: '', missedReason: '' };
      st.sessions.push(s); st.sessions.sort((a, b) => a.date.localeCompare(b.date));
    }
    s.notionPages = s.notionPages || {};
    return s;
  }
  function detach(pid, techId) {
    Store.state.sessions.forEach(s => {
      if (s.notionPages && pid in s.notionPages) delete s.notionPages[pid];
      if (techId) s.techniqueIds = (s.techniqueIds || []).filter(x => x !== techId);
    });
  }

  // 노션 -> 앱: 회차 속성 (나중에 고친 쪽 우선)
  function pullSessionProps(s, page) {
    const pr = page.props;
    if (s.updatedAt && s.notionSynced && s.updatedAt > s.notionSynced && s.updatedAt > page.edited) return false;
    let changed = false;
    if (pr[P.emo] && condIn(sel(pr[P.emo])) !== (s.condition || 3) && sel(pr[P.emo])) { s.condition = condIn(sel(pr[P.emo])); changed = true; }
    const r = num(pr[P.rounds]); if (r !== null && r !== (s.rounds || 0)) { s.rounds = r; changed = true; }
    const sl = txt(pr[P.slot]).trim(); if (sl && sl !== (s.slot || '')) { s.slot = sl; changed = true; }
    return changed;
  }

  // ---------- 동기화 ----------
  let running = null;
  function sync(onProgress) { if (!running) running = run(onProgress || (() => {})).finally(() => { running = null; }); return running; }

  async function run(progress) {
    const st = Store.state, m = meta();
    const res = { pulled: 0, added: 0, pushed: 0, created: 0, skipped: 0 };
    progress('노션 확인 중…');
    if (!m.setup) { await call('/setup', { add: { [P.rounds]: 'number', [P.slot]: 'rich_text' } }); m.setup = true; }

    let pages = [], schema = {}, cursor = null;
    do { const r = await call('/pull', { cursor }); schema = r.schema; pages.push(...r.pages); cursor = r.next; } while (cursor);
    const byId = new Map(pages.map(p => [p.id, p]));
    const techByPage = new Map(st.techniques.filter(isLinked).map(t => [t.notion.id, t]));

    // 처음 연결: 예전에 파일로 옮긴 기술(이름+날짜가 같은 것)을 노션 페이지와 이어 줌
    const firstLink = new Set();
    for (const p of pages) {
      if (techByPage.has(p.id) || m.ignore.includes(p.id)) continue;
      const date = dateOf(p.props[P.date]), title = norm(txt(p.props[P.title]));
      const t = st.techniques.find(x => !isLinked(x) && x.learnedDate === date && norm(x.name) === title);
      if (t) { t.notion = { id: p.id, url: p.url, edited: null, synced: null }; techByPage.set(p.id, t); firstLink.add(p.id); }
    }
    const sessByPage = new Map();
    st.sessions.forEach(s => Object.keys(s.notionPages || {}).forEach(pid => sessByPage.set(pid, s)));

    // 1) 노션 -> 앱
    let i = 0;
    for (const p of pages) {
      i++;
      const date = dateOf(p.props[P.date]);
      if (!date || m.ignore.includes(p.id)) { res.skipped++; continue; }
      let t = techByPage.get(p.id);
      const known = t ? t.notion.edited : (sessByPage.get(p.id) || {}).notionEdited && sessByPage.get(p.id).notionEdited[p.id];
      if (known === p.edited) continue; // 노션에서 바뀐 게 없음
      progress(`노션에서 가져오는 중… (${i}/${pages.length})`);
      const { lines } = await call('/blocks', { pageId: p.id });
      const x = parsePage(p, lines);
      const pr = p.props;

      if (x.sessionOnly && !t) {
        detach(p.id);
        const s = sessionFor(date);
        s.notionPages[p.id] = x.diary;
        s.notionEdited = Object.assign(s.notionEdited || {}, { [p.id]: p.edited });
        pullSessionProps(s, p);
        res.pulled++; continue;
      }
      const localNewer = t && t.updatedAt && (!t.notion.synced || t.updatedAt > t.notion.synced) && t.updatedAt > p.edited;
      if (!t) {
        t = { id: Store.uid(), name: x.name, category: x.cat, position: '', anim: BJJ3D.guessAnim(x.name, x.cat),
          mastery: MASTERY_IN[sel(pr[P.mastery])] || 1, learnedDate: date, createdAt: date, video: urlOf(pr[P.video]),
          review: { due: Store.addDays(date, 1), interval: 0, ease: 2.5, reps: 0, history: [] } };
        st.techniques.push(t); techByPage.set(p.id, t); res.added++;
      } else res.pulled++;
      Object.assign(t, { name: x.name, steps: x.steps, keyPoints: x.keyPoints, mistakes: x.mistakes });
      // 기본 동작 그대로면 이름에 맞는 3D 동작으로 (직접 고른 동작은 유지)
      if (!t.anim || t.anim === BJJ3D.CATEGORY_DEFAULT[t.category]) t.anim = BJJ3D.guessAnim(t.name, t.category);
      if (!localNewer) {
        const opt = sel(pr[P.mastery]);
        if (opt && MASTERY_IN[opt] && !sameMastery(opt, t.mastery || 1)) t.mastery = MASTERY_IN[opt];
        t.learnedDate = date;
        t.video = urlOf(pr[P.video]);
      }
      t.notion = Object.assign(t.notion || {}, { id: p.id, url: p.url, edited: p.edited, synced: t.notion && t.notion.synced || nowISO(), origin: (t.notion && t.notion.origin) || 'notion' });

      // 그날 출석·일기에 연결
      const prev = sessByPage.get(p.id);
      const s = prev && prev.date === t.learnedDate ? prev : sessionFor(t.learnedDate);
      if (prev && prev !== s) detach(p.id, t.id);
      if (!s.techniqueIds.includes(t.id)) s.techniqueIds.push(t.id);
      if (firstLink.has(p.id) && s.diary) {
        // 파일로 옮길 때 일기 칸에 넣어 둔 노션 내용은 노션 쪽으로 넘김 (앱에서 직접 쓴 일기는 그대로)
        const piece = x.diary;
        if (piece && s.diary.includes(piece)) s.diary = s.diary.replace(piece, '').replace(new RegExp(`\\n*── ${x.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ──\\n*`), '\n\n').trim();
        else if (/^(기분: |오늘의 성과: |🧠 감정|📌 팩트|✅ 다음에)/.test(s.diary)) s.diary = '';
      }
      s.notionPages[p.id] = x.diary;
      sessByPage.set(p.id, s);
      pullSessionProps(s, p);
    }

    // 2) 앱 -> 노션: 바뀐 속성 올리기
    const patch = async (pid, props) => {
      if (!Object.keys(props).length) return null;
      const r = await call('/update', { pageId: pid, properties: props });
      res.pushed++; byId.set(pid, r.page); return r.page;
    };
    for (const t of st.techniques.filter(isLinked)) {
      const p = byId.get(t.notion.id);
      if (!p || !(t.updatedAt && (!t.notion.synced || t.updatedAt > t.notion.synced))) continue;
      progress(`노션에 올리는 중… ${t.name}`);
      const pr = p.props, props = {};
      if (schema[P.mastery] && !sameMastery(sel(pr[P.mastery]), t.mastery || 1)) props[P.mastery] = { select: { name: masteryOut(t.mastery || 1) } };
      if (schema[P.date] && dateOf(pr[P.date]) !== t.learnedDate) props[P.date] = { date: { start: t.learnedDate } };
      if (schema[P.video] && urlOf(pr[P.video]) !== (t.video || '')) props[P.video] = { url: t.video || null };
      const np = await patch(p.id, props);
      t.notion.edited = (np || p).edited; t.notion.synced = nowISO();
    }
    for (const s of st.sessions) {
      const pids = Object.keys(s.notionPages || {});
      if (!pids.length || !(s.updatedAt && (!s.notionSynced || s.updatedAt > s.notionSynced))) continue;
      for (const pid of pids) {
        const p = byId.get(pid); if (!p) continue;
        const pr = p.props, props = {};
        if (schema[P.emo] && condIn(sel(pr[P.emo])) !== (s.condition || 3)) { const o = condOut(s.condition || 3, schema); props[P.emo] = { select: o ? { name: o } : null }; }
        if (schema[P.rounds] && (num(pr[P.rounds]) || 0) !== (s.rounds || 0)) props[P.rounds] = { number: s.rounds || 0 };
        if (schema[P.slot] && txt(pr[P.slot]).trim() !== (s.slot || '')) props[P.slot] = { rich_text: rt(s.slot || '') };
        const np = await patch(pid, props);
        if (np) { const t = techByPage.get(pid); if (t) t.notion.edited = np.edited; else s.notionEdited = Object.assign(s.notionEdited || {}, { [pid]: np.edited }); }
      }
      s.notionSynced = nowISO();
    }

    // 3) 앱에서 새로 쓴 기술·일기 -> 노션 새 페이지
    const props = (name, date, t, s) => {
      const o = { [P.title]: { title: rt(name) }, [P.date]: { date: { start: date } } };
      if (t) {
        if (schema[P.mastery]) o[P.mastery] = { select: { name: masteryOut(t.mastery || 1) } };
        if (t.video && schema[P.video]) o[P.video] = { url: t.video };
        if (CAT_TAG[t.category] && schema[P.tags]) o[P.tags] = { multi_select: [{ name: CAT_TAG[t.category] }] };
      }
      if (s) {
        const e = condOut(s.condition || 3, schema); if (e && schema[P.emo]) o[P.emo] = { select: { name: e } };
        if (s.rounds && schema[P.rounds]) o[P.rounds] = { number: s.rounds };
        if (s.slot && schema[P.slot]) o[P.slot] = { rich_text: rt(s.slot) };
      }
      return o;
    };
    const created = async (pageProps, children) => (await call('/create', { properties: pageProps, children })).page;
    for (const t of st.techniques.filter(x => !isLinked(x))) {
      progress(`노션에 새로 올리는 중… ${t.name}`);
      const s = st.sessions.find(x => x.status === 'attended' && (x.techniqueIds || []).includes(t.id));
      const diary = s && s.diary ? s.diary : '';
      const page = await created(props(t.name, t.learnedDate, t, s), buildBody(t, diary));
      t.notion = { id: page.id, url: page.url, edited: page.edited, synced: nowISO(), origin: 'app' };
      const ss = s || sessionFor(t.learnedDate);
      ss.notionPages = ss.notionPages || {};
      ss.notionPages[page.id] = asNotionDiary(diary);
      if (diary) ss.diary = '';
      if (!ss.techniqueIds.includes(t.id)) ss.techniqueIds.push(t.id);
      ss.notionSynced = nowISO();
      res.created++;
    }
    // 기술 없이 일기만 쓴 날, 또는 노션 기록이 있는 날에 앱에서 덧붙인 일기
    for (const s of st.sessions) {
      if (s.status !== 'attended' || !s.diary || !s.diary.trim()) continue;
      progress(`노션에 일기 올리는 중… ${s.date}`);
      const title = `${s.date} 수련 일기`;
      const page = await created(props(title, s.date, null, s), buildBody(null, s.diary));
      s.notionPages = s.notionPages || {};
      s.notionPages[page.id] = asNotionDiary(s.diary);
      s.notionEdited = Object.assign(s.notionEdited || {}, { [page.id]: page.edited });
      s.diary = ''; s.notionSynced = nowISO();
      res.created++;
    }

    m.lastSync = nowISO();
    Store.save();
    return res;
  }

  return { config, setConfig, sync, fullDiary, diaryParts, isLinked,
    get running() { return !!running; } };
})();
