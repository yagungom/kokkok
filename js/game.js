// 콕콕! 영어 몸짚기 — 게임 엔진 (진행·판정·그리기)
//  흐름: 대기실 → 3·2·1 → [새 단어 소개 → 명령 8개 → 단계 끝] × 5단계 → 결과
//  명령: 앵무새 콕콕이가 "Touch your head!" 하고 말하고, 그림 카드에 몸의 한 곳이 반짝여요
//        소리와 그림이 같으면 → 그곳을 손으로 콕! (빨리 짚을수록 점수 조금 더)
//        소리와 그림이 다르면(가짜) → 꾹 참기! 참으면 별, 짚어도 감점은 없음 (앗, 속았다!)
//  틀려도 탈락·감점 없이 끝까지 다 해요. 랭킹은 팀 점수(사람마다 점수의 평균)
import { SCREEN, RULES, MODES, PLAYER_COLORS, PERSON_VIEW, MAX_PLAYERS } from './config.js';
import { PARTS, STAGES, planStage, newWords, drawKid, drawParrot, figureHit, bodySpots, bodyTouching } from './parts.js';
import { Tracker } from './players.js';
import { speech } from './speech.js';
import { ART, loadArt, drawParrotArt } from './art.js';
import { Juice } from './juice.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const INK = '#2b2140';
const FONT = 'Pretendard, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
const font = (px, w = 900) => `${w} ${px}px ${FONT}`;
const INTRO_FIRST = 1.4, INTRO_EACH = 2.3, CLEAR_SEC = 3.4;
// 그림 카드에서 부위마다 얼마나 확대할지 (그림 키, 카드 안에서 보이는 중심 y(u 단위))
const ZOOM = {
  head: [2.1, 1.6], nose: [2.4, 1.9], mouth: [2.4, 2.1], eyes: [2.4, 1.8], ears: [2.1, 1.9],
  shoulders: [1.3, 3.6], tummy: [1.3, 4.6], knees: [0.95, 6.6], handsup: [0.82, 4.6], clap: [0.92, 4.8],
};

export class Engine {
  constructor(canvas, sound) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.sound = sound;
    this.W = SCREEN.W; this.H = SCREEN.H;
    this.input = null;            // 카메라 (CameraVision)
    this.touchPlay = null;        // 📱 'solo' | 'duo'
    this.modeKey = 'normal'; this.mode = MODES.normal;
    this.lag = 0.4;
    this.state = 'idle'; this.paused = false; this.hold = false;
    this.handlers = {};
    this.tracker = new Tracker(); this.lastSeq = -1; this.lobbyBodies = [];
    this.players = []; this.fx = []; this.balloons = [];
    this.stageIdx = 0; this.cmdIdx = 0; this.plan = []; this.cmd = null;
    this.debug = false; this.t = 0; this.shake = 0; this.talk = 0; this.sayToken = 0;
    this.bgCache = null;
    this.juice = new Juice({ ink: INK, font }); // 잡기·성공 순간 손맛 (js/juice.js)
    loadArt(() => { this.bgCache = null; });
    this._bindTouch();
    this._last = performance.now();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  on(e, fn) { (this.handlers[e] ||= []).push(fn); }
  emit(e, ...a) { (this.handlers[e] || []).forEach((fn) => { try { fn(...a); } catch (err) { console.warn(err); } }); }

  resize(W, H) {
    W = Math.round(W); H = Math.round(H);
    if (W === this.W && H === this.H && this.cv.width === W) return;
    this.W = W; this.H = H; this.cv.width = W; this.cv.height = H; this.bgCache = null;
  }
  setMode(k) { this.modeKey = MODES[k] ? k : 'normal'; this.mode = MODES[this.modeKey]; }
  setLag(sec) { this.lag = sec; }
  setInput(v) { this.input = v; this.touchPlay = null; }
  setTouch(kind) { this.input = null; this.touchPlay = kind; }
  get camera() { return !!this.input; }
  get active() { return ['countdown', 'intro', 'play', 'clear'].includes(this.state); }
  get humans() { return this.players.length; }

  // 카메라 속 사람을 그리는 자리 (위쪽은 말풍선 자리라 조금 줄여서 아래에 붙임)
  get view() {
    const s = PERSON_VIEW.scale, w = this.W * s, h = this.H * s;
    return { ox: (this.W - w) / 2, oy: this.H - h, w, h };
  }
  // 화면 배치: 위쪽 띠(앵무새·말풍선·그림 카드·점수) + 아래(사람 또는 그림 친구)
  get L() {
    const W = this.W, H = this.H, narrow = W < 1000;
    const cardW = narrow ? 230 : 250, cardH = 180;
    // 좁은(세로) 화면: 오른쪽 위 버튼을 피해 앵무새·말풍선을 한 줄 내리고, 그림 카드는 그 아래 가운데
    const card = narrow ? { x: W / 2 - cardW / 2, y: 250, w: cardW, h: cardH } : { x: W / 2 - cardW / 2, y: 12, w: cardW, h: cardH };
    const parrot = narrow ? { x: 62, y: 186, s: 96 } : { x: 72, y: 104, s: 112 };
    const bubble = narrow ? { x: 128, y: 124, w: W - 148, h: 112 } : { x: 160, y: 34, w: card.x - 190, h: 120 };
    const hudY = narrow ? card.y + cardH + 46 : 96;
    const top = narrow ? card.y + cardH + 110 : 240;
    return { narrow, card, parrot, bubble, hudY, top };
  }
  // 📱 그림 친구 자리
  figures() {
    const L = this.L, W = this.W, H = this.H;
    const n = this.touchPlay === 'duo' ? 2 : 1;
    const availH = H - L.top - 16;
    const h = Math.min(availH, (W / n) * 0.92 / 0.46);
    return Array.from({ length: n }, (_, i) => ({ x: W * (i + 0.5) / n, y: L.top + (availH - h) * 0.4 + 10, h }));
  }

  // ───────── 흐름 ─────────
  pause() { if (this.active && !this.lesson) { this.paused = true; speech.stop(); } }
  resume() { this.paused = false; this._last = performance.now(); }
  stop() { this.state = 'idle'; this.paused = false; this.hold = false; this.balloons = []; speech.stop(); this.sayToken++; this.talk = 0; }

