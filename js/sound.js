// 콕콕! 영어 몸짚기 효과음 — 기본 소리 엔진(직접 합성, 음원 파일 없음)에 앵무새·콕! 소리를 더함
import { Sound } from './audio.js';

export class GameSound extends Sound {
  _noise(dur, { type = 'bandpass', freq = 1800, q = 1.2, vol = 0.4, when = 0, slideTo = null } = {}) {
    if (!this.ctx || !this.noise) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + dur + 0.05);
  }
  // 앵무새 "콕콕!" (명령 시작 알림)
  chirp() {
    this.sfx(() => {
      for (const w of [0, 0.13]) { this.tone(1900, 0.07, { type: 'square', vol: 0.06, slide: 2600, when: w }); this._noise(0.05, { freq: 3200, vol: 0.12, when: w }); }
    });
  }
  // 콕! (짚었을 때) — 여러 명이 연달아 짚으면 음이 올라감
  hit(n = 0) {
    this.sfx(() => {
      const base = 784 * Math.pow(2, Math.min(n, 6) * 2 / 12);
      this._noise(0.06, { type: 'highpass', freq: 2500, vol: 0.25 });
      this.tone(base, 0.1, { type: 'triangle', vol: 0.26, slide: base * 1.5 });
      this.tone(base * 2, 0.18, { type: 'sine', vol: 0.12, when: 0.06 });
    });
  }
  // 앗, 속았다! (가짜 명령에 짚음) — 장난스러운 띠용
  fooled() { this.sfx(() => { this.tone(420, 0.35, { type: 'triangle', vol: 0.2, slide: 160 }); this.tone(300, 0.25, { type: 'sine', vol: 0.12, slide: 520, when: 0.18 }); }); }
  // 잘 참았어요 (가짜 명령에 안 짚음)
  resisted() { this.sfx(() => [1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.14, { type: 'sine', vol: 0.16, when: i * 0.06 }))); }
  // 시간 끝 (못 짚은 사람이 있을 때) — 부드럽게, 혼나는 느낌 없이
  timeUp() { this.sfx(() => this.tone(523, 0.18, { type: 'sine', vol: 0.12, slide: 440 })); }
  newWord() { this.sfx(() => [659, 988].forEach((f, i) => this.tone(f, 0.12, { type: 'triangle', vol: 0.16, when: i * 0.08 }))); }
  stageClear() { this.sfx(() => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', vol: 0.22, when: i * 0.1 }))); }
  allClear() {
    this.stageClear();
    this.sfx(() => [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.3, { type: 'square', vol: 0.08, when: 0.8 + i * 0.12 })));
  }
  // 손맛: 낮은 '퍽' 위에 짧은 '착' (p = 세기 0~1). 다른 소리와 겹쳐서 맞는 느낌을 더함
  pow(p = 0.5) {
    this.sfx(() => {
      this.tone(150 + p * 50, 0.1 + p * 0.06, { type: 'sine', vol: 0.2 + p * 0.25, slide: 55 });
      this._noise(0.05, { type: 'highpass', freq: 3000, vol: 0.1 + p * 0.14 });
    });
  }
  pop() { this.sfx(() => { this.tone(660, 0.08, { type: 'triangle', vol: 0.25, slide: 1200 }); this._noise(0.08, { type: 'highpass', freq: 2000, vol: 0.2 }); }); }
}
