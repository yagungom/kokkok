// 몸 이름(영어 단어) · 단계별 단어 · 그림 친구(코드 그림) · 카메라로 '짚었나' 판정
//  단어는 6살 눈높이: 몸의 큰 곳(머리·어깨·배) → 무릎·손 들기 → 얼굴(코·귀·눈·입)
import { RULES } from './config.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// say: 명령 (영어로 읽어 줌) · en: 단어 · ko: 뜻 · emoji: 작은 그림
//  touch: false 는 '짚기'가 아닌 동작 (손 들기·손뼉) → 📱 폰 모드에서는 안 나옴
export const PARTS = Object.freeze({
  head: { en: 'head', ko: '머리', say: 'Touch your head!', emoji: '🙆' },
  shoulders: { en: 'shoulders', ko: '어깨', say: 'Touch your shoulders!', emoji: '💪' },
  tummy: { en: 'tummy', ko: '배', say: 'Touch your tummy!', emoji: '🫃' },
  knees: { en: 'knees', ko: '무릎', say: 'Touch your knees!', emoji: '🦵' },
  handsup: { en: 'hands up', ko: '손 들어', say: 'Hands up!', emoji: '🙌', touch: false },
  nose: { en: 'nose', ko: '코', say: 'Touch your nose!', emoji: '👃' },
  ears: { en: 'ears', ko: '귀', say: 'Touch your ears!', emoji: '👂' },
  eyes: { en: 'eyes', ko: '눈', say: 'Touch your eyes!', emoji: '👀' },
  mouth: { en: 'mouth', ko: '입', say: 'Touch your mouth!', emoji: '👄' },
  clap: { en: 'clap', ko: '손뼉', say: 'Clap your hands!', emoji: '👏', touch: false },
});

// 단계: 새 단어(new)가 하나씩 늘어나고, 앞 단계 단어도 계속 나옴
export const STAGES = Object.freeze([
  { title: '몸의 큰 곳', add: ['head', 'shoulders', 'tummy'] },
  { title: '무릎과 손 들기', add: ['knees', 'handsup'] },
  { title: '코와 귀', add: ['nose', 'ears'] },
  { title: '눈과 입, 손뼉', add: ['eyes', 'mouth', 'clap'] },
  { title: '모두 다! 빨라져요', add: [] },
]);
export function poolOf(stageIdx, touchOnly = false) {
  const out = [];
  for (let i = 0; i <= stageIdx && i < STAGES.length; i++) out.push(...STAGES[i].add);
  return touchOnly ? out.filter((k) => PARTS[k].touch !== false) : out;
}
export function newWords(stageIdx, touchOnly = false) {
  const a = STAGES[stageIdx]?.add || [];
  return touchOnly ? a.filter((k) => PARTS[k].touch !== false) : a;
}

// 한 단계 명령 목록 만들기: 새 단어를 먼저 많이, 같은 단어 연속 금지, 가짜 명령 섞기
//  가짜 = 소리(say)와 그림(pic)이 다름 → 참아야 함. 첫 두 명령은 언제나 진짜
export function planStage(stageIdx, { fake = true, touchOnly = false } = {}) {
  const pool = poolOf(stageIdx, touchOnly), fresh = newWords(stageIdx, touchOnly);
  const n = RULES.PER_STAGE, fakeRate = fake ? RULES.FAKE[stageIdx] || 0 : 0;
  const list = [];
  let last = null;
  for (let i = 0; i < n; i++) {
    let cand = pool.filter((k) => k !== last);
    // 새 단어 우선: 앞쪽 절반은 새 단어가 나올 확률을 높임
    if (fresh.length && i < n / 2 && Math.random() < 0.6) cand = fresh.filter((k) => k !== last).length ? fresh.filter((k) => k !== last) : cand;
    const say = cand[Math.floor(Math.random() * cand.length)];
    let pic = say, isFake = false;
    if (i >= 2 && Math.random() < fakeRate && pool.length > 1) {
      const others = pool.filter((k) => k !== say);
      pic = others[Math.floor(Math.random() * others.length)]; isFake = true;
    }
    list.push({ say, pic, fake: isFake });
    last = say;
  }
  // 가짜 명령이 연속 두 번이면 뒤엣것을 진짜로
  for (let i = 1; i < list.length; i++) if (list[i].fake && list[i - 1].fake) { list[i].pic = list[i].say; list[i].fake = false; }
  return list;
}

