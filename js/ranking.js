// 우리 기기 기록 + 랭킹 데이터 형식 통일 (온라인 응답과 같은 모양)
//  기록 1개 = 다섯 단계를 끝까지 한 한 판: { team, mode(normal/kid), input(camera/touch), players, score(팀 점수), log(단계별 점수) }
//  순위: 팀 점수가 높을수록 위, 같으면 공동 순위
import { store, periodStart, uid } from './util.js';

const KEY = 'kk.records.v1';
const MAX = 1500;
export const BIN = 500; // 점수 분포 막대 하나 = 500점 (서버 SQL 과 같음)

export function loadLocal() {
  const arr = store.get(KEY, []);
  return Array.isArray(arr) ? arr.filter((r) => r && typeof r.score === 'number') : [];
}

export function addLocal(rec) {
  const arr = loadLocal();
  const row = { id: uid(), ts: Date.now(), ...rec };
  arr.push(row);
  if (arr.length > MAX) arr.splice(0, arr.length - MAX);
  store.set(KEY, arr);
  return row;
}

export function clearLocal() { store.remove(KEY); }

export function buildBoard(rows, my = null) {
  const sorted = [...rows].sort((a, b) => b.score - a.score || a.ts - b.ts);
  const binMap = new Map();
  for (const r of rows) { const b = Math.floor(r.score / BIN); binMap.set(b, (binMap.get(b) || 0) + 1); }
  const bins = [...binMap.entries()].sort((a, b) => a[0] - b[0]).map(([b, c]) => ({ b, c }));
  // 순위 = 나보다 점수가 높은 기록 수 + 1 (같은 점수는 공동 순위)
  const top = sorted.slice(0, 10).map((r) => ({ rank: sorted.filter((x) => x.score > r.score).length + 1, team: r.team, score: r.score, players: r.players, at: r.ts }));
  const myRank = my ? sorted.filter((r) => r.score > my.score).length + 1 : null;
  return { total: rows.length, max: sorted[0]?.score || 0, top, bins, my_rank: myRank };
}

export function localBoard({ mode, input, period, my = null }) {
  const from = periodStart(period);
  return buildBoard(loadLocal().filter((r) => r.mode === mode && r.input === input && r.ts >= from), my);
}

// 온라인 응답 정규화 (날짜 문자열 → ms)
export function normalizeOnline(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    total: Number(data.total) || 0,
    max: Number(data.max) || 0,
    top: Array.isArray(data.top) ? data.top.map((t) => ({ ...t, score: Number(t.score), players: Number(t.players), at: Date.parse(t.at) || Date.now() })) : [],
    bins: Array.isArray(data.bins) ? data.bins.map((x) => ({ b: Number(x.b), c: Number(x.c) })) : [],
    my_rank: data.my_rank == null ? null : Number(data.my_rank),
  };
}
