// 그림 파일 불러오기 — Codex(GPT)가 그려 넣은 그림이 있으면 쓰고, 없으면 코드 그림(parts.js)을 씀
//  · 앵무새 시트(3칸 × 2줄): 기본 · 말하기 · 기뻐함 / 갸우뚱 · 가리키기 · 인사
//  · 흰 배경이면 가장자리 흰색을 자동으로 지움
//  · 파일은 .webp 를 먼저 찾고 없으면 .png
//  · 그림 친구(몸 짚는 아이)는 부위 자리가 정확해야 해서 코드 그림 그대로 씀
export const ART = { parrot: null, bg: null, version: 0 };
export const PARROT = ['normal', 'talk', 'happy', 'oops', 'point', 'wave'];

function loadImg(base) {
  return new Promise((resolve) => {
    const exts = ['webp', 'png'];
    const next = () => {
      const ext = exts.shift();
      if (!ext) { resolve(null); return; }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = next;
      img.src = `${base}.${ext}`;
    };
    next();
  });
}

function toCanvas(img) {
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  cv.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
  return cv;
}

// 흰 배경(투명이 아닌 그림) → 가장자리에서 이어진 흰색만 투명하게 (캐릭터 안의 흰 가운 등은 그대로)
function clearWhiteBg(cv) {
  const { width: w, height: h } = cv, c = cv.getContext('2d', { willReadFrequently: true });
  const im = c.getImageData(0, 0, w, h), d = im.data;
  let clear = 0, n = 0;
  for (let x = 0; x < w; x += 7) for (const y of [0, h - 1]) { n++; if (d[(y * w + x) * 4 + 3] < 20) clear++; }
  if (clear / n > 0.5) return;
  const white = (i) => d[i + 3] > 0 && d[i] > 222 && d[i + 1] > 222 && d[i + 2] > 222 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 26;
  const seen = new Uint8Array(w * h), stack = [];
  const push = (x, y) => { const p = y * w + x; if (!seen[p] && white(p * 4)) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p / w) | 0;
    d[p * 4 + 3] = 0;
    if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
  }
  c.putImageData(im, 0, 0);
}

// 3칸 × 2줄 → 6칸. 칸마다 그림이 있는 곳만 잘라내고, 발 가운데를 기준점으로
function slice(cv) {
  const W = cv.width, H = cv.height, cw = Math.floor(W / 3), ch = Math.floor(H / 2);
  const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const frames = [];
  for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++) {
    const x0 = col * cw, y0 = r * ch;
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    for (let y = y0; y < y0 + ch; y += 1) for (let x = x0; x < x0 + cw; x += 1) {
      if (d[(y * W + x) * 4 + 3] > 24) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    if (maxX < 0) { frames.push(null); continue; }
    const fw = maxX - minX + 1, fh = maxY - minY + 1;
    let sx = 0, sn = 0;
    for (let y = Math.max(minY, maxY - Math.round(fh * 0.07)); y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (d[(y * W + x) * 4 + 3] > 60) { sx += x; sn++; }
    const out = document.createElement('canvas'); out.width = fw; out.height = fh;
    out.getContext('2d').drawImage(cv, minX, minY, fw, fh, 0, 0, fw, fh);
    frames.push({ cv: out, w: fw, h: fh, fx: sn ? sx / sn - minX : fw / 2 });
  }
  return frames;
}

export function loadArt(onChange) {
  loadImg('assets/parrot/kokko').then((img) => {
    if (!img) return;
    const cv = toCanvas(img); clearWhiteBg(cv);
    const frames = slice(cv);
    if (frames.every(Boolean)) { ART.parrot = Object.fromEntries(PARROT.map((k, i) => [k, frames[i]])); ART.version++; onChange?.(); }
  });
  loadImg('assets/bg/classroom').then((img) => { if (img) { ART.bg = img; ART.version++; onChange?.(); } });
}

// 앵무새 그림 한 칸 그리기: (x, y) = 코드 그림과 같은 기준점, s = 크기. 그림이 없으면 false
export function drawParrotArt(c, x, y, s, pose) {
  const f = ART.parrot?.[pose] || ART.parrot?.normal;
  if (!f) return false;
  const h = s * 1.45, w = f.w * (h / f.h);
  c.drawImage(f.cv, x - f.fx * (h / f.h), y + s * 0.58 - h, w, h);
  return true;
}
