import { test } from "node:test";
import assert from "node:assert/strict";
import { stageOf, itemWeekly, itemSummary, popularityBase, percentile, percentileRank, brandTotal } from "../scripts/lib/stats.mjs";

const T = { mass: 10, warming: 5, rise: 3, earlyYoy: 20, minAvg: 8, minBase: 3, minBaseRatio: 0.25 };
const flat = (n, v) => Array(n).fill(v);

test("判定は上から順に当てはめる", () => {
  assert.equal(stageOf(null, 5, 50, T), "insufficient");
  assert.equal(stageOf(10, 0, 0, T), "mass");
  assert.equal(stageOf(5, 0, 0, T), "warming");
  assert.equal(stageOf(4, 1, 0, T), "warming"); // 1年前より3ポイント増
  assert.equal(stageOf(4, 12, 0, T), "faded");
  assert.equal(stageOf(4, 2, 20, T), "early");
  assert.equal(stageOf(4, 2, 19.9, T), "steady");
  assert.equal(stageOf(4, null, null, T), "steady");
});

test("量産化率は13週の合計の比。検索が少なければ計算しない", () => {
  const s = { base: flat(20, 50), brands: { a: flat(20, 3), b: flat(20, 2) } };
  const w = itemWeekly(s, T);
  assert.equal(w.share[11], null);
  assert.equal(w.share[12], 10);
  const low = itemWeekly({ base: flat(20, 7), brands: { a: flat(20, 1) } }, T);
  assert.equal(low.share[19], null);
});

test("人気指数の基準は、検索がほぼ無い年を飛ばす", () => {
  const base = [...flat(52, 0), ...flat(52, 10), ...flat(52, 20)];
  assert.deepEqual(popularityBase(base, 3, 0.25), { start: 26, value: 5 }); // 13週ずつずらし、平均が下限3以上になった最初の位置
  const w = itemWeekly({ base, brands: { a: flat(156, 0) } }, T);
  assert.equal(w.pop[0], null);
  assert.equal(w.pop[155], 400);
});

test("前年比は直近13週と1年前の同じ13週の比", () => {
  const base = [...flat(65, 10), ...flat(52, 12)];
  const s = { base, brands: { a: flat(117, 1) } };
  const sum = itemSummary(s, itemWeekly(s, T), T);
  assert.equal(sum.yoy, 20);
  assert.equal(sum.prev, 10);
  assert.equal(sum.now, 8.3);
});

test("店の値が欠けた週は合計しない", () => {
  assert.deepEqual(brandTotal({ a: [1, 2], b: [3, null] }), [4, null]);
});

test("分位", () => {
  const s = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.equal(percentile(s, 50), 5);
  assert.equal(percentileRank(s, 5), 45.5);
});
