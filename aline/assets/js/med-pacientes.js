/* Área médica · Pacientes, prontuário restrito, documentos médicos e laudos */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, icon = Med.icon, btn = Med.btn, A = Med.A, U = Med.U, D = Med.D;
  var DOC_KINDS = ["Laudo médico", "Relatório médico", "Atestado médico", "Receita", "Pedido de exames", "Declaração de comparecimento"];
  var FILE_KINDS = ["Laudo", "Resultado de exame", "Teste respiratório", "Orientações", "Outro"];

  function age(p) { var a = U.ageFrom(p.birth_date); return a == null ? "—" : a + " anos"; }
  function ms(a, k1, k2) { var x = Date.parse(a[k1]), y = Date.parse(a[k2]); return (isFinite(x) && isFinite(y) && y > x) ? y - x : null; }
  function docOf(p) { return p.doctor_id || "dr-aline"; }
  function mineOf(p) { return Med.user.role !== "medico" || Med.user.admin || docOf(p) === Med.user.doctor_id; }
  function payerLabel(p) { return p.payer === "convenio" ? "Convênio" + (p.insurance ? " · " + p.insurance : "") : "Particular"; }

  /* ---------------- lista ---------------- */
  function listView(token) {
    var root = h("div", { class: "m-stack" }), q = "", payer = "", wrap = h("div"), pats = [], searchI = h("input", { type: "search", placeholder: "Buscar por nome, WhatsApp ou e-mail", "aria-label": "Buscar paciente", class: "m-search" });
    function draw() {
      var rows = pats.filter(function (p) { return !payer || (p.payer || "particular") === payer; });
      wrap.innerHTML = "";
      if (!rows.length) { wrap.appendChild(Med.card(null, Med.empty(q ? "Nenhum paciente encontrado para essa busca." : "Nenhum paciente cadastrado ainda.", "users"))); return; }
      wrap.appendChild(Med.card(null, Med.table([
        { label: "Paciente", cell: function (p) { return h("a", { class: "m-pt m-pt--link", href: "#/pacientes/" + p.id }, h("b", null, p.name), h("small", null, age(p) + (p.city ? " · " + p.city : ""))); } },
        { label: "Contato", cell: function (p) { return h("span", null, p.whatsapp ? U.fmtPhone(p.whatsapp) : "—"); } },
        { label: "Médico responsável", cell: function (p) { return D.doctorName(docOf(p)); } },
        { label: "Atendimento", cell: function (p) { return Med.chip(p.payer === "convenio" ? "Convênio" : "Particular", p.payer === "convenio" ? "info" : "mute"); } },
        { label: "Última consulta", cell: function (p) { return p.last_date ? U.fmtShort(p.last_date) : "—"; } },
        { label: "Consultas", num: true, cell: function (p) { return String(p.appointments_count || 0); } }
      ], rows, { label: "Pacientes" }), { sub: Med.plural(rows.length, "paciente", "pacientes") }));
    }
    function load() { return A.listPatients(q).then(function (r) { if (Med.stale(token)) return; pats = r; draw(); }).catch(Med.err); }
    var t = null; searchI.addEventListener("input", function () { clearTimeout(t); t = setTimeout(function () { q = searchI.value; load(); }, 200); });
    root.appendChild(Med.pageHead("Pacientes", Med.profile() === "parceiro" ? "Seus pacientes. Os demais são acessados apenas pelo médico responsável." : (Med.profile() === "titular" ? "Todos os pacientes do consultório. Cada abertura de ficha e de prontuário fica registrada." : "Cadastro de todos os pacientes. O prontuário é restrito ao médico responsável."), btn("Novo paciente", { cls: "m-btn--primary", icon: "user-plus", onclick: function () { patientForm(null, function (p) { Med.go("pacientes/" + p.id); }); } })));
    root.appendChild(h("div", { class: "m-filters" }, searchI, Med.seg([["", "Todos"], ["particular", "Particular"], ["convenio", "Convênio"]], "", function (v) { payer = v; draw(); })));
    root.appendChild(wrap);
    return load().then(function () { return root; });
  }

  /* ---------------- cadastro ---------------- */
  function patientForm(p, done) {
    var edit = !!p; p = p || {};
    Med.dialog(edit ? "Dados do paciente" : "Novo paciente", function (b, close) {
      var name = Med.input({ value: p.name || "", maxlength: 120 }), birth = Med.input({ type: "date", value: p.birth_date || "", max: U.todayISO(), birth: true }), wa = Med.input({ value: p.whatsapp ? U.fmtPhone(p.whatsapp) : "", placeholder: "(71) 90000-0000", inputmode: "tel" }), em = Med.input({ type: "email", value: p.email || "" }), cpf = Med.input({ value: p.cpf || "", maxlength: 14, inputmode: "numeric" }), city = Med.input({ value: p.city || "" });
      var docs = D.doctors().filter(function (d) { return Med.profile() !== "parceiro" || d.id === Med.user.doctor_id; });
      var resp = Med.select(docs.map(function (d) { return [d.id, d.name]; }), p.doctor_id || (Med.user.role === "medico" ? Med.user.doctor_id : (docs[0] || {}).id));
      var payer = Med.select([["particular", "Particular"], ["convenio", "Convênio"]], p.payer || "particular"), ins = Med.input({ value: p.insurance || "", placeholder: "Nome do convênio" }), note = Med.textarea({ rows: 3, value: p.admin_notes || "", placeholder: "Observações administrativas (não clínicas)" });
      var coi = Med.field("Convênio", ins); coi.hidden = payer.value !== "convenio"; payer.addEventListener("change", function () { coi.hidden = payer.value !== "convenio"; });
      b.appendChild(h("div", { class: "m-form2" }, Med.field("Nome completo", name, null, "m-span2"), Med.field("Data de nascimento", birth), Med.field("WhatsApp", wa), Med.field("E-mail", em), Med.field("CPF", cpf), Med.field("Cidade", city), Med.field("Médico responsável", resp, "Só ele(a) acessa o prontuário."), Med.field("Atendimento", payer), coi, Med.field("Observações administrativas", note, null, "m-span2")));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Salvar", { cls: "m-btn--primary", onclick: function () {
        if (name.value.trim().split(/\s+/).length < 2) { Med.toast("Informe nome e sobrenome.", "err"); return; }
        if (!birth.value) { Med.toast("Informe a data de nascimento.", "err"); return; }
        if (U.normPhone(wa.value).length < 10) { Med.toast("Informe um WhatsApp válido, com DDD.", "err"); return; }
        if (em.value && !U.validEmail(em.value)) { Med.toast("O e-mail não parece válido.", "err"); return; }
        A.savePatient({ id: p.id, name: name.value.trim(), birth_date: birth.value, whatsapp: wa.value, email: em.value.trim(), cpf: cpf.value.trim(), city: city.value.trim(), doctor_id: resp.value, payer: payer.value, insurance: payer.value === "convenio" ? ins.value.trim() : "", admin_notes: note.value }).then(function (r) { Med.toast(edit ? "Dados atualizados." : "Paciente cadastrado."); close(); if (done) done(r); }).catch(Med.err);
      } })));
    });
  }

  /* ---------------- ficha ---------------- */
  /* faixa com cronômetro e botão de encerrar, enquanto este paciente está em atendimento com o médico que abriu a ficha */
  function liveBanner(p) {
    if (!Med.can("attend")) return Promise.resolve(null);
    return A.listAppointments({ patient_id: p.id }).then(function (list) {
      var a = list.filter(function (x) { return x.status === "atendimento" && (x.doctor_id || "dr-aline") === Med.user.doctor_id; })[0];
      if (!a) return null;
      var sched = (a.duration || 45) * 60000, timer = h("strong", { class: "m-live__t" }, Med.clock(Date.now() - Date.parse(a.started_at))), box = h("section", { class: "m-live m-live--bar", "aria-label": "Atendimento em andamento" });
      var upd = function () { if (!box.isConnected) return; var e = Date.now() - Date.parse(a.started_at); timer.textContent = Med.clock(e); box.classList.toggle("is-over", e > sched); };
      box.appendChild(h("div", { class: "m-live__top" }, Med.chip("Em atendimento", "live"), h("span", null, "Iniciado às " + Med.hm(a.started_at) + " · previsto " + (a.duration || 45) + " min")));
      box.appendChild(timer);
      box.appendChild(h("div", { class: "m-live__act" }, Med.apptActions(a, function () { box.remove(); })));
      upd(); Med.tick(upd, 1000); return box;
    }).catch(function () { return null; });
  }
  function fichaView(id, tab, token) {
    return A.getPatient(id).then(function (p) { return liveBanner(p).then(function (banner) {
      if (Med.stale(token)) return null;
      var root = h("div", { class: "m-stack" }), body = h("div"), tabs = [["dados", "Dados", "id-badge"], ["consultas", "Consultas", "calendar-check"], ["prontuario", "Prontuário", "clipboard"], ["arquivos", "Laudos e exames", "file-certificate"]];
      var resp = docOf(p), canClin = Med.can("clinical") && mineOf(p), bar = h("div", { class: "m-tabs", role: "tablist" });
      tabs.forEach(function (t) { bar.appendChild(h("a", { role: "tab", href: "#/pacientes/" + id + "/" + t[0], "aria-selected": String(t[0] === tab) }, icon(t[1] === "Prontuário" && !canClin ? "lock" : t[2]), t[1])); });
      root.appendChild(h("a", { class: "m-back", href: "#/pacientes" }, icon("arrow-left"), "Pacientes"));
      root.appendChild(h("header", { class: "m-patient" }, h("span", { class: "m-user__av m-user__av--lg", "aria-hidden": "true" }, Med.initials(p.name)), h("div", null, h("h1", null, p.name), h("p", null, age(p) + " · " + (p.city || "cidade não informada") + " · " + payerLabel(p))),
        h("div", { class: "m-patient__act" }, p.whatsapp ? h("a", { class: "m-btn m-btn--xs", href: U.waHref(p.whatsapp), target: "_blank", rel: "noopener" }, icon("brand-whatsapp"), "WhatsApp") : null, btn("Editar dados", { cls: "m-btn--xs", icon: "edit", onclick: function () { patientForm(p, function () { Med.refresh(); }); } }))));
      if (banner) root.appendChild(banner);
      root.appendChild(bar); root.appendChild(body);
      var fn = { dados: tabDados, consultas: tabConsultas, prontuario: tabProntuario, arquivos: tabArquivos }[tab] || tabDados;
      return Promise.resolve(fn(p, body, canClin)).then(function () { return root; });
    }); }).catch(function (e) {
      return h("div", { class: "m-stack" }, h("a", { class: "m-back", href: "#/pacientes" }, icon("arrow-left"), "Pacientes"), Med.card(null, h("div", { class: "m-lock" }, icon("lock"), h("h2", null, e && e.code === "not_responsible" ? "Ficha restrita" : "Não foi possível abrir"), h("p", null, e && e.code === "not_responsible" ? "Este paciente é acompanhado por outro médico. Somente o médico responsável acessa a ficha." : (e.pt || U.errMsg(e))))));
    });
  }

  function tabDados(p, body) {
    var rows = [["Nascimento", p.birth_date ? U.fmtShort(p.birth_date) + " (" + age(p) + ")" : "—"], ["WhatsApp", p.whatsapp ? U.fmtPhone(p.whatsapp) : "—"], ["E-mail", p.email || "—"], ["CPF", p.cpf || "—"], ["Cidade", p.city || "—"], ["Médico responsável", D.doctorName(docOf(p))], ["Atendimento", payerLabel(p)], ["Cadastrado em", p.created_at ? Med.dt(p.created_at) : "—"]];
    body.appendChild(h("div", { class: "m-grid2" }, Med.card("Cadastro", h("dl", { class: "m-dl" }, rows.map(function (r) { return [h("dt", null, r[0]), h("dd", null, r[1])]; }))),
      Med.card("Observações administrativas", h("p", { class: "m-pre" }, p.admin_notes || "Nenhuma observação."), { sub: "Informações de cadastro, sem conteúdo clínico." })));
    var portal = h("div"), on = !!p.portal_enabled;
    function drawPortal() {
      portal.innerHTML = ""; portal.appendChild(h("p", null, on ? "O paciente pode entrar na Área do paciente com o e-mail cadastrado e ver os documentos liberados." : "O acesso à Área do paciente ainda não foi liberado."));
      portal.appendChild(btn(on ? "Suspender acesso" : "Liberar acesso", { cls: "m-btn--xs" + (on ? "" : " m-btn--primary"), icon: on ? "lock" : "key", onclick: function () { A.setPortalAccess(p.id, !on).then(function () { on = !on; Med.toast(on ? "Acesso liberado." : "Acesso suspenso."); drawPortal(); }).catch(Med.err); } }));
    }
    drawPortal(); body.appendChild(Med.card("Área do paciente", portal, { cls: "m-card--tight" }));
  }

  function tabConsultas(p, body) {
    return A.listAppointments({ patient_id: p.id }).then(function (list) {
      list = list.slice().sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); });
      if (!list.length) { body.appendChild(Med.card(null, Med.empty("Nenhuma consulta registrada para este paciente.", "calendar-event"))); return; }
      body.appendChild(Med.card("Histórico de consultas", Med.table([
        { label: "Data", cell: function (a) { return h("b", null, U.fmtShort(a.date) + " · " + U.fmtTime(a.time)); } },
        { label: "Médico", cell: function (a) { return D.doctorName(a.doctor_id || "dr-aline"); } },
        { label: "Local", cell: function (a) { return (U.unitOf(U.apptUnit(a)) || {}).label || ""; } },
        { label: "Situação", cell: function (a) { return Med.badge(a.status); } },
        { label: "Duração", num: true, cell: function (a) { return Med.dur(ms(a, "started_at", "ended_at")); } },
        { label: "Espera", num: true, cell: function (a) { return Med.dur(ms(a, "checked_in_at", "started_at")); } }
      ], list, { label: "Consultas" })));
    });
  }

  /* ---------------- prontuário e relatórios (somente o médico responsável) ---------------- */
  function tabProntuario(p, body, canClin) {
    if (!canClin) {
      body.appendChild(Med.card(null, h("div", { class: "m-lock" }, icon("lock"), h("h2", null, "Prontuário restrito"), h("p", null, "As anotações clínicas e os relatórios médicos ficam visíveis apenas para o médico responsável por este paciente (" + D.doctorName(docOf(p)) + "). A equipe de secretaria não acessa este conteúdo."))));
      return;
    }
    return Promise.all([A.listNotes(p.id), A.listReports ? A.listReports(p.id) : Promise.resolve([])]).then(function (res) {
      var notes = res[0], reps = res[1], noteBox = h("div"), repBox = h("div");
      var ta = Med.textarea({ rows: 5, placeholder: "Nova evolução: queixa, achados, conduta e orientações." });
      function drawNotes() {
        noteBox.innerHTML = ""; if (!notes.length) noteBox.appendChild(Med.empty("Ainda não há anotações para este paciente.", "clipboard"));
        else noteBox.appendChild(h("ul", { class: "m-timeline" }, notes.map(function (n) { return h("li", null, h("small", null, Med.dt(n.created_at) + " · " + n.author_name), h("p", { class: "m-pre" }, n.body)); })));
      }
      function drawReps() {
        repBox.innerHTML = ""; if (!reps.length) { repBox.appendChild(Med.empty("Nenhum documento emitido ainda.", "file-text")); return; }
        repBox.appendChild(h("ul", { class: "m-list" }, reps.map(function (r) { return h("li", null, h("div", null, h("b", null, r.title), h("small", null, r.kind + " · " + Med.dt(r.created_at) + " · " + r.author_name)), h("div", { class: "m-list__act" }, btn("Ver e imprimir", { cls: "m-btn--xs", icon: "printer", onclick: function () { showDoc(p, r); } }))); })));
      }
      drawNotes(); drawReps();
      body.appendChild(h("div", { class: "m-grid2 m-grid2--wide" },
        Med.card("Evolução clínica", h("div", null, h("div", { class: "m-compose" }, ta, btn("Registrar evolução", { cls: "m-btn--primary m-btn--xs", icon: "plus", onclick: function () {
          A.addNote(p.id, ta.value).then(function (n) { notes.unshift(n); ta.value = ""; drawNotes(); Med.toast("Evolução registrada."); }).catch(function (e) { Med.toast(e && e.code === "invalid_note" ? "Escreva a anotação antes de registrar." : (e.pt || U.errMsg(e)), "err"); });
        } })), noteBox), { sub: "Os registros não podem ser editados nem apagados. Cada acesso fica gravado." }),
        Med.card("Relatórios e documentos médicos", h("div", null, h("div", { class: "m-btnrow" }, btn("Gerar laudo a partir da ficha", { cls: "m-btn--xs m-btn--primary", icon: "file-certificate", onclick: function () { laudoForm(p, notes, function (r) { reps.unshift(r); drawReps(); showDoc(p, r); }); } }), btn("Novo documento", { cls: "m-btn--xs", icon: "file-text", onclick: function () { docForm(p, function (r) { reps.unshift(r); drawReps(); showDoc(p, r); }); } })), repBox), { sub: "O laudo é montado com os dados da ficha e fica aberto para você revisar e editar. Também há relatório, atestado, receita, pedido de exames e declaração." })));
    });
  }
  /* ---------------- laudo médico montado a partir da ficha ---------------- */
  /* Reúne apenas o que já consta na ficha (motivo, atendimentos, evolução e exames anexados). Conclusão e conduta ficam em branco para o médico. */
  function trimDot(t) { return String(t || "").trim().replace(/[.\s]+$/, ""); }
  function composeLaudo(p, o, d) {
    var L = [], today = U.todayISO(), appts = d.appts.filter(function (a) { return a.status !== "cancelada" && a.status !== "faltou"; });
    var done = appts.filter(function (a) { return a.status === "realizada"; }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    function sec(t) { if (L.length) L.push(""); L.push(t); }
    var newest = function (list) { return list.slice().sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); })[0]; };
    /* o nome do paciente já vai no cabeçalho da folha; aqui entram só idade e finalidade */
    if (p.birth_date || trimDot(o.finalidade)) {
      sec("IDENTIFICAÇÃO");
      if (p.birth_date) L.push("Data de nascimento: " + U.fmtShort(p.birth_date) + " (" + age(p) + ").");
      if (trimDot(o.finalidade)) L.push("Finalidade: " + trimDot(o.finalidade) + ".");
    }
    if (o.motivo) {
      sec("MOTIVO DO ATENDIMENTO");
      var past = appts.filter(function (a) { return a.date <= today; });
      var r = newest(past.filter(function (a) { return a.reason; })), q = newest(past.filter(function (a) { return a.quiz_summary; }));
      if (r) L.push("Motivo informado em " + U.fmtShort(r.date) + ": " + trimDot(r.reason) + ".");
      if (q) { L.push("Mapa de sintomas respondido pelo paciente:"); String(q.quiz_summary).split("\n").forEach(function (ln) { if (ln.trim()) L.push(ln.trim()); }); }
      if (!r && !q) L.push("[Sem motivo registrado na ficha. Preencher.]");
    }
    if (o.historico) {
      sec("ATENDIMENTOS");
      if (!done.length) L.push("Nenhuma consulta realizada registrada na ficha.");
      else {
        L.push(Med.plural(done.length, "consulta realizada", "consultas realizadas") + ", a primeira em " + U.fmtShort(done[0].date) + (done.length > 1 ? " e a mais recente em " + U.fmtShort(done[done.length - 1].date) : "") + ".");
        done.slice(-5).forEach(function (a) { var un = U.unitOf(U.apptUnit(a)) || {}; L.push("- " + U.fmtShort(a.date) + ": " + (un.modality === "online" ? "consulta online" : "consulta presencial" + (un.label ? " em " + un.label : "")) + "."); });
      }
    }
    if (o.evolucao) {
      sec("EVOLUÇÃO CLÍNICA REGISTRADA");
      var ns = d.notes.slice().sort(function (a, b) { return a.created_at.localeCompare(b.created_at); }).slice(-o.n);
      if (!ns.length) L.push("Nenhuma anotação de evolução registrada na ficha.");
      ns.forEach(function (n) { L.push(U.fmtShort(n.created_at.slice(0, 10)) + ": " + String(n.body).trim()); });
    }
    if (o.exames) {
      sec("EXAMES E DOCUMENTOS ANEXADOS");
      var ds = d.docs.slice().sort(function (a, b) { return a.created_at.localeCompare(b.created_at); });
      if (!ds.length) L.push("Nenhum exame ou laudo anexado à ficha.");
      ds.forEach(function (x) { L.push("- " + x.title + " (" + x.kind + "), anexado em " + U.fmtShort(x.created_at.slice(0, 10)) + "."); });
    }
    sec("CONCLUSÃO E DIAGNÓSTICO"); L.push("[A preencher pelo médico.]");
    sec("CONDUTA E ORIENTAÇÕES"); L.push("[A preencher pelo médico.]");
    return L.join("\n");
  }
  function laudoForm(p, notes, done) {
    Promise.all([A.listAppointments({ patient_id: p.id }), A.listDocuments(p.id)]).then(function (res) {
      var data = { appts: res[0], docs: res[1], notes: notes };
      Med.dialog("Gerar laudo médico", function (b, close) {
        var o = { motivo: true, historico: true, evolucao: true, exames: true, n: 3, finalidade: "" }, dirty = false, ta = Med.textarea({ rows: 17 });
        ta.className = "m-laudo"; ta.addEventListener("input", function () { dirty = true; });
        function regen() { ta.value = composeLaudo(p, o, data); dirty = false; }
        /* mudar uma opção refaz o rascunho; se o texto já foi editado, pede confirmação antes de substituir */
        function guarded(el, key, read) {
          el.addEventListener("change", function () {
            var next = read(), prev = o[key];
            if (!dirty) { o[key] = next; regen(); return; }
            if (el.type === "checkbox") el.checked = prev; else el.value = prev;
            Med.confirm("Refazer o rascunho?", "As suas edições neste texto serão substituídas.", function () { o[key] = next; if (el.type === "checkbox") el.checked = next; else el.value = next; regen(); }, "Refazer");
          });
        }
        function check(key, label) { var c = h("input", { type: "checkbox", checked: true }); guarded(c, key, function () { return c.checked; }); return h("label", { class: "m-check" }, c, label); }
        var nSel = Med.select([[1, "a última"], [2, "as 2 últimas"], [3, "as 3 últimas"], [5, "as 5 últimas"], [10, "as 10 últimas"]], 3); guarded(nSel, "n", function () { return +nSel.value; });
        var fin = Med.input({ placeholder: "Ex.: apresentação ao plano de saúde (opcional)", maxlength: 120 }); guarded(fin, "finalidade", function () { return fin.value; });
        b.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), "Rascunho montado só com o que já consta na ficha de " + p.name + ". Nada foi acrescentado. Revise, edite como achar necessário e preencha os trechos entre colchetes antes de emitir."));
        b.appendChild(h("div", { class: "m-laudo__opts" }, check("motivo", "Motivo e sintomas"), check("historico", "Atendimentos"), check("evolucao", "Evolução clínica"), check("exames", "Exames anexados")));
        b.appendChild(h("div", { class: "m-form2" }, Med.field("Quantas anotações de evolução incluir", nSel), Med.field("Finalidade", fin)));
        regen(); b.appendChild(Med.field("Texto do laudo (editável)", ta));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Emitir laudo", { cls: "m-btn--primary", icon: "check", onclick: function () {
          var text = ta.value.trim(); if (!text) { Med.toast("O laudo está vazio.", "err"); return; }
          function emit() { A.addReport(p.id, { kind: "Laudo médico", title: "Laudo médico", body: text }).then(function (r) { close(); Med.toast("Laudo emitido."); done(r); }).catch(function (e) { Med.toast((e && (e.pt || U.errMsg(e))) || "Não foi possível emitir.", "err"); }); }
          if (/\[[^\]]*preencher[^\]]*\]/i.test(text)) Med.confirm("Ainda há trechos a preencher", "O laudo tem campos entre colchetes sem preenchimento. Emitir assim mesmo?", emit, "Emitir assim mesmo"); else emit();
        } })));
      }, { wide: true });
    }).catch(Med.err);
  }
  function docForm(p, done) {
    A.listAppointments({ patient_id: p.id }).then(function (list) {
      var last = list.filter(function (a) { return a.status === "realizada"; }).sort(function (a, b) { return b.date.localeCompare(a.date); })[0];
      Med.dialog("Novo documento médico", function (b, close) {
        var kind = Med.select(DOC_KINDS, DOC_KINDS[0]), title = Med.input({ value: "", maxlength: 120 }), text = Med.textarea({ rows: 9 });
        function fill() {
          var k = kind.value, today = U.fmtLong(U.todayISO()), who = p.name, d1 = last ? U.fmtLong(last.date) : today;
          title.value = k === "Relatório médico" ? "Relatório médico" : k;
          text.value = ({
            "Laudo médico": "Laudo médico referente a " + who + ".\n\n",
            "Relatório médico": "Relatório referente a " + who + ".\n\n",
            "Atestado médico": "Atesto, para os devidos fins, que " + who + " esteve sob cuidados médicos em " + today + ", necessitando de ____ dia(s) de afastamento de suas atividades.\n",
            "Receita": "Uso: \n\n1) \n\n2) \n",
            "Pedido de exames": "Solicito para " + who + ":\n\n1) \n2) \n\nIndicação clínica: \n",
            "Declaração de comparecimento": "Declaro, para os devidos fins, que " + who + " compareceu a consulta médica em " + d1 + (last && ms(last, "started_at", "ended_at") >= 300000 ? ", no período das " + Med.hm(last.started_at) + " às " + Med.hm(last.ended_at) : "") + ".\n"
          })[k] || "";
        }
        kind.addEventListener("change", fill); fill();
        b.appendChild(h("div", { class: "m-form2" }, Med.field("Tipo", kind), Med.field("Título", title), Med.field("Texto", text, "Revise o texto e preencha os campos em branco antes de emitir.", "m-span2")));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Emitir documento", { cls: "m-btn--primary", icon: "check", onclick: function () {
          A.addReport(p.id, { kind: kind.value, title: title.value, body: text.value }).then(function (r) { close(); Med.toast("Documento emitido."); done(r); }).catch(function (e) { Med.toast(e && e.code === "invalid_note" ? "Preencha título e texto." : (e.pt || U.errMsg(e)), "err"); });
        } })));
      }, { wide: true });
    }).catch(Med.err);
  }
  function sheet(p, r) {
    var u = Med.user, rqe = (u.admin && u.doctor_id === "dr-aline") ? " · RQE 17558" : "";
    return h("article", { class: "m-sheet" }, h("header", null, h("b", null, r.author_name), h("span", null, (/^Dra\./.test(r.author_name) ? "Médica" : "Médico") + (r.author_crm ? " · " + r.author_crm : "") + (r.author_name === Med.user.name ? rqe : ""))),
      h("h2", null, r.title.toUpperCase()), h("p", { class: "m-sheet__pt" }, "Paciente: ", h("b", null, p.name)), h("div", { class: "m-sheet__body" }, r.body.split("\n").map(function (l) { return /^[A-ZÀ-Ú][A-ZÀ-Ú0-9 ,\/\-–]{3,}$/.test(l) ? h("p", { class: "m-sheet__h" }, l) : h("p", null, l || "\u00a0"); })),
      h("p", { class: "m-sheet__date" }, "Salvador, " + U.fmtLong(r.created_at.slice(0, 10)) + "."), h("div", { class: "m-sheet__sign" }, h("i"), h("span", null, r.author_name), h("small", null, r.author_crm || "")));
  }
  function showDoc(p, r) {
    Med.dialog(r.title, function (b, close) {
      b.appendChild(sheet(p, r));
      b.appendChild(h("p", { class: "m-note" }, icon("info"), "A assinatura digital certificada ainda não está integrada. Imprima e assine, ou use a sua assinatura digital habitual."));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Fechar", { onclick: close }), btn("Imprimir", { cls: "m-btn--primary", icon: "printer", onclick: function () { Med.print(sheet(p, r)); } })));
    }, { wide: true });
  }

  /* ---------------- laudos e exames (médico responsável ou secretaria) ---------------- */
  function tabArquivos(p, body, canClin) {
    return A.listDocuments(p.id).then(function (docs) {
      var box = h("div");
      function draw() {
        box.innerHTML = ""; if (!docs.length) { box.appendChild(Med.empty("Nenhum laudo ou exame anexado.", "file-certificate")); return; }
        box.appendChild(h("ul", { class: "m-list" }, docs.slice().sort(function (a, b) { return b.created_at.localeCompare(a.created_at); }).map(function (d) {
          return h("li", null, h("div", null, h("b", null, d.title), h("small", null, d.kind + " · " + Med.dt(d.created_at) + " · " + (d.origin === "paciente" ? "enviado pelo paciente" : d.created_by || "equipe"))),
            h("div", { class: "m-list__act" }, Med.chip(d.visible_to_patient ? "Visível ao paciente" : "Só equipe", d.visible_to_patient ? "ok" : "mute"),
              btn("Abrir", { cls: "m-btn--xs", icon: "eye", onclick: function () { openDoc(d); } }),
              canClin ? btn(d.visible_to_patient ? "Ocultar" : "Liberar", { cls: "m-btn--xs", onclick: function () { A.setDocumentVisibility(d, !d.visible_to_patient).then(function () { d.visible_to_patient = !d.visible_to_patient; draw(); Med.toast(d.visible_to_patient ? "Liberado ao paciente." : "Oculto do paciente."); }).catch(Med.err); } }) : null,
              canClin ? btn("", { cls: "m-btn--xs m-btn--danger-ghost", icon: "trash", aria: "Excluir " + d.title, onclick: function () { Med.confirm("Excluir este arquivo?", d.title + " será removido da ficha.", function () { A.deleteDocument(d).then(function () { docs = docs.filter(function (x) { return x.id !== d.id; }); draw(); Med.toast("Arquivo excluído."); }).catch(Med.err); }, "Excluir", true); } }) : null));
        })));
      }
      var title = Med.input({ placeholder: "Ex.: Teste respiratório (resultado)", maxlength: 120 }), kind = Med.select(FILE_KINDS, "Laudo"), file = h("input", { type: "file", accept: ".pdf,.png,.jpg,.jpeg,.webp,.txt", "aria-label": "Arquivo" }), vis = h("input", { type: "checkbox", id: "vis-" + p.id }), visL = h("label", { class: "m-check", for: "vis-" + p.id }, vis, "Liberar para o paciente");
      var form = h("form", { class: "m-upload", onsubmit: function (e) {
        e.preventDefault(); var f = file.files[0]; if (!f) { Med.toast("Escolha o arquivo do laudo.", "err"); return; } if (!title.value.trim()) title.value = f.name.replace(/\.[^.]+$/, "");
        A.uploadDocument(p.id, f, { title: title.value.trim(), kind: kind.value, visible: vis.checked }).then(function (d) { docs.push(d); draw(); form.reset(); Med.toast("Arquivo anexado."); }).catch(Med.err);
      } }, h("div", { class: "m-form2" }, Med.field("Título", title), Med.field("Tipo", kind), Med.field("Arquivo", file, "PDF, imagem ou texto, até 600 KB na demonstração.", "m-span2")), canClin ? visL : h("p", { class: "m-note m-note--flat" }, "A liberação para o paciente é feita pelo médico responsável."), btn("Anexar arquivo", { type: "submit", cls: "m-btn--primary m-btn--xs", icon: "upload" }));
      draw(); body.appendChild(h("div", { class: "m-grid2 m-grid2--wide" }, Med.card("Arquivos da ficha", box), Med.card("Inserir laudo ou exame", form, { sub: "Pode ser feito pelo médico ou pela secretaria." })));
    });
  }
  function openDoc(d) {
    A.getDocumentView(d).then(function (v) {
      Med.dialog(d.title, function (b, close) {
        if (v.text != null) b.appendChild(h("pre", { class: "m-pre m-pre--box" }, v.text));
        else if (/^image\//.test(v.mime || "")) b.appendChild(h("img", { class: "m-docimg", src: v.url, alt: d.title }));
        else if (/pdf/.test(v.mime || "")) b.appendChild(h("iframe", { class: "m-docframe", src: v.url, title: d.title }));
        else b.appendChild(h("p", null, "A pré-visualização deste formato não está disponível."));
        b.appendChild(h("div", { class: "m-modal__actions" }, h("a", { class: "m-btn m-btn--xs", href: v.url, download: v.name || d.title }, icon("download"), "Baixar"), btn("Fechar", { cls: "m-btn--primary", onclick: close })));
      }, { wide: true });
    }).catch(Med.err);
  }

  Med.views.pacientes = function (r, token) { return r.arg ? fichaView(r.arg, r.sub || "dados", token) : listView(token); };
})();
