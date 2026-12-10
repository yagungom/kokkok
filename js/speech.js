// 영어·한국어 읽어 주기 — 미리 녹음한 AI 목소리(assets/voice/, js/voice.js)가 있으면 그걸 틀고,
//  없는 문장은 브라우저(폰)에 들어 있는 음성(Web Speech API)으로 읽어요
//  음성이 없는 기기에서는 글자와 효과음으로만 진행
//  say() 는 다 읽거나(또는 너무 오래 걸리면) 끝나는 Promise
import { voice } from './voice.js';
voice.load();

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];
function loadVoices() { try { voices = synth?.getVoices?.() || []; } catch { voices = []; } }
if (synth) { loadVoices(); synth.addEventListener?.('voiceschanged', loadVoices); }

function pick(lang) {
  const L = lang.toLowerCase(), base = L.split('-')[0];
  const list = voices.filter((v) => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(base));
  if (!list.length) return null;
  // 같은 지역(en-US) + 기기 안 음성(localService) 우선, 구글·삼성 음성은 대체로 또렷함
  const score = (v) => (v.lang.toLowerCase().replace('_', '-') === L ? 4 : 0) + (v.localService ? 2 : 0) + (/google|samsung|female|samantha/i.test(v.name) ? 1 : 0);
  return list.sort((a, b) => score(b) - score(a))[0];
}

export const speech = {
  on: true,
  get available() { return voice.count > 0 || this.ttsAvailable; },
  get ttsAvailable() { return !!synth && typeof window.SpeechSynthesisUtterance === 'function'; },
  get hasEnglish() { return voice.count > 0 || !!pick('en-US'); },
  get recorded() { return voice.count; },
  get credit() { return voice.credit; },

  // 사용자 터치 직후 한 번 불러 두면 (특히 iOS) 이후 읽기가 막히지 않음
  unlock() { if (!this.ttsAvailable) return; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch { /* noop */ } },

  stop() { voice.stop(); try { synth?.cancel(); } catch { /* noop */ } },

  async say(text, { lang = 'en-US', rate = 0.9, pitch = 1.1, maxMs = 4000 } = {}) {
    if (!this.on || !text) return false;
    // 녹음은 알맞은 빠르기로 만들어 두었으니 영어 일반(0.9) = 그대로, 어린이 = 조금 천천히
    const rec = await voice.play(lang, text, { rate: lang.startsWith('en') ? rate / 0.9 : rate, maxMs: maxMs + 4000 });
    if (rec === true) return true;
    if (rec === 'stopped') return false;
    return this._tts(text, { lang, rate, pitch, maxMs });
  },

  _tts(text, { lang, rate, pitch, maxMs }) {
    return new Promise((resolve) => {
      if (!this.ttsAvailable) { resolve(false); return; }
      let done = false;
      const finish = (ok) => { if (!done) { done = true; clearTimeout(timer); resolve(ok); } };
      const timer = setTimeout(() => finish(false), maxMs);
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang; u.rate = rate; u.pitch = pitch; u.volume = 1;
        const v = pick(lang); if (v) u.voice = v;
        u.onend = () => finish(true); u.onerror = () => finish(false);
        synth.cancel();
        synth.speak(u);
      } catch { finish(false); }
    });
  },
};
