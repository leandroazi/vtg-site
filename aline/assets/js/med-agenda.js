/* Área médica · Painel, Atendimento de hoje e Agenda */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, icon = Med.icon, btn = Med.btn, A = Med.A, U = Med.U, D = Med.D, C = Med.charts;
  var DOC_COLORS = [C.C.teal, C.C.terra, C.C.lilac, "#6B7F3A"];

  function docColor(id) { var l = D.doctors(), i = 0; l.forEach(function (d, k) { if (d.id === id) i = k; }); return DOC_COLORS[i % DOC_COLORS.length]; }
  function myDoctor() { return Med.user.role === "medico" ? Med.user.doctor_id : ""; }
  function minsOf(t) { return D.mins(t); }
  function wk(date) { var wd = U.weekday(date); return U.addDays(date, -((wd + 6) % 7)); }
  function pName(a) { return (a.patient && a.patient.name) || "(sem cadastro)"; }
  function ms(a, k1, k2) { var x = Date.parse(a[k1]), y = Date.parse(a[k2]); return (isFinite(x) && isFinite(y) && y > x) ? y - x : null; }
  function avg(arr) { arr = arr.filter(function (x) { return x != null; }); return arr.length ? arr.reduce(function (s, x) { return s + x; }, 0) / arr.length : null; }
  function bizDays(from, to) { var n = 0; for (var d = from; d <= to; d = U.addDays(d, 1)) { var w = U.weekday(d); if (w > 0 && w < 6) n++; } return n; }
  function dayLabel(d) { return d.slice(8, 10) + "/" + d.slice(5, 7); }

  /* ---------------- ações sobre uma consulta (usadas no Hoje e na Agenda) ---------------- */
  function setStatus(a, status, msg, after) {
    return A.updateAppointment(a.id, { status: status }).then(function (r) { if (msg) Med.toast(msg); if (after) after(r); return r; }).catch(Med.err);
  }
  function finishDialog(a) {
    var d = ms(a, "started_at", "ended_at"), w = ms(a, "checked_in_at", "started_at");
    Med.dialog("Atendimento encerrado", function (b, close) {
      b.appendChild(h("div", { class: "m-done" }, h("div", null, h("small", null, "Duração do atendimento"), h("strong", null, Med.dur(d))), h("div", null, h("small", null, "Tempo de espera"), h("strong", null, Med.dur(w))), h("div", null, h("small", null, "Paciente"), h("strong", null, pName(a)))));
      b.appendChild(h("p", { class: "m-modal__text" }, "Início ", Med.hm(a.started_at), " · fim ", Med.hm(a.ended_at), ". O tempo ficou registrado e entra nos indicadores do painel."));
      if (!Med.can("finance") || a.doctor_id !== "dr-aline") { b.appendChild(h("div", { class: "m-modal__actions" }, btn("Concluir", { cls: "m-btn--primary", onclick: close }))); return; }
      var pay = D.paymentOf(a.id);
      if (pay && pay.status === "pago") { /* a recepção já lançou: só sinaliza */
        b.appendChild(h("p", { class: "m-paid" }, icon("check"), h("span", null, h("b", null, "Pagamento já registrado"), " · " + Med.money(pay.amount) + (pay.method ? " · " + pay.method : "") + (pay.by ? " · lançado por " + String(pay.by).replace(" (demonstração)", "") : ""))));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn(D.receiptFor(pay.id) ? "Ver recibo" : "Emitir recibo", { icon: "file-certificate", onclick: function () { Med.receiptDialog({ fin: pay.id }); } }), btn("Concluir", { cls: "m-btn--primary", onclick: close }))); return;
      }
      if (pay) { /* lançado como a receber */
        b.appendChild(h("p", { class: "m-paid m-paid--wait" }, icon("hourglass"), h("span", null, h("b", null, "Pagamento a receber"), " · " + Med.money(pay.amount) + (pay.method ? " · " + pay.method : "") + ". A recepção já lançou; falta confirmar o recebimento.")));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Agora não", { onclick: close }), btn("Marcar como recebido", { cls: "m-btn--primary", icon: "check", onclick: function () { try { D.markPaid(pay.id, Med.user); Med.toast("Recebimento confirmado."); close(); } catch (e) { Med.err(e); } } })));
        return;
      }
      var val = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00", inputmode: "decimal" }), met = Med.select(D.METHODS, "Pix");
      b.appendChild(h("h3", { class: "m-modal__sub" }, "Registrar recebimento (opcional)"));
      b.appendChild(h("div", { class: "m-form2" }, Med.field("Valor recebido (R$)", val), Med.field("Forma de pagamento", met)));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Agora não", { onclick: close }), btn("Lançar no financeiro", { cls: "m-btn--primary", icon: "cash", onclick: function () {
        try { D.saveFin({ date: a.date, type: "receita", category: "Consulta", description: "Consulta · " + pName(a), amount: val.value, method: met.value, status: "pago", ref: a.id }, Med.user); Med.toast("Recebimento lançado no financeiro."); close(); } catch (e) { Med.err(e); }
      } })));
    });
  }
  /* ---------------- pagamento da consulta (recepção e titular) ---------------- */
  function payable(a) { return Med.can("finance") && (a.doctor_id || "dr-aline") === "dr-aline" && ["confirmada", "aguardando", "atendimento", "realizada"].indexOf(a.status) > -1; }
  function payDialog(a, after) {
    Med.dialog("Registrar pagamento", function (b, close) {
      var val = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00", inputmode: "decimal" }), met = Med.select(D.METHODS, "Pix"), st = "pago";
      b.appendChild(h("p", { class: "m-modal__text" }, pName(a) + " · " + U.fmtShort(a.date) + " às " + U.fmtTime(a.time) + ". Quando a médica encerrar o atendimento, o sistema mostra que o pagamento já foi lançado."));
      b.appendChild(h("div", { class: "m-form2" }, Med.field("Valor (R$)", val), Med.field("Forma de pagamento", met), Med.field("Situação", Med.seg([["pago", "Recebido"], ["previsto", "A receber"]], "pago", function (v) { st = v; }), null, "m-span2")));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Registrar", { cls: "m-btn--primary", icon: "cash", onclick: function () {
        try { D.savePayment(a, { amount: val.value, method: met.value, status: st }, Med.user); Med.toast("Pagamento registrado."); close(); if (after) after(); } catch (e) { Med.err(e); }
      } })));
    });
  }
  /* situação do pagamento: etiqueta + botão quando falta registrar */
  function payCell(a, after) {
    if (!payable(a)) return h("span", { class: "m-mute" }, "—");
    var p = D.paymentOf(a.id);
    if (!p) return btn("Registrar pagamento", { cls: "m-btn--xs", icon: "cash", onclick: function () { payDialog(a, after); } });
    if (p.status === "pago") { var rc = D.receiptFor(p.id); return h("div", { class: "m-pay" }, Med.chip("Pago", "ok"), h("small", null, Med.money(p.amount) + (p.method ? " · " + p.method : "")), btn(rc ? "Recibo" : "Emitir recibo", { cls: "m-btn--xs", icon: "file-certificate", title: rc ? "Ver o recibo nº " + rc.number : "Emitir o recibo deste pagamento", onclick: function () { Med.receiptDialog({ fin: p.id, after: after }); } })); }
    return h("div", { class: "m-pay" }, Med.chip("A receber", "warn"), h("small", null, Med.money(p.amount) + (p.method ? " · " + p.method : "")), btn("Recebido", { cls: "m-btn--xs", icon: "check", onclick: function () { try { D.markPaid(p.id, Med.user); Med.toast("Recebimento confirmado."); if (after) after(); } catch (e) { Med.err(e); } } }));
  }
  Med.payCell = payCell;
  /* depois de confirmar um pedido do site: se o paciente ainda não tem acesso à Área do paciente, a equipe decide se libera */
  function offerAccess(a) {
    var p = a.patient; if (!p || p.portal_enabled !== false || !/^\S+@\S+\.\S+$/.test(p.email || "")) return;
    Med.dialog("Área do paciente", function (b, close) {
      b.appendChild(h("p", { class: "m-modal__text" }, "Consulta confirmada. " + Med.firstName(p.name) + " ainda não tem acesso à Área do paciente. Liberando, entra com o e-mail " + p.email + " e vê as consultas e só os documentos que a equipe liberar."));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Agora não", { onclick: close }),
        btn("Liberar acesso", { cls: "m-btn--primary", icon: "key", onclick: function () { A.setPortalAccess(p.id, true).then(function () { close(); Med.toast("Acesso de " + Med.firstName(p.name) + " liberado."); }).catch(Med.err); } })));
    });
  }
  /* devolve os botões adequados ao estado da consulta e ao perfil de quem está usando */
  function actions(a, done, o) {
    o = o || {}; var out = [], doc = Med.can("attend") && (a.doctor_id || "dr-aline") === myDoctor();
    function go(status, msg, extra) { return function () { setStatus(a, status, msg, function (r) { if (extra) extra(r); done(r); }); }; }
    if (a.status === "solicitada") { out.push(btn("Confirmar", { cls: "m-btn--primary m-btn--xs", icon: "check", onclick: go("confirmada", "Consulta confirmada.", function () { offerAccess(a); }) })); }
    if (a.status === "solicitada" || a.status === "confirmada") {
      if (a.status === "confirmada") out.push(btn("Chegou", { cls: "m-btn--xs" + (doc ? "" : " m-btn--primary"), icon: "user-circle", onclick: go("aguardando", "Chegada registrada.") }));
      if (doc && a.status === "confirmada") out.push(btn("Iniciar", { cls: "m-btn--primary m-btn--xs", icon: "play", onclick: go("atendimento", "Atendimento iniciado.") }));
      if (a.status === "confirmada") out.push(btn("Faltou", { cls: "m-btn--xs", onclick: go("faltou", "Marcada como falta.") }));
      out.push(btn("Cancelar", { cls: "m-btn--xs m-btn--danger-ghost", onclick: function () { Med.confirm("Cancelar esta consulta?", pName(a) + " · " + U.fmtShort(a.date) + " às " + U.fmtTime(a.time) + ".", go("cancelada", "Consulta cancelada."), "Cancelar consulta", true); } }));
    }
    if (a.status === "aguardando") {
      if (doc) out.push(btn("Iniciar atendimento", { cls: "m-btn--primary m-btn--xs", icon: "play", onclick: go("atendimento", "Atendimento iniciado.") }));
      out.push(btn("Faltou", { cls: "m-btn--xs", onclick: go("faltou", "Marcada como falta.") }));
    }
    if (a.status === "atendimento" && doc) out.push(btn("Encerrar atendimento", { cls: "m-btn--primary m-btn--xs", icon: "stop", onclick: function () { setStatus(a, "realizada", "", function (r) { done(r); if (r && r.ended_at) finishDialog(Object.assign({}, a, r)); }); } }));
    return out;
  }
  Med.apptActions = actions;

  /* ---------------- PAINEL ---------------- */
  Med.views.painel = function (r, token) {
    var today = U.todayISO(), days = 30, docFilter = Med.can("allDoctors") ? "" : myDoctor(), root = h("div", { class: "m-stack" }), body = h("div", { class: "m-stack" });
    var hello = Med.firstName(Med.user.name), p = Med.profile();
    function render() {
      var from = U.addDays(today, -(days - 1));
      return Promise.all([A.listAppointments({ from: U.addDays(today, -Math.max(days, 90)), to: U.addDays(today, 60) }), Med.can("finance") ? D.ensureFinance() : Promise.resolve(), Med.crmPanel ? Med.crmPanel() : Promise.resolve(null)]).then(function (res) {
        if (Med.stale(token)) return;
        var all = res[0].filter(function (a) { return !docFilter || (a.doctor_id || "dr-aline") === docFilter; }), inP = all.filter(function (a) { return a.date >= from && a.date <= today; });
        var done = inP.filter(function (a) { return a.status === "realizada"; }), faltas = inP.filter(function (a) { return a.status === "faltou"; }), canc = inP.filter(function (a) { return a.status === "cancelada"; });
        var avgD = avg(done.map(function (a) { return ms(a, "started_at", "ended_at"); })), avgW = avg(done.map(function (a) { return ms(a, "checked_in_at", "started_at"); }));
        var nDocs = docFilter ? 1 : Math.max(1, D.doctors().length), cap = bizDays(from, today) * 510 * nDocs;
        var booked = inP.filter(function (a) { return a.status !== "cancelada"; }).reduce(function (s, a) { return s + (a.duration || 45); }, 0);
        var pend = all.filter(function (a) { return a.status === "solicitada" && a.date >= today; });
        var tod = all.filter(function (a) { return a.date === today && a.status !== "cancelada"; });
        body.innerHTML = "";
        /* faixa "agora" */
        var cnt = function (st) { return tod.filter(function (a) { return a.status === st; }).length; };
        body.appendChild(h("a", { class: "m-now", href: "#/hoje" }, h("div", null, h("small", null, "Hoje, " + U.fmtLongCap(today)), h("strong", null, tod.length ? Med.plural(tod.length, "consulta", "consultas") : "Sem consultas hoje")),
          h("ul", null, [["Na recepção", cnt("aguardando")], ["Em atendimento", cnt("atendimento")], ["Concluídas", cnt("realizada")], ["Ainda por vir", cnt("confirmada") + cnt("solicitada")]].map(function (x) { return h("li", null, h("b", null, String(x[1])), h("span", null, x[0])); })),
          h("span", { class: "m-now__go" }, "Abrir", icon("arrow-right"))));
        /* indicadores */
        var kp = [
          Med.kpi("Consultas realizadas", String(done.length), { icon: "check", note: "nos últimos " + days + " dias" }),
          Med.kpi("Tempo médio de consulta", Med.dur(avgD), { icon: "clock", note: avgD ? "medido do início ao fim do atendimento" : "aparece após os primeiros atendimentos" }),
          Med.kpi("Espera média na recepção", Med.dur(avgW), { icon: "hourglass", note: "da chegada ao início" }),
          Med.kpi("Taxa de faltas", Med.pct(faltas.length / Math.max(1, done.length + faltas.length)), { icon: "alert-triangle", note: Med.plural(faltas.length, "falta", "faltas") + " · " + Med.plural(canc.length, "cancelada", "canceladas") }),
          Med.kpi("Ocupação da agenda", Med.pct(booked / cap), { icon: "calendar-check", note: "horas agendadas ÷ horas de 8h30 às 17h" })
        ];
        if (Med.can("finance")) {
          var fin = D.finBetween(from, today), inc = 0, out = 0;
          fin.forEach(function (f) { if (f.status === "pago") { if (f.type === "receita") inc += f.amount; else out += f.amount; } });
          kp.push(Med.kpi("Saldo do período", Med.money(inc - out), { icon: "wallet", note: "recebido " + Med.money(inc) + " · pago " + Med.money(out), cls: inc - out < 0 ? "is-neg" : "" }));
        }
        body.appendChild(h("div", { class: "m-kpis" }, kp));
        /* fechamento automático do caixa aguardando conferência (médica titular) */
        var rev = Med.profile() === "titular" ? D.pendingReviews() : [];
        if (rev.length) body.appendChild(Med.card("Caixa encerrado automaticamente", h("div", null, h("p", { class: "m-note m-note--flat" }, icon("alert-triangle"), "Não houve fechamento manual " + (rev.length > 1 ? "nestes dias" : "neste dia") + ", então o sistema encerrou o caixa à meia-noite. Confira os valores para confirmar."),
          h("ul", { class: "m-list" }, rev.slice(0, 5).map(function (c) { var t = c.totals; return h("li", null, h("div", null, h("b", null, U.fmtLongCap(c.date)), h("small", null, "Recebido " + Med.money(t.in_paid) + " · pago " + Med.money(t.out_paid) + " · saldo " + Med.money(t.balance))), h("div", { class: "m-list__act" }, h("a", { class: "m-btn m-btn--xs m-btn--primary", href: "#/financeiro/fechamento" }, icon("check"), "Conferir"))); }))), { sub: Med.plural(rev.length, "dia aguarda", "dias aguardam") + " a sua conferência.", cls: "m-card--accent" }));
        /* a confirmar */
        if (pend.length) body.appendChild(Med.card("Pedidos para confirmar", h("ul", { class: "m-list" }, pend.slice(0, 5).map(function (a) {
          return h("li", null, h("div", null, h("b", null, pName(a)), h("small", null, U.fmtShort(a.date) + " às " + U.fmtTime(a.time) + " · " + (U.unitOf(U.apptUnit(a)) || {}).label + (docFilter ? "" : " · " + D.doctorName(a.doctor_id || "dr-aline")))), h("div", { class: "m-list__act" }, actions(a, render)));
        })), { sub: pend.length > 5 ? "Mostrando 5 de " + pend.length + ". Os demais estão na agenda." : "Origem: pedidos feitos pelo site.", cls: "m-card--accent" }));
        /* atalho do CRM (demonstração) */
        if (res[2]) body.appendChild(res[2]);
        /* gráficos */
        var step = days <= 14 ? 1 : 7, buckets = [], k, start = days <= 14 ? from : wk(from);
        for (k = start; k <= today; k = U.addDays(k, step)) buckets.push(k);
        var perB = buckets.map(function (b0) { var e = U.addDays(b0, step - 1); var list = inP.concat(all.filter(function (a) { return a.date < from && a.date >= b0; })).filter(function (a) { return a.date >= b0 && a.date <= e; }); return { b: b0, n: list.filter(function (a) { return a.status === "realizada"; }).length, f: list.filter(function (a) { return a.status === "faltou"; }).length }; });
        var colData = perB.map(function (x) { return { label: dayLabel(x.b), v: [x.n, x.f], tipHead: step === 1 ? U.fmtLongCap(x.b) : "Semana de " + U.fmtShort(x.b) }; });
        var ser = [{ name: "Realizadas", color: C.C.teal }, { name: "Faltas", color: C.C.terra }];
        var charts = h("div", { class: "m-grid2" });
        charts.appendChild(C.card("Consultas por " + (step === 1 ? "dia" : "semana"), "Realizadas e faltas no período", C.columns({ data: colData, series: ser, height: 220, labelW: 40, values: false }), { cols: [{ label: step === 1 ? "Dia" : "Semana" }, { label: "Realizadas", num: true }, { label: "Faltas", num: true }].map(function (c, i) { c.cell = function (x) { return [x.label, x.v[0], x.v[1]][i]; }; return c; }), rows: colData.map(function (d) { return { label: d.label, v: d.v }; }) }, C.legend(ser)));
        /* tempo por médico */
        var byDoc = {}; done.forEach(function (a) { var id = a.doctor_id || "dr-aline"; (byDoc[id] = byDoc[id] || []).push(a); });
        var tdata = Object.keys(byDoc).map(function (id) { var d1 = avg(byDoc[id].map(function (a) { return ms(a, "started_at", "ended_at"); })); return { id: id, label: D.doctorName(id), value: d1 ? Math.round(d1 / 60000) : 0, note: Med.plural(byDoc[id].length, "consulta medida", "consultas medidas"), color: docColor(id) }; }).filter(function (x) { return x.value > 0; });
        if (tdata.length > 1) charts.appendChild(C.card("Tempo médio por médico", "Em minutos, do início ao fim do atendimento", C.hbars({ data: tdata, fmt: function (v) { return v + " min"; }, name: "Duração média" })));
        else {
          var bands = [["Até 20 min", 0, 20], ["21 a 30 min", 20, 30], ["31 a 45 min", 30, 45], ["46 a 60 min", 45, 60], ["Mais de 60 min", 60, 1e9]], durs = done.map(function (a) { return ms(a, "started_at", "ended_at"); }).filter(function (x) { return x != null; }).map(function (x) { return x / 60000; });
          var bdata = bands.map(function (b) { return { label: b[0], value: durs.filter(function (m) { return m > b[1] && m <= b[2] || (b[1] === 0 && m <= 20); }).length, note: "consultas" }; });
          charts.appendChild(C.card("Duração das consultas", "Quantas consultas cada faixa de tempo reúne", durs.length ? C.hbars({ data: bdata, fmt: function (v) { return String(v); }, name: "Consultas" }) : Med.empty("Os tempos aparecem aqui depois dos primeiros atendimentos medidos.", "clock")));
        }
        /* semana: dias mais cheios */
        var wdN = [0, 0, 0, 0, 0, 0, 0], wdC = [0, 0, 0, 0, 0, 0, 0], seen = {};
        done.forEach(function (a) { wdN[U.weekday(a.date)]++; seen[a.date] = 1; }); Object.keys(seen).forEach(function (d) { wdC[U.weekday(d)]++; });
        var wdData = [1, 2, 3, 4, 5, 6].map(function (i) { return { label: U.DAYS_SHORT[i], v: [wdC[i] ? Math.round((wdN[i] / wdC[i]) * 10) / 10 : 0], tipHead: U.DAYS[i] + " (média por dia com atendimento)" }; });
        charts.appendChild(C.card("Dias da semana mais movimentados", "Média de consultas realizadas por dia", C.columns({ data: wdData, series: [{ name: "Consultas por dia", color: C.C.teal }], height: 200, values: true, fmt: function (v) { return String(v).replace(".", ","); } })));
        if (Med.can("finance")) {
          var months = [2, 1, 0].map(function (m) { var d0 = U.parseISO(today); d0.setUTCDate(1); d0.setUTCMonth(d0.getUTCMonth() - m); var y = d0.getUTCFullYear(), mo = d0.getUTCMonth(); var a0 = U.toISO(d0), b0 = U.toISO(new Date(Date.UTC(y, mo + 1, 0))); return { label: U.MONTHS[mo].slice(0, 3).toLowerCase(), from: a0, to: b0 > today ? today : b0, name: U.MONTHS[mo] + " de " + y }; });
          var mdata = months.map(function (m) { var i = 0, o = 0; D.finBetween(m.from, m.to).forEach(function (f) { if (f.status !== "pago") return; if (f.type === "receita") i += f.amount; else o += f.amount; }); return { label: m.label, v: [i, o], tipHead: m.name + (m.to === today ? " (até hoje)" : "") }; });
          var ser2 = [{ name: "Receitas", color: C.C.teal }, { name: "Despesas", color: C.C.terra }];
          charts.appendChild(C.card("Receitas e despesas por mês", "Valores já recebidos e pagos", C.columns({ data: mdata, series: ser2, height: 200, fmt: Med.money, fmtAxis: function (v, ax) { return ax ? C.compact(v) : Med.money(v); }, values: false }), { cols: [{ label: "Mês", cell: function (x) { return x.tipHead; } }, { label: "Receitas", num: true, cell: function (x) { return Med.money(x.v[0]); } }, { label: "Despesas", num: true, cell: function (x) { return Med.money(x.v[1]); } }], rows: mdata }, C.legend(ser2)));
        }
        body.appendChild(charts);
        body.appendChild(h("p", { class: "m-note" }, icon("info"), "Os tempos vêm dos botões “Iniciar atendimento” e “Encerrar atendimento” na tela de hoje. " + (A.mode === "demo" ? "Na demonstração, parte do histórico é fictícia para mostrar os gráficos." : "")));
      });
    }
    root.appendChild(Med.pageHead("Olá, " + hello, p === "secretaria" ? "Visão geral da rotina do consultório." : "Visão geral dos atendimentos e do consultório."));
    var filters = h("div", { class: "m-filters" }, Med.seg([[7, "7 dias"], [30, "30 dias"], [90, "90 dias"]], days, function (v) { days = v; render(); }));
    if (Med.can("allDoctors") && D.doctors().length > 1) { var sel = Med.select([["", "Todos os médicos"]].concat(D.doctors().map(function (d) { return [d.id, d.name]; })), ""); sel.setAttribute("aria-label", "Médico"); sel.addEventListener("change", function () { docFilter = sel.value; render(); }); filters.appendChild(sel); }
    root.appendChild(filters); root.appendChild(body);
    return render().then(function () { return root; });
  };

  /* ---------------- HOJE ---------------- */
  Med.views.hoje = function (r, token) {
    var today = U.todayISO(), mine = myDoctor(), scope = mine || "", root = h("div", { class: "m-stack" }), listEl = h("div"), liveEl = h("div"), list = [];
    function load() {
      return A.listAppointments({ from: today, to: today }).then(function (res) { if (Med.stale(token)) return; list = res.filter(function (a) { return a.status !== "cancelada"; }); draw(); });
    }
    function draw() {
      var rows = list.filter(function (a) { return !scope || (a.doctor_id || "dr-aline") === scope; }), live = rows.filter(function (a) { return a.status === "atendimento" && (a.doctor_id || "dr-aline") === (mine || a.doctor_id); });
      listEl.innerHTML = ""; liveEl.innerHTML = "";
      /* em atendimento: cronômetro */
      live.forEach(function (a) {
        var timer = h("strong", { class: "m-live__t" }, Med.clock(Date.now() - Date.parse(a.started_at))), bar = h("i"), sched = (a.duration || 45) * 60000;
        var upd = function () { var e = Date.now() - Date.parse(a.started_at); timer.textContent = Med.clock(e); bar.style.width = Math.min(100, (e / sched) * 100) + "%"; liveBox.classList.toggle("is-over", e > sched); }, openBtn = null;
        var liveBox = h("section", { class: "m-live" }, h("div", { class: "m-live__top" }, Med.chip("Em atendimento", "live"), h("span", null, "Iniciado às " + Med.hm(a.started_at) + " · previsto " + (a.duration || 45) + " min")), h("h2", null, pName(a)), timer, h("div", { class: "m-live__bar", "aria-hidden": "true" }, bar),
          h("div", { class: "m-live__act" }, Med.apptActions(a, load), (a.doctor_id || "dr-aline") === mine && a.patient ? h("a", { class: "m-btn m-btn--xs", href: "#/pacientes/" + a.patient.id }, icon("clipboard"), "Abrir prontuário") : null));
        upd(); Med.tick(upd, 1000); liveEl.appendChild(liveBox);
      });
      var order = { atendimento: 0, aguardando: 1, confirmada: 2, solicitada: 3, realizada: 4, faltou: 5 };
      rows = rows.slice().sort(function (a, b) { return a.time.localeCompare(b.time); });
      if (!rows.length) { listEl.appendChild(Med.card("Fila do dia", Med.empty("Nenhuma consulta marcada para hoje.", "calendar-event"))); return; }
      var waitCells = [];
      var tbl = Med.table([
        { label: "Horário", cell: function (a) { return h("b", null, U.fmtTime(a.time)); } },
        { label: "Paciente", cell: function (a) { return h("div", { class: "m-pt" }, h("b", null, pName(a)), h("small", null, (a.first_visit ? "Primeira consulta" : "Retorno") + ((U.unitOf(U.apptUnit(a)) || {}).modality === "online" ? " · online" : ""))); } },
        Med.can("allDoctors") ? { label: "Médico", cell: function (a) { return h("span", { class: "m-dot", style: "--c:" + docColor(a.doctor_id || "dr-aline") }, D.doctorName(a.doctor_id || "dr-aline")); } } : null,
        { label: "Situação", cell: function (a) {
          var w = a.status === "aguardando" ? h("small", { class: "m-wait" }) : (a.status === "realizada" && a.started_at ? h("small", null, "durou " + Med.dur(ms(a, "started_at", "ended_at")) + (a.checked_in_at ? " · espera " + Med.dur(ms(a, "checked_in_at", "started_at")) : "")) : null);
          if (a.status === "aguardando") waitCells.push([w, a]);
          return h("div", { class: "m-st" }, Med.badge(a.status), w);
        } },
        Med.can("finance") ? { label: "Pagamento", cell: function (a) { return payCell(a, load); } } : null,
        { label: "Ações", cell: function (a) { return h("div", { class: "m-actions" }, Med.apptActions(a, load)); } }
      ].filter(Boolean), rows, { label: "Fila do dia", rowClass: function (a) { return "is-" + a.status; } });
      if (!Med.can("allDoctors") || !D.doctors().length) { /* parceiro: coluna do médico é redundante, mas mantida por clareza */ }
      var upW = function () { waitCells.forEach(function (c) { c[0].textContent = "aguarda há " + Med.dur(Date.now() - Date.parse(c[1].checked_in_at || c[1].created_at)); }); }; upW(); if (waitCells.length) Med.tick(upW, 30000);
      listEl.appendChild(Med.card("Fila do dia", tbl, { sub: Med.plural(rows.length, "consulta", "consultas") + " · " + rows.filter(function (a) { return a.status === "realizada"; }).length + " concluídas" }));
    }
    var head = Med.pageHead("Atendimento de hoje", U.fmtLongCap(today), Med.can("allDoctors") && D.doctors().length > 1 ? Med.seg([[mine || "", mine ? "Minha agenda" : "Todos os médicos"]].concat(mine ? [["*", "Todos os médicos"]] : D.doctors().map(function (d) { return [d.id, d.name.replace(/^Dra?\.\s*/, "")]; })), mine || "", function (v) { scope = v === "*" ? "" : v; draw(); }) : null);
    root.appendChild(head); root.appendChild(liveEl); root.appendChild(listEl);
    root.appendChild(h("p", { class: "m-note" }, icon("info"), Med.can("attend") ? "Use “Iniciar atendimento” quando a consulta começar e “Encerrar atendimento” ao terminar. A duração e a espera ficam registradas." : "Registre a chegada do paciente com “Chegou”. O médico inicia e encerra o atendimento."));
    return load().then(function () { return root; });
  };

  /* ---------------- AGENDA ---------------- */
  Med.views.agenda = function (r, token) {
    var today = U.todayISO(), mode = window.innerWidth < 700 ? "day" : "week", cursor = r.arg && /^\d{4}-\d{2}-\d{2}$/.test(r.arg) ? r.arg : today, doc = Med.can("allDoctors") ? "" : myDoctor(), root = h("div", { class: "m-stack" }), view = h("div");
    var HOUR0 = 8, HOUR1 = 18, PX = 0.9; /* 0,9 px por minuto */
    function range() {
      if (mode === "day") return [cursor, cursor];
      if (mode === "week") { var s = wk(cursor); return [s, U.addDays(s, 5)]; }
      var d = U.parseISO(cursor); d.setUTCDate(1); var s2 = U.toISO(d), e2 = U.toISO(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
      return [wk(s2), U.addDays(wk(e2), 6)];
    }
    function titleText() {
      if (mode === "day") return U.fmtLongCap(cursor);
      if (mode === "week") { var s = wk(cursor), e = U.addDays(s, 5); return U.fmtShort(s) + " a " + U.fmtShort(e); }
      var d = U.parseISO(cursor); return U.MONTHS[d.getUTCMonth()] + " de " + d.getUTCFullYear();
    }
    function step(dir) { if (mode === "day") cursor = U.addDays(cursor, dir); else if (mode === "week") cursor = U.addDays(cursor, dir * 7); else { var d = U.parseISO(cursor); d.setUTCMonth(d.getUTCMonth() + dir, 1); cursor = U.toISO(d); } load(); }
    var titleEl = h("h2", { class: "m-cal__title", "aria-live": "polite" });
    function load() {
      var rg = range(); titleEl.textContent = titleText();
      return Promise.all([A.listAppointments({ from: rg[0], to: rg[1], doctor_id: doc || undefined }), A.getSettings().catch(function () { return { blocked: [] }; })]).then(function (res) {
        if (Med.stale(token)) return; var list = res[0].filter(function (a) { return a.status !== "cancelada"; }), blocked = (res[1].blocked || []).map(function (b) { return b.date; });
        view.innerHTML = ""; view.appendChild(mode === "month" ? month(list, rg, blocked) : grid(list, rg, blocked));
      }).catch(Med.err);
    }
    function open(a) {
      Med.dialog("Consulta", function (b, close) {
        var unit = U.unitOf(U.apptUnit(a)) || {}, canOpen = a.patient && (Med.can("allDoctors") || (a.doctor_id || "dr-aline") === myDoctor()), dcolor = docColor(a.doctor_id || "dr-aline");
        b.appendChild(h("div", { class: "m-appt" }, h("div", { class: "m-appt__top" }, Med.badge(a.status), h("span", { class: "m-dot", style: "--c:" + dcolor }, D.doctorName(a.doctor_id || "dr-aline"))), h("h3", null, pName(a)),
          h("dl", null, [["Quando", U.fmtLongCap(a.date) + ", às " + U.fmtTime(a.time) + " · " + (a.duration || 45) + " min"], ["Onde", unit.modality === "online" ? "Online, por vídeo" : "Presencial, " + (unit.label || "") + (a.room_id ? " · " + ((D.rooms(true).filter(function (x) { return x.id === a.room_id; })[0] || {}).name || "") : "")], ["Motivo", a.reason || "Não informado"], a.quiz_summary ? ["Mapa de sintomas", a.quiz_summary] : null, a.started_at ? ["Atendimento", "início " + Med.hm(a.started_at) + (a.ended_at ? " · fim " + Med.hm(a.ended_at) + " · durou " + Med.dur(ms(a, "started_at", "ended_at")) : " (em andamento)")] : null, a.checked_in_at ? ["Chegada", Med.hm(a.checked_in_at) + (a.started_at ? " · espera " + Med.dur(ms(a, "checked_in_at", "started_at")) : "")] : null].filter(Boolean).map(function (x) { return [h("dt", null, x[0]), h("dd", null, x[1])]; }))));
        var live = a.status === "solicitada" || a.status === "confirmada", p = a.patient || {}, evt = { date: a.date, time: a.time, unit: U.apptUnit(a), modality: a.modality, protocol: a.protocol, confirmed: a.status === "confirmada", name: p.name };
        var msg = live ? U.agendaMsg(evt, "team") : "Olá, " + Med.firstName(p.name) + "! Aqui é da equipe da Dra. Aline Souza.";
        if (payable(a)) b.appendChild(h("div", { class: "m-pay m-pay--row" }, h("small", null, "Pagamento"), payCell(a, function () { close(); open(a); })));
        var row = h("div", { class: "m-modal__actions m-modal__actions--wrap" });
        Med.apptActions(a, function () { close(); load(); }).forEach(function (x) { row.appendChild(x); });
        if (live || a.status === "aguardando") row.appendChild(btn("Remarcar", { cls: "m-btn--xs", icon: "calendar-event", onclick: function () { close(); apptForm(a); } }));
        if (p.whatsapp) row.appendChild(h("a", { class: "m-btn m-btn--xs", href: U.waHref(p.whatsapp, msg), target: "_blank", rel: "noopener" }, icon("brand-whatsapp"), "WhatsApp"));
        if (live && p.email) row.appendChild(h("a", { class: "m-btn m-btn--xs", href: U.mailHref(p.email, "Sua consulta com a Dra. Aline Souza", msg) }, icon("mail"), "E-mail"));
        if (canOpen) row.appendChild(h("a", { class: "m-btn m-btn--xs", href: "#/pacientes/" + p.id, onclick: close }, icon("user"), "Ficha"));
        b.appendChild(row);
      });
    }
    /* nova consulta / remarcar */
    function apptForm(a, pre) {
      var edit = !!a; a = a || {}; if (pre && !a.patient_id) a.patient_id = pre;
      A.listPatients("").then(function (pats) {
        Med.dialog(edit ? "Remarcar consulta" : "Nova consulta", function (b, close) {
          var ps = Med.select([["", "Escolha o paciente"]].concat(pats.map(function (p) { return [p.id, p.name]; })), a.patient_id || ""); if (edit) ps.disabled = true;
          var docs = D.doctors().filter(function (d) { return Med.profile() !== "parceiro" || d.id === myDoctor(); });
          var ds = Med.select(docs.map(function (d) { return [d.id, d.name]; }), a.doctor_id || myDoctor() || (docs[0] || {}).id);
          var dateI = Med.input({ type: "date", value: a.date || (cursor >= today ? cursor : today) }), timeI = Med.input({ type: "time", value: a.time || "08:30", step: "900" });
          var durS = Med.select([[30, "30 min"], [45, "45 min"], [60, "60 min"]], a.duration || 45), unitS = Med.select(U.UNITS.map(function (u) { return [u.id, u.label + (u.modality === "online" ? "" : " · presencial")]; }), U.apptUnit(a.id ? a : { unit: "salvador" }));
          var roomS = Med.select([["", "Sem sala"]].concat(D.rooms().map(function (x) { return [x.id, x.name]; })), a.room_id || "sala-1"), reason = Med.input({ value: a.reason || "", placeholder: "Motivo da consulta", maxlength: 200 });
          var warn = h("p", { class: "m-warn", role: "alert", hidden: true });
          function check() {
            var msgs = [], d = dateI.value, t = timeI.value, dur = +durS.value;
            if (d && t) {
              var s0 = minsOf(t), e0 = s0 + dur;
              if (s0 < HOUR0 * 60 || e0 > HOUR1 * 60) msgs.push("O horário está fora do período 8h às 18h.");
              var mine = (ds.value || "");
              A.listAppointments({ from: d, to: d, doctor_id: mine }).then(function (list) {
                var clash = list.filter(function (x) { return x.id !== a.id && x.status !== "cancelada" && x.status !== "faltou" && (x.doctor_id || "dr-aline") === mine && s0 < minsOf(x.time) + (x.duration || 45) && minsOf(x.time) < e0; })[0];
                if (clash) msgs.push("Esse médico já tem consulta às " + U.fmtTime(clash.time) + " (" + pName(clash) + ").");
                if (roomS.value && unitS.value !== "online") { var c = D.conflicts(roomS.value, d, t, D.hhmm(e0), null).filter(function (x) { return !(clash && x.kind === "consulta"); }); if (c.length && !(a.id && c.length === 1 && c[0].kind === "consulta")) msgs.push("Sala ocupada: " + c[0].label + "."); }
                warn.textContent = msgs.join(" "); warn.hidden = !msgs.length;
              });
            }
          }
          [dateI, timeI, durS, ds, roomS, unitS].forEach(function (el) { el.addEventListener("change", check); });
          b.appendChild(h("div", { class: "m-form2" }, Med.field("Paciente", ps, null, "m-span2"), Med.field("Médico", ds), Med.field("Local", unitS), Med.field("Data", dateI), Med.field("Horário", timeI), Med.field("Duração prevista", durS), Med.field("Sala", roomS), Med.field("Motivo", reason, null, "m-span2")));
          b.appendChild(warn);
          b.appendChild(h("div", { class: "m-modal__actions" }, btn("Voltar", { onclick: close }), btn(edit ? "Salvar nova data" : "Agendar", { cls: "m-btn--primary", onclick: function () {
            if (!ps.value) { Med.toast("Escolha o paciente.", "err"); return; }
            if (!dateI.value) { Med.toast("Informe a data, como 24/12/2026.", "err"); return; }
            if (!timeI.value) { Med.toast("Informe o horário, como 08:30.", "err"); return; }
            if (!warn.hidden && /já tem consulta|Sala ocupada/.test(warn.textContent)) { Med.toast("Resolva o conflito de horário antes de salvar.", "err"); return; }
            var data = { date: dateI.value, time: timeI.value, duration: +durS.value, unit: unitS.value, doctor_id: ds.value, room_id: unitS.value === "online" ? "" : roomS.value, reason: reason.value };
            (edit ? A.updateAppointment(a.id, data) : A.createAppointment(Object.assign({ patient_id: ps.value, status: "confirmada" }, data))).then(function () { Med.toast(edit ? "Consulta remarcada." : "Consulta agendada."); close(); cursor = data.date; load(); }).catch(Med.err);
          } })));
          check();
        });
      }).catch(Med.err);
    }
    function evBlock(a) {
      var col = docColor(a.doctor_id || "dr-aline"), s0 = minsOf(a.time), dur = a.duration || 45;
      return { a: a, s: s0, e: s0 + dur, col: col };
    }
    function grid(list, rg, blocked) {
      var days = [], d = rg[0]; while (d <= rg[1]) { days.push(d); d = U.addDays(d, 1); }
      var wrap = h("div", { class: "m-week" + (days.length === 1 ? " is-day" : "") });
      var hours = h("div", { class: "m-week__hours", "aria-hidden": "true" }, h("div", { class: "m-week__corner" })), body = h("div", { class: "m-week__hbody", style: "height:" + ((HOUR1 - HOUR0) * 60 * PX) + "px" });
      for (var hh = HOUR0; hh < HOUR1; hh++) body.appendChild(h("span", { style: "top:" + ((hh - HOUR0) * 60 * PX) + "px" }, hh + "h")); hours.appendChild(body); wrap.appendChild(hours);
      days.forEach(function (day) {
        var evs = list.filter(function (a) { return a.date === day; }).map(evBlock).sort(function (x, y) { return x.s - y.s || x.e - y.e; }), lanes = [];
        evs.forEach(function (ev) { var l = 0; while (lanes[l] && lanes[l] > ev.s) l++; lanes[l] = ev.e; ev.lane = l; });
        evs.forEach(function (ev) { ev.n = 1; evs.forEach(function (o) { if (o !== ev && o.s < ev.e && ev.s < o.e) ev.n = Math.max(ev.n, o.lane + 1, ev.lane + 1); }); });
        var isBlocked = blocked.indexOf(day) > -1, col = h("div", { class: "m-week__col" + (day === today ? " is-today" : "") + (isBlocked ? " is-blocked" : "") });
        col.appendChild(h("button", { type: "button", class: "m-week__head", onclick: function () { mode = "day"; cursor = day; syncSeg(); load(); }, "aria-label": "Abrir " + U.fmtLongCap(day) }, h("small", null, U.DAYS_SHORT[U.weekday(day)]), h("b", null, day.slice(8)), isBlocked ? h("em", null, "bloqueado") : null));
        var cb = h("div", { class: "m-week__body", style: "height:" + ((HOUR1 - HOUR0) * 60 * PX) + "px" });
        for (var q = 1; q < HOUR1 - HOUR0; q++) cb.appendChild(h("i", { class: "m-week__line", style: "top:" + (q * 60 * PX) + "px" }));
        cb.addEventListener("dblclick", function (e) { if (e.target !== cb && !e.target.classList.contains("m-week__line")) return; var rc = cb.getBoundingClientRect(), mm = Math.round(((e.clientY - rc.top) / PX + HOUR0 * 60) / 15) * 15; cursor = day; apptForm({ date: day, time: D.hhmm(mm), reason: "" }); });
        evs.forEach(function (ev) {
          var a = ev.a, w = 100 / ev.n, top = (ev.s - HOUR0 * 60) * PX, hgt = Math.max(24, (ev.e - ev.s) * PX - 2);
          cb.appendChild(h("button", { type: "button", class: "m-ev m-ev--" + a.status + (hgt < 34 ? " m-ev--short" : ""), style: "top:" + top + "px;height:" + hgt + "px;left:calc(" + (ev.lane * w) + "% + 2px);width:calc(" + w + "% - 4px);--c:" + ev.col, onclick: function () { open(a); }, "aria-label": U.fmtTime(a.time) + ", " + pName(a) + ", " + (Med.STATUS[a.status] || [""])[0] }, h("b", null, U.fmtTime(a.time)), h("span", null, pName(a)), hgt > 40 && Med.can("allDoctors") && D.doctors().length > 1 ? h("small", null, D.doctorName(a.doctor_id || "dr-aline").replace(/^Dra?\.\s*/, "")) : null));
        });
        if (day === today) { var nowM = new Date().getHours() * 60 + new Date().getMinutes(); if (nowM >= HOUR0 * 60 && nowM <= HOUR1 * 60) cb.appendChild(h("i", { class: "m-week__now", style: "top:" + ((nowM - HOUR0 * 60) * PX) + "px" })); }
        col.appendChild(cb); wrap.appendChild(col);
      });
      return h("div", { class: "m-weekwrap" }, wrap);
    }
    function month(list, rg, blocked) {
      var wrap = h("div", { class: "m-month" }, U.DAYS_SHORT.slice(1).concat(U.DAYS_SHORT[0]).slice(0, 6).map(function (n) { return h("div", { class: "m-month__dow" }, n); })), cm = U.parseISO(cursor).getUTCMonth(), d = rg[0];
      while (d <= rg[1]) {
        if (U.weekday(d) !== 0) {
          var day = d, evs = list.filter(function (a) { return a.date === day; }), out = U.parseISO(day).getUTCMonth() !== cm;
          wrap.appendChild(h("button", { type: "button", class: "m-month__day" + (out ? " is-out" : "") + (day === today ? " is-today" : "") + (blocked.indexOf(day) > -1 ? " is-blocked" : ""), onclick: function () { mode = "day"; cursor = day; syncSeg(); load(); }, "aria-label": U.fmtLongCap(day) + ", " + Med.plural(evs.length, "consulta", "consultas") }, h("b", null, day.slice(8)),
            evs.length ? h("span", { class: "m-month__n" }, String(evs.length)) : null, h("span", { class: "m-month__dots" }, evs.slice(0, 6).map(function (a) { return h("i", { style: "background:" + docColor(a.doctor_id || "dr-aline") }); }))));
        }
        d = U.addDays(d, 1);
      }
      return wrap;
    }
    var segEl = null;
    function syncSeg() { if (segEl) Array.prototype.forEach.call(segEl.children, function (b, i) { b.setAttribute("aria-pressed", String(["day", "week", "month"][i] === mode)); }); }
    segEl = Med.seg([["day", "Dia"], ["week", "Semana"], ["month", "Mês"]], mode, function (v) { mode = v; load(); });
    var docSel = null;
    if (Med.can("allDoctors") && D.doctors().length > 1) { docSel = Med.select([["", "Todos os médicos"]].concat(D.doctors().map(function (d) { return [d.id, d.name]; })), ""); docSel.setAttribute("aria-label", "Médico"); docSel.addEventListener("change", function () { doc = docSel.value; load(); }); }
    root.appendChild(Med.pageHead("Agenda", "Clique em uma consulta para ver os detalhes. Clique duas vezes em um horário vazio para agendar.", btn("Nova consulta", { cls: "m-btn--primary", icon: "calendar-plus", onclick: function () { apptForm(); } })));
    root.appendChild(h("div", { class: "m-cal__bar" }, h("div", { class: "m-cal__nav" }, h("button", { type: "button", class: "m-iconbtn", "aria-label": "Anterior", onclick: function () { step(-1); } }, icon("chevron-left")), btn("Hoje", { cls: "m-btn--xs", onclick: function () { cursor = today; load(); } }), h("button", { type: "button", class: "m-iconbtn", "aria-label": "Próximo", onclick: function () { step(1); } }, icon("chevron-right")), titleEl), h("div", { class: "m-cal__tools" }, docSel, segEl)));
    if (Med.can("allDoctors") && D.doctors().length > 1) root.appendChild(h("ul", { class: "m-legend m-legend--docs" }, D.doctors().map(function (d) { return h("li", null, h("i", { style: "background:" + docColor(d.id) }), d.name); })));
    root.appendChild(view);
    return load().then(function () {
      if (Med.pendingAppt) { var pre = Med.pendingAppt; Med.pendingAppt = null; setTimeout(function () { if (!Med.stale(token)) apptForm(null, pre); }, 80); } /* vindo do CRM: abre a nova consulta já com o paciente */
      return root;
    });
  };
})();
