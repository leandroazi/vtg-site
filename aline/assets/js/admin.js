/* Área da equipe: agenda, fichas de pacientes, laudos, configurações e atividade.
   Todo texto vindo de pacientes entra na página por textContent (nunca por innerHTML). */
(function () {
  "use strict";
  var A = window.AlineAPI;
  var app = document.getElementById("app");
  if (!app || !A) return;
  var U = A.util;

  var STATUS = { solicitada: "Solicitada", confirmada: "Confirmada", realizada: "Realizada", cancelada: "Cancelada", faltou: "Faltou" };
  function unitTxt(a) { return U.unitOf(U.apptUnit(a)).text; }
  var KINDS = ["Laudo", "Exame", "Receita", "Atestado", "Outro"];
  var S = { user: null, view: "agenda", month: null, day: null, patientId: null, tab: "dados", q: "" };

  /* ---------------- pequenos utilitários de DOM ---------------- */
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else if (c.nodeType) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  function h(tag, attrs) {
    var el = document.createElement(tag), a = attrs || {}, val;
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === "value") { val = v; return; }
      if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k === "checked") el.checked = true;
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    if (val != null) el.value = val;
    return el;
  }
  function icon(name) {
    var s = document.createElement("span");
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ((window.ALINE_ICONS || {})[name] || "") + "</svg>";
    return s.firstChild;
  }
  function btn(label, opts) {
    opts = opts || {};
    return h("button", { type: opts.type || "button", class: "btn " + (opts.cls || ""), onclick: opts.onclick, disabled: opts.disabled, "aria-label": opts.aria }, opts.icon ? icon(opts.icon) : null, label);
  }
  function field(label, input, id, wide) {
    return h("div", { class: "field" + (wide ? " field--wide" : "") }, h("label", { for: id }, label), input);
  }
  function toast(msg, err) {
    var old = document.querySelector(".toast"); if (old) old.remove();
    var t = h("div", { class: "toast" + (err ? " toast--err" : ""), role: err ? "alert" : "status" }, msg);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4200);
  }
  function fail(e) { toast(U.errMsg(e), true); }

  function dialog(build) {
    var d = h("dialog", { class: "adm-dialog" });
    var inner = h("div", { class: "adm-dialog__in" });
    d.appendChild(inner);
    build(inner, function close(v) { if (d.open) d.close(); d.remove(); if (d._res) d._res(v); });
    document.body.appendChild(d);
    d.addEventListener("cancel", function () { d.remove(); if (d._res) d._res(undefined); });
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    var first = d.querySelector("input, select, textarea, button");
    if (first) first.focus();
    return new Promise(function (res) { d._res = res; });
  }
  function confirmDialog(title, text, ok, danger) {
    return dialog(function (box, close) {
      box.appendChild(h("h2", null, title));
      box.appendChild(h("p", null, text));
      box.appendChild(h("div", { class: "adm-dialog__actions" },
        btn("Voltar", { onclick: function () { close(false); } }),
        btn(ok, { cls: danger ? "btn--danger" : "btn--primary", onclick: function () { close(true); } })));
    }).then(function (v) { return !!v; });
  }

  function fmtDT(iso) {
    try { return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return iso; }
  }
  function initials(n) { var p = String(n || "?").trim().split(/\s+/); return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase(); }
  function waLink(p, text) { return "https://wa.me/55" + U.normPhone(p.whatsapp) + (text ? "?text=" + encodeURIComponent(text) : ""); }
  function badge(status) { return h("span", { class: "badge badge--" + status }, STATUS[status] || status); }
  var isDoctor = function () { return S.user && S.user.role === "medica"; };

  /* ---------------- login ---------------- */
  function showLogin(msg) {
    app.textContent = "";
    var err = h("p", { class: "form__error", role: "alert", hidden: !msg }, msg || "");
    var card = h("div", { class: "adm-login__card" },
      h("img", { src: "assets/img/logo.svg", alt: "Aline Souza, gastroenterologista", width: "1117", height: "381" }),
      h("h1", null, "Área da equipe"),
      h("p", null, "Acesso restrito à equipe do consultório da Dra. Aline Souza."));
    if (A.mode === "demo") {
      card.appendChild(h("div", { class: "demo-banner", style: "margin:18px 0 0" }, icon("alert-triangle"), h("p", null, h("strong", null, "Modo demonstração."), " Os dados são fictícios e ficam só neste navegador.")));
      card.appendChild(h("div", { class: "adm-login__demo" },
        btn("Entrar como médica", { cls: "btn--primary", icon: "user", onclick: function () { enter("medica"); } }),
        btn("Entrar como secretária", { icon: "user", onclick: function () { enter("secretaria"); } }),
        h("p", { class: "hint" }, "A médica vê tudo. A secretária vê agenda, cadastros e laudos, mas não as anotações clínicas nem a atividade do sistema.")));
    } else {
      var em = h("input", { id: "l-email", type: "email", autocomplete: "username", required: true });
      var pw = h("input", { id: "l-pass", type: "password", autocomplete: "current-password", required: true });
      var form = h("form", { novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        if (!em.value || !pw.value) return;
        var b = form.querySelector("button[type=submit]"); b.disabled = true;
        A.signIn(em.value.trim(), pw.value).then(start).catch(function (x) { b.disabled = false; err.textContent = U.errMsg(x); err.hidden = false; });
      } },
        h("div", { class: "form__grid" }, field("E-mail", em, "l-email"), field("Senha", pw, "l-pass")),
        err, h("div", { class: "book__actions", style: "justify-content:flex-end" }, btn("Entrar", { type: "submit", cls: "btn--primary" })));
      card.appendChild(form);
    }
    card.appendChild(h("p", { class: "hint", style: "margin-top:18px" }, h("a", { href: "index.html" }, "Voltar ao site")));
    app.appendChild(h("div", { class: "adm-login" }, card));
    function enter(role) { A.signIn("", "", role).then(start).catch(fail); }
  }

  /* ---------------- estrutura ---------------- */
  var navCount = null;
  function start(user) {
    S.user = user;
    var t = U.todayISO();
    S.day = t; S.month = { y: +t.slice(0, 4), m: +t.slice(5, 7) - 1 };
    shell();
  }
  function shell() {
    app.textContent = "";
    var main = h("main", { class: "adm-main", id: "adm-main", tabindex: "-1" });
    var items = [["agenda", "calendar-check", "Agenda"], ["pacientes", "users", "Pacientes"], ["config", "settings", "Configurações"]];
    if (isDoctor()) items.push(["atividade", "list-details", "Atividade"]);
    var nav = h("nav", { class: "adm-nav", "aria-label": "Seções" }, items.map(function (it) {
      var b = h("button", { type: "button", class: "adm-nav__btn", "data-view": it[0], onclick: function () { S.view = it[0]; S.patientId = null; renderNav(); renderView(); } }, icon(it[1]), it[2]);
      if (it[0] === "agenda") { navCount = h("span", { class: "adm-nav__count", hidden: true }); b.appendChild(navCount); }
      return b;
    }));
    var top = h("header", { class: "adm-top" },
      h("a", { href: "index.html", "aria-label": "Voltar ao site" }, h("img", { src: "assets/img/logo.svg", alt: "Aline Souza, gastroenterologista", width: "1117", height: "381" })),
      h("span", { class: "adm-top__spacer" }),
      h("div", { class: "adm-user" }, h("span", { class: "who" }, h("b", null, S.user.name)), h("span", { class: "badge badge--role" }, S.user.role === "medica" ? "Médica" : "Secretaria")),
      btn("Sair", { cls: "btn--sm", icon: "logout", onclick: function () { A.signOut().then(function () { S.user = null; showLogin(); }); } }));
    app.appendChild(top);
    if (A.mode === "demo") {
      app.appendChild(h("div", { class: "adm-demo" }, icon("alert-triangle"), h("span", null, h("strong", null, "Modo demonstração:"), " dados fictícios, guardados só neste navegador."),
        btn("Redefinir demonstração", { cls: "btn--xs", icon: "refresh", onclick: function () { confirmDialog("Redefinir a demonstração?", "Todos os dados de teste voltam ao estado inicial.", "Redefinir", true).then(function (ok) { if (ok) A.resetDemo().then(function () { S.view = "agenda"; S.patientId = null; renderNav(); renderView(); toast("Demonstração redefinida."); }); }); } })));
    }
    app.appendChild(h("div", { class: "adm-shell" }, h("aside", { class: "adm-side" }, nav), main));
    renderNav(); renderView();
  }
  function renderNav() {
    [].slice.call(document.querySelectorAll(".adm-nav__btn")).forEach(function (b) {
      if (b.getAttribute("data-view") === S.view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }
  function main() { return document.getElementById("adm-main"); }
  function renderView() {
    var m = main(); m.textContent = "";
    m.appendChild(h("p", { class: "adm-loading" }, "Carregando…"));
    var p;
    if (S.patientId) p = viewPatient(m);
    else if (S.view === "pacientes") p = viewPatients(m);
    else if (S.view === "config") p = viewConfig(m);
    else if (S.view === "atividade") p = viewAudit(m);
    else p = viewAgenda(m);
    p.catch(function (e) { m.textContent = ""; m.appendChild(h("div", { class: "lock" }, icon("alert-triangle"), h("p", null, U.errMsg(e)))); });
  }
  function openPatient(id, tab) { S.patientId = id; S.tab = tab || "dados"; S.view = "pacientes"; renderNav(); renderView(); window.scrollTo(0, 0); }

  /* ---------------- agenda ---------------- */
  function setStatus(a, status, label) {
    var go = function () { return A.updateAppointment(a.id, { status: status }).then(function () { toast(label); renderView(); }).catch(fail); };
    if (status === "cancelada") return confirmDialog("Cancelar esta consulta?", (a.patient ? a.patient.name : "") + ", " + U.fmtShort(a.date) + " às " + U.fmtTime(a.time) + ". O horário volta a ficar livre no site.", "Cancelar consulta", true).then(function (ok) { if (ok) go(); });
    return go();
  }
  /* mapa de sintomas e pré-consulta: uma linha por bloco, com o rótulo em destaque */
  function answers(text) {
    var lines = String(text).split("\n").filter(Boolean);
    return h("details", { class: "appt__answers" }, h("summary", null, "Respostas do paciente"),
      lines.map(function (ln) {
        var i = ln.indexOf(":");
        return h("p", null, i > 0 ? [h("b", null, ln.slice(0, i + 1)), ln.slice(i + 1)] : ln);
      }));
  }
  function apptRow(a, opts) {
    opts = opts || {};
    var p = a.patient || { name: "(sem cadastro)", whatsapp: "" };
    var live = a.status === "solicitada" || a.status === "confirmada";
    var evt = { date: a.date, time: a.time, unit: U.apptUnit(a), modality: a.modality, protocol: a.protocol, confirmed: a.status === "confirmada", name: p.name };
    var msg = live ? U.agendaMsg(evt, "team")
      : "Olá, " + p.name.split(" ")[0] + "! Aqui é da equipe da Dra. Aline Souza. Sobre a sua consulta de " + U.fmtLong(a.date) + ", às " + U.fmtTime(a.time) + ".";
    var acts = [];
    if (a.status === "solicitada") acts.push(btn("Confirmar", { cls: "btn--primary btn--xs", icon: "check", onclick: function () { setStatus(a, "confirmada", "Consulta confirmada."); } }));
    if (a.status === "confirmada") {
      acts.push(btn("Realizada", { cls: "btn--primary btn--xs", icon: "check", onclick: function () { setStatus(a, "realizada", "Marcada como realizada."); } }));
      acts.push(btn("Faltou", { cls: "btn--xs", onclick: function () { setStatus(a, "faltou", "Marcada como falta."); } }));
    }
    if (a.status === "solicitada" || a.status === "confirmada") acts.push(btn("Cancelar", { cls: "btn--danger btn--xs", onclick: function () { setStatus(a, "cancelada", "Consulta cancelada."); } }));
    if (p.whatsapp) acts.push(h("a", { class: "btn btn--xs", href: waLink(p, msg), target: "_blank", rel: "noopener", title: live ? "Abre o WhatsApp com a confirmação e o link do Google Agenda" : "Abre o WhatsApp" }, icon("brand-whatsapp"), live ? "Enviar por WhatsApp" : "WhatsApp"));
    if (live && p.email) acts.push(h("a", { class: "btn btn--xs", href: U.mailHref(p.email, "Sua consulta com a Dra. Aline Souza", msg), title: "Abre o e-mail com a confirmação e o link do Google Agenda" }, icon("mail"), "Enviar por e-mail"));
    return h("li", { class: "appt" + (a.status === "solicitada" ? " appt--pend" : "") },
      h("div", { class: "appt__time" }, opts.withDate ? h("small", null, U.fmtShort(a.date)) : null, U.fmtTime(a.time)),
      h("div", { class: "appt__who" },
        h("b", null, h("button", { type: "button", class: "lnk", onclick: function () { openPatient(a.patient_id); } }, p.name), badge(a.status)),
        h("span", null, unitTxt(a) + (a.first_visit ? " · primeira consulta" : "") + (p.whatsapp ? " · " : ""), p.whatsapp ? h("span", { class: "nw" }, U.fmtPhone(p.whatsapp)) : null),
        a.reason ? h("span", null, "Motivo: " + a.reason) : null,
        a.quiz_summary ? answers(a.quiz_summary) : null,
        h("span", { class: "hint" }, "Protocolo " + a.protocol)),
      h("div", { class: "appt__act" }, acts));
  }

  function viewAgenda(m) {
    var t = U.todayISO(), from = U.addDays(t, -400), to = U.addDays(t, 400);
    return A.listAppointments({ from: from, to: to }).then(function (all) {
      var pend = all.filter(function (a) { return a.status === "solicitada"; });
      var today = all.filter(function (a) { return a.date === t && (a.status === "confirmada" || a.status === "solicitada"); });
      var week = all.filter(function (a) { return a.date > t && a.date <= U.addDays(t, 7) && (a.status === "confirmada" || a.status === "solicitada"); });
      if (navCount) { navCount.textContent = pend.length; navCount.hidden = !pend.length; }
      m.textContent = "";
      m.appendChild(h("div", { class: "adm-toolbar" }, h("div", { style: "flex:1" }, h("h1", null, "Agenda"), h("p", { class: "adm-sub", style: "margin:0" }, "Pedidos do site, consultas confirmadas e o calendário do mês.")),
        btn("Nova consulta", { cls: "btn--primary", icon: "plus", onclick: function () { apptDialog(null); } })));
      m.appendChild(h("div", { class: "adm-stats" },
        stat(pend.length, "para confirmar", pend.length > 0), stat(today.length, "hoje"), stat(week.length, "nos próximos 7 dias"),
        stat(all.filter(function (a) { return a.status === "realizada" && a.date.slice(0, 7) === t.slice(0, 7); }).length, "realizadas no mês")));
      if (pend.length) {
        m.appendChild(h("section", { class: "adm-card" }, h("h2", null, "Pedidos para confirmar"), h("ul", { class: "adm-list" }, pend.map(function (a) { return apptRow(a, { withDate: true }); }))));
      }
      var calCard = h("div", { class: "adm-card adm-cal" });
      var dayCard = h("div", { class: "adm-card" });
      m.appendChild(h("div", { class: "adm-split", style: "margin-top:18px" }, calCard, dayCard));
      function drawDay() {
        dayCard.textContent = "";
        var list = all.filter(function (a) { return a.date === S.day; });
        dayCard.appendChild(h("h2", null, U.fmtLongCap(S.day)));
        if (!list.length) dayCard.appendChild(h("p", { class: "adm-empty" }, "Nenhuma consulta neste dia."));
        else dayCard.appendChild(h("ul", { class: "adm-list" }, list.map(function (a) { return apptRow(a); })));
      }
      function drawCal() {
        calCard.textContent = "";
        var y = S.month.y, mo = S.month.m;
        calCard.appendChild(h("div", { class: "adm-cal__head" },
          h("button", { type: "button", class: "cal__nav", "aria-label": "Mês anterior", onclick: function () { S.month.m--; if (S.month.m < 0) { S.month.m = 11; S.month.y--; } drawCal(); } }, icon("chevron-left")),
          h("h3", null, U.cap(U.MONTHS[mo]) + " de " + y),
          h("button", { type: "button", class: "cal__nav", "aria-label": "Próximo mês", onclick: function () { S.month.m++; if (S.month.m > 11) { S.month.m = 0; S.month.y++; } drawCal(); } }, icon("chevron-right"))));
        var first = new Date(Date.UTC(y, mo, 1)).getUTCDay(), days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
        var tb = h("tbody"), tr;
        for (var i = 0; i < first + days; i++) {
          if (i % 7 === 0) { tr = h("tr"); tb.appendChild(tr); }
          var td = h("td");
          if (i >= first) {
            (function (dn) {
              var iso = y + "-" + ("0" + (mo + 1)).slice(-2) + "-" + ("0" + dn).slice(-2);
              var ds = all.filter(function (a) { return a.date === iso && a.status !== "cancelada"; });
              var dots = h("i");
              ds.slice(0, 4).forEach(function (a) { dots.appendChild(h("s", { class: a.status === "solicitada" ? "p" : "" })); });
              var b = h("button", { type: "button", class: "adm-day" + (iso === t ? " is-today" : "") + (iso === S.day ? " is-sel" : ""), "aria-label": U.fmtLong(iso) + (ds.length ? ", " + ds.length + " consulta(s)" : ""), onclick: function () { S.day = iso; drawCal(); drawDay(); } }, String(dn), dots);
              td.appendChild(b);
            })(i - first + 1);
          }
          tr.appendChild(td);
        }
        while (tr && tr.children.length < 7) tr.appendChild(h("td"));
        calCard.appendChild(h("table", { "aria-label": "Calendário do mês" },
          h("thead", null, h("tr", null, U.DAYS_SHORT.map(function (d) { return h("th", { scope: "col" }, d.slice(0, 1).toUpperCase()); }))), tb));
        calCard.appendChild(h("p", { class: "hint" }, "Ponto escuro: confirmada. Ponto claro: aguardando confirmação."));
      }
      drawCal(); drawDay();
    });
  }
  function stat(n, label, alert) { return h("div", { class: "stat" + (alert ? " stat--alert" : "") }, h("b", null, String(n)), h("span", null, label)); }

  function apptDialog(patient) {
    return Promise.all([A.listPatients(""), A.getSchedule()]).then(function (r) {
      var pats = r[0], sch = r[1], today = U.todayISO();
      return dialog(function (box, close) {
        var sel = h("select", { id: "n-pat" }, pats.map(function (p) { return h("option", { value: p.id }, p.name); }));
        if (patient) sel.value = patient.id;
        var date = h("input", { id: "n-date", type: "date", min: today, value: U.addDays(today, 1) });
        var time = h("select", { id: "n-time" });
        var mod = h("select", { id: "n-mod" }, U.UNITS.map(function (u) { return h("option", { value: u.id }, u.text); }));
        var reason = h("input", { id: "n-reason", type: "text", maxlength: "300" });
        var hint = h("p", { class: "hint" }, "");
        function fill() {
          var free = date.value ? U.freeSlots(sch, date.value, today, mod.value) : [];
          time.textContent = "";
          free.forEach(function (x) { time.appendChild(h("option", { value: x }, U.fmtTime(x))); });
          time.appendChild(h("option", { value: "__outro" }, "Outro horário…"));
          hint.textContent = free.length ? "Horários livres do calendário público." : "Este dia está fora do calendário público. Informe o horário em “Outro horário”.";
        }
        var other = h("input", { id: "n-other", type: "time", hidden: true, step: "900" });
        time.addEventListener("change", function () { other.hidden = time.value !== "__outro"; });
        date.addEventListener("change", fill); mod.addEventListener("change", fill); fill();
        box.appendChild(h("h2", null, "Nova consulta"));
        box.appendChild(h("div", { class: "form__grid", style: "grid-template-columns:1fr" },
          field("Paciente", sel, "n-pat"), field("Data", date, "n-date"), field("Horário", h("div", { style: "display:grid;gap:8px" }, time, other, hint), "n-time"),
          field("Local", mod, "n-mod"), field("Motivo (opcional)", reason, "n-reason")));
        if (!pats.length) box.appendChild(h("p", { class: "form__error" }, "Cadastre um paciente antes de criar a consulta."));
        box.appendChild(h("div", { class: "adm-dialog__actions" }, btn("Cancelar", { onclick: function () { close(); } }),
          btn("Criar consulta", { cls: "btn--primary", disabled: !pats.length, onclick: function () {
            var tm = time.value === "__outro" ? other.value : time.value;
            if (!tm || !date.value) { toast("Informe data e horário.", true); return; }
            A.createAppointment({ patient_id: sel.value, date: date.value, time: tm, unit: mod.value, reason: reason.value, status: "confirmada" })
              .then(function () { close(true); toast("Consulta criada."); renderView(); }).catch(fail);
          } })));
      });
    }).catch(fail);
  }

  /* ---------------- pacientes ---------------- */
  function viewPatients(m) {
    return A.listPatients(S.q).then(function (list) {
      m.textContent = "";
      var search = h("input", { id: "p-q", type: "search", value: S.q, placeholder: "Nome, WhatsApp ou e-mail", "aria-label": "Buscar paciente" });
      var timer;
      search.addEventListener("input", function () {
        clearTimeout(timer);
        timer = setTimeout(function () { S.q = search.value; A.listPatients(S.q).then(drawRows).catch(fail); }, 250);
      });
      var tbody = h("tbody");
      var count = h("p", { class: "hint" });
      m.appendChild(h("div", { class: "adm-toolbar" }, h("div", { style: "flex:1" }, h("h1", null, "Pacientes"), h("p", { class: "adm-sub", style: "margin:0" }, "Fichas criadas a partir dos pedidos do site ou cadastradas pela equipe.")),
        btn("Novo paciente", { cls: "btn--primary", icon: "user-plus", onclick: function () { newPatientDialog(); } })));
      m.appendChild(h("div", { class: "adm-card" },
        h("div", { class: "adm-toolbar" }, field("Buscar", search, "p-q")),
        h("div", { class: "adm-table-wrap" }, h("table", { class: "adm-table" },
          h("thead", null, h("tr", null, ["Paciente", "WhatsApp", "Idade", "Consultas", "Última realizada"].map(function (x) { return h("th", { scope: "col" }, x); }))), tbody)), count));
      function drawRows(rows) {
        tbody.textContent = "";
        rows.forEach(function (p) {
          var age = U.ageFrom(p.birth_date);
          var tr = h("tr", { tabindex: "0", onclick: function () { openPatient(p.id); }, onkeydown: function (e) { if (e.key === "Enter") openPatient(p.id); } },
            h("td", null, h("b", { style: "color:var(--ink)" }, p.name), p.city ? h("div", { class: "hint", style: "margin:0" }, p.city) : null),
            h("td", null, U.fmtPhone(p.whatsapp)), h("td", null, age == null ? "-" : age + " anos"), h("td", null, String(p.appointments_count || 0)), h("td", null, p.last_date ? U.fmtShort(p.last_date) : "-"));
          tbody.appendChild(tr);
        });
        count.textContent = rows.length ? rows.length + " paciente(s)" : "Nenhum paciente encontrado.";
      }
      drawRows(list);
    });
  }
  function newPatientDialog() {
    return dialog(function (box, close) {
      var f = {
        name: h("input", { id: "np-name", type: "text", required: true }), whatsapp: h("input", { id: "np-wa", type: "tel", placeholder: "(71) 90000-0000" }),
        email: h("input", { id: "np-mail", type: "email" }), birth: h("input", { id: "np-birth", type: "date" })
      };
      box.appendChild(h("h2", null, "Novo paciente"));
      box.appendChild(h("div", { class: "form__grid", style: "grid-template-columns:1fr" }, field("Nome completo", f.name, "np-name"), field("WhatsApp", f.whatsapp, "np-wa"), field("E-mail", f.email, "np-mail"), field("Data de nascimento", f.birth, "np-birth")));
      box.appendChild(h("div", { class: "adm-dialog__actions" }, btn("Cancelar", { onclick: function () { close(); } }),
        btn("Criar ficha", { cls: "btn--primary", onclick: function () {
          var ph = U.normPhone(f.whatsapp.value);
          if (f.name.value.trim().length < 3) { toast("Informe o nome.", true); return; }
          if (ph.length < 10 || ph.length > 11) { toast("Informe o WhatsApp com DDD.", true); return; }
          A.savePatient({ name: f.name.value.trim(), whatsapp: ph, email: f.email.value.trim(), birth_date: f.birth.value || null }).then(function (p) { close(true); toast("Ficha criada."); openPatient(p.id); }).catch(function (e) {
            toast(/duplicate|unique|23505/i.test(e.message || "") ? "Já existe um paciente com este WhatsApp." : U.errMsg(e), true);
          });
        } })));
    });
  }

  /* ---------------- ficha do paciente ---------------- */
  function viewPatient(m) {
    return A.getPatient(S.patientId).then(function (p) {
      m.textContent = "";
      var age = U.ageFrom(p.birth_date);
      m.appendChild(h("p", null, btn("Pacientes", { cls: "btn--xs", icon: "arrow-left", onclick: function () { S.patientId = null; renderView(); } })));
      m.appendChild(h("div", { class: "pat-head" }, h("div", { class: "avatar", "aria-hidden": "true" }, initials(p.name)),
        h("div", { style: "flex:1;min-width:200px" }, h("h1", null, p.name), h("p", null, [age == null ? null : age + " anos", p.city, U.fmtPhone(p.whatsapp)].filter(Boolean).join(" · "))),
        h("a", { class: "btn btn--sm", href: waLink(p), target: "_blank", rel: "noopener" }, icon("brand-whatsapp"), "WhatsApp"),
        btn("Nova consulta", { cls: "btn--sm btn--primary", icon: "plus", onclick: function () { apptDialog(p); } })));
      var tabs = [["dados", "Dados"], ["consultas", "Consultas"], ["notas", "Anotações clínicas"], ["docs", "Laudos e documentos"]];
      var panel = h("div", { role: "tabpanel", id: "tab-panel" });
      var tablist = h("div", { class: "tabs", role: "tablist", "aria-label": "Ficha do paciente" }, tabs.map(function (t) {
        return h("button", { type: "button", role: "tab", class: "tab", "aria-selected": String(S.tab === t[0]), "data-tab": t[0], onclick: function () { S.tab = t[0]; [].slice.call(tablist.children).forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === S.tab)); }); drawTab(); } }, t[1]);
      }));
      m.appendChild(tablist); m.appendChild(panel);
      function drawTab() {
        panel.textContent = "";
        var p2 = S.tab === "dados" ? tabData(panel, p) : S.tab === "consultas" ? tabAppts(panel, p) : S.tab === "notas" ? tabNotes(panel, p) : tabDocs(panel, p);
        if (p2 && p2.catch) p2.catch(fail);
      }
      drawTab();
    });
  }
  function tabData(panel, p) {
    var f = {
      name: h("input", { id: "d-name", type: "text", value: p.name || "" }), birth: h("input", { id: "d-birth", type: "date", value: p.birth_date || "" }),
      wa: h("input", { id: "d-wa", type: "tel", value: U.fmtPhone(p.whatsapp) }), mail: h("input", { id: "d-mail", type: "email", value: p.email || "" }),
      cpf: h("input", { id: "d-cpf", type: "text", value: p.cpf || "", inputmode: "numeric" }), city: h("input", { id: "d-city", type: "text", value: p.city || "" }),
      notes: h("textarea", { id: "d-notes", rows: "3" }, "")
    };
    f.notes.value = p.admin_notes || "";
    panel.appendChild(h("form", { class: "adm-card", novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var ph = U.normPhone(f.wa.value);
      if (f.name.value.trim().length < 3) { toast("Informe o nome.", true); return; }
      if (ph.length < 10 || ph.length > 11) { toast("Informe o WhatsApp com DDD.", true); return; }
      A.savePatient({ id: p.id, name: f.name.value.trim(), birth_date: f.birth.value || null, whatsapp: ph, email: f.mail.value.trim(), cpf: f.cpf.value.trim(), city: f.city.value.trim(), admin_notes: f.notes.value.trim() })
        .then(function () { toast("Ficha salva."); renderView(); }).catch(function (x) { toast(/duplicate|unique|23505/i.test(x.message || "") ? "Já existe um paciente com este WhatsApp." : U.errMsg(x), true); });
    } },
      h("div", { class: "form__grid" },
        field("Nome completo", f.name, "d-name", true), field("Data de nascimento", f.birth, "d-birth"), field("WhatsApp", f.wa, "d-wa"), field("E-mail", f.mail, "d-mail"), field("CPF (opcional)", f.cpf, "d-cpf"),
        field("Cidade", f.city, "d-city"), field("Observações administrativas", f.notes, "d-notes", true)),
      h("p", { class: "hint" }, "Estas observações são administrativas e visíveis à equipe. O registro clínico fica na aba Anotações clínicas."),
      p.consent_at ? h("p", { class: "hint" }, "Consentimento LGPD registrado em " + fmtDT(p.consent_at) + ".") : null,
      h("div", { class: "book__actions", style: "justify-content:flex-end" }, btn("Salvar ficha", { type: "submit", cls: "btn--primary" }))));
    panel.appendChild(portalCard(p));
    return null;
  }
  function portalCard(p) {
    var on = !!p.portal_enabled, hasMail = U.validEmail(p.email);
    return h("div", { class: "adm-card" }, h("h2", null, "Área do paciente"),
      h("p", { class: "portal__status" }, h("span", { class: "badge " + (on ? "badge--confirmada" : "badge--cancelada") }, on ? "Acesso liberado" : "Acesso não liberado")),
      h("p", null, on
        ? "O paciente entra em paciente.html com o e-mail da ficha (" + p.email + "), por um código enviado a esse e-mail. Ele vê as próprias consultas e só os arquivos que a médica liberar, e pode enviar exames."
        : (hasMail ? "Libere para que o paciente possa ver as próprias consultas e os arquivos que a médica liberar, e enviar exames antes da consulta." : "Cadastre um e-mail válido na ficha para poder liberar o acesso.")),
      h("div", { class: "book__actions", style: "justify-content:flex-start" },
        on ? btn("Suspender acesso", { cls: "btn--danger", icon: "lock", onclick: function () {
          confirmDialog("Suspender o acesso?", p.name + " deixa de entrar na Área do paciente até você liberar de novo.", "Suspender", true).then(function (ok) {
            if (ok) A.setPortalAccess(p.id, false).then(function () { toast("Acesso suspenso."); S.tab = "dados"; renderView(); }).catch(fail);
          });
        } })
        : btn("Liberar acesso", { cls: "btn--primary", icon: "key", disabled: !hasMail, onclick: function () {
          A.setPortalAccess(p.id, true).then(function () { toast("Acesso liberado."); S.tab = "dados"; renderView(); }).catch(fail);
        } })));
  }
  function tabAppts(panel, p) {
    return A.listAppointments({ patient_id: p.id }).then(function (list) {
      list = list.slice().sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); });
      panel.appendChild(h("div", { class: "adm-card" }, list.length ? h("ul", { class: "adm-list" }, list.map(function (a) {
        a.patient = a.patient || { name: p.name, whatsapp: p.whatsapp };
        return apptRow(a, { withDate: true });
      })) : h("p", { class: "adm-empty" }, "Nenhuma consulta registrada.")));
    });
  }
  function tabNotes(panel, p) {
    if (!isDoctor()) {
      panel.appendChild(h("div", { class: "lock" }, icon("lock"), h("p", null, "As anotações clínicas são visíveis apenas para a médica.")));
      return null;
    }
    return A.listNotes(p.id).then(function (list) {
      var ta = h("textarea", { id: "nt-body", rows: "5", placeholder: "Registre a evolução, a conduta e as orientações." });
      panel.appendChild(h("div", { class: "adm-card" }, h("h2", null, "Nova anotação"),
        field("Anotação", ta, "nt-body", true),
        h("p", { class: "hint" }, "As anotações não podem ser editadas nem apagadas. Para corrigir algo, registre uma nova anotação."),
        h("div", { class: "book__actions", style: "justify-content:flex-end" }, btn("Registrar anotação", { cls: "btn--primary", onclick: function () {
          if (!ta.value.trim()) { toast("Escreva a anotação.", true); return; }
          A.addNote(p.id, ta.value).then(function () { toast("Anotação registrada."); S.tab = "notas"; renderView(); }).catch(fail);
        } }))));
      panel.appendChild(h("div", { class: "adm-card" }, h("h2", null, "Histórico"),
        list.length ? h("div", { style: "display:grid;gap:12px" }, list.map(function (n) { return h("div", { class: "note" }, h("p", null, n.body), h("small", null, (n.author_name || "") + " · " + fmtDT(n.created_at))); })) : h("p", { class: "adm-empty" }, "Nenhuma anotação ainda.")));
    });
  }
  function tabDocs(panel, p) {
    return A.listDocuments(p.id).then(function (list) {
      var kind = h("select", { id: "up-kind" }, KINDS.map(function (k) { return h("option", { value: k }, k); }));
      var title = h("input", { id: "up-title", type: "text", placeholder: "Ex.: Laudo do teste respiratório" });
      var file = h("input", { id: "up-file", type: "file", accept: ".pdf,.jpg,.jpeg,.png,.webp,.txt" });
      var rel = h("input", { type: "checkbox", id: "up-vis" });
      panel.appendChild(h("div", { class: "adm-card" }, h("h2", null, "Anexar laudo ou documento"),
        h("div", { class: "form__grid" }, field("Tipo", kind, "up-kind"), field("Título", title, "up-title"), field("Arquivo", file, "up-file", true)),
        isDoctor() ? h("div", { class: "check", style: "margin-top:12px" }, rel, h("label", { for: "up-vis" }, "Liberar para o paciente ver na Área do paciente")) : null,
        h("p", { class: "hint" }, A.mode === "demo" ? "Na demonstração, o limite é 600 KB por arquivo. No sistema real, o limite é 10 MB e os arquivos ficam em área privada." : "PDF, imagem ou texto, até 10 MB. Os arquivos ficam em área privada."),
        h("div", { class: "book__actions", style: "justify-content:flex-end" }, btn("Anexar", { cls: "btn--primary", icon: "upload", onclick: function () {
          var f = file.files && file.files[0];
          if (!f) { toast("Escolha um arquivo.", true); return; }
          A.uploadDocument(p.id, f, { kind: kind.value, title: title.value.trim() || f.name, visible: rel.checked }).then(function () { toast("Documento anexado."); S.tab = "docs"; renderView(); }).catch(fail);
        } }))));
      panel.appendChild(h("div", { class: "adm-card" }, h("h2", null, "Arquivo do paciente"),
        list.length ? h("div", { style: "display:grid;gap:10px" }, list.map(function (d) {
          var acts = [btn("Abrir", { cls: "btn--xs", icon: "eye", onclick: function () { viewDoc(d); } })];
          if (isDoctor()) acts.push(btn(d.visible_to_patient ? "Ocultar do paciente" : "Liberar ao paciente", { cls: "btn--xs", icon: d.visible_to_patient ? "lock" : "eye", onclick: function () {
            A.setDocumentVisibility(d, !d.visible_to_patient).then(function () { toast(d.visible_to_patient ? "Documento ocultado do paciente." : "Documento liberado ao paciente."); S.tab = "docs"; renderView(); }).catch(fail);
          } }));
          if (isDoctor()) acts.push(btn("Excluir", { cls: "btn--xs btn--danger", icon: "trash", onclick: function () {
            confirmDialog("Excluir este documento?", d.title + ". Esta ação não pode ser desfeita.", "Excluir", true).then(function (ok) { if (ok) A.deleteDocument(d).then(function () { toast("Documento excluído."); S.tab = "docs"; renderView(); }).catch(fail); });
          } }));
          return h("div", { class: "doc" }, icon("file-certificate"), h("div", { class: "doc__body" }, h("b", null, d.title, " ", docBadge(d)), h("small", null, d.kind + " · " + d.file_name + " · " + fmtDT(d.created_at) + (d.created_by ? " · " + d.created_by : ""))), acts);
        })) : h("p", { class: "adm-empty" }, "Nenhum documento anexado.")));
    });
  }
  function docBadge(d) {
    if (d.origin === "paciente") return h("span", { class: "badge badge--solicitada" }, "Enviado pelo paciente");
    return d.visible_to_patient ? h("span", { class: "badge badge--confirmada" }, "Visível ao paciente") : h("span", { class: "badge badge--cancelada" }, "Só a equipe");
  }
  function viewDoc(d) {
    A.getDocumentView(d).then(function (v) {
      dialog(function (box, close) {
        box.appendChild(h("h2", null, d.title));
        if (v.text != null) box.appendChild(h("pre", null, v.text));
        else if (/^image\//.test(v.mime || "")) box.appendChild(h("img", { src: v.url, alt: d.title }));
        else if (A.mode === "demo") box.appendChild(h("p", null, "A pré-visualização deste formato não está disponível na demonstração."));
        else box.appendChild(h("p", null, h("a", { class: "btn btn--primary", href: v.url, target: "_blank", rel: "noopener" }, icon("download"), "Abrir o arquivo em nova aba"), " O link é temporário."));
        box.appendChild(h("div", { class: "adm-dialog__actions" }, btn("Fechar", { onclick: function () { close(); } })));
      });
    }).catch(fail);
  }

  /* ---------------- configurações ---------------- */
  function viewConfig(m) {
    return A.getSettings().then(function (r) {
      var st = JSON.parse(JSON.stringify(r.settings)), blocked = r.blocked.slice();
      m.textContent = "";
      m.appendChild(h("h1", null, "Configurações da agenda"));
      m.appendChild(h("p", { class: "adm-sub" }, "O que você definir aqui aparece, na hora, no calendário do site."));
      var weekCard = h("div", { class: "adm-card" }, h("h2", null, "Dias e horários de atendimento, por local"));
      weekCard.appendChild(h("p", null, "Cada local tem a sua agenda. Quem não tem dias liberados aparece no site como “sem datas por enquanto”. Os horários são da Dra. Aline: o que for reservado em um local some dos outros."));
      var curUnit = "salvador", unitBox = h("div", { class: "units", role: "radiogroup", "aria-label": "Local" }), wkBox = h("div");
      st.slots = st.slots || {};
      U.UNITS.forEach(function (u) { if (!st.slots[u.id] || Array.isArray(st.slots[u.id])) st.slots[u.id] = {}; });
      function drawUnits() {
        unitBox.textContent = "";
        U.UNITS.forEach(function (u) {
          var n = Object.keys(st.slots[u.id]).filter(function (k) { return st.slots[u.id][k].length; }).length;
          unitBox.appendChild(h("button", { type: "button", class: "unit" + (n ? "" : " unit--soon"), role: "radio", "aria-checked": String(u.id === curUnit), onclick: function () { curUnit = u.id; drawUnits(); drawWeek(); } },
            h("b", { class: "unit__name" }, u.label), h("span", { class: "unit__sub" }, n ? n + (n > 1 ? " dias por semana" : " dia por semana") : "Sem datas por enquanto")));
        });
      }
      function drawWeek() {
        var sl = st.slots[curUnit];
        wkBox.textContent = "";
        [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
          var key = curUnit + ":" + d, times = (sl[String(d)] || []).slice().sort();
          var cb = h("input", { type: "checkbox", id: "wk-" + d, checked: !!(times.length || (st._on && st._on[key])), onchange: function () {
            st._on = st._on || {}; st._on[key] = cb.checked;
            if (!cb.checked) delete sl[String(d)]; else sl[String(d)] = sl[String(d)] || [];
            drawWeek(); drawUnits();
          } });
          var row = h("div", { class: "wk" }, h("label", { class: "wk__day", for: "wk-" + d }, cb, U.cap(U.DAYS[d].replace("-feira", ""))));
          var tl = h("div", { class: "wk__times" });
          if (cb.checked) {
            times.forEach(function (t) {
              tl.appendChild(h("span", { class: "slot-chip" }, U.fmtTime(t), h("button", { type: "button", "aria-label": "Remover o horário " + U.fmtTime(t), onclick: function () { sl[String(d)] = times.filter(function (x) { return x !== t; }); drawWeek(); drawUnits(); } }, icon("x"))));
            });
            var ni = h("input", { type: "time", "aria-label": "Novo horário de " + U.DAYS[d], step: "900" });
            tl.appendChild(h("span", { class: "wk__add field" }, ni, btn("Adicionar", { cls: "btn--xs", onclick: function () {
              if (!/^\d{2}:\d{2}$/.test(ni.value)) { toast("Informe um horário.", true); return; }
              var arr = sl[String(d)] || []; if (arr.indexOf(ni.value) < 0) arr.push(ni.value); sl[String(d)] = arr.sort(); drawWeek(); drawUnits();
            } })));
            if (!times.length) tl.appendChild(h("span", { class: "hint", style: "margin:0" }, "Sem horários: o dia não aparece no site."));
          } else tl.appendChild(h("span", { class: "hint", style: "margin:0" }, "Sem atendimento neste dia."));
          row.appendChild(tl); wkBox.appendChild(row);
        });
      }
      drawUnits(); drawWeek();
      weekCard.appendChild(unitBox);
      var hz = h("input", { id: "cf-hz", type: "number", min: "7", max: "365", value: String(st.horizon_days) });
      var mn = h("input", { id: "cf-mn", type: "number", min: "0", max: "30", value: String(st.min_notice_days) });
      weekCard.appendChild(wkBox);
      weekCard.appendChild(h("div", { class: "fieldrow", style: "margin-top:18px" }, field("Mostrar datas até (dias à frente)", hz, "cf-hz"), field("Antecedência mínima (dias)", mn, "cf-mn")));
      weekCard.appendChild(h("div", { class: "book__actions", style: "justify-content:flex-end" }, btn("Salvar agenda", { cls: "btn--primary", onclick: function () {
        var clean = {}; Object.keys(st.slots).forEach(function (u) { clean[u] = {}; Object.keys(st.slots[u]).forEach(function (k) { if (st.slots[u][k].length) clean[u][k] = st.slots[u][k]; }); });
        A.saveSettings({ slots: clean, horizon_days: Math.min(365, Math.max(7, parseInt(hz.value, 10) || 60)), min_notice_days: Math.min(30, Math.max(0, parseInt(mn.value, 10) || 0)) }).then(function () { toast("Agenda salva."); renderView(); }).catch(fail);
      } })));
      m.appendChild(weekCard);

      var bd = h("input", { id: "bl-date", type: "date", min: U.todayISO() }), br = h("input", { id: "bl-reason", type: "text", placeholder: "Ex.: feriado, congresso" });
      var list = h("div", { style: "display:flex;flex-wrap:wrap;gap:8px;margin-top:16px" });
      blocked.sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (b) {
        list.appendChild(h("span", { class: "slot-chip" }, U.fmtShort(b.date) + (b.reason ? " · " + b.reason : ""), h("button", { type: "button", "aria-label": "Liberar a data " + U.fmtShort(b.date), onclick: function () { A.removeBlocked(b.date).then(function () { toast("Data liberada."); renderView(); }).catch(fail); } }, icon("x"))));
      });
      if (!blocked.length) list.appendChild(h("span", { class: "hint", style: "margin:0" }, "Nenhuma data bloqueada."));
      m.appendChild(h("div", { class: "adm-card" }, h("h2", null, "Datas bloqueadas"), h("p", null, "Feriados, viagens ou qualquer dia em que não haverá consultas. Elas somem do calendário do site."),
        h("div", { class: "fieldrow" }, field("Data", bd, "bl-date"), field("Motivo (opcional)", br, "bl-reason"), btn("Bloquear data", { onclick: function () {
          if (!bd.value) { toast("Escolha a data.", true); return; }
          A.addBlocked(bd.value, br.value.trim()).then(function () { toast("Data bloqueada."); renderView(); }).catch(fail);
        } })), list));
    });
  }

  /* ---------------- atividade ---------------- */
  var AUDIT_ENT = { patients: "ficha de paciente", appointments: "consulta", patient_notes: "anotação clínica", documents: "documento", schedule_settings: "agenda", blocked_dates: "data bloqueada", "sessão": "", sistema: "" };
  var AUDIT_DET = { medica: "médica", secretaria: "secretária" };
  function viewAudit(m) {
    return A.listAudit().then(function (rows) {
      m.textContent = "";
      m.appendChild(h("h1", null, "Atividade do sistema"));
      m.appendChild(h("p", { class: "adm-sub" }, "Registro de quem fez o quê. Não guarda dados clínicos, apenas a ação, o tipo de item e o horário."));
      m.appendChild(h("div", { class: "adm-card" }, rows.length ? h("ul", { class: "audit" }, rows.map(function (r) {
        var ent = AUDIT_ENT[r.entity] !== undefined ? AUDIT_ENT[r.entity] : r.entity;
        var det = AUDIT_DET[r.detail] || r.detail;
        return h("li", null, h("time", null, fmtDT(r.at)), h("span", null, h("b", { style: "color:var(--ink)" }, r.actor_name || "Sistema"), " " + r.action + (ent ? " · " + ent : "") + (det ? " (" + det + ")" : "")));
      })) : h("p", { class: "adm-empty" }, "Nenhuma atividade registrada.")));
    });
  }

  /* ---------------- início ---------------- */
  A.session().then(function (u) { if (u) start(u); else showLogin(); }).catch(function () { showLogin(); });
})();