  // 시작 화면 뒤: 그림 친구가 이곳저곳 반짝이며 놀기 (소리 없음)
  startDemo() {
    this.stop();
    this.state = 'demo'; this.demoT = 0; this.demoPart = 'head'; this.players = [];
  }

  enterLobby() {
    this.stop();
    this.state = 'lobby'; this.fx = []; this.players = []; this.bgCache = null;
    if (this.touchPlay) this._buildTouchPlayers();
    this.balloons = this.camera ? [this._balloon(this.W / 2, 330, '시작!', 'start', '#ff6b6b')] : [];
  }

  // 처음이면 경기 대신 따라 하기부터 (js/learn.js). 다 하면 start(true) 로 진짜 경기 시작
  start(learned = false) {
    if (learned) this.players = this.players.map((p) => this._player(p.kind, p.i, p.name));
    else if (this.camera) {
      const bodies = this.lobbyBodies.length ? this.lobbyBodies : this.tracker.preview(this.input.persons || [], this.view, MAX_PLAYERS);
      if (!bodies.length) { this.emit('need-people'); return false; }
      this.tracker.lock(bodies);
      this.players = bodies.map((b, i) => this._player('cam', i, PLAYER_COLORS[i].name));
    } else this._buildTouchPlayers();
    this.stageIdx = 0; this.stageScores = [];
    this.balloons = []; this.fx = []; this.cmd = null;
    if (!learned && this.wantLearn?.()) { this.paused = false; this.hold = false; this.emit('learn'); return true; }
    this.state = 'countdown'; this.cd = RULES.COUNTDOWN_SEC; this._lastCd = -1;
    this.paused = false; this.hold = false; this.absentMs = 0; this.backMs = 0;
    this.emit('countdown');
    return true;
  }

  _buildTouchPlayers() {
    const duo = this.touchPlay === 'duo';
    this.players = (duo ? [0, 1] : [0]).map((i) => this._player('touch', i, duo ? (i ? '2P' : '1P') : '나'));
  }
  _player(kind, i, name) {
    return { kind, i, slot: i, color: PLAYER_COLORS[i], name, score: 0, stage: 0, hits: 0, resisted: 0, fooled: 0, res: null, holdT: 0, pts: 0, popT: 0, wrongT: 0 };
  }
  _balloon(x, y, label, action, color) { return { x, y, r: 62, label, action, color, born: this.t, popped: 0 }; }

  _beginStage() {
    this.state = 'intro'; this.introT = 0; this.bgCache = null;
    this.words = newWords(this.stageIdx, !this.camera);
    this.introLen = this.words.length ? INTRO_FIRST + INTRO_EACH * this.words.length : 2.8;
    this._introSaid = -1;
    for (const p of this.players) p.stage = 0;
    this.plan = planStage(this.stageIdx, { fake: this.mode.fake, touchOnly: !this.camera });
    this.cmdIdx = -1; this.cmd = null;
    this.emit('stage', this.stageIdx);
  }

  _stageClear() {
    // 단계 점수 = 사람마다 점수의 평균 (반올림). 팀 점수 = 단계 점수의 합 → 랭킹 서버가 같은 방식으로 다시 더함
    const avg = Math.round(this.players.reduce((s, p) => s + p.stage, 0) / Math.max(1, this.players.length));
    this.stageScores.push(avg);
    this.state = 'clear'; this.clearT = 0; this.cmd = null;
    if (this.stageIdx + 1 >= STAGES.length) this.sound.allClear(); else this.sound.stageClear();
    this._confetti();
  }

  _gameOver() {
    this.state = 'over'; this.cmd = null; speech.stop();
    const team = this.stageScores.reduce((a, b) => a + b, 0);
    if (this.camera) this.balloons = [this._balloon(this.W / 2, 330, '한 번 더!', 'retry', '#ff6b6b')];
    this.emit('over', {
      team, stages: [...this.stageScores], mode: this.modeKey, input: this.camera ? 'camera' : 'touch',
      humans: this.players.length, ranked: this.stageScores.length === STAGES.length,
      players: this.players.map((p) => ({ name: p.name, score: p.score, hits: p.hits, resisted: p.resisted, color: p.color.main })),
    });
  }
  quit() { if (this.active) { this.stop(); } }

  // ───────── 명령 하나 ─────────
  _nextCommand() {
    this.cmdIdx++;
    if (this.cmdIdx >= this.plan.length) { this._stageClear(); return; }
    this.cmd = this.plan[this.cmdIdx];
    const base = RULES.SAY_SEC + RULES.WINDOW[this.stageIdx] * this.mode.window;
    this.window = base * (this.cmd.fake ? RULES.FAKE_WINDOW : 1) + (this.camera ? this.lag : 0);
    this.phase = 'say'; this.phaseT = 0; this.endT = -1; this.hitOrder = 0;
    for (const p of this.players) { p.res = null; p.holdT = 0; p.pts = 0; }
    this.sound.chirp();
    this._say(PARTS[this.cmd.say].say, 0.25);
  }
  _say(text, delay = 0, lang = 'en-US') {
    const token = ++this.sayToken;
    setTimeout(() => {
      if (token !== this.sayToken || this.paused) return;
      this.talk = 1;
      speech.say(text, { lang, rate: lang === 'en-US' ? this.mode.rate : 1 }).then(() => { if (token === this.sayToken) this.talk = 0; });
    }, delay * 1000);
  }
  _sayWord(k) {
    const token = ++this.sayToken, w = PARTS[k];
    this.talk = 1;
    speech.say(w.en, { rate: this.mode.rate * 0.9 }).then(() => {
      if (token !== this.sayToken) return;
      return speech.say(w.ko, { lang: 'ko-KR', rate: 1 });
    }).then(() => { if (token === this.sayToken) this.talk = 0; });
  }

