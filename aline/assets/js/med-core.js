/* Área médica · núcleo: componentes, login, menu, rotas */
(function () {
  "use strict";
  var A = window.AlineAPI, U = A.util, D = window.MedDB, ICONS = window.ALINE_ICONS || {};
  var Med = window.Med = { A: A, U: U, D: D, user: null, views: {}, tickers: [] };
  var NS = "http://www.w3.org/2000/svg";

  /* ---------------- DOM ---------------- */
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function h(tag, attrs) {
    var el = document.createElement(tag), k, v;
    if (attrs) for (k in attrs) {
      v = attrs[k]; if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function icon(name, cls) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "1.6"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false"); s.setAttribute("class", "m-ico" + (cls ? " " + cls : ""));
    s.innerHTML = ICONS[name] || "";
    return s;
  }
  function btn(label, o) {
    o = o || {};
    return h("button", { type: o.type || "button", class: "m-btn " + (o.cls || ""), onclick: o.onclick, disabled: o.disabled, title: o.title, "aria-label": o.aria }, o.icon ? icon(o.icon) : null, label ? h("span", null, label) : null);
  }
  function empty(msg, ic) { return h("div", { class: "m-empty" }, icon(ic || "info"), h("p", null, msg)); }

  /* ---------------- formatação ---------------- */
  var BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  function money(n) { return BRL.format(n || 0); }
  function pct(x) { return (isFinite(x) ? Math.round(x * 100) : 0) + "%"; }
  function dur(ms) {
    if (ms == null || !isFinite(ms)) return "—";
    var m = Math.round(ms / 60000); if (m < 1) return "< 1 min"; if (m < 60) return m + " min";
    var hh = Math.floor(m / 60), mm = m % 60; return hh + "h" + (mm < 10 ? "0" : "") + mm;
  }
  function clock(ms) {
    ms = Math.max(0, ms); var s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    return (hh ? hh + ":" + (mm < 10 ? "0" : "") : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
  }
  function hm(iso) { if (!iso) return "—"; var d = new Date(iso); return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
  function dt(iso) { if (!iso) return "—"; return U.fmtShort(U.toISO(new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000))) + " · " + hm(iso); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function monthName(i) { return U.MONTHS[i]; }
  function firstName(n) { return String(n || "").replace(/^(Dra?\.)\s*/, "").split(" ")[0]; }
  function initials(n) { var p = String(n || "").replace(/^(Dra?\.)\s*/, "").split(" ").filter(Boolean); return ((p[0] || "")[0] || "") + ((p.length > 1 ? p[p.length - 1][0] : "") || ""); }

  var STATUS = {
    solicitada: ["A confirmar", "warn"], confirmada: ["Confirmada", "ok"], aguardando: ["Na recepção", "info"], atendimento: ["Em atendimento", "live"],
    realizada: ["Realizada", "done"], faltou: ["Faltou", "bad"], cancelada: ["Cancelada", "mute"]
  };
  function badge(status) { var s = STATUS[status] || [status, "mute"]; return h("span", { class: "m-badge m-badge--" + s[1] }, s[0]); }
  function chip(text, tone) { return h("span", { class: "m-badge m-badge--" + (tone || "mute") }, text); }

  /* ---------------- avisos e janelas ---------------- */
  var toastBox = null;
  function toast(msg, kind) {
    if (!toastBox) { toastBox = h("div", { class: "m-toasts", role: "status", "aria-live": "polite" }); document.body.appendChild(toastBox); }
    var t = h("div", { class: "m-toast" + (kind === "err" ? " m-toast--err" : "") }, icon(kind === "err" ? "alert-triangle" : "check"), h("span", null, msg));
    while (toastBox.children.length > 2) toastBox.firstChild.remove();
    toastBox.appendChild(t); setTimeout(function () { t.classList.add("is-out"); setTimeout(function () { t.remove(); }, 300); }, kind === "err" ? 6000 : 3200);
  }
  function err(e) { toast((e && (e.pt || (e.code && U.errMsg(e)))) || U.errMsg(e), "err"); }
  var openModals = [];
  function dialog(title, build, o) {
    o = o || {};
    var prev = document.activeElement, back = h("div", { class: "m-modal" }), box = h("div", { class: "m-modal__box" + (o.wide ? " m-modal__box--wide" : ""), role: "dialog", "aria-modal": "true", "aria-label": title });
    function close() { back.remove(); openModals.pop(); document.removeEventListener("keydown", key); if (prev && prev.focus) prev.focus(); if (o.onclose) o.onclose(); }
    function key(e) { if (e.key === "Escape" && openModals[openModals.length - 1] === close) close(); }
    openModals.push(close);
    box.appendChild(h("div", { class: "m-modal__head" }, h("h2", null, title), h("button", { type: "button", class: "m-iconbtn", "aria-label": "Fechar", onclick: close }, icon("x"))));
    var body = h("div", { class: "m-modal__body" }); box.appendChild(body);
    back.appendChild(box); back.addEventListener("mousedown", function (e) { if (e.target === back && !o.sticky) close(); });
    document.body.appendChild(back); document.addEventListener("keydown", key);
    build(body, close, box);
    var f = body.querySelector("input:not([type=hidden]),select,textarea,button.m-btn--primary"); if (f) setTimeout(function () { f.focus(); }, 30);
    return close;
  }
  function confirmBox(title, text, ok, label, danger) {
    dialog(title, function (b, close) {
      b.appendChild(h("p", { class: "m-modal__text" }, text));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Voltar", { onclick: close }), btn(label || "Confirmar", { cls: danger ? "m-btn--danger" : "m-btn--primary", onclick: function () { close(); ok(); } })));
    });
  }

  /* ---------------- formulários ---------------- */
  function field(label, control, hint, cls) {
    var id = "f" + Math.random().toString(36).slice(2, 8); if (control.setAttribute && !control.id) control.id = id;
    return h("div", { class: "m-field " + (cls || "") }, h("label", { for: control.id || id }, label), control, hint ? h("small", null, hint) : null);
  }
  function input(o) { o = o || {}; if (o.type === "date" && Med.dateField) return Med.dateField(o); if (o.type === "time" && Med.timeField) return Med.timeField(o); var el = h("input", { type: o.type || "text", name: o.name, value: o.value, placeholder: o.placeholder, required: o.required, autocomplete: o.autocomplete || "off", min: o.min, max: o.max, step: o.step, maxlength: o.maxlength, inputmode: o.inputmode, class: o.cls }); if (o.value != null) el.value = o.value; return el; }
  function select(options, value, o) {
    o = o || {};
    var el = h("select", { name: o.name, class: o.cls }, options.map(function (x) { var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x; return h("option", { value: v }, l); }));
    if (value != null) el.value = value; return el;
  }
  function textarea(o) { o = o || {}; var el = h("textarea", { rows: o.rows || 4, placeholder: o.placeholder, maxlength: o.maxlength || 4000 }); if (o.value) el.value = o.value; return el; }
  function seg(options, value, onchange) {
    var wrap = h("div", { class: "m-seg", role: "group" });
    options.forEach(function (o) {
      var b = h("button", { type: "button", "aria-pressed": String(o[0] === value), onclick: function () { value = o[0]; Array.prototype.forEach.call(wrap.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); }); onchange(value); } }, o[1]);
      wrap.appendChild(b);
    });
    return wrap;
  }

  /* ---------------- tabela e cartão ---------------- */
  function card(title, body, o) {
    o = o || {};
    return h("section", { class: "m-card " + (o.cls || "") }, (title || o.actions) ? h("header", { class: "m-card__head" }, h("div", null, h("h3", null, title), o.sub ? h("p", null, o.sub) : null), o.actions ? h("div", { class: "m-card__actions" }, o.actions) : null) : null, body);
  }
  function table(cols, rows, o) {
    o = o || {};
    var t = h("table", { class: "m-table " + (o.cls || "") }, h("thead", null, h("tr", null, cols.map(function (c) { return h("th", { scope: "col", class: c.num ? "is-num" : "" }, c.label); }))),
      h("tbody", null, rows.map(function (r) { return h("tr", o.rowClass ? { class: o.rowClass(r) } : null, cols.map(function (c) { var v = c.cell ? c.cell(r) : r[c.key]; return h("td", { class: c.num ? "is-num" : "", "data-label": c.label }, v); })); })));
    return h("div", { class: "m-tablewrap", tabindex: "0", role: "region", "aria-label": o.label || "Tabela" }, t);
  }
  function pageHead(title, sub, actions) { return h("header", { class: "m-pagehead" }, h("div", null, h("h1", null, title), sub ? h("p", null, sub) : null), actions ? h("div", { class: "m-pagehead__actions" }, actions) : null); }
  function kpi(label, value, o) {
    o = o || {};
    return h("div", { class: "m-kpi" + (o.cls ? " " + o.cls : "") }, h("span", { class: "m-kpi__ico" }, icon(o.icon || "chart-bar")), h("div", null, h("span", { class: "m-kpi__label" }, label), h("strong", { class: "m-kpi__value" }, value), o.note ? h("small", { class: "m-kpi__note" }, o.note) : null));
  }

  /* ---------------- impressão ---------------- */
  function printNode(node, wait) {
    var box = document.getElementById("m-print"); if (!box) { box = h("div", { id: "m-print" }); document.body.appendChild(box); }
    box.innerHTML = ""; box.appendChild(node); document.body.classList.add("is-printing");
    var done = function () { document.body.classList.remove("is-printing"); box.innerHTML = ""; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); setTimeout(function () { window.print(); }, wait || 60);
  }
  function download(name, text, mime) {
    var a = h("a", { href: URL.createObjectURL(new Blob([text], { type: mime || "text/plain;charset=utf-8" })), download: name }); document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  Object.assign(Med, { h: h, icon: icon, btn: btn, empty: empty, money: money, pct: pct, dur: dur, clock: clock, hm: hm, dt: dt, plural: plural, firstName: firstName, initials: initials, STATUS: STATUS, badge: badge, chip: chip, toast: toast, err: err, dialog: dialog, confirm: confirmBox, field: field, input: input, select: select, textarea: textarea, seg: seg, card: card, table: table, pageHead: pageHead, kpi: kpi, print: printNode, download: download, monthName: monthName });

  /* ---------------- perfis e menu ---------------- */
  function profile(u) { return !u ? "" : (u.role === "secretaria" ? "secretaria" : (u.admin ? "titular" : "parceiro")); }
  var NAV = [
    { id: "painel", label: "Painel", icon: "dashboard", who: ["titular", "parceiro", "secretaria"] },
    { id: "hoje", label: "Atendimento de hoje", icon: "stethoscope", who: ["titular", "parceiro", "secretaria"] },
    { id: "agenda", label: "Agenda", icon: "calendar-event", who: ["titular", "parceiro", "secretaria"] },
    { id: "pacientes", label: "Pacientes", icon: "users", who: ["titular", "parceiro", "secretaria"] },
    { id: "crm", label: "CRM", icon: "funnel", who: ["titular", "parceiro", "secretaria"], demoOnly: true },
    { id: "salas", label: "Salas", icon: "door", who: ["titular", "parceiro", "secretaria"] },
    { id: "financeiro", label: "Financeiro", icon: "wallet", who: ["titular", "secretaria"] },
    { id: "equipe", label: "Equipe e ajustes", icon: "settings", who: ["titular"] },
    { id: "manual", label: "Manual do sistema", icon: "book", who: ["titular", "parceiro", "secretaria"] }
  ];
  Med.profile = function () { return profile(Med.user); };
  Med.isDoctor = function () { return !!Med.user && Med.user.role === "medico"; };
  Med.can = function (what) {
    var p = Med.profile();
    return ({ clinical: p === "titular" || p === "parceiro", attend: p === "titular" || p === "parceiro", finance: p === "titular" || p === "secretaria", team: p === "titular", allDoctors: p !== "parceiro" })[what] || false;
  };
  Med.tick = function (fn, ms) { Med.tickers.push(setInterval(fn, ms || 1000)); };
  function clearTickers() { Med.tickers.forEach(clearInterval); Med.tickers = []; }

  /* ---------------- rotas ---------------- */
  var main = null, navEl = null, titleEl = null, current = "";
  function parse() { var p = (location.hash || "#/painel").replace(/^#\/?/, "").split("/"); return { id: p[0] || "painel", arg: p[1] || "", sub: p[2] || "" }; }
  Med.go = function (path) { if (location.hash === "#/" + path) route(); else location.hash = "#/" + path; };
  function route() {
    if (!Med.user || !main) return;
    var r = parse(), item = NAV.filter(function (n) { return n.id === r.id; })[0];
    if (r.id === "caixa") { location.replace("#/financeiro"); return; } /* endereço antigo */
    if (!item || item.who.indexOf(profile(Med.user)) < 0 || (item.demoOnly && A.mode !== "demo")) { location.replace("#/painel"); return; }
    clearTickers(); document.body.classList.remove("nav-open");
    current = r.id; Array.prototype.forEach.call(navEl.querySelectorAll("a"), function (a) { a.setAttribute("aria-current", a.dataset.id === r.id ? "page" : "false"); });
    document.title = item.label + " | Área médica";
    main.innerHTML = ""; main.appendChild(h("p", { class: "m-loading" }, "Carregando…")); main.scrollTop = 0; window.scrollTo(0, 0);
    var view = Med.views[r.id]; if (!view) { main.innerHTML = ""; main.appendChild(empty("Esta área está em preparação.")); return; }
    var token = {}; route.token = token;
    Promise.resolve().then(function () { return Med.can("finance") ? D.ensureFinance().then(function () { Med.autoCloseCheck(); }) : null; }).then(function () { return view(r, token); }).then(function (node) {
      if (route.token !== token) return; main.innerHTML = ""; if (node) main.appendChild(node); main.focus({ preventScroll: true }); if (Med.afterRoute) Med.afterRoute();
    }).catch(function (e) { if (window.console && !(e && e.pt)) console.error("Área médica:", e); if (route.token !== token) return; main.innerHTML = ""; main.appendChild(empty((e && (e.pt || U.errMsg(e))) || "Não foi possível carregar.", "alert-triangle")); });
  }
  /* fechamento automático da meia-noite: cria os fechamentos que faltam e avisa a médica titular */
  var pendingToast = false;
  Med.autoCloseCheck = function () {
    if (!Med.user || !Med.can("finance")) return [];
    var made = D.autoClose(), pend = D.pendingReviews().length;
    if (Med.profile() === "titular" && pend && (made.length || !pendingToast)) {
      pendingToast = true;
      Med.toast(made.length ? "O caixa de " + made.map(function (c) { return U.fmtShort(c.date).slice(0, 5); }).join(", ") + " foi encerrado automaticamente por falta de fechamento manual. Confira." : Med.plural(pend, "fechamento automático aguarda", "fechamentos automáticos aguardam") + " a sua conferência.");
    }
    Med.navBadge("financeiro", Med.profile() === "titular" ? pend : 0);
    return made;
  };
  Med.navBadge = function (id, n, title) {
    var a = navEl && navEl.querySelector('a[data-id="' + id + '"]'); if (!a) return;
    var b = a.querySelector(".m-nav__badge"); if (b) b.remove();
    if (n > 0) a.appendChild(h("span", { class: "m-nav__badge", title: title || "Fechamento de caixa aguardando conferência" }, String(n)));
  };
  Med.refresh = route;
  Med.stale = function (token) { return route.token !== token; };

  /* ---------------- login ---------------- */
  var root = document.getElementById("app");
  function logo() { return h("span", { class: "m-logo" }, h("span", { class: "mark m-logo__mark", "aria-hidden": "true" }), h("span", null, h("b", null, "Aline Souza"), h("small", null, "Área médica"))); }

  function loginScreen(msg) {
    clearTickers(); Med.user = null; root.innerHTML = ""; document.body.classList.remove("m-in");
    var mode = "medico", demo = A.mode === "demo";
    var f1 = input({ name: "crm", placeholder: "Ex.: 24197 BA", autocomplete: "username", inputmode: "text" }), f2 = input({ type: "password", name: "pass", autocomplete: "current-password" });
    var l1 = h("label", { for: "lg1" }, "CRM"), hint = h("small", { id: "lg-hint" }, "Número do CRM e estado, como no seu registro.");
    f1.id = "lg1"; f2.id = "lg2";
    var errBox = h("p", { class: "m-login__err", role: "alert" }, msg || "");
    var eye = h("button", { type: "button", class: "m-iconbtn m-login__eye", "aria-label": "Mostrar senha", onclick: function () { var t = f2.type === "password"; f2.type = t ? "text" : "password"; eye.setAttribute("aria-label", t ? "Ocultar senha" : "Mostrar senha"); eye.replaceChildren(icon(t ? "eye-off" : "eye")); } }, icon("eye"));
    function setMode(m) {
      mode = m; Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute("aria-selected", String(b.dataset.m === m)); });
      l1.textContent = m === "medico" ? "CRM" : "Primeiro e último nome";
      f1.placeholder = m === "medico" ? "Ex.: 24197 BA" : "Ex.: Mariana Lopes"; f1.autocomplete = "username"; f1.value = ""; f2.value = "";
      hint.textContent = m === "medico" ? "Número do CRM e estado, como no seu registro." : "Escreva o primeiro e o último nome, como foi cadastrado.";
      errBox.textContent = "";
    }
    var tabs = h("div", { class: "m-login__tabs", role: "tablist" },
      h("button", { type: "button", role: "tab", "data-m": "medico", "aria-selected": "true", onclick: function () { setMode("medico"); } }, icon("stethoscope"), "Médico(a)"),
      h("button", { type: "button", role: "tab", "data-m": "equipe", "aria-selected": "false", onclick: function () { setMode("equipe"); } }, icon("user"), "Equipe e secretaria"));
    var submit = btn("Entrar", { type: "submit", cls: "m-btn--primary m-btn--block", icon: "lock" });
    function enter(m, ident, pass) {
      try {
        var prof = D.login(m, ident, pass);
        A.signIn("", "", "", prof).then(function (u) { Med.user = u; start(); }).catch(function (e) { errBox.textContent = (e && (e.pt || U.errMsg(e))) || "Não foi possível entrar."; });
      } catch (e) { errBox.textContent = e.pt || "Não foi possível entrar."; f2.value = ""; f2.focus(); }
    }
    var form = h("form", { class: "m-login__form", novalidate: true, onsubmit: function (e) { e.preventDefault(); if (!f1.value.trim() || !f2.value) { errBox.textContent = "Preencha o acesso e a senha."; return; } enter(mode, f1.value, f2.value); } },
      h("div", { class: "m-field" }, l1, f1, hint), h("div", { class: "m-field" }, h("label", { for: "lg2" }, "Senha"), h("div", { class: "m-login__pass" }, f2, eye)), errBox, submit);
    var demoBox = demo ? h("div", { class: "m-login__demo" }, h("p", null, h("b", null, "Modo demonstração. "), "Todos os dados são fictícios e ficam só neste navegador. Para conhecer cada perfil:"),
      h("div", null,
        h("button", { type: "button", onclick: function () { enter("medico", "24197 BA", "demo2026"); } }, icon("stethoscope"), h("span", null, h("b", null, "Dra. Aline Souza"), h("small", null, "médica titular · vê tudo"))),
        h("button", { type: "button", onclick: function () { enter("medico", "11111 BA", "demo2026"); } }, icon("id-badge"), h("span", null, h("b", null, "Dr. Tiago Barreto"), h("small", null, "médico parceiro · só os próprios pacientes"))),
        h("button", { type: "button", onclick: function () { enter("equipe", "Mariana Lopes", "demo2026"); } }, icon("user"), h("span", null, h("b", null, "Mariana Lopes"), h("small", null, "secretária · sem prontuário")))),
      h("p", { class: "m-login__small" }, "Nos acessos de teste a senha é ", h("code", null, "demo2026"), ".")) : h("p", { class: "m-login__small" }, "Acesso individual e pessoal. Não compartilhe sua senha.");
    root.appendChild(h("div", { class: "m-login" },
      h("div", { class: "m-login__side" }, logo(), h("div", null, h("h1", null, "Área médica"), h("p", null, "Agenda, atendimentos, pacientes, salas e financeiro do consultório, em um só lugar."), h("ul", null, ["Cronômetro de cada atendimento", "Prontuário restrito ao médico responsável", "Reserva de salas e financeiro"].map(function (t) { return h("li", null, icon("check"), t); }))), h("a", { class: "m-login__back", href: "index.html" }, icon("arrow-left"), "Voltar ao site")),
      h("div", { class: "m-login__main" }, h("div", { class: "m-login__card" }, h("h2", null, "Entrar"), tabs, form, demoBox))));
    document.title = "Entrar | Área médica"; setTimeout(function () { f1.focus(); }, 50);
  }

  /* ---------------- estrutura ---------------- */
  var idleTimer = null;
  function bumpIdle() { clearTimeout(idleTimer); if (!Med.user) return; idleTimer = setTimeout(function () { signOut("Sessão encerrada por inatividade. Entre de novo para continuar."); }, 20 * 60 * 1000); }
  function signOut(msg) { clearTimeout(idleTimer); openModals.slice().forEach(function (c) { c(); }); A.signOut().then(function () { Med.user = null; loginScreen(msg); location.hash = ""; }); }
  Med.signOut = signOut;

  function start() {
    clearTickers(); root.innerHTML = ""; document.body.classList.add("m-in");
    var p = profile(Med.user), items = NAV.filter(function (n) { return n.who.indexOf(p) > -1 && !(n.demoOnly && A.mode !== "demo"); });
    navEl = h("nav", { class: "m-nav", "aria-label": "Seções da área médica" }, items.map(function (n) { return h("a", { href: "#/" + n.id, "data-id": n.id, "aria-current": "false" }, icon(n.icon), h("span", null, n.label)); }));
    var roleLabel = p === "titular" ? "Médica titular" : (p === "parceiro" ? "Médico parceiro" : "Secretaria");
    var side = h("aside", { class: "m-side", id: "m-side" },
      logo(), navEl,
      h("div", { class: "m-user" }, h("span", { class: "m-user__av", "aria-hidden": "true" }, initials(Med.user.name)), h("div", null, h("b", null, Med.user.name), h("small", null, roleLabel + (Med.user.crm ? " · " + Med.user.crm : ""))),
        h("button", { type: "button", class: "m-iconbtn", "aria-label": "Sair da área médica", title: "Sair", onclick: function () { signOut(); } }, icon("logout"))));
    titleEl = h("span", { class: "m-top__date" }, U.fmtLongCap(U.todayISO()));
    var top = h("header", { class: "m-top" },
      h("button", { type: "button", class: "m-iconbtn m-top__menu", "aria-label": "Abrir menu", "aria-expanded": "false", onclick: function (e) { var o = document.body.classList.toggle("nav-open"); e.currentTarget.setAttribute("aria-expanded", String(o)); } }, icon("menu")),
      titleEl, h("span", { class: "m-top__sp" }),
      A.mode === "demo" ? h("span", { class: "m-demo", title: "Dados fictícios guardados só neste navegador" }, "Demonstração") : null,
      h("a", { class: "m-top__site", href: "index.html" }, icon("arrow-right"), "Ver o site"));
    main = h("main", { class: "m-main", id: "m-main", tabindex: "-1" });
    root.appendChild(h("div", { class: "m-app" }, side, h("div", { class: "m-col" }, top, main), h("div", { class: "m-scrim", onclick: function () { document.body.classList.remove("nav-open"); } })));
    ["click", "keydown", "pointerdown"].forEach(function (ev) { document.addEventListener(ev, bumpIdle, { passive: true }); }); bumpIdle();
    window.removeEventListener("hashchange", route); window.addEventListener("hashchange", route);
    if (!location.hash || location.hash === "#") location.replace("#/painel"); else route();
  }

  Med.boot = function () {
    if (!root) return;
    A.session().then(function (u) {
      if (u && u.id && (u.role === "medico" || u.role === "secretaria")) { Med.user = u; start(); }
      else if (u) { A.signOut().then(function () { loginScreen(); }); } else loginScreen();
    }).catch(function () { loginScreen(); });
  };
})();
