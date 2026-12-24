/* Área do paciente: consultas, exames e laudos liberados pela médica, e envio de exames.
   Login sem senha: o paciente recebe um código no e-mail cadastrado no consultório.
   Todo texto vindo do banco entra na página por textContent (nunca por innerHTML). */
(function () {
  "use strict";
  var A = window.AlineAPI;
  var app = document.getElementById("app");
  if (!app || !A) return;
  var U = A.util;

  var WA = "https://wa.me/5571984046000";
  var MAPS = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Rua Arthur de Azevedo Machado, 1459, Edifício ITC, STIEP, Salvador-BA, 41770-790");
  var STATUS = { solicitada: "Aguardando confirmação", confirmada: "Confirmada", aguardando: "Confirmada", atendimento: "Em atendimento", realizada: "Realizada", cancelada: "Cancelada", faltou: "Não compareceu" };
  var MODS = { presencial: "Presencial, em Salvador", online: "Online, por vídeo" };
  var KINDS = ["Exame", "Laudo", "Receita", "Outro"];
  var IDLE_MS = 15 * 60 * 1000;
  var S = { me: null, data: null };

  /* ---------------- utilitários de DOM ---------------- */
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
    return h("button", { type: opts.type || "button", class: "btn " + (opts.cls || ""), onclick: opts.onclick, disabled: opts.disabled }, opts.icon ? icon(opts.icon) : null, label);
  }
  function field(label, input, id, wide) {
    return h("div", { class: "field" + (wide ? " field--wide" : "") }, h("label", { for: id }, label), input);
  }
  function toast(msg, err) {
    var old = document.querySelector(".toast"); if (old) old.remove();
    var t = h("div", { class: "toast" + (err ? " toast--err" : ""), role: err ? "alert" : "status" }, msg);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4600);
  }
  function fail(e) { toast(U.errMsg(e), true); }
  function dialog(build) {
    var d = h("dialog", { class: "adm-dialog" }), inner = h("div", { class: "adm-dialog__in" });
    d.appendChild(inner);
    build(inner, function close() { if (d.open) d.close(); d.remove(); });
    document.body.appendChild(d);
    d.addEventListener("cancel", function () { d.remove(); });
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    var first = d.querySelector("input, select, textarea, button"); if (first) first.focus();
  }
  function fmtDT(iso) {
    try { return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", year: "numeric" }); } catch (e) { return iso; }
  }
  function firstName(n) { return String(n || "").trim().split(/\s+/)[0] || ""; }

  /* ---------------- sessão e inatividade ---------------- */
  var idle = null, watching = false;
  function bump() {
    clearTimeout(idle);
    idle = setTimeout(function () {
      A.patientSignOut().then(function () { S.me = null; showLogin("Por segurança, encerramos a sua sessão depois de alguns minutos sem uso. Entre de novo para continuar."); });
    }, IDLE_MS);
  }
  function watch(on) {
    var evs = ["click", "keydown", "touchstart", "scroll"];
    if (on && !watching) { evs.forEach(function (e) { window.addEventListener(e, bump, { passive: true }); }); watching = true; bump(); }
    if (!on && watching) { evs.forEach(function (e) { window.removeEventListener(e, bump); }); watching = false; clearTimeout(idle); }
  }

  /* ---------------- login por código ---------------- */
  function showLogin(msg) {
    watch(false);
    app.textContent = "";
    var err = h("p", { class: "form__error", role: "alert", hidden: !msg }, msg || "");
    var card = h("div", { class: "adm-login__card" },
      h("img", { src: "assets/img/logo.svg", alt: "Aline Souza, gastroenterologista", width: "1117", height: "381" }),
      h("h1", null, "Área do paciente"),
      h("p", null, "Aqui você acompanha as suas consultas, acessa exames e laudos e envia os exames que já tem."));
    if (A.mode === "demo") {
      card.appendChild(h("div", { class: "demo-banner", style: "margin:18px 0 0" }, icon("alert-triangle"),
        h("p", null, h("strong", null, "Modo demonstração."), " Use o ", h("span", { class: "nw" }, "e-mail"), " ", h("b", null, "vanessa.exemplo@exemplo.com"), " e o código ", h("b", null, "123456"), ". Os dados são fictícios.")));
    }
    var holder = h("div");
    card.appendChild(holder);
    card.appendChild(h("p", { class: "hint", style: "margin-top:18px" }, "Ainda não tem acesso? A equipe libera o seu cadastro. Chame no ", h("a", { href: WA, target: "_blank", rel: "noopener" }, "WhatsApp"), "."));
    card.appendChild(h("p", { class: "hint" }, h("a", { href: "index.html" }, "Voltar ao site")));
    app.appendChild(h("div", { class: "adm-login adm-login--patient" }, card));

    function stepEmail(prefill) {
      holder.textContent = "";
      var em = h("input", { id: "pt-email", type: "email", autocomplete: "email", required: true, value: prefill || "" });
      var form = h("form", { novalidate: true, onsubmit: function (e) {
        e.preventDefault(); err.hidden = true;
        var v = em.value.trim();
        if (!U.validEmail(v)) { err.textContent = "Informe o e-mail cadastrado no consultório."; err.hidden = false; em.focus(); return; }
        var b = form.querySelector("button[type=submit]"); b.disabled = true; b.textContent = "Enviando…";
        A.patientRequestCode(v).then(function () { stepCode(v); }).catch(function (x) { err.textContent = U.errMsg(x); err.hidden = false; b.disabled = false; b.textContent = "Enviar código"; });
      } },
        h("div", { class: "form__grid" }, field("E-mail", em, "pt-email")),
        h("p", { class: "hint" }, "Enviaremos um código para este ", h("span", { class: "nw" }, "e-mail"), ". Não precisa de senha."),
        err, h("div", { class: "book__actions", style: "justify-content:flex-end" }, btn("Enviar código", { type: "submit", cls: "btn--primary" })));
      holder.appendChild(form);
      em.focus();
    }
    function stepCode(email) {
      holder.textContent = ""; err.hidden = true;
      var code = h("input", { id: "pt-code", type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "10", required: true, "aria-describedby": "pt-code-h" });
      var form = h("form", { novalidate: true, onsubmit: function (e) {
        e.preventDefault(); err.hidden = true;
        if (code.value.replace(/\s/g, "").length < 4) { err.textContent = "Digite o código que chegou no seu e-mail."; err.hidden = false; code.focus(); return; }
        var b = form.querySelector("button[type=submit]"); b.disabled = true; b.textContent = "Entrando…";
        A.patientVerifyCode(email, code.value).then(function (me) { S.me = me; start(); }).catch(function (x) { err.textContent = U.errMsg(x); err.hidden = false; b.disabled = false; b.textContent = "Entrar"; });
      } },
        h("p", { id: "pt-code-h" }, "Enviamos um código para ", h("b", null, email), ". Ele vale por pouco tempo. Veja também a caixa de spam."),
        h("div", { class: "form__grid" }, field("Código", code, "pt-code")),
        err,
        h("div", { class: "book__actions" },
          btn("Usar outro e-mail", { onclick: function () { stepEmail(email); } }),
          btn("Entrar", { type: "submit", cls: "btn--primary" })));
      holder.appendChild(form);
      code.focus();
    }
    stepEmail("");
  }

  /* ---------------- área logada ---------------- */
  function start() {
    watch(true);
    A.portalOverview().then(function (d) {
      S.data = d; render();
    }).catch(function (e) {
      A.patientSignOut().then(function () { showLogin(U.errMsg(e)); });
    });
  }

  function reload(msg) {
    A.portalOverview().then(function (d) { S.data = d; render(); if (msg) toast(msg); }).catch(fail);
  }

  function render() {
    var d = S.data, p = d.patient;
    app.textContent = "";
    app.appendChild(h("header", { class: "adm-top" },
      h("a", { href: "index.html", "aria-label": "Voltar ao site" }, h("img", { src: "assets/img/logo.svg", alt: "Aline Souza, gastroenterologista", width: "1117", height: "381" })),
      h("span", { class: "adm-top__spacer" }),
      h("span", { class: "who" }, h("b", null, firstName(p.name))),
      btn("Sair", { cls: "btn--sm", icon: "logout", onclick: function () { A.patientSignOut().then(function () { S.me = null; showLogin("Você saiu da Área do paciente."); }); } })));
    if (A.mode === "demo") {
      app.appendChild(h("div", { class: "adm-demo" }, icon("alert-triangle"), h("span", null, h("strong", null, "Modo demonstração:"), " dados fictícios, guardados só neste navegador.")));
    }
    var wrap = h("main", { class: "pt__wrap", id: "pt-main", tabindex: "-1" });
    wrap.appendChild(h("div", { class: "pt__hello" },
      h("h1", null, "Olá, " + firstName(p.name)),
      h("p", null, "Aqui estão as suas consultas e os seus arquivos. Tudo isto é visível só para você e para a equipe do consultório.")));
    wrap.appendChild(cardNext(d));
    wrap.appendChild(cardDocs(d));
    wrap.appendChild(cardHistory(d));
    wrap.appendChild(cardData(d));
    wrap.appendChild(h("p", { class: "hint pt__safe" }, icon("shield-lock"), "Por segurança, a sua sessão se encerra sozinha depois de alguns minutos sem uso. Se estiver em um computador que não é seu, toque em Sair ao terminar."));
    app.appendChild(wrap);
  }

  function nextAppt(d) {
    var t = U.todayISO();
    var list = d.appointments.filter(function (a) { return (a.status === "solicitada" || a.status === "confirmada") && a.date >= t; });
    list.sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    return list[0] || null;
  }

  function cardNext(d) {
    var a = nextAppt(d), card = h("section", { class: "adm-card pt__card", "aria-labelledby": "pt-next-t" }, h("h2", { id: "pt-next-t" }, "Sua próxima consulta"));
    if (!a) {
      card.appendChild(h("p", { class: "adm-empty" }, "Você não tem consulta marcada."));
      card.appendChild(h("div", { class: "book__actions", style: "justify-content:flex-start" }, h("a", { class: "btn btn--primary", href: "agendar.html" }, icon("calendar-check"), "Agendar consulta")));
      return card;
    }
    var msg = "Olá! Sou " + d.patient.name + " e gostaria de remarcar a minha consulta de " + U.fmtLong(a.date) + ", às " + U.fmtTime(a.time) + " (protocolo " + a.protocol + ").";
    card.appendChild(h("div", { class: "pt__next" },
      h("div", { class: "pt__when" }, h("b", null, U.fmtLongCap(a.date)), h("span", null, "às " + U.fmtTime(a.time))),
      h("div", { class: "pt__meta" },
        h("span", { class: "badge badge--" + a.status }, STATUS[a.status]),
        h("p", null, icon(a.modality === "online" ? "video" : "building-hospital"), U.unitOf(U.apptUnit(a)).text),
        a.modality === "online" ? h("p", null, icon("message-circle"), "A equipe combina com você como acessar a consulta por vídeo.")
          : (U.apptUnit(a) === "salvador" ? h("p", null, icon("map-pin"), "Edifício ITC, sala 2512, Rua Arthur de Azevedo Machado, 1459, STIEP, Salvador.") : h("p", null, icon("message-circle"), "A equipe informa o endereço da consulta em " + U.unitOf(U.apptUnit(a)).label + ".")),
        h("p", { class: "hint" }, "Protocolo " + a.protocol))));
    card.appendChild(h("div", { class: "book__actions", style: "justify-content:flex-start" },
      h("a", { class: "btn", href: WA + "?text=" + encodeURIComponent(msg), target: "_blank", rel: "noopener" }, icon("brand-whatsapp"), "Pedir remarcação"),
      U.apptUnit(a) === "salvador" ? h("a", { class: "btn", href: MAPS, target: "_blank", rel: "noopener" }, icon("map-pin"), "Como chegar") : null));
    return card;
  }

  function cardDocs(d) {
    var card = h("section", { class: "adm-card pt__card", "aria-labelledby": "pt-docs-t" }, h("h2", { id: "pt-docs-t" }, "Exames e laudos"));
    if (!d.documents.length) card.appendChild(h("p", { class: "adm-empty" }, "Ainda não há arquivos por aqui. Quando eu liberar um laudo ou uma orientação, ele aparece nesta lista. Você também pode enviar os exames que já tem."));
    else card.appendChild(h("div", { class: "pt__docs" }, d.documents.map(function (x) {
      return h("div", { class: "doc" }, icon("file-certificate"),
        h("div", { class: "doc__body" }, h("b", null, x.title, " ", h("span", { class: "badge " + (x.origin === "paciente" ? "badge--solicitada" : "badge--confirmada") }, x.origin === "paciente" ? "Enviado por você" : "Liberado pela médica")),
          h("small", null, x.kind + " · " + fmtDT(x.created_at))),
        btn("Ver", { cls: "btn--xs", icon: "eye", onclick: function () { viewDoc(x); } }));
    })));
    // envio de exame
    var title = h("input", { id: "up-title", type: "text", maxlength: "120", placeholder: "Ex.: Hemograma de março" });
    var kind = h("select", { id: "up-kind" }, KINDS.map(function (k) { return h("option", { value: k }, k); }));
    var file = h("input", { id: "up-file", type: "file", accept: ".pdf,.jpg,.jpeg,.png,.webp,.txt" });
    var send = btn("Enviar exame", { cls: "btn--primary", icon: "upload", onclick: function () {
      var f = file.files && file.files[0];
      if (!f) { toast("Escolha um arquivo.", true); return; }
      if (title.value.trim().length < 2) { toast("Dê um nome ao exame.", true); title.focus(); return; }
      send.disabled = true;
      A.portalUpload(d.patient.id, f, { title: title.value.trim(), kind: kind.value }).then(function () { reload("Exame enviado. A equipe já pode vê-lo."); }).catch(function (e) { send.disabled = false; fail(e); });
    } });
    card.appendChild(h("div", { class: "pt__up" },
      h("h3", null, "Enviar um exame"),
      h("p", { class: "hint" }, "Envie laudos e imagens de exames que você já fez. Assim, posso conhecê-los antes da consulta. " + (A.mode === "demo" ? "Na demonstração, o limite é 600 KB por arquivo." : "PDF, imagem ou texto, até 10 MB.")),
      h("div", { class: "form__grid" }, field("Nome do exame", title, "up-title"), field("Tipo", kind, "up-kind"), field("Arquivo", file, "up-file", true)),
      h("div", { class: "book__actions", style: "justify-content:flex-end" }, send)));
    return card;
  }

  function viewDoc(x) {
    A.portalDocumentView(x).then(function (v) {
      dialog(function (box, close) {
        box.appendChild(h("h2", null, x.title));
        if (v.text != null) box.appendChild(h("pre", null, v.text));
        else if (/^image\//.test(v.mime || "")) box.appendChild(h("img", { src: v.url, alt: x.title }));
        else if (A.mode === "demo") box.appendChild(h("p", null, "A pré-visualização deste formato não está disponível na demonstração."));
        else box.appendChild(h("p", null, h("a", { class: "btn btn--primary", href: v.url, target: "_blank", rel: "noopener" }, icon("download"), "Abrir o arquivo em nova aba"), " O link é temporário."));
        box.appendChild(h("div", { class: "adm-dialog__actions" }, btn("Fechar", { onclick: function () { close(); } })));
      });
    }).catch(fail);
  }

  function cardHistory(d) {
    var t = U.todayISO(), next = nextAppt(d);
    var rest = d.appointments.filter(function (a) { return !next || a.id !== next.id; });
    var card = h("section", { class: "adm-card pt__card", "aria-labelledby": "pt-hist-t" }, h("h2", { id: "pt-hist-t" }, "Histórico de consultas"));
    if (!rest.length) { card.appendChild(h("p", { class: "adm-empty" }, "Nenhuma consulta anterior.")); return card; }
    card.appendChild(h("ul", { class: "pt__hist" }, rest.map(function (a) {
      return h("li", null, h("span", { class: "pt__hist__d" }, U.fmtShort(a.date)), h("span", null, U.fmtTime(a.time) + " · " + (U.unitOf(U.apptUnit(a)).modality === "online" ? "Online" : "Presencial, " + U.unitOf(U.apptUnit(a)).label)), h("span", { class: "badge badge--" + a.status }, STATUS[a.status]));
    })));
    return card;
  }

  function cardData(d) {
    var p = d.patient, rows = [["Nome", p.name], ["E-mail", p.email || "-"], ["WhatsApp", U.fmtPhone(p.whatsapp)], ["Nascimento", p.birth_date ? U.fmtShort(p.birth_date) : "-"]];
    return h("section", { class: "adm-card pt__card", "aria-labelledby": "pt-data-t" }, h("h2", { id: "pt-data-t" }, "Meus dados"),
      h("dl", { class: "sum pt__data" }, rows.map(function (r) { return h("div", null, h("dt", null, r[0]), h("dd", null, r[1])); })),
      h("p", { class: "hint" }, "Para corrigir algum dado, fale com a equipe pelo ", h("a", { href: WA, target: "_blank", rel: "noopener" }, "WhatsApp"), "."));
  }

  /* ---------------- início ---------------- */
  A.patientSession().then(function (me) { if (me) { S.me = me; start(); } else showLogin(); }).catch(function () { showLogin(); });
})();
