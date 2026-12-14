// 開発用：日本だけの試作が取ったデータ（trends.json）を、このサイトの形（data/raw/jp.json）に直す。
// 使い方: node scripts/import-prototype.mjs <試作の data/trends.json のパス>
// 試作はGU・ユニクロの2店だけなので、しまむらは「無し」として記録し、ページには「開発用データ」と出す。
// 試作のファイルは読むだけで書き換えない。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { loadConfig, at } from "./lib/config.mjs";

const src = process.argv[2];
if (!src) throw new Error("試作の data/trends.json のパスを指定してください");
const T = JSON.parse(readFileSync(src, "utf8"));
const jp = loadConfig().markets.find(m => m.id === "jp");
const byQuery = Object.fromEntries(Object.entries(jp.queries).map(([id, q]) => [q, id]));

const out = { market: "jp", geo: "JP", source: "prototype-import", sample: true, fetched: T.取得日, weeks: T.週, brandsMissing: ["shimamura"], series: {} };
for (const [name, v] of Object.entries(T.銘柄)) {
  const id = byQuery[v.検索語];
  if (!id) { console.log(`対応する概念がないので飛ばす: ${name}（${v.検索語}）`); continue; }
  out.series[id] = { query: v.検索語, base: v.全体, brands: { gu: v.GU, uniqlo: v.ユニクロ } };
}
mkdirSync(at("data/raw"), { recursive: true });
writeFileSync(at("data/raw/jp.json"), JSON.stringify(out));
console.log(`data/raw/jp.json を保存（開発用）: ${Object.keys(out.series).length}銘柄、${out.weeks.length}週`);
