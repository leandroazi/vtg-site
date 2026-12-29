/* Área médica · CRM: relacionamento com pacientes e contatos.
   Funil em quadro, contatos com ficha 360°, tarefas com modelos de mensagem e indicadores.
   Só informação administrativa. Nada clínico aparece aqui: o prontuário continua restrito ao médico responsável. */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, icon = Med.icon, btn = Med.btn, A = Med.A, U = Med.U, D = Med.D, C = window.MedCRM;
  var TABS = [["dashboard", "Dashboard", "dashboard"], ["funil", "Funil", "funnel"], ["contatos", "Contatos", "users"], ["tarefas", "Tarefas", "check"], ["indicadores", "Indicadores", "chart-bar"], ["modelos", "Modelos de mensagem", "message-circle"], ["teste", "Informações de teste", "info"]];
  var F = { q: "", source: "", owner: "", tag: "", stage: "", sort: "acao", mine: "all" };
  var OPEN = {}; /* colunas do funil com a lista completa aberta */
  var LIMIT = 8, sugOpen = false;

  /* ---------------- apoio ---------------- */
  function team() { return Med.profile() !== "parceiro"; }
  function me() { return Med.user || {}; }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function userName(id) { var u = D.users().filter(function (x) { return x.id === id; })[0]; return u ? u.name : ""; }
  function ownerOptions(first) { return [["", first || "Sem responsável"]].concat(D.users().filter(function (u) { return u.active !== false && u.role !== "medico" || u.admin; }).map(function (u) { return [u.id, u.name]; })); }
  function channelOf(id) { return C.CHANNELS.filter(function (c) { return c[0] === id; })[0] || C.CHANNELS[4]; }
  function dueText(due, t) {
    var n = C.days(t, due);
    if (n < 0) return "Atrasada há " + Med.plural(-n, "dia", "dias");
    if (n === 0) return "Hoje";
    if (n === 1) return "Amanhã";
    return U.DAYS_SHORT[U.weekday(due)] + ", " + U.fmtShort(due).slice(0, 5);
  }
  function apptText(a) { return U.DAYS_SHORT[U.weekday(a.date)] + ", " + U.fmtShort(a.date).slice(0, 5) + " · " + U.fmtTime(a.time); }
  function whenText(at) { return U.fmtShort(C.dayOf(at)); }
  function waOk(it) { return U.normPhone(it.phone || "").length >= 10; }
  function useFor(it, kind) {
    if (kind === "exames") return "exames";
    if (kind === "falta") return "falta";
    if (kind === "retorno") return "retorno";
    if (it.stage === "retorno" && it.missed && (!it.last_appt || it.missed.date > it.last_appt.date)) return "falta";
    return ({ novo: "novo", marcada: "marcada", acomp: "acomp", retorno: "retorno", inativo: "retorno" })[it.stage] || "novo";
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { Med.toast("Texto copiado."); }, function () { Med.toast("Não foi possível copiar. Selecione o texto e copie.", "err"); });
    Med.toast("Selecione o texto e copie.", "err"); return Promise.resolve();
  }

  /* ---------------- filtros e ordem ---------------- */
  function match(it) {
    if (F.source && it.source !== F.source) return false;
    if (F.owner === "_none") { if (it.owner) return false; } else if (F.owner && it.owner !== F.owner) return false;
    if (F.tag && it.tags.indexOf(F.tag) < 0) return false;
    if (F.stage && it.stage !== F.stage) return false;
    if (F.q) { var q = norm(F.q), n = U.normPhone(F.q); if (norm(it.name).indexOf(q) < 0 && norm(it.email).indexOf(q) < 0 && !(n.length > 3 && U.normPhone(it.phone).indexOf(n) > -1)) return false; }
    return true;
  }
  function urgency(it, t) { var x = it.next_task; return !x ? 3 : (x.due < t ? 0 : (x.due === t ? 1 : 2)); }
  function activity(it) { return (it.last_contact && it.last_contact.at) || it.created_at || ""; }
  function byAction(t) { return function (a, b) { return (urgency(a, t) - urgency(b, t)) || activity(b).localeCompare(activity(a)) || a.name.localeCompare(b.name); }; }

  /* ---------------- cabeçalho e abas ---------------- */
  function tabsBar(active, ctx) {
    var late = ctx ? myDue(ctx).length : 0;
    return h("div", { class: "m-tabs", role: "tablist" }, TABS.filter(function (t) { return t[0] !== "modelos" || team(); }).map(function (t) {
      return h("a", { role: "tab", href: "#/crm" + (t[0] === "dashboard" ? "" : "/" + t[0]), "aria-selected": String(t[0] === active) }, icon(t[2]), t[1], t[0] === "tarefas" && late ? h("span", { class: "m-tab__badge", title: "Tarefas de hoje e atrasadas" }, String(late)) : null);
    }));
  }
  function myDue(ctx) {
    return ctx.tasks.filter(function (x) { return x.status === "aberta" && x.due <= ctx.t && (!x.owner || x.owner === me().id || ctx.prof === "parceiro"); });
  }
  function sub() {
    var p = Med.profile();
    return p === "parceiro" ? "Acompanhamento dos seus pacientes: retornos, lembretes e tarefas." : "Do primeiro contato ao retorno: quem precisa de uma resposta, de um lembrete ou de um novo horário.";
  }

  /* ---------------- filtros (barra) ---------------- */
  function filterBar(ctx, redraw, o) {
    o = o || {};
    var q = h("input", { type: "search", class: "m-search", placeholder: "Buscar por nome, WhatsApp ou e-mail", "aria-label": "Buscar contato", value: F.q });
    var t = null; q.addEventListener("input", function () { clearTimeout(t); t = setTimeout(function () { F.q = q.value; redraw(); }, 180); });
    function sel(label, opts, key) { var s = Med.select(opts, F[key]); s.setAttribute("aria-label", label); s.addEventListener("change", function () { F[key] = s.value; redraw(); }); return s; }
    var bar = h("div", { class: "m-filters crm-filters" }, q);
    if (o.stage) bar.appendChild(sel("Etapa", [["", "Todas as etapas"]].concat(C.STAGES.map(function (s) { return [s.id, s.label]; })), "stage"));
    bar.appendChild(sel("Origem", [["", "Todas as origens"]].concat(C.SOURCES), "source"));
    if (team()) bar.appendChild(sel("Responsável", [["", "Todos os responsáveis"]].concat(ownerOptions().slice(1)).concat([["_none", "Sem responsável"]]), "owner"));
    bar.appendChild(sel("Etiqueta", [["", "Todas as etiquetas"]].concat(C.TAGS.map(function (x) { return [x, x]; })), "tag"));
    if (F.q || F.source || F.owner || F.tag || F.stage) bar.appendChild(btn("Limpar filtros", { cls: "m-btn--xs", onclick: function () { F.q = F.source = F.owner = F.tag = F.stage = ""; redraw(true); } }));
    return bar;
  }

  /* ---------------- cartão do funil ---------------- */
  function metaLine(it) {
    if (it.next_appt) return (it.next_appt.status === "solicitada" ? "Pedido para " : "Consulta ") + apptText(it.next_appt);
    if (it.missed && (!it.last_appt || it.missed.date > it.last_appt.date)) return "Faltou em " + U.fmtShort(it.missed.date);
    if (it.last_appt) return "Última consulta " + U.fmtShort(it.last_appt.date);
    return "Contato de " + whenText(it.created_at);
  }
  function quickBtns(it, redraw) {
    var out = [];
    out.push(h("button", { type: "button", class: "m-iconbtn", title: "Preparar mensagem", "aria-label": "Preparar mensagem para " + it.name, onclick: function () { messageDialog(it, useFor(it), null, redraw); } }, icon("brand-whatsapp")));
    out.push(h("button", { type: "button", class: "m-iconbtn", title: "Registrar contato", "aria-label": "Registrar contato com " + it.name, onclick: function () { logDialog(it, redraw); } }, icon("edit")));
    return out;
  }
  function boardCard(it, ctx, redraw) {
    var t = ctx.t, x = it.next_task, late = x && x.due < t;
    var move = Med.select([["", "Mover…"]].concat(C.STAGES.filter(function (s) { return s.id !== it.stage; }).map(function (s) { return [s.id, s.label]; })), ""); move.className = "crm-move"; move.setAttribute("aria-label", "Mover " + it.name + " para outra etapa");
    move.addEventListener("change", function () { if (!move.value) return; C.moveStage(it.id, move.value, me().name); Med.toast("Movido para “" + C.stageOf(move.value).label + "”."); redraw(); });
    var chips = [Med.chip(C.sourceLabel(it.source), "mute")].concat(it.tags.slice(0, 2).map(function (g) { return Med.chip(g, "info"); }));
    if (it.tags.length > 2) chips.push(Med.chip("+" + (it.tags.length - 2), "mute"));
    if (it.consent === false) chips.push(Med.chip("Sem autorização de contato", "bad"));
    if (it.next_appt && it.next_appt.status === "solicitada") chips.push(Med.chip("A confirmar", "warn"));
    var el = h("article", { class: "crm-card" + (late ? " is-late" : ""), draggable: "true", "data-id": it.id },
      h("div", { class: "crm-card__top" },
        h("button", { type: "button", class: "crm-card__name", onclick: function () { openFicha(it.id, redraw); } }, it.name),
        it.pinned ? h("span", { class: "crm-pin", title: "Etapa definida manualmente. Abra a ficha para voltar à organização automática.", role: "img", "aria-label": "Etapa definida manualmente" }, icon("lock")) : null),
      h("p", { class: "crm-card__meta" }, metaLine(it)),
      h("div", { class: "crm-card__chips" }, chips),
      x ? h("p", { class: "crm-card__task" + (late ? " is-late" : "") }, icon(late ? "alert-triangle" : "clock"), h("span", null, h("b", null, dueText(x.due, t) + ": "), x.title)) : null,
      h("div", { class: "crm-card__foot" }, h("div", { class: "crm-card__quick" }, quickBtns(it, redraw)), move));
    el.addEventListener("dragstart", function (e) { try { e.dataTransfer.setData("text/plain", it.id); e.dataTransfer.effectAllowed = "move"; } catch (x2) { } el.classList.add("is-drag"); });
    el.addEventListener("dragend", function () { el.classList.remove("is-drag"); });
    return el;
  }

  /* ---------------- funil ---------------- */
  function tabFunil(ctx, redraw) {
    var root = h("div", { class: "m-stack" }), t = ctx.t;
    var items = ctx.items.filter(match), toConfirm = ctx.appts.filter(function (a) { return a.status === "solicitada" && a.date >= t && ctx.map[a.patient_id]; }).length;
    var week = U.addDays(t, -6), fresh = ctx.items.filter(function (i) { return C.dayOf(i.first_seen || i.created_at) >= week; }).length;
    var ret = ctx.items.filter(function (i) { return i.stage === "retorno"; }).length;
    root.appendChild(h("div", { class: "m-kpis m-kpis--sm" },
      Med.kpi("Pedidos a confirmar", String(toConfirm), { icon: "calendar-check", note: toConfirm ? "Pedidos do site aguardando a equipe" : "Nenhum pedido pendente" }),
      Med.kpi("Tarefas de hoje", String(myDue(ctx).length), { icon: "check", note: "Inclui as atrasadas" }),
      Med.kpi("Retornos a agendar", String(ret), { icon: "repeat", note: "Prazo do retorno: " + ctx.cfg.return_days + " dias" }),
      Med.kpi("Novos contatos", String(fresh), { icon: "user-plus", note: "Nos últimos 7 dias" })));
    root.appendChild(filterBar(ctx, redraw));
    var board = h("div", { class: "crm-board", role: "group", "aria-label": "Funil de relacionamento" });
    C.STAGES.forEach(function (st) {
      var list = items.filter(function (i) { return i.stage === st.id; }).sort(byAction(t)), all = list.length, shown = OPEN[st.id] ? list : list.slice(0, LIMIT);
      var body = h("div", { class: "crm-col__body" }, shown.map(function (it) { return boardCard(it, ctx, redraw); }));
      if (!all) body.appendChild(h("p", { class: "crm-col__empty" }, F.q || F.source || F.owner || F.tag ? "Nenhum contato com esses filtros." : "Nenhum contato nesta etapa."));
      if (all > LIMIT) body.appendChild(btn(OPEN[st.id] ? "Mostrar menos" : "Mostrar todos (" + all + ")", { cls: "m-btn--xs crm-more", onclick: function () { OPEN[st.id] = !OPEN[st.id]; redraw(); } }));
      var col = h("section", { class: "crm-col crm-col--" + st.id, "aria-labelledby": "crm-h-" + st.id, "data-stage": st.id },
        h("header", { class: "crm-col__head" }, h("h3", { id: "crm-h-" + st.id }, st.label), h("span", { class: "crm-col__n", "aria-label": Med.plural(all, "contato", "contatos") }, String(all))),
        h("p", { class: "crm-col__hint" }, st.hint), body);
      col.addEventListener("dragover", function (e) { e.preventDefault(); col.classList.add("is-over"); try { e.dataTransfer.dropEffect = "move"; } catch (x) { } });
      col.addEventListener("dragleave", function (e) { if (!col.contains(e.relatedTarget)) col.classList.remove("is-over"); });
      col.addEventListener("drop", function (e) {
        e.preventDefault(); col.classList.remove("is-over");
        var id = ""; try { id = e.dataTransfer.getData("text/plain"); } catch (x) { }
        var it = ctx.map[id]; if (!it || it.stage === st.id) return;
        C.moveStage(id, st.id, me().name); Med.toast(C.first(it.name) + " foi para “" + st.label + "”."); redraw();
      });
      board.appendChild(col);
    });
    root.appendChild(board);
    root.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), "As etapas se organizam sozinhas pelas consultas e pelo prazo do retorno. Arraste um cartão (ou use “Mover”) para definir a etapa à mão; o cadeado indica que ela ficou fixa. O ajuste dos prazos está em Equipe e ajustes."));
    return root;
  }

  /* ---------------- contatos ---------------- */
  function tabContatos(ctx, redraw) {
    var root = h("div", { class: "m-stack" }), t = ctx.t, rows = ctx.items.filter(match);
    var sortSel = Med.select([["acao", "Quem precisa de ação primeiro"], ["recente", "Contato mais recente"], ["nome", "Nome (A a Z)"]], F.sort); sortSel.setAttribute("aria-label", "Ordenar por"); sortSel.className = "crm-sort";
    sortSel.addEventListener("change", function () { F.sort = sortSel.value; redraw(); });
    var bar = filterBar(ctx, redraw, { stage: true }); bar.appendChild(sortSel); root.appendChild(bar);
    rows.sort(F.sort === "nome" ? function (a, b) { return a.name.localeCompare(b.name); } : (F.sort === "recente" ? function (a, b) { return activity(b).localeCompare(activity(a)); } : byAction(t)));
    if (!rows.length) { root.appendChild(Med.card(null, Med.empty(F.q || F.source || F.owner || F.tag || F.stage ? "Nenhum contato encontrado com esses filtros." : "Nenhum contato ainda.", "users"))); return root; }
    root.appendChild(Med.card(null, Med.table([
      { label: "Nome", cell: function (it) { return h("button", { type: "button", class: "crm-link", onclick: function () { openFicha(it.id, redraw); } }, h("b", null, it.name), h("small", null, (it.kind === "contato" ? "Contato · " : "Paciente · ") + (it.phone ? U.fmtPhone(it.phone) : "sem telefone"))); } },
      { label: "Etapa", cell: function (it) { return h("span", null, Med.chip(C.stageOf(it.stage).label, C.stageOf(it.stage).tone), it.pinned ? h("span", { class: "crm-pin crm-pin--inline", title: "Etapa definida manualmente" }, icon("lock")) : null); } },
      { label: "Origem", cell: function (it) { return C.sourceLabel(it.source); } },
      { label: "Responsável", cell: function (it) { return it.owner ? userName(it.owner) : "—"; } },
      { label: "Próxima ação", cell: function (it) { var x = it.next_task; return x ? h("span", { class: x.due < t ? "crm-late" : "" }, h("b", null, dueText(x.due, t)), h("small", { class: "crm-sub" }, x.title)) : (it.next_appt ? h("span", null, apptText(it.next_appt), h("small", { class: "crm-sub" }, "Consulta")) : "—"); } },
      { label: "Último contato", cell: function (it) { var l = it.last_contact; return l ? h("span", null, whenText(l.at), h("small", { class: "crm-sub" }, channelOf(l.kind)[1])) : "—"; } },
      { label: "Ações", cell: function (it) { return h("div", { class: "m-actions crm-quick" }, quickBtns(it, redraw)); } }
    ], rows, { label: "Contatos" }), { sub: Med.plural(rows.length, "contato", "contatos") }));
    return root;
  }

  /* ---------------- tarefas ---------------- */
  function taskRow(x, ctx, redraw, o) {
    o = o || {}; var it = ctx.map[x.ref], done = x.status === "feita", late = !done && x.due < ctx.t;
    var check = h("button", { type: "button", class: "crm-check" + (done ? " is-on" : ""), "aria-pressed": String(done), "aria-label": (done ? "Reabrir a tarefa: " : "Concluir a tarefa: ") + x.title, onclick: function () {
      if (done) C.reopenTask(x.id); else { C.doneTask(x.id, me().name); Med.toast("Tarefa concluída."); }
      redraw();
    } }, icon("check"));
    var who = it ? (o.noPerson ? null : h("a", { href: "#/crm/contato/" + it.id, class: "crm-person", onclick: function (e) { e.preventDefault(); openFicha(it.id, redraw); } }, it.name)) : null;
    var meta = [who, h("span", null, done ? "Concluída em " + whenText(x.done_at) : dueText(x.due, ctx.t)), x.owner ? h("span", null, userName(x.owner)) : null].filter(Boolean);
    var act = h("div", { class: "crm-task__act" });
    if (!done && it) {
      if (x.kind === "ligar" && it.phone) act.appendChild(h("a", { class: "m-btn m-btn--xs", href: "tel:+55" + U.normPhone(it.phone), "aria-label": "Ligar para " + it.name }, icon("phone"), h("span", null, "Ligar")));
      else if (x.kind !== "outro") act.appendChild(btn("Mensagem", { cls: "m-btn--xs", icon: "brand-whatsapp", onclick: function () { messageDialog(it, useFor(it, x.kind === "retorno" ? "retorno" : (x.kind === "exames" ? "exames" : "")), x, redraw); } }));
      var sn = Med.select([["", "Adiar"], [1, "1 dia"], [3, "3 dias"], [7, "1 semana"]], ""); sn.className = "crm-snooze"; sn.setAttribute("aria-label", "Adiar a tarefa: " + x.title);
      sn.addEventListener("change", function () { if (sn.value) { C.snoozeTask(x.id, +sn.value); Med.toast("Tarefa adiada."); redraw(); } });
      act.appendChild(sn);
    }
    act.appendChild(h("button", { type: "button", class: "m-iconbtn", title: "Excluir tarefa", "aria-label": "Excluir a tarefa: " + x.title, onclick: function () { Med.confirm("Excluir esta tarefa?", x.title, function () { C.delTask(x.id); redraw(); }, "Excluir", true); } }, icon("trash")));
    return h("li", { class: "crm-task" + (late ? " is-late" : "") + (done ? " is-done" : "") }, check, h("div", { class: "crm-task__body" }, h("b", null, x.title), h("small", null, meta.reduce(function (acc, n, i) { if (i) acc.push(" · "); acc.push(n); return acc; }, []))), act);
  }
  function tabTarefas(ctx, redraw) {
    var root = h("div", { class: "m-stack" }), t = ctx.t, mine = F.mine === "mine";
    var open = ctx.tasks.filter(function (x) { return x.status === "aberta" && (!mine || x.owner === me().id || !x.owner); }).sort(function (a, b) { return a.due.localeCompare(b.due); });
    var doneL = ctx.tasks.filter(function (x) { return x.status === "feita"; }).sort(function (a, b) { return (b.done_at || "").localeCompare(a.done_at || ""); }).slice(0, 8);
    var bar = h("div", { class: "m-filters" }, Med.seg([["all", "Todas as tarefas"], ["mine", "Minhas e sem responsável"]], F.mine, function (v) { F.mine = v; redraw(); }));
    root.appendChild(bar);
    /* sugestões do sistema */
    var sugAll = ctx.suggestions.filter(function (s) { return ctx.map[s.ref]; }), sug = sugOpen ? sugAll : sugAll.slice(0, 3);
    if (sug.length) {
      root.appendChild(Med.card("Sugestões do sistema", h("div", null, h("ul", { class: "crm-list" }, sug.map(function (s) {
        var it = ctx.map[s.ref];
        return h("li", { class: "crm-sug" }, icon("info"), h("div", { class: "crm-task__body" }, h("b", null, s.title), h("small", null, s.sub + " · " + s.why)),
          h("div", { class: "crm-task__act" },
            s.kind === "confirmar" ? h("a", { class: "m-btn m-btn--primary m-btn--xs", href: "#/agenda/" + s.appt.date }, icon("calendar-event"), h("span", null, "Abrir na Agenda")) : btn("Preparar mensagem", { cls: "m-btn--xs m-btn--primary", icon: "brand-whatsapp", onclick: function () { messageDialog(it, s.kind === "pedido" ? "novo" : useFor(it, s.kind), null, redraw); } }),
            btn("Criar tarefa", { cls: "m-btn--xs", onclick: function () { C.addTask({ ref: it.id, title: s.title, kind: s.kind === "confirmar" ? "outro" : "whatsapp", due: t, owner: me().id }, me().name); redraw(); } }),
            btn("Dispensar", { cls: "m-btn--xs", title: "Não sugerir de novo por 7 dias", onclick: function () { C.snoozeSuggestion(s.key, 7); redraw(); } })));
      })), sugAll.length > 3 ? h("div", { class: "m-btnrow" }, btn(sugOpen ? "Mostrar menos" : "Ver todas as sugestões (" + sugAll.length + ")", { cls: "m-btn--xs", onclick: function () { sugOpen = !sugOpen; redraw(); } })) : null), { sub: "Calculadas a partir das consultas. Somem sozinhas quando a situação muda.", cls: "crm-sugcard" }));
    }
    var groups = [["Atrasadas", function (x) { return x.due < t; }, "bad"], ["Hoje", function (x) { return x.due === t; }, "live"], ["Próximos 7 dias", function (x) { return x.due > t && x.due <= U.addDays(t, 7); }, "info"], ["Mais adiante", function (x) { return x.due > U.addDays(t, 7); }, "mute"]];
    var any = false;
    groups.forEach(function (g) {
      var list = open.filter(g[1]); if (!list.length) return; any = true;
      root.appendChild(Med.card(g[0], h("ul", { class: "crm-list" }, list.map(function (x) { return taskRow(x, ctx, redraw); })), { sub: Med.plural(list.length, "tarefa", "tarefas"), cls: g[0] === "Atrasadas" ? "crm-late-card" : "" }));
    });
    if (!any) root.appendChild(Med.card(null, Med.empty(mine ? "Nenhuma tarefa aberta para você." : "Nenhuma tarefa aberta. Crie uma para não esquecer o próximo passo.", "check")));
    if (doneL.length) root.appendChild(Med.card("Concluídas recentemente", h("ul", { class: "crm-list" }, doneL.map(function (x) { return taskRow(x, ctx, redraw); }))));
    return root;
  }

  /* ---------------- indicadores ---------------- */
  var PERIOD = 30;
  function tabIndicadores(ctx, redraw) {
    var root = h("div", { class: "m-stack" }), t = ctx.t, from = U.addDays(t, -PERIOD + 1), C0 = Med.charts.C;
    root.appendChild(h("div", { class: "m-filters" }, Med.seg([[7, "7 dias"], [30, "30 dias"], [90, "90 dias"]], PERIOD, function (v) { PERIOD = +v; redraw(); }), h("span", { class: "m-note m-note--flat" }, "Período: " + U.fmtShort(from) + " a " + U.fmtShort(t))));
    var novos = ctx.items.filter(function (i) { return C.dayOf(i.first_seen || i.created_at) >= from; });
    var reqDay = function (a) { var c = a.created_at ? C.dayOf(a.created_at) : a.date; return c < a.date ? c : a.date; }; /* consultas antigas, lançadas depois, contam na data da consulta */
    var reqs = ctx.appts.filter(function (a) { return reqDay(a) >= from && reqDay(a) <= t && ctx.map[a.patient_id]; });
    var conf = reqs.filter(function (a) { return a.status !== "solicitada" && a.status !== "cancelada"; }).length;
    var comp = ctx.appts.filter(function (a) { return a.date >= from && a.date < t && (a.status === "realizada" || a.status === "faltou") && ctx.map[a.patient_id]; });
    var okc = comp.filter(function (a) { return a.status === "realizada"; }).length;
    var late = ctx.tasks.filter(function (x) { return x.status === "aberta" && x.due < t; }).length;
    var pct = function (a, b) { return b ? Math.round(a / b * 100) + "%" : "—"; };
    root.appendChild(h("div", { class: "m-kpis" },
      Med.kpi("Novos contatos", String(novos.length), { icon: "user-plus", note: "Pacientes e contatos que chegaram no período" }),
      Med.kpi("Pedidos confirmados", pct(conf, reqs.length), { icon: "calendar-check", note: reqs.length ? conf + " de " + reqs.length + " consultas pedidas ou marcadas" : "Sem pedidos no período" }),
      Med.kpi("Comparecimento", pct(okc, comp.length), { icon: "check", note: comp.length ? okc + " de " + comp.length + " consultas do período" : "Sem consultas encerradas no período" }),
      Med.kpi("Retornos a agendar", String(ctx.items.filter(function (i) { return i.stage === "retorno"; }).length), { icon: "repeat", note: "Agora, em todo o funil" }),
      Med.kpi("Sem retorno", String(ctx.items.filter(function (i) { return i.stage === "inativo"; }).length), { icon: "hourglass", note: "Mais de " + ctx.cfg.inactive_days + " dias sem consulta" }),
      Med.kpi("Tarefas atrasadas", String(late), { icon: "alert-triangle", note: late ? "Peça uma olhada na aba Tarefas" : "Tudo em dia" })));
    var stages = C.STAGES.map(function (s) { return { label: s.label, value: ctx.items.filter(function (i) { return i.stage === s.id; }).length }; });
    root.appendChild(Med.charts.card("Contatos por etapa", "Situação de hoje", Med.charts.hbars({ data: stages, name: "Contatos", fmt: String, color: C0.teal }), { cols: [{ label: "Etapa", cell: function (r) { return r.label; } }, { label: "Contatos", num: true, cell: function (r) { return String(r.value); } }], rows: stages }));
    var src = C.SOURCES.map(function (s) { return { label: s[1], value: ctx.items.filter(function (i) { return i.source === s[0]; }).length }; }).filter(function (x) { return x.value > 0; }).sort(function (a, b) { return b.value - a.value; });
    if (src.length) root.appendChild(Med.charts.card("De onde vêm os contatos", "Todos os contatos e pacientes, por origem", Med.charts.hbars({ data: src, name: "Contatos", fmt: String, color: C0.terra }), { cols: [{ label: "Origem", cell: function (r) { return r.label; } }, { label: "Contatos", num: true, cell: function (r) { return String(r.value); } }], rows: src }));
    var weeks = [], ws = function (d) { return U.addDays(d, -((U.weekday(d) + 6) % 7)); }, cur = ws(t), i;
    for (i = 7; i >= 0; i--) { var a0 = U.addDays(cur, -7 * i), a1 = U.addDays(a0, 6); weeks.push({ a0: a0, a1: a1, n: ctx.items.filter(function (it) { var d = C.dayOf(it.first_seen || it.created_at); return d >= a0 && d <= a1; }).length }); }
    var data = weeks.map(function (w) { return { label: U.fmtShort(w.a0).slice(0, 5), tipHead: "Semana de " + U.fmtShort(w.a0).slice(0, 5) + " a " + U.fmtShort(w.a1).slice(0, 5), v: [w.n] }; });
    root.appendChild(Med.charts.card("Novos contatos por semana", "Últimas 8 semanas", Med.charts.columns({ data: data, series: [{ name: "Novos contatos", color: C0.lilac }], height: 200, values: true, fmt: String }), { cols: [{ label: "Semana", cell: function (r) { return r.tipHead; } }, { label: "Novos contatos", num: true, cell: function (r) { return String(r.v[0]); } }], rows: data }));
    root.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), "Os números usam os dados fictícios da demonstração. Os indicadores contam pessoas e consultas, nunca informações de saúde."));
    return root;
  }

  /* ---------------- dashboard ---------------- */
  function weekStart(d) { return U.addDays(d, -((U.weekday(d) + 6) % 7)); }
  function tabDashboard(ctx, redraw) {
    var root = h("div", { class: "m-stack" }), t = ctx.t, C0 = Med.charts.C, isTeam = team();
    var count = function (st) { return ctx.items.filter(function (i) { return i.stage === st; }).length; };
    var toConfirm = ctx.appts.filter(function (a) { return a.status === "solicitada" && a.date >= t && ctx.map[a.patient_id]; }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    var due = myDue(ctx).slice().sort(function (a, b) { return a.due.localeCompare(b.due); }), late = due.filter(function (x) { return x.due < t; }).length;
    var week = U.addDays(t, -6), fresh = ctx.items.filter(function (i) { return C.dayOf(i.first_seen || i.created_at) >= week; }).length;
    root.appendChild(h("p", { class: "m-note crm-note-link" }, icon("info"), h("span", null, "Demonstração com dados fictícios, guardados só neste navegador. ", h("a", { href: "#/crm/teste" }, "Entradas de teste e roteiro"), ".")));
    var kp = [
      Med.kpi("Pedidos a confirmar", String(toConfirm.length), { icon: "calendar-check", note: toConfirm.length ? "Pedidos do site aguardando a equipe" : "Nenhum pedido pendente" }),
      Med.kpi("Tarefas de hoje", String(due.length), { icon: "check", note: late ? Med.plural(late, "atrasada", "atrasadas") : "Nenhuma atrasada", cls: late ? "is-neg" : "" })
    ];
    if (isTeam) kp.push(Med.kpi("Novos contatos", String(fresh), { icon: "user-plus", note: "Nos últimos 7 dias" }));
    kp.push(Med.kpi("Consultas marcadas", String(count("marcada")), { icon: "calendar-event", note: "Pessoas com consulta à frente" }),
      Med.kpi("Retornos a agendar", String(count("retorno")), { icon: "repeat", note: "Prazo do retorno: " + ctx.cfg.return_days + " dias" }),
      Med.kpi("Sem retorno", String(count("inativo")), { icon: "hourglass", note: "Mais de " + ctx.cfg.inactive_days + " dias sem consulta" }));
    root.appendChild(h("div", { class: "m-kpis" + (kp.length === 6 ? " crm-kpis--3" : "") }, kp));

    /* funil por etapa e novos contatos por semana */
    var total = ctx.items.length || 1;
    var stages = C.STAGES.map(function (s) { var n = count(s.id); return { label: s.label, value: n, note: Math.round(n / total * 100) + "% do total" }; });
    var grid = isTeam ? h("div", { class: "m-grid2" }) : h("div", { class: "m-stack" });
    grid.appendChild(Med.charts.card("Funil por etapa", Med.plural(ctx.items.length, "pessoa", "pessoas") + " hoje, da primeira conversa ao retorno", h("div", { class: "m-stack m-stack--tight" }, Med.charts.hbars({ data: stages, name: "Pessoas", fmt: String, color: C0.teal }), h("div", { class: "m-btnrow" }, h("a", { class: "m-btn m-btn--xs", href: "#/crm/funil" }, icon("funnel"), h("span", null, "Abrir o funil")))), { cols: [{ label: "Etapa", cell: function (r) { return r.label; } }, { label: "Pessoas", num: true, cell: function (r) { return String(r.value); } }, { label: "Do total", num: true, cell: function (r) { return r.note; } }], rows: stages }));
    var weeks = [], cur = weekStart(t), i;
    for (i = 7; i >= 0; i--) { var a0 = U.addDays(cur, -7 * i), a1 = U.addDays(a0, 6); weeks.push({ a0: a0, a1: a1, n: ctx.items.filter(function (it) { var d = C.dayOf(it.first_seen || it.created_at); return d >= a0 && d <= a1; }).length }); }
    var wdata = weeks.map(function (w) { return { label: U.fmtShort(w.a0).slice(0, 5), tipHead: "Semana de " + U.fmtShort(w.a0).slice(0, 5) + " a " + U.fmtShort(w.a1).slice(0, 5), v: [w.n] }; });
    if (isTeam) grid.appendChild(Med.charts.card("Novos contatos por semana", "Últimas 8 semanas", Med.charts.columns({ data: wdata, series: [{ name: "Novos contatos", color: C0.lilac }], height: 220, values: true, fmt: String }), { cols: [{ label: "Semana", cell: function (r) { return r.tipHead; } }, { label: "Novos contatos", num: true, cell: function (r) { return String(r.v[0]); } }], rows: wdata }));
    root.appendChild(grid);

    /* próximas ações e pedidos a confirmar */
    var grid2 = h("div", { class: "m-grid2" });
    var tasksBody = due.length ? h("ul", { class: "crm-list" }, due.slice(0, 5).map(function (x) {
      var it = ctx.map[x.ref], isLate = x.due < t;
      var check = h("button", { type: "button", class: "crm-check", "aria-pressed": "false", "aria-label": "Concluir a tarefa: " + x.title, onclick: function () { C.doneTask(x.id, me().name); Med.toast("Tarefa concluída."); redraw(); } }, icon("check"));
      return h("li", { class: "crm-task" + (isLate ? " is-late" : "") }, check, h("div", { class: "crm-task__body" }, h("b", null, x.title), h("small", null, (it ? it.name + " · " : "") + dueText(x.due, t))),
        h("div", { class: "crm-task__act" }, it ? h("a", { class: "m-btn m-btn--xs", href: "#/crm/contato/" + it.id, onclick: function (e) { e.preventDefault(); openFicha(it.id, redraw); }, "aria-label": "Abrir a ficha de " + it.name }, icon("user"), h("span", null, "Ficha")) : null));
    })) : Med.empty("Nenhuma tarefa para hoje.", "check");
    var sugN = ctx.suggestions.filter(function (s) { return ctx.map[s.ref]; }).length;
    grid2.appendChild(Med.card("Próximas ações", h("div", { class: "m-stack m-stack--tight" }, tasksBody,
      due.length > 5 ? h("p", { class: "crm-glance__more" }, "Mostrando 5 de " + due.length + ".") : null,
      h("div", { class: "m-btnrow" }, h("a", { class: "m-btn m-btn--xs", href: "#/crm/tarefas" }, icon("check"), h("span", null, sugN ? "Ver tarefas e " + Med.plural(sugN, "sugestão", "sugestões") : "Ver tarefas")))),
      { sub: "Tarefas de hoje e atrasadas" + (isTeam ? ", de quem está com você" : ""), cls: late ? "crm-late-card" : "" }));
    var reqBody = toConfirm.length ? h("ul", { class: "crm-list" }, toConfirm.slice(0, 5).map(function (a) {
      var it = ctx.map[a.patient_id];
      return h("li", { class: "crm-task" }, h("div", { class: "crm-task__body" }, h("b", null, it.name), h("small", null, "Pedido para " + apptText(a))),
        h("div", { class: "crm-task__act" }, h("a", { class: "m-btn m-btn--xs m-btn--primary", href: "#/agenda/" + a.date }, icon("calendar-event"), h("span", null, "Abrir na Agenda"))));
    })) : Med.empty("Nenhum pedido aguardando a equipe.", "calendar-check");
    grid2.appendChild(Med.card("Pedidos a confirmar", h("div", { class: "m-stack m-stack--tight" }, reqBody, toConfirm.length > 5 ? h("p", { class: "crm-glance__more" }, "Mostrando 5 de " + toConfirm.length + ". Os demais estão na Agenda.") : null), { sub: "Pedidos de consulta feitos pelo site" }));
    root.appendChild(grid2);

    /* origem dos contatos */
    var src = C.SOURCES.map(function (s) { return { label: s[1], value: ctx.items.filter(function (i) { return i.source === s[0]; }).length }; }).filter(function (x) { return x.value > 0; }).sort(function (a, b) { return b.value - a.value; });
    if (src.length) root.appendChild(Med.charts.card("De onde vêm os contatos", "Todos os contatos e pacientes, por origem", Med.charts.hbars({ data: src, name: "Pessoas", fmt: String, color: C0.terra }), { cols: [{ label: "Origem", cell: function (r) { return r.label; } }, { label: "Pessoas", num: true, cell: function (r) { return String(r.value); } }], rows: src }));
    root.appendChild(h("p", { class: "m-note m-note--flat" }, icon("info"), "O dashboard conta pessoas e consultas, nunca informações de saúde. Para comparar períodos, use a aba Indicadores."));
    return root;
  }

  /* ---------------- informações de teste ---------------- */
  function tabTeste(ctx, redraw) {
    var root = h("div", { class: "m-stack" }), prof = Med.profile(), mine = Med.user || {};
    root.appendChild(Med.card("Como testar o CRM", h("div", { class: "m-stack m-stack--tight" },
      h("p", null, "O CRM funciona só na demonstração. Nomes, telefones e e-mails são fictícios e ficam apenas neste navegador. Nada é enviado a ninguém: o botão de mensagem abre o WhatsApp ou o e-mail para a equipe revisar e enviar."),
      h("p", { class: "m-note m-note--flat" }, icon("info"), "Você entrou como " + (mine.name || "") + ". Para ver o CRM com outro perfil, saia da Área médica e entre de novo.")), { sub: "Somente na demonstração" }));
    var rows = [
      { id: "titular", who: "Médica titular", how: ["“Dra. Aline Souza” ou CRM ", h("code", null, "24197 BA")], sees: "Tudo: funil, contatos, tarefas, indicadores e modelos de mensagem. Define os prazos do funil em Equipe e ajustes." },
      { id: "parceiro", who: "Médico parceiro", how: ["CRM ", h("code", null, "11111 BA"), " (Dr. Tiago Barreto)"], sees: "Só os próprios pacientes. Não vê contatos da equipe, não cria “Novo contato” e não edita modelos." },
      { id: "secretaria", who: "Secretária", how: ["Aba “Equipe e secretaria”, nome ", h("code", null, "Mariana Lopes")], sees: "Funil, contatos, tarefas e mensagens. Nunca vê o conteúdo clínico do prontuário." }
    ];
    root.appendChild(Med.card("Entradas de teste", h("div", { class: "m-stack m-stack--tight" },
      Med.table([
        { label: "Perfil", cell: function (r) { return h("span", null, h("b", null, r.who), r.id === prof ? [" ", Med.chip("Você está aqui", "ok")] : null); } },
        { label: "Como entrar", cell: function (r) { return h("span", null, r.how); } },
        { label: "O que aparece no CRM", cell: function (r) { return h("span", null, r.sees); } }
      ], rows, { label: "Entradas de teste por perfil", cls: "crm-logins" }),
      h("p", null, "Senha de todos os perfis da equipe: ", h("code", null, "demo2026"), ". Na Área do paciente, o código de acesso é ", h("code", null, "123456"), "."),
      h("div", { class: "m-btnrow" }, h("a", { class: "m-btn m-btn--xs", href: "paciente.html", target: "_blank", rel: "noopener" }, icon("external"), h("span", null, "Abrir a Área do paciente")))), { sub: "Logins fictícios para a demonstração" }));
    var steps = [
      ["Dashboard", "Confira os números do dia, o funil por etapa e as próximas ações.", "#/crm", "Abrir o dashboard"],
      ["Funil", "Arraste um cartão para outra etapa. O cadeado mostra que a etapa ficou fixa; na ficha, “Voltar à organização automática” desfaz.", "#/crm/funil", "Abrir o funil"],
      ["Ficha da pessoa", "Clique no nome de alguém: histórico, dados de contato, origem, etiquetas e observação interna. O conteúdo clínico não aparece aqui.", "#/crm/contatos", "Abrir contatos"],
      ["Mensagem", "Use o botão do WhatsApp num cartão. O texto vem do modelo, já com o nome. Quem não autorizou o contato fica bloqueado até a autorização ser marcada.", "#/crm/funil", "Abrir o funil"],
      ["Tarefas", "Conclua, adie ou crie uma tarefa. Veja as sugestões do sistema, como confirmar um pedido ou convidar para o retorno.", "#/crm/tarefas", "Abrir tarefas"],
      ["Pedido pelo site", "Abra o agendamento, faça um pedido neste mesmo navegador e volte. A pessoa aparece em “Novo contato”, com a marca “A confirmar”.", "agendar.html", "Abrir o agendamento", true],
      ["De contato a paciente", "Crie um “Novo contato”, use “Cadastrar como paciente” e depois “Agendar consulta”: a Agenda abre já com a pessoa escolhida.", "#/crm/funil", "Abrir o funil"],
      ["Indicadores", "Mude o período (7, 30 ou 90 dias) e alterne entre gráfico e tabela.", "#/crm/indicadores", "Abrir indicadores"]
    ];
    if (Med.profile() === "titular") steps.push(["Prazos do funil", "Em Equipe e ajustes, aba CRM, mude os dias para “Retorno a agendar” e “Sem retorno” e veja o funil se reorganizar.", "#/equipe/crm", "Abrir ajustes"]);
    if (team()) steps.push(["Modelos de mensagem", "Edite um texto e veja como ele fica com o nome e a data de uma pessoa de exemplo.", "#/crm/modelos", "Abrir modelos"]);
    steps.push(["Outro perfil", "Saia e entre como o Dr. Tiago (parceiro) para ver só os pacientes dele, e como a Mariana (secretária) para comparar.", "", ""]);
    root.appendChild(Med.card("Roteiro rápido", h("ol", { class: "crm-steps" }, steps.map(function (st) {
      return h("li", null, h("div", null, h("b", null, st[0]), h("span", null, st[1])),
        st[2] ? h("a", { class: "m-btn m-btn--xs", href: st[2], target: st[4] ? "_blank" : null, rel: st[4] ? "noopener" : null }, h("span", null, st[3])) : null);
    })), { sub: "Do primeiro contato ao retorno" }));
    root.appendChild(Med.card("Dados de teste", h("div", { class: "m-stack m-stack--tight" },
      h("p", null, "Contatos, tarefas, registros e modelos do CRM voltam ao estado inicial. Pacientes e consultas da demonstração não mudam."),
      h("div", { class: "m-btnrow" }, btn("Restaurar os dados de teste do CRM", { icon: "repeat", onclick: function () {
        Med.confirm("Restaurar os dados de teste do CRM?", "Contatos, tarefas, registros e modelos criados por você serão apagados e o CRM volta ao estado inicial.", function () { C.reset(); Med.toast("CRM restaurado."); redraw(); }, "Restaurar", true);
      } })))));
    return root;
  }

  /* ---------------- modelos de mensagem ---------------- */
  function tabModelos() {
    var root = h("div", { class: "m-stack" });
    root.appendChild(Med.card("Como usar", h("div", { class: "m-stack m-stack--tight" },
      h("p", null, "Estes textos são o ponto de partida das mensagens. Ao preparar uma mensagem, a equipe revisa e ajusta antes de abrir o WhatsApp. O sistema preenche sozinho: ", h("code", null, "{nome}"), ", ", h("code", null, "{data}"), " e ", h("code", null, "{hora}"), "."),
      h("p", { class: "m-note m-note--flat" }, icon("info"), "Use as mensagens para tratar de consulta, retorno e exames, com quem autorizou o contato. Evite promoções, preços e promessas de resultado, e nunca escreva informação clínica."))));
    C.templates().forEach(function (tp) {
      var ta = Med.textarea({ rows: 4, value: tp.text, maxlength: 900 }); ta.setAttribute("aria-label", "Texto do modelo: " + tp.name);
      var prev = h("p", { class: "crm-prev" });
      function upd() { prev.textContent = C.fill(ta.value, { name: "Vanessa Souza", next_appt: { date: U.addDays(U.todayISO(), 2), time: "10:30" } }); }
      ta.addEventListener("input", upd); upd();
      root.appendChild(Med.card(tp.name, h("div", { class: "m-stack m-stack--tight" }, ta, h("div", { class: "crm-prev__wrap" }, h("small", null, "Como fica (exemplo)"), prev),
        h("div", { class: "m-btnrow" },
          btn("Salvar", { cls: "m-btn--primary m-btn--xs", onclick: function () { try { C.saveTemplate(tp.id, ta.value); Med.toast("Modelo salvo."); } catch (e) { Med.err(e); } } }),
          btn("Restaurar o original", { cls: "m-btn--xs", onclick: function () { C.resetTemplate(tp.id); ta.value = C.templates().filter(function (x) { return x.id === tp.id; })[0].text; upd(); Med.toast("Modelo restaurado."); } })))));
    });
    return root;
  }

  /* ---------------- janelas ---------------- */
  function logDialog(it, done) {
    Med.dialog("Registrar contato com " + C.first(it.name), function (b, close) {
      var ch = Med.select(C.CHANNELS.filter(function (c) { return c[0] !== "sistema"; }).map(function (c) { return [c[0], c[1]]; }), "whatsapp"), dir = Med.select([["saida", "Nós procuramos a pessoa"], ["entrada", "A pessoa nos procurou"]], "saida");
      var tx = Med.textarea({ rows: 4, maxlength: 500, placeholder: "Resumo do contato, sem informações clínicas" });
      var nxt = h("input", { type: "checkbox" }), nt = Med.input({ value: "", placeholder: "Ex.: Ligar de novo", maxlength: 120 }), nd = Med.input({ type: "date", value: U.addDays(U.todayISO(), 3) });
      var nrow = h("div", { class: "m-form2 crm-next", hidden: true }, Med.field("Próxima ação", nt), Med.field("Quando", nd)); nxt.addEventListener("change", function () { nrow.hidden = !nxt.checked; });
      ch.addEventListener("change", function () { dirF.hidden = ch.value === "nota"; });
      var dirF = Med.field("Quem começou", dir);
      b.appendChild(h("div", { class: "m-stack" }, h("div", { class: "m-form2" }, Med.field("Como foi o contato", ch), dirF), Med.field("O que ficou combinado", tx, "Não registre sintomas, diagnósticos ou resultados de exames.", "m-span2"), h("label", { class: "m-check" }, nxt, h("span", null, "Marcar a próxima ação")), nrow));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Registrar", { cls: "m-btn--primary", onclick: function () {
        if (tx.value.trim().length < 3) { Med.toast("Escreva um resumo do contato.", "err"); return; }
        try {
          C.addLog(it.id, { kind: ch.value, dir: ch.value === "nota" ? "" : dir.value, text: tx.value.trim() }, me().name);
          if (nxt.checked) C.addTask({ ref: it.id, title: nt.value.trim() || "Retomar o contato", kind: ch.value === "ligacao" ? "ligar" : "whatsapp", due: nd.value, owner: me().id }, me().name);
        } catch (e) { Med.err(e); return; }
        close(); Med.toast("Contato registrado."); if (done) done();
      } })));
    });
  }

  function taskDialog(it, ctx, done) {
    Med.dialog(it ? "Nova tarefa para " + C.first(it.name) : "Nova tarefa", function (b, close) {
      var title = Med.input({ maxlength: 140, placeholder: "Ex.: Ligar para confirmar o horário" }), kind = Med.select(C.TASK_KINDS, "whatsapp"), due = Med.input({ type: "date", value: U.todayISO() });
      var who = it ? null : Med.select([["", "Sem pessoa (tarefa geral)"]].concat(ctx.items.slice().sort(function (a, c2) { return a.name.localeCompare(c2.name); }).map(function (i) { return [i.id, i.name]; })), "");
      var own = Med.select(ownerOptions(), team() ? me().id : me().id); if (!team()) own.disabled = true;
      function quick(label, n) { return btn(label, { cls: "m-btn--xs", onclick: function () { due.value = U.addDays(U.todayISO(), n); } }); }
      b.appendChild(h("div", { class: "m-stack" }, h("div", { class: "m-form2" },
        Med.field("O que fazer", title, null, "m-span2"), who ? Med.field("Pessoa", who, null, "m-span2") : null, Med.field("Tipo", kind), Med.field("Responsável", own), Med.field("Quando", due, null, "m-span2")),
        h("div", { class: "m-btnrow" }, quick("Hoje", 0), quick("Amanhã", 1), quick("Em 3 dias", 3), quick("Em 1 semana", 7), quick("Em 1 mês", 30))));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Criar tarefa", { cls: "m-btn--primary", onclick: function () {
        try { C.addTask({ ref: it ? it.id : (who ? who.value : ""), title: title.value, kind: kind.value, due: due.value, owner: own.value }, me().name); } catch (e) { Med.err(e); return; }
        close(); Med.toast("Tarefa criada."); if (done) done();
      } })));
    });
  }

  function leadDialog(done) {
    Med.dialog("Novo contato", function (b, close) {
      var name = Med.input({ maxlength: 120, placeholder: "Nome e sobrenome" }), wa = Med.input({ placeholder: "(71) 90000-0000", inputmode: "tel" }), em = Med.input({ type: "email", placeholder: "nome@email.com" });
      var src = Med.select(C.SOURCES.filter(function (s) { return s[0] !== "site" && s[0] !== "quiz"; }), "whatsapp"), own = Med.select(ownerOptions(), me().id);
      var note = Med.textarea({ rows: 3, maxlength: 300, placeholder: "O que a pessoa pediu, sem informações clínicas" });
      var ok = h("input", { type: "checkbox", checked: true });
      b.appendChild(h("div", { class: "m-stack" }, h("div", { class: "m-form2" }, Med.field("Nome", name, null, "m-span2"), Med.field("WhatsApp", wa), Med.field("E-mail", em), Med.field("Como chegou", src), Med.field("Responsável", own), Med.field("Observação", note, "Não registre sintomas ou diagnósticos.", "m-span2")),
        h("label", { class: "m-check" }, ok, h("span", null, "A pessoa autorizou receber mensagens da equipe"))));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Salvar contato", { cls: "m-btn--primary", onclick: function () {
        if (em.value && !U.validEmail(em.value)) { Med.toast("O e-mail não parece válido.", "err"); return; }
        var l; try { l = C.addLead({ name: name.value, phone: wa.value, email: em.value, source: src.value, owner: own.value, note: note.value, consent: ok.checked }, me().name); } catch (e) { Med.err(e); return; }
        close(); Med.toast("Contato salvo no funil."); if (done) done(); openFicha(l.id, done);
      } })));
    });
  }

  function convertDialog(it, done) {
    Med.dialog("Cadastrar como paciente", function (b, close) {
      var name = Med.input({ value: it.name, maxlength: 120 }), birth = Med.input({ type: "date", value: "", max: U.todayISO(), birth: true }), wa = Med.input({ value: it.phone ? U.fmtPhone(it.phone) : "", inputmode: "tel" }), em = Med.input({ type: "email", value: it.email || "" });
      var docs = D.doctors().filter(function (d) { return Med.profile() !== "parceiro" || d.id === me().doctor_id; });
      var resp = Med.select(docs.map(function (d) { return [d.id, d.name]; }), (docs[0] || {}).id);
      b.appendChild(h("div", { class: "m-stack" }, h("p", { class: "m-note m-note--flat" }, icon("info"), "Os dados do contato passam para a ficha do paciente. O histórico de contatos e as tarefas continuam com ele."),
        h("div", { class: "m-form2" }, Med.field("Nome completo", name, null, "m-span2"), Med.field("Data de nascimento", birth), Med.field("WhatsApp", wa), Med.field("E-mail", em), Med.field("Médico responsável", resp, "Só ele(a) acessa o prontuário."))));
      b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Cadastrar", { cls: "m-btn--primary", onclick: function () {
        if (name.value.trim().split(/\s+/).length < 2) { Med.toast("Informe nome e sobrenome.", "err"); return; }
        if (!birth.value) { Med.toast("Informe a data de nascimento.", "err"); return; }
        if (U.normPhone(wa.value).length < 10) { Med.toast("Informe um WhatsApp válido, com DDD.", "err"); return; }
        if (em.value && !U.validEmail(em.value)) { Med.toast("O e-mail não parece válido.", "err"); return; }
        A.savePatient({ name: name.value.trim(), birth_date: birth.value, whatsapp: wa.value, email: em.value.trim(), doctor_id: resp.value }).then(function (p) {
          C.convertLead(it.id, p.id, me().name); close(); Med.toast("Paciente cadastrado."); if (done) done(p.id);
        }).catch(Med.err);
      } })));
    });
  }

  function messageDialog(it, use, task, done) {
    Med.dialog("Mensagem para " + C.first(it.name), function (b, close) {
      var tpls = C.templates(), cur = C.templateFor(use), sel = Med.select(tpls.map(function (x) { return [x.id, x.name]; }), cur.id);
      var ta = Med.textarea({ rows: 6, maxlength: 900, value: C.fill(cur.text, it) }); ta.setAttribute("aria-label", "Texto da mensagem");
      sel.addEventListener("change", function () { var x = tpls.filter(function (t) { return t.id === sel.value; })[0]; if (x) ta.value = C.fill(x.text, it); });
      var consent = null;
      if (it.consent === false) consent = h("input", { type: "checkbox" });
      var conc = task ? h("input", { type: "checkbox", checked: true }) : null;
      var hasWa = waOk(it), mail = it.email && U.validEmail(it.email);
      function logIt(how) {
        if (consent && consent.checked) { C.setRel(it.id, { consent: true }); C.addLog(it.id, { kind: "sistema", text: "Autorização de contato registrada." }, me().name); }
        C.addLog(it.id, { kind: how, dir: "saida", text: "Mensagem preparada com o modelo “" + (tpls.filter(function (t) { return t.id === sel.value; })[0] || {}).name + "”." }, me().name);
        if (conc && conc.checked) C.doneTask(task.id, me().name);
      }
      function gate() { if (consent && !consent.checked) { Med.toast("Registre a autorização de contato antes de enviar.", "err"); return false; } if (!ta.value.trim()) { Med.toast("Escreva a mensagem.", "err"); return false; } return true; }
      b.appendChild(h("div", { class: "m-stack" },
        it.consent === false ? h("div", { class: "m-warn", role: "alert" }, icon("alert-triangle"), h("span", null, "Esta pessoa não consta como autorizada a receber mensagens. Confirme a autorização com ela e marque abaixo antes de enviar.")) : null,
        Med.field("Modelo", sel), Med.field("Mensagem", ta, "Revise antes de enviar. O texto é seu: edite à vontade."),
        consent ? h("label", { class: "m-check" }, consent, h("span", null, "A pessoa autorizou receber mensagens da equipe")) : null,
        conc ? h("label", { class: "m-check" }, conc, h("span", null, "Concluir a tarefa “" + task.title + "” ao enviar")) : null,
        !hasWa ? h("p", { class: "m-note m-note--flat" }, icon("info"), "Sem WhatsApp válido cadastrado. Você pode copiar o texto" + (mail ? " ou enviar por e-mail." : ".")) : null));
      var acts = h("div", { class: "m-modal__actions m-modal__actions--wrap" }, btn("Fechar", { onclick: close }), btn("Copiar texto", { icon: "clipboard", onclick: function () { copy(ta.value); } }));
      if (mail) acts.appendChild(btn("E-mail", { icon: "mail", onclick: function () { if (!gate()) return; window.open("mailto:" + encodeURIComponent(it.email) + "?subject=" + encodeURIComponent("Equipe da Dra. Aline Souza") + "&body=" + encodeURIComponent(ta.value), "_blank", "noopener"); logIt("email"); close(); Med.toast("E-mail preparado."); if (done) done(); } }));
      acts.appendChild(btn("Abrir no WhatsApp", { cls: "m-btn--primary", icon: "brand-whatsapp", disabled: !hasWa, onclick: function () { if (!gate()) return; window.open(U.waHref(it.phone, ta.value), "_blank", "noopener"); logIt("whatsapp"); close(); Med.toast("WhatsApp aberto com a mensagem."); if (done) done(); } }));
      b.appendChild(acts);
    });
  }

  /* ---------------- ficha 360° ---------------- */
  function timeline(it) {
    var ev = C.logOf(it.id).map(function (l) { return { at: l.at, ico: channelOf(l.kind)[2], head: channelOf(l.kind)[1] + (l.dir === "entrada" ? " · recebido" : (l.dir === "saida" ? " · enviado" : "")), text: l.text, by: l.by }; });
    it.appts.forEach(function (a) {
      var quiz = /mapa de sintomas/i.test(a.quiz_summary || "");
      if (a.created_at) ev.push({ at: a.created_at, ico: "calendar-plus", head: "Consulta pedida para " + apptText(a), text: quiz ? "Mapa de sintomas respondido. O conteúdo fica na ficha do paciente, com acesso restrito." : "", by: "" });
      var d = a.date + "T12:00:00.000Z";
      if (a.status === "realizada") ev.push({ at: a.ended_at || d, ico: "check", head: "Consulta realizada", text: U.fmtShort(a.date), by: "" });
      if (a.status === "faltou") ev.push({ at: d, ico: "alert-triangle", head: "Faltou à consulta", text: U.fmtShort(a.date), by: "" });
      if (a.status === "cancelada") ev.push({ at: d, ico: "x", head: "Consulta cancelada", text: U.fmtShort(a.date), by: "" });
    });
    ev.sort(function (a, b) { return b.at.localeCompare(a.at); });
    if (!ev.length) return h("p", { class: "m-mute" }, "Nenhum registro ainda.");
    return h("ol", { class: "crm-tl" }, ev.slice(0, 40).map(function (e) {
      return h("li", null, h("span", { class: "crm-tl__ico", "aria-hidden": "true" }, icon(e.ico)), h("div", null, h("b", null, e.head), e.text ? h("p", null, e.text) : null, h("small", null, whenText(e.at) + (e.by ? " · " + e.by : ""))));
    }));
  }

  function openFicha(id, afterChange) {
    var closeFn = null;
    Med.dialog("Ficha de relacionamento", function (body, close, box) {
      closeFn = close; if (box && box.classList) box.classList.add("m-modal__box--xl");
      var wrap = h("div", { class: "crm-ficha" }); body.appendChild(wrap);
      function changed() { render(); if (afterChange) afterChange(); }
      function reopen(newId) { close(); openFicha(newId, afterChange); if (afterChange) afterChange(); }
      function render() {
        return C.context().then(function (ctx) {
          var it = ctx.map[id]; if (!it) { close(); return; }
          wrap.innerHTML = ""; wrap.appendChild(ficha(it, ctx, changed, close, reopen));
        }).catch(Med.err);
      }
      render();
    }, { wide: true });
  }

  function ficha(it, ctx, changed, close, reopen) {
    var st = C.stageOf(it.stage), t = ctx.t, isLead = it.kind === "contato", canEdit = team() || !isLead;
    var top = h("header", { class: "crm-ficha__top" },
      h("span", { class: "m-user__av m-user__av--lg", "aria-hidden": "true" }, Med.initials(it.name)),
      h("div", { class: "crm-ficha__id" }, h("h3", null, it.name), h("p", null, Med.chip(isLead ? "Contato" : "Paciente", isLead ? "info" : "ok"), " ", Med.chip(st.label, st.tone), it.pinned ? h("span", { class: "crm-pin crm-pin--inline", title: "Etapa definida manualmente" }, icon("lock")) : null, it.consent === false ? [" ", Med.chip("Sem autorização de contato", "bad")] : null)),
      h("div", { class: "crm-ficha__act" },
        btn("Mensagem", { cls: "m-btn--primary", icon: "brand-whatsapp", onclick: function () { messageDialog(it, useFor(it), null, changed); } }),
        it.phone ? h("a", { class: "m-btn", href: "tel:+55" + U.normPhone(it.phone) }, icon("phone"), h("span", null, "Ligar")) : null,
        btn("Registrar contato", { icon: "edit", onclick: function () { logDialog(it, changed); } })));

    /* tarefas */
    var mine = ctx.tasks.filter(function (x) { return x.ref === it.id; }).sort(function (a, b) { return (a.status === b.status ? 0 : (a.status === "aberta" ? -1 : 1)) || a.due.localeCompare(b.due); });
    var sug = ctx.suggestions.filter(function (s) { return s.ref === it.id; });
    var tasks = Med.card("Próximos passos", h("div", { class: "m-stack m-stack--tight" },
      sug.map(function (s) { return h("div", { class: "crm-sug crm-sug--in" }, icon("info"), h("div", { class: "crm-task__body" }, h("b", null, s.title), h("small", null, s.sub)), s.kind === "confirmar" ? h("a", { class: "m-btn m-btn--xs m-btn--primary", href: "#/agenda/" + s.appt.date, onclick: function () { close(); } }, "Abrir na Agenda") : btn("Criar tarefa", { cls: "m-btn--xs", onclick: function () { C.addTask({ ref: it.id, title: s.title, kind: "whatsapp", due: t, owner: me().id }, me().name); changed(); } })); }),
      mine.length ? h("ul", { class: "crm-list" }, mine.slice(0, 6).map(function (x) { return taskRow(x, ctx, changed, { noPerson: true }); })) : h("p", { class: "m-mute" }, "Nenhuma tarefa para esta pessoa."),
      btn("Nova tarefa", { cls: "m-btn--xs", icon: "plus", onclick: function () { taskDialog(it, ctx, changed); } })), { sub: "O que ainda precisa ser feito" });

    var hist = Med.card("Histórico", timeline(it), { sub: "Contatos registrados e consultas" });

    /* dados e relacionamento */
    function row(k, v) { return v ? [h("dt", null, k), h("dd", null, v)] : []; }
    var data = h("dl", { class: "m-dl crm-dl" }, [].concat(
      row("WhatsApp", it.phone ? U.fmtPhone(it.phone) : "—"), row("E-mail", it.email || "—"), row("Cidade", it.city),
      !isLead ? row("Médico responsável", D.doctorName(it.doctor_id)) : [],
      row("Próxima consulta", it.next_appt ? apptText(it.next_appt) + (it.next_appt.status === "solicitada" ? " (a confirmar)" : "") : "—"),
      row("Última consulta", it.last_appt ? U.fmtShort(it.last_appt.date) : "—")));

    var move = Med.select(C.STAGES.map(function (s) { return [s.id, s.label]; }), it.stage); move.setAttribute("aria-label", "Etapa do funil");
    move.addEventListener("change", function () { C.moveStage(it.id, move.value, me().name); Med.toast("Etapa alterada."); changed(); });
    var src = Med.select(C.SOURCES, it.source); src.setAttribute("aria-label", "Origem");
    src.addEventListener("change", function () { C.setRel(it.id, { source: src.value }); Med.toast("Origem atualizada."); changed(); });
    var own = Med.select(ownerOptions(), it.owner || ""); own.setAttribute("aria-label", "Responsável"); if (!team()) own.disabled = true;
    own.addEventListener("change", function () { C.setRel(it.id, { owner: own.value }); Med.toast("Responsável atualizado."); changed(); });
    var cons = h("label", { class: "m-check" }, h("input", { type: "checkbox", checked: it.consent !== false, onchange: function (e) {
      var on = e.target.checked; C.setRel(it.id, { consent: on }); C.addLog(it.id, { kind: "sistema", text: on ? "Autorização de contato registrada." : "Autorização de contato retirada. Não enviar mensagens." }, me().name); Med.toast(on ? "Autorização registrada." : "Contato marcado como não autorizado."); changed();
    } }), h("span", null, "Autoriza receber mensagens da equipe"));
    var tags = h("div", { class: "crm-tags", role: "group", "aria-label": "Etiquetas" }, C.TAGS.map(function (g) {
      var on = it.tags.indexOf(g) > -1;
      return h("button", { type: "button", class: "crm-tag" + (on ? " is-on" : ""), "aria-pressed": String(on), onclick: function () { var cur = it.tags.slice(); if (on) cur.splice(cur.indexOf(g), 1); else cur.push(g); C.setRel(it.id, { tags: cur }); changed(); } }, g);
    }));
    var note = Med.textarea({ rows: 3, maxlength: 300, value: it.note, placeholder: "Preferências e combinados (sem informações clínicas)" }); note.setAttribute("aria-label", "Observação interna");
    var rel = Med.card("Relacionamento", h("div", { class: "m-stack m-stack--tight" },
      Med.field("Etapa do funil", move, it.pinned ? "Fixada à mão." : "Automática, pelas consultas."),
      it.pinned ? btn("Voltar à organização automática", { cls: "m-btn--xs", icon: "refresh", onclick: function () { C.unpin(it.id, me().name); Med.toast("Etapa automática."); changed(); } }) : null,
      h("div", { class: "m-form2" }, Med.field("Origem", src), Med.field("Responsável", own)),
      cons, Med.field("Etiquetas", tags),
      Med.field("Observação interna", note, "Somente administrativa. Não escreva sintomas ou diagnósticos."),
      btn("Salvar observação", { cls: "m-btn--xs", onclick: function () { C.setRel(it.id, { note: note.value.slice(0, 300) }); Med.toast("Observação salva."); changed(); } })));

    var acts = h("div", { class: "m-btnrow" });
    if (isLead) acts.appendChild(btn("Cadastrar como paciente", { cls: "m-btn--primary", icon: "user-plus", onclick: function () { convertDialog(it, reopen); } }));
    else {
      acts.appendChild(btn("Agendar consulta", { cls: "m-btn--primary", icon: "calendar-plus", onclick: function () { Med.pendingAppt = it.id; close(); Med.go("agenda"); } }));
      acts.appendChild(h("a", { class: "m-btn", href: "#/pacientes/" + it.id, onclick: function () { close(); } }, icon("id-badge"), h("span", null, "Abrir ficha do paciente")));
    }
    return h("div", null, top, h("div", { class: "crm-ficha__grid" },
      h("div", { class: "m-stack" }, tasks, hist),
      h("div", { class: "m-stack" }, Med.card("Dados de contato", data), rel, acts)));
  }

  /* ---------------- view ---------------- */
  Med.views.crm = function (r, token) {
    var tab = TABS.some(function (x) { return x[0] === r.arg; }) ? r.arg : "dashboard", openId = r.arg === "contato" ? r.sub : "";
    if (r.arg === "contato") tab = "contatos";
    if (tab === "modelos" && !team()) { Med.go("crm"); return null; }
    var root = h("div", { class: "m-stack" }), body = h("div", { class: "m-stack" }), barHost = h("div");
    var actions = [];
    if (team()) actions.push(btn("Novo contato", { cls: "m-btn--primary", icon: "user-plus", onclick: function () { leadDialog(function () { redraw(); }); } }));
    actions.push(btn("Nova tarefa", { icon: "plus", onclick: function () { C.context().then(function (ctx) { taskDialog(null, ctx, redraw); }); } }));
    root.appendChild(Med.pageHead("CRM · Relacionamento", sub(), actions));
    root.appendChild(barHost); root.appendChild(body);
    var drawers = { dashboard: tabDashboard, teste: tabTeste, funil: tabFunil, contatos: tabContatos, tarefas: tabTarefas, indicadores: tabIndicadores, modelos: tabModelos };
    var busy = false;
    function redraw(refilter) {
      if (Med.stale(token)) return Promise.resolve();
      return C.context().then(function (ctx) {
        if (Med.stale(token)) return;
        var y = window.pageYOffset, x = document.querySelector(".crm-board"), sx = x ? x.scrollLeft : 0, ae = document.activeElement, lab = ae && body.contains(ae) ? ae.getAttribute("aria-label") : "", tag = ae ? ae.tagName.toLowerCase() : "", pos = ae && ae.selectionStart != null ? ae.selectionStart : null;
        barHost.innerHTML = ""; barHost.appendChild(tabsBar(tab, ctx));
        body.innerHTML = ""; body.appendChild(drawers[tab](ctx, redraw));
        var nb = document.querySelector(".crm-board"); if (nb) nb.scrollLeft = sx;
        window.scrollTo(0, y);
        if (lab) { var nf = Array.prototype.filter.call(body.querySelectorAll(tag), function (e) { return e.getAttribute("aria-label") === lab; })[0]; if (nf && document.activeElement === document.body) { nf.focus({ preventScroll: true }); if (pos != null && nf.setSelectionRange) { try { nf.setSelectionRange(pos, pos); } catch (e2) { } } } }
        Med.navBadge("crm", myDue(ctx).length, "Tarefas de hoje e atrasadas");
      }).catch(Med.err);
    }
    return redraw().then(function () { if (openId) openFicha(openId, redraw); return root; });
  };

  /* prazos do funil: aba CRM em Equipe e ajustes (somente a médica titular) */
  Med.crmSettingsTab = function (body) {
    var cfg = C.getCfg(), ret = Med.input({ type: "number", value: String(cfg.return_days), min: "7", max: "365" }), ina = Med.input({ type: "number", value: String(cfg.inactive_days), min: "30", max: "1095" });
    body.appendChild(Med.card("Prazos do funil", h("div", { class: "m-stack" },
      h("p", null, "O sistema coloca cada pessoa na etapa certa a partir das consultas. Estes prazos dizem quando alguém passa para “Retorno a agendar” e para “Sem retorno”."),
      h("div", { class: "m-form2" },
        Med.field("Retorno a agendar, depois de (dias)", ret, "Dias após a última consulta realizada. Padrão: 30."),
        Med.field("Sem retorno, depois de (dias)", ina, "Dias sem consulta. Deve ser maior que o prazo do retorno. Padrão: 180.")),
      h("div", { class: "m-btnrow" }, btn("Salvar prazos", { cls: "m-btn--primary", onclick: function () { try { C.saveCfg({ return_days: ret.value, inactive_days: ina.value }); Med.toast("Prazos salvos."); } catch (e) { Med.err(e); } } })))));
    body.appendChild(Med.card("Dados do CRM na demonstração", h("p", null, "Contatos, tarefas e registros do CRM ficam apenas neste navegador, como o resto da demonstração. “Redefinir demonstração” também devolve o CRM ao estado inicial. Em uso real, estes dados ficam no servidor, com acesso por perfil e registro de atividade."), { sub: "Somente na demonstração" }));
  };

  /* cartão de atalho no Painel: resumo do CRM e acesso rápido (somente na demonstração) */
  Med.crmPanel = function () {
    if (!Med.user || A.mode !== "demo") return Promise.resolve(null);
    return C.context().then(function (ctx) {
      var t = ctx.t, due = myDue(ctx).slice().sort(function (a, b) { return a.due.localeCompare(b.due); });
      var toConfirm = ctx.appts.filter(function (a) { return a.status === "solicitada" && a.date >= t && ctx.map[a.patient_id]; }).length;
      var ret = ctx.items.filter(function (i) { return i.stage === "retorno"; }).length;
      var week = U.addDays(t, -6), fresh = ctx.items.filter(function (i) { return C.dayOf(i.first_seen || i.created_at) >= week; }).length;
      var late = due.filter(function (x) { return x.due < t; }).length;
      var stats = [
        ["#/crm/tarefas", String(due.length), "Tarefas de hoje", late ? Med.plural(late, "atrasada", "atrasadas") : "Nenhuma atrasada", late ? "is-late" : ""],
        ["#/crm/funil", String(toConfirm), "Pedidos a confirmar", "Vindos do site", ""],
        ["#/crm/funil", String(ret), "Retornos a agendar", "Prazo de " + ctx.cfg.return_days + " dias", ""]
      ];
      if (Med.profile() !== "parceiro") stats.push(["#/crm/funil", String(fresh), "Novos contatos", "Nos últimos 7 dias", ""]);
      var glance = h("div", { class: "crm-glance" }, stats.map(function (s) {
        return h("a", { class: "crm-glance__item " + s[4], href: s[0] }, h("strong", null, s[1]), h("span", null, s[2]), h("small", null, s[3]));
      }));
      var list = due.length ? h("ul", { class: "m-list crm-glance__list" }, due.slice(0, 3).map(function (x) {
        var it = ctx.map[x.ref], isLate = x.due < t;
        return h("li", null, h("div", null, h("b", null, x.title), h("small", null, (it ? it.name + " · " : "") + dueText(x.due, t))),
          h("div", { class: "m-list__act" }, it ? h("a", { class: "m-btn m-btn--xs", href: "#/crm/contato/" + it.id, "aria-label": "Abrir a ficha de " + it.name }, icon("user"), h("span", null, "Ficha")) : null,
            isLate ? Med.chip("Atrasada", "warn") : null));
      })) : h("p", { class: "m-note m-note--flat" }, icon("check"), "Sem tarefas para hoje. Veja o funil para os próximos passos.");
      var more = due.length > 3 ? h("p", { class: "crm-glance__more" }, "Mostrando 3 de " + due.length + ". As demais estão em Tarefas.") : null;
      var go = h("div", { class: "m-btnrow" }, h("a", { class: "m-btn m-btn--primary m-btn--xs", href: "#/crm" }, icon("funnel"), h("span", null, "Abrir o CRM")),
        h("a", { class: "m-btn m-btn--xs", href: "#/crm/tarefas" }, icon("check"), h("span", null, "Ver tarefas")));
      return Med.card("CRM · relacionamento", h("div", { class: "m-stack" }, glance, list, more, go), { sub: Med.profile() === "parceiro" ? "Retornos e tarefas dos seus pacientes." : "Quem precisa de uma resposta, de um lembrete ou de um novo horário." });
    }).catch(function () { return null; });
  };

  /* selo no menu: tarefas de hoje e atrasadas */
  var badgeBusy = false;
  Med.afterRoute = function () {
    if (!Med.user || badgeBusy || A.mode !== "demo") return; badgeBusy = true;
    C.context().then(function (ctx) { Med.navBadge("crm", myDue(ctx).length, "Tarefas de hoje e atrasadas"); }).catch(function () { }).then(function () { badgeBusy = false; });
  };
})();
