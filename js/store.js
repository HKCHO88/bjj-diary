// 데이터 저장소: 브라우저 localStorage에 저장 (기기에만 저장됨)
const Store = (() => {
  const KEY = 'bjj-diary-v1';

  const CATEGORIES = [
    { id: 'guard', name: '가드', color: '#4f8cff' },
    { id: 'pass', name: '가드 패스', color: '#ff8a3d' },
    { id: 'sub', name: '서브미션', color: '#ef4b5f' },
    { id: 'sweep', name: '스윕', color: '#2bb673' },
    { id: 'takedown', name: '테이크다운', color: '#a46bff' },
    { id: 'escape', name: '이스케이프', color: '#20b8c8' },
    { id: 'control', name: '포지션/컨트롤', color: '#d4a72c' },
    { id: 'drill', name: '드릴', color: '#8a94a6' },
  ];

  const BELTS = [
    { id: 'white', name: '화이트', color: '#f1f1f1', bar: '#111' },
    { id: 'blue', name: '블루', color: '#2f62d6', bar: '#111' },
    { id: 'purple', name: '퍼플', color: '#7b3fb8', bar: '#111' },
    { id: 'brown', name: '브라운', color: '#7a4a25', bar: '#111' },
    { id: 'black', name: '블랙', color: '#1a1a1a', bar: '#c8102e' },
  ];

  const POSITIONS = ['스탠딩', '클로즈드 가드', '오픈 가드', '하프 가드', '버터플라이 가드', '데라히바 가드',
    '스파이더 가드', '사이드 컨트롤', '마운트', '백', '니 온 벨리', '노스-사우스', '터틀'];

  // 실력 체크리스트 (키워드가 기술 이름에 포함되면 "기록됨" 표시)
  const CHECKLIST = [
    { level: '기초 (화이트 → 블루)', items: [
      ['c01', '클로즈드 가드 유지 & 자세 무너뜨리기', 'guard', ['클로즈드']],
      ['c02', '크로스 칼라 초크', 'sub', ['칼라 초크', '크로스 칼라']],
      ['c03', '가드에서 암바', 'sub', ['암바']],
      ['c04', '트라이앵글 초크', 'sub', ['트라이앵글']],
      ['c05', '기무라', 'sub', ['기무라']],
      ['c06', '시저 스윕', 'sweep', ['시저']],
      ['c07', '힙범프 스윕', 'sweep', ['힙범프', '힙 범프']],
      ['c08', '플라워(펜듈럼) 스윕', 'sweep', ['플라워', '펜듈럼']],
      ['c09', '니 슬라이스 패스', 'pass', ['니 슬라이스', '니슬라이스', '니컷']],
      ['c10', '토리안도(불파이터) 패스', 'pass', ['토리안도', '불파이터']],
      ['c11', '사이드 컨트롤 유지', 'control', ['사이드']],
      ['c12', '마운트 유지', 'control', ['마운트']],
      ['c13', '백 컨트롤 & 훅', 'control', ['백 컨트롤', '백테이크', '백 테이크']],
      ['c14', '리어 네이키드 초크', 'sub', ['리어', '네이키드', 'RNC']],
      ['c15', '업아(브릿지) 마운트 이스케이프', 'escape', ['업아', '브릿지']],
      ['c16', '엘보-니 이스케이프', 'escape', ['엘보']],
      ['c17', '사이드 컨트롤 이스케이프 & 가드 리커버리', 'escape', ['가드 리커버리', '사이드 이스케이프']],
      ['c18', '더블렉 테이크다운', 'takedown', ['더블렉']],
      ['c19', '낙법(브레이크폴)', 'drill', ['낙법', '브레이크폴']],
      ['c20', '새우빼기', 'drill', ['새우']],
      ['c21', '테크니컬 스탠드업', 'drill', ['스탠드업']],
    ]},
    { level: '중급 (블루 → 퍼플)', items: [
      ['m01', '데라히바 가드', 'guard', ['데라히바']],
      ['m02', '버터플라이 가드 & 스윕', 'guard', ['버터플라이']],
      ['m03', '하프 가드 & 언더훅', 'guard', ['하프']],
      ['m04', '스파이더 / 라쏘 가드', 'guard', ['스파이더', '라쏘']],
      ['m05', 'X가드 / 싱글레그 X', 'guard', ['X가드', '싱글레그 X', '싱글렉 X']],
      ['m06', '레그 드래그 패스', 'pass', ['레그 드래그']],
      ['m07', '오버-언더 패스', 'pass', ['오버언더', '오버 언더', '오버-언더']],
      ['m08', '베림보로', 'sweep', ['베림보로']],
      ['m09', '다스 초크 / 아나콘다', 'sub', ['다스', '아나콘다']],
      ['m10', '길로틴', 'sub', ['길로틴']],
      ['m11', '오모플라타', 'sub', ['오모플라타']],
      ['m12', '스트레이트 풋락', 'sub', ['풋락']],
      ['m13', '백 이스케이프', 'escape', ['백 이스케이프']],
      ['m14', '싱글렉 테이크다운', 'takedown', ['싱글렉 테이크']],
      ['m15', '가드 풀 & 스탠딩 가드 오픈', 'takedown', ['가드 풀']],
    ]},
  ];

  const defaultState = () => ({
    version: 1,
    profile: { name: '', gym: '', startDate: '', classSlots: ['1부 (07:00)', '2부 (12:00)', '3부 (19:30)', '4부 (21:00)'] },
    belts: [],
    techniques: [],
    sessions: [],
    checklist: {},
  });

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return Object.assign(defaultState(), JSON.parse(raw));
    } catch (e) { /* 손상되었거나 접근 불가 */ }
    return defaultState();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { alert('저장에 실패했어요: ' + e.message); }
  }

  // ---------- 날짜 유틸 ----------
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => fmt(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- 기술 ----------
  function newReview(learnedDate) {
    return { due: addDays(learnedDate || today(), 1), interval: 0, ease: 2.5, reps: 0, history: [] };
  }
  const stamp = () => new Date().toISOString(); // 노션 동기화: 앱에서 마지막으로 고친 시각
  function ignoreNotion(pageIds) {
    if (!pageIds.length) return;
    state.notion = state.notion || {};
    state.notion.ignore = [...new Set([...(state.notion.ignore || []), ...pageIds])];
  }
  function saveTechnique(t) {
    t.updatedAt = stamp();
    if (!t.id) {
      t.id = uid();
      t.createdAt = today();
      t.review = newReview(t.learnedDate);
      state.techniques.push(t);
    } else {
      const i = state.techniques.findIndex(x => x.id === t.id);
      state.techniques[i] = Object.assign(state.techniques[i], t);
    }
    save();
    return t;
  }
  function deleteTechnique(id) {
    // 노션 페이지는 남아 있으므로, 다음 동기화 때 다시 가져오지 않게 기억해 둠
    const t = getTechnique(id);
    if (t && t.notion && t.notion.id) ignoreNotion([t.notion.id]);
    state.techniques = state.techniques.filter(t => t.id !== id);
    state.sessions.forEach(s => { s.techniqueIds = (s.techniqueIds || []).filter(x => x !== id); });
    save();
  }
  const getTechnique = id => state.techniques.find(t => t.id === id);

  // ---------- 복습 (간격 반복) ----------
  function previewInterval(t, rating) { return schedule(t.review, rating).interval; }
  function schedule(r, rating) {
    let { interval, ease, reps } = r;
    if (rating === 'again') { interval = 1; reps = 0; ease = Math.max(1.3, ease - 0.2); }
    else if (rating === 'hard') { interval = Math.max(1, Math.round((interval || 1) * 1.2)); ease = Math.max(1.3, ease - 0.15); reps++; }
    else if (rating === 'good') { interval = reps === 0 ? 2 : reps === 1 ? 5 : Math.round(interval * ease); reps++; }
    else if (rating === 'easy') { interval = reps === 0 ? 4 : Math.round(Math.max(interval, 2) * ease * 1.3); ease += 0.15; reps++; }
    return { interval, ease, reps };
  }
  function review(id, rating) {
    const t = getTechnique(id);
    const n = schedule(t.review, rating);
    Object.assign(t.review, n, { due: addDays(today(), n.interval) });
    t.review.history.push({ date: today(), rating });
    const before = t.mastery;
    if (rating === 'easy') t.mastery = Math.min(5, (t.mastery || 1) + 1);
    if (rating === 'again') t.mastery = Math.max(1, (t.mastery || 1) - 1);
    if (t.mastery !== before) t.updatedAt = stamp();
    save();
  }
  const dueTechniques = () => state.techniques.filter(t => t.review.due <= today())
    .sort((a, b) => a.review.due.localeCompare(b.review.due));

  // ---------- 출석/일기 ----------
  function saveSession(s) {
    s.updatedAt = stamp();
    if (!s.id) { s.id = uid(); state.sessions.push(s); }
    else { const i = state.sessions.findIndex(x => x.id === s.id); state.sessions[i] = Object.assign(state.sessions[i], s); } // 노션 연결 정보 유지
    state.sessions.sort((a, b) => a.date.localeCompare(b.date));
    save();
  }
  function deleteSession(id) {
    const s = state.sessions.find(x => x.id === id);
    // 일기만 있던 노션 페이지("… 수련 일기")는 다시 가져오지 않게 기억 (기술 페이지는 기술 노트로 남음)
    if (s && s.notionPages) ignoreNotion(Object.keys(s.notionPages).filter(pid => !state.techniques.some(t => t.notion && t.notion.id === pid)));
    state.sessions = state.sessions.filter(x => x.id !== id); save();
  }

  // ---------- 벨트 ----------
  function addBelt(b) { b.id = uid(); state.belts.push(b); state.belts.sort((a, c) => a.date.localeCompare(c.date)); save(); }
  function deleteBelt(id) { state.belts = state.belts.filter(b => b.id !== id); save(); }
  function currentBelt() {
    const b = state.belts[state.belts.length - 1];
    return b || { belt: 'white', stripes: 0, date: state.profile.startDate };
  }
  const beltInfo = id => BELTS.find(b => b.id === id) || BELTS[0];

  // ---------- 통계 ----------
  function streak() {
    // 주 단위 연속 출석 (이번 주 포함, 한 번이라도 출석한 주가 이어진 수)
    const att = new Set(state.sessions.filter(s => s.status === 'attended').map(s => s.date));
    if (!att.size) return 0;
    const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // 이번 주 월요일
    let weeks = 0;
    for (let w = 0; w < 520; w++) {
      let any = false;
      for (let i = 0; i < 7; i++) { const x = new Date(d); x.setDate(d.getDate() + i); if (att.has(fmt(x))) { any = true; break; } }
      if (!any) { if (w === 0) { d.setDate(d.getDate() - 7); continue; } break; }
      weeks++; d.setDate(d.getDate() - 7);
    }
    return weeks;
  }

  const RADAR = ['guard', 'pass', 'sub', 'sweep', 'takedown', 'escape', 'control'];
  // 특정 날짜 시점의 능력치 (나중에 캐릭터/대련 기능의 스탯으로도 사용 가능)
  function abilitiesAt(date = today()) {
    const techs = state.techniques.filter(t => (t.learnedDate || t.createdAt) <= date);
    const pts = {};
    RADAR.forEach(c => pts[c] = 0);
    let drillPts = 0;
    techs.forEach(t => {
      const reviews = (t.review.history || []).filter(h => h.date <= date && h.rating !== 'again').length;
      const p = (t.mastery || 1) + Math.min(reviews, 6) * 0.5;
      if (t.category === 'drill') drillPts += p; else if (pts[t.category] !== undefined) pts[t.category] += p;
    });
    const score = x => Math.round(100 * (1 - Math.exp(-x / 12)));
    const out = RADAR.map(c => ({ id: c, name: catInfo(c).name, value: score(pts[c] + drillPts * 0.15) }));
    const from = addDays(date, -60);
    const recent = state.sessions.filter(s => s.status === 'attended' && s.date > from && s.date <= date).length;
    const consistency = Math.round(Math.min(100, recent / 24 * 70 + Math.min(30, drillPts * 2)));
    out.push({ id: 'consistency', name: '꾸준함', value: consistency });
    return out;
  }
  const catInfo = id => CATEGORIES.find(c => c.id === id) || { id, name: id, color: '#888' };

  function setChecklist(id, v) { state.checklist[id] = v; save(); }

  // ---------- 백업 ----------
  function exportJSON() { return JSON.stringify(state, null, 2); }
  function importJSON(text) {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.techniques) || !Array.isArray(data.sessions)) throw new Error('주짓수 일기 백업 파일이 아니에요.');
    state = Object.assign(defaultState(), data); save();
  }
  function reset() { state = defaultState(); save(); }

  // ---------- 샘플 데이터 ----------
  function loadSample() {
    const st = defaultState();
    const start = addDays(today(), -240);
    st.profile = Object.assign(st.profile, { name: '나', gym: '우리 체육관', startDate: start });
    st.belts = [
      { id: uid(), belt: 'white', stripes: 0, date: start },
      { id: uid(), belt: 'white', stripes: 1, date: addDays(start, 70) },
      { id: uid(), belt: 'white', stripes: 2, date: addDays(start, 150) },
      { id: uid(), belt: 'white', stripes: 3, date: addDays(start, 220) },
    ];
    const T = (name, category, position, anim, mastery, dayOffset, steps, keyPoints, mistakes) => {
      const learnedDate = addDays(start, dayOffset);
      const t = { id: uid(), name, category, position, anim, mastery, learnedDate, createdAt: learnedDate,
        steps, keyPoints, mistakes, video: '', review: newReview(learnedDate) };
      const reps = Math.max(0, mastery - 1);
      let d = learnedDate;
      for (let i = 0; i < reps; i++) { d = addDays(d, 3 + i * 4); if (d < today()) t.review.history.push({ date: d, rating: 'good' }); }
      t.review.reps = t.review.history.length;
      t.review.interval = t.review.reps ? 3 + t.review.reps * 3 : 0;
      t.review.due = addDays(d, t.review.interval || 1);
      if (t.review.due > addDays(today(), 20)) t.review.due = addDays(today(), (t.review.reps % 5));
      st.techniques.push(t); return t;
    };
    const tech = [
      T('새우빼기', 'drill', '오픈 가드', 'shrimp', 4, 1, ['옆으로 누워 아래쪽 어깨를 바닥에 댄다', '위쪽 발을 바닥에 딛는다', '발로 밀며 엉덩이를 뒤로 뺀다', '다시 등을 대고 반복'], '엉덩이가 먼저 빠지고 어깨는 따라온다. 손은 프레임!', '엉덩이 대신 어깨만 움직이는 것'),
      T('클로즈드 가드 암바', 'sub', '클로즈드 가드', 'armbar', 3, 10, ['상대 소매와 팔꿈치를 컨트롤', '같은 쪽 발을 상대 골반에 대고 각도를 만든다', '반대 다리를 상대 머리 위로 넘긴다', '무릎을 조이고 엉덩이를 들어 피니시'], '엄지가 위를 보게. 무릎을 모으고 엉덩이를 든다', '각도 없이 정면에서 시도함'),
      T('시저 스윕', 'sweep', '클로즈드 가드', 'scissor', 3, 25, ['칼라와 소매 그립', '엉덩이를 빼며 정강이를 상대 배에 댄다', '아래 다리는 상대 무릎 뒤 매트에', '위로 당기며 다리를 가위처럼 교차', '마운트로 올라탄다'], '당기는 손과 다리를 동시에!', '정강이 쉴드 없이 다리만 휘두름'),
      T('니 슬라이스 패스', 'pass', '오픈 가드', 'kneeslice', 2, 60, ['상대 무릎을 눌러 다리를 묶는다', '무릎을 상대 허벅지 위로 대각선으로 넣는다', '크로스페이스/언더훅으로 상체 제압', '무릎을 미끄러뜨려 사이드 컨트롤'], '머리 위치가 낮고 가슴으로 누른다', '자세가 높아 상대가 언더훅을 잡음'),
      T('리어 네이키드 초크', 'sub', '백', 'rnc', 3, 90, ['씨트벨트 그립 & 훅', '초크 팔을 턱 밑으로 깊게', '반대 팔 이두를 잡고 손은 뒤통수', '가슴을 펴며 조인다'], '팔꿈치가 상대 턱 중앙에 오도록', '턱 위로 잡아서 얼굴만 누름'),
      T('더블렉 테이크다운', 'takedown', '스탠딩', 'doubleleg', 2, 120, ['레벨 체인지', '앞발을 깊게 넣으며 무릎을 꿇는다', '양손으로 무릎 뒤를 감싼다', '머리로 밀며 코너를 돌아 넘긴다'], '머리는 상대 가슴 옆, 등은 곧게', '허리를 숙이고 머리를 아래로'),
      T('업아 이스케이프', 'escape', '마운트', 'shrimp', 2, 140, ['상대 팔과 같은 쪽 다리를 잠근다', '발을 엉덩이 가까이', '브릿지로 대각선 위로 민다', '굴러서 상대 가드 안으로'], '대각선 방향으로 브릿지', '정면으로만 밀어 올림'),
      T('트라이앵글 초크', 'sub', '클로즈드 가드', 'armbar', 1, 200, ['상대 한 팔을 밀어 넣고 한 팔은 밖으로', '다리를 목에 걸고 각도', '오금으로 발목을 잠근다', '머리를 당기며 엉덩이를 든다'], '각도를 틀어 상대 쪽으로 몸을 돌린다', '정면에서 다리만 조임'),
    ];
    // 출석 기록
    const slots = st.profile.classSlots;
    const diaries = ['오늘은 스파링에서 가드 리텐션이 조금 나아졌다.', '체력이 부족함을 느꼈다. 유산소 더 하자.', '배운 기술을 스파링에서 처음 성공! 기분 최고.', '탭을 많이 쳤지만 배운 게 많았던 날.', '관장님이 자세가 좋아졌다고 칭찬해주심.', ''];
    for (let d = start; d <= today(); d = addDays(d, 1)) {
      const dow = parse(d).getDay();
      if (![1, 3, 5].includes(dow)) continue;
      const r = Math.random();
      const learned = tech.filter(t => t.learnedDate === d || (t.learnedDate < d && t.learnedDate > addDays(d, -3) && Math.random() < 0.3));
      if (r < 0.15 && !learned.length) {
        st.sessions.push({ id: uid(), date: d, status: 'missed', slot: '', techniqueIds: [], rounds: 0, condition: 3, diary: '', missedReason: ['야근', '감기', '약속'][Math.floor(Math.random() * 3)] });
      } else {
        st.sessions.push({ id: uid(), date: d, status: 'attended', slot: slots[Math.random() < 0.7 ? 2 : 3], techniqueIds: learned.map(t => t.id),
          rounds: 3 + Math.floor(Math.random() * 4), condition: 2 + Math.floor(Math.random() * 4), diary: diaries[Math.floor(Math.random() * diaries.length)], missedReason: '' });
      }
    }
    // 기술 배운 날은 반드시 출석으로
    tech.forEach(t => {
      if (!st.sessions.some(s => s.date === t.learnedDate)) st.sessions.push({ id: uid(), date: t.learnedDate, status: 'attended', slot: slots[2], techniqueIds: [t.id], rounds: 4, condition: 4, diary: `${t.name}를 처음 배웠다.`, missedReason: '' });
    });
    st.sessions.sort((a, b) => a.date.localeCompare(b.date));
    ['c01', 'c03', 'c06', 'c11', 'c12', 'c15', 'c19', 'c20'].forEach(id => st.checklist[id] = 2);
    ['c02', 'c04', 'c09', 'c14', 'c16', 'c18'].forEach(id => st.checklist[id] = 1);
    state = st; save();
  }

  return {
    CATEGORIES, BELTS, POSITIONS, CHECKLIST, RADAR,
    get state() { return state; },
    save, today, addDays, diffDays, parse, fmt, uid,
    saveTechnique, deleteTechnique, getTechnique,
    review, dueTechniques, previewInterval,
    saveSession, deleteSession,
    addBelt, deleteBelt, currentBelt, beltInfo, catInfo,
    streak, abilitiesAt, setChecklist,
    exportJSON, importJSON, reset, loadSample,
  };
})();
