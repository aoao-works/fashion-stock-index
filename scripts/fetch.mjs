// 国ごとに検索の週の値を取り、data/raw/{国}.json に保存する。使い方: node scripts/fetch.mjs [国ID...]
// 取得元は scripts/sources/ の中から環境変数 TRENDS_SOURCE で選ぶ（既定は Google トレンド公式 API）。
// 1銘柄につき「検索語」と「店名 検索語」を1回で取るので、同じ銘柄の語どうしは同じ物差しで比べられる。
import { writeFileSync, mkdirSync } from "node:fs";
import { loadConfig, at } from "./lib/config.mjs";

const { markets } = loadConfig();
const want = process.argv.slice(2);
const source = process.env.TRENDS_SOURCE || "google-trends-api";
const { fetchItem } = await import(`./sources/${source}.mjs`);
const wait = ms => new Promise(r => setTimeout(r, ms));

mkdirSync(at("data/raw"), { recursive: true });
for (const m of markets.filter(m => !want.length || want.includes(m.id))) {
  const out = { market: m.id, geo: m.geo, source, sample: false, fetched: new Date().toISOString().slice(0, 10), weeks: null, brandsMissing: [], series: {} };
  for (const [id, query] of Object.entries(m.queries)) {
    const terms = [query, ...m.brands.list.map(b => `${b.query} ${query}`)];
    const { weeks, values } = await fetchItem({ geo: m.geo, terms }); // values[k] は terms[k] の週ごとの値
    out.weeks ??= weeks;
    if (weeks.at(-1) !== out.weeks.at(-1) || weeks.length !== out.weeks.length) throw new Error(`${m.id}/${id} だけ週がずれています`);
    out.series[id] = { query, base: values[0], brands: Object.fromEntries(m.brands.list.map((b, k) => [b.id, values[k + 1]])) };
    console.log(`${m.id} ${id}: 直近 ${terms.map((_, k) => values[k].at(-1)).join(" / ")}`);
    await wait(Number(process.env.TRENDS_WAIT_MS ?? 2000));
  }
  writeFileSync(at(`data/raw/${m.id}.json`), JSON.stringify(out));
  console.log(`data/raw/${m.id}.json を保存: ${Object.keys(out.series).length}銘柄、${out.weeks.length}週`);
}