  // 사람이 콕! 했을 때 (진짜 명령)
  _hit(p, x, y) {
    if (p.res) return;
    const early = RULES.SAY_SEC * 0.6, span = Math.max(0.5, this.window - early);
    const speed = clamp(1 - (this.phaseT - early) / span, 0, 1);
    p.pts = RULES.POINT + Math.round(RULES.BONUS * speed);
    p.res = 'hit'; p.hits++; p.score += p.pts; p.stage += p.pts; p.popT = 1;
    this.sound.hit(this.hitOrder++);
    this.sound.pow(0.55);
    this.juice.hit(x, y, { c: p.color.main, p: 0.7 });
    this.juice.word('콕!', x + this.juice.u * 19, y - this.juice.u * 13, { c: p.color.main, size: 10 }); // 얼굴을 가리지 않게 옆으로
    if (this.touchPlay) this.juice.buzz();
    this.fx.push({ kind: 'text', x, y: y + this.juice.u * 13, text: `+${p.pts}`, color: p.color.dark, size: 38, age: 0, life: 1.1 });
    if (!this.lesson) { const L = this.L; this.juice.fly(x, y, L.narrow ? this.W / 2 + 70 : this.W - 80, L.narrow ? L.hudY : L.hudY + 46, { c: '#ffd93d', n: 4 }); } // 팀 점수로
  }
  _fooled(p, x, y) {
    if (p.res) return;
    p.res = 'fooled'; p.fooled++; p.popT = 1;
    this.sound.fooled();
    this.fx.push({ kind: 'text', x, y: y - 40, text: '앗, 속았다!', color: '#e8505a', size: 34, age: 0, life: 1.3 });
  }
  _endCommand() {
    const cmd = this.cmd;
    let anyMiss = false;
    for (const p of this.players) {
      if (p.res) continue;
      if (cmd.fake) { p.res = 'resisted'; p.pts = RULES.POINT; p.resisted++; p.score += p.pts; p.stage += p.pts; p.popT = 1; }
      else { p.res = 'miss'; anyMiss = true; }
    }
    if (cmd.fake) { if (this.players.some((p) => p.res === 'resisted')) { this.sound.resisted(); this.juice.cheer(24); } }
    else if (anyMiss) this.sound.timeUp();
    this.phase = 'reveal'; this.phaseT = 0;
    // 정답 단어를 한 번 더 들려줌 (가짜일 때는 효과음만)
    if (!cmd.fake) this._say(PARTS[cmd.say].en, 0.15);
    else { this.sayToken++; this.talk = 0; }
  }

  // ───────── 매 프레임 ─────────
  _tick(now) {
    const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    this.t += dt;
    try { this.update(dt); this.draw(); } catch (e) { console.error(e); }
    requestAnimationFrame(this._tick);
  }

  update(dt) {
    const inp = this.input;
    if (inp) inp.updatePerson?.();
    if (inp && inp.poseSeq !== this.lastSeq) {
      this.lastSeq = inp.poseSeq;
      if (this.state === 'lobby' || this.state === 'over') this.lobbyBodies = this.tracker.preview(inp.persons || [], this.view, MAX_PLAYERS);
      else if (this.tracker.slots.length) this.tracker.update(inp.persons || [], this.view, this.W);
    }
    this._updateFx(dt);
    this._updateBalloons(dt);
    for (const p of this.players) { p.popT = Math.max(0, p.popT - dt * 2.5); p.wrongT = Math.max(0, p.wrongT - dt); }
    if (this.paused) return;

    if (this.state === 'demo') {
      this.demoT += dt;
      if (this.demoT > 1.6) { this.demoT = 0; const ks = Object.keys(PARTS); this.demoPart = ks[(ks.indexOf(this.demoPart) + 1) % ks.length]; }
      return;
    }
    if (this.lesson) { this.coach?.update(dt); if (!this.lesson) return; }
    if (!this.active) return;

    // 카메라: 아무도 안 보이면 잠깐 멈춤
    if (this.camera && !this.lesson && (this.state === 'play' || this.state === 'intro')) {
      const any = this.players.some((p) => this.tracker.visible(p.slot, 700));
      if (!any) { this.absentMs += dt * 1000; this.backMs = 0; if (this.absentMs > RULES.ABSENT_PAUSE_MS) this.hold = true; }
      else { this.absentMs = 0; if (this.hold) { this.backMs += dt * 1000; if (this.backMs > RULES.RETURN_MS) this.hold = false; } }
      if (this.hold) return;
    }

    if (this.state === 'countdown') {
      this.cd -= dt;
      const n = Math.ceil(this.cd);
      if (n !== this._lastCd && n > 0) { this._lastCd = n; this.sound.beep(false); }
      if (this.cd <= 0) { this.sound.beep(true); this._beginStage(); }
    } else if (this.state === 'intro') {
      this.introT += dt;
      const i = Math.floor((this.introT - INTRO_FIRST) / INTRO_EACH);
      if (this.introT >= INTRO_FIRST && i < this.words.length && i !== this._introSaid) { this._introSaid = i; this.sound.newWord(); this._sayWord(this.words[i]); }
      if (this.introT >= this.introLen) { this.state = 'play'; this.phase = 'gap'; this.phaseT = RULES.GAP_SEC * 0.3; }
    } else if (this.state === 'play') {
      this._play(dt);
    } else if (this.state === 'clear') {
      this.clearT += dt;
      if (this.clearT >= CLEAR_SEC) {
        if (this.stageIdx + 1 >= STAGES.length) this._gameOver();
        else { this.stageIdx++; this._beginStage(); }
      }
    }
  }

