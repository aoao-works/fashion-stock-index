// data/public/{国}.json から静的サイトを dist/ に作る。使い方: node scripts/build.mjs
// --public を付けると、開発用データ（sample：試作から取り込んだもの）の国は「データなし」として作る（自動更新で公開するときに使う）。
// 非公式に取ったデータ（trial）は、注記を付けて公開する。
// ページは /{言語}/{国}/ 。言語も国も1つだけのときは、サイトの入口（/）にそのページを置く。数字と判定は HTML に書き出す（JavaScript なしでも読める）。グラフだけ assets/app.js が描く。
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { loadConfig, readJson, at } from "./lib/config.mjs";

const { categories, byId, markets, thresholds } = loadConfig();
const I18N = readJson("site/i18n.json");
const LANGS = Object.keys(I18N);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (iso, lang) => { const [y, m, d] = iso.split("-").map(Number); return lang === "ja" ? `${y}/${m}/${d}` : `${MON[m - 1]} ${d}, ${y}`; };
const fmtPop = v => v == null ? "—" : v >= 1000 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1);
const fmtChg = v => v == null ? "—" : (v > 0 ? "▲+" : v < 0 ? "▼−" : "±") + Math.abs(v).toFixed(1) + "%";
const fmtRate = v => v == null ? "—" : v.toFixed(1) + "%";
const TONE = { mass: "t-bad", warming: "t-warn", early: "t-ok" };
const tag = (st, L) => `<span class="tag ${TONE[st] ?? "t-muted"}">${esc(L.stages[st])}</span>`;

rmSync(at("dist"), { recursive: true, force: true });
mkdirSync(at("dist/assets"), { recursive: true });
const assets = {};
for (const f of ["app.js", "style.css"]) {
  const body = readFileSync(at("site/" + f));
  writeFileSync(at("dist/assets/" + f), body);
  assets[f] = `assets/${f}?v=${createHash("sha1").update(body).digest("hex").slice(0, 8)}`;
}

const PUBLIC = process.argv.includes("--public");
const SINGLE = LANGS.length === 1 && markets.length === 1;
const up = SINGLE ? "" : "../../"; // ページから見たサイトの入口
const data = Object.fromEntries(markets.map(m => {
  const d = existsSync(at(`data/public/${m.id}.json`)) ? readJson(`data/public/${m.id}.json`) : null;
  return [m.id, d && PUBLIC && d.sample ? null : d];
}));

function nav(L, lang, m) {
  if (SINGLE) return "";
  const mk = markets.length < 2 ? "" : markets.map(o => o.id === m.id ? `<b>${esc(o.name[lang])}</b>` : `<a href="../${o.id}/">${esc(o.name[lang])}</a>`).join("");
  const lg = LANGS.length < 2 ? "" : LANGS.map(l => l === lang ? `<b>${esc(I18N[l].langName)}</b>` : `<a href="../../${l}/${m.id}/" hreflang="${l}" lang="${l}">${esc(I18N[l].langName)}</a>`).join("");
  return `<nav class="switch"><span class="sw" aria-label="${esc(L.otherMarkets)}">${mk}</span><span class="sw" aria-label="${esc(L.otherLangs)}">${lg}</span></nav>`;
}

function notes(L, lang, m, D) {
  const t = D?.thresholds ?? thresholds.markets[m.id];
  const thresholdNote = t.mass == null ? L.thresholdPending : t.method === "manual" ? L.thresholdManual
    : fill(L.thresholdPercentile, { pm: t.percentiles?.mass, pw: t.percentiles?.warming });
  const v = {
    market: m.name[lang], brandEx: m.brands.list[0].name[lang], brands: m.brands.list.map(b => b.name[lang]).join(L.listSep),
    mass: t.mass ?? "—", warming: t.warming ?? "—", rise: t.rise ?? "—", earlyYoy: t.earlyYoy, minAvg: t.minAvg, thresholdNote,
  };
  const brands = m.brands.list.map(b => esc(b.name[lang]) + (D?.brands.find(x => x.id === b.id)?.missing ? esc(L.brandMissing) : "")).join(esc(L.listSep));
  const [gap, stop] = lang === "ja" ? ["　", "。"] : [". ", ". "];
  return `<section id="notes"><h2>${esc(L.method)}</h2><div class="notes">${L.notes.map(([h, b]) => `<p><b>${esc(h)}</b>${gap}${esc(fill(b, v))}</p>`).join("")}
<p><b>${esc(L.brands)}</b>${gap}${brands}${stop}${esc(fill(L.brandsRule, { rule: m.brands.rule[lang], date: m.brands.reviewed }))}</p></div>
<p class="cite">${esc(L.citation)}</p></section>`;
}