// ───────── 그림 친구 (코드 그림) ─────────
//  키 h 를 10칸(u)으로 나눈 좌표. (0, 0) = 머리 꼭대기 가운데, 아래로 +
const FIG = {
  headC: [0, 1.75], headR: 1.32,
  eyes: [[-0.5, 1.62], [0.5, 1.62]], nose: [0, 2.05], mouth: [0, 2.55], ears: [[-1.36, 1.8], [1.36, 1.8]],
  headTop: [0, 0.75],
  shoulders: [[-1.12, 3.5], [1.12, 3.5]], tummy: [0, 5.05], knees: [[-0.62, 7.75], [0.62, 7.75]],
  hips: [[-0.6, 6.25], [0.6, 6.25]], feet: [[-0.72, 9.55], [0.72, 9.55]],
};
// 📱 폰 모드: 손가락으로 톡 칠 자리 (u 단위 반지름)
const HIT = {
  head: [{ p: [0, 0.8], r: 0.85 }],
  eyes: FIG.eyes.map((p) => ({ p, r: 0.38 })),
  nose: [{ p: FIG.nose, r: 0.33 }],
  mouth: [{ p: FIG.mouth, r: 0.36 }],
  ears: FIG.ears.map((p) => ({ p, r: 0.45 })),
  shoulders: FIG.shoulders.map((p) => ({ p, r: 0.62 })),
  tummy: [{ p: FIG.tummy, r: 0.95 }],
  knees: FIG.knees.map((p) => ({ p, r: 0.6 })),
};
// 그림 위 반짝이는 자리 (그림이 가리키는 곳)
function glowSpots(part) {
  if (part === 'handsup') return [[-1.55, 0.6], [1.55, 0.6]];
  if (part === 'clap') return [[0, 4.25]];
  if (part === 'head') return [FIG.headTop];
  const v = FIG[part];
  return Array.isArray(v[0]) ? v : [v];
}

// 손가락 위치(x, y) → 그림의 어느 곳? (figure: {x, y(머리 꼭대기), h})
export function figureHit(fig, x, y, kid = false) {
  const u = fig.h / 10, lx = (x - fig.x) / u, ly = (y - fig.y) / u;
  let best = null, bd = 1e9;
  for (const [k, spots] of Object.entries(HIT)) {
    for (const s of spots) {
      const d = Math.hypot(lx - s.p[0], ly - s.p[1]) / (s.r * (kid ? 1.25 : 1));
      if (d < 1 && d < bd) { bd = d; best = k; }
    }
  }
  return best;
}

