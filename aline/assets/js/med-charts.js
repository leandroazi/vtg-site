/* Área médica · gráficos em SVG (sem bibliotecas). Cores validadas para daltonismo sobre o fundo creme. */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, NS = "http://www.w3.org/2000/svg";
  var C = { teal: "#008C9E", terra: "#C46B3A", lilac: "#8A74B8" };

  function s(tag, attrs, kids) {
    var el = document.createElementNS(NS, tag), k;
    for (k in (attrs || {})) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  function txt(x, y, str, cls, anchor) { var t = s("text", { x: x, y: y, class: cls || "", "text-anchor": anchor || "start" }); t.textContent = str; return t; }
  function nice(max) {
    if (!(max > 0)) return { max: 4, step: 1 };
    var p = Math.pow(10, Math.floor(Math.log10(max))), cands = [1, 2, 2.5, 5, 10], step = p;
    for (var k = 0; k < cands.length; k++) { step = cands[k] * p; if (max / step <= 5) break; }
    return { max: Math.ceil(max / step - 1e-9) * step, step: step };
  }
  function compact(v) { return v >= 10000 ? Math.round(v / 1000) + " mil" : (v >= 1000 ? String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : String(Math.round(v * 10) / 10).replace(".", ",")); }

  /* dica flutuante, única para a página */
  var tip = null;
  function tipEl() { if (!tip) { tip = h("div", { class: "m-tip", role: "tooltip", hidden: true }); document.body.appendChild(tip); } return tip; }
  function showTip(rows, x, y) {
    var t = tipEl(); t.innerHTML = "";
    rows.forEach(function (r, i) {
      if (typeof r === "string") { t.appendChild(h("div", { class: "m-tip__h" }, r)); return; }
      t.appendChild(h("div", { class: "m-tip__r" }, r.color ? h("i", { style: "background:" + r.color }) : null, h("strong", null, r.value), h("span", null, r.label || "")));
    });
    t.hidden = false;
    var b = t.getBoundingClientRect(), nx = Math.min(Math.max(8, x - b.width / 2), window.innerWidth - b.width - 8), ny = y - b.height - 12; if (ny < 8) ny = y + 18;
    t.style.left = nx + "px"; t.style.top = ny + "px";
  }
  function hideTip() { if (tip) tip.hidden = true; }
  function bindTip(el, rows, anchorFn) {
    function at(e) { var r = el.getBoundingClientRect(); var a = anchorFn ? anchorFn(r) : { x: r.left + r.width / 2, y: r.top }; return e && e.clientX != null && e.type !== "focus" ? { x: e.clientX, y: a.y } : a; }
    el.addEventListener("pointermove", function (e) { var p = at(e); showTip(rows, p.x, p.y); });
    el.addEventListener("pointerleave", hideTip); el.addEventListener("blur", hideTip);
    el.addEventListener("focus", function (e) { var p = at(e); showTip(rows, p.x, p.y); });
  }
  function responsive(host, draw) {
    var last = 0;
    function run() { var w = Math.floor(host.clientWidth); if (w < 80 || Math.abs(w - last) < 2) return; last = w; host.innerHTML = ""; host.appendChild(draw(w)); }
    if (window.ResizeObserver) { new ResizeObserver(function () { requestAnimationFrame(run); }).observe(host); }
    window.addEventListener("resize", run); setTimeout(run, 0);
    return host;
  }
  function barPath(x, y, w, hgt, r) {
    r = Math.min(r, hgt, w / 2); if (hgt <= 0) return "";
    return "M" + x + "," + (y + hgt) + "L" + x + "," + (y + r) + "Q" + x + "," + y + " " + (x + r) + "," + y + "L" + (x + w - r) + "," + y + "Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + r) + "L" + (x + w) + "," + (y + hgt) + "Z";
  }
  function frame(w, H, pad, max, fmt, ref) {
    var sc = nice(max), ih = H - pad.t - pad.b, iw = w - pad.l - pad.r, svg = s("svg", { width: w, height: H, viewBox: "0 0 " + w + " " + H, class: "m-svg", role: "group" }), n = Math.round(sc.max / sc.step);
    var y = function (v) { return pad.t + ih - (v / sc.max) * ih; };
    for (var i = 0; i <= n; i++) {
      var v = i * sc.step, yy = Math.round(y(v)) + .5;
      svg.appendChild(s("line", { x1: pad.l, x2: w - pad.r, y1: yy, y2: yy, class: i === 0 ? "m-axis" : "m-grid" }));
      svg.appendChild(txt(pad.l - 8, yy + 4, (fmt ? fmt(v, true) : compact(v)), "m-tick", "end"));
    }
    if (ref && ref.value > 0 && ref.value <= sc.max) {
      var ry = Math.round(y(ref.value)) + .5;
      svg.appendChild(s("line", { x1: pad.l, x2: w - pad.r, y1: ry, y2: ry, class: "m-ref" }));
      svg.appendChild(txt(w - pad.r, ry - 5, ref.label, "m-reflabel", "end"));
    }
    return { svg: svg, y: y, iw: iw, ih: ih, max: sc.max };
  }
  function labelStep(n, iw, lw) { return Math.max(1, Math.ceil(n * lw / iw)); }

  /* colunas: uma série (ou várias lado a lado) */
  function columns(o) {
    var host = h("div", { class: "m-chart" }), series = o.series || [{ name: o.name || "", color: o.color || C.teal }];
    return responsive(host, function (w) {
      var H = o.height || 220, pad = { l: o.fmtAxis ? 56 : 40, r: 8, t: o.values ? 22 : 12, b: 28 }, max = 0;
      o.data.forEach(function (d) { series.forEach(function (_, k) { max = Math.max(max, d.v[k] || 0); }); });
      if (o.ref) max = Math.max(max, o.ref.value);
      var f = frame(w, H, pad, max * 1.04, o.fmtAxis, o.ref), svg = f.svg, n = o.data.length, slot = f.iw / n, ns = series.length;
      var bw = Math.min(ns > 1 ? 18 : 24, (slot * 0.7) / ns - 2), group = bw * ns + (ns - 1) * 2, st = labelStep(n, f.iw, o.labelW || 34);
      o.data.forEach(function (d, i) {
        var cx = pad.l + slot * i + slot / 2, g = s("g", { class: "m-col", tabindex: 0, role: "img", "aria-label": d.tipHead + ": " + series.map(function (sr, k) { return sr.name + " " + (o.fmt ? o.fmt(d.v[k] || 0) : d.v[k]); }).join("; ") });
        series.forEach(function (sr, k) {
          var v = d.v[k] || 0, x = cx - group / 2 + k * (bw + 2), y = f.y(v), hh = f.y(0) - y;
          if (hh > 0) g.appendChild(s("path", { d: barPath(x, y, bw, hh, 4), fill: sr.color, class: "m-bar" }));
          if (o.values && v > 0 && n <= 14 && ns === 1) g.appendChild(txt(x + bw / 2, y - 6, o.fmt ? o.fmt(v) : compact(v), "m-val", "middle"));
        });
        g.appendChild(s("rect", { x: pad.l + slot * i, y: pad.t, width: slot, height: f.ih, fill: "transparent", class: "m-hit" }));
        if (i % st === 0) svg.appendChild(txt(cx, H - 8, d.label, "m-tick", "middle"));
        svg.appendChild(g);
        bindTip(g, [d.tipHead].concat(series.map(function (sr, k) { return { color: sr.color, value: o.fmt ? o.fmt(d.v[k] || 0) : d.v[k], label: sr.name }; })), function (r) { return { x: r.left + r.width / 2, y: r.top + Math.max(0, f.y(Math.max.apply(null, d.v.map(function (x) { return x || 0; }))) - pad.t) }; });
      });
      return svg;
    });
  }

  /* linha com área e linha-guia */
  function line(o) {
    var host = h("div", { class: "m-chart" }), color = o.color || C.teal;
    return responsive(host, function (w) {
      var H = o.height || 220, pad = { l: o.fmtAxis ? 56 : 40, r: 14, t: 14, b: 28 }, n = o.data.length, max = 0;
      o.data.forEach(function (d) { max = Math.max(max, d.v || 0); }); if (o.ref) max = Math.max(max, o.ref.value);
      var f = frame(w, H, pad, max * 1.08, o.fmtAxis, o.ref), svg = f.svg, xs = function (i) { return pad.l + (n === 1 ? f.iw / 2 : (f.iw * i) / (n - 1)); };
      var pts = o.data.map(function (d, i) { return [xs(i), f.y(d.v || 0)]; });
      if (n > 1) {
        svg.appendChild(s("path", { d: "M" + pts.map(function (p) { return p[0] + "," + p[1]; }).join("L") + "L" + pts[n - 1][0] + "," + f.y(0) + "L" + pts[0][0] + "," + f.y(0) + "Z", fill: color, opacity: .1 }));
        svg.appendChild(s("path", { d: "M" + pts.map(function (p) { return p[0] + "," + p[1]; }).join("L"), fill: "none", stroke: color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      }
      var st = labelStep(n, f.iw, o.labelW || 40);
      o.data.forEach(function (d, i) { if (i % st === 0 || i === n - 1 && (n - 1) % st === 0) svg.appendChild(txt(xs(i), H - 8, d.label, "m-tick", i === 0 && n > 2 ? "start" : (i === n - 1 && n > 2 ? "end" : "middle"))); });
      var last = pts[n - 1]; svg.appendChild(s("circle", { cx: last[0], cy: last[1], r: 4, fill: color, stroke: "var(--m-surface)", "stroke-width": 2 }));
      var cross = s("line", { x1: 0, x2: 0, y1: pad.t, y2: pad.t + f.ih, class: "m-cross", visibility: "hidden" }), dot = s("circle", { r: 5, fill: color, stroke: "var(--m-surface)", "stroke-width": 2, visibility: "hidden" });
      svg.appendChild(cross); svg.appendChild(dot);
      var hit = s("rect", { x: pad.l, y: pad.t, width: f.iw, height: f.ih, fill: "transparent", tabindex: 0, class: "m-hit", role: "img", "aria-label": o.title || "Gráfico de linha" }), cur = n - 1;
      function at(i, ev) {
        cur = Math.max(0, Math.min(n - 1, i)); var d = o.data[cur], px = xs(cur), py = f.y(d.v || 0), r = svg.getBoundingClientRect();
        cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("visibility", "visible"); dot.setAttribute("cx", px); dot.setAttribute("cy", py); dot.setAttribute("visibility", "visible");
        showTip([d.tipHead, { color: color, value: o.fmt ? o.fmt(d.v || 0) : d.v, label: o.name || "" }], r.left + px, r.top + py);
      }
      hit.addEventListener("pointermove", function (e) { var r = svg.getBoundingClientRect(); at(Math.round(((e.clientX - r.left - pad.l) / f.iw) * (n - 1)), e); });
      hit.addEventListener("pointerleave", function () { hideTip(); cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); });
      hit.addEventListener("focus", function () { at(cur); }); hit.addEventListener("blur", function () { hideTip(); cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); });
      hit.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") { e.preventDefault(); at(cur + 1); } if (e.key === "ArrowLeft") { e.preventDefault(); at(cur - 1); } });
      svg.appendChild(hit); return svg;
    });
  }

  /* barras horizontais: ranking ou ocupação */
  function hbars(o) {
    var host = h("div", { class: "m-chart m-chart--h" }), color = o.color || C.teal;
    return responsive(host, function (w) {
      var rowH = 34, H = o.data.length * rowH + 4, lw = Math.min(150, Math.round(w * 0.36)), vw = 52, max = o.max || Math.max.apply(null, o.data.map(function (d) { return d.value; }).concat([1])), iw = w - lw - vw - 6;
      var svg = s("svg", { width: w, height: H, viewBox: "0 0 " + w + " " + H, class: "m-svg", role: "group" });
      svg.appendChild(s("line", { x1: lw + .5, x2: lw + .5, y1: 0, y2: H, class: "m-axis" }));
      o.data.forEach(function (d, i) {
        var y = i * rowH + 8, bw = Math.max(d.value > 0 ? 3 : 0, (d.value / max) * iw), g = s("g", { class: "m-col", tabindex: 0, role: "img", "aria-label": d.label + ": " + (o.fmt ? o.fmt(d.value) : d.value) });
        var lab = d.label.length > Math.floor(lw / 6.6) ? d.label.slice(0, Math.floor(lw / 6.6) - 1) + "…" : d.label;
        g.appendChild(txt(lw - 10, y + 13, lab, "m-hl", "end"));
        if (bw > 0) g.appendChild(s("path", { d: "M" + (lw + 1) + "," + y + "H" + (lw + bw - 4) + "Q" + (lw + bw) + "," + y + " " + (lw + bw) + "," + (y + 4) + "V" + (y + 14) + "Q" + (lw + bw) + "," + (y + 18) + " " + (lw + bw - 4) + "," + (y + 18) + "H" + (lw + 1) + "Z", fill: d.color || color, class: "m-bar" }));
        g.appendChild(txt(lw + bw + 8, y + 14, o.fmt ? o.fmt(d.value) : compact(d.value), "m-val", "start"));
        g.appendChild(s("rect", { x: 0, y: i * rowH, width: w, height: rowH, fill: "transparent", class: "m-hit" }));
        svg.appendChild(g);
        bindTip(g, [d.label, { color: d.color || color, value: o.fmt ? o.fmt(d.value) : d.value, label: d.note || o.name || "" }]);
      });
      return svg;
    });
  }

  function legend(series) { return h("ul", { class: "m-legend" }, series.map(function (sr) { return h("li", null, h("i", { style: "background:" + sr.color }), sr.name); })); }

  /* cartão com gráfico e alternância para tabela */
  function chartCard(title, sub, chart, tbl, extra) {
    var showTable = false, body = h("div", { class: "m-chartcard__body" }, chart), tb = null;
    var toggle = h("button", { type: "button", class: "m-btn m-btn--xs", "aria-pressed": "false", onclick: function () {
      showTable = !showTable; toggle.setAttribute("aria-pressed", String(showTable)); toggle.querySelector("span").textContent = showTable ? "Ver gráfico" : "Ver tabela";
      body.innerHTML = ""; if (showTable) { tb = tb || Med.table(tbl.cols, tbl.rows, { label: title }); body.appendChild(tb); } else body.appendChild(chart);
    } }, h("span", null, "Ver tabela"));
    return Med.card(title, h("div", null, extra || null, body), { sub: sub, cls: "m-chartcard", actions: tbl ? toggle : null });
  }

  Med.charts = { C: C, columns: columns, line: line, hbars: hbars, legend: legend, card: chartCard, compact: compact };
})();
