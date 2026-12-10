// 영어·한국어 읽어 주기 — 브라우저(폰)에 들어 있는 음성(Web Speech API)을 씀
//  인터넷으로 음성 파일을 받지 않아요. 음성이 없는 기기에서는 글자와 효과음으로만 진행
//  say() 는 다 읽거나(또는 너무 오래 걸리면) 끝나는 Promise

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
  get available() { return !!synth && typeof window.SpeechSynthesisUtterance === 'function'; },
  get hasEnglish() { return !!pick('en-US'); },

  // 사용자 터치 직후 한 번 불러 두면 (특히 iOS) 이후 읽기가 막히지 않음
  unlock() { if (!this.available) return; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch { /* noop */ } },

  stop() { try { synth?.cancel(); } catch { /* noop */ } },

  say(text, { lang = 'en-US', rate = 0.9, pitch = 1.1, maxMs = 4000 } = {}) {
    return new Promise((resolve) => {
      if (!this.on || !this.available || !text) { resolve(false); return; }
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
