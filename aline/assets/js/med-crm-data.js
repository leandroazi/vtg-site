/* Área médica · CRM: dados (modo demonstração).
   Relacionamento com pacientes e contatos: etapa do funil, origem, etiquetas, autorização de contato, tarefas e registro de contatos.
   Fica no navegador, em chave própria. Só guarda informação administrativa: nada clínico entra aqui.
   Pacientes e consultas continuam em api.js (AlineAPI). A versão real grava estas tabelas no servidor, com permissões por perfil. */
(function () {
  "use strict";
  var A = window.AlineAPI, U = A.util, store = U.store, KEY = "aline_crm_v1", V = 1, db = null;

  /* ---------------- vocabulário ---------------- */
  var STAGES = [
    { id: "novo", label: "Novo contato", hint: "Pedido ou mensagem ainda sem consulta confirmada.", tone: "warn" },
    { id: "marcada", label: "Consulta marcada", hint: "Tem consulta confirmada pela frente.", tone: "ok" },
    { id: "acomp", label: "Em acompanhamento", hint: "Consulta recente, dentro do prazo do retorno.", tone: "info" },
    { id: "retorno", label: "Retorno a agendar", hint: "Passou do prazo do retorno ou faltou à consulta.", tone: "live" },
    { id: "inativo", label: "Sem retorno", hint: "Sem consulta ou contato há muito tempo.", tone: "mute" }
  ];
  var SOURCES = [["site", "Site"], ["quiz", "Mapa de sintomas"], ["whatsapp", "WhatsApp"], ["telefone", "Telefone"], ["indicacao", "Indicação"], ["instagram", "Instagram"], ["outro", "Outro"]];
  var TAGS = ["Programa de acompanhamento", "Aguardando exames", "Retorno combinado", "Convênio", "Atenção ao contato"];
  var CHANNELS = [["whatsapp", "WhatsApp", "brand-whatsapp"], ["ligacao", "Ligação", "phone"], ["email", "E-mail", "mail"], ["presencial", "Presencial", "user"], ["nota", "Anotação", "edit"], ["sistema", "Sistema", "info"]];
  var TASK_KINDS = [["whatsapp", "Mensagem"], ["ligar", "Ligar"], ["retorno", "Agendar retorno"], ["exames", "Pedir exames"], ["outro", "Outra ação"]];
  var LIVE = ["solicitada", "confirmada", "aguardando", "atendimento"];
  var DEFAULT_TEMPLATES = [
    { id: "pedido", name: "Responder a um pedido ou contato", use: "novo", text: "Olá, {nome}! Aqui é da equipe da Dra. Aline Souza. Recebemos o seu contato e vamos ajudar a escolher o melhor horário. Qual período fica mais confortável para você?" },
    { id: "lembrete", name: "Lembrete da consulta", use: "marcada", text: "Olá, {nome}! Passando para lembrar da sua consulta com a Dra. Aline Souza, {data}, às {hora}. Se precisar mudar o horário, é só responder por aqui." },
    { id: "retorno", name: "Convite para o retorno", use: "retorno", text: "Olá, {nome}! Aqui é da equipe da Dra. Aline Souza. Está na hora de pensar no seu retorno. Posso verificar os horários disponíveis para você?" },
    { id: "falta", name: "Remarcar uma consulta perdida", use: "falta", text: "Olá, {nome}! Aqui é da equipe da Dra. Aline Souza. Sentimos a sua falta na consulta de {data}. Se quiser, escolhemos juntos um novo horário." },
    { id: "exames", name: "Lembrar de enviar exames", use: "exames", text: "Olá, {nome}! Se já tiver os resultados dos seus exames, pode enviá-los pela Área do paciente ou por aqui, antes da consulta. A Dra. Aline vai analisá-los com você." },
    { id: "pos", name: "Como você está depois da consulta", use: "acomp", text: "Olá, {nome}! Aqui é da equipe da Dra. Aline Souza. Passando para saber como você está desde a consulta. Se ficou alguma dúvida sobre as orientações, é só responder por aqui." }
  ];

  /* ---------------- armazenamento ---------------- */
  function uid(p) { return (p || "k") + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function emptyDb() { return { v: V, seeded: false, rel: {}, leads: [], log: [], tasks: [], dismissed: {}, templates: clone(DEFAULT_TEMPLATES), cfg: { return_days: 30, inactive_days: 180 } }; }
  function save() { try { store.set(KEY, JSON.stringify(db)); } catch (e) { } }
  function load() {
    if (db) return db;
    try { var raw = store.get(KEY); db = raw ? JSON.parse(raw) : null; } catch (e) { db = null; }
    if (!db || db.v !== V) { db = emptyDb(); save(); }
    return db;
  }
  function fail(msg) { var e = new Error(msg); e.pt = msg; return e; }
  function days(a, b) { return Math.round((U.parseISO(b) - U.parseISO(a)) / 864e5); }
  function dayOf(iso) { return U.toISO(new Date(Date.parse(iso) - 3 * 3600 * 1000)); } /* data em Salvador (UTC−3) */
  function first(n) { return String(n || "").replace(/^(Dra?\.)\s*/, "").split(" ")[0]; }
  function nowISO() { return new Date().toISOString(); }

  /* ---------------- sementes (fictícias) ---------------- */
  function seed(pats) {
    var d = load(), t = U.todayISO(), by = {}, k;
    pats.forEach(function (p) { by[p.name] = p.id; });
    function at(n, hh) { return U.addDays(t, n) + "T" + (hh || "13:00") + ":00.000Z"; }
    function rel(name, o) { if (by[name]) d.rel[by[name]] = { source: o.source, tags: o.tags || [], owner: o.owner || "", consent: o.consent !== false, consent_at: at(-60), stage: "", pinned: false, note: o.note || "" }; }
    rel("Vanessa Souza", { source: "site", tags: ["Programa de acompanhamento"], owner: "u-mariana" });
    rel("Marcelo Souto", { source: "indicacao", tags: ["Aguardando exames"], owner: "u-mariana" });
    rel("Luísa Azi", { source: "quiz", owner: "u-mariana" });
    rel("Rivaldo Francisco", { source: "whatsapp", tags: ["Retorno combinado"], owner: "u-mariana" });
    rel("Fabrícia Oliveira", { source: "quiz", owner: "u-mariana" });
    rel("Rivaldo Júnior", { source: "site" });
    rel("Ednalucia Alves", { source: "site" });
    rel("Fábio Buracica", { source: "telefone", consent: false, tags: ["Atenção ao contato"], note: "Prefere ser procurado somente por e-mail." });
    rel("Leandro Azi", { source: "site" });
    rel("Antônio Carvalho Neto", { source: "indicacao", tags: ["Convênio"] });
    rel("Helena Vasconcelos", { source: "instagram" });
    rel("Igor Ribeiro Santos", { source: "site" });
    var L = [
      { name: "Patrícia Menezes", phone: "71900001001", email: "patricia.exemplo@exemplo.com", source: "quiz", n: -2, note: "Respondeu ao mapa de sintomas e pediu retorno do contato.", consent: true, tags: [] },
      { name: "Roberto Lima", phone: "71900001002", email: "", source: "whatsapp", n: -5, note: "Perguntou sobre o teste respiratório.", consent: true, tags: [] },
      { name: "Sandra Cardoso", phone: "71900001003", email: "sandra.exemplo@exemplo.com", source: "indicacao", n: -9, note: "Indicação de uma paciente.", consent: true, tags: [] },
      { name: "Thiago Mota", phone: "71900001004", email: "", source: "telefone", n: -21, note: "Perguntou se o consultório atende o convênio dele.", consent: false, tags: ["Atenção ao contato"] },
      { name: "Valéria Santana", phone: "71900001005", email: "valeria.exemplo@exemplo.com", source: "site", n: -46, note: "Escreveu pelo formulário de contato.", consent: true, tags: [] },
      { name: "Wagner Dias", phone: "71900001006", email: "", source: "instagram", n: -3, note: "Mensagem direta pedindo informações.", consent: true, tags: [] }
    ];
    var ids = {};
    L.forEach(function (x, i) {
      var id = "c" + (i + 1) + uid("").slice(0, 5); ids[x.name] = id;
      d.leads.push({ id: id, name: x.name, phone: x.phone, email: x.email, source: x.source, tags: x.tags, owner: i % 2 ? "" : "u-mariana", consent: x.consent, consent_at: x.consent ? at(x.n) : "", stage: "", pinned: false, note: "", created_at: at(x.n, "12:00"), converted_to: "" });
      d.log.push({ id: uid("l"), ref: id, kind: "sistema", dir: "", text: "Contato cadastrado. " + x.note, at: at(x.n, "12:00"), by: "Sistema" });
    });
    function lg(name, n, kind, dir, text, by, hh) { var ref = by_(name); if (ref) d.log.push({ id: uid("l"), ref: ref, kind: kind, dir: dir, text: text, at: at(n, hh), by: by }); }
    function by_(name) { return by[name] || ids[name] || ""; }
    lg("Vanessa Souza", -12, "whatsapp", "saida", "Confirmação da consulta e orientações de chegada enviadas.", "Mariana Lopes", "14:10");
    lg("Marcelo Souto", -4, "ligacao", "entrada", "Perguntou como enviar os exames pela Área do paciente. Orientado por telefone.", "Mariana Lopes", "15:20");
    lg("Rivaldo Francisco", -18, "whatsapp", "saida", "Mensagem sobre a consulta perdida. Sem resposta até agora.", "Mariana Lopes", "11:30");
    lg("Luísa Azi", -3, "email", "saida", "Pedido de consulta recebido; horário combinado por e-mail.", "Mariana Lopes", "10:05");
    lg("Patrícia Menezes", -1, "whatsapp", "saida", "Primeira resposta enviada. Aguardando a escolha do horário.", "Mariana Lopes", "16:40");
    lg("Sandra Cardoso", -7, "ligacao", "saida", "Ligação sem resposta. Tentar de novo em outro horário.", "Mariana Lopes", "09:45");
    function tk(name, n, title, kind, owner, done) { var ref = by_(name); d.tasks.push({ id: uid("t"), ref: ref, title: title, kind: kind, due: U.addDays(t, n), status: done ? "feita" : "aberta", owner: owner, created_at: at(n - 3), created_by: "Mariana Lopes", done_at: done ? at(n, "17:00") : "" }); }
    tk("Rivaldo Francisco", -2, "Ligar e propor novo horário", "ligar", "u-mariana");
    tk("Marcelo Souto", 0, "Pedir os resultados dos exames", "exames", "u-mariana");
    tk("Patrícia Menezes", 0, "Retomar a escolha do horário", "whatsapp", "u-mariana");
    tk("", 0, "Conferir a lista de retornos da semana", "outro", "u-aline");
    tk("Luísa Azi", 1, "Enviar lembrete da consulta", "whatsapp", "u-mariana");
    tk("Roberto Lima", 3, "Responder sobre o teste respiratório", "whatsapp", "u-mariana");
    tk("Sandra Cardoso", 2, "Tentar nova ligação", "ligar", "u-mariana");
    tk("Vanessa Souza", -6, "Confirmar a consulta", "whatsapp", "u-mariana", true);
    d.seeded = true; save();
  }

  /* ---------------- leitura: contexto e cálculo ---------------- */
  function autoStage(entity, appts) {
    var t = U.todayISO(), cfg = load().cfg, live = appts.filter(function (a) { return LIVE.indexOf(a.status) > -1 && a.date >= t; });
    if (live.some(function (a) { return a.status !== "solicitada"; })) return "marcada";
    if (live.length) return "novo";
    var past = appts.filter(function (a) { return a.status === "realizada" || a.status === "faltou"; }).sort(function (a, b) { return b.date.localeCompare(a.date); })[0];
    if (!past) { var born = dayOf(entity.created_at || nowISO()); return days(born, t) <= 30 ? "novo" : "inativo"; }
    var n = days(past.date, t);
    if (past.status === "faltou") return n <= 45 ? "retorno" : "inativo";
    return n <= cfg.return_days ? "acomp" : (n <= cfg.inactive_days ? "retorno" : "inativo");
  }

  /* origem presumida quando ninguém informou: o pedido veio do site (autorização registrada) ou foi cadastrado pela equipe */
  function guess(it, entity) {
    if (it.kind !== "paciente") return "outro";
    if (it.appts.some(function (a) { return /mapa de sintomas/i.test(a.quiz_summary || ""); })) return "quiz";
    return entity && entity.consent_at ? "site" : "outro";
  }

  function build(pats, appts) {
    var d = load(), t = U.todayISO(), items = [], byPat = {}, lastLog = {}, openTasks = {};
    appts.forEach(function (a) { (byPat[a.patient_id] = byPat[a.patient_id] || []).push(a); });
    d.log.forEach(function (l) { if (l.kind !== "sistema" && (!lastLog[l.ref] || l.at > lastLog[l.ref].at)) lastLog[l.ref] = l; });
    d.tasks.forEach(function (x) { if (x.status === "aberta") (openTasks[x.ref] = openTasks[x.ref] || []).push(x); });
    function common(it, r, entity) {
      var born = dayOf(it.created_at || nowISO()), firstAppt = it.appts.length ? it.appts[0].date : "";
      it.first_seen = firstAppt && firstAppt < born ? firstAppt : born;
      it.rel = r; it.source = r.source || guess(it, entity); it.tags = r.tags || []; it.owner = r.owner || ""; it.consent = r.consent !== false; it.note = r.note || "";
      it.pinned = !!(r.pinned && r.stage); it.last_contact = lastLog[it.id] || null;
      var ot = (openTasks[it.id] || []).sort(function (a, b) { return a.due.localeCompare(b.due); }); it.tasks = ot; it.next_task = ot[0] || null;
      it.stage = it.pinned ? r.stage : it.auto;
    }
    pats.forEach(function (p) {
      var ap = (byPat[p.id] || []).slice().sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }), r = d.rel[p.id] || {};
      var it = { id: p.id, kind: "paciente", name: p.name, phone: p.whatsapp || "", email: p.email || "", city: p.city || "", doctor_id: p.doctor_id || "dr-aline", patient: p, appts: ap, created_at: p.created_at };
      it.next_appt = ap.filter(function (a) { return LIVE.indexOf(a.status) > -1 && a.date >= t; })[0] || null;
      it.last_appt = ap.filter(function (a) { return a.status === "realizada"; }).pop() || null;
      it.missed = ap.filter(function (a) { return a.status === "faltou"; }).pop() || null;
      it.auto = autoStage(p, ap); common(it, r, p); items.push(it);
    });
    d.leads.forEach(function (l) {
      if (l.converted_to) return;
      var r = d.rel[l.id] = d.rel[l.id] || { source: l.source, tags: l.tags || [], owner: l.owner || "", consent: l.consent !== false, stage: l.stage || "", pinned: !!l.pinned, note: l.note || "" };
      var it = { id: l.id, kind: "contato", name: l.name, phone: l.phone || "", email: l.email || "", city: "", doctor_id: "dr-aline", lead: l, appts: [], created_at: l.created_at, next_appt: null, last_appt: null, missed: null };
      var lastTouch = lastLog[l.id] ? dayOf(lastLog[l.id].at) : dayOf(l.created_at);
      it.auto = days(lastTouch, t) > 30 ? "inativo" : "novo"; common(it, r, l); items.push(it);
    });
    return items;
  }

  /* ações sugeridas pelo sistema (não ficam gravadas; some quando a situação muda) */
  function suggestions(items) {
    var d = load(), t = U.todayISO(), out = [];
    function ok(key) { return !(d.dismissed[key] && d.dismissed[key] > t); }
    items.forEach(function (it) {
      var hasOpen = it.tasks.some(function (x) { return x.due <= U.addDays(t, 7); });
      if (it.kind === "paciente") {
        var req = it.appts.filter(function (a) { return a.status === "solicitada" && a.date >= t; })[0];
        if (req && ok("conf:" + req.id)) out.push({ key: "conf:" + req.id, ref: it.id, kind: "confirmar", title: "Confirmar a consulta de " + first(it.name), sub: "Pedido para " + U.fmtShort(req.date) + " às " + U.fmtTime(req.time), due: t, appt: req, why: "Pedido do site aguardando confirmação." });
        if (!hasOpen && it.consent && !it.next_appt) {
          if (it.stage === "retorno" && it.missed && (!it.last_appt || it.missed.date > it.last_appt.date) && days(it.missed.date, t) <= 45 && ok("falta:" + it.id)) out.push({ key: "falta:" + it.id, ref: it.id, kind: "falta", title: "Remarcar a consulta perdida de " + first(it.name), sub: "Faltou em " + U.fmtShort(it.missed.date), due: t, why: "Faltou e ainda não tem nova consulta." });
          else if (it.stage === "retorno" && it.last_appt && ok("ret:" + it.id)) out.push({ key: "ret:" + it.id, ref: it.id, kind: "retorno", title: "Convidar " + first(it.name) + " para o retorno", sub: "Última consulta em " + U.fmtShort(it.last_appt.date) + " (há " + days(it.last_appt.date, t) + " dias)", due: t, why: "Passou do prazo do retorno." });
        }
      } else if (it.stage === "novo" && it.consent && !hasOpen && ok("lead:" + it.id)) {
        var touched = it.last_contact && days(dayOf(it.last_contact.at), t) < 2;
        if (!touched) out.push({ key: "lead:" + it.id, ref: it.id, kind: "pedido", title: "Responder " + first(it.name), sub: "Contato recebido em " + U.fmtShort(dayOf(it.lead.created_at)) + " · " + sourceLabel(it.source), due: t, why: "Contato novo sem resposta registrada." });
      }
    });
    return out;
  }

  var ctxCache = null;
  function context() {
    return Promise.all([A.listPatients(""), A.listAppointments({})]).then(function (r) {
      var pats = r[0], appts = r[1], d = load();
      if (!d.seeded && pats.length) seed(r[0]);
      var me = (window.Med && window.Med.user) || {}, prof = window.Med && window.Med.profile ? window.Med.profile() : "";
      var items = build(pats, appts), map = {};
      if (prof === "parceiro") items = items.filter(function (i) { return i.kind === "paciente"; }); /* contatos sem ficha são da equipe */
      items.forEach(function (i) { map[i.id] = i; });
      var tasks = d.tasks.filter(function (x) {
        if (x.ref) return !!map[x.ref];
        return prof === "titular" || x.owner === me.id || (!x.owner && prof !== "parceiro");
      });
      ctxCache = { items: items, map: map, appts: appts, pats: pats, tasks: tasks, suggestions: suggestions(items), cfg: clone(d.cfg), t: U.todayISO(), me: me, prof: prof };
      return ctxCache;
    });
  }

  function sourceLabel(id) { return (SOURCES.filter(function (s) { return s[0] === id; })[0] || ["", "Outro"])[1]; }
  function stageOf(id) { return STAGES.filter(function (s) { return s.id === id; })[0] || STAGES[0]; }

  /* ---------------- gravação ---------------- */
  function relOf(ref) {
    var d = load(); if (!d.rel[ref]) d.rel[ref] = { source: "site", tags: [], owner: "", consent: true, stage: "", pinned: false, note: "" }; return d.rel[ref];
  }
  function setRel(ref, patch) { var r = relOf(ref); Object.keys(patch).forEach(function (k) { r[k] = patch[k]; }); if (patch.consent === true && !r.consent_at) r.consent_at = nowISO(); save(); return clone(r); }
  function addLog(ref, o, by) { var e = { id: uid("l"), ref: ref, kind: o.kind || "nota", dir: o.dir || "", text: String(o.text || "").slice(0, 500), at: nowISO(), by: by || "Equipe" }; load().log.push(e); save(); return e; }
  function logOf(ref) { return clone(load().log.filter(function (l) { return l.ref === ref; })).sort(function (a, b) { return b.at.localeCompare(a.at); }); }
  function moveStage(ref, stage, by) {
    var r = relOf(ref); r.stage = stage; r.pinned = true; addLog(ref, { kind: "sistema", text: "Movido manualmente para “" + stageOf(stage).label + "”." }, by); save();
  }
  function unpin(ref, by) { var r = relOf(ref); r.pinned = false; r.stage = ""; addLog(ref, { kind: "sistema", text: "Voltou à organização automática do funil." }, by); save(); }
  function addLead(o, by) {
    var name = String(o.name || "").trim(); if (name.length < 3) throw fail("Informe o nome do contato.");
    var phone = U.normPhone(o.phone || ""); if (!phone && !o.email) throw fail("Informe um WhatsApp ou um e-mail.");
    var d = load(), l = { id: uid("c"), name: name.slice(0, 120), phone: phone, email: String(o.email || "").trim().slice(0, 120), source: o.source || "outro", tags: [], owner: o.owner || "", consent: o.consent !== false, consent_at: o.consent !== false ? nowISO() : "", stage: "", pinned: false, note: String(o.note || "").slice(0, 300), created_at: nowISO(), converted_to: "" };
    d.leads.push(l); d.rel[l.id] = { source: l.source, tags: [], owner: l.owner, consent: l.consent, stage: "", pinned: false, note: l.note };
    addLog(l.id, { kind: "sistema", text: "Contato cadastrado." + (l.note ? " " + l.note : "") }, by); save(); return clone(l);
  }
  function updateLead(id, patch) { var l = load().leads.filter(function (x) { return x.id === id; })[0]; if (!l) return; ["name", "phone", "email"].forEach(function (k) { if (patch[k] != null) l[k] = k === "phone" ? U.normPhone(patch[k]) : String(patch[k]).trim(); }); save(); }
  function convertLead(id, patientId, by) {
    var d = load(), l = d.leads.filter(function (x) { return x.id === id; })[0]; if (!l) return;
    l.converted_to = patientId; d.rel[patientId] = Object.assign({}, d.rel[id] || {}, { stage: "", pinned: false });
    d.log.forEach(function (x) { if (x.ref === id) x.ref = patientId; }); d.tasks.forEach(function (x) { if (x.ref === id) x.ref = patientId; });
    addLog(patientId, { kind: "sistema", text: "Contato cadastrado como paciente." }, by); delete d.rel[id]; save();
  }
  function addTask(o, by) {
    var title = String(o.title || "").trim(); if (title.length < 3) throw fail("Descreva a tarefa.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.due || "")) throw fail("Escolha a data da tarefa.");
    var x = { id: uid("t"), ref: o.ref || "", title: title.slice(0, 140), kind: o.kind || "outro", due: o.due, status: "aberta", owner: o.owner || "", created_at: nowISO(), created_by: by || "Equipe", done_at: "" };
    load().tasks.push(x); save(); return clone(x);
  }
  function taskById(id) { return load().tasks.filter(function (x) { return x.id === id; })[0]; }
  function doneTask(id, by) { var x = taskById(id); if (!x) return; x.status = "feita"; x.done_at = nowISO(); if (x.ref) addLog(x.ref, { kind: "sistema", text: "Tarefa concluída: " + x.title + "." }, by); save(); }
  function reopenTask(id) { var x = taskById(id); if (!x) return; x.status = "aberta"; x.done_at = ""; save(); }
  function snoozeTask(id, n) { var x = taskById(id); if (!x) return; x.due = U.addDays(U.todayISO() > x.due ? U.todayISO() : x.due, n); save(); }
  function delTask(id) { var d = load(); d.tasks = d.tasks.filter(function (x) { return x.id !== id; }); save(); }
  function snoozeSuggestion(key, n) { load().dismissed[key] = U.addDays(U.todayISO(), n); save(); }
  function tasksOf(ref) { return clone(load().tasks.filter(function (x) { return x.ref === ref; })).sort(function (a, b) { return (a.status === b.status ? 0 : (a.status === "aberta" ? -1 : 1)) || a.due.localeCompare(b.due); }); }

  function templates() { return clone(load().templates); }
  function saveTemplate(id, text) { var x = load().templates.filter(function (t) { return t.id === id; })[0]; if (!x) return; text = String(text || "").trim(); if (text.length < 10) throw fail("O modelo está curto demais."); x.text = text.slice(0, 900); save(); }
  function resetTemplate(id) { var def = DEFAULT_TEMPLATES.filter(function (t) { return t.id === id; })[0], x = load().templates.filter(function (t) { return t.id === id; })[0]; if (def && x) { x.text = def.text; save(); } }
  function templateFor(use) { var all = load().templates; return all.filter(function (t) { return t.use === use; })[0] || all[0]; }
  function fill(text, it) {
    var a = it && (it.next_appt || it.last_appt || it.missed);
    return String(text).replace(/\{nome\}/g, first(it && it.name)).replace(/\{data\}/g, a ? U.fmtLong(a.date) : "a data combinada").replace(/\{hora\}/g, a ? U.fmtTime(a.time) : "o horário combinado");
  }
  function saveCfg(o) {
    var r = Math.round(+o.return_days), i = Math.round(+o.inactive_days);
    if (!(r >= 7 && r <= 365)) throw fail("O prazo do retorno deve ficar entre 7 e 365 dias.");
    if (!(i > r && i <= 1095)) throw fail("O prazo para “sem retorno” deve ser maior que o do retorno.");
    load().cfg = { return_days: r, inactive_days: i }; save();
  }
  function reset() { db = null; store.del(KEY); load(); }

  window.MedCRM = {
    STAGES: STAGES, SOURCES: SOURCES, TAGS: TAGS, CHANNELS: CHANNELS, TASK_KINDS: TASK_KINDS, stageOf: stageOf, sourceLabel: sourceLabel,
    context: context, logOf: logOf, addLog: addLog, tasksOf: tasksOf, setRel: setRel, moveStage: moveStage, unpin: unpin,
    addLead: addLead, updateLead: updateLead, convertLead: convertLead, addTask: addTask, doneTask: doneTask, reopenTask: reopenTask, snoozeTask: snoozeTask, delTask: delTask, snoozeSuggestion: snoozeSuggestion,
    getCfg: function () { return clone(load().cfg); }, templates: templates, saveTemplate: saveTemplate, resetTemplate: resetTemplate, templateFor: templateFor, fill: fill, saveCfg: saveCfg, reset: reset, days: days, dayOf: dayOf, first: first
  };
})();
