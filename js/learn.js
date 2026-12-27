// 따라 하기 (처음 한 번): 머리 짚기 → 영어 듣고 짚기 → (일반 모드) 그림과 소리가 다르면 참기.  틀은 js/coach.js
//  짚기 판정은 진짜 놀이의 것을 그대로 쓰고, 시간 제한만 없앰
import { Coach, at } from './coach.js';
import { PARTS } from './parts.js';

export const KEY = 'kk.learned';
const SAY_AT = 2.6, SAY_AGAIN = 7; // 영어를 말해 주는 때 (초). 따라 하기 말이 끝난 다음
const RESIST = 3.5;                // 이만큼(초) 참으면 성공

export function startLearn(G, opts) {
  const touch = !G.camera, own = G.players[0].color.main;
  let say = 0, calm = 0;
  G.stageIdx = 0; G.cmdIdx = 0; G.window = Infinity; G.state = 'play'; G.lesson = true;
  const order = (part, pic = part) => () => {
    G.cmd = { say: part, pic, fake: pic !== part }; G.phase = 'say'; G.phaseT = 0; G.endT = -1; G.hitOrder = 0; say = SAY_AT; calm = 0;
    for (const p of G.players) { p.res = null; p.holdT = 0; }
  };
  const speakAt = (dt, t) => { if (t > say) { say += SAY_AGAIN; G.sound.chirp(); G._say(PARTS[G.cmd.say].say, 0.25); } };
  const hitAll = () => G.players.every((p) => p.res === 'hit'), help = () => { for (const p of G.players) if (!p.res) p.res = 'hit'; };
  const finger = touch ? () => {
    const part = G.cmd.pic, i = Math.max(0, G.players.findIndex((p) => p.res !== 'hit')), f = G.figures()[i], [x, y] = SPOT[part];
    return { x: (f.x + x * f.h / 10) / G.W, y: (f.y + y * f.h / 10) / G.H };
  } : null;
  const touchHead = (q) => { const k = at(q, 0.2, 0, 0.6, 1, 1.4, 1, 1.8, 0); return { shirt: own, L: [-58 + 34 * k, 74 - 164 * k], R: [58 - 34 * k, 74 - 164 * k], face: k > 0.8 ? 'open' : 'smile' }; };
  const touchTummy = (q) => { const k = at(q, 0.2, 0, 0.6, 1, 1.4, 1, 1.8, 0); return { shirt: own, L: [-58 + 40 * k, 74 - 26 * k], R: [58 - 40 * k, 74 - 26 * k], face: k > 0.8 ? 'open' : 'smile' }; };
  const steps = [
    { id: touch ? 'head-touch' : 'head', say: touch ? '머리를 콕 눌러요!' : '손으로 머리를 콕 짚어요!', enter: order('head'), kid: touchHead, finger, done: hitAll, help },
    { id: 'listen', say: '영어를 듣고 그곳을 짚어요!', enter: order('tummy'), tick: speakAt, kid: touchTummy, finger: touch ? () => (G.coach.t > 5 ? finger() : null) : null, done: hitAll, help },
  ];
  // 어린이 모드에는 가짜 명령이 없음
  if (G.mode.fake) steps.push({ id: 'resist', say: '그림과 소리가 다르면 꾹 참아요!', enter: order('tummy', 'head'), loop: 2.4,
    tick(dt, t) {
      speakAt(dt, t);
      if (G.players.some((p) => p.res)) { calm = -1.6; if (t > 1) for (const p of G.players) if (p.res && !p.popT) { p.res = null; p.holdT = 0; } } else if (t > SAY_AT) calm += dt;
    },
    kid: (q) => ({ shirt: own, L: [-58, 74], R: [58, 74], tilt: Math.sin(q * 5.2) * 0.12, face: 'shut' }), done: () => calm > RESIST });
  const coach = G.coach = new Coach({ ...opts, key: KEY, input: touch ? 'touch' : 'camera', low: G.W >= 1000, here: () => touch || G.players.some((p) => G.tracker.visible(p.slot, 1200)), steps: steps.map((s) => ({ side: 'R', ...s, kid: touch ? null : s.kid })) });
  const end = opts.onDone; coach.onDone = () => { G.lesson = false; end(); };
  return coach;
}
// 그림 친구 몸에서 손가락이 가리킬 곳 (키 = 10)
const SPOT = { head: [0, 0.9], tummy: [0, 5.6] };
