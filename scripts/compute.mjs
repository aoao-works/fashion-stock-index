// data/raw/{国}.json から指数と判定を計算し、data/public/{国}.json に書く。使い方: node scripts/compute.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { loadConfig, loadRaw, at } from "./lib/config.mjs";
import { itemWeekly, itemSummary, sortItems } from "./lib/stats.mjs";

const { markets, byId, thresholds } = loadConfig();
mkdirSync(at("data/public"), { recursive: true });

for (const m of markets) {
  const raw = loadRaw(m.id), t = thresholds.markets[m.id];
  if (!raw) { console.log(`${m.id}: データなし（node scripts/fetch.mjs ${m.id}）`); continue; }
  if (t.mass == null) { console.log(`${m.id}: 判定の線が未設定（node scripts/calibrate.mjs）`); continue; }
  const items = sortItems(Object.entries(raw.series).map(([id, s]) => {
    const weekly = itemWeekly(s, t);
    return { id, query: s.query, category: byId[id].category, gender: byId[id].gender, ...weekly, summary: itemSummary(s, weekly, t) };
  }));
  const missing = Object.keys(m.queries).filter(id => !raw.series[id]);
  // 目印の銘柄が、思った判定に入っているか（入っていなければ線の見直しの合図）
  for (const id of m.anchors.mass) { const it = items.find(i => i.id === id); if (it && it.summary.stage !== "mass") console.log(`  注意: 目印 ${id} が量産化に入っていません（${it.summary.now}%）`); }
  for (const id of m.anchors.niche) { const it = items.find(i => i.id === id); if (it && ["mass", "warming"].includes(it.summary.stage)) console.log(`  注意: 目印 ${id} が量産化側に入っています（${it.summary.now}%）`); }
  const out = {
    market: m.id, geo: m.geo, source: raw.source, sample: raw.sample, trial: !!raw.trial, fetched: raw.fetched, weeks: raw.weeks,
    brands: m.brands.list.map(b => ({ ...b, missing: raw.brandsMissing.includes(b.id) })),
    thresholds: t, missing, items,
  };
  writeFileSync(at(`data/public/${m.id}.json`), JSON.stringify(out));
  const count = items.reduce((c, i) => ({ ...c, [i.summary.stage]: (c[i.summary.stage] ?? 0) + 1 }), {});
  console.log(`data/public/${m.id}.json: ${items.length}銘柄（未取得 ${missing.length}）、${JSON.stringify(count)}`);
}
