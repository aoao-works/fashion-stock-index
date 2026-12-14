// 国ごとの判定の線を計算して config/thresholds.json に書く。使い方: node scripts/calibrate.mjs [--write]
// 基準国の線（人が決めたもの）が、基準国の過去3年の量産化率の分布で何パーセントの位置にあるかを求め、
// ほかの国では、その国の分布で同じ位置にある値を線にする。量販店の数が国で違っても、比べ方がそろう。
// --write を付けないと、計算結果を表示するだけで書き込まない。
import { writeFileSync } from "node:fs";
import { loadConfig, loadRaw, at } from "./lib/config.mjs";
import { itemWeekly, shareSamples, percentileRank, percentile } from "./lib/stats.mjs";

const { markets, thresholds } = loadConfig();
const samplesOf = (id, t) => { const raw = loadRaw(id); return raw && shareSamples(Object.values(raw.series).map(s => itemWeekly(s, t))); };

const ref = thresholds.markets[thresholds.reference];
const refSamples = samplesOf(thresholds.reference, ref);
if (!refSamples?.length) throw new Error(`基準国 ${thresholds.reference} のデータがありません`);
const pMass = percentileRank(refSamples, ref.mass), pWarm = percentileRank(refSamples, ref.warming);
console.log(`基準国 ${thresholds.reference}: 量産化 ${ref.mass}% は ${pMass} パーセントの位置、量産化しかけ ${ref.warming}% は ${pWarm} パーセントの位置（標本 ${refSamples.length}）`);
if (loadRaw(thresholds.reference).sample) console.log("  ※基準国のデータは開発用（店が足りない）。本番のデータで計算し直すこと");

const today = new Date().toISOString().slice(0, 10);
for (const m of markets) {
  const t = thresholds.markets[m.id];
  if (m.id === thresholds.reference || t.method !== "percentile") continue;
  const s = samplesOf(m.id, t);
  if (!s?.length) { console.log(`${m.id}: データがないので計算できません`); continue; }
  const mass = percentile(s, pMass), warming = percentile(s, pWarm);
  const rise = Math.round(warming * ref.rise / ref.warming * 10) / 10; // 増加の線は、しかけの線との比を基準国にそろえる
  console.log(`${m.id}: 量産化 ${mass}%、量産化しかけ ${warming}%、増加 ${rise}ポイント（標本 ${s.length}）`);
  Object.assign(t, { mass, warming, rise, percentiles: { mass: pMass, warming: pWarm }, updated: today, note: `${thresholds.reference} の線（${pMass}・${pWarm} パーセントの位置）に合わせて計算` });
}
if (process.argv.includes("--write")) { writeFileSync(at("config/thresholds.json"), JSON.stringify(thresholds, null, 2) + "\n"); console.log("config/thresholds.json に書き込みました"); }
