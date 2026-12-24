/* Área médica · dados do consultório (modo demonstração).
   Guarda usuários, salas, reservas, parceiros e o financeiro no armazenamento do navegador.
   Consultas, pacientes, prontuário e laudos continuam em api.js (AlineAPI).
   ATENÇÃO: em demonstração as senhas ficam no navegador. A versão real usa autenticação e permissões no servidor. */
(function () {
  "use strict";
  var A = window.AlineAPI, U = A.util, store = U.store, KEY = "aline_med_v1", V = 3;
  var db = null;

  function uid() { return "m" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function mins(t) { var p = String(t || "0:0").split(":"); return (+p[0]) * 60 + (+p[1]); }
  function hhmm(m) { return (m < 600 ? "0" : "") + Math.floor(m / 60) + ":" + (m % 60 < 10 ? "0" : "") + (m % 60); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function fail(code, msg) { var e = new Error(msg || code); e.code = code; e.pt = msg || code; return e; }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim(); }
  function overlap(a0, a1, b0, b1) { return a0 < b1 && b0 < a1; }

  /* ---------------- sementes ---------------- */
  function seed() {
    var t = U.todayISO(), mon = U.addDays(t, -((U.weekday(t) + 6) % 7)), bk = [], partners, rooms;
    rooms = [
      { id: "sala-1", name: "Consultório 1", unit: "salvador", kind: "Consultório", note: "Uso principal da Dra. Aline", active: true },
      { id: "sala-2", name: "Consultório 2", unit: "salvador", kind: "Consultório", note: "Pode ser cedido a outros profissionais", active: true },
      { id: "sala-ex", name: "Sala de exames", unit: "salvador", kind: "Exames", note: "Teste respiratório e procedimentos", active: true }
    ];
    partners = [
      { id: "par-1", name: "Dra. Camila Prado (exemplo)", specialty: "Nutrição", registry: "CRN 0000", phone: "", email: "", rate: 180, active: true },
      { id: "par-2", name: "Dr. Rafael Menezes (exemplo)", specialty: "Psicologia", registry: "CRP 0000", phone: "", email: "", rate: 150, active: true }
    ];
    /* reservas de salas: duas semanas para trás e quatro para frente, repetindo toda semana */
    [["par-1", 1, "13:00", "18:00", "Atendimentos de nutrição"], ["par-2", 3, "08:00", "12:00", "Atendimentos de psicologia"]].forEach(function (c) {
      var p = partners.filter(function (x) { return x.id === c[0]; })[0];
      for (var w = -3; w <= 4; w++) {
        var d = U.addDays(mon, w * 7 + (c[1] - 1));
        bk.push({ id: uid(), room_id: "sala-2", date: d, start: c[2], end: c[3], kind: "profissional", who_kind: "parceiro", who_id: p.id, who_name: p.name, purpose: c[4], price: p.rate, fin_id: "", status: "reservada", series: c[0] });
      }
    });
    bk.push({ id: uid(), room_id: "sala-1", date: U.addDays(mon, 4), start: "13:00", end: "18:00", kind: "bloqueio", who_kind: "", who_id: "", who_name: "Manutenção", purpose: "Revisão do ar-condicionado", price: 0, fin_id: "", status: "reservada", series: "" });
    return {
      v: V, fin_seeded: false, fin: [], visits: 0, closings: [], closing_log: [], recon: {}, auto_from: U.addDays(t, -3), receipts: [], rcpt_seq: {}, rcpt_cfg: { doc: "", address: RCPT_ADDRESS, note: "" },
      users: [
        { id: "u-aline", name: "Dra. Aline Souza", role: "medico", doctor_id: "dr-aline", crm: "24197 BA", crm_n: "24197", admin: true, active: true, password: "demo2026", title: "Médica titular" },
        { id: "u-tiago", name: "Dr. Tiago Barreto", role: "medico", doctor_id: "dr-tiago", crm: "11111 BA", crm_n: "11111", admin: false, active: true, password: "demo2026", title: "Médico parceiro (exemplo)" },
        { id: "u-mariana", name: "Mariana Lopes", role: "secretaria", doctor_id: "", crm: "", crm_n: "", admin: false, active: true, password: "demo2026", title: "Secretária (exemplo)" }
      ],
      rooms: rooms, partners: partners, bookings: bk
    };
  }
  function save() { try { store.set(KEY, JSON.stringify(db)); } catch (e) { } }
  function load() {
    if (db) return db;
    try { var raw = store.get(KEY); db = raw ? JSON.parse(raw) : null; } catch (e) { db = null; }
    if (!db || db.v !== V) { db = seed(); save(); }
    return db;
  }

  /* ---------------- acesso ---------------- */
  var tries = {};
  function login(mode, ident, pass) {
    var d = load(), key = mode + ":" + norm(ident) + String(ident).replace(/\D/g, ""), now = Date.now(), t = tries[key] || { n: 0, until: 0 };
    if (t.until > now) throw fail("locked", "Muitas tentativas. Aguarde " + Math.ceil((t.until - now) / 1000) + " segundos e tente de novo.");
    var user = null;
    if (mode === "medico") {
      var digits = String(ident || "").replace(/\D/g, "");
      if (digits) user = d.users.filter(function (u) { return u.role === "medico" && u.active && u.crm_n === digits; })[0];
    } else {
      var parts = norm(ident).split(" ").filter(Boolean);
      if (parts.length >= 2) {
        user = d.users.filter(function (u) {
          if (u.role !== "secretaria" || !u.active) return false;
          var n = norm(u.name).split(" ").filter(Boolean);
          return n[0] === parts[0] && n[n.length - 1] === parts[parts.length - 1];
        })[0];
      }
    }
    if (!user || user.password !== String(pass || "")) {
      t.n++; if (t.n >= 5) { t.until = now + 30000; t.n = 0; } tries[key] = t;
      throw fail("bad_login", mode === "medico" ? "CRM ou senha incorretos." : "Nome ou senha incorretos. Use primeiro e último nome.");
    }
    tries[key] = { n: 0, until: 0 };
    return { id: user.id, name: user.name, role: user.role, doctor_id: user.doctor_id || null, crm: user.crm ? "CRM " + user.crm : "", admin: !!user.admin, title: user.title || "" };
  }
  function users() { return clone(load().users).map(function (u) { delete u.password; return u; }); }
  function saveUser(u, actor) {
    if (!actor || !actor.admin) throw fail("unauthorized", "Somente a médica titular gerencia acessos.");
    var d = load(), x;
    if (!u.name || String(u.name).trim().split(/\s+/).length < 2) throw fail("invalid", "Informe nome e sobrenome.");
    if (u.role === "medico" && !String(u.crm || "").replace(/\D/g, "")) throw fail("invalid", "Informe o CRM do médico.");
    if (u.id) { x = d.users.filter(function (y) { return y.id === u.id; })[0]; if (!x) throw fail("not_found"); }
    else {
      if (!u.password || u.password.length < 6) throw fail("invalid", "A senha inicial precisa ter ao menos 6 caracteres.");
      x = { id: "u-" + uid(), admin: false, active: true, password: "" }; d.users.push(x);
      if (u.role === "medico") x.doctor_id = "dr-" + uid();
    }
    ["name", "role", "title", "active"].forEach(function (k) { if (u[k] != null) x[k] = u[k]; });
    if (x.role === "medico") { x.crm = String(u.crm || x.crm || "").trim(); x.crm_n = x.crm.replace(/\D/g, ""); x.doctor_id = x.doctor_id || ("dr-" + uid()); } else { x.crm = ""; x.crm_n = ""; x.doctor_id = ""; }
    if (u.password) { if (u.password.length < 6) throw fail("invalid", "A senha precisa ter ao menos 6 caracteres."); x.password = u.password; }
    var dupe = d.users.some(function (y) { return y.id !== x.id && ((x.role === "medico" && y.role === "medico" && y.crm_n === x.crm_n) || (x.role === "secretaria" && y.role === "secretaria" && norm(y.name) === norm(x.name))); });
    if (dupe) { if (!u.id) d.users.pop(); throw fail("invalid", "Já existe um acesso com esse " + (x.role === "medico" ? "CRM" : "nome") + "."); }
    save(); return true;
  }
  function doctors() { return load().users.filter(function (u) { return u.role === "medico" && u.active; }).map(function (u) { return { id: u.doctor_id, name: u.name, crm: u.crm, user_id: u.id }; }); }
  function doctorName(id) { var d = doctors().filter(function (x) { return x.id === id; })[0]; return d ? d.name : "—"; }

  /* ---------------- salas, reservas, parceiros ---------------- */
  function rooms(all) { return clone(load().rooms).filter(function (r) { return all || r.active; }); }
  function saveRoom(r, actor) {
    if (!actor || !actor.admin) throw fail("unauthorized", "Somente a médica titular altera as salas.");
    if (!r.name || !r.name.trim()) throw fail("invalid", "Dê um nome à sala.");
    var d = load(), x = r.id ? d.rooms.filter(function (y) { return y.id === r.id; })[0] : null;
    if (!x) { x = { id: "sala-" + uid(), active: true }; d.rooms.push(x); }
    ["name", "unit", "kind", "note", "active"].forEach(function (k) { if (r[k] != null) x[k] = r[k]; });
    save(); return clone(x);
  }
  function partners(all) { return clone(load().partners).filter(function (p) { return all || p.active; }); }
  function savePartner(p) {
    if (!p.name || !p.name.trim()) throw fail("invalid", "Informe o nome do profissional.");
    var d = load(), x = p.id ? d.partners.filter(function (y) { return y.id === p.id; })[0] : null;
    if (!x) { x = { id: "par-" + uid(), active: true }; d.partners.push(x); }
    ["name", "specialty", "registry", "phone", "email", "active"].forEach(function (k) { if (p[k] != null) x[k] = p[k]; });
    if (p.rate != null) x.rate = Math.max(0, Number(p.rate) || 0);
    save(); return clone(x);
  }

  /* consultas que ocupam salas: lê a base de demonstração de api.js (na versão real, vira uma consulta no servidor) */
  function apptsOn(from, to) {
    try {
      var raw = store.get("aline_demo_v3"), dd = raw ? JSON.parse(raw) : null;
      if (dd && dd.appointments) return dd.appointments.filter(function (a) { return a.date >= from && a.date <= to && a.room_id && ["solicitada", "confirmada", "aguardando", "atendimento", "realizada"].indexOf(a.status) > -1; });
    } catch (e) { }
    return [];
  }
  function conflicts(roomId, date, s, e, exceptId) {
    var out = [], s0 = mins(s), e0 = mins(e);
    load().bookings.forEach(function (b) {
      if (b.status === "cancelada" || b.id === exceptId || b.room_id !== roomId || b.date !== date) return;
      if (overlap(s0, e0, mins(b.start), mins(b.end))) out.push({ kind: b.kind === "bloqueio" ? "bloqueio" : "reserva", label: (b.kind === "bloqueio" ? "Bloqueio · " : "") + b.who_name + " · " + b.start + "–" + b.end });
    });
    apptsOn(date, date).forEach(function (a) {
      if (a.room_id !== roomId) return;
      if (overlap(s0, e0, mins(a.time), mins(a.time) + (a.duration || 45))) out.push({ kind: "consulta", label: "Consulta às " + a.time });
    });
    return out;
  }
  function bookingsBetween(from, to, roomId) {
    return clone(load().bookings).filter(function (b) { return b.status !== "cancelada" && b.date >= from && b.date <= to && (!roomId || b.room_id === roomId); })
      .sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); });
  }
  /* cria uma ou várias reservas (repetição semanal). Datas com conflito são puladas e devolvidas */
  function addBookings(b, weeks, actor, launch) {
    var d = load();
    if (!b.room_id || !b.date || !b.start || !b.end) throw fail("invalid", "Preencha sala, data e horário.");
    if (mins(b.end) <= mins(b.start)) throw fail("invalid", "O horário final precisa ser depois do inicial.");
    if (actor.role === "medico" && !actor.admin && !(b.who_kind === "medico" && b.who_id === actor.doctor_id)) throw fail("unauthorized", "Você pode reservar salas apenas em seu nome.");
    var n = Math.min(Math.max(+weeks || 1, 1), 26), created = [], skipped = [], series = n > 1 ? uid() : "";
    for (var i = 0; i < n; i++) {
      var date = U.addDays(b.date, i * 7), c = conflicts(b.room_id, date, b.start, b.end);
      if (c.length) { skipped.push({ date: date, why: c[0].label }); continue; }
      var x = { id: uid(), room_id: b.room_id, date: date, start: b.start, end: b.end, kind: b.kind || "profissional", who_kind: b.who_kind || "", who_id: b.who_id || "", who_name: b.who_name || "", purpose: b.purpose || "", price: Math.max(0, Number(b.price) || 0), fin_id: "", status: "reservada", series: series };
      d.bookings.push(x); created.push(x);
      if (launch && x.price > 0 && x.kind !== "bloqueio") {
        var f = { id: uid(), date: date, type: "receita", category: "Locação de sala", description: "Sala · " + x.who_name + " · " + x.start + "–" + x.end, amount: x.price, method: "", status: "previsto", ref: x.id, created_by: actor.name };
        d.fin.push(f); x.fin_id = f.id;
      }
    }
    save(); return { created: created, skipped: skipped };
  }
  function cancelBooking(id, actor, series) {
    var d = load(), x = d.bookings.filter(function (y) { return y.id === id; })[0]; if (!x) throw fail("not_found");
    if (actor.role === "medico" && !actor.admin && x.who_id !== actor.doctor_id) throw fail("unauthorized", "Você pode cancelar apenas as suas reservas.");
    d.bookings.forEach(function (b) {
      if (b.id === id || (series && x.series && b.series === x.series && b.date >= x.date)) {
        b.status = "cancelada";
        if (b.fin_id) { d.fin = d.fin.filter(function (f) { return !(f.id === b.fin_id && f.status === "previsto"); }); }
      }
    });
    save(); return true;
  }

  /* ---------------- financeiro ---------------- */
  var CAT_IN = ["Consulta", "Exame", "Convênio", "Locação de sala", "Outras receitas"];
  var CAT_OUT = ["Aluguel e condomínio", "Pessoal", "Material e insumos", "Impostos e taxas", "Marketing", "Software e telefonia", "Equipamentos", "Outras despesas"];
  var METHODS = ["Pix", "Cartão", "Dinheiro", "Transferência", "Convênio"];
  var PAY_CATS = ["Consulta", "Convênio"];
  function ensureFinance() {
    var d = load(); if (d.fin_seeded) return Promise.resolve();
    var t = U.todayISO(), from = U.addDays(t, -75);
    return Promise.all([A.listAppointments({ from: from, to: t }), A.listPatients("")]).then(function (r) {
      var pay = {}; r[1].forEach(function (p) { pay[p.id] = p.payer; });
      var seedN = 777, rnd = function () { seedN = (seedN * 1664525 + 1013904223) % 4294967296; return seedN / 4294967296; };
      var meth = ["Pix", "Cartão", "Cartão", "Pix", "Dinheiro"];
      r[0].forEach(function (a) {
        if (a.status !== "realizada" || (a.doctor_id || "dr-aline") !== "dr-aline" || a.date > t) return;
        if (d.fin.some(function (f) { return f.ref === a.id && PAY_CATS.indexOf(f.category) > -1; })) return; /* já lançado pela recepção */
        var conv = pay[a.patient_id] === "convenio";
        d.fin.push({ id: uid(), date: a.date, type: "receita", category: conv ? "Convênio" : "Consulta", description: (conv ? "Consulta (convênio) · " : "Consulta · ") + ((a.patient && a.patient.name) || "paciente"), amount: conv ? 280 : 450, method: conv ? "Convênio" : meth[Math.floor(rnd() * meth.length)], status: (conv && a.date > U.addDays(t, -20)) ? "previsto" : "pago", ref: a.id, created_by: "Demonstração" });
        if (!conv && rnd() < 0.22) d.fin.push({ id: uid(), date: a.date, type: "receita", category: "Exame", description: "Teste respiratório · " + ((a.patient && a.patient.name) || "paciente"), amount: 380, method: "Pix", status: "pago", ref: a.id, created_by: "Demonstração" });
      });
      d.bookings.forEach(function (b) {
        if (b.status !== "cancelada" && b.price > 0 && b.date <= t && b.date >= from) {
          var f = { id: uid(), date: b.date, type: "receita", category: "Locação de sala", description: "Sala · " + b.who_name + " · " + b.start + "–" + b.end, amount: b.price, method: "Pix", status: "pago", ref: b.id, created_by: "Demonstração" };
          d.fin.push(f); b.fin_id = f.id;
        }
      });
      for (var m = 0; m <= 2; m++) {
        var base = U.parseISO(t); base.setUTCDate(1); base.setUTCMonth(base.getUTCMonth() - m);
        var y = base.getUTCFullYear(), mo = base.getUTCMonth() + 1, ds = function (day) { return y + "-" + (mo < 10 ? "0" : "") + mo + "-" + (day < 10 ? "0" : "") + day; };
        [["Aluguel e condomínio", "Aluguel da sala e condomínio", 4200, 5, "Transferência"], ["Pessoal", "Secretária (salário e encargos)", 3100, 5, "Transferência"], ["Impostos e taxas", "Impostos do mês", 1250, 20, "Transferência"], ["Marketing", "Anúncios e redes sociais", 600, 10, "Cartão"], ["Software e telefonia", "Sistemas, internet e telefone", 360, 12, "Cartão"], ["Material e insumos", "Material de consumo", 540 + Math.round(rnd() * 160), 15, "Cartão"], ["Material e insumos", "Insumos do teste respiratório", 420, 8 + Math.round(rnd() * 6), "Pix"]].forEach(function (e) {
          if (ds(e[3]) <= t) d.fin.push({ id: uid(), date: ds(e[3]), type: "despesa", category: e[0], description: e[1], amount: e[2], method: e[4], status: "pago", ref: "", created_by: "Demonstração" });
        });
      }
      seedClosings(d, t, rnd);
      d.fin_seeded = true; save();
    });
  }
  function finBetween(from, to) { return clone(load().fin).filter(function (f) { return f.date >= from && f.date <= to; }).sort(function (a, b) { return b.date.localeCompare(a.date); }); }
  function saveFin(f, actor) {
    if (!actor || actor.role === "medico" && !actor.admin) throw fail("unauthorized", "Sem permissão para o financeiro.");
    var amt = Math.round((Number(String(f.amount).replace(",", ".")) || 0) * 100) / 100;
    if (!(amt > 0)) throw fail("invalid", "Informe um valor maior que zero.");
    if (!f.date) throw fail("invalid", "Informe a data.");
    if (!f.description || !f.description.trim()) throw fail("invalid", "Descreva o lançamento.");
    var d = load(), x = f.id ? d.fin.filter(function (y) { return y.id === f.id; })[0] : null;
    if (x) guardSent(x.id, "alterado");
    guardOpen(f.date); if (x) guardOpen(x.date);
    if (!x) { x = { id: uid(), ref: f.ref || "", created_by: actor.name }; d.fin.push(x); }
    x.date = f.date; x.type = f.type; x.category = f.category; x.description = f.description.trim().slice(0, 140); x.amount = amt; x.method = f.method || ""; x.status = f.status || "pago";
    save(); return clone(x);
  }
  /* pagamento da consulta: o lançamento da receita guarda o id da consulta em "ref" */
  function paymentOf(apptId) {
    var f = load().fin.filter(function (x) { return x.ref === apptId && x.type === "receita" && PAY_CATS.indexOf(x.category) > -1; })[0];
    return f ? { id: f.id, status: f.status, amount: f.amount, method: f.method, category: f.category, by: f.created_by } : null;
  }
  function savePayment(appt, data, actor) {
    if (!actor || actor.role === "medico" && !actor.admin) throw fail("unauthorized", "Sem permissão para o financeiro.");
    if (paymentOf(appt.id)) throw fail("invalid", "Esta consulta já tem pagamento registrado.");
    var conv = data.method === "Convênio", name = (appt.patient && appt.patient.name) || "paciente";
    return saveFin({ date: appt.date, type: "receita", category: conv ? "Convênio" : "Consulta", description: (conv ? "Consulta (convênio) · " : "Consulta · ") + name, amount: data.amount, method: data.method, status: data.status === "previsto" ? "previsto" : "pago", ref: appt.id }, actor);
  }
  function markPaid(finId, actor) {
    if (!actor || actor.role === "medico" && !actor.admin) throw fail("unauthorized", "Sem permissão para o financeiro.");
    var d = load(), x = d.fin.filter(function (y) { return y.id === finId; })[0]; if (!x) throw fail("not_found", "Lançamento não encontrado.");
    guardOpen(x.date); x.status = "pago"; save(); return clone(x);
  }
  function delFin(id, actor) {
    if (!actor || actor.role === "medico" && !actor.admin) throw fail("unauthorized", "Sem permissão para o financeiro.");
    var d = load(), cur = d.fin.filter(function (f) { return f.id === id; })[0]; if (cur) { guardSent(id, "excluído"); guardOpen(cur.date); }
    d.fin = d.fin.filter(function (f) { return f.id !== id; }); d.bookings.forEach(function (b) { if (b.fin_id === id) b.fin_id = ""; }); save(); return true;
  }

  /* ---------------- fechamento de caixa e conciliação bancária ---------------- */
  function r2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  function num(v) { if (v === "" || v == null) return 0; var n = Number(String(v).replace(/\./g, function (m, i, s) { return s.indexOf(",") > -1 ? "" : m; }).replace(",", ".")); return isFinite(n) ? n : 0; }
  function isFinActor(a) { return !!a && (a.role === "secretaria" || !!a.admin); }
  function isGestor(a) { return !!a && a.role === "medico" && !!a.admin; }
  function dayEntries(date) { return load().fin.filter(function (f) { return f.date === date; }); }
  /* dinheiro em espécie fica no caixa físico; os demais meios (Pix, cartão, transferência, convênio) passam pelo banco */
  function totalsOf(list) {
    var t = { in_paid: 0, out_paid: 0, in_pend: 0, out_pend: 0, count: list.length, by_method: {}, cash_in: 0, cash_out: 0, bank_in: 0, bank_out: 0 };
    list.forEach(function (f) {
      var rec = f.type === "receita";
      if (f.status === "pago") {
        var m = f.method || "Outros", b = t.by_method[m] || (t.by_method[m] = { in: 0, out: 0 });
        if (rec) { t.in_paid += f.amount; b.in += f.amount; } else { t.out_paid += f.amount; b.out += f.amount; }
        if (f.method === "Dinheiro") { if (rec) t.cash_in += f.amount; else t.cash_out += f.amount; } else { if (rec) t.bank_in += f.amount; else t.bank_out += f.amount; }
      } else if (rec) t.in_pend += f.amount; else t.out_pend += f.amount;
    });
    ["in_paid", "out_paid", "in_pend", "out_pend", "cash_in", "cash_out", "bank_in", "bank_out"].forEach(function (k) { t[k] = r2(t[k]); });
    Object.keys(t.by_method).forEach(function (m) { t.by_method[m].in = r2(t.by_method[m].in); t.by_method[m].out = r2(t.by_method[m].out); });
    t.balance = r2(t.in_paid - t.out_paid); t.cash_expected = r2(t.cash_in - t.cash_out);
    return t;
  }
  function dayTotals(date) { return totalsOf(dayEntries(date)); }
  function closingOf(date) { var c = load().closings.filter(function (x) { return x.date === date; })[0]; return c ? clone(c) : null; }
  function listClosings(from, to) { return clone(load().closings).filter(function (c) { return (!from || c.date >= from) && (!to || c.date <= to); }).sort(function (a, b) { return b.date.localeCompare(a.date); }); }
  function guardOpen(date) {
    if (load().closings.some(function (c) { return c.date === date; })) throw fail("closed", "O caixa de " + U.fmtShort(date) + " está fechado. A médica titular pode reabri-lo em Financeiro > Fechamento de caixa.");
  }
  function closeLog(d, date, action, by, note) { d.closing_log.push({ id: uid(), date: date, action: action, by: by, at: new Date().toISOString(), note: note || "" }); }
  function closeDay(date, data, actor) {
    if (!isFinActor(actor)) throw fail("unauthorized", "Sem permissão para fechar o caixa.");
    data = data || {}; var today = U.todayISO();
    if (!date || date > today) throw fail("invalid", "Não é possível fechar um dia que ainda não aconteceu.");
    if (closingOf(date)) throw fail("invalid", "O caixa deste dia já está fechado.");
    var t = dayTotals(date), counted = (data.cash_counted === "" || data.cash_counted == null) ? null : r2(num(data.cash_counted));
    if (counted != null && counted < 0) throw fail("invalid", "Informe um valor válido para o dinheiro contado.");
    var d = load(), c = { id: uid(), date: date, auto: false, closed_at: new Date().toISOString(), closed_by: actor.name, totals: t, cash_expected: t.cash_expected, cash_counted: counted, cash_diff: counted == null ? null : r2(counted - t.cash_expected), notes: String(data.notes || "").slice(0, 400), conferred: false, conferred_at: "", conferred_by: "", conferred_note: "" };
    d.closings.push(c); closeLog(d, date, "fechamento manual", actor.name, c.notes); save(); return clone(c);
  }
  function reopenDay(date, note, actor) {
    if (!isGestor(actor)) throw fail("unauthorized", "Somente a médica titular reabre um caixa fechado.");
    if (!note || String(note).trim().length < 3) throw fail("invalid", "Explique o motivo da reabertura.");
    var d = load(), n = d.closings.length; d.closings = d.closings.filter(function (c) { return c.date !== date; });
    if (d.closings.length === n) throw fail("not_found", "Este dia não está fechado.");
    closeLog(d, date, "reabertura", actor.name, String(note).trim().slice(0, 300)); save(); return true;
  }
  /* fecha sozinho, à meia-noite, os dias com lançamentos que ninguém fechou. { force: true } trata o dia de hoje como encerrado (demonstração). */
  function autoClose(o) {
    o = o || {}; var d = load(), today = U.todayISO(), last = o.force ? today : U.addDays(today, -1), made = [];
    for (var dt = d.auto_from || today; dt <= last; dt = U.addDays(dt, 1)) {
      if (d.closings.some(function (c) { return c.date === dt; })) continue;
      var list = dayEntries(dt); if (!list.length) continue;
      var t = totalsOf(list), c = { id: uid(), date: dt, auto: true, closed_at: new Date(dt + "T23:59:59").toISOString(), closed_by: "Sistema (fechamento automático)", totals: t, cash_expected: t.cash_expected, cash_counted: null, cash_diff: null, notes: "Encerrado automaticamente à meia-noite por falta de fechamento manual.", conferred: false, conferred_at: "", conferred_by: "", conferred_note: "" };
      d.closings.push(c); closeLog(d, dt, "fechamento automático", "Sistema", c.notes); made.push(clone(c));
    }
    if (made.length) save(); return made;
  }
  function pendingReviews() { return listClosings().filter(function (c) { return c.auto && !c.conferred; }).reverse(); }
  function confer(date, note, actor) {
    if (!isGestor(actor)) throw fail("unauthorized", "A conferência é feita pela médica titular.");
    var d = load(), c = d.closings.filter(function (x) { return x.date === date; })[0]; if (!c) throw fail("not_found", "Fechamento não encontrado.");
    c.conferred = true; c.conferred_at = new Date().toISOString(); c.conferred_by = actor.name; c.conferred_note = String(note || "").trim().slice(0, 300);
    closeLog(d, date, "conferência", actor.name, c.conferred_note); save(); return clone(c);
  }
  /* conciliação bancária: resumo do dia (créditos e débitos no banco x lançamentos pagos fora do dinheiro) */
  function reconOf(date) { var r = load().recon[date]; return r ? clone(r) : null; }
  function reconList(from, to) { var d = load(); return Object.keys(d.recon).filter(function (k) { return (!from || k >= from) && (!to || k <= to); }).sort().map(function (k) { return clone(d.recon[k]); }); }
  function reconFor(date, bankIn, bankOut) { var t = dayTotals(date), bi = r2(bankIn), bo = r2(bankOut); return { sys_in: t.bank_in, sys_out: t.bank_out, sys_net: r2(t.bank_in - t.bank_out), bank_in: bi, bank_out: bo, bank_net: r2(bi - bo), diff: r2((bi - bo) - (t.bank_in - t.bank_out)) }; }
  function saveRecon(date, rec, actor) {
    if (!isFinActor(actor)) throw fail("unauthorized", "Sem permissão para conciliar.");
    if (!date || date > U.todayISO()) throw fail("invalid", "Informe uma data que já aconteceu.");
    var bi = num(rec.bank_in), bo = num(rec.bank_out);
    if (bi < 0 || bo < 0) throw fail("invalid", "Informe créditos e débitos como valores positivos.");
    var d = load(), x = reconFor(date, bi, bo);
    d.recon[date] = Object.assign({ date: date, mode: rec.mode === "extrato" ? "extrato" : "manual", note: String(rec.note || "").trim().slice(0, 300), matched: rec.matched || 0, only_stmt: rec.only_stmt || 0, only_sys: rec.only_sys || 0, file: rec.file || "", by: actor.name, at: new Date().toISOString() }, x);
    save(); return clone(d.recon[date]);
  }
  function nameHit(f, ln) {
    var memo = norm(ln.desc), toks = norm(f.description).split(" ").filter(function (w) { return w.length > 3 && ["consulta", "convenio", "sala", "teste", "respiratorio", "aluguel", "impostos"].indexOf(w) < 0; });
    return toks.some(function (w) { return memo.indexOf(w) > -1; });
  }
  /* compara as linhas do extrato com os lançamentos pagos (fora do dinheiro) ainda não conciliados; não grava nada */
  function matchStatement(lines, o) {
    o = o || {}; var win = o.window == null ? 3 : o.window, d = load(), used = {}, matches = [], onlyStmt = [];
    var cand = d.fin.filter(function (f) { return f.status === "pago" && f.method !== "Dinheiro" && !f.rec; });
    lines.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (ln) {
      var type = ln.amount >= 0 ? "receita" : "despesa", amt = r2(Math.abs(ln.amount)), best = null, bs = 1e9;
      cand.forEach(function (f) {
        if (used[f.id] || f.type !== type || Math.abs(f.amount - amt) > 0.005) return;
        var dd = Math.abs((U.parseISO(f.date) - U.parseISO(ln.date)) / 86400000); if (dd > win) return;
        var sc = dd * 10 + (nameHit(f, ln) ? 0 : 5); if (sc < bs) { best = f; bs = sc; }
      });
      if (best) { used[best.id] = 1; matches.push({ line: ln, fin: clone(best) }); } else onlyStmt.push(ln);
    });
    var dates = lines.map(function (l) { return l.date; }).sort(), from = dates[0], to = dates[dates.length - 1];
    var onlySys = from ? cand.filter(function (f) { return !used[f.id] && f.date >= from && f.date <= to; }).map(clone) : [];
    return { matches: matches, onlyStmt: onlyStmt, onlySys: onlySys, from: from || "", to: to || "" };
  }
  /* grava a conciliação: marca os lançamentos, cria os escolhidos e guarda o resumo de cada dia do extrato */
  function applyStatement(res, create, actor, file) {
    if (!isFinActor(actor)) throw fail("unauthorized", "Sem permissão para conciliar.");
    var d = load(), at = new Date().toISOString(), made = [], skipped = [], perDay = {};
    function day(dt) { return perDay[dt] || (perDay[dt] = { in: 0, out: 0, matched: 0, stmt: 0, sys: 0 }); }
    var allLines = res.matches.map(function (m) { return m.line; }).concat(res.onlyStmt);
    allLines.forEach(function (ln) { var p = day(ln.date); if (ln.amount >= 0) p.in += ln.amount; else p.out += -ln.amount; });
    res.matches.forEach(function (m) {
      var f = d.fin.filter(function (x) { return x.id === m.fin.id; })[0]; if (!f) return;
      f.rec = { at: at, by: actor.name, memo: m.line.desc, stmt_date: m.line.date, file: file || "" }; day(m.line.date).matched++;
    });
    (create || []).forEach(function (ln) {
      if (d.closings.some(function (c) { return c.date === ln.date; })) { skipped.push({ line: ln, why: "caixa de " + U.fmtShort(ln.date) + " fechado" }); return; }
      var rec = ln.amount >= 0;
      var f = { id: uid(), date: ln.date, type: rec ? "receita" : "despesa", category: rec ? "Outras receitas" : "Outras despesas", description: String(ln.desc || "Lançamento do extrato").slice(0, 140), amount: r2(Math.abs(ln.amount)), method: "Transferência", status: "pago", ref: "", created_by: actor.name, rec: { at: at, by: actor.name, memo: ln.desc, stmt_date: ln.date, file: file || "" } };
      d.fin.push(f); made.push(clone(f)); day(ln.date).matched++;
    });
    res.onlyStmt.forEach(function (ln) { if (!(create || []).some(function (c) { return c === ln || (c.date === ln.date && c.amount === ln.amount && c.desc === ln.desc); })) day(ln.date).stmt++; });
    res.onlySys.forEach(function (f) { day(f.date).sys++; });
    Object.keys(perDay).forEach(function (dt) {
      if (dt > U.todayISO()) return; var p = perDay[dt], x = reconFor(dt, p.in, p.out);
      d.recon[dt] = Object.assign({ date: dt, mode: "extrato", note: "", matched: p.matched, only_stmt: p.stmt, only_sys: p.sys, file: file || "", by: actor.name, at: at }, x);
    });
    save(); return { matched: res.matches.length, created: made.length, skipped: skipped, days: Object.keys(perDay).length };
  }
  /* extrato de exemplo para testar a importação (demonstração) */
  function sampleStatement() {
    var t = U.todayISO(), from = U.addDays(t, -6), list = load().fin.filter(function (f) { return f.status === "pago" && f.method !== "Dinheiro" && f.date >= from && f.date <= t; }).sort(function (a, b) { return a.date.localeCompare(b.date); });
    var rows = [], i = 0;
    list.forEach(function (f) {
      i++; if (i === 3) return; /* este lançamento fica de fora do extrato: sobra no sistema */
      var dt = i === 5 ? U.addDays(f.date, 1) : f.date; /* um crédito entra um dia depois */
      rows.push([dt, (f.type === "receita" ? "PIX RECEBIDO " : "PAGTO ") + f.description.toUpperCase().replace(/\s·\s/g, " "), (f.type === "despesa" ? -f.amount : f.amount)]);
    });
    rows.push([t, "TARIFA PACOTE SERVICOS", -39.9]); rows.push([t, "PIX RECEBIDO PARTICULAR SEM IDENTIFICACAO", 150]);
    rows.sort(function (a, b) { return a[0].localeCompare(b[0]); });
    return "Data;Descrição;Valor\r\n" + rows.map(function (r) { return r[0].split("-").reverse().join("/") + ";" + r[1] + ";" + String(r[2].toFixed(2)).replace(".", ","); }).join("\r\n") + "\r\n";
  }
  function seedClosings(d, t, rnd) {
    var lim = U.addDays(t, -4), days = {};
    d.fin.forEach(function (f) { if (f.date <= lim) days[f.date] = 1; });
    Object.keys(days).sort().forEach(function (dt, i) {
      var list = d.fin.filter(function (f) { return f.date === dt; }), tt = totalsOf(list), short = rnd() < 0.07, counted = short ? r2(tt.cash_expected - 5) : tt.cash_expected;
      d.closings.push({ id: uid(), date: dt, auto: false, closed_at: new Date(dt + "T18:" + (10 + Math.floor(rnd() * 40)) + ":00").toISOString(), closed_by: "Mariana Lopes (exemplo)", totals: tt, cash_expected: tt.cash_expected, cash_counted: counted, cash_diff: r2(counted - tt.cash_expected), notes: short ? "Diferença de R$ 5,00 no troco." : "", conferred: false, conferred_at: "", conferred_by: "", conferred_note: "" });
      var q = rnd(); if (q < 0.6 || q > 0.96) { var bo = tt.bank_out, bi = q > 0.96 ? r2(tt.bank_in - 12.5) : tt.bank_in; d.recon[dt] = Object.assign({ date: dt, mode: "manual", note: q > 0.96 ? "Tarifa bancária não lançada." : "", matched: 0, only_stmt: 0, only_sys: 0, file: "", by: "Mariana Lopes (exemplo)", at: new Date(dt + "T18:30:00").toISOString() }, reconFor(dt, bi, bo)); }
    });
  }

  /* ---------------- recibos de pagamento ---------------- */
  var RCPT_ADDRESS = "Rua Arthur de Azevedo Machado, 1459, Edifício ITC, sala 2512, STIEP, Salvador-BA, CEP 41770-790";
  function rc(d) { d.receipts = d.receipts || []; d.rcpt_seq = d.rcpt_seq || {}; d.rcpt_cfg = d.rcpt_cfg || { doc: "", address: RCPT_ADDRESS, note: "" }; return d; }
  function digits(s) { return String(s || "").replace(/\D/g, ""); }
  function validCpf(c) {
    c = digits(c); if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
    for (var t = 9; t < 11; t++) { var sum = 0; for (var i = 0; i < t; i++) sum += +c[i] * (t + 1 - i); if (((sum * 10) % 11) % 10 !== +c[t]) return false; }
    return true;
  }
  function validCnpj(c) {
    c = digits(c); if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
    var w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], w2 = [6].concat(w1);
    function dv(w) { var sum = 0; for (var i = 0; i < w.length; i++) sum += +c[i] * w[i]; var r = sum % 11; return r < 2 ? 0 : 11 - r; }
    return dv(w1) === +c[12] && dv(w2) === +c[13];
  }
  function validDoc(c) { return validCpf(c) || validCnpj(c); }
  function fmtDoc(c) {
    c = digits(c);
    if (c.length === 11) return c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    if (c.length === 14) return c.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
    return c;
  }
  function finById(id) { var f = load().fin.filter(function (x) { return x.id === id; })[0]; return f ? clone(f) : null; }
  function receiptSettings() { return clone(rc(load()).rcpt_cfg); }
  function saveReceiptSettings(data, actor) {
    if (!isGestor(actor)) throw fail("unauthorized", "Só a médica titular altera os dados que aparecem no recibo.");
    var doc = digits(data.doc); if (doc && !validDoc(doc)) throw fail("invalid", "CPF ou CNPJ inválido. Confira os números.");
    var d = rc(load()); d.rcpt_cfg = { doc: doc, address: String(data.address || "").trim().slice(0, 240), note: String(data.note || "").trim().slice(0, 240) }; save(); return clone(d.rcpt_cfg);
  }
  function receiptFor(finId) { if (!finId) return null; var r = rc(load()).receipts.filter(function (x) { return x.fin_id === finId && x.status === "emitido"; })[0]; return r ? clone(r) : null; }
  function getReceipt(id) { var r = rc(load()).receipts.filter(function (x) { return x.id === id; })[0]; return r ? clone(r) : null; }
  function listReceipts(f) {
    f = f || {}; var q = norm(f.q || "");
    return clone(rc(load()).receipts).filter(function (r) {
      var day = r.day || r.issued_at.slice(0, 10);
      return (!f.from || day >= f.from) && (!f.to || day <= f.to) && (!f.status || r.status === f.status) && (!q || norm(r.payer_name).indexOf(q) > -1 || r.number.indexOf(f.q) > -1);
    }).sort(function (a, b) { return b.issued_at.localeCompare(a.issued_at) || b.seq - a.seq; });
  }
  function issueReceipt(data, actor) {
    if (!isFinActor(actor)) throw fail("unauthorized", "Sem permissão para emitir recibos.");
    var d = rc(load()), today = U.todayISO(), name = String(data.payer_name || "").trim(), doc = digits(data.payer_doc), amount = r2(num(data.amount)), method = String(data.method || "").slice(0, 40);
    if (name.length < 3) throw fail("invalid", "Informe o nome de quem pagou.");
    if (doc && !validDoc(doc)) throw fail("invalid", "O CPF ou CNPJ de quem pagou não é válido. Confira os números.");
    var service = String(data.service || "").trim(); if (service.length < 3) throw fail("invalid", "Informe a que se refere o pagamento.");
    var sdate = data.service_date || ""; if (sdate && (!/^\d{4}-\d{2}-\d{2}$/.test(sdate) || sdate > today)) throw fail("invalid", "A data do atendimento não pode ser futura.");
    var finId = data.fin_id || "";
    if (finId) {
      var f = d.fin.filter(function (x) { return x.id === finId; })[0];
      if (!f) throw fail("not_found", "Lançamento não encontrado.");
      if (f.type !== "receita" || f.status !== "pago") throw fail("invalid", "O recibo só pode ser emitido para um valor já recebido.");
      var ex = d.receipts.filter(function (x) { return x.fin_id === finId && x.status === "emitido"; })[0];
      if (ex) throw fail("invalid", "Já existe o recibo nº " + ex.number + " para este pagamento. Para emitir outro, cancele o anterior.");
      amount = r2(f.amount); method = f.method || method;
    }
    if (!(amount > 0)) throw fail("invalid", "Informe o valor recebido.");
    var year = +today.slice(0, 4), seq = (d.rcpt_seq[year] || 0) + 1; d.rcpt_seq[year] = seq;
    var rec = { id: uid(), seq: seq, year: year, number: year + "/" + ("000" + seq).slice(-4), issued_at: new Date().toISOString(), day: today, issued_by: actor.name, payer_name: name, payer_doc: doc, patient_id: data.patient_id || "", appt_id: data.appt_id || "", fin_id: finId,
      amount: amount, method: method, service: service.slice(0, 160), service_date: sdate, city: String(data.city || "Salvador").slice(0, 60), note: String(data.note || "").trim().slice(0, 300), status: "emitido", cancelled_at: "", cancelled_by: "", cancel_reason: "" };
    d.receipts.push(rec); save(); return clone(rec);
  }
  function cancelReceipt(id, reason, actor) {
    if (!isGestor(actor)) throw fail("unauthorized", "Só a médica titular cancela recibos.");
    reason = String(reason || "").trim(); if (reason.length < 3) throw fail("invalid", "Informe o motivo do cancelamento.");
    var d = rc(load()), r = d.receipts.filter(function (x) { return x.id === id; })[0]; if (!r) throw fail("not_found", "Recibo não encontrado.");
    if (r.status === "cancelado") throw fail("invalid", "Este recibo já foi cancelado.");
    r.status = "cancelado"; r.cancelled_at = new Date().toISOString(); r.cancelled_by = actor.name; r.cancel_reason = reason.slice(0, 300); save(); return clone(r);
  }

  /* ---------------- envios à contabilidade ----------------
     Cada arquivo gerado para a contabilidade vira um "envio" numerado. Os recebimentos de um envio ativo
     não voltam nas listas seguintes, para a contabilidade não emitir a mesma nota duas vezes. */
  function ac(d) { d.acct_sends = d.acct_sends || []; d.acct_seq = d.acct_seq || {}; return d; }
  function acctMap() {
    var m = {}; ac(load()).acct_sends.forEach(function (e) { if (e.status === "ativo") e.rows.forEach(function (r) { m[r.id] = { id: e.id, number: e.number, at: e.created_at, by: e.by }; }); });
    return m;
  }
  function guardSent(finId, verbo) {
    var e = acctMap()[finId];
    if (e) throw fail("sent", "Este recebimento já foi enviado à contabilidade (envio nº " + e.number + ") e não pode ser " + verbo + ". Se for preciso, a médica titular desfaz o envio em Financeiro > Contabilidade.");
  }
  function listAcctSends() { return clone(ac(load()).acct_sends.slice().sort(function (a, b) { return b.created_at.localeCompare(a.created_at) || b.seq - a.seq; })); }
  function getAcctSend(id) { var e = ac(load()).acct_sends.filter(function (x) { return x.id === id; })[0]; return e ? clone(e) : null; }
  function registerAcctSend(data, actor) {
    if (!isFinActor(actor)) throw fail("unauthorized", "Sem permissão para registrar envios à contabilidade.");
    var d = ac(load()), rows = (data.rows || []).slice(), today = U.todayISO(), seen = {};
    if (!rows.length) throw fail("invalid", "Não há recebimentos para enviar.");
    var map = acctMap();
    rows.forEach(function (r) {
      var f = d.fin.filter(function (x) { return x.id === r.id; })[0];
      if (!f || f.type !== "receita" || f.status !== "pago") throw fail("invalid", "Um dos recebimentos não está mais disponível. Atualize a lista e tente de novo.");
      if (seen[r.id]) throw fail("invalid", "Recebimento repetido na lista.");
      seen[r.id] = true;
      if (map[r.id]) throw fail("sent", "O recebimento de " + (r.name || "paciente") + " já foi enviado no envio nº " + map[r.id].number + ". Atualize a lista.");
    });
    var year = +today.slice(0, 4), seq = (d.acct_seq[year] || 0) + 1; d.acct_seq[year] = seq;
    var snap = rows.map(function (r) { return { id: r.id, date: r.date, category: r.category, name: String(r.name || ""), doc: digits(r.doc), service: String(r.service || ""), method: String(r.method || ""), amount: r2(r.amount), receipt: String(r.receipt || "") }; });
    var e = { id: uid(), seq: seq, year: year, number: year + "/" + ("00" + seq).slice(-3), created_at: new Date().toISOString(), day: today, by: actor.name, from: data.from, to: data.to, label: String(data.label || ""), msg: String(data.msg || "").slice(0, 240),
      count: snap.length, total: r2(snap.reduce(function (t, x) { return t + x.amount; }, 0)), rows: snap, formats: data.format ? [data.format] : [], status: "ativo", undone_at: "", undone_by: "", undo_reason: "" };
    d.acct_sends.push(e); save(); return clone(e);
  }
  function noteAcctFormat(id, format) {
    var e = ac(load()).acct_sends.filter(function (x) { return x.id === id; })[0]; if (!e || e.formats.indexOf(format) > -1) return; e.formats.push(format); save();
  }
  function undoAcctSend(id, reason, actor) {
    if (!isGestor(actor)) throw fail("unauthorized", "Só a médica titular desfaz um envio.");
    reason = String(reason || "").trim(); if (reason.length < 3) throw fail("invalid", "Informe o motivo para desfazer o envio.");
    var e = ac(load()).acct_sends.filter(function (x) { return x.id === id; })[0]; if (!e) throw fail("not_found", "Envio não encontrado.");
    if (e.status !== "ativo") throw fail("invalid", "Este envio já foi desfeito.");
    e.status = "desfeito"; e.undone_at = new Date().toISOString(); e.undone_by = actor.name; e.undo_reason = reason.slice(0, 300); save(); return clone(e);
  }
  function reset() { db = null; store.del(KEY); load(); }

  window.MedDB = {
    load: load, login: login, users: users, saveUser: saveUser, doctors: doctors, doctorName: doctorName,
    rooms: rooms, saveRoom: saveRoom, partners: partners, savePartner: savePartner,
    conflicts: conflicts, bookingsBetween: bookingsBetween, addBookings: addBookings, cancelBooking: cancelBooking, apptsOn: apptsOn,
    CAT_IN: CAT_IN, CAT_OUT: CAT_OUT, METHODS: METHODS, ensureFinance: ensureFinance, paymentOf: paymentOf, savePayment: savePayment, markPaid: markPaid, finBetween: finBetween, saveFin: saveFin, delFin: delFin,
    dayTotals: dayTotals, totalsOf: totalsOf, closingOf: closingOf, listClosings: listClosings, closeDay: closeDay, reopenDay: reopenDay, autoClose: autoClose, pendingReviews: pendingReviews, confer: confer,
    reconOf: reconOf, reconList: reconList, saveRecon: saveRecon, matchStatement: matchStatement, applyStatement: applyStatement, sampleStatement: sampleStatement, closeLogOf: function () { return clone(load().closing_log); },
    receiptSettings: receiptSettings, saveReceiptSettings: saveReceiptSettings, receiptFor: receiptFor, getReceipt: getReceipt, listReceipts: listReceipts, issueReceipt: issueReceipt, cancelReceipt: cancelReceipt, validDoc: validDoc, fmtDoc: fmtDoc, digits: digits, finById: finById,
    acctMap: acctMap, listAcctSends: listAcctSends, getAcctSend: getAcctSend, registerAcctSend: registerAcctSend, noteAcctFormat: noteAcctFormat, undoAcctSend: undoAcctSend,
    mins: mins, hhmm: hhmm, reset: reset, norm: norm
  };
})();