function page(lang, m) {
  const L = I18N[lang], D = data[m.id];
  const name = id => byId[id].name[lang];
  const head = `<!DOCTYPE html><html lang="${L.htmlLang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(L.siteName)} — ${esc(m.name[lang])}</title><meta name="description" content="${esc(L.description)}">
${LANGS.length > 1 ? LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="../../${l}/${m.id}/">`).join("") : ""}
<link rel="stylesheet" href="${up}${assets["style.css"]}"></head><body><main class="fx">`;
  const mast = date => `<header class="mast"><div class="mast-row"><h1>${esc(L.siteName)}</h1>${nav(L, lang, m)}</div>
<p class="date">${date ? esc(fill(L.weekOf, { date: fmtDate(date, lang) })) + " · " : ""}${esc(fill(L.sourceLine, { market: m.name[lang] }))}</p>`;

  if (!D) {
    return `${head}${mast(null)}<p class="banner">${esc(L.noData)}</p></header>
<section><h2>${esc(L.plannedItems)}</h2><ul class="planned">${Object.entries(m.queries).map(([id, q]) => `<li>${esc(name(id))} <span class="sub">${esc(q)}</span></li>`).join("")}</ul></section>
${notes(L, lang, m, null)}</main></body></html>`;
  }

  const items = D.items, week = D.weeks.at(-1);
  const names = sts => { const n = items.filter(i => sts.includes(i.summary.stage)).map(i => name(i.id)); return n.length ? n.join(L.listSep) : L.none; };
  const missingBrands = D.brands.filter(b => b.missing).map(b => b.name[lang]).join(L.listSep);
  const banner = D.sample ? `<p class="banner">${esc(fill(L.sampleBanner, { n: items.length, brands: missingBrands }))}</p>`
    : D.trial ? `<p class="banner">${esc(L.trialBanner)}</p>` : "";
  const lede = fill(esc(L.lede), { mass: `<b>${esc(names(["mass", "warming"]))}</b>`, early: `<b>${esc(names(["early"]))}</b>` });

  const cells = items.map(i => { const s = i.summary; return `<a class="cell" href="#detail" data-id="${i.id}" aria-label="${esc(fill(L.openDetail, { name: name(i.id) }))}">
<span class="top"><span class="nm">${esc(name(i.id))}</span>${tag(s.stage, L)}</span>
<span class="num">${fmtPop(s.pop)}</span>
<span class="sub">${esc(L.yoy)} <b>${fmtChg(s.yoy)}</b>　${esc(L.share)} <b>${fmtRate(s.now)}</b></span>
<span class="spark" data-id="${i.id}"></span></a>`; }).join("");

  const rows = items.map(i => { const s = i.summary, g = L.gender[byId[i.id].gender]; return `<tr data-id="${i.id}"><td><a href="#detail" data-id="${i.id}">${esc(name(i.id))}</a>${g ? ` <span class="sub">${esc(g)}</span>` : ""}</td>
