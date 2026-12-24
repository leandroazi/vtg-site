/* Campos de data e de horário próprios (Área médica e formulário de agendamento do site).
   Data: digita-se dd/mm/aaaa (a barra entra sozinha) ou escolhe-se no calendário.
   Horário: digita-se hh:mm (os dois pontos entram sozinhos) ou escolhe-se a hora e depois os minutos.
   Substituem os seletores nativos do navegador, que variam entre Chrome, Safari e Firefox. A data devolve .value em
   AAAA-MM-DD e o horário em HH:MM, como os nativos, e disparam "change" quando o valor válido muda. */
(function () {
  "use strict";
  var Med = window.Med = window.Med || {}, U = Med.U || (window.AlineAPI && window.AlineAPI.util);
  /* fora da Área médica não há Med.h nem Med.icon: usa versões mínimas daqui */
  function add(el, c) { if (c == null || c === false) return; if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; } el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }
  var h = Med.h || function (tag, attrs) {
    var el = document.createElement(tag), k, v;
    if (attrs) for (k in attrs) { v = attrs[k]; if (v == null || v === false) continue; if (k === "class") el.className = v; else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v); else if (v === true) el.setAttribute(k, ""); else el.setAttribute(k, v); }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  };
  var PATHS = { "calendar-event": '<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M16 3v4M8 3v4M4 11h16M8 15h2v2H8z"/>', "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>', "chevron-left": '<path d="M15 6l-6 6l6 6"/>', "chevron-right": '<path d="M9 6l6 6l-6 6"/>' };
  var icon = Med.icon || function (name) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.6"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false"); s.setAttribute("class", "m-ico"); s.innerHTML = PATHS[name] || ""; return s;
  };
  var MESES = U.MONTHS, DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  var cur = null; /* seletor aberto */

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoOf(y, m, d) { return y + "-" + pad(m + 1) + "-" + pad(d); }
  function okDate(y, m, d) { var t = new Date(Date.UTC(y, m, d)); return y >= 1900 && y <= 2100 && t.getUTCFullYear() === y && t.getUTCMonth() === m && t.getUTCDate() === d; }
  function parseBR(s) { var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); return m && okDate(+m[3], +m[2] - 1, +m[1]) ? isoOf(+m[3], +m[2] - 1, +m[1]) : ""; }
  function fmtBR(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; }
  function mask(raw) { var d = String(raw).replace(/\D/g, "").slice(0, 8), o = d.slice(0, 2); if (d.length > 2) o += "/" + d.slice(2, 4); if (d.length > 4) o += "/" + d.slice(4); return o; }
  function lastDay(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
  function fine() { return !!(window.matchMedia && window.matchMedia("(pointer: fine)").matches); }
  function longPt(iso) { return U.fmtLong(iso); }

  /* ---------------- campo ---------------- */
  function dateField(o) {
    o = o || {};
    var val = "", min = o.min || "", max = o.max || "";
    var inp = h("input", { type: "text", inputmode: "numeric", placeholder: "dd/mm/aaaa", maxlength: "10", autocomplete: "off", class: o.cls, name: o.name, id: o.id, "aria-haspopup": "dialog", "aria-expanded": "false" });
    var btn = h("button", { type: "button", class: "m-date__btn", "aria-label": "Abrir o calendário", title: "Abrir o calendário" }, icon("calendar-event"));
    var box = h("div", { class: "m-date__box" }, inp, btn), err = h("small", { class: "m-date__err", role: "alert", hidden: true });
    var el = h("div", { class: "m-date" }, box, err);
    var inst = { el: el, box: box, inp: inp, btn: btn, birth: !!o.birth, val: function () { return val; }, min: function () { return min; }, max: function () { return max; } };

    function inRange(iso) { return (!min || iso >= min) && (!max || iso <= max); }
    function rangeMsg() { return min && max ? "Escolha uma data entre " + fmtBR(min) + " e " + fmtBR(max) + "." : (max ? "A data não pode ser depois de " + fmtBR(max) + "." : "A data não pode ser antes de " + fmtBR(min) + "."); }
    function setErr(msg) { err.hidden = !msg; err.textContent = msg || ""; inp.setAttribute("aria-invalid", msg ? "true" : "false"); el.classList.toggle("is-bad", !!msg); }
    function fire() { el.dispatchEvent(new Event("change", { bubbles: true })); }
    function sync() { if (cur && cur.inst === inst) { var p = /^(\d{4})-(\d{2})/.exec(val); if (p) { cur.y = +p[1]; cur.m = +p[2] - 1; cur.view = "days"; } cur.focus = ""; render(); } }

    inst.commit = function (iso) { var changed = iso !== val; val = iso; inp.value = fmtBR(iso); setErr(""); if (changed) fire(); };

    inp.addEventListener("input", function () {
      var m = mask(inp.value), had = val; if (m !== inp.value) inp.value = m;
      if (m.length === 10) {
        var iso = parseBR(m);
        if (!iso) { val = ""; setErr("Essa data não existe. Confira o dia e o mês."); }
        else if (!inRange(iso)) { val = ""; setErr(rangeMsg()); }
        else { val = iso; setErr(""); if (iso !== had) fire(); sync(); return; }
        if (had) fire();
      } else {
        val = ""; setErr("");
        if (had) fire();
      }
      if (cur && cur.inst === inst) render();
    });
    inp.addEventListener("blur", function () { if (inp.value && inp.value.length < 10 && !(cur && cur.inst === inst)) setErr("Digite a data completa, como 24/12/2026."); });
    inp.addEventListener("click", function () { if (fine() && !inp.disabled) openPicker(inst, false); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || (e.altKey && e.key === "ArrowUp")) { e.preventDefault(); openPicker(inst, true); }
      else if (e.key === "Enter" && cur && cur.inst === inst) { e.preventDefault(); closePicker(false); }
      else if (e.key === "Tab" && cur && cur.inst === inst) closePicker(false);
    });
    btn.addEventListener("click", function () { if (cur && cur.inst === inst) closePicker(true); else openPicker(inst, true); });

    Object.defineProperties(el, {
      value: { configurable: true, get: function () { return val; }, set: function (v) { v = String(v || ""); val = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""; inp.value = fmtBR(val); setErr(""); sync(); } },
      min: { configurable: true, get: function () { return min; }, set: function (v) { min = v || ""; } },
      max: { configurable: true, get: function () { return max; }, set: function (v) { max = v || ""; } },
      id: { configurable: true, get: function () { return inp.id; }, set: function (v) { inp.id = v; } },
      disabled: { configurable: true, get: function () { return inp.disabled; }, set: function (v) { inp.disabled = !!v; btn.disabled = !!v; } },
      required: { configurable: true, get: function () { return inp.required; }, set: function (v) { inp.required = !!v; } }
    });
    el.focus = function () { inp.focus(); };
    if (o.value) el.value = o.value;
    inst.clear = function () { inst.commit(""); };
    return el;
  }

  /* ---------------- calendário ---------------- */
  function openPicker(inst, focusDay) {
    if (cur && cur.inst === inst) { if (focusDay) focusSel(); return; }
    closePicker(false);
    var today = U.todayISO(), v = inst.val(), base = v || today, min = inst.min(), max = inst.max();
    if (!v) { if (max && base > max) base = max; if (min && base < min) base = min; }
    var p = /^(\d{4})-(\d{2})/.exec(base);
    var s = cur = { inst: inst, view: (!v && inst.birth) ? "years" : "days", y: +p[1], m: +p[2] - 1, page: 0, focus: "", pop: h("div", { class: "m-dp", role: "dialog", "aria-label": "Escolher data" }), timer: 0 };
    s.page = s.y - (s.y % 12);
    mount(s, inst);
    render();
    if (focusDay) focusSel();
  }
  /* liga o seletor (data ou horário) à página: fecha ao clicar fora, Esc, rolagem e troca de tela */
  function mount(s, inst) {
    document.body.appendChild(s.pop);
    inst.btn.setAttribute("aria-expanded", "true"); inst.inp.setAttribute("aria-expanded", "true");
    s.onDown = function (e) { if (!s.pop.contains(e.target) && !inst.el.contains(e.target)) closePicker(false); };
    s.onKey = function (e) {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); closePicker(true); }
      else if (e.key === "Tab" && s.pop.contains(document.activeElement)) {
        var f = [].slice.call(s.pop.querySelectorAll("button:not([disabled]):not([tabindex='-1'])")); if (!f.length) return;
        var i = f.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
        e.preventDefault(); f[n].focus();
      }
    };
    s.onMove = function () { place(); };
    s.onHash = function () { closePicker(false); };
    document.addEventListener("mousedown", s.onDown, true); window.addEventListener("keydown", s.onKey, true);
    window.addEventListener("resize", s.onMove); window.addEventListener("scroll", s.onMove, true); window.addEventListener("hashchange", s.onHash);
    s.timer = setInterval(function () { if (!document.body.contains(inst.el)) closePicker(false); }, 400);
  }
  function closePicker(refocus) {
    var s = cur; if (!s) return; cur = null;
    clearInterval(s.timer); document.removeEventListener("mousedown", s.onDown, true); window.removeEventListener("keydown", s.onKey, true);
    window.removeEventListener("resize", s.onMove); window.removeEventListener("scroll", s.onMove, true); window.removeEventListener("hashchange", s.onHash);
    s.pop.remove(); s.inst.btn.setAttribute("aria-expanded", "false"); s.inst.inp.setAttribute("aria-expanded", "false");
    if (refocus && document.body.contains(s.inst.el)) s.inst.inp.focus();
  }
  function focusSel() { var s = cur; if (!s) return; var b = s.pop.querySelector('[tabindex="0"]') || s.pop.querySelector("button:not([disabled])"); if (b) b.focus(); }
  function place() {
    var s = cur; if (!s) return;
    if (!document.body.contains(s.inst.el)) { closePicker(false); return; }
    var r = s.inst.box.getBoundingClientRect(), pw = Math.min(s.w || 304, window.innerWidth - 16); s.pop.style.width = pw + "px";
    var ph = s.pop.offsetHeight, left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8)), top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) { var up = r.top - ph - 6; top = up >= 8 ? up : Math.max(8, window.innerHeight - ph - 8); }
    s.pop.style.left = left + "px"; s.pop.style.top = top + "px";
  }
  function pick(iso) { var s = cur; if (!s) return; var inst = s.inst; inst.commit(iso); closePicker(fine()); }
  function goFocus(iso) {
    var s = cur; if (!s) return; var min = s.inst.min(), max = s.inst.max();
    if (min && iso < min) iso = min; if (max && iso > max) iso = max;
    s.y = +iso.slice(0, 4); s.m = +iso.slice(5, 7) - 1; s.focus = iso; render();
    var b = s.pop.querySelector('[data-iso="' + iso + '"]'); if (b) b.focus();
  }

  function navBtn(dir, dis, fn, label) {
    return h("button", { type: "button", class: "m-dp__nav", "aria-label": label, disabled: dis, onclick: fn }, icon(dir < 0 ? "chevron-left" : "chevron-right"));
  }
  function render() {
    var s = cur; if (!s) return;
    if (s.kind === "time") { renderTime(); return; }
    var inst = s.inst, pop = s.pop, today = U.todayISO(), val = inst.val(), min = inst.min(), max = inst.max(), title, onPrev, onNext, prevDis, nextDis, onTitle = null, body;
    var minY = min ? +min.slice(0, 4) : 0, maxY = max ? +max.slice(0, 4) : 9999;
    pop.innerHTML = "";
    if (s.view === "days") {
      title = U.cap(MESES[s.m]) + " de " + s.y; onTitle = function () { s.view = "months"; render(); };
      prevDis = !!min && isoOf(s.y, s.m, 1) <= min; nextDis = !!max && isoOf(s.y, s.m, lastDay(s.y, s.m)) >= max;
      onPrev = function () { var d = new Date(Date.UTC(s.y, s.m - 1, 1)); s.y = d.getUTCFullYear(); s.m = d.getUTCMonth(); s.focus = ""; render(); };
      onNext = function () { var d = new Date(Date.UTC(s.y, s.m + 1, 1)); s.y = d.getUTCFullYear(); s.m = d.getUTCMonth(); s.focus = ""; render(); };
      var first = new Date(Date.UTC(s.y, s.m, 1)).getUTCDay(), n = lastDay(s.y, s.m), ms = isoOf(s.y, s.m, 1), me = isoOf(s.y, s.m, n), tab = s.focus;
      if (!tab || tab < ms || tab > me) tab = (val >= ms && val <= me && val) ? val : (today >= ms && today <= me ? today : "");
      if (!tab) for (var q = 1; q <= n; q++) { var c = isoOf(s.y, s.m, q); if ((!min || c >= min) && (!max || c <= max)) { tab = c; break; } }
      var cells = DOW.map(function (d) { return h("span", { class: "m-dp__dow", "aria-hidden": "true" }, d); });
      for (var i = 0; i < 42; i++) {
        var d = i - first + 1;
        if (d < 1 || d > n) { cells.push(h("span", { class: "m-dp__e" })); continue; }
        (function (iso, d) {
          var dis = !!((min && iso < min) || (max && iso > max));
          cells.push(h("button", { type: "button", class: "m-dp__d" + (iso === val ? " is-sel" : "") + (iso === today ? " is-today" : ""), "data-iso": iso, disabled: dis, tabindex: iso === tab ? "0" : "-1", "aria-label": longPt(iso), "aria-pressed": String(iso === val), onclick: function () { pick(iso); } }, String(d)));
        })(isoOf(s.y, s.m, d), d);
      }
      body = h("div", { class: "m-dp__grid", role: "group", "aria-label": title });
      cells.forEach(function (c) { body.appendChild(c); });
      body.addEventListener("keydown", function (e) {
        var a = document.activeElement, iso = a && a.getAttribute && a.getAttribute("data-iso"); if (!iso) return;
        var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (step) { e.preventDefault(); goFocus(U.addDays(iso, step)); }
        else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); var dd = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + (e.key === "PageUp" ? -1 : 1), 1)); goFocus(isoOf(dd.getUTCFullYear(), dd.getUTCMonth(), Math.min(+iso.slice(8, 10), lastDay(dd.getUTCFullYear(), dd.getUTCMonth())))); }
        else if (e.key === "Home") { e.preventDefault(); goFocus(U.addDays(iso, -((U.weekday(iso)) % 7))); }
        else if (e.key === "End") { e.preventDefault(); goFocus(U.addDays(iso, 6 - U.weekday(iso))); }
      });
    } else if (s.view === "months") {
      title = String(s.y); onTitle = function () { s.page = s.y - (s.y % 12); s.view = "years"; render(); };
      prevDis = s.y <= minY; nextDis = s.y >= maxY;
      onPrev = function () { s.y--; render(); }; onNext = function () { s.y++; render(); };
      body = h("div", { class: "m-dp__pick" });
      MESES.forEach(function (nm, i) {
        var a = isoOf(s.y, i, 1), z = isoOf(s.y, i, lastDay(s.y, i)), dis = !!((min && z < min) || (max && a > max)), selM = val && val.slice(0, 7) === a.slice(0, 7);
        body.appendChild(h("button", { type: "button", class: "m-dp__m" + (selM ? " is-sel" : ""), disabled: dis, onclick: function () { s.m = i; s.view = "days"; s.focus = ""; render(); } }, U.cap(nm.slice(0, 3))));
      });
    } else {
      title = s.page + " a " + (s.page + 11);
      prevDis = s.page <= minY; nextDis = s.page + 11 >= maxY;
      onPrev = function () { s.page -= 12; render(); }; onNext = function () { s.page += 12; render(); };
      body = h("div", { class: "m-dp__pick" });
      for (var k = 0; k < 12; k++) (function (yr) {
        var dis = yr < minY || yr > maxY;
        body.appendChild(h("button", { type: "button", class: "m-dp__m" + (val && +val.slice(0, 4) === yr ? " is-sel" : ""), disabled: dis, onclick: function () { s.y = yr; s.view = "months"; render(); } }, String(yr)));
      })(s.page + k);
    }
    pop.appendChild(h("div", { class: "m-dp__head" }, navBtn(-1, prevDis, onPrev, s.view === "days" ? "Mês anterior" : (s.view === "months" ? "Ano anterior" : "Anos anteriores")),
      onTitle ? h("button", { type: "button", class: "m-dp__title", onclick: onTitle, "aria-label": title + ". Trocar mês ou ano" }, title) : h("span", { class: "m-dp__title m-dp__title--static" }, title),
      navBtn(1, nextDis, onNext, s.view === "days" ? "Próximo mês" : (s.view === "months" ? "Próximo ano" : "Próximos anos"))));
    pop.appendChild(body);
    var todayOk = (!min || today >= min) && (!max || today <= max);
    pop.appendChild(h("div", { class: "m-dp__foot" },
      h("button", { type: "button", class: "m-dp__f", disabled: !todayOk, onclick: function () { pick(today); } }, "Hoje"),
      val ? h("button", { type: "button", class: "m-dp__f", onclick: function () { inst.clear(); closePicker(fine()); } }, "Limpar") : null,
      h("button", { type: "button", class: "m-dp__f m-dp__f--end", onclick: function () { closePicker(true); } }, "Fechar")));
    place();
  }

  /* ---------------- campo de horário ---------------- */
  function okTime(hh, mm) { return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59; }
  function parseHM(t) { var m = /^(\d{2}):(\d{2})$/.exec(t); return m && okTime(+m[1], +m[2]) ? t : ""; }
  /* 8 vira 08; os dois pontos entram depois do segundo dígito */
  function maskHM(raw) { var d = String(raw).replace(/\D/g, "").slice(0, 4); if (d.length && +d.charAt(0) > 2) d = "0" + d; d = d.slice(0, 4); return d.length > 2 ? d.slice(0, 2) + ":" + d.slice(2) : d; }

  function timeField(o) {
    o = o || {};
    var val = "", min = o.min || "", max = o.max || "", step = o.step ? Math.max(1, Math.round(+o.step / 60)) : 15;
    var inp = h("input", { type: "text", inputmode: "numeric", placeholder: "hh:mm", maxlength: "5", autocomplete: "off", class: o.cls, name: o.name, id: o.id, "aria-haspopup": "dialog", "aria-expanded": "false" });
    var btn = h("button", { type: "button", class: "m-date__btn", "aria-label": "Escolher o horário", title: "Escolher o horário" }, icon("clock"));
    var box = h("div", { class: "m-date__box" }, inp, btn), err = h("small", { class: "m-date__err", role: "alert", hidden: true });
    var el = h("div", { class: "m-date m-time" }, box, err);
    var inst = { el: el, box: box, inp: inp, btn: btn, kind: "time", val: function () { return val; }, min: function () { return min; }, max: function () { return max; }, step: function () { return step; } };

    function inRange(t) { return (!min || t >= min) && (!max || t <= max); }
    function rangeMsg() { return min && max ? "Escolha um horário entre " + min + " e " + max + "." : (max ? "O horário não pode ser depois de " + max + "." : "O horário não pode ser antes de " + min + "."); }
    function setErr(msg) { err.hidden = !msg; err.textContent = msg || ""; inp.setAttribute("aria-invalid", msg ? "true" : "false"); el.classList.toggle("is-bad", !!msg); }
    function fire() { el.dispatchEvent(new Event("change", { bubbles: true })); }
    function redraw() { if (cur && cur.inst === inst) renderTime(); }

    inst.commit = function (t) { var changed = t !== val; val = t; inp.value = t; setErr(""); if (changed) fire(); };
    inst.clear = function () { inst.commit(""); };

    inp.addEventListener("input", function () {
      var m = maskHM(inp.value), had = val; if (m !== inp.value) inp.value = m;
      if (m.length === 5) {
        var t = parseHM(m);
        if (!t) { val = ""; setErr("Esse horário não existe. Use horas de 00 a 23 e minutos de 00 a 59."); }
        else if (!inRange(t)) { val = ""; setErr(rangeMsg()); }
        else { val = t; setErr(""); if (t !== had) fire(); redraw(); return; }
        if (had) fire();
      } else {
        val = ""; setErr("");
        if (had) fire();
      }
      redraw();
    });
    inp.addEventListener("blur", function () { if (inp.value && inp.value.length < 5 && !(cur && cur.inst === inst)) setErr("Digite o horário completo, como 08:30."); });
    inp.addEventListener("click", function () { if (fine() && !inp.disabled) openTime(inst, false); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || (e.altKey && e.key === "ArrowUp")) { e.preventDefault(); openTime(inst, true); }
      else if (e.key === "Enter" && cur && cur.inst === inst) { e.preventDefault(); closePicker(false); }
      else if (e.key === "Tab" && cur && cur.inst === inst) closePicker(false);
    });
    btn.addEventListener("click", function () { if (cur && cur.inst === inst) closePicker(true); else openTime(inst, true); });

    Object.defineProperties(el, {
      value: { configurable: true, get: function () { return val; }, set: function (v) { v = String(v || "").slice(0, 5); val = parseHM(v); inp.value = val; setErr(""); redraw(); } },
      min: { configurable: true, get: function () { return min; }, set: function (v) { min = v || ""; } },
      max: { configurable: true, get: function () { return max; }, set: function (v) { max = v || ""; } },
      id: { configurable: true, get: function () { return inp.id; }, set: function (v) { inp.id = v; } },
      disabled: { configurable: true, get: function () { return inp.disabled; }, set: function (v) { inp.disabled = !!v; btn.disabled = !!v; } },
      required: { configurable: true, get: function () { return inp.required; }, set: function (v) { inp.required = !!v; } }
    });
    el.focus = function () { inp.focus(); };
    if (o.value) el.value = o.value;
    return el;
  }

  function openTime(inst, focusIt) {
    if (cur && cur.inst === inst) { if (focusIt) focusSel(); return; }
    closePicker(false);
    var s = cur = { kind: "time", inst: inst, view: "h", h: 0, w: 304, pop: h("div", { class: "m-dp m-dp--time", role: "dialog", "aria-label": "Escolher horário" }), timer: 0 };
    mount(s, inst);
    renderTime();
    if (focusIt) focusSel();
  }
  /* o horário na faixa permitida (min e max opcionais) */
  function timeOk(inst, t) { var min = inst.min(), max = inst.max(); return (!min || t >= min) && (!max || t <= max); }
  function hourOk(inst, hh) { var min = inst.min(), max = inst.max(); return (!min || pad(hh) + ":59" >= min) && (!max || pad(hh) + ":00" <= max); }
  function gridKeys(e, cols) {
    var a = document.activeElement, list = [].slice.call(e.currentTarget.querySelectorAll("button:not([disabled])")), i = list.indexOf(a); if (i < 0) return;
    var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key], n;
    if (d) n = i + d; else if (e.key === "Home") n = 0; else if (e.key === "End") n = list.length - 1; else return;
    e.preventDefault(); if (n >= 0 && n < list.length) { list.forEach(function (b) { b.tabIndex = -1; }); list[n].tabIndex = 0; list[n].focus(); }
  }
  function renderTime() {
    var s = cur; if (!s || s.kind !== "time") return;
    var inst = s.inst, pop = s.pop, val = inst.val(), selH = val ? +val.slice(0, 2) : -1, selM = val ? +val.slice(3, 5) : -1, step = inst.step(), body, title, left, cols;
    pop.innerHTML = "";
    if (s.view === "h") {
      title = "Hora"; cols = 6;
      var tabH = selH >= 0 && hourOk(inst, selH) ? selH : (hourOk(inst, 8) ? 8 : -1);
      for (var q = 0; q < 24 && tabH < 0; q++) if (hourOk(inst, q)) tabH = q;
      if (tabH < 0) tabH = 0;
      body = h("div", { class: "m-dp__pick m-dp__pick--6", role: "group", "aria-label": "Hora" });
      for (var i = 0; i < 24; i++) (function (hh) {
        body.appendChild(h("button", { type: "button", class: "m-dp__m m-dp__t" + (hh === selH ? " is-sel" : ""), disabled: !hourOk(inst, hh), tabindex: hh === tabH ? "0" : "-1", "aria-label": pad(hh) + " horas", "aria-pressed": String(hh === selH), onclick: function () { s.h = hh; s.view = "m"; renderTime(); focusSel(); } }, pad(hh)));
      })(i);
      left = h("span", { class: "m-dp__nav m-dp__nav--ghost", "aria-hidden": "true" });
    } else {
      title = pad(s.h) + " h · minutos"; cols = 4;
      var mins = []; for (var k = 0; k < 60; k += step) mins.push(k);
      var tabM = mins.indexOf(selM) > -1 && s.h === selH ? selM : (function () { for (var z = 0; z < mins.length; z++) if (timeOk(inst, pad(s.h) + ":" + pad(mins[z]))) return mins[z]; return mins[0]; })();
      body = h("div", { class: "m-dp__pick m-dp__pick--4", role: "group", "aria-label": "Minutos" });
      mins.forEach(function (mm) {
        var t = pad(s.h) + ":" + pad(mm);
        body.appendChild(h("button", { type: "button", class: "m-dp__m m-dp__t" + (t === val ? " is-sel" : ""), disabled: !timeOk(inst, t), tabindex: mm === tabM ? "0" : "-1", "aria-label": t.replace(":", " horas e ") + " minutos", "aria-pressed": String(t === val), onclick: function () { inst.commit(t); closePicker(fine()); } }, ":" + pad(mm)));
      });
      left = h("button", { type: "button", class: "m-dp__nav", "aria-label": "Voltar para as horas", onclick: function () { s.view = "h"; renderTime(); focusSel(); } }, icon("chevron-left"));
    }
    body.addEventListener("keydown", function (e) { gridKeys(e, cols); });
    pop.appendChild(h("div", { class: "m-dp__head" }, left, h("span", { class: "m-dp__title m-dp__title--static" }, title), h("span", { class: "m-dp__nav m-dp__nav--ghost", "aria-hidden": "true" })));
    pop.appendChild(body);
    pop.appendChild(h("div", { class: "m-dp__foot" },
      val ? h("button", { type: "button", class: "m-dp__f", onclick: function () { inst.clear(); closePicker(fine()); } }, "Limpar") : null,
      h("button", { type: "button", class: "m-dp__f m-dp__f--end", onclick: function () { closePicker(true); } }, "Fechar")));
    place();
  }

  Med.dateField = dateField;
  Med.timeField = timeField;
})();
