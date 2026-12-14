// 折れ線グラフ・期間の切り替え・銘柄の選択・マイ銘柄。数字と判定は HTML に入っている。
// マイ銘柄はこのブラウザの localStorage にだけ保存する（Cookie と違い、ページを開くたびにサーバーへ送られない）。
(() => {
  const D = JSON.parse(document.getElementById("fx-data").textContent);
  const NS = "http://www.w3.org/2000/svg";
  const byId = Object.fromEntries(D.items.map(i => [i.id, i]));
  const state = { weeks: 0, sel: D.items[0]?.id };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const ymd = iso => iso.split("-").map(Number);
  const fmtDate = iso => { const [y, m, d] = ymd(iso); return D.lang === "ja" ? `${y}/${m}/${d}` : `${MON[m - 1]} ${d}, ${y}`; };
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
  const fmtPop = v => v == null ? "—" : v >= 1000 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1);
  const fmtChg = v => v == null ? "—" : (v > 0 ? "▲+" : v < 0 ? "▼−" : "±") + Math.abs(v).toFixed(1) + "%";
  const fmtRate = v => v == null ? "—" : v.toFixed(1) + "%";
  const trim = v => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en-US") : String(+v.toFixed(1)));

  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const html = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let ctx;
  const textWidth = s => { ctx ??= document.createElement("canvas").getContext("2d"); ctx.font = "11px " + getComputedStyle(document.body).fontFamily; return ctx.measureText(s).width; };

  function linearTicks(lo, hi, count) {
    const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), e = raw / mag;
    const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
    const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, ticks = [];
    for (let v = a; v <= b + step / 1e6; v += step) ticks.push(+v.toFixed(10));
    return { lo: a, hi: b, ticks };
  }
  function logTicks(lo, hi) {
    const all = [];
    for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++) for (const m of [1, 2, 5]) all.push(m * 10 ** p);
    const inside = all.filter(v => v >= lo * 0.999 && v <= hi * 1.001);
    return inside.length > 6 ? inside.filter(v => /^1/.test(String(v))) : inside;
  }

  // 週の目盛り：長い期間は年、短い期間は2〜3か月ごと
  function timeTicks(weeks, i0, i1, narrow) {
    const out = [], years = (i1 - i0) / 52;
    for (let i = i0 + 1; i <= i1; i++) {
      const [y, m] = ymd(weeks[i]), [py, pm] = ymd(weeks[i - 1]);
      if (years > 1.5) { if (y !== py) out.push({ i, label: String(y) }); }
      else if (m !== pm && (m - 1) % (narrow ? 3 : 2) === 0) out.push({ i, label: D.lang === "ja" ? `${m}月` : MON[m - 1] });
    }
    return out;
  }

  // o: { h, axes, ref, refs:[{v,label}], zero, log, fmt, label, marker:{i,label} }
  function line(box, values, o) {
    box.replaceChildren();
    const n = values.length, i0 = state.weeks ? Math.max(0, n - state.weeks) : 0, i1 = n - 1;
    const pts = [];
    for (let i = i0; i <= i1; i++) pts.push({ i, v: values[i] });
    const ok = pts.filter(p => p.v != null);
    if (!ok.length) { box.append(html("p", "empty", D.L.tooFew)); return; }
    const w = Math.max(140, box.clientWidth), h = o.h;
    const wrap = html("div", "plot"); box.append(wrap);
    const svg = el("svg", { width: w, height: h, role: "img", "aria-label": o.label }, wrap);

    let lo = Math.min(...ok.map(p => p.v)), hi = Math.max(...ok.map(p => p.v));
    for (const r of o.refs ?? []) if (r.v != null) { lo = Math.min(lo, r.v); hi = Math.max(hi, r.v); }
    if (o.zero) lo = 0;
    const positive = ok.filter(p => p.v > 0).map(p => p.v);
    const useLog = o.log && positive.length && hi / Math.min(...positive) > 10;
    let ticks, y, mr = 0, mt = 6, mb = o.axes ? 22 : 2, ml = 0;
    if (useLog) {
      lo = Math.max(Math.min(...positive), hi / 1000);
      ticks = logTicks(lo, hi);
      const a = Math.log10(lo), b = Math.log10(hi);
      y = v => h - mb - (Math.log10(Math.max(v, lo)) - a) / (b - a || 1) * (h - mb - mt);
    } else {
      if (lo === hi) hi = lo + 1;
      const t = linearTicks(lo, hi, o.axes ? 4 : 2);
      if (o.axes) { lo = t.lo; hi = t.hi; }
      ticks = t.ticks.filter(v => v >= lo && v <= hi);
      y = v => h - mb - (v - lo) / (hi - lo) * (h - mb - mt);
    }
    if (o.axes) mr = Math.ceil(Math.max(...ticks.map(t => textWidth(o.fmt(t))), 20)) + 8;
    else if (o.refs?.length) mr = 26;
    const x = i => ml + (i1 === i0 ? 0 : (i - i0) / (i1 - i0)) * (w - ml - mr);

    if (o.axes) {
      // 目盛りは株価チャートのように右側に置く
      for (const t of ticks) {
        el("line", { class: "gl", x1: ml, x2: w - mr, y1: y(t), y2: y(t) }, svg);
        el("text", { class: "axis", x: w - mr + 6, y: y(t), dy: "0.32em" }, svg).textContent = o.fmt(t);
      }
      for (const t of timeTicks(D.weeks, i0, i1, w < 420)) {
        const px = x(t.i);
        if (px - ml < 14 || w - mr - px < 14) continue;
        el("text", { class: "axis", x: px, y: h - 5, "text-anchor": "middle" }, svg).textContent = t.label;
      }
    }
    for (const r of o.refs ?? []) {
      if (r.v == null) continue;
      el("line", { class: "refl", x1: ml, x2: w - mr, y1: y(r.v), y2: y(r.v) }, svg);
      if (r.label) el("text", { class: "reflab", x: ml + 2, y: y(r.v) - 4 }, svg).textContent = r.label;
      else if (!o.axes) el("text", { class: "reflab", x: w - mr + 4, y: y(r.v), dy: "0.32em" }, svg).textContent = trim(r.v);
    }
    if (o.marker && o.marker.i > i0) {
      const px = x(o.marker.i);
      el("line", { class: "refl", x1: px, x2: px, y1: mt, y2: h - mb }, svg);
      el("text", { class: "reflab", x: px + 3, y: mt + 9 }, svg).textContent = o.marker.label;
    }
    // 線と薄い面。値の無い週は途切れさせる
    let d = "", a = "", seg = [];
    const flush = () => {
      if (!seg.length) return;
      d += seg.map((p, k) => (k ? "L" : "M") + x(p.i).toFixed(1) + " " + y(p.v).toFixed(1)).join("");
      a += `M${x(seg[0].i).toFixed(1)} ${h - mb}` + seg.map(p => "L" + x(p.i).toFixed(1) + " " + y(p.v).toFixed(1)).join("") + `L${x(seg.at(-1).i).toFixed(1)} ${h - mb}Z`;
      seg = [];
    };
    for (const p of pts) { if (p.v == null) flush(); else seg.push(p); }
    flush();
    el("path", { class: "area", d: a }, svg);
    el("path", { class: "line", d }, svg);
    if (useLog && o.axes) { const s = html("p", "scalenote", D.L.logNote); wrap.append(s); }

    // 触れた週の値
    const guide = el("line", { class: "guide", y1: mt, y2: h - mb, style: "display:none" }, svg);
    const dot = el("circle", { class: "dot", r: 3.5, style: "display:none" }, svg);
    const tip = html("div", "tip"); tip.style.display = "none"; wrap.append(tip);
    const hit = el("rect", { class: "hit", x: ml, y: 0, width: Math.max(1, w - ml - mr), height: h }, svg);
    hit.addEventListener("pointermove", ev => {
      const r = svg.getBoundingClientRect(), px = ev.clientX - r.left;
      const i = Math.round(i0 + (px - ml) / Math.max(1, w - ml - mr) * (i1 - i0));
      const p = ok.reduce((b, q) => Math.abs(q.i - i) < Math.abs(b.i - i) ? q : b, ok[0]);
      const X = x(p.i), Y = y(p.v);
      for (const [k, v] of [["x1", X], ["x2", X]]) guide.setAttribute(k, v);
      guide.style.display = dot.style.display = tip.style.display = "";
      dot.setAttribute("cx", X); dot.setAttribute("cy", Y);
      tip.replaceChildren(html("span", null, fill(D.L.weekOf, { date: fmtDate(D.weeks[p.i]) }) + " "), html("b", null, o.fmt(p.v)));
      const tw = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(w - tw, X - tw / 2)) + "px";
      tip.style.top = Math.max(-8, Y - 32) + "px";
    });
    hit.addEventListener("pointerleave", () => { guide.style.display = dot.style.display = tip.style.display = "none"; });
  }

  function sparks() {
    for (const s of document.querySelectorAll(".spark")) {
      const it = byId[s.dataset.id];
      line(s, it.pop, { h: 50, refs: [{ v: 100 }], fmt: fmtPop, label: fill(D.L.trendOf, { name: it.name, what: D.L.pop }) });
    }
  }

  function detail() {
    const it = byId[state.sel];
    if (!it) return;
    document.getElementById("pick").value = it.id;
    for (const c of document.querySelectorAll(".cell")) c.setAttribute("aria-current", String(c.dataset.id === it.id));
    const st = document.getElementById("stats"), b = (t, v) => { const e = html("b", null, t); if (v) e.className = v > 0 ? "up" : "down"; return e; };
    const tag = html("span", "tag " + it.tone, it.stageLabel);
    st.replaceChildren(tag, `　${D.L.pop} `, b(fmtPop(it.s.pop)), `　${D.L.yoy} `, b(fmtChg(it.s.yoy), it.s.yoy), `　${D.L.share} `, b(fmtRate(it.s.now)),
      ` (${D.L.yearAgo} `, b(fmtRate(it.s.prev)), ")", `　${D.L.query}: `, b(it.query), ...(it.gender ? [`　${it.gender}`] : []));
    line(document.getElementById("c-pop"), it.pop, {
      h: 240, axes: true, log: true, refs: [{ v: 100 }], fmt: trim, label: fill(D.L.trendOf, { name: it.name, what: D.L.pop }),
      marker: it.baseStart ? { i: it.baseStart, label: D.L.base } : null,
    });
    line(document.getElementById("c-share"), it.share, {
      h: 240, axes: true, zero: true, fmt: v => trim(v) + "%", label: fill(D.L.trendOf, { name: it.name, what: D.L.share }),
      refs: [{ v: D.thr.mass, label: D.L.mass }, { v: D.thr.warming, label: D.L.warming }],
    });
  }

  // マイ銘柄：☆で選んだ銘柄を上にまとめる
  const KEY = "fx-mine-" + D.market;
  let mine = [];
  try { mine = JSON.parse(localStorage.getItem(KEY) || "[]").filter(id => byId[id]); } catch { mine = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* 保存できないブラウザでは、このページを開いている間だけ覚える */ } };
  function renderMine() {
    for (const s of document.querySelectorAll("[data-star]")) {
      const on = mine.includes(s.dataset.star), nm = byId[s.dataset.star].name;
      s.setAttribute("aria-pressed", String(on));
      s.setAttribute("aria-label", fill(on ? D.L.starOn : D.L.starOff, { name: nm }));
      s.textContent = on ? "★" : "☆";
    }
    const box = document.getElementById("mine-board"), note = document.getElementById("mine-summary");
    box.replaceChildren(...mine.map(id => document.querySelector(`#all-board .cell[data-id="${id}"]`).cloneNode(true)));
    box.hidden = !mine.length;
    if (!mine.length) { note.textContent = D.L.mineEmpty; return; }
    const pick = sts => { const n = mine.filter(id => sts.includes(byId[id].stage)).map(id => byId[id].name); return n.length ? n.join(D.L.listSep) : D.L.none; };
    const parts = fill(D.L.mineSummary, { n: mine.length, mass: "\u0000", early: "\u0001" }).split(/([\u0000\u0001])/);
    note.replaceChildren(...parts.map(p => p === "\u0000" ? html("b", "down", pick(["mass", "warming"])) : p === "\u0001" ? html("b", "up", pick(["early"])) : p));
    for (const sp of box.querySelectorAll(".spark")) { const it = byId[sp.dataset.id]; line(sp, it.pop, { h: 50, refs: [{ v: 100 }], fmt: fmtPop, label: fill(D.L.trendOf, { name: it.name, what: D.L.pop }) }); }
  }

  const all = () => { sparks(); detail(); renderMine(); };
  const select = (id, scroll) => { state.sel = id; detail(); if (scroll) document.getElementById("detail").scrollIntoView({ block: "start" }); };

  document.addEventListener("click", e => {
    const star = e.target.closest("[data-star]");
    if (star) {
      const id = star.dataset.star;
      mine = mine.includes(id) ? mine.filter(x => x !== id) : [...mine, id];
      save(); renderMine(); detail();
      return;
    }
    const a = e.target.closest("a[data-id]");
    if (a) { e.preventDefault(); select(a.dataset.id, true); }
  });
  document.getElementById("pick").addEventListener("change", e => select(e.target.value, false));
  document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(o => o.setAttribute("aria-pressed", String(o === b)));
    state.weeks = +b.dataset.weeks;
    all();
  }));
  let lastW = 0, timer;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (w === lastW) return;
    lastW = w; clearTimeout(timer); timer = setTimeout(all, 120);
  }).observe(document.querySelector(".fx"));
  all();
})();