// 그림 친구 그리기. o: { pose: 'stand'|'handsup'|'clap', glow: 부위, glowColor, shirt, t(애니메이션 시간), wave }
export function drawKid(c, x, y, h, o = {}) {
  const u = h / 10, P = (p) => [x + p[0] * u, y + p[1] * u];
  const INK = '#2b2140', skin = '#ffd9b8', shirt = o.shirt || '#4d96ff', pants = '#5a4d72', hair = '#5b3a29';
  const pose = o.pose || 'stand';
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  // 다리
  const limb = (pts, w, col) => {
    c.strokeStyle = INK; c.lineWidth = w + u * 0.22; c.beginPath(); c.moveTo(...P(pts[0])); for (const q of pts.slice(1)) c.lineTo(...P(q)); c.stroke();
    c.strokeStyle = col; c.lineWidth = w; c.stroke();
  };
  for (const s of [-1, 1]) limb([[s * 0.6, 6.0], [s * 0.64, 7.75], [s * 0.7, 9.35]], u * 0.75, pants);
  for (const s of [-1, 1]) { c.fillStyle = INK; c.beginPath(); c.ellipse(...P([s * 0.86, 9.55]), u * 0.55, u * 0.3, 0, 0, 7); c.fill(); }
  // 무릎 동그라미 (무릎이 어딘지 보이게)
  for (const s of [-1, 1]) { c.fillStyle = '#7a6b8f'; c.beginPath(); c.arc(...P([s * 0.64, 7.75]), u * 0.28, 0, 7); c.fill(); }
  // 팔
  const wave = o.wave ? Math.sin((o.t || 0) * 6) * 0.25 : 0;
  const arms = pose === 'handsup'
    ? [[[-1.1, 3.55], [-1.65, 2.2], [-1.55, 0.75]], [[1.1, 3.55], [1.65, 2.2], [1.55, 0.75 + wave]]]
    : pose === 'clap'
      ? [[[-1.1, 3.55], [-1.55, 4.6], [-0.18, 4.25]], [[1.1, 3.55], [1.55, 4.6], [0.18, 4.25]]]
      : [[[-1.1, 3.55], [-1.7, 4.8], [-1.85, 6.0]], [[1.1, 3.55], [1.7, 4.8], [1.85, 6.0 - wave]]];
  for (const a of arms) { limb(a, u * 0.62, shirt); }
  for (const a of arms) { c.fillStyle = skin; c.strokeStyle = INK; c.lineWidth = u * 0.12; c.beginPath(); c.arc(...P(a[2]), u * 0.38, 0, 7); c.fill(); c.stroke(); }
  // 몸통
  c.fillStyle = shirt; c.strokeStyle = INK; c.lineWidth = u * 0.14;
  c.beginPath(); c.roundRect(x - 1.35 * u, y + 3.05 * u, 2.7 * u, 3.3 * u, [u * 1.1, u * 1.1, u * 0.6, u * 0.6]); c.fill(); c.stroke();
  // 배꼽 무늬 (배가 어딘지)
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(...P(FIG.tummy), u * 0.75, u * 0.62, 0, 0, 7); c.fill();
  c.fillStyle = INK; c.beginPath(); c.arc(...P([0, 5.15]), u * 0.08, 0, 7); c.fill();
  // 머리
  c.fillStyle = skin; c.strokeStyle = INK; c.lineWidth = u * 0.14;
  for (const e of FIG.ears) { c.beginPath(); c.ellipse(...P(e), u * 0.3, u * 0.42, 0, 0, 7); c.fill(); c.stroke(); }
  c.beginPath(); c.arc(...P(FIG.headC), FIG.headR * u, 0, 7); c.fill(); c.stroke();
  // 머리카락 (위쪽 반)
  c.fillStyle = hair; c.beginPath();
  c.arc(...P(FIG.headC), FIG.headR * u, Math.PI * 1.08, Math.PI * 1.92); c.quadraticCurveTo(x + 0.4 * u, y + 1.35 * u, x - 1.25 * u, y + 1.4 * u); c.closePath(); c.fill();
  c.beginPath(); c.arc(...P([0.25, 0.42]), u * 0.28, 0, 7); c.fill(); // 삐친 머리
  // 눈·코·입
  c.fillStyle = INK;
  for (const e of FIG.eyes) { c.beginPath(); c.ellipse(...P(e), u * 0.14, u * 0.2, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + e[0] * u + u * 0.05, y + e[1] * u - u * 0.07, u * 0.05, 0, 7); c.fill(); c.fillStyle = INK; }
  c.fillStyle = '#f2a983'; c.beginPath(); c.ellipse(...P(FIG.nose), u * 0.16, u * 0.12, 0, 0, 7); c.fill();
  c.strokeStyle = '#c0392b'; c.lineWidth = u * 0.12; c.beginPath(); c.arc(x, y + 2.42 * u, u * 0.32, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
  c.fillStyle = 'rgba(255,120,120,0.35)'; for (const s of [-1, 1]) { c.beginPath(); c.arc(...P([s * 0.85, 2.15]), u * 0.2, 0, 7); c.fill(); }
  // 반짝이는 자리
  if (o.glow) {
    const k = 0.5 + Math.sin((o.t || 0) * 7) * 0.5;
    for (const s of glowSpots(o.glow)) {
      const [gx, gy] = P(s), r = u * (['nose', 'mouth', 'eyes'].includes(o.glow) ? 0.42 : 0.68) * (1 + k * 0.15);
      c.save();
      c.fillStyle = 'rgba(255,217,61,0.35)'; c.beginPath(); c.arc(gx, gy, r * 1.25, 0, 7); c.fill();
      c.strokeStyle = o.glowColor || '#ffd93d'; c.lineWidth = u * 0.2; c.beginPath(); c.arc(gx, gy, r, 0, 7); c.stroke();
      c.strokeStyle = INK; c.lineWidth = u * 0.06; c.beginPath(); c.arc(gx, gy, r + u * 0.13, 0, 7); c.stroke();
      c.restore();
    }
  }
  c.restore();
}

// ───────── 앵무새 선생님 '콕콕이' (코드 그림, 직접 만든 캐릭터) ─────────
export function drawParrot(c, x, y, s, { talk = 0, t = 0, mood = 'normal' } = {}) {
  const INK = '#2b2140';
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.lineJoin = 'round'; c.lineCap = 'round';
  const bob = Math.sin(t * 3) * 2;
  c.translate(0, bob);
  c.lineWidth = 5; c.strokeStyle = INK;
  // 꼬리
  c.fillStyle = '#4d96ff'; c.beginPath(); c.moveTo(-8, 30); c.lineTo(-22, 70); c.lineTo(4, 62); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#ffd93d'; c.beginPath(); c.moveTo(4, 30); c.lineTo(10, 72); c.lineTo(22, 58); c.closePath(); c.fill(); c.stroke();
  // 몸
  c.fillStyle = '#3ecfb2'; c.beginPath(); c.ellipse(0, 10, 32, 38, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#c9f4ea'; c.beginPath(); c.ellipse(4, 20, 18, 24, 0, 0, 7); c.fill();
  // 날개 (말할 때 파닥)
  const wing = mood === 'happy' ? Math.sin(t * 18) * 0.5 : talk ? Math.sin(t * 10) * 0.25 : 0;
  c.save(); c.translate(-24, 4); c.rotate(-0.3 - wing);
  c.fillStyle = '#2fa58c'; c.beginPath(); c.ellipse(0, 14, 12, 24, 0.2, 0, 7); c.fill(); c.stroke(); c.restore();
  // 머리
  c.fillStyle = '#3ecfb2'; c.beginPath(); c.arc(4, -32, 26, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#ff6b6b'; c.beginPath(); c.moveTo(-6, -54); c.quadraticCurveTo(-2, -76, 10, -70); c.quadraticCurveTo(6, -62, 8, -56); c.closePath(); c.fill(); c.stroke(); // 볏
  // 눈
  c.fillStyle = '#fff'; c.beginPath(); c.arc(12, -36, 9, 0, 7); c.fill(); c.stroke();
  c.fillStyle = INK; c.beginPath();
  if (mood === 'happy') { c.lineWidth = 4; c.arc(12, -34, 5, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } else { c.arc(14, -36, 4, 0, 7); c.fill(); }
  // 부리 (말할 때 벌어짐)
  const open = clamp(talk, 0, 1) * (0.5 + Math.abs(Math.sin(t * 16)) * 0.5) * 8;
  c.lineWidth = 4;
  c.fillStyle = '#ffb000'; c.beginPath(); c.moveTo(24, -32); c.quadraticCurveTo(42, -30, 36, -16 - open * 0.2); c.lineTo(24, -24); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(24, -22); c.quadraticCurveTo(34, -18 + open, 30, -12 + open); c.lineTo(22, -16); c.closePath(); c.fill(); c.stroke();
  // 볼
  c.fillStyle = 'rgba(255,120,120,0.45)'; c.beginPath(); c.arc(2, -24, 6, 0, 7); c.fill();
  // 발
  c.strokeStyle = '#ffb000'; c.lineWidth = 5; for (const fx of [-10, 10]) { c.beginPath(); c.moveTo(fx, 46); c.lineTo(fx - 5, 56); c.moveTo(fx, 46); c.lineTo(fx + 5, 56); c.stroke(); }
  c.restore();
}

// ───────── 📺 카메라: 몸 위 짚을 자리 (화면 좌표) ─────────
//  body: players.js bodyFrom 결과 (x[], y[], v[] 관절 33개 + b(어깨 폭) + hands)
//  돌려주는 값: 자리 목록 [{x, y, r}] (그림 표시용 + 판정용)
export function bodySpots(body, part, reach = 1) {
  const { x, y, v, b } = body, R = (k) => b * k * reach;
  const vis = (i) => v[i] > 0.3;
  const eyeY = (y[2] + y[5]) / 2, faceX = vis(0) ? x[0] : body.scx;
  const scx = body.scx, scy = body.scy;
  const hipOk = vis(23) && vis(24);
  const hcx = hipOk ? (x[23] + x[24]) / 2 : scx, hcy = hipOk ? (y[23] + y[24]) / 2 : scy + b * 1.5;
  switch (part) {
    case 'head': return [{ x: faceX, y: eyeY - b * 0.48, r: R(0.42) }];
    case 'nose': return [{ x: x[0], y: y[0], r: R(0.2) }];
    case 'mouth': return [{ x: (x[9] + x[10]) / 2, y: (y[9] + y[10]) / 2 + b * 0.03, r: R(0.2) }];
    case 'eyes': return [{ x: x[2], y: y[2], r: R(0.19) }, { x: x[5], y: y[5], r: R(0.19) }];
    case 'ears': return [{ x: x[7], y: y[7], r: R(0.26) }, { x: x[8], y: y[8], r: R(0.26) }];
    case 'shoulders': return [{ x: x[11], y: y[11], r: R(0.34) }, { x: x[12], y: y[12], r: R(0.34) }];
    case 'tummy': return [{ x: scx + (hcx - scx) * 0.62, y: scy + (hcy - scy) * 0.62, r: R(0.42) }];
    case 'knees': {
      const out = [];
      for (const [k, h] of [[25, 23], [26, 24]]) {
        if (vis(k)) out.push({ x: x[k], y: y[k], r: R(0.42) });
        else out.push({ x: hipOk ? x[h] : scx, y: hcy + b * 1.15, r: R(0.5) }); // 무릎이 안 보이면 엉덩이 아래로 어림
      }
      return out;
    }
    case 'handsup': return [{ x: scx - b * 0.8, y: eyeY - b * 1.2, r: R(0.4) }, { x: scx + b * 0.8, y: eyeY - b * 1.2, r: R(0.4) }];
    case 'clap': return [{ x: scx, y: scy + b * 0.7, r: R(0.4) }];
    default: return [];
  }
}

const FACE = ['nose', 'mouth', 'eyes', 'ears'];
// 이 사람이 지금 그 부위를 짚고 있나?
export function bodyTouching(body, part, reach = 1) {
  const hands = body.hands;
  if (!hands.length) return false;
  const { y, b } = body;
  const eyeY = (y[2] + y[5]) / 2;
  if (part === 'handsup') {
    // 보이는 손이 모두 눈보다 한참 위 (한 손만 보여도 됨)
    return hands.every((h) => h.y < eyeY - b * 0.55);
  }
  if (part === 'clap') {
    if (hands.length < 2) return false;
    const d = Math.hypot(hands[0].x - hands[1].x, hands[0].y - hands[1].y);
    const my = (hands[0].y + hands[1].y) / 2;
    return d < b * 0.5 * reach && my > eyeY && my < body.scy + b * 2.2;
  }
  const spots = bodySpots(body, part, reach);
  for (const h of hands) {
    for (const s of spots) {
      const d = Math.hypot(h.x - s.x, h.y - s.y);
      if (d > s.r) continue;
      if (part === 'head') { return true; }
      if (FACE.includes(part)) {
        // 얼굴은 부위가 붙어 있어서: 다른 얼굴 부위보다 이 부위가 더 가까울 때만
        let mine = d / s.r, other = 1e9;
        for (const f of FACE) {
          if (f === part) continue;
          for (const o of bodySpots(body, f, reach)) other = Math.min(other, Math.hypot(h.x - o.x, h.y - o.y) / o.r);
        }
        if (mine <= other) return true;
        continue;
      }
      return true;
    }
  }
  return false;
}