  _play(dt) {
    this.phaseT += dt;
    if (this.phase === 'gap') { if (this.phaseT >= RULES.GAP_SEC) this._nextCommand(); return; }
    if (this.phase === 'reveal') { if (this.phaseT >= RULES.REVEAL_SEC) { this.phase = 'gap'; this.phaseT = 0; } return; }
    // phase === 'say'
    const cmd = this.cmd;
    if (!cmd) return; // 따라 하기가 아직 첫 명령을 안 냄
    if (this.camera) {
      const holdNeed = RULES.HOLD * this.mode.hold;
      for (const p of this.players) {
        if (p.res) continue;
        const body = this.tracker.slots[p.slot]?.body;
        if (!body || !this.tracker.visible(p.slot, 500)) { p.holdT = Math.max(0, p.holdT - dt); continue; }
        const onSay = bodyTouching(body, cmd.say, this.mode.reach);
        const onPic = cmd.fake && bodyTouching(body, cmd.pic, this.mode.reach);
        if (onSay || onPic) p.holdT += dt; else p.holdT = Math.max(0, p.holdT - dt * 1.5);
        if (p.holdT >= holdNeed) {
          const s = bodySpots(body, onSay ? cmd.say : cmd.pic)[0] || { x: body.headX, y: body.headY };
          if (cmd.fake) this._fooled(p, s.x, s.y); else this._hit(p, s.x, s.y);
        }
      }
    }
    if (this.lesson) return; // 다음 명령은 따라 하기가 내 줌
    const allDone = this.players.every((p) => p.res);
    if (allDone && this.endT < 0) this.endT = this.phaseT + (cmd.fake ? 0.3 : RULES.DONE_EARLY);
    if (this.phaseT >= this.window || (this.endT >= 0 && this.phaseT >= this.endT)) this._endCommand();
  }

