/* Área médica · Recibo de pagamento e relatório "Dados para a contabilidade" (a contabilidade emite as notas fiscais; o sistema não emite).
   Em demonstração tudo fica no navegador e não tem valor fiscal. */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, icon = Med.icon, btn = Med.btn, A = Med.A, U = Med.U, D = Med.D, money = Med.money;
  var EMIT_NAME = "Dra. Aline Souza", EMIT_SUB = "Médica · CRM 24197 BA · RQE 17558", EMIT_CRM = "CRM 24197 BA";

  function lc1(s) { s = String(s || ""); return s.charAt(0).toLowerCase() + s.slice(1); }
  function docLabel(d) { return D.digits(d).length === 14 ? "CNPJ" : "CPF"; }
  function r2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  function me() { return String(Med.user.name).replace(" (demonstração)", ""); }

  /* ---------------- CPF / CNPJ ---------------- */
  function maskDoc(v) {
    var d = String(v || "").replace(/\D/g, "").slice(0, 14), p;
    if (d.length <= 11) { p = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9), d.slice(9, 11)]; return p[0] + (p[1] ? "." + p[1] : "") + (p[2] ? "." + p[2] : "") + (p[3] ? "-" + p[3] : ""); }
    p = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8), d.slice(8, 12), d.slice(12, 14)];
    return p[0] + "." + p[1] + "." + p[2] + "/" + p[3] + (p[4] ? "-" + p[4] : "");
  }
  /* campo com máscara e conferência dos dígitos verificadores */
  function docField(label, value, hint) {
    var el = Med.input({ value: maskDoc(value), inputmode: "numeric", placeholder: "000.000.000-00", maxlength: 18 }), err = h("small", { class: "m-field__err", role: "alert" }, "CPF ou CNPJ inválido. Confira os números.");
    err.hidden = true;
    function check(force) { var d = D.digits(el.value), bad = d.length > 0 && !D.validDoc(d) && (force || d.length === 11 || d.length === 14); err.hidden = !bad; if (bad) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid"); }
    el.addEventListener("input", function () { var m = maskDoc(el.value); if (m !== el.value) el.value = m; check(false); });
    el.addEventListener("blur", function () { check(true); });
    var wrap = Med.field(label, el, hint); wrap.appendChild(err);
    return { wrap: wrap, el: el };
  }

  /* ---------------- dados para preencher (paciente, consulta) ---------------- */
  function lookups() {
    return Promise.all([A.listPatients(""), A.listAppointments({})]).then(function (r) {
      var pats = {}, appts = {}; r[0].forEach(function (p) { pats[p.id] = p; }); r[1].forEach(function (a) { appts[a.id] = a; });
      return { pats: pats, appts: appts };
    }).catch(function () { return { pats: {}, appts: {} }; });
  }
  function serviceText(f, parts) {
    if (f.category === "Consulta") return "Consulta médica";
    if (f.category === "Convênio") return "Consulta médica (convênio)";
    if (f.category === "Locação de sala") return "Locação de sala";
    return parts[0] ? parts[0].trim() : f.category;
  }
  function ctxOfFin(f, L) {
    var a = f.ref ? L.appts[f.ref] : null, p = a ? L.pats[a.patient_id] : null, parts = String(f.description || "").split(" · "), today = U.todayISO(), sd = a ? a.date : f.date;
    return { fin_id: f.id, appt_id: a ? a.id : "", patient_id: p ? p.id : "", patient_cpf: p ? p.cpf || "" : "", payer_name: p ? p.name : (parts[1] || "").trim(), payer_doc: p ? p.cpf || "" : "",
      amount: f.amount, method: f.method || "", service: serviceText(f, parts), service_date: sd > today ? "" : sd };
  }

  /* ---------------- folha do recibo ---------------- */
  function sheetOf(r, cfg) {
    cfg = cfg || D.receiptSettings();
    var day = r.day || U.todayISO(), cancelled = r.status === "cancelado", amt = Number(r.amount) || 0, blank = "________________", hasDoc = !!D.digits(r.payer_doc);
    return h("article", { class: "m-sheet m-sheet--receipt" + (cancelled ? " is-cancelled" : "") },
      cancelled ? h("div", { class: "m-sheet__wm", "aria-hidden": "true" }, "CANCELADO") : null,
      h("header", null, h("b", null, EMIT_NAME), h("span", null, EMIT_SUB), D.digits(cfg.doc) ? h("span", null, docLabel(cfg.doc) + " " + D.fmtDoc(cfg.doc)) : null, cfg.address ? h("span", null, cfg.address) : null),
      h("h2", null, "RECIBO"),
      h("p", { class: "m-sheet__no" }, r.number ? "Nº " + r.number : "Nº gerado ao emitir"),
      h("p", { class: "m-sheet__val" }, amt > 0 ? money(amt) : "R$ ________"),
      h("div", { class: "m-sheet__body" },
        h("p", null, "Recebi de ", h("b", null, r.payer_name || blank), hasDoc ? ", " + docLabel(r.payer_doc) + " " + D.fmtDoc(r.payer_doc) : "", ", a importância de ", h("b", null, amt > 0 ? money(amt) : "R$ ________"), amt > 0 ? " (" + Med.extenso(amt) + ")" : "",
          ", referente a " + lc1(r.service || blank) + (r.service_date ? ", realizada em " + U.fmtShort(r.service_date) : "") + "."),
        r.method ? h("p", null, "Forma de pagamento: " + r.method + ".") : null,
        r.note ? h("p", null, r.note) : null,
        cfg.note ? h("p", null, cfg.note) : null,
        h("p", null, "Para maior clareza, firmo o presente.")),
      h("p", { class: "m-sheet__date" }, (r.city || "Salvador") + ", " + U.fmtLong(day) + "."),
      h("div", { class: "m-sheet__sign" }, h("i"), h("span", null, EMIT_NAME), h("small", null, EMIT_CRM)));
  }
  Med.receiptSheet = sheetOf;

  /* ---------------- ver, imprimir e cancelar ---------------- */
  function cancelDialog(r, closeParent, after) {
    Med.dialog("Cancelar o recibo nº " + r.number + "?", function (b, close) {
      var why = Med.input({ maxlength: 300, placeholder: "Ex.: emitido com o valor errado" });
      b.appendChild(h("p", { class: "m-modal__text" }, "O recibo continua guardado, marcado como cancelado, e o número não é reaproveitado. Depois do cancelamento você pode emitir outro para o mesmo pagamento."));
      b.appendChild(Med.field("Motivo do cancelamento", why));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Voltar", { onclick: close }), btn("Cancelar recibo", { cls: "m-btn--danger", onclick: function () {
        try { D.cancelReceipt(r.id, why.value, Med.user); Med.toast("Recibo cancelado."); close(); closeParent(); if (after) after(); } catch (e) { Med.err(e); }
      } })));
    });
  }
  function viewDialog(r, after) {
    Med.dialog("Recibo nº " + r.number, function (b, close) {
      var cancelled = r.status === "cancelado";
      if (cancelled) b.appendChild(h("p", { class: "m-note m-note--flat" }, icon("alert-triangle"), "Recibo cancelado em " + Med.dt(r.cancelled_at) + " por " + String(r.cancelled_by).replace(" (demonstração)", "") + ". Motivo: " + r.cancel_reason + "."));
      b.appendChild(sheetOf(r));
      b.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), "Emitido em " + Med.dt(r.issued_at) + " por " + String(r.issued_by).replace(" (demonstração)", "") + (A.mode === "demo" ? ". Demonstração: recibo de exemplo, sem valor fiscal." : ".")));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Fechar", { onclick: close }),
        !cancelled && Med.profile() === "titular" ? btn("Cancelar recibo", { cls: "m-btn--danger-ghost", onclick: function () { cancelDialog(r, close, after); } }) : null,
        btn("Imprimir ou salvar em PDF", { cls: "m-btn--primary", icon: "printer", onclick: function () { Med.print(sheetOf(r)); } })));
    }, { wide: true });
  }

  /* ---------------- emitir ---------------- */
  function formDialog(ctx, after) {
    var today = U.todayISO(), linked = !!ctx.fin_id;
    Med.dialog("Recibo de pagamento", function (b, close) {
      var payer = Med.input({ value: ctx.payer_name || "", maxlength: 120, placeholder: "Nome completo de quem pagou" }),
        doc = docField("CPF ou CNPJ de quem pagou (opcional)", ctx.payer_doc, "Aparece no recibo e no relatório para a contabilidade."),
        svc = Med.input({ value: ctx.service || "", maxlength: 160, placeholder: "Ex.: consulta médica" }),
        sdate = Med.input({ type: "date", value: ctx.service_date || "", max: today }),
        amount = Med.input({ type: "number", min: "0", step: "0.01", value: ctx.amount ? String(ctx.amount) : "", placeholder: "0,00", inputmode: "decimal" }),
        method = Med.select([["", "—"]].concat(D.METHODS.map(function (m) { return [m, m]; })), ctx.method || ""),
        note = Med.input({ maxlength: 300, placeholder: "Opcional" }), keep = h("input", { type: "checkbox" }), out = h("div"), cfg = D.receiptSettings();
      if (linked) { amount.readOnly = true; method.disabled = true; }
      keep.checked = true;
      function draft() { return { number: "", payer_name: payer.value.trim(), payer_doc: doc.el.value, service: svc.value.trim(), service_date: sdate.value, amount: Number(amount.value) || 0, method: method.value, note: note.value.trim(), city: "Salvador", status: "emitido", day: today }; }
      function redraw() { out.innerHTML = ""; out.appendChild(sheetOf(draft(), cfg)); }
      [payer, doc.el, svc, amount, note].forEach(function (el) { el.addEventListener("input", redraw); }); [method, sdate].forEach(function (el) { el.addEventListener("change", redraw); });
      if (!D.digits(cfg.doc)) b.appendChild(h("p", { class: "m-note m-note--flat" }, icon("alert-triangle"), "O CPF ou CNPJ de quem emite ainda não foi cadastrado, então não aparece no recibo. A médica titular informa em Equipe e ajustes > Recibos."));
      b.appendChild(h("div", { class: "m-form2" }, Med.field("Recebido de", payer, null, "m-span2"), h("div", { class: "m-span2" }, doc.wrap), Med.field("Referente a", svc, null, "m-span2"),
        Med.field("Data do atendimento", sdate), Med.field("Valor (R$)", amount, linked ? "Vem do lançamento no financeiro." : null), Med.field("Forma de pagamento", method), Med.field("Observação", note, null, "m-span2")));
      if (ctx.patient_id && !D.digits(ctx.patient_cpf)) b.appendChild(h("label", { class: "m-check" }, keep, "Guardar este CPF ou CNPJ na ficha do paciente"));
      b.appendChild(h("h3", { class: "m-modal__sub" }, "Prévia"));
      b.appendChild(out); redraw();
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Emitir recibo", { cls: "m-btn--primary", icon: "check", onclick: function () {
        var rec;
        try {
          rec = D.issueReceipt({ fin_id: ctx.fin_id, patient_id: ctx.patient_id, appt_id: ctx.appt_id, payer_name: payer.value, payer_doc: doc.el.value, service: svc.value, service_date: sdate.value, amount: amount.value, method: method.value, note: note.value }, Med.user);
        } catch (e) { Med.err(e); return; }
        var save = keep.checked && ctx.patient_id && !D.digits(ctx.patient_cpf) && D.validDoc(rec.payer_doc) ? A.savePatient({ id: ctx.patient_id, cpf: maskDoc(rec.payer_doc) }).catch(function () { }) : Promise.resolve();
        save.then(function () { Med.toast("Recibo nº " + rec.number + " emitido."); close(); if (after) after(rec); viewDialog(rec, after); });
      } })));
    }, { wide: true });
  }

  /* ponto de entrada: abre o recibo já emitido ou o formulário para emitir.
     o = { fin: lançamento ou id } | { receipt: id } | { blank: true }; o.after roda ao emitir ou cancelar */
  Med.receiptDialog = function (o) {
    o = o || {};
    if (o.receipt) { var r = D.getReceipt(o.receipt); if (r) viewDialog(r, o.after); return; }
    if (o.fin) {
      var f = typeof o.fin === "string" ? D.finById(o.fin) : o.fin; if (!f) { Med.toast("Lançamento não encontrado.", "err"); return; }
      var ex = D.receiptFor(f.id); if (ex) { viewDialog(ex, o.after); return; }
      lookups().then(function (L) { formDialog(ctxOfFin(f, L), o.after); }); return;
    }
    formDialog({ fin_id: "", payer_name: "", payer_doc: "", amount: "", method: "Pix", service: "Consulta médica", service_date: U.todayISO() }, o.after);
  };
  Med.hasReceipt = function (finId) { return !!D.receiptFor(finId); };

  /* ---------------- aba Recibos no Financeiro ---------------- */
  Med.tabRecibos = function () {
    var T = Med.finTabs, today = U.todayISO(), now = U.parseISO(today), st = { per: "mes", status: "", q: "" }, root = h("div", { class: "m-stack" }), box = h("div", { class: "m-stack" });
    function range() {
      var y = now.getUTCFullYear(), m = now.getUTCMonth();
      if (st.per === "mes") return [U.toISO(new Date(Date.UTC(y, m, 1))), U.toISO(new Date(Date.UTC(y, m + 1, 0)))];
      if (st.per === "ant") return [U.toISO(new Date(Date.UTC(y, m - 1, 1))), U.toISO(new Date(Date.UTC(y, m, 0)))];
      if (st.per === "ano") return [y + "-01-01", y + "-12-31"];
      return ["", ""];
    }
    var search = Med.input({ placeholder: "Buscar por nome ou número", type: "search", maxlength: 60 });
    search.addEventListener("input", function () { st.q = search.value.trim(); draw(); });
    function draw() {
      box.innerHTML = ""; var rg = range(), list = D.listReceipts({ from: rg[0], to: rg[1], status: st.status, q: st.q }), ok = list.filter(function (x) { return x.status === "emitido"; }), tot = ok.reduce(function (s, x) { return s + x.amount; }, 0);
      box.appendChild(h("div", { class: "m-kpis m-kpis--sm" }, [Med.kpi("Recibos emitidos", String(ok.length), { icon: "file-certificate" }), Med.kpi("Valor recibado", money(r2(tot)), { icon: "cash" }), Med.kpi("Cancelados", String(list.length - ok.length), { icon: "x" })]));
      if (!list.length) { box.appendChild(Med.card("Recibos", Med.empty(st.q || st.status ? "Nenhum recibo com esses filtros." : "Nenhum recibo emitido neste período. Emita pelo botão “Recibo” em Lançamentos ou na Agenda, ou use “Novo recibo”.", "file-certificate"))); return; }
      box.appendChild(Med.card("Recibos", Med.table([
        { label: "Nº", cell: function (x) { return h("b", null, x.number); } },
        { label: "Emitido em", cell: function (x) { return U.fmtShort(x.day || x.issued_at.slice(0, 10)); } },
        { label: "Recebido de", cell: function (x) { return h("div", { class: "m-pt" }, h("b", null, x.payer_name), h("small", null, x.service + (x.method ? " · " + x.method : ""))); } },
        { label: "Situação", cell: function (x) { return Med.chip(x.status === "emitido" ? "Emitido" : "Cancelado", x.status === "emitido" ? "done" : "bad"); } },
        { label: "Valor", num: true, cell: function (x) { return h("b", { class: x.status === "cancelado" ? "m-amt m-amt--off" : "m-amt" }, money(x.amount)); } },
        { label: "", cell: function (x) { return h("div", { class: "m-actions" }, btn("Abrir", { cls: "m-btn--xs", icon: "eye", onclick: function () { Med.receiptDialog({ receipt: x.id, after: draw }); } })); } }
      ], list, { label: "Recibos" }), { sub: Med.plural(list.length, "recibo", "recibos") + (st.per === "tudo" ? "" : " no período") }));
    }
    root.appendChild(T.head([btn("Novo recibo", { cls: "m-btn--primary", icon: "plus", onclick: function () { Med.receiptDialog({ blank: true, after: draw }); } })]));
    root.appendChild(T.bar("recibos"));
    root.appendChild(h("div", { class: "m-filters" }, search, Med.seg([["mes", "Este mês"], ["ant", "Mês anterior"], ["ano", "Este ano"], ["tudo", "Tudo"]], st.per, function (v) { st.per = v; draw(); }), Med.seg([["", "Todos"], ["emitido", "Emitidos"], ["cancelado", "Cancelados"]], st.status, function (v) { st.status = v; draw(); })));
    root.appendChild(box); draw();
    return root;
  };

  /* ---------------- ajustes: dados que aparecem no recibo ---------------- */
  Med.receiptSettingsTab = function (body) {
    var cfg = D.receiptSettings(), doc = docField("CPF ou CNPJ de quem emite", cfg.doc, "Informe só o que a contabilidade confirmar. Se ficar vazio, não aparece no recibo."), addr = Med.input({ value: cfg.address, maxlength: 240 }), note = Med.input({ value: cfg.note, maxlength: 240, placeholder: "Opcional. Aparece em todos os recibos." }), prev = h("div");
    function draft() { return { doc: doc.el.value, address: addr.value.trim(), note: note.value.trim() }; }
    function redraw() { prev.innerHTML = ""; prev.appendChild(sheetOf({ payer_name: "", amount: 0, service: "consulta médica", method: "", status: "emitido", day: U.todayISO(), city: "Salvador" }, draft())); }
    [doc.el, addr, note].forEach(function (el) { el.addEventListener("input", redraw); });
    body.appendChild(h("div", { class: "m-grid2 m-grid2--wide" },
      Med.card("Dados que aparecem no recibo", h("div", { class: "m-stack" },
        h("p", { class: "m-note m-note--flat" }, icon("info"), "O nome, o CRM e o RQE vêm do cadastro da médica. A numeração é anual e sequencial (2026/0001, 2026/0002…), e um número cancelado não é reaproveitado."),
        h("div", { class: "m-form2" }, h("div", { class: "m-span2" }, doc.wrap), Med.field("Endereço", addr, null, "m-span2"), Med.field("Observação padrão", note, null, "m-span2")),
        h("div", { class: "m-modal__actions" }, btn("Salvar", { cls: "m-btn--primary", icon: "check", onclick: function () {
          try { D.saveReceiptSettings(draft(), Med.user); Med.toast("Dados do recibo salvos."); } catch (e) { Med.err(e); }
        } }))), { sub: "Quem emite e como o recibo é assinado" }),
      Med.card("Modelo", prev, { sub: "Atualiza enquanto você digita" })));
    redraw();
  };

  /* ================= DADOS PARA A CONTABILIDADE (Financeiro > Contabilidade e Relatórios) ================= */
  function nfRows(P, L) {
    var sm = D.acctMap();
    return D.finBetween(P.from, P.to).filter(function (f) { return f.type === "receita" && f.status === "pago"; }).sort(function (a, b) { return a.date.localeCompare(b.date) || (a.description || "").localeCompare(b.description || ""); }).map(function (f) {
      var c = ctxOfFin(f, L), rc = D.receiptFor(f.id);
      return { id: f.id, date: f.date, category: f.category, name: rc ? rc.payer_name : c.payer_name, doc: D.digits(rc ? rc.payer_doc : c.payer_doc), service: rc ? rc.service : c.service, method: f.method || "", amount: r2(f.amount), receipt: rc ? rc.number : "", sent: sm[f.id] || null };
    });
  }
  function fmtBR(v) { return r2(v).toFixed(2).replace(".", ","); }
  function csvEsc(v) { v = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
  function nfCsv(P, rows, msg, send) {
    var head = ["Item", "Data do recebimento", "Paciente (tomador)", "CPF/CNPJ", "Descrição do serviço", "Forma de pagamento", "Valor (R$)", "Recibo nº", "Nota fiscal nº (contabilidade)", "Observação"];
    var lines = rows.map(function (x, i) { return [i + 1, U.fmtShort(x.date), x.name || "", x.doc ? D.fmtDoc(x.doc) : "", x.service, x.method, fmtBR(x.amount), x.receipt, "", ""].map(csvEsc).join(";"); });
    var tot = rows.reduce(function (s, x) { return s + x.amount; }, 0);
    lines.push(["", "", "", "", "", "Total", fmtBR(tot), "", "", ""].map(csvEsc).join(";"));
    if (msg) lines.push(["", "Mensagem: " + msg, "", "", "", "", "", "", "", ""].map(csvEsc).join(";"));
    if (send) lines.push(["", "Envio nº " + send.number + " · " + P.label + " · registrado em " + Med.dt(send.created_at), "", "", "", "", "", "", "", ""].map(csvEsc).join(";"));
    return "\ufeff" + head.map(csvEsc).join(";") + "\r\n" + lines.join("\r\n");
  }
  function nfSheet(P, rows, msg, send, preview) {
    var cfg = D.receiptSettings(), tot = r2(rows.reduce(function (s, x) { return s + x.amount; }, 0)), noDoc = rows.filter(function (x) { return !x.doc; }).length, sheet = h("article", { class: "m-report m-nf" });
    sheet.appendChild(h("header", { class: "m-report__head" },
      h("div", null, h("small", null, EMIT_NAME + " · Gastroenterologia"), h("h2", null, "Dados para a contabilidade emitir as notas fiscais"), h("p", null, P.label + (send ? " · Envio nº " + send.number : "") + (preview ? " · Prévia, envio não registrado" : ""))),
      h("p", { class: "m-report__meta" }, "Gerado em " + U.fmtShort(U.todayISO()) + " às " + Med.hm(new Date().toISOString()) + " por " + me() + (A.mode === "demo" ? " · Demonstração (dados fictícios)" : ""))));
    sheet.appendChild(h("p", { class: "m-nf__emit" }, h("b", null, "Prestador do serviço: "), EMIT_NAME + ", " + EMIT_CRM + (D.digits(cfg.doc) ? " · " + docLabel(cfg.doc) + " " + D.fmtDoc(cfg.doc) : "") + (cfg.address ? " · " + cfg.address : "")));
    sheet.appendChild(h("p", null, "Seguem os dados " + (rows.length === 1 ? "do recebimento abaixo" : "dos " + rows.length + " recebimentos abaixo") + ", no valor total de " + money(tot) + ", para a emissão das notas fiscais pela contabilidade."));
    if (msg) sheet.appendChild(h("p", { class: "m-nf__msg" }, msg));
    if (!rows.length) { sheet.appendChild(h("p", { class: "m-note m-note--flat" }, "Nenhum recebimento selecionado neste período.")); }
    else {
      var cols = [["#", ""], ["Data", ""], ["Paciente (tomador)", ""], ["Serviço", ""], ["Recibo", ""], ["Valor", "num"], ["NF nº", ""]];
      sheet.appendChild(h("table", { class: "m-rt m-nf__t" }, h("thead", null, h("tr", null, cols.map(function (c) { return h("th", { class: c[1] }, c[0]); }))),
        h("tbody", null, rows.map(function (x, i) {
          return h("tr", null, h("td", null, String(i + 1)), h("td", null, U.fmtShort(x.date)),
            h("td", null, h("b", null, x.name || "Não informado"), h("span", { class: "m-nf__sub" }, x.doc ? docLabel(x.doc) + " " + D.fmtDoc(x.doc) : "CPF/CNPJ não informado")),
            h("td", null, x.service, h("span", { class: "m-nf__sub" }, x.method || "")), h("td", null, x.receipt || "—"), h("td", { class: "num" }, money(x.amount)), h("td", { class: "m-nf__blank" }));
        })),
        h("tfoot", null, h("tr", null, h("td", { colspan: "5" }, "Total · " + Med.plural(rows.length, "recebimento", "recebimentos")), h("td", { class: "num" }, money(tot)), h("td")))));
      if (noDoc) sheet.appendChild(h("p", { class: "m-note m-note--flat" }, icon("alert-triangle"), Med.plural(noDoc, "recebimento está", "recebimentos estão") + " sem CPF ou CNPJ do paciente. A contabilidade pode precisar desse dado para emitir."));
    }
    sheet.appendChild(h("footer", { class: "m-report__foot" }, "Documento interno de apoio à contabilidade; não é nota fiscal. A emissão das notas fiscais é feita pela contabilidade, que define código do serviço, alíquota, retenções e demais campos fiscais. Pagamentos por convênio podem exigir nota em nome da operadora; a contabilidade confirma." + (A.mode === "demo" ? " Demonstração: dados fictícios, sem valor fiscal." : "")));
    return sheet;
  }

  /* nome do arquivo gerado */
  function fileBase(P, send) { return "dados-para-contabilidade" + (send ? "-envio-" + send.number.replace("/", "-") : "") + "-" + P.from + (P.to !== P.from ? "-a-" + P.to : ""); }

  function undoDialog(e, after) {
    Med.dialog("Desfazer o envio nº " + e.number + "?", function (b, close) {
      var why = Med.input({ maxlength: 300, placeholder: "Ex.: o arquivo não chegou a ser enviado" });
      b.appendChild(h("p", { class: "m-modal__text" }, "Voltam para a lista " + Med.plural(e.count, "recebimento", "recebimentos") + " deste envio, que poderão entrar em um novo arquivo. Use só se a contabilidade ainda não emitiu as notas, para não duplicar. O envio continua no histórico, marcado como desfeito."));
      b.appendChild(Med.field("Motivo", why));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Voltar", { onclick: close }), btn("Desfazer envio", { cls: "m-btn--danger", onclick: function () {
        try { D.undoAcctSend(e.id, why.value, Med.user); Med.toast("Envio desfeito. Os recebimentos voltaram para a lista."); close(); after(); } catch (x) { Med.err(x); }
      } })));
    });
  }

  /* devolve o bloco dos dados para a contabilidade no período P ({ from, to, label }) */
  Med.nfRequest = function (P) {
    var box = h("div", { class: "m-stack" }), st = { cats: {}, off: {}, msg: "", reg: true, showSent: false }, L = null, base = [], sentRows = [];
    var tblBox = h("div"), sumBox = h("div", { class: "m-stack" }), sentBox = h("div"), histBox = h("div");
    D.CAT_IN.forEach(function (c) { st.cats[c] = true; });
    box.appendChild(Med.empty("Carregando os recebimentos…", "hourglass"));
    function chosen() { return base.filter(function (x) { return st.cats[x.category] && !st.off[x.id]; }); }

    /* gera o arquivo; se o registro estiver ligado, os recebimentos passam a constar como enviados */
    function generate(fmt) {
      var sel = chosen(), send = null; if (!sel.length) return;
      if (st.reg) { try { send = D.registerAcctSend({ from: P.from, to: P.to, label: P.label, msg: st.msg, format: fmt, rows: sel }, Med.user); } catch (e) { Med.err(e); refresh(); return; } }
      if (fmt === "pdf") Med.print(nfSheet(P, sel, st.msg, send, !st.reg), 700);
      else Med.download(fileBase(P, send) + ".csv", nfCsv(P, sel, st.msg, send), "text/csv;charset=utf-8");
      Med.toast(send ? "Envio nº " + send.number + " registrado com " + Med.plural(send.count, "recebimento", "recebimentos") + ". Eles não entram nos próximos arquivos." : "Arquivo gerado só como prévia. Nada foi registrado como enviado.");
      if (send) { st.off = {}; refresh(); }
    }
    /* reabre um envio já registrado, sem registrar outro */
    function reopen(e, fmt) {
      var Q = { from: e.from, to: e.to, label: e.label };
      if (fmt === "pdf") Med.print(nfSheet(Q, e.rows, e.msg, e, false), 700); else Med.download(fileBase(Q, e) + ".csv", nfCsv(Q, e.rows, e.msg, e), "text/csv;charset=utf-8");
      try { D.noteAcctFormat(e.id, fmt); } catch (x) { }
    }

    function drawSummary() {
      sumBox.innerHTML = ""; var sel = chosen(), tot = r2(sel.reduce(function (s, x) { return s + x.amount; }, 0)), noDoc = sel.filter(function (x) { return !x.doc; }).length;
      sumBox.appendChild(h("div", { class: "m-kpis m-kpis--sm" }, [Med.kpi("Recebimentos listados", String(sel.length), { icon: "file-text" }), Med.kpi("Valor total", money(tot), { icon: "cash" }), Med.kpi("Sem CPF ou CNPJ", String(noDoc), { icon: "alert-triangle", cls: noDoc ? "is-neg" : "" })]));
      if (noDoc) sumBox.appendChild(h("p", { class: "m-note m-note--flat" }, icon("alert-triangle"), "Para preencher o CPF, abra o recibo do pagamento ou a ficha do paciente. A contabilidade pode precisar desse dado."));
      var reg = h("input", { type: "checkbox" }); reg.checked = st.reg; reg.addEventListener("change", function () { st.reg = reg.checked; drawSummary(); });
      sumBox.appendChild(h("div", { class: "m-stack m-stack--tight" }, h("label", { class: "m-check" }, reg, "Registrar como enviado à contabilidade ao gerar o arquivo"),
        h("small", { class: "m-mute" }, st.reg ? "Os recebimentos incluídos ficam marcados como enviados e não aparecem nos próximos arquivos, para a contabilidade não emitir a mesma nota duas vezes." : "Só prévia: nada é registrado e os recebimentos continuam na lista.")));
      sumBox.appendChild(h("div", { class: "m-btnrow" },
        btn("Imprimir ou salvar em PDF", { cls: "m-btn--primary", icon: "printer", disabled: !sel.length, onclick: function () { generate("pdf"); } }),
        btn("Exportar planilha (CSV)", { icon: "download-csv", disabled: !sel.length, onclick: function () { generate("csv"); } })));
    }
    function drawTable() {
      tblBox.innerHTML = ""; var list = base.filter(function (x) { return st.cats[x.category]; });
      if (!list.length) { tblBox.appendChild(sentRows.length && !base.length ? Med.empty("Tudo o que foi recebido neste período já foi enviado à contabilidade.", "check") : Med.empty("Nenhum valor recebido neste período e nas categorias marcadas.", "file-text")); return; }
      tblBox.appendChild(Med.table([
        { label: "Incluir", cell: function (x) { var c = h("input", { type: "checkbox", "aria-label": "Incluir " + (x.name || "recebimento") + " na lista" }); c.checked = !st.off[x.id]; c.addEventListener("change", function () { if (c.checked) delete st.off[x.id]; else st.off[x.id] = true; drawSummary(); }); return c; } },
        { label: "Data", cell: function (x) { return U.fmtShort(x.date); } },
        { label: "Paciente (tomador)", cell: function (x) { return h("div", { class: "m-pt" }, h("b", null, x.name || "Não informado"), x.doc ? h("small", null, docLabel(x.doc) + " " + D.fmtDoc(x.doc)) : h("small", null, Med.chip("sem CPF/CNPJ", "warn"))); } },
        { label: "Serviço", cell: function (x) { return h("div", { class: "m-pt" }, h("span", null, x.service), h("small", null, (x.category !== x.service ? x.category + (x.method ? " · " : "") : "") + (x.method || ""))); } },
        { label: "Recibo", cell: function (x) { return x.receipt ? Med.chip(x.receipt, "done") : h("span", { class: "m-mute" }, "—"); } },
        { label: "Valor", num: true, cell: function (x) { return h("b", { class: "m-amt" }, money(x.amount)); } }
      ], list, { label: "Recebimentos do período" }));
    }
    /* o que já foi enviado neste período (fica fora da lista, para não duplicar) */
    function drawSent() {
      sentBox.innerHTML = ""; if (!sentRows.length) return;
      var tot = r2(sentRows.reduce(function (s, x) { return s + x.amount; }, 0)), body = h("div", { class: "m-stack" });
      body.appendChild(h("p", { class: "m-note m-note--flat" }, icon("check"), Med.plural(sentRows.length, "recebimento deste período já foi enviado", "recebimentos deste período já foram enviados") + " à contabilidade (" + money(tot) + ") e " + (sentRows.length === 1 ? "não aparece" : "não aparecem") + " na lista acima, para não duplicar notas."));
      body.appendChild(h("div", { class: "m-btnrow" }, btn(st.showSent ? "Ocultar a lista" : "Ver os já enviados", { cls: "m-btn--xs", icon: st.showSent ? "eye-off" : "eye", onclick: function () { st.showSent = !st.showSent; drawSent(); } })));
      if (st.showSent) body.appendChild(Med.table([
        { label: "Data", cell: function (x) { return U.fmtShort(x.date); } },
        { label: "Paciente", cell: function (x) { return h("b", null, x.name || "Não informado"); } },
        { label: "Valor", num: true, cell: function (x) { return h("span", { class: "m-amt" }, money(x.amount)); } },
        { label: "Envio", cell: function (x) { return Med.chip("nº " + x.sent.number, "done"); } },
        { label: "Enviado em", cell: function (x) { return Med.dt(x.sent.at); } }
      ], sentRows, { label: "Recebimentos já enviados" }));
      sentBox.appendChild(Med.card("Já enviados à contabilidade neste período", body));
    }
    /* histórico de todos os envios */
    function drawHist() {
      histBox.innerHTML = ""; var list = D.listAcctSends(), titular = Med.profile() === "titular";
      var body = !list.length ? Med.empty("Nenhum envio registrado ainda. Ao gerar o arquivo, o envio fica registrado aqui.", "file-text") : Med.table([
        { label: "Envio", cell: function (x) { return h("b", null, "nº " + x.number); } },
        { label: "Enviado em", cell: function (x) { return h("div", { class: "m-pt" }, h("span", null, Med.dt(x.created_at)), h("small", null, "por " + String(x.by).replace(" (demonstração)", ""))); } },
        { label: "Período", cell: function (x) { return x.label; } },
        { label: "Recebimentos", num: true, cell: function (x) { return h("div", { class: "m-pt" }, h("b", { class: x.status === "ativo" ? "m-amt" : "m-amt m-amt--off" }, money(x.total)), h("small", null, Med.plural(x.count, "recebimento", "recebimentos"))); } },
        { label: "Situação", cell: function (x) { return x.status === "ativo" ? Med.chip("Enviado", "done") : h("div", { class: "m-pt" }, Med.chip("Desfeito", "bad"), h("small", null, U.fmtShort(x.undone_at.slice(0, 10)) + " · " + x.undo_reason)); } },
        { label: "", cell: function (x) {
          if (x.status !== "ativo") return h("span", { class: "m-mute" }, "—");
          return h("div", { class: "m-actions" }, btn("PDF", { cls: "m-btn--xs", icon: "printer", onclick: function () { reopen(x, "pdf"); } }), btn("Planilha", { cls: "m-btn--xs", icon: "download-csv", onclick: function () { reopen(x, "csv"); } }),
            titular ? btn("Desfazer", { cls: "m-btn--xs m-btn--danger-ghost", onclick: function () { undoDialog(x, refresh); } }) : null);
        } }
      ], list, { label: "Envios à contabilidade" });
      histBox.appendChild(Med.card("Envios à contabilidade", body, { sub: "Cada arquivo gerado fica registrado. Os recebimentos de um envio não voltam nos próximos arquivos." }));
    }
    function refresh() {
      var all = nfRows(P, L); base = all.filter(function (x) { return !x.sent; }); sentRows = all.filter(function (x) { return !!x.sent; });
      drawTable(); drawSummary(); drawSent(); drawHist();
    }
    Promise.all([D.ensureFinance(), lookups()]).then(function (res) {
      L = res[1]; box.innerHTML = "";
      var msg = Med.input({ maxlength: 240, placeholder: "Opcional. Ex.: emitir até o dia 10" }); msg.addEventListener("input", function () { st.msg = msg.value.trim(); });
      var cats = h("div", { class: "m-filters" }, D.CAT_IN.map(function (c) {
        var k = h("input", { type: "checkbox" }); k.checked = true; k.addEventListener("change", function () { st.cats[c] = k.checked; drawTable(); drawSummary(); });
        return h("label", { class: "m-check" }, k, c);
      }));
      var pend = D.finBetween(P.from, P.to).filter(function (f) { return f.type === "receita" && f.status === "previsto"; }).length;
      box.appendChild(Med.card("Dados para a contabilidade", h("div", { class: "m-stack" },
        h("p", { class: "m-note m-note--flat" }, icon("info"), "Lista os valores recebidos no período, um por linha, com os dados que a contabilidade precisa para emitir as notas fiscais. O sistema não emite nota fiscal: a emissão é da contabilidade, que define código do serviço, alíquota e retenções. Quem já foi enviado em um arquivo anterior não aparece de novo. Desmarque o que não precisa de nota." + (pend ? " " + Med.plural(pend, "valor previsto, ainda não recebido, não entra", "valores previstos, ainda não recebidos, não entram") + "." : "")),
        h("div", null, h("small", { class: "m-rctl__l" }, "Incluir categorias"), cats),
        Med.field("Mensagem para a contabilidade", msg)), { sub: P.label }));
      box.appendChild(sumBox); box.appendChild(Med.card("Recebimentos do período", tblBox, { sub: "Ainda não enviados. Marque os que entram no relatório" }));
      box.appendChild(sentBox); box.appendChild(histBox);
      refresh();
    });
    return box;
  };
})();
