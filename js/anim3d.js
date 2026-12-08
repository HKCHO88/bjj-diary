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

  const PRESETS = {
    standing: { name: '기본 대치 (스탠딩)', cam: [3.3, 1.9, 0.6], target: [0, 0.7, 0], keys: [
      { t: 0, cap: '서로 마주 선 자세', A: stand(0.7, -1), B: stand(-0.7, 1) },
      { t: 1.5, cap: '그립 싸움', A: { ...stand(0.5, -1), lh: [-0.18, 1.3, -0.1], rh: [0.15, 1.05, -0.2] },
        B: { ...stand(-0.5, 1), lh: [0.18, 1.3, 0.1], rh: [-0.15, 1.05, 0.2] } },
    ]},

    armbar: { name: '가드에서 암바', cam: [2.6, 1.6, -1.7], keys: [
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

    rnc: { name: '리어 네이키드 초크', cam: [2.6, 1.5, -1.7], keys: [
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

    doubleleg: { name: '더블렉 테이크다운', cam: [3.3, 1.9, 0.6], target: [0, 0.6, -0.1], keys: [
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
  };

  // 키프레임에서 생략한 값(예: 발 위치)은 직전 키프레임 값을 그대로 쓴다
  Object.values(PRESETS).forEach(pr => {
    pr.keys.forEach((k, i) => {
      const prev = pr.keys[i - 1];
      ['A', 'B'].forEach(w => { if (prev && prev[w]) k[w] = Object.assign({}, prev[w], k[w]); });
    });
  });

  // 카테고리별 기본 추천 애니메이션
  const CATEGORY_DEFAULT = { guard: 'armbar', pass: 'kneeslice', sub: 'armbar', sweep: 'scissor',
    takedown: 'doubleleg', escape: 'shrimp', control: 'kneeslice', drill: 'shrimp' };

  // ---------- 수학 ----------
  const V = a => new THREE.Vector3(a[0], a[1], a[2]);
  const lerpArr = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const smooth = t => t * t * (3 - 2 * t);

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

  // ---------- 마네킹 ----------
  let Y = null;
  class Fighter {
    constructor(scene, giColor, beltColor) {
      Y = Y || new THREE.Vector3(0, 1, 0);
      this.group = new THREE.Group();
      scene.add(this.group);
      const gi = new THREE.MeshStandardMaterial({ color: giColor, roughness: 0.75 });
      const skin = new THREE.MeshStandardMaterial({ color: 0xe0b48f, roughness: 0.6 });
      const belt = new THREE.MeshStandardMaterial({ color: beltColor, roughness: 0.6 });
      const cyl = r => new THREE.CylinderGeometry(r, r, 1, 14);
      const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; this.group.add(m); return m; };
      this.bones = [
        ['p', 'neck', mk(cyl(0.13), gi)],
        ['shL', 'shR', mk(cyl(0.075), gi)],
        ['hipL', 'hipR', mk(cyl(0.1), gi)],
        ['shL', 'elbL', mk(cyl(0.058), gi)], ['elbL', 'handL', mk(cyl(0.048), gi)],
        ['shR', 'elbR', mk(cyl(0.058), gi)], ['elbR', 'handR', mk(cyl(0.048), gi)],
        ['hipL', 'kneeL', mk(cyl(0.08), gi)], ['kneeL', 'footL', mk(cyl(0.062), gi)],
        ['hipR', 'kneeR', mk(cyl(0.08), gi)], ['kneeR', 'footR', mk(cyl(0.062), gi)],
        ['neck', 'head', mk(cyl(0.05), skin)],
      ];
      const sph = r => new THREE.SphereGeometry(r, 16, 12);
      this.joints = [
        ['head', mk(sph(0.11), skin)],
        ['p', mk(sph(0.13), gi)], ['neck', mk(sph(0.13), gi)],
        ['shL', mk(sph(0.075), gi)], ['shR', mk(sph(0.075), gi)],
        ['elbL', mk(sph(0.058), gi)], ['elbR', mk(sph(0.058), gi)],
        ['handL', mk(sph(0.055), skin)], ['handR', mk(sph(0.055), skin)],
        ['hipL', mk(sph(0.1), gi)], ['hipR', mk(sph(0.1), gi)],
        ['kneeL', mk(sph(0.08), gi)], ['kneeR', mk(sph(0.08), gi)],
        ['footL', mk(sph(0.065), skin)], ['footR', mk(sph(0.065), skin)],
      ];
      this.belt = mk(new THREE.CylinderGeometry(0.142, 0.142, 0.06, 18), belt);
    }
    set visible(v) { this.group.visible = v; }
    update(pose) {
      const j = solve(pose);
      const tmp = new THREE.Vector3();
      this.bones.forEach(([a, b, m]) => {
        tmp.subVectors(j[b], j[a]);
        const len = tmp.length() || 0.001;
        m.position.addVectors(j[a], j[b]).multiplyScalar(0.5);
        m.scale.set(1, len, 1);
        m.quaternion.setFromUnitVectors(Y, tmp.divideScalar(len));
      });
      this.joints.forEach(([k, m]) => m.position.copy(j[k]));
      this.belt.position.copy(j.p).addScaledVector(j.up, 0.1);
      this.belt.quaternion.setFromUnitVectors(Y, j.up);
    }
  }

  // ---------- 뷰어 ----------
  class Viewer {
    constructor(container, opts = {}) {
      this.container = container;
      this.speed = 1; this.time = 0; this.playing = true;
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
      this.camera.position.set(2.1, 1.7, 2.3);
      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.target.set(0, 0.35, 0);
      this.controls.enableDamping = true;
      this.controls.maxPolarAngle = Math.PI * 0.49;
      this.controls.minDistance = 1.2; this.controls.maxDistance = 6;
      this.controls.update();

      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 0.75));
      const sun = new THREE.DirectionalLight(0xffffff, 0.8);
      sun.position.set(2, 4, 2); sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
      this.scene.add(sun);

      const mat = new THREE.Mesh(new THREE.PlaneGeometry(4, 4),
        new THREE.MeshStandardMaterial({ color: 0x2c5a8a, roughness: 0.95 }));
      mat.rotation.x = -Math.PI / 2; mat.receiveShadow = true;
      this.scene.add(mat);
      const grid = new THREE.GridHelper(4, 4, 0x6f9bc8, 0x6f9bc8);
      grid.position.y = 0.002; grid.material.opacity = 0.35; grid.material.transparent = true;
      this.scene.add(grid);

      this.A = new Fighter(this.scene, 0x3b6fd8, opts.beltColor || 0xf1f1f1);
      this.B = new Fighter(this.scene, 0xeeeeee, 0x222222);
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
      this.keys = this.preset.keys;
      this.duration = this.keys[this.keys.length - 1].t + 1.2; // 마지막 포즈 잠깐 유지
      this.B.visible = !this.preset.solo;
      this.camera.position.set(...(this.preset.cam || [2.1, 1.7, 2.3]));
      this.controls.target.set(...(this.preset.target || [0, 0.35, 0]));
      this.controls.update();
      this.time = 0; this._cap = -1;
    }
    seek(fraction) { this.time = fraction * this.duration; }

    render() {
      const keys = this.keys;
      let k = 0;
      while (k < keys.length - 1 && keys[k + 1].t <= this.time) k++;
      const a = keys[k], b = keys[Math.min(k + 1, keys.length - 1)];
      const u = b === a ? 0 : smooth(Math.min(1, (this.time - a.t) / (b.t - a.t)));
      this.A.update(lerpPose(a.A, b.A, u));
      if (!this.preset.solo) this.B.update(lerpPose(a.B, b.B, u));
      if (k !== this._cap) { this._cap = k; this.onCaption(a.cap, k, keys.length); }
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

  const available = () => typeof THREE !== 'undefined' && THREE.OrbitControls;
  const presetList = () => Object.entries(PRESETS).map(([id, p]) => ({ id, name: p.name }));

  return { Viewer, PRESETS, CATEGORY_DEFAULT, presetList, available, solve, lerpPose };
})();