<td>${esc(categories[i.category][lang])}</td><td class="r">${fmtPop(s.pop)}</td><td class="r">${fmtChg(s.yoy)}</td><td class="r">${fmtRate(s.now)}</td><td class="r">${fmtRate(s.prev)}</td><td>${tag(s.stage, L)}</td></tr>`; }).join("");

  // グラフ用（app.js が読む）
  const client = {
    lang, weeks: D.weeks, thr: { mass: D.thresholds.mass, warming: D.thresholds.warming },
    L: { pop: L.pop, share: L.share, yoy: L.yoy, yearAgo: L.yearAgo, query: L.query, tooFew: L.tooFew, logNote: L.logNote, weekOf: L.weekOf, base: L.base, trendOf: L.trendOf, mass: L.stages.mass, warming: L.stages.warming },
    items: items.map(i => ({ id: i.id, name: name(i.id), query: i.query, stage: i.summary.stage, stageLabel: L.stages[i.summary.stage], tone: TONE[i.summary.stage] ?? "t-muted",
      gender: L.gender[byId[i.id].gender], s: i.summary, baseStart: i.baseStart, pop: i.pop, share: i.share })),
  };

  return `${head}${mast(week)}${banner}<p class="lede">${lede}</p></header>
<section id="items"><div class="sechead"><h2>${esc(L.items)}</h2><div class="tabs" role="group" aria-label="${esc(L.range)}">
<button type="button" class="tab" data-weeks="52" aria-pressed="false">${esc(L.r1)}</button><button type="button" class="tab" data-weeks="156" aria-pressed="false">${esc(L.r3)}</button><button type="button" class="tab" data-weeks="0" aria-pressed="true">${esc(L.r5)}</button></div></div>
<div class="board">${cells}</div></section>
<section id="detail"><h2>${esc(L.detail)}</h2><div class="pickrow"><select id="pick" aria-label="${esc(L.items)}">${items.map(i => `<option value="${i.id}">${esc(name(i.id))}</option>`).join("")}</select><p class="sub" id="stats"></p></div>
<div class="two"><article><h3>${esc(L.pop)}</h3><div class="chart" id="c-pop"></div></article><article><h3>${esc(L.share)}</h3><div class="chart" id="c-share"></div></article></div></section>
<section id="list"><h2>${esc(L.list)}</h2><div class="scroll"><table><thead><tr><th>${esc(L.items)}</th><th>${esc(L.category)}</th><th class="r">${esc(L.pop)}</th><th class="r">${esc(L.yoy)}</th><th class="r">${esc(L.share)}</th><th class="r">${esc(L.yearAgo)}</th><th>${esc(L.stage)}</th></tr></thead><tbody>${rows}</tbody></table></div></section>
${notes(L, lang, m, D)}
<footer class="sub">${esc(fill(L.updated, { date: fmtDate(D.fetched, lang) }))}</footer></main>
<script type="application/json" id="fx-data">${JSON.stringify(client).replace(/</g, "\\u003c")}</script>
<script src="${up}${assets["app.js"]}" defer></script></body></html>`;
}

if (SINGLE) {
  writeFileSync(at("dist/index.html"), page(LANGS[0], markets[0]));
} else {
  const redirect = (to, title) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><meta http-equiv="refresh" content="0; url=${to}"><link rel="canonical" href="${to}"></head><body><a href="${to}">${esc(title)}</a></body></html>`;
  for (const lang of LANGS) {
    for (const m of markets) {
      mkdirSync(at(`dist/${lang}/${m.id}`), { recursive: true });
      writeFileSync(at(`dist/${lang}/${m.id}/index.html`), page(lang, m));
    }
    const home = markets.find(m => m.defaultLang === lang) ?? markets[0];
    writeFileSync(at(`dist/${lang}/index.html`), redirect(`${home.id}/`, I18N[lang].siteName));
  }
  // 入口：ブラウザの言語で振り分ける
  const first = LANGS.find(l => l !== "ja") ?? LANGS[0];
  writeFileSync(at("dist/index.html"), `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${LANGS.map(l => esc(I18N[l].siteName)).join(" / ")}</title>
<script>location.replace((navigator.languages||[navigator.language]).some(l=>/^ja/i.test(l))?"ja/":"${first}/")</script></head>
<body>${LANGS.map(l => `<p><a href="${l}/">${esc(I18N[l].siteName)}</a></p>`).join("")}</body></html>`);
}
writeFileSync(at("dist/.nojekyll"), "");
console.log(`dist/ を作成: ${LANGS.length}言語 × ${markets.length}か国（データあり: ${markets.filter(m => data[m.id]).map(m => m.id).join(", ") || "なし"}）`);
