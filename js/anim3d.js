// 간이 3D 기술 애니메이션: 두 명의 마네킹(나=파랑, 상대=흰색)을 키프레임 + IK로 움직인다.
// 포즈 = 골반 위치(p), 몸통 방향(up: 골반→목), 가슴 방향(fwd), 손/발 목표점(lh, rh, lf, rf),
//        팔꿈치/무릎 힌트(eh, kh: 몸 기준 [오른쪽, 위, 앞] 좌표, 선택).
const BJJ3D = (() => {
  const L = { torso: 0.5, upper: 0.29, fore: 0.28, thigh: 0.43, shin: 0.43, shoulder: 0.18, hip: 0.1 };
  const DEF_EH = [[-0.6, -0.6, -0.3], [0.6, -0.6, -0.3]];
  const DEF_KH = [[-0.15, 0, 1], [0.15, 0, 1]];

  // ---------- 기술 프리셋 ----------
  // A = 나(파랑), B = 상대(흰색). 좌표: y 위, 바닥 y=0.
  const GUARD_A = { p: [0, 0.13, 0], up: [0, 0.15, -1], fwd: [0, 1, 0.15],
    lh: [0.15, 0.3, -0.05], rh: [-0.15, 0.3, -0.05], lf: [-0.06, 0.5, 0.72], rf: [0.06, 0.5, 0.72],
    kh: [[-1, 0, 0.7], [1, 0, 0.7]] };
  const GUARD_B = { p: [0, 0.5, 0.5], up: [0, 0.95, -0.3], fwd: [0, -0.3, -0.95],
    lh: [-0.13, 0.28, -0.05], rh: [0.13, 0.28, -0.05], lf: [-0.17, 0.04, 0.85], rf: [0.17, 0.04, 0.85],
    kh: [[0, -0.6, 1], [0, -0.6, 1]] };

  const stand = (z, f, x = 0) => ({ p: [x, 0.92, z], up: [0, 1, 0], fwd: [0, 0, f],
    lh: [x + 0.2 * f, 1.2, z + 0.3 * f], rh: [x - 0.2 * f, 1.2, z + 0.3 * f],
    lf: [x + 0.15 * f, 0, z + 0.12 * f], rf: [x - 0.15 * f, 0, z - 0.12 * f] });

  // 하프가드 바닥(나): 오른쪽으로 살짝 누워 왼다리 니쉴드, 오른다리로 상대 오른다리를 감는다
  const HALF_A = { p: [0.05, 0.15, 0], up: [0.05, 0.15, -1], fwd: [-0.45, 0.9, 0.1],
    lh: [0.12, 0.42, 0.05], rh: [-0.1, 0.35, 0.1], lf: [-0.12, 0.32, 0.42], rf: [0.22, 0.08, 0.82],
    kh: [[0.1, 0.6, 1], [0.6, -0.2, 0.7]] };
  // 하프가드 위(상대): 오른다리가 묶인 채 무릎 꿇고, 오른손으로 내 깃
  const HALF_B = { p: [0.05, 0.47, 0.55], up: [0, 0.8, -0.6], fwd: [0, -0.6, -0.8],
    lh: [-0.25, 0.05, 0.1], rh: [0.05, 0.3, -0.25], lf: [-0.2, 0.03, 0.95], rf: [0.2, 0.03, 0.9],
    kh: [[0, -0.6, 1], [0, -0.6, 1]] };
  // 거북이(상대): 네발로 엎드림, 머리는 -z
  const TURTLE_B = { p: [0, 0.5, 0.42], up: [0, -0.1, -1], fwd: [0, -1, 0.1],
    lh: [-0.2, 0.02, -0.1], rh: [0.2, 0.02, -0.1], lf: [-0.15, 0.03, 0.85], rf: [0.15, 0.03, 0.85],
    eh: [[-0.3, 0, 0.6], [0.3, 0, 0.6]], kh: [[0, 0, 1], [0, 0, 1]] };

  // 프론트 헤드락(나): 거북이 상대 머리 앞에서 무릎 꿇고 가슴으로 누른다
  const FRONT_A = { p: [0, 0.5, -0.85], up: [0, 0.6, 0.8], fwd: [0, -0.8, 0.6],
    lh: [0.12, 0.38, -0.2], rh: [-0.12, 0.38, -0.2], lf: [0.15, 0.03, -1.2], rf: [-0.15, 0.03, -1.2],
    kh: [[0, 0, 1], [0, 0, 1]] };

  const PRESETS = {
    standing: { name: '기본 대치 (스탠딩)', keys: [
      { t: 0, cap: '서로 마주 선 자세', A: stand(0.7, -1), B: stand(-0.7, 1) },
      { t: 1.5, cap: '그립 싸움', A: { ...stand(0.5, -1), lh: [-0.18, 1.3, -0.1], rh: [0.15, 1.05, -0.2] },
        B: { ...stand(-0.5, 1), lh: [0.18, 1.3, 0.1], rh: [-0.15, 1.05, 0.2] } },
    ]},

    armbar: { name: '가드에서 암바', keys: [
      { t: 0, cap: '클로즈드 가드: 상대 소매/손목 컨트롤', A: GUARD_A, B: GUARD_B },
      { t: 1.5, cap: '자세를 무너뜨리고 한쪽 발을 상대 골반에', A: { ...GUARD_A,
          lh: [0.15, 0.32, -0.15], rh: [0.05, 0.3, -0.15],
          lf: [0.12, 0.5, 0.65], rf: [-0.22, 0.42, 0.45], kh: [[-0.8, 0, 0.8], [0.6, 0, 1]] },
        B: { ...GUARD_B, p: [0, 0.45, 0.45], up: [0, 0.7, -0.7], fwd: [0, -0.7, -0.7],
          lh: [-0.12, 0.2, -0.2], rh: [0.12, 0.22, -0.2] } },
      { t: 3, cap: '골반 각도를 틀고 다리를 머리 위로', A: { p: [0.15, 0.17, 0.0], up: [-0.6, 0.0, -0.8], fwd: [0, 1, 0],
          lh: [0.22, 0.38, -0.15], rh: [0.15, 0.36, -0.15], lf: [-0.25, 0.95, 0.15], rf: [0.45, 0.45, 0.5],
          kh: [[-0.2, 0.5, 1], [0.4, 0, 1]] },
        B: { p: [0, 0.43, 0.48], up: [0, 0.45, -0.9], fwd: [0, -0.9, -0.45],
          lh: [-0.25, 0.05, -0.1], rh: [0.2, 0.22, -0.35] } },
      { t: 4.5, cap: '무릎을 조이고 골반을 들어 피니시!', A: { p: [0.3, 0.22, -0.15], up: [-0.75, -0.15, -0.65], fwd: [0, 1, 0],
          lh: [0.22, 0.3, -0.38], rh: [0.14, 0.3, -0.36], lf: [-0.25, 0.3, 0.2], rf: [0.5, 0.5, 0.5],
          kh: [[-0.3, 0.3, 1.6], [0.3, 0, 1]] },
        B: { p: [-0.05, 0.4, 0.5], up: [-0.05, 0.2, -0.98], fwd: [0, -0.98, -0.2],
          lh: [-0.35, 0.03, 0.0], rh: [0.2, 0.2, -0.4], eh: [[-0.6, -0.6, -0.3], [0.8, 0.2, 0]] } },
    ]},

    scissor: { name: '시저 스윕', keys: [
      { t: 0, cap: '클로즈드 가드: 칼라와 소매 그립', A: GUARD_A, B: GUARD_B },
      { t: 1.4, cap: '엉덩이를 빼고 정강이를 배에, 아래 다리는 무릎 뒤로', A: { p: [-0.15, 0.15, 0], up: [0.1, 0.1, -1], fwd: [-0.6, 0.8, 0.1],
          lh: [0.0, 0.6, 0.1], rh: [0.12, 0.35, 0.0], lf: [-0.35, 0.45, 0.55], rf: [-0.45, 0.05, 0.5],
          kh: [[-0.6, 0.3, 1], [0.8, -0.3, 0.3]] },
        B: { ...GUARD_B, p: [0, 0.5, 0.45], up: [0, 0.75, -0.65], fwd: [0, -0.65, -0.75] } },
      { t: 2.7, cap: '당기면서 다리를 가위처럼 교차!', A: { p: [-0.3, 0.3, 0.1], up: [0.1, 0.6, -0.8], fwd: [-0.8, 0.4, 0.2],
          lh: [-0.35, 0.5, 0.0], rh: [-0.2, 0.5, 0.2], lf: [-0.6, 0.35, 0.4], rf: [0.0, 0.05, 0.6] },
        B: { p: [-0.3, 0.38, 0.3], up: [-0.7, 0.45, -0.55], fwd: [-0.7, 0.3, -0.2],
          lh: [-0.6, 0.1, 0.0], rh: [-0.2, 0.5, -0.2], lf: [0.1, 0.35, 0.7], rf: [0.2, 0.5, 0.6] } },
      { t: 4, cap: '상대를 넘기고 마운트 완성', A: { p: [-0.5, 0.48, 0.05], up: [0, 1, 0.05], fwd: [0, 0, -1],
          lh: [-0.62, 0.3, -0.25], rh: [-0.38, 0.3, -0.25], lf: [-0.8, 0.04, 0.3], rf: [-0.2, 0.04, 0.3],
          kh: [[-0.3, -0.5, 1], [0.3, -0.5, 1]] },
        B: { p: [-0.5, 0.13, 0.25], up: [0, 0.05, -1], fwd: [0, 1, 0],
          lh: [-0.3, 0.4, 0.0], rh: [-0.7, 0.4, 0.0], lf: [-0.38, 0.03, 0.95], rf: [-0.62, 0.03, 0.95] } },
    ]},

    kneeslice: { name: '니 슬라이스 패스', keys: [
      { t: 0, cap: '오픈 가드: 상대 무릎을 누르며 컴뱃 베이스',
        A: { p: [0, 0.6, 0.85], up: [0, 1, -0.25], fwd: [0, -0.25, -1],
          lh: [-0.15, 0.4, 0.4], rh: [0.15, 0.4, 0.4], lf: [-0.18, 0.04, 1.25], rf: [0.2, 0, 0.55],
          kh: [[0, -1, 0.4], [0.1, 0.3, 1]] },
        B: { p: [0, 0.13, 0], up: [0, 0.15, -1], fwd: [0, 1, 0.15],
          lh: [0.15, 0.35, 0.35], rh: [-0.15, 0.35, 0.35], lf: [0.15, 0.5, 0.65], rf: [-0.15, 0.5, 0.65],
          kh: [[-1, 0, 0.8], [1, 0, 0.8]] } },
      { t: 1.6, cap: '무릎을 상대 허벅지 위로 대각선으로 넣는다',
        A: { p: [0.15, 0.5, 0.55], up: [-0.1, 0.85, -0.5], fwd: [-0.15, -0.5, -0.85],
          lh: [-0.05, 0.2, -0.45], rh: [0.25, 0.35, 0.15], lf: [-0.1, 0.02, 1.25], rf: [0.35, 0.05, 0.75],
          kh: [[0, -1, 0.3], [-0.6, -0.3, 1]] },
        B: { p: [0, 0.13, 0], up: [0, 0.15, -1], fwd: [0, 1, 0.15],
          lh: [0.05, 0.45, 0.2], rh: [-0.1, 0.4, 0.1], lf: [0.35, 0.15, 0.6], rf: [-0.25, 0.35, 0.55],
          kh: [[-1, 0, 0.8], [0.3, 0, 1]] } },
      { t: 3.2, cap: '가슴으로 누르며 사이드 컨트롤 완성',
        A: { p: [0.6, 0.35, -0.2], up: [-1, 0.05, -0.05], fwd: [0, -1, 0],
          lh: [-0.2, 0.15, 0.15], rh: [-0.1, 0.12, -0.7], lf: [1.25, 0.03, 0.05], rf: [1.15, 0.03, -0.45],
          kh: [[0, -0.3, 1], [0, -0.3, 1]] },
        B: { p: [0, 0.13, 0], up: [0, 0.1, -1], fwd: [0, 1, 0.1],
          lh: [0.3, 0.4, -0.3], rh: [-0.3, 0.3, -0.1], lf: [0.15, 0.04, 0.85], rf: [-0.15, 0.04, 0.85] } },
    ]},

    rnc: { name: '리어 네이키드 초크', keys: [
      { t: 0, cap: '백 컨트롤: 씨트벨트 그립과 양발 훅',
        A: { p: [0, 0.13, 0.3], up: [0.15, 1, 0.15], fwd: [0, -0.15, -1],
          lh: [0.1, 0.35, -0.05], rh: [-0.15, 0.45, -0.05], lf: [-0.18, 0.12, -0.3], rf: [0.18, 0.12, -0.3],
          kh: [[-1, 0.3, 0.6], [1, 0.3, 0.6]] },
        B: { p: [0, 0.13, 0], up: [0, 1, 0.3], fwd: [0, 0.3, -1],
          lh: [-0.08, 0.55, -0.05], rh: [0.08, 0.55, -0.05], lf: [-0.2, 0.05, -0.8], rf: [0.2, 0.05, -0.8] } },
      { t: 1.6, cap: '초크 팔을 턱 밑으로 깊게 넣는다',
        A: { p: [0, 0.13, 0.3], up: [0.15, 1, 0.15], fwd: [0, -0.15, -1],
          lh: [0.1, 0.35, -0.05], rh: [-0.12, 0.62, 0.05], lf: [-0.18, 0.12, -0.3], rf: [0.18, 0.12, -0.3],
          kh: [[-1, 0.3, 0.6], [1, 0.3, 0.6]] },
        B: { p: [0, 0.13, 0], up: [0, 1, 0.3], fwd: [0, 0.3, -1],
          lh: [-0.08, 0.6, 0.0], rh: [0.08, 0.6, 0.0], lf: [-0.2, 0.05, -0.8], rf: [0.2, 0.05, -0.8] } },
      { t: 3.2, cap: '반대 팔 이두를 잡고 손은 뒤통수 → 가슴을 펴며 조인다',
        A: { p: [0, 0.13, 0.32], up: [0.15, 1, 0.3], fwd: [0, -0.3, -1],
          lh: [-0.05, 0.75, 0.28], rh: [-0.2, 0.62, 0.1], lf: [-0.18, 0.12, -0.3], rf: [0.18, 0.12, -0.3],
          eh: [[-0.3, 0.8, 0.2], [0.6, -0.6, -0.3]], kh: [[-1, 0.3, 0.6], [1, 0.3, 0.6]] },
        B: { p: [0, 0.13, 0.02], up: [0, 1, 0.4], fwd: [0, 0.4, -1],
          lh: [-0.1, 0.62, 0.05], rh: [0.1, 0.62, 0.05], lf: [-0.2, 0.05, -0.8], rf: [0.2, 0.05, -0.8] } },
    ]},

    shrimp: { name: '새우빼기 드릴', solo: true, keys: (() => {
      const sup = z => ({ p: [0, 0.13, z], up: [0, 0.1, -1], fwd: [0, 1, 0.1],
        lh: [0.1, 0.25, z - 0.25], rh: [-0.1, 0.25, z - 0.25], lf: [0.15, 0.02, z + 0.45], rf: [-0.15, 0.02, z + 0.45] });
      const side = (z, s) => ({ p: [0, 0.15, z], up: [0, 0.1, -1], fwd: [-s, 0.4, 0],
        lh: [0.08 * s, 0.35, z + 0.15], rh: [-0.04 * s, 0.25, z + 0.15], lf: [0.05 * s, 0.02, z + 0.45], rf: [-0.1 * s, 0.05, z + 0.5] });
      const out = (z, s) => ({ ...side(z - 0.35, s), lh: [0.1 * s, 0.3, z + 0.1], rh: [0, 0.22, z + 0.1],
        lf: [0.05 * s, 0.04, z + 0.45], rf: [-0.1 * s, 0.05, z + 0.5] });
      return [
        { t: 0, cap: '등을 대고 누워 무릎을 세운다', A: sup(0.3) },
        { t: 0.8, cap: '옆으로 돌아 아래 어깨를 바닥에', A: side(0.3, 1) },
        { t: 1.6, cap: '발로 밀며 엉덩이를 뒤로 쭉!', A: out(0.3, 1) },
        { t: 2.4, cap: '다시 등을 대고 발을 당긴다', A: sup(-0.05) },
        { t: 3.2, cap: '반대쪽으로 돌아서', A: side(-0.05, -1) },
        { t: 4.0, cap: '엉덩이를 뒤로 빼며 반복', A: out(-0.05, -1) },
      ];
    })() },

    doubleleg: { name: '더블렉 테이크다운', keys: [
      { t: 0, cap: '스탠스에서 거리 재기', A: stand(0.7, -1), B: stand(-0.7, 1) },
      { t: 1.2, cap: '레벨 체인지 & 깊은 페네트레이션 스텝',
        A: { p: [0, 0.6, 0.35], up: [0, 1, -0.6], fwd: [0, -0.6, -1],
          lh: [-0.2, 0.45, -0.8], rh: [0.2, 0.45, -0.8], lf: [-0.12, 0.03, 0.15], rf: [0.15, 0, 0.85],
          kh: [[0, -0.6, 1], [0.1, 0, 1]] },
        B: { ...stand(-0.65, 1), lh: [0.2, 0.9, -0.3], rh: [-0.2, 0.9, -0.3] } },
      { t: 2.3, cap: '머리로 밀며 코너를 돌아 들어 올린다',
        A: { p: [0, 0.75, -0.1], up: [0, 1, -0.5], fwd: [0, -0.5, -1],
          lh: [-0.2, 0.5, -0.65], rh: [0.2, 0.5, -0.65], lf: [-0.15, 0, -0.1], rf: [0.15, 0, 0.45] },
        B: { p: [0, 0.9, -0.8], up: [0, 1, -0.6], fwd: [0, 0.6, 1],
          lh: [0.3, 1.0, -0.4], rh: [-0.3, 1.0, -0.4], lf: [0.15, 0.3, -0.4], rf: [-0.15, 0.3, -0.45] } },
      { t: 3.5, cap: '넘긴 뒤 바로 패스/사이드로',
        A: { p: [0.25, 0.45, -0.55], up: [-0.3, 0.6, -0.6], fwd: [0, -0.8, -0.5],
          lh: [-0.1, 0.2, -0.9], rh: [0.1, 0.2, -0.9], lf: [-0.1, 0.03, -0.15], rf: [0.45, 0.03, -0.05],
          kh: [[0, -0.5, 1], [0, -0.5, 1]] },
        B: { p: [0, 0.13, -0.9], up: [0, 0.2, -1], fwd: [0, 1, 0.2],
          lh: [0.2, 0.4, -0.7], rh: [-0.2, 0.4, -0.7], lf: [0.25, 0.3, -0.2], rf: [-0.25, 0.3, -0.2],
          kh: [[-0.5, 0, 1], [0.5, 0, 1]] } },
    ]},

    // ----- 형준쌤 레슨 (2026.11~12) -----
    twoonone: { name: '투온원 → 백테이크', keys: [
      { t: 0, cap: '니쉴드 하프가드: 상대가 내 깃을 잡고 들어온다', A: HALF_A, B: HALF_B },
      { t: 1.3, cap: '두 손으로 상대 한 팔(투온원), 깃을 살짝 위로 뜯어 돌린다',
        A: { ...HALF_A, lh: [0.12, 0.5, -0.1], rh: [0.02, 0.48, -0.15] },
        B: { ...HALF_B, p: [0.05, 0.44, 0.5], up: [0, 0.6, -0.8], fwd: [0, -0.8, -0.6], rh: [0.08, 0.45, -0.12] } },
      { t: 2.6, cap: '왼손 짚고 일어나며 오른손으로 팔을 끌어당긴다 (암드래그)',
        A: { p: [0.15, 0.15, 0.1], up: [0.25, 0.85, 0.3], fwd: [-0.2, -0.3, 1],
          lh: [0.45, 0.02, -0.05], rh: [-0.25, 0.3, 0.35], lf: [0.1, 0.03, 0.7], rf: [-0.25, 0.03, 0.55],
          kh: [[0.5, 0.6, 0.6], [-0.6, 0.3, 0.6]] },
        B: { p: [0, 0.42, 0.6], up: [-0.3, 0.55, -0.75], fwd: [-0.2, -0.75, -0.6],
          lh: [-0.3, 0.02, 0.05], rh: [-0.25, 0.3, 0.32] } },
      { t: 3.9, cap: '상대 옆으로 올라타 등 뒤로 돌아간다',
        A: { p: [0.42, 0.55, 0.75], up: [-0.35, 0.75, -0.5], fwd: [-0.5, -0.6, -0.5],
          lh: [0.1, 0.55, 0.15], rh: [-0.05, 0.55, 0.5], lf: [0.6, 0.03, 0.85], rf: [0.45, 0.03, 1.1],
          kh: [[0, -0.6, 1], [0, -0.6, 1]] },
        B: TURTLE_B },
      { t: 5.2, cap: '씨트벨트 그립 + 양발 훅: 백 완성',
        A: { p: [0, 0.68, 0.72], up: [0, 0.45, -1], fwd: [0, -1, 0.45],
          lh: [0.1, 0.45, 0.05], rh: [-0.12, 0.55, 0.0], lf: [0.17, 0.2, 0.5], rf: [-0.17, 0.2, 0.5],
          kh: [[1, -0.3, 0.2], [-1, -0.3, 0.2]] },
        B: TURTLE_B },
    ]},

    johnwayne: { name: '존웨인 스윕', keys: [
      { t: 0, cap: '투온원으로 팔을 잡고, 하프가드 다리를 피규어포로 묶는다',
        A: { ...HALF_A, lh: [0.12, 0.5, -0.1], rh: [0.02, 0.48, -0.15], lf: [0.3, 0.12, 0.7], kh: [[0.5, 0.5, 0.8], [0.6, -0.2, 0.7]] },
        B: { ...HALF_B, rh: [0.08, 0.45, -0.12] } },
      { t: 1.4, cap: '상대가 상체를 세우는 순간 두 발을 박수치듯 + 골반 "퉁"!',
        A: { p: [0.05, 0.3, 0.05], up: [0.05, -0.15, -1], fwd: [-0.3, 0.95, -0.1],
          lh: [0.12, 0.55, -0.15], rh: [0.02, 0.5, -0.2], lf: [0.28, 0.3, 0.7], rf: [0.2, 0.28, 0.72],
          kh: [[0.5, 0.5, 0.8], [0.6, 0, 0.8]] },
        B: { ...HALF_B, p: [0.08, 0.62, 0.5], up: [0.1, 1, -0.15], fwd: [0, -0.15, -1], rh: [0.08, 0.6, -0.05], lh: [-0.3, 0.45, 0.2] } },
      { t: 2.6, cap: '골반으로 띄운 채 잡은 팔 쪽으로 돌린다',
        A: { p: [0.15, 0.22, 0.05], up: [0.25, 0.1, -1], fwd: [0.6, 0.8, 0],
          lh: [0.35, 0.5, -0.05], rh: [0.25, 0.55, -0.1], lf: [0.55, 0.45, 0.55], rf: [0.45, 0.35, 0.65],
          kh: [[0.5, 0.5, 0.8], [0.6, 0, 0.8]] },
        B: { p: [0.5, 0.45, 0.35], up: [0.9, 0.35, -0.25], fwd: [0.3, -0.2, -0.9],
          lh: [0.2, 0.6, -0.2], rh: [0.65, 0.3, -0.25], lf: [0.15, 0.4, 0.75], rf: [0.4, 0.3, 0.75] } },
      { t: 3.9, cap: '상대가 넘어가면 따라 올라가 위를 잡는다',
        A: { p: [0.3, 0.4, 0.15], up: [1, 0.3, -0.1], fwd: [0, -1, 0.1],
          lh: [0.75, 0.15, -0.35], rh: [0.8, 0.15, 0.25], lf: [-0.2, 0.03, -0.1], rf: [-0.15, 0.03, 0.45],
          kh: [[0, -0.5, 1], [0, -0.5, 1]] },
        B: { p: [0.7, 0.13, 0.2], up: [0.1, 0.1, -1], fwd: [-0.3, 1, 0],
          lh: [0.95, 0.3, 0.0], rh: [0.5, 0.35, -0.2], lf: [0.85, 0.3, 0.75], rf: [0.55, 0.35, 0.7],
          kh: [[-0.5, 0, 1], [0.5, 0, 1]] } },
    ]},

    octopus: { name: '옥토퍼스 가드 → 백', keys: [
      { t: 0, cap: '상대가 덮으려고 손을 넘겨 온다', A: HALF_A,
        B: { ...HALF_B, p: [0.0, 0.45, 0.5], up: [-0.1, 0.6, -0.8], fwd: [0, -0.8, -0.6], lh: [-0.4, 0.05, -0.25], rh: [0.15, 0.3, -0.1] } },
      { t: 1.3, cap: '오는 손을 머리 위로, 다른 손은 겨드랑이 넘어 등으로 (등 절반은 바닥에서 떼기)',
        A: { p: [-0.1, 0.15, 0.1], up: [-0.3, 0.75, -0.6], fwd: [0.45, 0.6, 0.65],
          lh: [0.25, 0.75, 0.6], rh: [-0.35, 0.75, -0.05], lf: [-0.05, 0.3, 0.55], rf: [0.2, 0.05, 0.85],
          kh: [[0.1, 0.6, 1], [0.6, -0.2, 0.7]] },
        B: { p: [0.05, 0.45, 0.55], up: [0, 0.65, -0.75], fwd: [0, -0.75, -0.65],
          lh: [-0.35, 0.7, -0.05], rh: [0.25, 0.02, -0.05] } },
      { t: 2.6, cap: '훅을 띄우고 엉덩이를 빼며 옆으로 돌아 나온다',
        A: { p: [-0.4, 0.3, 0.5], up: [0.15, 0.95, -0.15], fwd: [0.9, 0, 0.3],
          lh: [0.25, 0.6, 0.65], rh: [-0.05, 0.5, 0.15], lf: [-0.35, 0.03, 0.95], rf: [-0.7, 0.03, 0.6],
          kh: [[0, -0.3, 1], [0, -0.3, 1]] },
        B: { ...TURTLE_B, p: [0.05, 0.45, 0.45], up: [0, 0.1, -1], fwd: [0, -1, 0.1] } },
      { t: 3.9, cap: '등 뒤로 붙어 씨트벨트: 백 완성',
        A: { p: [0, 0.68, 0.72], up: [0, 0.45, -1], fwd: [0, -1, 0.45],
          lh: [0.1, 0.45, 0.05], rh: [-0.12, 0.55, 0.0], lf: [0.17, 0.2, 0.5], rf: [-0.17, 0.2, 0.5],
          kh: [[1, -0.3, 0.2], [-1, -0.3, 0.2]] },
        B: TURTLE_B },
    ]},

    anaconda: { name: '아나콘다 초크', keys: [
      { t: 0, cap: '스프롤 후 프론트 헤드락: 먼저 상대 자세를 무너뜨린다', A: FRONT_A, B: TURTLE_B },
      { t: 1.3, cap: '팔을 목 밑 → 겨드랑이로, 그립은 높고 타이트하게',
        A: { ...FRONT_A, p: [-0.15, 0.5, -0.8], lh: [0.12, 0.32, 0.05], rh: [0.0, 0.3, 0.0] },
        B: { ...TURTLE_B, rh: [0.15, 0.02, -0.25] } },
      { t: 2.6, cap: '귀와 어깨를 붙이고 상대 팔 쪽으로 굴러 넘긴다',
        A: { p: [0.45, 0.15, -0.55], up: [-0.45, 0.25, 0.85], fwd: [0.2, 0.95, 0.1],
          lh: [0.1, 0.35, 0.1], rh: [0.0, 0.32, 0.05], lf: [0.85, 0.3, -0.9], rf: [0.6, 0.03, -1.2],
          kh: [[0.3, 0.5, 1], [0.3, 0.5, 1]] },
        B: { p: [-0.05, 0.4, 0.35], up: [0.5, 0.3, -0.8], fwd: [0.5, -0.8, 0.3],
          lh: [-0.35, 0.3, 0.1], rh: [0.3, 0.3, -0.2], lf: [-0.25, 0.05, 0.85], rf: [0.15, 0.3, 0.85] } },
      { t: 3.9, cap: '옆으로 누워 가슴으로 짠다 ("겨드랑이 과일 짜기")',
        A: { p: [0.45, 0.18, -0.35], up: [-0.6, 0.1, 0.8], fwd: [-0.75, 0.1, -0.6],
          lh: [-0.05, 0.3, 0.05], rh: [0.0, 0.25, -0.05], lf: [1.0, 0.05, -0.75], rf: [0.85, 0.05, -1.05],
          kh: [[0, 0, 1], [0, 0, 1]] },
        B: { p: [-0.2, 0.13, 0.45], up: [0.35, 0.1, -0.95], fwd: [0, 1, 0.1],
          lh: [-0.4, 0.35, 0.2], rh: [0.15, 0.4, -0.05], lf: [-0.25, 0.03, 1.3], rf: [-0.5, 0.03, 1.2] } },
    ]},

    darce: { name: '다스 초크', keys: [
      { t: 0, cap: '프론트 헤드락에서 시작', A: FRONT_A, B: TURTLE_B },
      { t: 1.3, cap: '상대 겨드랑이 밑으로 팔을 넣어 목을 감는다',
        A: { ...FRONT_A, p: [0.3, 0.5, -0.75], up: [-0.3, 0.6, 0.75], fwd: [-0.25, -0.8, 0.55],
          lh: [-0.05, 0.3, 0.0], rh: [-0.15, 0.4, -0.2], lf: [0.55, 0.03, -1.0], rf: [0.2, 0.03, -1.15] },
        B: TURTLE_B },
      { t: 2.6, cap: '어깨 위에서 대각선으로 머리를 눌러 "앞구르기" 시키듯 (인사시키기)',
        A: { p: [0.5, 0.45, -0.25], up: [-0.75, 0.55, 0.3], fwd: [-0.5, -0.8, 0.2],
          lh: [-0.1, 0.25, -0.05], rh: [-0.05, 0.3, -0.3], lf: [0.85, 0.03, -0.55], rf: [0.95, 0.03, 0.0],
          kh: [[0, -0.5, 1], [0, -0.5, 1]] },
        B: { ...TURTLE_B, p: [0, 0.55, 0.42], up: [-0.2, -0.45, -0.85], fwd: [-0.1, -0.85, 0.45],
          lh: [-0.3, 0.02, 0.0], rh: [0.15, 0.3, -0.15] } },
      { t: 3.9, cap: '상대가 옆으로 넘어가면 어깨와 몸으로 눌러 조른다',
        A: { p: [0.55, 0.32, -0.25], up: [-0.95, 0.15, 0.2], fwd: [0, -1, 0],
          lh: [-0.05, 0.2, -0.05], rh: [0.0, 0.25, -0.3], lf: [1.25, 0.03, -0.5], rf: [1.25, 0.03, 0.1],
          kh: [[0, -0.3, 1], [0, -0.3, 1]] },
        B: { p: [0, 0.15, 0.4], up: [-0.25, 0.1, -1], fwd: [-0.7, 0.7, 0],
          lh: [-0.35, 0.1, 0.0], rh: [0.15, 0.35, -0.1], lf: [-0.2, 0.05, 1.25], rf: [0.1, 0.3, 1.15] } },
    ]},

    omoplata: { name: '오모플라타', keys: [
      { t: 0, cap: '가드에서 상대 팔을 잡는다', A: GUARD_A, B: GUARD_B },
      { t: 1.3, cap: '골반을 빼고 각을 만들어 다리를 상대 어깨 위로 넘긴다',
        A: { p: [0.2, 0.13, 0], up: [-0.35, 0.15, -1], fwd: [0, 1, 0.15],
          lh: [-0.05, 0.3, 0.05], rh: [-0.15, 0.3, 0.0], lf: [0.2, 0.45, 0.65], rf: [-0.5, 0.75, 0.35],
          kh: [[-0.5, 0.3, 1], [1, 0.3, 0.5]] },
        B: { ...GUARD_B, p: [0, 0.48, 0.45], up: [0, 0.8, -0.6], fwd: [0, -0.6, -0.8], lh: [-0.12, 0.25, 0.0] } },
      { t: 2.6, cap: '몸을 돌려 다리로 어깨를 감고, 상대를 바닥에 엎드리게',
        A: { p: [-0.45, 0.13, 0.05], up: [-0.1, 0.1, 1], fwd: [0, 1, 0],
          lh: [-0.2, 0.3, 0.4], rh: [-0.65, 0.2, 0.35], lf: [-0.05, 0.35, -0.35], rf: [-0.55, 0.15, -0.6],
          kh: [[0, 0.6, 1], [0, 0.6, 1]] },
        B: { p: [0, 0.4, 0.45], up: [0, 0.1, -1], fwd: [0, -1, 0.1],
          lh: [-0.4, 0.15, 0.0], rh: [0.25, 0.02, -0.1], lf: [-0.15, 0.03, 0.9], rf: [0.15, 0.03, 0.9],
          kh: [[0, 0, 1], [0, 0, 1]] } },
      { t: 3.9, cap: '앉아서 무릎으로 견갑을 누르고, 손은 허리를 잡아 못 구르게',
        A: { p: [-0.45, 0.13, 0.0], up: [0.1, 1, 0.35], fwd: [0, -0.35, 1],
          lh: [0.15, 0.4, 0.6], rh: [-0.15, 0.3, 0.65], lf: [0.15, 0.25, -0.45], rf: [-0.55, 0.05, -0.65],
          kh: [[0, 0.6, 1], [0, 0.6, 1]] },
        B: { p: [0, 0.38, 0.5], up: [0, -0.05, -1], fwd: [0, -1, -0.05],
          lh: [-0.42, 0.15, 0.05], rh: [0.3, 0.02, 0.0], lf: [-0.15, 0.03, 0.95], rf: [0.15, 0.03, 0.95],
          kh: [[0, 0, 1], [0, 0, 1]] } },
    ]},
  };

  // 키프레임에서 생략한 값(예: 발 위치)은 직전 키프레임 값을 그대로 쓴다
  Object.values(PRESETS).forEach(pr => {
    pr.keys.forEach((k, i) => {
      const prev = pr.keys[i - 1];
      ['A', 'B'].forEach(w => { if (prev && prev[w]) k[w] = Object.assign({}, prev[w], k[w]); });
    });
  });

  // 기술마다 두 사람의 겹침이 가장 적게 보이는 카메라 위치/바라보는 점
  // (전체 동작을 샘플링해 15° 간격 · 4가지 높이로 화면상 겹침을 계산한 결과. 혼자 하는 드릴·스탠딩은 옆모습)
  const CAMERAS = {
    standing: [[3.0, 1.9, 1.2], [0, 0.8, 0]],
    armbar: [[-2.54, 1.29, -0.59], [0.01, 0.33, 0.09]],
    scissor: [[-1.66, 1.41, 2.58], [-0.26, 0.39, 0.15]],
    kneeslice: [[-1.27, 3.07, -2.27], [0.1, 0.33, 0.11]],
    rnc: [[1.37, 2.34, 1.33], [0, 0.4, -0.04]],
    shrimp: [[2.6, 1.6, 0.3], [0, 0.18, -0.04]],
    doubleleg: [[-3.07, 1.80, 0.38], [0.02, 0.63, -0.44]],
    twoonone: [[2.3, 1.5, -0.4], [0.1, 0.3, 0.4]],
    johnwayne: [[-2.2, 1.6, -1.2], [0.3, 0.3, 0.25]],
    octopus: [[-2.3, 1.5, -0.6], [0, 0.35, 0.4]],
    anaconda: [[2.4, 1.8, 1.2], [0.1, 0.3, -0.2]],
    darce: [[-2.2, 1.7, -1.4], [0.2, 0.3, -0.2]],
    omoplata: [[-2.3, 1.6, 1.0], [-0.1, 0.3, 0.2]],
  };
  Object.entries(CAMERAS).forEach(([id, [cam, target]]) => Object.assign(PRESETS[id], { cam, target }));

  // 카테고리별 기본 추천 애니메이션
  const CATEGORY_DEFAULT = { guard: 'armbar', pass: 'kneeslice', sub: 'armbar', sweep: 'scissor',
    takedown: 'doubleleg', escape: 'shrimp', control: 'kneeslice', drill: 'shrimp' };

  // 기술 이름에 들어 있는 단어로 3D 동작 고르기 (앞에 있는 것 우선)
  const NAME_ANIM = [['투온원', 'twoonone'], ['2-on-1', 'twoonone'], ['존웨인', 'johnwayne'], ['옥토퍼스', 'octopus'],
    ['아나콘다', 'anaconda'], ['다스', 'darce'], ['오모플라타', 'omoplata'], ['그립보락', 'omoplata']];
  const guessAnim = (name, cat) => {
    const n = String(name || '').replace(/\s+/g, '');
    const hit = NAME_ANIM.find(([k]) => n.includes(k.replace(/\s+/g, '')));
    return hit ? hit[1] : CATEGORY_DEFAULT[cat] || 'standing';
  };

  // ---------- 수학 ----------
  const V = a => new THREE.Vector3(a[0], a[1], a[2]);
  const lerpArr = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const smooth = t => t * t * (3 - 2 * t);
  const clamp01 = x => Math.max(0, Math.min(1, x));

  function fill(p) {
    return Object.assign({ eh: DEF_EH, kh: DEF_KH }, p);
  }
  function lerpPose(a, b, t) {
    a = fill(a); b = fill(b);
    const o = {};
    ['p', 'up', 'fwd', 'lh', 'rh', 'lf', 'rf'].forEach(k => o[k] = lerpArr(a[k], b[k], t));
    o.eh = [lerpArr(a.eh[0], b.eh[0], t), lerpArr(a.eh[1], b.eh[1], t)];
    o.kh = [lerpArr(a.kh[0], b.kh[0], t), lerpArr(a.kh[1], b.kh[1], t)];
    return o;
  }

  // 2-본 IK: 어깨→팔꿈치→손 / 골반→무릎→발
  function ik(A, T, l1, l2, hint) {
    const d = T.clone().sub(A);
    let dist = d.length();
    dist = Math.min(Math.max(dist, Math.abs(l1 - l2) + 0.02), l1 + l2 - 0.002);
    const dir = d.lengthSq() > 1e-8 ? d.normalize() : new THREE.Vector3(0, -1, 0);
    const end = A.clone().addScaledVector(dir, dist);
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const perp = hint.clone().addScaledVector(dir, -hint.dot(dir));
    if (perp.lengthSq() < 1e-6) perp.set(dir.y, -dir.x, 0.3);
    perp.normalize();
    const joint = A.clone().addScaledVector(dir, a).addScaledVector(perp, h);
    return { joint, end };
  }

  let lastRight = null;
  function solve(pose) {
    pose = fill(pose);
    const p = V(pose.p);
    const up = V(pose.up).normalize();
    const fwd = V(pose.fwd).addScaledVector(up, -V(pose.fwd).dot(up));
    if (fwd.lengthSq() < 1e-4) fwd.crossVectors(up, lastRight || new THREE.Vector3(1, 0, 0));
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
    lastRight = right.clone();
    const local = h => new THREE.Vector3().addScaledVector(right, h[0]).addScaledVector(up, h[1]).addScaledVector(fwd, h[2]);

    const neck = p.clone().addScaledVector(up, L.torso);
    const head = neck.clone().addScaledVector(up, 0.15);
    const shBase = neck.clone().addScaledVector(up, -0.05);
    const shL = shBase.clone().addScaledVector(right, -L.shoulder);
    const shR = shBase.clone().addScaledVector(right, L.shoulder);
    const hipL = p.clone().addScaledVector(right, -L.hip);
    const hipR = p.clone().addScaledVector(right, L.hip);
    const armL = ik(shL, V(pose.lh), L.upper, L.fore, local(pose.eh[0]));
    const armR = ik(shR, V(pose.rh), L.upper, L.fore, local(pose.eh[1]));
    const legL = ik(hipL, V(pose.lf), L.thigh, L.shin, local(pose.kh[0]));
    const legR = ik(hipR, V(pose.rf), L.thigh, L.shin, local(pose.kh[1]));
    return { p, up, neck, head, shL, shR, hipL, hipR,
      elbL: armL.joint, handL: armL.end, elbR: armR.joint, handR: armR.end,
      kneeL: legL.joint, footL: legL.end, kneeR: legR.joint, footR: legR.end };
  }

  // ---------- 몸 부위 (충돌용 캡슐) ----------
  // [시작 관절, 끝 관절, 반지름, 팔다리 이름(없으면 몸통)]
  const SEGS = [
    ['p', 'neck', 0.13, null], ['shL', 'shR', 0.075, null], ['hipL', 'hipR', 0.1, null], ['head', 'head', 0.11, null],
    ['shL', 'elbL', 0.058, 'lh'], ['elbL', 'handL', 0.048, 'lh'],
    ['shR', 'elbR', 0.058, 'rh'], ['elbR', 'handR', 0.048, 'rh'],
    ['hipL', 'kneeL', 0.08, 'lf'], ['kneeL', 'footL', 0.062, 'lf'],
    ['hipR', 'kneeR', 0.08, 'rf'], ['kneeR', 'footR', 0.062, 'rf'],
  ];
  const JOINT_R = { p: 0.13, neck: 0.13, head: 0.11, shL: 0.075, shR: 0.075, hipL: 0.1, hipR: 0.1,
    elbL: 0.058, elbR: 0.058, handL: 0.055, handR: 0.055, kneeL: 0.08, kneeR: 0.08, footL: 0.065, footR: 0.065 };
  const ROOTS = ['p', 'neck', 'head', 'shL', 'shR', 'hipL', 'hipR'];
  const LIMBS = [
    ['shL', 'elbL', 'handL', L.upper, L.fore], ['shR', 'elbR', 'handR', L.upper, L.fore],
    ['hipL', 'kneeL', 'footL', L.thigh, L.shin], ['hipR', 'kneeR', 'footR', L.thigh, L.shin],
  ];
  const LIMB_NAMES = { lh: '왼팔', rh: '오른팔', lf: '왼다리', rf: '오른다리' };

  // 두 선분 사이 가장 가까운 점 (Ericson, Real-Time Collision Detection 5.1.9)
  function closestSegSeg(p1, q1, p2, q2) {
    const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
    const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
    let s, t;
    if (a <= 1e-8 && e <= 1e-8) { s = t = 0; }
    else if (a <= 1e-8) { s = 0; t = clamp01(f / e); }
    else {
      const c = d1.dot(r);
      if (e <= 1e-8) { t = 0; s = clamp01(-c / a); }
      else {
        const b = d1.dot(d2), den = a * e - b * b;
        s = den > 1e-10 ? clamp01((b * f - c * e) / den) : 0;
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = clamp01(-c / a); } else if (t > 1) { t = 1; s = clamp01((b - c) / a); }
      }
    }
    return { s, t, c1: p1.clone().addScaledVector(d1, s), c2: p2.clone().addScaledVector(d2, t) };
  }

  // 두 사람의 겹친 부위를 밀어내고, 팔다리 길이는 IK로 다시 맞춘다.
  // 몸통은 무겁게(덜 밀림), 팔다리는 가볍게(잘 밀림) 처리. 바닥 아래로도 내려가지 않게 한다.
  function resolveContacts(jA, jB, iters = 14) {
    const people = [jA, jB].filter(Boolean);
    for (let it = 0; it < iters; it++) {
      const disp = people.map(() => ({}));
      const push = (d, k, v, w) => { (d[k] = d[k] || new THREE.Vector3()).addScaledVector(v, w); };
      let any = false;
      if (jA && jB) {
        for (const sa of SEGS) for (const sb of SEGS) {
          const r = closestSegSeg(jA[sa[0]], jA[sa[1]], jB[sb[0]], jB[sb[1]]);
          const dist = r.c1.distanceTo(r.c2);
          const pen = sa[2] + sb[2] - dist;
          if (pen <= 0.002) continue;
          any = true;
          const n = dist > 1e-5 ? r.c1.clone().sub(r.c2).divideScalar(dist) : new THREE.Vector3(0, 1, 0);
          const mA = sa[3] ? 1 : 0.3, mB = sb[3] ? 1 : 0.3;
          const wA = 1.3 * pen * mA / (mA + mB), wB = 1.3 * pen * mB / (mA + mB);
          push(disp[0], sa[0], n, wA * (1 - r.s)); push(disp[0], sa[1], n, wA * r.s);
          push(disp[1], sb[0], n, -wB * (1 - r.t)); push(disp[1], sb[1], n, -wB * r.t);
        }
      }
      // 바닥
      people.forEach((j, i) => Object.keys(JOINT_R).forEach(k => {
        const under = JOINT_R[k] - j[k].y;
        if (under > 0.002) { any = true; push(disp[i], k, new THREE.Vector3(0, 1, 0), under); }
      }));
      if (!any) break;
      people.forEach((j, i) => applyDisp(j, disp[i]));
    }
  }
  function applyDisp(j, d) {
    // 몸통은 한 덩어리로 평균 이동
    const move = new THREE.Vector3(); let n = 0;
    ROOTS.forEach(k => { if (d[k]) { move.add(d[k]); n++; } });
    if (n) { move.divideScalar(n); ROOTS.forEach(k => j[k].add(move)); }
    // 팔다리: 끝점과 중간 관절을 옮긴 뒤 길이를 유지하도록 IK로 재계산
    LIMBS.forEach(([root, mid, end, l1, l2]) => {
      const e = j[end].clone(); if (d[end]) e.add(d[end]);
      const m = j[mid].clone(); if (d[mid]) m.add(d[mid]);
      const hint = m.clone().sub(j[root].clone().add(e).multiplyScalar(0.5));
      const r = ik(j[root], e, l1, l2, hint);
      j[mid] = r.joint; j[end] = r.end;
    });
  }

  // 키프레임 구간마다 "내"가 크게 움직이는 팔다리를 자동으로 찾는다 (key.hi 로 직접 지정도 가능)
  function computeHighlights(preset) {
    const keys = preset.keys;
    return keys.map((k, i) => {
      const nxt = keys[i + 1] || k, src = nxt === k ? keys[i - 1] || k : k;
      if (nxt.hi || (nxt === k && k.hi)) return new Set(nxt.hi || k.hi);
      const a = src.A, b = nxt === k ? k.A : nxt.A;
      const rel = (pose, e) => pose[e].map((x, n) => x - pose.p[n]);
      const moves = ['lh', 'rh', 'lf', 'rf'].map(e => {
        const ra = rel(a, e), rb = rel(b, e);
        return [e, Math.hypot(rb[0] - ra[0], rb[1] - ra[1], rb[2] - ra[2])];
      }).sort((x, y) => y[1] - x[1]);
      const out = new Set();
      if (moves[0][1] >= 0.15) out.add(moves[0][0]);
      moves.slice(1).forEach(([e, m]) => { if (m >= 0.3 && m >= moves[0][1] * 0.6 && out.size < 2) out.add(e); });
      return out;
    });
  }
  PRESETS.shrimp.keys.forEach(k => { k.hi = ['lf', 'rf']; }); // 새우빼기는 다리로 미는 동작이 핵심
  Object.values(PRESETS).forEach(p => { p.hi = computeHighlights(p); });

  // 특정 시간의 두 사람 관절 위치 (충돌 처리 포함)
  function sampleJoints(preset, time) {
    const keys = preset.keys;
    let k = 0;
    while (k < keys.length - 1 && keys[k + 1].t <= time) k++;
    const a = keys[k], b = keys[Math.min(k + 1, keys.length - 1)];
    const u = b === a ? 0 : smooth(Math.min(1, (time - a.t) / (b.t - a.t)));
    const jA = solve(lerpPose(a.A, b.A, u));
    const jB = preset.solo ? null : solve(lerpPose(a.B, b.B, u));
    resolveContacts(jA, jB);
    return { jA, jB, k };
  }
  const duration = preset => preset.keys[preset.keys.length - 1].t + 1.2; // 마지막 포즈 잠깐 유지

  // ---------- 마네킹 ----------
  const COLORS = { me: 0x2f6bff, partner: 0xf0662e, highlight: 0xffd23f, outline: 0x07090e, skin: 0xe0b48f };
  const OUTLINE = 0.016;
  let Y = null;
  class Fighter {
    constructor(scene, giColor, beltColor) {
      Y = Y || new THREE.Vector3(0, 1, 0);
      this.group = new THREE.Group();
      scene.add(this.group);
      const std = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
      this.mats = { gi: std(giColor), skin: std(COLORS.skin), belt: std(beltColor),
        hi: new THREE.MeshStandardMaterial({ color: COLORS.highlight, emissive: 0x5a3c00, roughness: 0.5 }),
        outline: new THREE.MeshBasicMaterial({ color: COLORS.outline, side: THREE.BackSide }) };
      const add = (geo, mat, isOutline) => {
        const m = new THREE.Mesh(geo, mat); m.castShadow = !isOutline; this.group.add(m); return m;
      };
      const cylG = r => new THREE.CylinderGeometry(r, r, 1, 14, 1, true);
      const sphG = r => new THREE.SphereGeometry(r, 16, 12);
      this.bones = SEGS.filter(s => s[0] !== s[1]).map(([a, b, r, limb]) => ({ a, b, limb, base: 'gi',
        mesh: add(cylG(r), this.mats.gi), line: add(cylG(r + OUTLINE), this.mats.outline, true) }));
      this.bones.push({ a: 'neck', b: 'head', limb: null, base: 'skin',
        mesh: add(cylG(0.05), this.mats.skin), line: add(cylG(0.05 + OUTLINE), this.mats.outline, true) });
      const LIMB_OF = { elbL: 'lh', handL: 'lh', elbR: 'rh', handR: 'rh', kneeL: 'lf', footL: 'lf', kneeR: 'rf', footR: 'rf' };
      this.joints = Object.entries(JOINT_R).map(([k, r]) => {
        const base = ['head', 'handL', 'handR', 'footL', 'footR'].includes(k) ? 'skin' : 'gi';
        return { k, limb: LIMB_OF[k] || null, base, mesh: add(sphG(r), this.mats[base]), line: add(sphG(r + OUTLINE), this.mats.outline, true) };
      });
      this.belt = add(new THREE.CylinderGeometry(0.142, 0.142, 0.06, 18), this.mats.belt);
      this.hi = new Set();
    }
    set visible(v) { this.group.visible = v; }
    get visible() { return this.group.visible; }
    setHighlight(set) {
      const same = set.size === this.hi.size && [...set].every(x => this.hi.has(x));
      if (same) return;
      this.hi = new Set(set);
      [...this.bones, ...this.joints].forEach(p => { p.mesh.material = p.limb && this.hi.has(p.limb) ? this.mats.hi : this.mats[p.base]; });
    }
    setGhost(on) {
      Object.values(this.mats).forEach(m => {
        m.transparent = on; m.opacity = on ? (m === this.mats.outline ? 0.15 : 0.3) : 1; m.depthWrite = !on; m.needsUpdate = true;
      });
      this.group.traverse(o => { if (o.isMesh && o.material !== this.mats.outline) o.castShadow = !on; });
      this.group.renderOrder = on ? 2 : 0;
    }
    update(j) {
      const tmp = new THREE.Vector3();
      this.bones.forEach(({ a, b, mesh, line }) => {
        tmp.subVectors(j[b], j[a]);
        const len = tmp.length() || 0.001;
        tmp.divideScalar(len);
        [mesh, line].forEach(m => {
          m.position.addVectors(j[a], j[b]).multiplyScalar(0.5);
          m.scale.set(1, len, 1);
          m.quaternion.setFromUnitVectors(Y, tmp);
        });
      });
      this.joints.forEach(({ k, mesh, line }) => { mesh.position.copy(j[k]); line.position.copy(j[k]); });
      const up = tmp.subVectors(j.neck, j.p).normalize();
      this.belt.position.copy(j.p).addScaledVector(up, 0.1);
      this.belt.quaternion.setFromUnitVectors(Y, up);
    }
  }

  // ---------- 뷰어 ----------
  class Viewer {
    constructor(container, opts = {}) {
      this.container = container;
      this.speed = 1; this.time = 0; this.playing = true;
      this.view = 'both'; this.ghost = false;
      this.onCaption = opts.onCaption || (() => {});
      this.onTime = opts.onTime || (() => {});
      const w = container.clientWidth || 320, h = Math.round(w * 0.75);

      this.renderer = new THREE.WebGLRenderer({ antialias: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.setSize(w, h);
      this.renderer.shadowMap.enabled = true;
      container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x1b2130);
      this.camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 50);
      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.maxPolarAngle = Math.PI * 0.49;
      this.controls.minDistance = 1.2; this.controls.maxDistance = 6;

      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 0.75));
      const sun = new THREE.DirectionalLight(0xffffff, 0.8);
      sun.position.set(2, 4, 2); sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
      this.scene.add(sun);

      const mat = new THREE.Mesh(new THREE.PlaneGeometry(4, 4),
        new THREE.MeshStandardMaterial({ color: 0x3a4a5e, roughness: 0.95 }));
      mat.rotation.x = -Math.PI / 2; mat.receiveShadow = true;
      this.scene.add(mat);
      const grid = new THREE.GridHelper(4, 4, 0x8094ad, 0x8094ad);
      grid.position.y = 0.002; grid.material.opacity = 0.3; grid.material.transparent = true;
      this.scene.add(grid);

      this.A = new Fighter(this.scene, COLORS.me, opts.beltColor || 0xf1f1f1);
      this.B = new Fighter(this.scene, COLORS.partner, 0x222222);
      this.setPreset(opts.preset || 'standing');

      this._last = performance.now();
      const loop = now => {
        this._raf = requestAnimationFrame(loop);
        const dt = Math.min(0.1, (now - this._last) / 1000); this._last = now;
        if (this.playing) { this.time += dt * this.speed; if (this.time > this.duration) this.time = 0; }
        this.render();
      };
      this._raf = requestAnimationFrame(loop);

      this._ro = new ResizeObserver(() => {
        const W = container.clientWidth; if (!W) return;
        const H = Math.round(W * 0.75);
        this.renderer.setSize(W, H); this.camera.aspect = W / H; this.camera.updateProjectionMatrix();
      });
      this._ro.observe(container);
    }

    setPreset(id) {
      this.preset = PRESETS[id] || PRESETS.standing;
      this.duration = duration(this.preset);
      this.time = 0; this._cap = -1;
      this.resetCamera();
      this.applyView();
    }
    resetCamera() {
      this.camera.position.set(...(this.preset.cam || [2.1, 1.7, 2.3]));
      this.controls.target.set(...(this.preset.target || [0, 0.35, 0]));
      this.controls.update();
    }
    // view: 'both' | 'me' | 'partner'
    setView(view) { this.view = view; this.applyView(); }
    setGhost(on) { this.ghost = on; this.applyView(); }
    applyView() {
      const solo = this.preset.solo;
      this.A.visible = this.view !== 'partner' || solo;
      this.B.visible = !solo && this.view !== 'me';
      this.B.setGhost(this.ghost && this.view === 'both');
    }
    seek(fraction) { this.time = fraction * this.duration; }

    render() {
      const { jA, jB, k } = sampleJoints(this.preset, this.time);
      this.A.update(jA);
      if (jB) this.B.update(jB);
      const hi = this.preset.hi[Math.min(k, this.preset.hi.length - 1)];
      this.A.setHighlight(hi);
      if (k !== this._cap) {
        this._cap = k;
        const keys = this.preset.keys;
        this.onCaption(keys[k].cap, k, keys.length, [...hi].map(x => LIMB_NAMES[x]));
      }
      this.onTime(this.time / this.duration);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    }

    dispose() {
      cancelAnimationFrame(this._raf);
      this._ro.disconnect();
      this.controls.dispose();
      this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }

  // 겹침 진단: 충돌 처리 후에도 남은 최대 겹침(m)
  function maxPenetration(jA, jB) {
    if (!jB) return 0;
    let worst = 0;
    for (const sa of SEGS) for (const sb of SEGS) {
      const r = closestSegSeg(jA[sa[0]], jA[sa[1]], jB[sb[0]], jB[sb[1]]);
      worst = Math.max(worst, sa[2] + sb[2] - r.c1.distanceTo(r.c2));
    }
    return worst;
  }

  const available = () => typeof THREE !== 'undefined' && THREE.OrbitControls;
  const presetList = () => Object.entries(PRESETS).map(([id, p]) => ({ id, name: p.name }));

  return { Viewer, PRESETS, CATEGORY_DEFAULT, guessAnim, COLORS, SEGS, presetList, available,
    solve, lerpPose, sampleJoints, duration, maxPenetration, closestSegSeg };
})();
