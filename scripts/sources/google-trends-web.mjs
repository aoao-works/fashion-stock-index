// Google トレンドのウェブ画面が使っている内部の取り方（非公式）。試しにデータを入れるとき用。
// 規約上は灰色なので、ここで取ったデータには trial の印を付け、公開用のビルド（build --public）には載せない。
// 断られたら（429）間を空けて数回だけやり直し、それでもだめなら止める（しつこく取りに行かない）。
const wait = ms => new Promise(r => setTimeout(r, ms));
let cookie = null;

async function session(geo) {
  const r = await fetch(`https://trends.google.com/trends/?geo=${geo}`);
  cookie = r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
}

async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: { cookie } });
    if (r.ok) { const t = await r.text(); return JSON.parse(t.slice(t.indexOf("{"))); }
    if (r.status !== 429) throw new Error(`${r.status} ${url.slice(0, 90)}`);
    console.log(`  混んでいると断られました。${30 * (i + 1)}秒待ちます`);
    await wait(30000 * (i + 1));
  }
  throw new Error("Google トレンドに何度も断られました。時間をおいて再実行してください");
}

export const trial = true;

export async function fetchItem({ geo, terms }) {
  if (!cookie) await session(geo);
  const req = { comparisonItem: terms.map(keyword => ({ keyword, geo, time: "today 5-y" })), category: 0, property: "" };
  const ex = await get("https://trends.google.com/trends/api/explore?hl=en-US&tz=0&req=" + encodeURIComponent(JSON.stringify(req)));
  const w = ex.widgets.find(w => w.id === "TIMESERIES");
  const d = await get(`https://trends.google.com/trends/api/widgetdata/multiline?hl=en-US&tz=0&req=${encodeURIComponent(JSON.stringify(w.request))}&token=${w.token}`);
  const rows = d.default.timelineData.filter(t => !t.isPartial); // 集計途中の今週は除く
  return {
    weeks: rows.map(t => new Date(Number(t.time) * 1000).toISOString().slice(0, 10)),
    values: terms.map((_, k) => rows.map(t => t.value[k])),
  };
}
