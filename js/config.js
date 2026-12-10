// ─────────────────────────────────────────────────────────────
//  콕콕! 영어 몸짚기 설정 — 숫자만 바꿔서 규칙·난이도를 조절할 수 있어요
//  몸 이름(단어)과 단계별 단어는 js/parts.js 에 있어요
// ─────────────────────────────────────────────────────────────

// 온라인 랭킹 (Supabase) — 와르르 캐치·꼼짝! 무궁화 등과 같은 프로젝트. 둘 다 비워두면 "우리 기기 기록"만 동작합니다.
// 키는 publishable(anon) 키: 원래 브라우저에 공개되는 값이고, 보안은 서버 쪽 RLS·검증 함수가 담당합니다.
// ⚠ service_role / secret 키는 절대 넣지 마세요. 처음 한 번 supabase/schema.sql 을 SQL Editor 에서 실행해야 켜집니다.
export const ONLINE = Object.freeze({
  SUPABASE_URL: 'https://hofykldrsauhmwepehnf.supabase.co',
  SUPABASE_KEY: 'sb_publishable_JzCBAjrAhOgG9ZOqKhwz4Q_92R80GrW',
});

// 사람 인식 엔진·모델 (이 폴더에 같이 들어 있어 외부 서버를 부르지 않습니다)
export const PATHS = Object.freeze({
  BUNDLE: 'vendor/mediapipe/vision_bundle.mjs',
  WASM: 'vendor/mediapipe/wasm',
  SEG_MODEL: 'models/selfie_segmentation.tflite',
  POSE_MODELS: { full: 'models/pose_landmarker_full.task', lite: 'models/pose_landmarker_lite.task' },
});

// 카메라 모드 화면 (16:9 고정). 폰 모드는 폰 화면에 맞춰 늘어남 (짧은 쪽 = 720)
export const SCREEN = Object.freeze({ W: 1280, H: 720 });

// 카메라 속 사람을 화면 어디에 놓을지 (위쪽은 앵무새 선생님 말풍선 자리라 조금 줄여서 아래에 붙임)
export const PERSON_VIEW = Object.freeze({ scale: 0.86, bottom: 720 });

export const MAX_PLAYERS = 4;
// 사람 색 (이름표·점수). 왼쪽에 선 사람부터 차례로
export const PLAYER_COLORS = Object.freeze([
  { name: '초록', main: '#2fc4a4', dark: '#14806a', light: '#c9f4ea' },
  { name: '주황', main: '#ff9a3c', dark: '#c2620f', light: '#ffe2c4' },
  { name: '보라', main: '#9b5de5', dark: '#6334a6', light: '#e6d6fb' },
  { name: '파랑', main: '#4d96ff', dark: '#2563c4', light: '#d3e5ff' },
]);

export const RULES = Object.freeze({
  STAGES: 5,                // 단계 수 (단계마다 새 단어가 늘어남)
  PER_STAGE: 8,             // 한 단계 명령 수
  COUNTDOWN_SEC: 3,
  SAY_SEC: 1.4,             // 명령을 말하는 데 걸리는 시간(어림). 짚는 시간에 더해 줌
  WINDOW: [4.4, 4.0, 3.6, 3.2, 2.7], // 단계별로 짚을 수 있는 시간(초) — 점점 빨라짐
  FAKE: [0, 0.2, 0.28, 0.3, 0.34],   // 단계별 가짜 명령 비율 (그림과 소리가 다름 → 참기)
  FAKE_WINDOW: 0.8,         // 가짜 명령은 짚는 시간 × 이만큼만 기다림
  HOLD: 0.2,                // 이 시간(초)만큼 계속 짚고 있어야 '콕!' (스치기만 해서는 안 됨)
  DONE_EARLY: 0.5,          // 모두 짚으면 이만큼 뒤 바로 다음으로
  REVEAL_SEC: 1.6,          // 정답 단어 보여 주기
  GAP_SEC: 0.45,            // 다음 명령까지 쉬는 시간
  POINT: 100,               // 맞히면 (가짜 명령은 참으면)
  BONUS: 50,                // 빨리 짚을수록 최대 이만큼 더
  ABSENT_PAUSE_MS: 2500,    // 카메라에 아무도 안 보이면 이 시간 뒤 잠깐 멈춤
  RETURN_MS: 800,           // 다시 보이고 이만큼 지나면 이어서
});
// 한 단계 최고 점수 = 명령 수 × (POINT + BONUS) → 랭킹 서버도 같은 숫자로 확인 (8 × 150 = 1200)
export const STAGE_MAX = RULES.PER_STAGE * (RULES.POINT + RULES.BONUS);

// 난이도 (시작 화면에서 고름)
//  window: 짚는 시간 배수 · reach: 짚는 자리 크기 배수 (클수록 관대) · hold: 짚고 있어야 하는 시간 배수
//  fake: 가짜 명령을 쓰는지 · rate: 말하기 빠르기 (작을수록 천천히)
export const MODES = Object.freeze({
  normal: { label: '일반', emoji: '🧑', window: 1, reach: 1, hold: 1, fake: true, rate: 0.9 },
  kid: { label: '어린이', emoji: '🧒', window: 1.6, reach: 1.35, hold: 0.75, fake: false, rate: 0.75 },
});

// 화면 지연 보정 (설정에서 고름): TV 미러링·카메라·인식이 늦는 만큼 짚는 시간을 늘려 줌
export const DISPLAY_LAG = Object.freeze({
  small: { sec: 0.2, label: '작게 (폰 화면·유선 연결)' },
  normal: { sec: 0.4, label: '보통' },
  big: { sec: 0.7, label: '크게 (무선 미러링이 많이 늦을 때)' },
});

// 인식 화질: 사람 분리 입력 크기 + 자세 인식 입력 크기·모델 (와르르 캐치와 같음)
export const QUALITY = Object.freeze({
  best: { segW: 384, segH: 216, poseW: 640, poseH: 360, pose: 'full', label: '최고 (정확, 최신 폰)' },
  high: { segW: 384, segH: 216, poseW: 512, poseH: 288, pose: 'lite', label: '고화질' },
  normal: { segW: 288, segH: 162, poseW: 448, poseH: 252, pose: 'lite', label: '표준' },
  low: { segW: 224, segH: 126, poseW: 384, poseH: 216, pose: 'lite', label: '절전' },
});
