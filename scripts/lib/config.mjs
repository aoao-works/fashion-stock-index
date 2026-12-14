// 設定ファイルの読み込みと、食い違いの検査
import { readFileSync, readdirSync, existsSync } from "node:fs";

export const root = new URL("../../", import.meta.url);
export const at = p => new URL(p, root);
export const readJson = p => JSON.parse(readFileSync(at(p), "utf8"));

export function loadConfig() {
  const { categories, concepts } = readJson("config/concepts.json");
  const byId = Object.fromEntries(concepts.map(c => [c.id, c]));
  const markets = readdirSync(at("config/markets")).filter(f => f.endsWith(".json")).sort()
    .map(f => readJson("config/markets/" + f));
  const thresholds = readJson("config/thresholds.json");
  for (const m of markets) {
    for (const id of Object.keys(m.queries)) if (!byId[id]) throw new Error(`config/markets/${m.id}.json の「${id}」が concepts.json にありません`);
    for (const id of [...m.anchors.mass, ...m.anchors.niche]) if (!m.queries[id]) throw new Error(`${m.id} の目印「${id}」に検索語がありません`);
    if (!thresholds.markets[m.id]) throw new Error(`thresholds.json に ${m.id} がありません`);
    if (m.brands.list.length + 1 > 5) throw new Error(`${m.id}: 量販店は4つまで（銘柄の語と合わせて1回5語に収めるため）`);
  }
  for (const c of concepts) if (!categories[c.category]) throw new Error(`「${c.id}」の分類 ${c.category} がありません`);
  return { categories, concepts, byId, markets, thresholds };
}

// 取得したデータ（data/raw/{国}.json）。無ければ null
export const loadRaw = id => existsSync(at(`data/raw/${id}.json`)) ? readJson(`data/raw/${id}.json`) : null;
