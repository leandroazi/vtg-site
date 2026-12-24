/* Área médica · Financeiro: fechamento de caixa, conciliação bancária e relatórios.
   Acrescenta abas à tela de lançamentos (med-gestao.js). Em demonstração tudo fica no navegador. */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, icon = Med.icon, btn = Med.btn, A = Med.A, U = Med.U, D = Med.D, C = Med.charts, money = Med.money;
  var lancamentos = Med.views.financeiro;
  var MESES = U.MONTHS;

  function r2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  function fmtD(iso) { return U.fmtShort(iso); }
  function isTitular() { return Med.profile() === "titular"; }
  function span(a, b) { return Math.round((U.parseISO(b) - U.parseISO(a)) / 86400000) + 1; }
  function weekStart(d) { return U.addDays(d, -((U.weekday(d) + 6) % 7)); }
  function monthBounds(y, m) { return [U.toISO(new Date(Date.UTC(y, m, 1))), U.toISO(new Date(Date.UTC(y, m + 1, 0)))]; }

  /* ---------------- abas ---------------- */
  function tabsBar(active) {
    var pend = isTitular() ? D.pendingReviews().length : 0;
    var tabs = [["lancamentos", "Lançamentos", "receipt"], ["fechamento", "Fechamento de caixa", "lock"], ["conciliacao", "Conciliação bancária", "repeat"], ["recibos", "Recibos", "file-certificate"], ["contabilidade", "Contabilidade", "file-text"], ["relatorios", "Relatórios", "chart-bar"]];
    return h("div", { class: "m-tabs", role: "tablist" }, tabs.map(function (t) {
      return h("a", { role: "tab", href: "#/financeiro" + (t[0] === "lancamentos" ? "" : "/" + t[0]), "aria-selected": String(t[0] === active) }, icon(t[2]), t[1], t[0] === "fechamento" && pend ? h("span", { class: "m-tab__badge", title: "Aguardando conferência" }, String(pend)) : null);
    }));
  }
  function head(actions) { return Med.pageHead("Financeiro", "Receitas, despesas, fechamento de caixa e relatórios do consultório.", actions); }

  Med.finTabs = { bar: tabsBar, head: head };
  Med.views.financeiro = function (r, token) {
    var tab = r.arg || "lancamentos", fn = { fechamento: tabFechamento, conciliacao: tabConciliacao, recibos: function () { return Med.tabRecibos(); }, contabilidade: function () { return tabRelatorios("nf"); }, "nota-fiscal": function () { return tabRelatorios("nf"); }, relatorios: function () { return tabRelatorios(); } }[tab];
    if (!fn) {
      return lancamentos(r, token).then(function (node) { if (node) node.insertBefore(tabsBar("lancamentos"), node.children[1] || null); return node; });
    }
    return Promise.resolve(fn(token));
  };

  /* ---------------- resumo do dia ---------------- */
  function methodTable(t) {
    var rows = Object.keys(t.by_method).sort().map(function (m) { return { m: m, i: t.by_method[m].in, o: t.by_method[m].out }; });
    if (!rows.length) return h("p", { class: "m-note m-note--flat" }, icon("info"), "Nenhum valor recebido ou pago neste dia.");
    return Med.table([
      { label: "Forma de pagamento", cell: function (x) { return x.m; } },
      { label: "Entradas", num: true, cell: function (x) { return x.i ? money(x.i) : "—"; } },
      { label: "Saídas", num: true, cell: function (x) { return x.o ? money(x.o) : "—"; } }
    ], rows, { label: "Por forma de pagamento" });
  }
  function summaryBlock(t) {
    return h("div", { class: "m-stack m-stack--tight" },
      h("div", { class: "m-kpis m-kpis--sm" }, [
        Med.kpi("Recebido", money(t.in_paid), { icon: "trend-up" }), Med.kpi("Pago", money(t.out_paid), { icon: "trend-down" }),
        Med.kpi("Saldo do dia", money(t.balance), { icon: "wallet", cls: t.balance < 0 ? "is-neg" : "" }),
        Med.kpi("Em aberto", money(t.in_pend), { icon: "hourglass", note: "a receber · a pagar " + money(t.out_pend) })]),
      methodTable(t),
      h("p", { class: "m-note m-note--flat" }, icon("cash"), "Dinheiro esperado no caixa físico: " + money(t.cash_expected) + " (recebido em dinheiro menos pago em dinheiro)."));
  }
  function chipRecon(rc) {
    if (!rc) return Med.chip("Sem conferência", "mute");
    return Math.abs(rc.diff) < 0.005 ? Med.chip("Conciliado", "ok") : Med.chip("Diferença " + money(rc.diff), "bad");
  }
  function chipCash(c) {
    if (c.cash_diff == null) return h("span", { class: "m-mute" }, "—");
    return Math.abs(c.cash_diff) < 0.005 ? Med.chip("Confere", "ok") : Med.chip(money(c.cash_diff), "bad");
  }
  function reconSummary(rc) {
    if (!rc) return h("p", { class: "m-note m-note--flat" }, icon("info"), "Este dia ainda não foi conferido com o banco.");
    return h("dl", { class: "m-dl" },
      [["Como", rc.mode === "extrato" ? "Extrato importado" + (rc.file ? " (" + rc.file + ")" : "") : "Saldo do dia informado manualmente"],
       ["No banco", "créditos " + money(rc.bank_in) + " · débitos " + money(rc.bank_out) + " · saldo do dia " + money(rc.bank_net)],
       ["No sistema (fora do dinheiro)", "entradas " + money(rc.sys_in) + " · saídas " + money(rc.sys_out) + " · saldo do dia " + money(rc.sys_net)],
       ["Diferença", Math.abs(rc.diff) < 0.005 ? "nenhuma" : money(rc.diff)],
       rc.mode === "extrato" ? ["Linhas", rc.matched + " conciliadas · " + rc.only_stmt + " só no extrato · " + rc.only_sys + " só no sistema"] : null,
       rc.note ? ["Observação", rc.note] : null,
       ["Registrado por", rc.by + " · " + Med.dt(rc.at)]].filter(Boolean).map(function (r) { return h("div", null, h("dt", null, r[0]), h("dd", null, r[1])); }));
  }

  /* ================= FECHAMENTO DE CAIXA ================= */
  function tabFechamento() {
    var today = U.todayISO(), sel = today, limit = 15, titular = isTitular(), root = h("div", { class: "m-stack" }), pendBox = h("div"), dayBox = h("div"), histBox = h("div");
    root.appendChild(head()); root.appendChild(tabsBar("fechamento")); root.appendChild(pendBox); root.appendChild(dayBox); root.appendChild(histBox);

    function drawPend() {
      pendBox.innerHTML = ""; var rev = titular ? D.pendingReviews() : []; if (!rev.length) return;
      pendBox.appendChild(Med.card("Caixa encerrado automaticamente", h("div", null,
        h("p", { class: "m-note m-note--flat" }, icon("alert-triangle"), "Não houve fechamento manual " + (rev.length > 1 ? "nestes dias" : "neste dia") + ", então o sistema encerrou o caixa à meia-noite. Confira os valores e confirme."),
        h("ul", { class: "m-list" }, rev.map(function (c) {
          return h("li", null, h("div", null, h("b", null, U.fmtLongCap(c.date)), h("small", null, "Recebido " + money(c.totals.in_paid) + " · pago " + money(c.totals.out_paid) + " · saldo " + money(c.totals.balance))), h("div", { class: "m-list__act" }, btn("Conferir", { cls: "m-btn--xs m-btn--primary", icon: "check", onclick: function () { openClosing(c.date); } })));
        }))), { sub: Med.plural(rev.length, "dia aguarda", "dias aguardam") + " a sua conferência.", cls: "m-card--accent" }));
    }
    function drawDay() {
      dayBox.innerHTML = "";
      var c = D.closingOf(sel), t = c ? c.totals : D.dayTotals(sel), isToday = sel === today;
      var picker = Med.input({ type: "date", value: sel, max: today }); picker.addEventListener("change", function () { if (picker.value && picker.value <= today) { sel = picker.value; drawDay(); } });
      var status = c ? (c.auto ? Med.chip("Fechado automaticamente", "warn") : Med.chip("Fechado", "ok")) : Med.chip("Aberto", "info");
      var body = h("div", { class: "m-stack" }, summaryBlock(t));
      if (c) {
        body.appendChild(h("p", { class: "m-note m-note--flat" }, icon("lock"), (c.auto ? "Encerrado pelo sistema à meia-noite por falta de fechamento manual." : "Fechado por " + c.closed_by + " em " + Med.dt(c.closed_at) + ".") + (c.conferred ? " Conferido por " + c.conferred_by + " em " + Med.dt(c.conferred_at) + "." : (c.auto ? " Aguarda a conferência da médica titular." : ""))));
        body.appendChild(h("div", { class: "m-btnrow" }, btn("Ver detalhes", { cls: "m-btn--xs", icon: "file-text", onclick: function () { openClosing(sel); } }),
          titular && !c.conferred ? btn("Conferir", { cls: "m-btn--xs m-btn--primary", icon: "check", onclick: function () { openClosing(sel); } }) : null,
          titular ? btn("Reabrir o caixa", { cls: "m-btn--xs", icon: "unlock", onclick: function () { reopenDialog(sel); } }) : null));
      } else {
        body.appendChild(h("div", { class: "m-btnrow" }, btn("Fechar o caixa de " + (isToday ? "hoje" : fmtD(sel)), { cls: "m-btn--primary", icon: "lock", disabled: !t.count, onclick: function () { closeDialog(sel); } })));
        body.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), !t.count ? "Sem lançamentos neste dia." : (isToday ? "Se ninguém fechar o caixa, o sistema o encerra automaticamente à meia-noite e pede a conferência da Dra. Aline." : "Este dia ainda não foi fechado.")));
      }
      dayBox.appendChild(Med.card(isToday ? "Caixa de hoje" : "Caixa de " + fmtD(sel), body, { sub: U.fmtLongCap(sel), actions: h("div", { class: "m-filters__inline" }, status, h("label", { class: "m-inline" }, h("span", null, "Outro dia"), picker)) }));
    }
    function drawHist() {
      histBox.innerHTML = ""; var all = D.listClosings(), rows = all.slice(0, limit);
      if (!rows.length) { histBox.appendChild(Med.card("Fechamentos", Med.empty("Nenhum fechamento registrado ainda.", "lock"))); return; }
      var tbl = Med.table([
        { label: "Dia", cell: function (c) { return h("b", null, fmtD(c.date)); } },
        { label: "Fechamento", cell: function (c) { return h("div", { class: "m-st" }, h("div", { class: "m-chips" }, c.auto ? Med.chip("Automático", "warn") : Med.chip("Manual", "ok"), c.auto ? (c.conferred ? Med.chip("Conferido", "ok") : Med.chip("A conferir", "bad")) : null), h("small", null, c.auto ? "Sistema" : String(c.closed_by).replace(" (exemplo)", ""))); } },
        { label: "Receitas", num: true, cell: function (c) { return money(c.totals.in_paid); } },
        { label: "Despesas", num: true, cell: function (c) { return money(c.totals.out_paid); } },
        { label: "Saldo", num: true, cell: function (c) { return h("b", null, money(c.totals.balance)); } },
        { label: "Dinheiro", cell: function (c) { return chipCash(c); } },
        { label: "Banco", cell: function (c) { return chipRecon(D.reconOf(c.date)); } },
        { label: "Ações", cell: function (c) { return h("div", { class: "m-actions" }, btn(titular && !c.conferred && c.auto ? "Conferir" : "Ver", { cls: "m-btn--xs" + (titular && !c.conferred && c.auto ? " m-btn--primary" : ""), onclick: function () { openClosing(c.date); } })); } }
      ], rows, { label: "Fechamentos", rowClass: function (c) { return c.auto && !c.conferred ? "is-warn" : ""; } });
      histBox.appendChild(Med.card("Fechamentos anteriores", h("div", null, tbl, all.length > limit ? h("div", { class: "m-more" }, h("span", null, "Mostrando " + limit + " de " + all.length), btn("Mostrar mais", { cls: "m-btn--xs", onclick: function () { limit += 15; drawHist(); } })) : null), { sub: "Os dias fechados não podem ser alterados; só a médica titular reabre." }));
    }
    drawPend(); drawDay(); drawHist();
    return root;
  }

  function closeDialog(date) {
    Med.dialog("Fechar o caixa · " + fmtD(date), function (b, close) {
      var t = D.dayTotals(date), rc = D.reconOf(date);
      b.appendChild(summaryBlock(t));
      if (t.in_pend + t.out_pend > 0) b.appendChild(h("p", { class: "m-paid m-paid--wait" }, icon("hourglass"), h("span", null, h("b", null, "Há valores em aberto neste dia"), " (receber " + money(t.in_pend) + " · pagar " + money(t.out_pend) + "). Eles continuam como previstos depois do fechamento.")));
      b.appendChild(h("h3", { class: "m-modal__sub" }, "Dinheiro em espécie"));
      var counted = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00", inputmode: "decimal" }), diff = h("small", null, "Informe o valor contado para ver a diferença."), expected = Med.input({ value: String(t.cash_expected.toFixed(2)).replace(".", ",") }); expected.readOnly = true;
      counted.addEventListener("input", function () { if (counted.value === "") { diff.textContent = "Informe o valor contado para ver a diferença."; return; } var d = r2(Number(counted.value) - t.cash_expected); diff.textContent = Math.abs(d) < 0.005 ? "O dinheiro confere." : "Diferença de " + money(d) + " em relação ao esperado."; });
      b.appendChild(h("div", { class: "m-form2" }, Med.field("Esperado no caixa (R$)", expected), Med.field("Dinheiro contado (R$)", counted, null)));
      b.appendChild(diff);
      b.appendChild(h("h3", { class: "m-modal__sub" }, "Conferência bancária"));
      var bi = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00", inputmode: "decimal" }), bo = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00", inputmode: "decimal" }), bank = h("div");
      if (rc) bank.appendChild(reconSummary(rc));
      else {
        bank.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), "Sem o extrato em mãos, informe o que o banco mostra para o dia (opcional). Para conferir linha por linha, importe o extrato na aba Conciliação bancária."));
        bank.appendChild(h("div", { class: "m-form2" }, Med.field("Créditos no banco (R$)", bi, "No sistema: " + money(t.bank_in)), Med.field("Débitos no banco (R$)", bo, "No sistema: " + money(t.bank_out))));
      }
      b.appendChild(bank);
      var notes = Med.textarea({ rows: 3, maxlength: 400, placeholder: "Observações do fechamento (opcional)" });
      b.appendChild(Med.field("Observações", notes));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Fechar o caixa", { cls: "m-btn--primary", icon: "lock", onclick: function () {
        try {
          D.closeDay(date, { cash_counted: counted.value, notes: notes.value }, Med.user);
          if (!rc && (bi.value !== "" || bo.value !== "")) D.saveRecon(date, { mode: "manual", bank_in: bi.value, bank_out: bo.value, note: notes.value }, Med.user);
          Med.toast("Caixa de " + fmtD(date) + " fechado."); close(); Med.refresh();
        } catch (e) { Med.err(e); }
      } })));
    }, { wide: true });
  }
  function reopenDialog(date) {
    Med.dialog("Reabrir o caixa · " + fmtD(date), function (b, close) {
      b.appendChild(h("p", { class: "m-modal__text" }, "Ao reabrir, os lançamentos deste dia podem ser alterados de novo. O motivo fica registrado."));
      var why = Med.textarea({ rows: 3, maxlength: 300, placeholder: "Motivo da reabertura" });
      b.appendChild(Med.field("Motivo", why));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Reabrir", { cls: "m-btn--danger", icon: "unlock", onclick: function () { try { D.reopenDay(date, why.value, Med.user); Med.toast("Caixa reaberto."); close(); Med.refresh(); } catch (e) { Med.err(e); } } })));
    });
  }
  function openClosing(date) {
    var c = D.closingOf(date); if (!c) return;
    Med.dialog("Fechamento de " + fmtD(date), function (b, close) {
      var t = c.totals, rc = D.reconOf(date), log = D.closeLogOf().filter(function (x) { return x.date === date; });
      b.appendChild(h("div", { class: "m-chips" }, c.auto ? Med.chip("Fechamento automático", "warn") : Med.chip("Fechamento manual", "ok"), c.conferred ? Med.chip("Conferido", "ok") : (c.auto ? Med.chip("A conferir", "bad") : null)));
      b.appendChild(summaryBlock(t));
      b.appendChild(h("h3", { class: "m-modal__sub" }, "Dinheiro em espécie"));
      b.appendChild(h("dl", { class: "m-dl" }, [["Esperado", money(c.cash_expected)], ["Contado", c.cash_counted == null ? "não informado" : money(c.cash_counted)], c.cash_diff == null ? null : ["Diferença", Math.abs(c.cash_diff) < 0.005 ? "nenhuma" : money(c.cash_diff)]].filter(Boolean).map(function (r) { return h("div", null, h("dt", null, r[0]), h("dd", null, r[1])); })));
      b.appendChild(h("h3", { class: "m-modal__sub" }, "Conferência bancária")); b.appendChild(reconSummary(rc));
      if (c.notes) b.appendChild(h("p", { class: "m-modal__text" }, h("b", null, "Observações: "), c.notes));
      b.appendChild(h("h3", { class: "m-modal__sub" }, "Histórico"));
      b.appendChild(h("ul", { class: "m-log" }, log.map(function (x) { return h("li", null, h("b", null, x.action), " · " + x.by + " · " + Med.dt(x.at) + (x.note ? " · " + x.note : "")); })));
      var note = null;
      if (isTitular() && !c.conferred) { note = Med.textarea({ rows: 2, maxlength: 300, placeholder: "Observação da conferência (opcional)" }); b.appendChild(Med.field("Conferência", note, "Ao confirmar, o aviso de fechamento automático some do painel.")); }
      b.appendChild(h("div", { class: "m-modal__actions m-modal__actions--wrap" }, btn("Fechar", { onclick: close }),
        isTitular() && !c.conferred ? btn("Confirmar conferência", { cls: "m-btn--primary", icon: "check", onclick: function () { try { D.confer(date, note.value, Med.user); Med.toast("Conferência registrada."); close(); Med.refresh(); } catch (e) { Med.err(e); } } }) : null));
    }, { wide: true });
  }

  /* ================= CONCILIAÇÃO BANCÁRIA ================= */
  function parseAmount(raw) {
    var s = String(raw == null ? "" : raw).trim(); if (!s) return NaN;
    var neg = /^\s*[-\u2212]|[-\u2212]\s*$|^\(.*\)$|\d\s*D\s*$/i.test(s);
    s = s.replace(/[^\d.,]/g, "");
    if (s.indexOf(",") > -1) s = s.replace(/\./g, "").replace(",", "."); else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
    var n = parseFloat(s); return isNaN(n) ? NaN : (neg ? -Math.abs(n) : n);
  }
  function parseDate(raw) {
    var s = String(raw || "").trim(), m;
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[1] + "-" + m[2] + "-" + m[3];
    if ((m = s.match(/^(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})/))) return m[3] + "-" + m[2] + "-" + m[1];
    if ((m = s.match(/^(\d{2})[\/.\-](\d{2})[\/.\-](\d{2})\b/))) return "20" + m[3] + "-" + m[2] + "-" + m[1];
    if ((m = s.match(/^(\d{4})(\d{2})(\d{2})/))) return m[1] + "-" + m[2] + "-" + m[3];
    return "";
  }
  function parseOfx(text) {
    var out = [], skipped = 0;
    text.split(/<STMTTRN>/i).slice(1).forEach(function (blk) {
      var d = blk.match(/<DTPOSTED>\s*(\d{4})(\d{2})(\d{2})/i), a = blk.match(/<TRNAMT>\s*([-+]?[\d.,]+)/i), m = blk.match(/<MEMO>\s*([^<\r\n]*)/i) || blk.match(/<NAME>\s*([^<\r\n]*)/i);
      var amt = a ? parseFloat(a[1].replace(",", ".")) : NaN;
      if (!d || isNaN(amt) || !amt) { skipped++; return; }
      out.push({ date: d[1] + "-" + d[2] + "-" + d[3], desc: (m ? m[1].trim() : "Lançamento do extrato") || "Lançamento do extrato", amount: r2(amt) });
    });
    return { lines: out, skipped: skipped, format: "OFX" };
  }
  function splitCsv(line, d) {
    var out = [], cur = "", q = false;
    for (var i = 0; i < line.length; i++) { var ch = line[i]; if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === d && !q) { out.push(cur); cur = ""; } else cur += ch; }
    out.push(cur); return out.map(function (x) { return x.trim(); });
  }
  function parseCsv(text) {
    var lines = text.replace(/^\ufeff/, "").split(/\r?\n/).filter(function (l) { return l.trim(); }), sample = lines.slice(0, 6).join("\n");
    var delim = [";", "\t", ","].map(function (d) { return [d, sample.split(d).length - 1]; }).sort(function (a, b) { return b[1] - a[1]; })[0][0];
    var rows = lines.map(function (l) { return splitCsv(l, delim); }), hi = -1;
    rows.slice(0, 15).forEach(function (r, i) { if (hi < 0 && r.some(function (c) { return /^(data|date|dt)/i.test(D.norm(c)); }) && r.some(function (c) { return /valor|amount|value|credito|debito|entrada|saida/.test(D.norm(c)); })) hi = i; });
    var idx = { d: -1, t: -1, v: -1, c: -1, db: -1, ty: -1 };
    if (hi >= 0) rows[hi].forEach(function (c, i) {
      var n = D.norm(c);
      if (idx.d < 0 && /^(data|date|dt)/.test(n)) idx.d = i;
      else if (idx.t < 0 && /descri|histor|memo|lancamento|detalhe|nome/.test(n)) idx.t = i;
      else if (idx.c < 0 && /credito|entrada/.test(n)) idx.c = i;
      else if (idx.db < 0 && /debito|saida/.test(n)) idx.db = i;
      else if (idx.v < 0 && /valor|amount|value/.test(n)) idx.v = i;
      else if (idx.ty < 0 && /tipo|natureza|^d c$/.test(n)) idx.ty = i;
    });
    var out = [], skipped = 0;
    rows.slice(hi + 1).forEach(function (r) {
      var date, desc, amt;
      if (hi >= 0) { date = parseDate(r[idx.d]); desc = idx.t >= 0 ? r[idx.t] : r.filter(function (x, i) { return i !== idx.d && i !== idx.v && i !== idx.c && i !== idx.db; }).join(" "); }
      else { date = ""; for (var i = 0; i < r.length && !date; i++) date = parseDate(r[i]); desc = r.filter(function (x) { return x && !parseDate(x) && isNaN(parseAmount(x)); }).join(" "); }
      if (hi >= 0 && idx.v >= 0) { amt = parseAmount(r[idx.v]); if (idx.ty >= 0 && /^d/i.test(r[idx.ty]) && amt > 0) amt = -amt; }
      else if (hi >= 0 && (idx.c >= 0 || idx.db >= 0)) { var cr = idx.c >= 0 ? parseAmount(r[idx.c]) : 0, db = idx.db >= 0 ? parseAmount(r[idx.db]) : 0; amt = (isNaN(cr) ? 0 : Math.abs(cr)) - (isNaN(db) ? 0 : Math.abs(db)); }
      else { amt = NaN; for (var j = r.length - 1; j >= 0 && isNaN(amt); j--) { if (!parseDate(r[j])) amt = parseAmount(r[j]); } }
      if (!date || isNaN(amt) || !amt) { skipped++; return; }
      out.push({ date: date, desc: (desc || "Lançamento do extrato").trim() || "Lançamento do extrato", amount: r2(amt) });
    });
    return { lines: out, skipped: skipped, format: "CSV" };
  }
  function parseStatement(text) { return /<OFX>|<STMTTRN>/i.test(text) ? parseOfx(text) : parseCsv(text); }
  function readFile(file, cb) {
    if (file.size > 1500000) { Med.toast("O arquivo é grande demais. Exporte um período menor no banco.", "err"); return; }
    var fr = new FileReader();
    fr.onload = function () {
      var txt = String(fr.result || "");
      if (txt.indexOf("\ufffd") > -1) { var f2 = new FileReader(); f2.onload = function () { cb(String(f2.result || "")); }; f2.readAsText(file, "windows-1252"); } else cb(txt);
    };
    fr.onerror = function () { Med.toast("Não consegui abrir o arquivo.", "err"); };
    fr.readAsText(file, "UTF-8");
  }

  function tabConciliacao() {
    var today = U.todayISO(), root = h("div", { class: "m-stack" }), resBox = h("div"), histBox = h("div");
    root.appendChild(head()); root.appendChild(tabsBar("conciliacao"));

    /* A) extrato */
    var fileIn = h("input", { type: "file", accept: ".ofx,.qfx,.csv,.txt,text/csv", class: "m-file", id: "stmt-file" });
    fileIn.addEventListener("change", function () { var f = fileIn.files && fileIn.files[0]; if (!f) return; readFile(f, function (txt) { handle(parseStatement(txt), f.name); }); fileIn.value = ""; });
    var pick = h("label", { class: "m-btn m-btn--primary", for: "stmt-file" }, icon("upload"), h("span", null, "Escolher extrato (OFX ou CSV)"));
    var demoBtn = A.mode === "demo" ? btn("Testar com um extrato de exemplo", { icon: "play", onclick: function () { handle(parseCsv(D.sampleStatement()), "extrato-exemplo.csv"); } }) : null;
    root.appendChild(Med.card("Importar o extrato do banco", h("div", { class: "m-stack" },
      h("p", { class: "m-note m-note--flat" }, icon("info"), "Baixe o extrato no internet banking (OFX ou CSV) e envie aqui. O sistema compara cada linha com os lançamentos pagos fora do dinheiro (Pix, cartão, transferência e convênio) por valor e data, com até 3 dias de diferença. Nada é gravado antes de você confirmar."),
      h("div", { class: "m-btnrow" }, pick, fileIn, demoBtn), resBox), { sub: "Conciliação automática" }));

    function handle(parsed, name) {
      if (!parsed.lines.length) { resBox.innerHTML = ""; resBox.appendChild(h("p", { class: "m-paid m-paid--wait" }, icon("alert-triangle"), h("span", null, "Não encontrei lançamentos neste arquivo. Use o extrato em OFX ou CSV, com colunas de data, descrição e valor."))); return; }
      if (parsed.lines.length > 2000) { Med.toast("O extrato tem linhas demais. Exporte um período menor.", "err"); return; }
      showResult(parsed, D.matchStatement(parsed.lines), name);
    }
    function showResult(parsed, res, name) {
      var chosen = [], view = "ok"; resBox.innerHTML = "";
      var tbox = h("div");
      function drawTable() {
        tbox.innerHTML = "";
        if (view === "ok") tbox.appendChild(res.matches.length ? Med.table([
          { label: "Data", cell: function (m) { return fmtD(m.line.date); } },
          { label: "No extrato", cell: function (m) { return m.line.desc; } },
          { label: "Valor", num: true, cell: function (m) { return money(m.line.amount); } },
          { label: "Lançamento do sistema", cell: function (m) { return h("div", { class: "m-pt" }, h("b", null, m.fin.description), h("small", null, fmtD(m.fin.date) + " · " + m.fin.category)); } }
        ], res.matches, { label: "Conciliados" }) : Med.empty("Nenhuma linha do extrato corresponde a lançamentos do sistema.", "repeat"));
        if (view === "stmt") tbox.appendChild(res.onlyStmt.length ? Med.table([
          { label: "Criar", cell: function (l) { var cb = h("input", { type: "checkbox", "aria-label": "Criar lançamento para " + l.desc }); cb.checked = chosen.indexOf(l) > -1; cb.addEventListener("change", function () { var i = chosen.indexOf(l); if (cb.checked && i < 0) chosen.push(l); else if (!cb.checked && i > -1) chosen.splice(i, 1); }); return cb; } },
          { label: "Data", cell: function (l) { return fmtD(l.date); } },
          { label: "No extrato", cell: function (l) { return l.desc; } },
          { label: "Valor", num: true, cell: function (l) { return h("b", { class: "m-amt m-amt--" + (l.amount >= 0 ? "receita" : "despesa") }, money(l.amount)); } }
        ], res.onlyStmt, { label: "Só no extrato" }) : Med.empty("Todas as linhas do extrato têm lançamento no sistema.", "check"));
        if (view === "sys") tbox.appendChild(res.onlySys.length ? Med.table([
          { label: "Data", cell: function (f) { return fmtD(f.date); } },
          { label: "Lançamento", cell: function (f) { return h("div", { class: "m-pt" }, h("b", null, f.description), h("small", null, f.category + (f.method ? " · " + f.method : ""))); } },
          { label: "Valor", num: true, cell: function (f) { return h("b", { class: "m-amt m-amt--" + f.type }, (f.type === "despesa" ? "− " : "+ ") + money(f.amount)); } }
        ], res.onlySys, { label: "Só no sistema" }) : Med.empty("Todos os lançamentos do período aparecem no extrato.", "check"));
      }
      var cr = parsed.lines.filter(function (l) { return l.amount > 0; }).reduce(function (s, l) { return s + l.amount; }, 0), db = parsed.lines.filter(function (l) { return l.amount < 0; }).reduce(function (s, l) { return s - l.amount; }, 0);
      resBox.appendChild(h("div", { class: "m-stack" },
        h("p", { class: "m-note m-note--flat" }, icon("file-text"), name + " · " + parsed.format + " · " + Med.plural(parsed.lines.length, "linha", "linhas") + " de " + fmtD(res.from) + " a " + fmtD(res.to) + " · créditos " + money(cr) + " · débitos " + money(db) + (parsed.skipped ? " · " + parsed.skipped + " ignoradas" : "")),
        h("div", { class: "m-kpis m-kpis--sm" }, [Med.kpi("Conciliadas", String(res.matches.length), { icon: "check" }), Med.kpi("Só no extrato", String(res.onlyStmt.length), { icon: "info", note: "sem lançamento no sistema" }), Med.kpi("Só no sistema", String(res.onlySys.length), { icon: "alert-triangle", note: "não aparecem no extrato" })]),
        Med.seg([["ok", "Conciliadas (" + res.matches.length + ")"], ["stmt", "Só no extrato (" + res.onlyStmt.length + ")"], ["sys", "Só no sistema (" + res.onlySys.length + ")"]], view, function (v) { view = v; drawTable(); }),
        tbox,
        h("p", { class: "m-note m-note--flat" }, icon("info"), "Marque “Criar” nas linhas do extrato que devem virar lançamento (tarifas, por exemplo). As demais ficam só registradas como diferença do dia."),
        h("div", { class: "m-btnrow" }, btn("Aplicar conciliação", { cls: "m-btn--primary", icon: "check", onclick: function () {
          try { var out = D.applyStatement(res, chosen.slice(), Med.user, name); Med.toast("Conciliação gravada: " + Med.plural(out.matched, "lançamento conciliado", "lançamentos conciliados") + (out.created ? ", " + Med.plural(out.created, "criado", "criados") : "") + (out.skipped.length ? ". " + Med.plural(out.skipped.length, "linha não criada", "linhas não criadas") + " (caixa fechado)." : ".")); Med.refresh(); } catch (e) { Med.err(e); }
        } }), btn("Descartar", { onclick: function () { resBox.innerHTML = ""; } }))));
      drawTable();
    }

    /* B) saldo do dia, manual */
    var dIn = Med.input({ type: "date", value: today, max: today }), ci = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00", inputmode: "decimal" }), co = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00", inputmode: "decimal" }), nt = Med.input({ maxlength: 300, placeholder: "Ex.: tarifa bancária ainda não lançada" }), live = h("p", { class: "m-note m-note--flat" });
    function sys() { var t = D.dayTotals(dIn.value || today), rc = D.reconOf(dIn.value || today); live.innerHTML = ""; live.appendChild(icon("info")); live.appendChild(document.createTextNode("No sistema, fora do dinheiro: entradas " + money(t.bank_in) + " · saídas " + money(t.bank_out) + " · saldo do dia " + money(t.bank_in - t.bank_out) + (rc ? ". Já conferido (" + (rc.mode === "extrato" ? "extrato" : "manual") + "), diferença " + money(rc.diff) + "." : "."))); }
    dIn.addEventListener("change", sys); sys();
    root.appendChild(Med.card("Sem extrato? Informe o saldo do dia", h("div", { class: "m-stack" },
      h("p", { class: "m-note m-note--flat" }, icon("info"), "A conferência manual resume o dia em um único lançamento de saldo: você informa o total de créditos e débitos que o banco mostra e o sistema calcula a diferença."),
      h("div", { class: "m-form2" }, Med.field("Dia", dIn), Med.field("Observação", nt), Med.field("Créditos no banco (R$)", ci), Med.field("Débitos no banco (R$)", co)), live,
      h("div", { class: "m-btnrow" }, btn("Salvar saldo do dia", { cls: "m-btn--primary", icon: "check", onclick: function () {
        try { var rc = D.saveRecon(dIn.value, { mode: "manual", bank_in: ci.value, bank_out: co.value, note: nt.value }, Med.user); Med.toast(Math.abs(rc.diff) < 0.005 ? "Saldo do dia conferido: sem diferença." : "Saldo do dia salvo com diferença de " + money(rc.diff) + "."); Med.refresh(); } catch (e) { Med.err(e); }
      } }))), { sub: "Conciliação manual" }));

    /* C) dias conferidos */
    var list = D.reconList(U.addDays(today, -60), today).reverse();
    root.appendChild(Med.card("Dias conferidos com o banco", list.length ? Med.table([
      { label: "Dia", cell: function (r) { return h("b", null, fmtD(r.date)); } },
      { label: "Como", cell: function (r) { return r.mode === "extrato" ? "Extrato" : "Manual"; } },
      { label: "Créditos", num: true, cell: function (r) { return money(r.bank_in); } },
      { label: "Débitos", num: true, cell: function (r) { return money(r.bank_out); } },
      { label: "Saldo do dia", num: true, cell: function (r) { return h("b", null, money(r.bank_net)); } },
      { label: "Sistema", num: true, cell: function (r) { return money(r.sys_net); } },
      { label: "Situação", cell: function (r) { return chipRecon(r); } },
      { label: "Por", cell: function (r) { return h("small", null, String(r.by).replace(" (exemplo)", "")); } }
    ], list.slice(0, 20), { label: "Conciliações" }) : Med.empty("Nenhum dia conferido ainda.", "repeat"), { sub: "Últimos 60 dias" }));
    return root;
  }

  /* ================= RELATÓRIOS ================= */
  function periodOf(st) {
    var k = st.kind, d = st.date;
    if (k === "dia") return { from: d, to: d, label: U.fmtLongCap(d) };
    if (k === "semana") { var a = weekStart(d), z = U.addDays(a, 6); return { from: a, to: z, label: "Semana de " + fmtD(a) + " a " + fmtD(z) }; }
    if (k === "mes") { var mb = monthBounds(st.year, st.month); return { from: mb[0], to: mb[1], label: U.cap(MESES[st.month]) + " de " + st.year }; }
    if (k === "ano") return { from: st.year + "-01-01", to: st.year + "-12-31", label: "Ano de " + st.year };
    var f = st.from <= st.to ? st.from : st.to, t = st.from <= st.to ? st.to : st.from; return { from: f, to: t, label: "De " + fmtD(f) + " a " + fmtD(t) };
  }
  function buildModel(from, to) {
    var list = D.finBetween(from, to).sort(function (a, b) { return a.date.localeCompare(b.date) || (a.type === b.type ? 0 : (a.type === "receita" ? -1 : 1)); });
    var t = D.totalsOf(list);
    function cats(type) {
      var m = {}; list.forEach(function (f) { if (f.type === type && f.status === "pago") m[f.category] = (m[f.category] || 0) + f.amount; });
      var rows = Object.keys(m).map(function (k) { return { label: k, value: r2(m[k]) }; }).sort(function (a, b) { return b.value - a.value; }), tot = rows.reduce(function (s, x) { return s + x.value; }, 0);
      rows.forEach(function (x) { x.pct = tot ? x.value / tot : 0; }); return { rows: rows, total: r2(tot) };
    }
    var meth = Object.keys(t.by_method).map(function (k) { return { label: k, in: t.by_method[k].in, out: t.by_method[k].out }; }).sort(function (a, b) { return (b.in + b.out) - (a.in + a.out); });
    var byDay = {}; list.forEach(function (f) { (byDay[f.date] = byDay[f.date] || []).push(f); });
    var closings = D.listClosings(from, to), recon = D.reconList(from, to), dates = {};
    Object.keys(byDay).forEach(function (k) { dates[k] = 1; }); closings.forEach(function (c) { dates[c.date] = 1; });
    var days = Object.keys(dates).sort().map(function (dt) { var es = byDay[dt] || []; return { date: dt, entries: es, totals: D.totalsOf(es), closing: closings.filter(function (c) { return c.date === dt; })[0] || null, recon: recon.filter(function (r) { return r.date === dt; })[0] || null }; });
    return { from: from, to: to, list: list, totals: t, inCats: cats("receita"), outCats: cats("despesa"), methods: meth, days: days, closings: closings, recon: recon };
  }
  function buckets(from, to) {
    var n = span(from, to), out = [], k = n <= 31 ? "dia" : (n <= 120 ? "semana" : "mes"), d;
    if (k === "dia") for (d = from; d <= to; d = U.addDays(d, 1)) out.push({ a: d, b: d, label: d.slice(8, 10) + "/" + d.slice(5, 7), head: fmtD(d) });
    else if (k === "semana") for (d = weekStart(from); d <= to; d = U.addDays(d, 7)) out.push({ a: d, b: U.addDays(d, 6), label: d.slice(8, 10) + "/" + d.slice(5, 7), head: "Semana de " + fmtD(d) });
    else { var y = +from.slice(0, 4), m = +from.slice(5, 7) - 1; while (true) { var bd = monthBounds(y, m); if (bd[0] > to) break; out.push({ a: bd[0], b: bd[1], label: MESES[m].slice(0, 3) + (n > 400 ? "/" + String(y).slice(2) : ""), head: U.cap(MESES[m]) + " de " + y }); m++; if (m > 11) { m = 0; y++; } } }
    return { kind: k, list: out };
  }
  function rt(cols, rows, o) {
    o = o || {};
    return h("table", { class: "m-rt" }, h("thead", null, h("tr", null, cols.map(function (c) { return h("th", { class: c.num ? "num" : "" }, c.label); }))),
      h("tbody", null, rows.map(function (r) { return h("tr", { class: o.rowClass ? o.rowClass(r) : "" }, cols.map(function (c) { return h("td", { class: c.num ? "num" : "" }, c.cell(r)); })); })),
      o.foot ? h("tfoot", null, h("tr", null, o.foot.map(function (x, i) { return h("td", { class: cols[i] && cols[i].num ? "num" : "" }, x); }))) : null);
  }
  var FMT = { sintetico: "Sintético", analitico: "Analítico", completo: "Completo" };
  function reportSheet(st, P, M) {
    var t = M.totals, fmt = st.fmt, sheet = h("article", { class: "m-report" });
    sheet.appendChild(h("header", { class: "m-report__head" },
      h("div", null, h("small", null, "Dra. Aline Souza · Gastroenterologia"), h("h2", null, "Relatório financeiro " + FMT[fmt].toLowerCase()), h("p", null, P.label)),
      h("p", { class: "m-report__meta" }, "Emitido em " + fmtD(U.todayISO()) + " às " + Med.hm(new Date().toISOString()) + " por " + String(Med.user.name).replace(" (demonstração)", "") + (A.mode === "demo" ? " · Demonstração (dados fictícios)" : ""))));
    function sec(title, body) { sheet.appendChild(h("section", { class: "m-rsec" }, h("h3", null, title), body)); }
    sec("Resumo do período", rt([{ label: "Indicador", cell: function (x) { return x[0]; } }, { label: "Valor", num: true, cell: function (x) { return x[1]; } }], [
      ["Receitas recebidas", money(t.in_paid)], ["Despesas pagas", money(t.out_paid)], ["Saldo do período", money(t.balance)], ["A receber (previsto)", money(t.in_pend)], ["A pagar (previsto)", money(t.out_pend)], ["Lançamentos no período", String(t.count)]], { rowClass: function (x) { return x[0] === "Saldo do período" ? "is-total" : ""; } }));
    function catTable(title, c) {
      if (!c.rows.length) return;
      sec(title, rt([{ label: "Categoria", cell: function (x) { return x.label; } }, { label: "Valor", num: true, cell: function (x) { return money(x.value); } }, { label: "%", num: true, cell: function (x) { return Math.round(x.pct * 100) + "%"; } }], c.rows, { foot: ["Total", money(c.total), "100%"] }));
    }
    function chartsBlock() {
      var bk = buckets(P.from, P.to), ser = [{ name: "Receitas", color: C.C.teal }, { name: "Despesas", color: C.C.terra }], cum = 0, wrap = h("div", { class: "m-rcharts" });
      var cols = bk.list.map(function (b) { var i = 0, o = 0; M.list.forEach(function (f) { if (f.status === "pago" && f.date >= b.a && f.date <= b.b) { if (f.type === "receita") i += f.amount; else o += f.amount; } }); return { label: b.label, v: [r2(i), r2(o)], tipHead: b.head }; });
      var acc = cols.map(function (c) { cum += c.v[0] - c.v[1]; return { label: c.label, v: r2(cum), tipHead: c.tipHead }; });
      function fig(title, sub, node) { return h("figure", { class: "m-rfig" }, h("figcaption", null, h("b", null, title), sub ? h("small", null, sub) : null), node); }
      if (cols.length > 1) {
        wrap.appendChild(fig("Receitas e despesas", "Valores pagos, por " + (bk.kind === "dia" ? "dia" : (bk.kind === "semana" ? "semana" : "mês")), h("div", null, C.legend(ser), C.columns({ data: cols, series: ser, height: 200, fmt: money, fmtAxis: function (v, ax) { return ax ? C.compact(v) : money(v); }, labelW: 38 }))));
        wrap.appendChild(fig("Saldo acumulado", "Receitas menos despesas ao longo do período", C.line({ data: acc, height: 200, color: C.C.teal, name: "Saldo acumulado", fmt: money, fmtAxis: function (v, ax) { return ax ? C.compact(v) : money(v); } })));
      }
      if (M.inCats.rows.length) wrap.appendChild(fig("Receitas por categoria", "Somente valores recebidos", C.hbars({ data: M.inCats.rows.map(function (x) { return { label: x.label, value: Math.round(x.value) }; }), color: C.C.teal, fmt: money, name: "Receita" })));
      if (M.outCats.rows.length) wrap.appendChild(fig("Despesas por categoria", "Somente valores pagos", C.hbars({ data: M.outCats.rows.map(function (x) { return { label: x.label, value: Math.round(x.value) }; }), color: C.C.terra, fmt: money, name: "Despesa" })));
      var mr = M.methods.filter(function (x) { return x.in > 0; });
      if (mr.length) wrap.appendChild(fig("Recebimentos por forma de pagamento", "Somente valores recebidos", C.hbars({ data: mr.map(function (x) { return { label: x.label, value: Math.round(x.in) }; }), color: C.C.lilac, fmt: money, name: "Recebido" })));
      if (!wrap.children.length) wrap.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), "Sem movimentos pagos para desenhar gráficos neste período."));
      return wrap;
    }
    function methodsTable() {
      if (!M.methods.length) return;
      sec("Por forma de pagamento", rt([{ label: "Forma", cell: function (x) { return x.label; } }, { label: "Entradas", num: true, cell: function (x) { return x.in ? money(x.in) : "—"; } }, { label: "Saídas", num: true, cell: function (x) { return x.out ? money(x.out) : "—"; } }], M.methods));
    }
    function closingTable() {
      var dd = M.days.filter(function (x) { return x.closing || x.recon || x.entries.length; });
      if (!dd.length) return;
      var man = M.closings.filter(function (c) { return !c.auto; }).length, aut = M.closings.filter(function (c) { return c.auto; }).length, conf = M.closings.filter(function (c) { return c.auto && c.conferred; }).length;
      var ok = M.recon.filter(function (r) { return Math.abs(r.diff) < 0.005; }).length, div = M.recon.length - ok, today = U.todayISO(), open = dd.filter(function (x) { return !x.closing; }).length;
      var inf = h("div", { class: "m-stack m-stack--tight" }, h("p", { class: "m-rnote" }, "Dias com movimento: " + dd.length + " · fechados manualmente: " + man + " · fechamento automático: " + aut + " (conferidos: " + conf + ") · sem fechamento: " + open + "."), h("p", { class: "m-rnote" }, "Conferência bancária: " + ok + " dia(s) sem diferença · " + div + " com diferença · " + (dd.length - M.recon.length > 0 ? dd.length - M.recon.length : 0) + " sem conferência."));
      if (fmt === "completo") inf.appendChild(rt([
        { label: "Dia", cell: function (x) { return fmtD(x.date); } },
        { label: "Fechamento", cell: function (x) { return x.closing ? (x.closing.auto ? "Automático" + (x.closing.conferred ? " · conferido" : " · a conferir") : "Manual · " + String(x.closing.closed_by).replace(" (exemplo)", "")) : (x.date >= today ? "Em aberto" : "Sem fechamento"); } },
        { label: "Dinheiro", cell: function (x) { return x.closing && x.closing.cash_diff != null ? (Math.abs(x.closing.cash_diff) < 0.005 ? "Confere" : money(x.closing.cash_diff)) : "—"; } },
        { label: "Banco", cell: function (x) { return x.recon ? (Math.abs(x.recon.diff) < 0.005 ? "Conciliado" : "Diferença " + money(x.recon.diff)) : "—"; } },
        { label: "Saldo", num: true, cell: function (x) { return money(x.totals.balance); } }
      ], dd));
      sec("Fechamento de caixa e conciliação", inf);
    }
    function analytic() {
      if (!M.days.some(function (x) { return x.entries.length; })) { sec("Lançamentos", h("p", { class: "m-rnote" }, "Nenhum lançamento neste período.")); return; }
      var box = h("div", { class: "m-stack m-stack--tight" });
      M.days.forEach(function (x) {
        if (!x.entries.length) return; var tt = x.totals;
        box.appendChild(h("div", { class: "m-rday" }, h("h4", null, U.fmtLongCap(x.date) + (x.closing ? (x.closing.auto ? " · fechado automaticamente" : " · caixa fechado") : "")),
          rt([{ label: "Descrição", cell: function (f) { return f.description; } }, { label: "Categoria", cell: function (f) { return f.category; } }, { label: "Forma", cell: function (f) { return f.method || "—"; } }, { label: "Situação", cell: function (f) { return f.status === "pago" ? (f.type === "receita" ? "Recebido" : "Pago") : "Previsto"; } }, { label: "Valor", num: true, cell: function (f) { return (f.type === "despesa" ? "− " : "+ ") + money(f.amount); } }], x.entries,
            { foot: ["Saldo do dia (pago)", "", "", "", money(tt.balance)] })));
      });
      sec("Lançamentos por dia", box);
    }
    if (fmt === "sintetico") { catTable("Receitas por categoria", M.inCats); catTable("Despesas por categoria", M.outCats); methodsTable(); closingTable(); }
    else if (fmt === "analitico") { analytic(); catTable("Receitas por categoria", M.inCats); catTable("Despesas por categoria", M.outCats); }
    else { sec("Gráficos", chartsBlock()); catTable("Receitas por categoria", M.inCats); catTable("Despesas por categoria", M.outCats); methodsTable(); closingTable(); analytic(); }
    sheet.appendChild(h("footer", { class: "m-report__foot" }, "Valores “recebidos” e “pagos” são os efetivados; “previstos” ainda dependem de recebimento ou pagamento. Documento gerencial interno" + (A.mode === "demo" ? "; dados de demonstração, sem valor contábil." : ".")));
    return sheet;
  }
  function reportCsv(st, P, M) {
    var esc = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }, n = function (v) { return String(r2(v).toFixed(2)).replace(".", ","); }, rows;
    if (st.fmt === "sintetico") {
      rows = [["Relatório financeiro sintético", P.label], ["Receitas recebidas", n(M.totals.in_paid)], ["Despesas pagas", n(M.totals.out_paid)], ["Saldo", n(M.totals.balance)], ["A receber", n(M.totals.in_pend)], ["A pagar", n(M.totals.out_pend)], [], ["Receitas por categoria", "Valor"]]
        .concat(M.inCats.rows.map(function (x) { return [x.label, n(x.value)]; })).concat([[], ["Despesas por categoria", "Valor"]]).concat(M.outCats.rows.map(function (x) { return [x.label, n(x.value)]; }));
    } else {
      rows = [["Data", "Tipo", "Categoria", "Descrição", "Forma", "Situação", "Valor", "Conciliado"]].concat(M.list.map(function (f) { return [f.date.split("-").reverse().join("/"), f.type === "receita" ? "Receita" : "Despesa", f.category, f.description, f.method, f.status === "pago" ? "Pago" : "Previsto", (f.type === "despesa" ? "-" : "") + n(f.amount), f.rec ? "Sim" : "Não"]; }));
    }
    return "\ufeff" + rows.map(function (r) { return r.map(esc).join(";"); }).join("\r\n");
  }

  function tabRelatorios(mode) {
    var nfOnly = mode === "nf", today = U.todayISO(), now = U.parseISO(today), st = { rep: nfOnly ? "nf" : "fin", kind: "mes", fmt: "sintetico", date: today, month: now.getUTCMonth(), year: now.getUTCFullYear(), from: U.addDays(today, -29), to: today };
    var root = h("div", { class: "m-stack" }), ctl = h("div", { class: "m-filters" }), out = h("div");
    root.appendChild(head()); root.appendChild(tabsBar(nfOnly ? "contabilidade" : "relatorios"));
    var dateIn = Med.input({ type: "date", value: st.date, max: today }), monthSel = Med.select(MESES.map(function (m, i) { return [i, U.cap(m)]; }), st.month), years = []; for (var y = now.getUTCFullYear(); y >= now.getUTCFullYear() - 5; y--) years.push([y, String(y)]);
    var yearSel = Med.select(years, st.year), fromIn = Med.input({ type: "date", value: st.from, max: today }), toIn = Med.input({ type: "date", value: st.to, max: today });
    dateIn.addEventListener("change", function () { if (dateIn.value) { st.date = dateIn.value; draw(); } }); monthSel.addEventListener("change", function () { st.month = +monthSel.value; draw(); }); yearSel.addEventListener("change", function () { st.year = +yearSel.value; draw(); });
    fromIn.addEventListener("change", function () { if (fromIn.value) { st.from = fromIn.value; draw(); } }); toIn.addEventListener("change", function () { if (toIn.value) { st.to = toIn.value; draw(); } });
    var f1 = Med.field("Dia", dateIn), fWeek = Med.field("Semana que contém o dia", dateIn.cloneNode(true)), f2 = Med.field("Mês", monthSel), f3 = Med.field("Ano", yearSel), f4 = Med.field("De", fromIn), f5 = Med.field("Até", toIn);
    var weekIn = fWeek.querySelector("input"); weekIn.addEventListener("change", function () { if (weekIn.value) { st.date = weekIn.value; draw(); } });
    var ctlRow = h("div", { class: "m-filters__custom" });
    function drawCtl() {
      ctlRow.innerHTML = ""; var k = st.kind;
      if (k === "dia") ctlRow.appendChild(f1); else if (k === "semana") ctlRow.appendChild(fWeek); else if (k === "mes") { ctlRow.appendChild(f2); ctlRow.appendChild(f3); } else if (k === "ano") ctlRow.appendChild(f3); else { ctlRow.appendChild(f4); ctlRow.appendChild(f5); }
    }
    var fmtBox = h("div", { hidden: nfOnly }, h("small", { class: "m-rctl__l" }, "Formato"), Med.seg([["sintetico", "Sintético"], ["analitico", "Analítico"], ["completo", "Completo"]], st.fmt, function (v) { st.fmt = v; draw(); })), helpBox = h("p", { class: "m-note m-note--flat", hidden: nfOnly }, icon("info"), "Sintético: totais e categorias. Analítico: todos os lançamentos, dia a dia. Completo: gráficos, totais, fechamento de caixa, conciliação e lançamentos.");
    root.appendChild(Med.card(nfOnly ? "Período dos dados" : "Emitir relatório", h("div", { class: "m-stack" },
      h("div", { hidden: nfOnly }, h("small", { class: "m-rctl__l" }, "Tipo de relatório"), Med.seg([["fin", "Relatório financeiro"], ["nf", "Dados para a contabilidade"]], st.rep, function (v) { st.rep = v; fmtBox.hidden = helpBox.hidden = v === "nf"; draw(); })),
      h("div", { class: "m-rctl" }, h("div", null, h("small", { class: "m-rctl__l" }, "Período"), Med.seg([["dia", "Diário"], ["semana", "Semanal"], ["mes", "Mensal"], ["ano", "Anual"], ["periodo", "Por período"]], st.kind, function (v) { st.kind = v; drawCtl(); draw(); })),
        fmtBox),
      ctlRow, helpBox), { sub: nfOnly ? "Escolha o período. Abaixo aparecem os recebimentos que a contabilidade usa para emitir as notas fiscais." : "Escolha o tipo, o período e, no relatório financeiro, o formato" }));
    root.appendChild(out);
    function draw() {
      out.innerHTML = ""; var P = periodOf(st);
      if (st.rep === "nf") { out.appendChild(Med.nfRequest(P)); return; }
      var M = buildModel(P.from, P.to);
      var preview = reportSheet(st, P, M);
      out.appendChild(h("div", { class: "m-stack" },
        h("div", { class: "m-btnrow" }, btn("Imprimir ou salvar em PDF", { cls: "m-btn--primary", icon: "printer", onclick: function () { Med.print(reportSheet(st, P, M), 700); } }), btn("Exportar CSV", { icon: "download-csv", onclick: function () { Med.download("relatorio-financeiro-" + st.fmt + "-" + P.from + (P.to !== P.from ? "-a-" + P.to : "") + ".csv", reportCsv(st, P, M), "text/csv;charset=utf-8"); Med.toast("Arquivo CSV gerado."); } })),
        preview));
    }
    drawCtl(); draw();
    return root;
  }

  /* ---------------- virada do dia: fecha sozinho à meia-noite ---------------- */
  var lastDay = U.todayISO();
  setInterval(function () {
    var t = U.todayISO(); if (t === lastDay) return; lastDay = t;
    if (!Med.user || !Med.can("finance")) return;
    var made = Med.autoCloseCheck();
    if (made.length && /^#\/(painel|financeiro)/.test(location.hash)) Med.refresh();
  }, 30000);
})();