  _spark(p, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(120, 420);
      this.fx.push({ kind: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, color, age: 0, life: rnd(0.4, 0.8), r: rnd(3, 7) });
    }
  }
  _confetti() {
    const cols = ['#ff6b6b', '#ffd93d', '#3ecfb2', '#4d96ff', '#9b5de5', '#ff9a3c'];
    for (let i = 0; i < 90; i++) this.fx.push({ kind: 'conf', x: rnd(0, this.W), y: rnd(-200, -10), vx: rnd(-60, 60), vy: rnd(120, 300), rot: rnd(0, 6), vr: rnd(-6, 6), color: cols[i % cols.length], age: 0, life: 3.2 });
  }
  _updateFx(dt) {
    this.juice.update(dt);
    for (const f of this.fx) {
      f.age += dt;
      if (f.kind === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 700 * dt; }
      else if (f.kind === 'conf') { f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; }
      else if (f.kind === 'text') f.y -= 40 * dt;
    }
    this.fx = this.fx.filter((f) => f.age < f.life);
    this.shake = Math.max(0, this.shake - dt * 30);
  }

  // 카메라 대기실·결과 화면의 풍선: 손으로 톡 치면 시작
  _updateBalloons(dt) {
    if (!this.balloons.length || !this.camera) return;
    for (const b of this.balloons) {
      if (b.popped) { b.popped += dt; continue; }
      if (this.t - b.born < 0.8) continue;
      for (const body of this.lobbyBodies) {
        if (body.hands.some((h) => Math.hypot(h.x - b.x, h.y - b.y) < b.r + h.r * 0.6)) { this.popBalloon(b); break; }
      }
    }
    this.balloons = this.balloons.filter((b) => !b.popped || b.popped < 0.5);
  }
  popBalloon(b) {
    if (b.popped) return;
    b.popped = 0.001; this.sound.pop(); this.sound.pow(0.5); this.juice.hit(b.x, b.y, { c: b.color, p: 0.7 });
    if (b.action === 'start') { if (!this.start()) b.popped = 0; }
    else this.emit('balloon', b.action);
  }

  // ───────── 📱 터치: 그림 친구의 몸을 손가락으로 톡 ─────────
  _bindTouch() {
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => {
      if (!this.touchPlay) return;
      const r = cv.getBoundingClientRect();
      this.tap((e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height);
    });
  }
  tap(x, y) {
    if (this.state !== 'play' || this.paused) return;
    const figs = this.figures();
    const fi = figs.length > 1 ? (x < this.W / 2 ? 0 : 1) : 0;
    const p = this.players[fi], fig = figs[fi];
    if (!p || !fig) return;
    const part = figureHit(fig, x, y, this.modeKey === 'kid');
    if (!part) return;
    const w = PARTS[part];
    if (this.phase !== 'say' || p.res) { // 명령 사이에 톡: 단어만 알려 줌 (공부)
      this.fx.push({ kind: 'text', x, y: y - 30, text: `${w.en} · ${w.ko}`, color: INK, size: 26, age: 0, life: 0.9 });
      return;
    }
    const cmd = this.cmd;
    if (cmd.fake) {
      if (part === cmd.say || part === cmd.pic) this._fooled(p, x, y);
      else this.fx.push({ kind: 'text', x, y: y - 30, text: `${w.en} · ${w.ko}`, color: INK, size: 26, age: 0, life: 0.9 });
      return;
    }
    if (part === cmd.say) this._hit(p, x, y);
    else { // 다른 곳: 감점 없이 그 단어를 알려 주고 다시 기회
      p.wrongT = 0.35; this.sound.miss();
      this.fx.push({ kind: 'text', x, y: y - 30, text: `그건 ${w.en} (${w.ko})`, color: '#7a6b8f', size: 26, age: 0, life: 1.1 });
    }
  }

  // ───────── 그리기 ─────────
  draw() {
    const c = this.c;
    c.save();
    this.juice.fit(this.W, this.H); this.juice.push(c);
    if (this.shake > 0) c.translate(rnd(-this.shake, this.shake), rnd(-this.shake, this.shake) * 0.6);
    this._drawBg();
    if (this.camera && this.input?.hasFrame && this.state !== 'demo') {
      const v = this.view;
      c.drawImage(this.input.person, v.ox, v.oy, v.w, v.h);
    }
    if (this.camera) this._drawBodySpots();
    if (this.touchPlay && this.state !== 'demo' && this.state !== 'idle') this._drawFigures();
    if (this.state === 'demo') this._drawDemo(); else this._drawTop();
    if (this.camera) this._drawCamTags(); else this._drawTouchTags();
    this._drawBalloons();
    this._drawFx(); this.juice.draw(c);
    this._drawOverlay();
    c.restore();
    if (this.debug) this._drawDebug();
  }

  _drawBg() {
    const W = this.W, H = this.H, key = `${W}x${H}:${ART.version}`;
    if (!this.bgCache || this.bgCache.key !== key) {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d');
      if (ART.bg) { // Codex 그림 배경: 화면을 꽉 채우게 (가운데 기준으로 잘라냄)
        const img = ART.bg, k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        c.drawImage(img, (W - img.naturalWidth * k) / 2, (H - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
        this.bgCache = { key, cv };
        this.c.drawImage(cv, 0, 0);
        return;
      }
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#bfe9ff'); g.addColorStop(0.62, '#e8f7ff'); g.addColorStop(0.62, '#ffe7b8'); g.addColorStop(1, '#f5cf8e');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      // 알파벳 무늬 (교실 벽지 느낌)
      c.font = font(34); c.textAlign = 'center'; c.textBaseline = 'middle';
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', cols = ['#ff6b6b', '#ffd93d', '#3ecfb2', '#4d96ff', '#9b5de5'];
      let k = 0;
      for (let y = 230; y < H * 0.6; y += 90) for (let x = 40 + (y / 90 % 2) * 45; x < W; x += 90) {
        c.globalAlpha = 0.16; c.fillStyle = cols[k % cols.length]; c.fillText(letters[k % 26], x, y); k++;
      }
      c.globalAlpha = 1;
      // 바닥 판자 줄
      c.strokeStyle = 'rgba(160,110,50,0.18)'; c.lineWidth = 3;
      for (let y = H * 0.62 + 40; y < H; y += 46) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      this.bgCache = { key, cv };
    }
    this.c.drawImage(this.bgCache.cv, 0, 0);
  }

  // 위쪽 띠: 앵무새 + 말풍선 + 그림 카드 + 점수
  _drawTop() {
    const c = this.c, L = this.L, st = this.state;
    const playing = st === 'play' && this.cmd;
    let mood = 'normal';
    if (playing && this.phase === 'reveal') mood = this.cmd.fake ? 'oops' : this.players.some((p) => p.res === 'hit') ? 'happy' : 'normal';
    else if (st === 'clear') mood = 'happy';
    else if (st === 'intro') mood = 'point';
    else if (st === 'lobby' || st === 'over' || st === 'countdown') mood = 'wave';
    if (!this.lesson) this._parrot(L.parrot.x, L.parrot.y, L.parrot.s, mood);
    // 말풍선
    const b = L.bubble;
    let line1 = '', line2 = '', col = INK;
    if (st === 'idle') { line1 = 'Touch your head!'; line2 = '영어로 듣고 몸을 콕!'; }
    else if (st === 'lobby') { line1 = 'Hello!'; line2 = this.camera ? '나란히 서서 풍선을 톡!' : '준비되면 시작!'; }
    else if (st === 'countdown') { line1 = 'Ready?'; line2 = '잘 듣고 그림을 봐요'; }
    else if (st === 'intro') { line1 = `${this.stageIdx + 1}단계`; line2 = STAGES[this.stageIdx].title; }
    else if (st === 'clear') { line1 = 'Great job!'; line2 = '참 잘했어요!'; }
    else if (st === 'over') { line1 = 'Bye bye!'; line2 = '또 놀아요!'; }
    else if (playing && this.phase === 'say') { line1 = '잘 들어요!'; line2 = this.mode.fake && this.stageIdx > 0 ? '그림과 같을 때만 콕!' : '들리는 곳을 콕!'; }
    else if (playing && this.phase === 'reveal') {
      const s = PARTS[this.cmd.say];
      if (this.cmd.fake) { line1 = '가짜였어요!'; line2 = `소리는 ${s.en} (${s.ko})`; col = '#e8505a'; }
      else { line1 = s.en; line2 = s.ko; col = '#1f9d7a'; }
    } else if (playing) { line1 = '…'; line2 = ''; }
    if (b.w > 120 && !this.lesson) {
      c.save();
      c.fillStyle = 'rgba(24,60,84,0.28)'; c.beginPath(); c.roundRect(b.x, b.y + 5, b.w, b.h, 26); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 26); c.fill();
      c.beginPath(); c.moveTo(b.x + 2, b.y + 54); c.lineTo(b.x - 18, b.y + 70); c.lineTo(b.x + 2, b.y + 78); c.closePath(); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const big = playing && this.phase === 'reveal' && !this.cmd.fake;
      let fs = big ? 56 : 36;
      c.font = font(fs); while (c.measureText(line1).width > b.w - 30 && fs > 18) { fs -= 2; c.font = font(fs); }
      c.fillStyle = col; c.fillText(line1, b.x + b.w / 2, b.y + 46);
      let fs2 = 24; c.font = font(fs2, 800); while (c.measureText(line2).width > b.w - 30 && fs2 > 14) { fs2 -= 1; c.font = font(fs2, 800); }
      c.fillStyle = '#5a4d72'; c.fillText(line2, b.x + b.w / 2, b.y + 92);
      c.restore();
    }
    // 그림 카드 (명령 중에는 '그림'이 가리키는 곳이 반짝)
    const cd = L.card;
    let pic = null;
    if (playing && this.phase !== 'gap') pic = this.phase === 'reveal' && !this.cmd.fake ? this.cmd.say : this.cmd.pic;
    else if (st === 'intro' && this.words.length) pic = this.words[clamp(Math.floor((this.introT - INTRO_FIRST) / INTRO_EACH), 0, this.words.length - 1)];
    this._picCard(cd, pic);
    // 시간 막대
    if (playing && this.phase === 'say' && !this.lesson) {
      const k = clamp(1 - this.phaseT / this.window, 0, 1);
      c.save(); c.fillStyle = '#fff';
      c.beginPath(); c.roundRect(cd.x, cd.y + cd.h + 8, cd.w, 16, 8); c.fill();
      c.fillStyle = k > 0.35 ? '#3ecfb2' : '#ffb000';
      c.beginPath(); c.roundRect(cd.x + 3, cd.y + cd.h + 11, Math.max(10, (cd.w - 6) * k), 10, 5); c.fill(); c.restore();
    }
    // 점수·단계 (오른쪽 위 / 좁은 화면은 아래 줄)
    if (!this.lesson && ['intro', 'play', 'clear', 'countdown'].includes(st) && this.players.length) {
      const team = Math.round(this.players.reduce((s, p) => s + p.score, 0) / this.players.length);
      const stage = `${this.stageIdx + 1}/${STAGES.length}단계 · ${clamp(this.cmdIdx + 1, 0, RULES.PER_STAGE)}/${RULES.PER_STAGE}`;
      if (L.narrow) { this._pillRight(this.W / 2 - 8, L.hudY, stage, '#fff', INK, 22); this._pillLeft(this.W / 2 + 8, L.hudY, `팀 ${team.toLocaleString('ko-KR')}점`, '#ffd93d', INK, 22); }
      else { this._pillRight(this.W - 16, L.hudY, stage, '#fff', INK, 24); this._pillRight(this.W - 16, L.hudY + 46, `팀 ${team.toLocaleString('ko-KR')}점`, '#ffd93d', INK, 24); }
    }
  }

  // 앵무새: Codex 그림이 있으면 그 칸(말할 때는 기본·말하기 칸을 번갈아), 없으면 코드 그림
  _parrot(x, y, s, mood) {
    let pose = mood;
    if (this.talk && (mood === 'normal' || mood === 'point')) pose = Math.floor(this.t * 8) % 2 ? 'talk' : mood;
    const bob = Math.sin(this.t * 3) * s * 0.02;
    if (drawParrotArt(this.c, x, y + bob, s, pose)) return;
    drawParrot(this.c, x, y, s, { talk: this.talk, t: this.t, mood: mood === 'happy' || mood === 'wave' ? 'happy' : 'normal' });
  }

  // 그림 카드: 그림 친구를 그 부위가 잘 보이게 확대해서
  _picCard(cd, part) {
    const c = this.c;
    c.save();
    c.fillStyle = 'rgba(24,60,84,0.28)'; c.beginPath(); c.roundRect(cd.x, cd.y + 5, cd.w, cd.h, 22); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(cd.x, cd.y, cd.w, cd.h, 22); c.fill();
    c.beginPath(); c.roundRect(cd.x + 4, cd.y + 4, cd.w - 8, cd.h - 8, 18); c.clip();
    c.fillStyle = '#eaf7ff'; c.fillRect(cd.x, cd.y, cd.w, cd.h);
    const [zk, cyU] = ZOOM[part] || [0.9, 4.8];
    const h = cd.h * zk * 1.0, u = h / 10;
    const pose = part === 'handsup' ? 'handsup' : part === 'clap' ? 'clap' : 'stand';
    drawKid(c, cd.x + cd.w / 2, cd.y + cd.h / 2 - cyU * u, h, { glow: part, t: this.t, pose, shirt: '#ff9a3c' });
    c.restore();
    if (!part) this._pill(cd.x + cd.w / 2, cd.y + cd.h - 22, '그림', '#fff', INK, 18);
  }

  // 📺 사람 몸 위에 짚을 자리 표시 (그림이 가리키는 곳)
  _drawBodySpots() {
    if (this.state !== 'play' || !this.cmd || this.phase === 'gap') return;
    const c = this.c, cmd = this.cmd;
    const part = this.phase === 'reveal' ? (cmd.fake ? null : cmd.say) : cmd.pic;
    if (!part) return;
    const k = 0.5 + Math.sin(this.t * 8) * 0.5;
    for (const p of this.players) {
      if (!this.tracker.visible(p.slot, 700)) continue;
      const body = this.tracker.slots[p.slot]?.body; if (!body) continue;
      const done = p.res === 'hit';
      for (const s of bodySpots(body, part, 1)) {
        const r = Math.max(14, s.r) * (1 + k * 0.12);
        c.save();
        c.fillStyle = done ? 'rgba(62,207,178,0.35)' : 'rgba(255,217,61,0.28)';
        c.beginPath(); c.arc(s.x, s.y, r, 0, 7); c.fill();
        c.setLineDash(done ? [] : [10, 8]); c.lineDashOffset = -this.t * 30;
        c.strokeStyle = done ? '#1f9d7a' : '#ffd93d'; c.lineWidth = 6; c.beginPath(); c.arc(s.x, s.y, r, 0, 7); c.stroke();
        c.setLineDash([]); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(s.x, s.y, r + 4, 0, 7); c.stroke();
        c.restore();
      }
      // 짚는 중이면 게이지
      if (!p.res && p.holdT > 0 && this.phase === 'say') {
        const s = bodySpots(body, cmd.say)[0];
        if (s) { c.save(); c.strokeStyle = p.color.main; c.lineWidth = 8; c.beginPath(); c.arc(s.x, s.y, s.r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p.holdT / (RULES.HOLD * this.mode.hold), 0, 1)); c.stroke(); c.restore(); }
      }
    }
  }

  // 📱 그림 친구 (손가락으로 톡)
  _drawFigures() {
    const c = this.c, figs = this.figures();
    const cmd = this.state === 'play' ? this.cmd : null;
    figs.forEach((f, i) => {
      const p = this.players[i];
      let glow = null;
      if (cmd && this.phase === 'say') glow = cmd.pic;
      else if (cmd && this.phase === 'reveal' && !cmd.fake) glow = cmd.say;
      const dx = p?.wrongT ? Math.sin(this.t * 60) * 6 : 0;
      const pose = glow === 'handsup' ? 'handsup' : glow === 'clap' ? 'clap' : 'stand';
      drawKid(c, f.x + dx, f.y, f.h, { glow, t: this.t, pose, shirt: p?.color.main || '#4d96ff', glowColor: p?.res === 'hit' ? '#3ecfb2' : '#ffd93d', wave: this.state === 'lobby' });
      if (p?.res && this.state === 'play') {
        const icon = { hit: '⭐', resisted: '🙊', fooled: '😜', miss: '💤' }[p.res];
        c.save(); c.font = font(64); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.globalAlpha = 0.9; c.fillText(icon, f.x + f.h * 0.19, f.y + f.h * 0.12 - p.popT * 20); c.restore();
      }
    });
  }

  // 첫 화면: 앵무새가 말하는 곳을 그림 친구가 반짝여서 보여 줌 (넓으면 제목 양옆, 좁으면 제목 위)
  _drawDemo() {
    const c = this.c, W = this.W, H = this.H, wide = W > H, part = this.demoPart;
    const s = wide ? Math.min(W * 0.2, H * 0.36) : Math.min(W * 0.34, H * 0.18);
    const px = W * (wide ? 0.135 : 0.27), py = H * (wide ? 0.64 : 0.25);
    this.talk = this.demoT < 1 ? 1 : 0;
    this._parrot(px, py, s, part === 'clap' || part === 'handsup' ? 'happy' : 'normal');
    const pop = clamp(this.demoT / 0.2, 0, 1), word = `${PARTS[part].en}!`;
    this._pill(px, py - s * (0.72 + 0.04 * pop), word, '#fff', '#1f7fe0', Math.round(s * 0.2 * (0.85 + 0.15 * pop)));
    const h = wide ? Math.min(H * 0.66, W * 0.4) : H * 0.25;
    drawKid(c, W * (wide ? 0.865 : 0.73), wide ? H * 0.95 - h : H * 0.095, h, { glow: part, t: this.t, pose: part === 'handsup' ? 'handsup' : part === 'clap' ? 'clap' : 'stand', shirt: '#ff9a3c' });
  }

  _tagLabel(p) {
    return this.lesson ? p.name : `${p.name} ${p.score}점`;
  }
  _drawCamTags() {
    if (this.state === 'lobby' || this.state === 'over') {
      this.lobbyBodies.forEach((b, i) => {
        const col = PLAYER_COLORS[i];
        this._pill(b.headX, Math.max(230, b.headY - 18), `${i + 1} ${col.name}`, col.main, '#fff', 26);
      });
      return;
    }
    if (!this.active) return;
    for (const p of this.players) {
      if (!this.tracker.visible(p.slot, 900)) continue;
      const b = this.tracker.slots[p.slot]?.body; if (!b) continue;
      const s = 1 + p.popT * 0.25;
      this._pill(b.headX, Math.max(this.L.narrow ? this.L.top - 6 : 178, b.headY - 24), this._tagLabel(p), p.color.main, '#fff', Math.round(24 * s));
    }
  }
  _drawTouchTags() {
    if (!this.active) return;
    const figs = this.figures();
    this.players.forEach((p, i) => { const f = figs[i]; if (f) this._pill(f.x, f.y - 4, this._tagLabel(p), p.color.main, '#fff', Math.round(24 * (1 + p.popT * 0.25))); });
  }

  _pill(x, y, text, bg, fg, size = 24) {
    const c = this.c;
    c.save(); c.font = font(size); c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + size * 1.1, h = size * 1.6;
    c.fillStyle = 'rgba(24,60,84,0.28)'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2 + 4, w, h, h / 2); c.fill();
    c.fillStyle = bg; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
    c.fillStyle = fg; c.fillText(text, x, y + 1);
    c.restore();
  }
  _pillLeft(x, y, text, bg, fg, size) { const c = this.c; c.save(); c.font = font(size); const w = c.measureText(text).width + size * 1.1; c.restore(); this._pill(x + w / 2, y, text, bg, fg, size); }
  _pillRight(x, y, text, bg, fg, size) { const c = this.c; c.save(); c.font = font(size); const w = c.measureText(text).width + size * 1.1; c.restore(); this._pill(x - w / 2, y, text, bg, fg, size); }

  _drawBalloons() {
    const c = this.c;
    for (const b of this.balloons) {
      const bob = Math.sin(this.t * 2.4 + b.x) * 8, y = b.y + bob;
      const s = b.popped ? 1 + b.popped * 3 : clamp((this.t - b.born) / 0.4, 0.2, 1);
      c.save(); c.globalAlpha = b.popped ? clamp(1 - b.popped * 2, 0, 1) : 1;
      c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(b.x, y + b.r * s); c.quadraticCurveTo(b.x + 10, y + b.r * s + 40, b.x, y + b.r * s + 80); c.stroke();
      c.fillStyle = b.color; c.lineWidth = 5;
      c.beginPath(); c.ellipse(b.x, y, b.r * 0.92 * s, b.r * s, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.ellipse(b.x - b.r * 0.35 * s, y - b.r * 0.4 * s, b.r * 0.16 * s, b.r * 0.28 * s, -0.5, 0, 7); c.fill();
      c.font = font(Math.round(26 * s)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
      c.lineWidth = 6; c.strokeStyle = INK; c.strokeText(b.label, b.x, y); c.fillText(b.label, b.x, y);
      c.restore();
    }
  }

  _drawFx() {
    const c = this.c;
    for (const f of this.fx) {
      const a = 1 - f.age / f.life;
      c.save();
      if (f.kind === 'spark') { c.globalAlpha = a; c.fillStyle = f.color; c.beginPath(); c.arc(f.x, f.y, f.r * a + 1, 0, 7); c.fill(); }
      else if (f.kind === 'conf') { c.globalAlpha = Math.min(1, a * 2); c.translate(f.x, f.y); c.rotate(f.rot); c.fillStyle = f.color; c.fillRect(-6, -3, 12, 6); }
      else if (f.kind === 'text') {
        c.globalAlpha = Math.min(1, a * 2); c.font = font(f.size); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 6; c.strokeStyle = '#fff'; c.strokeText(f.text, f.x, f.y); c.fillStyle = f.color; c.fillText(f.text, f.x, f.y);
      }
      c.restore();
    }
  }

  _drawOverlay() {
    const c = this.c, W = this.W, H = this.H;
    if (this.state === 'countdown') {
      const n = Math.max(1, Math.ceil(this.cd)), k = this.cd - Math.floor(this.cd);
      c.save(); c.translate(W / 2, H * 0.52); c.scale(1 + k * 0.4, 1 + k * 0.4);
      c.font = font(170); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 16; c.strokeStyle = INK; c.strokeText(String(n), 0, 0); c.fillStyle = '#ffd93d'; c.fillText(String(n), 0, 0);
      c.restore();
    }
    if (this.state === 'intro') this._introCard();
    if (this.state === 'clear') this._clearCard();
    if (this.state === 'lobby') this._lobbyText();
    if (this.hold) {
      c.save(); c.fillStyle = 'rgba(20,12,50,0.55)'; c.fillRect(0, 0, W, H);
      this._pill(W / 2, H / 2, '화면 안에 서 주세요', '#fff', INK, 40); c.restore();
    }
    if (this.camera && this.input?.close?.on && ['lobby', 'play', 'intro', 'countdown'].includes(this.state)) {
      const cl = this.input.close, v = this.view;
      this._pill(clamp(v.ox + cl.x / this.W * v.w, 200, W - 200), clamp(v.oy + cl.y / this.H * v.h, 260, H - 160), '한 걸음 뒤로!', '#ffd93d', INK, 30);
    }
    if (this.paused) { c.save(); c.fillStyle = 'rgba(20,12,50,0.3)'; c.fillRect(0, 0, W, H); c.restore(); }
  }

  _card(x, y, w, h) {
    const c = this.c;
    c.save();
    c.beginPath(); c.roundRect(x, y + 7, w, h, 28); c.fillStyle = '#bcdcea'; c.fill();
    c.beginPath(); c.roundRect(x, y, w, h, 28); c.fillStyle = '#fff'; c.fill(); c.restore();
  }

  // 단계 소개: 새 단어를 하나씩 (영어 → 한국어 뜻을 읽어 줌)
  _introCard() {
    const c = this.c, W = this.W, H = this.H, st = STAGES[this.stageIdx];
    const k = clamp(this.introT / 0.35, 0, 1), out = clamp((this.introLen - this.introT) / 0.3, 0, 1);
    const w = Math.min(820, W - 40), h = 250, x = (W - w) / 2, y = Math.max(this.L.top + 10, H * 0.42 - h / 2) - (1 - k) * 50;
    c.save(); c.globalAlpha = Math.min(k, out);
    this._card(x, y, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = font(28); c.fillStyle = '#e8505a'; c.fillText(`${this.stageIdx + 1}단계 · ${st.title}`, W / 2, y + 42);
    if (!this.words.length) {
      c.font = font(46); c.fillStyle = INK; c.fillText(this.stageIdx === STAGES.length - 1 ? '배운 단어 모두 다!' : '준비!', W / 2, y + 120);
      c.font = font(24, 800); c.fillStyle = '#5a4d72'; c.fillText('더 빨라지니까 잘 들어요', W / 2, y + 180);
    } else {
      const n = this.words.length, cw = (w - 40) / n;
      const cur = Math.floor((this.introT - INTRO_FIRST) / INTRO_EACH);
      c.font = font(20, 800); c.fillStyle = '#7a6b8f'; c.fillText('새 단어', W / 2, y + 76);
      this.words.forEach((key, i) => {
        const wd = PARTS[key], cx = x + 20 + cw * (i + 0.5), on = i === cur;
        c.save(); c.globalAlpha *= i <= cur ? 1 : 0.35;
        const s = on ? 1 + Math.sin(this.t * 6) * 0.04 : 1;
        c.translate(cx, y + 150); c.scale(s, s);
        c.font = font(on ? 50 : 42); c.fillStyle = on ? '#4d96ff' : INK; c.fillText(wd.en, 0, -10);
        c.font = font(26, 800); c.fillStyle = '#5a4d72'; c.fillText(`${wd.emoji} ${wd.ko}`, 0, 42);
        c.restore();
      });
    }
    c.restore();
  }

  _clearCard() {
    const c = this.c, W = this.W, H = this.H;
    const k = clamp(this.clearT / 0.3, 0, 1);
    const last = this.stageIdx + 1 >= STAGES.length;
    const w = Math.min(760, W - 40), h = 220, x = (W - w) / 2, y = Math.max(this.L.top + 10, H * 0.4 - h / 2);
    c.save(); c.globalAlpha = k;
    this._card(x, y, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = font(50); c.fillStyle = '#e8505a';
    c.fillText(last ? '다섯 단계 모두 끝!' : `${this.stageIdx + 1}단계 끝!`, W / 2, y + 60);
    c.font = font(28, 800); c.fillStyle = INK;
    c.fillText(`이번 단계 팀 점수 ${this.stageScores[this.stageScores.length - 1] || 0}점`, W / 2, y + 120);
    c.font = font(22, 800); c.fillStyle = '#7a6b8f';
    c.fillText(this.players.map((p) => `${p.name} ${p.stage}`).join(' · '), W / 2, y + 170);
    c.restore();
  }

  _lobbyText() {
    const W = this.W;
    if (this.camera) {
      const n = this.lobbyBodies.length;
      this._pill(W / 2, this.H - 52, n ? `${n}명 보여요 · 풍선을 손으로 톡!` : '나란히 서 주세요 (최대 4명, 무릎까지 보이게)', '#fff', INK, 28);
    }
  }

  _drawDebug() {
    const c = this.c, v = this.input;
    const lines = [];
    if (v) lines.push(`인식 ${v.fps.toFixed(1)}fps · 분리 ${v.segMs.toFixed(0)}ms · 자세 ${v.poseMs.toFixed(0)}ms · ${v.delegate}/${v.poseDelegate}${v.threaded ? ' · 워커' : ''}`);
    lines.push(`상태 ${this.state}/${this.phase || '-'} ${this.phaseT?.toFixed(2) || ''} · 명령 ${this.cmd ? `${this.cmd.say}/${this.cmd.pic}${this.cmd.fake ? ' 가짜' : ''}` : '-'} · 음성 ${speech.available ? (speech.hasEnglish ? '영어OK' : '영어없음') : '없음'}`);
    for (const p of this.players) lines.push(`${p.name}: ${p.res || '-'} 짚는중 ${p.holdT.toFixed(2)} 점수 ${p.score}`);
    c.save(); c.font = '600 16px monospace'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(this.W - 600, 140, 580, lines.length * 22 + 10);
    c.fillStyle = '#fff'; lines.forEach((l, i) => c.fillText(l, this.W - 592, 146 + i * 22));
    if (this.camera) for (const s of this.tracker.slots) if (s.body) for (const h of s.body.hands) { c.strokeStyle = '#0ff'; c.lineWidth = 2; c.beginPath(); c.arc(h.x, h.y, h.r, 0, 7); c.stroke(); }
    c.restore();
  }
}
