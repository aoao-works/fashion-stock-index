// 指数の計算。入出力は配列だけで、ファイルや通信には触らない（test/stats.test.mjs で確かめる）。
// 考え方は README.md「指数の作り方」と同じ。

export const WINDOW = 13; // 量産化率と前年比は13週まとめて計算する（少ない語の丸めの揺れと季節の差を抑える）
export const YEAR = 52;
export const STAGES = ["mass", "warming", "faded", "early", "steady", "insufficient"];

const sum = (a, from, to) => {
  let s = 0;
  for (let i = from; i < to; i++) { if (a[i] == null) return null; s += a[i]; }
  return s;
};
const mean = (a, from, to) => { const s = sum(a, from, to); return s == null ? null : s / (to - from); };
const r1 = x => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);

// 量販店付きの語を足し合わせた週の系列。店ごとの系列が無い週は null
export function brandTotal(brands) {
  const lists = Object.values(brands);
  if (!lists.length) return [];
  return lists[0].map((_, i) => lists.some(l => l[i] == null) ? null : lists.reduce((s, l) => s + l[i], 0));
}

// 人気指数の基準。最初の52週の平均。それが「全期間の平均の minBaseRatio 倍」か minBase より小さい（＝当時ほぼ検索されていない）なら、
// 13週ずつずらして、条件を満たす最初の52週を基準にする（指数が1000を超えて読めなくなるのを防ぐ）
export function popularityBase(base, minBase, minBaseRatio = 0) {
  const ok = base.filter(v => v != null), all = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : 0;
  const floor = Math.max(minBase, all * minBaseRatio);
  for (let start = 0; start + YEAR <= base.length; start += WINDOW) {
    const m = mean(base, start, start + YEAR);
    if (m != null && m >= floor && m > 0) return { start, value: m };
  }
  return null;
}

// 1銘柄の週ごとの人気指数と量産化率
export function itemWeekly({ base, brands }, t) {
  const total = brandTotal(brands);
  const b = popularityBase(base, t.minBase, t.minBaseRatio);
  const pop = base.map((v, i) => (b && v != null && i >= b.start ? r1(v / b.value * 100) : null));
  const share = base.map((_, i) => {
    if (i < WINDOW - 1) return null;
    const s = sum(base, i - WINDOW + 1, i + 1), m = sum(total, i - WINDOW + 1, i + 1);
    return s == null || m == null || s < t.minAvg * WINDOW ? null : r1(m / s * 100);
  });
  return { pop, share, baseStart: b?.start ?? null };
}

// 判定。上から順に当てはめる
export function stageOf(now, prev, yoy, t) {
  if (now == null) return "insufficient";
  if (now >= t.mass) return "mass";
  if (now >= t.warming || (prev != null && now - prev >= t.rise)) return "warming";
  if (prev != null && prev >= t.mass) return "faded";
  if (yoy != null && yoy >= t.earlyYoy) return "early";
  return "steady";
}

// 最新週の数字と判定。前年比は直近13週と1年前の同じ13週の検索の比（前の週とは比べない）
export function itemSummary(series, weekly, t) {
  const n = series.base.length;
  const now = weekly.share[n - 1], prev = n > YEAR ? weekly.share[n - 1 - YEAR] : null;
  const cur = sum(series.base, n - WINDOW, n), ago = n >= YEAR + WINDOW ? sum(series.base, n - YEAR - WINDOW, n - YEAR) : null;
  const yoy = cur != null && ago ? r1((cur / ago - 1) * 100) : null;
  return { pop: weekly.pop[n - 1], yoy, now, prev, stage: stageOf(now, prev, yoy, t) };
}

// 判定の並び：量産化→…→データ不足、同じ判定の中は量産化率の高い順
export function sortItems(items) {
  return [...items].sort((a, b) => STAGES.indexOf(a.summary.stage) - STAGES.indexOf(b.summary.stage)
    || (b.summary.now ?? -1) - (a.summary.now ?? -1));
}

// 線引きの調整用：過去 years 年の、13週ごとに区切った量産化率をすべての銘柄から集める
export function shareSamples(weeklies, years = 3) {
  const out = [];
  for (const w of weeklies) {
    const n = w.share.length;
    for (let end = n - 1; end >= Math.max(WINDOW - 1, n - YEAR * years); end -= WINDOW) if (w.share[end] != null) out.push(w.share[end]);
  }
  return out.sort((a, b) => a - b);
}
// 値 x が、並べた標本の何パーセントの位置にあるか（0〜100）
export const percentileRank = (sorted, x) => sorted.length ? r1(sorted.filter(v => v < x).length / sorted.length * 100) : null;
// 標本の p パーセントの位置の値（線形補間）
export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const k = (sorted.length - 1) * p / 100, lo = Math.floor(k), hi = Math.ceil(k);
  return r1(sorted[lo] + (sorted[hi] - sorted[lo]) * (k - lo));
}
