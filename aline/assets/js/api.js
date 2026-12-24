/* Dra. Aline Souza: camada de dados do agendamento e da área da equipe.
   Dois adaptadores com a mesma interface:
   - "demo": guarda tudo no navegador, com dados fictícios. Serve para testar o fluxo.
   - "supabase": usa o banco real (ver backend/schema.sql). Ativado quando config.js tem URL e chave. */
(function () {
  "use strict";
  var CFG = window.ALINE_CONFIG || {};
  var TZ = "America/Bahia";
  var MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  var DAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  var DAYS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  /* Onde a consulta acontece. Cada praça tem a sua própria agenda semanal (slots[id]).
     São Paulo e Aracaju ficam sem datas por enquanto: a equipe libera os dias em Configurações > Agenda. */
  var UNITS = [
    { id: "salvador", label: "Salvador", modality: "presencial", short: "Presencial", text: "Presencial, em Salvador", ask: "Presencial em Salvador" },
    { id: "sao-paulo", label: "São Paulo", modality: "presencial", short: "Presencial", text: "Presencial, em São Paulo", ask: "Presencial em São Paulo" },
    { id: "aracaju", label: "Aracaju", modality: "presencial", short: "Presencial", text: "Presencial, em Aracaju", ask: "Presencial em Aracaju" },
    { id: "online", label: "Online", modality: "online", short: "Por vídeo", text: "Online, por vídeo", ask: "Consulta online" }
  ];
  function unitOf(id) { for (var i = 0; i < UNITS.length; i++) if (UNITS[i].id === id) return UNITS[i]; return null; }
  /* consultas antigas, sem praça registrada */
  function apptUnit(a) { return (a && a.unit && unitOf(a.unit)) ? a.unit : (a && a.modality === "online" ? "online" : "salvador"); }
  var WEEK_MORNINGS = { "2": ["08:30", "10:30"], "4": ["08:30", "10:30"], "5": ["08:30", "10:30"] };
  var DEFAULT_SETTINGS = {
    slots: { "salvador": WEEK_MORNINGS, "online": WEEK_MORNINGS, "sao-paulo": {}, "aracaju": {} },
    horizon_days: 60,
    min_notice_days: 1
  };

  /* ---------------- utilitários de data e validação ---------------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function parseISO(s) { var p = s.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function toISO(d) { return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function addDays(s, n) { var d = parseISO(s); d.setUTCDate(d.getUTCDate() + n); return toISO(d); }
  function weekday(s) { return parseISO(s).getUTCDay(); }
  function todayISO() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
  }
  function cap(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function fmtLongCap(s) { return cap(fmtLong(s)); }
  function fmtLong(s) { var d = parseISO(s); return DAYS[d.getUTCDay()] + ", " + d.getUTCDate() + " de " + MONTHS[d.getUTCMonth()] + " de " + d.getUTCFullYear(); }
  function fmtShort(s) { var p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function fmtTime(t) { var p = String(t).split(":"); return parseInt(p[0], 10) + "h" + (p[1] && p[1] !== "00" ? p[1] : ""); }
  function normPhone(v) {
    var d = String(v || "").replace(/\D/g, "");
    if ((d.length === 12 || d.length === 13) && d.indexOf("55") === 0) d = d.slice(2);
    return d;
  }
  function fmtPhone(v) {
    var d = normPhone(v);
    if (d.length === 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    if (d.length === 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return v || "";
  }
  /* ---------- lembrete na agenda e mensagens de confirmação ----------
     Opções em config.js (todas opcionais):
       calendars:        ["google"]  (padrão). Para voltar com outras opções: ["google", "outlook", "ics"]; o primeiro vira o botão principal
       calendar_minutes: tempo reservado no evento (padrão 120 = intervalo entre os horários)
       online_link:      link fixo da sala de videochamada (ex.: Google Meet), usado nas consultas online
       clinic_address:   endereço do consultório em Salvador
       addresses:        { "sao-paulo": "...", "aracaju": "..." }  endereços das outras praças, quando houver */
  var CLINIC_ADDR = CFG.clinic_address || "Rua Arthur de Azevedo Machado, 1459, Edifício ITC, sala 2512, STIEP, Salvador-BA, CEP 41770-790";
  var CAL_MIN = CFG.calendar_minutes > 0 ? +CFG.calendar_minutes : 120;
  var CAL_LIST = (CFG.calendars && CFG.calendars.length) ? CFG.calendars.slice() : ["google"];
  var ONLINE_LINK = /^https:\/\//.test(CFG.online_link || "") ? CFG.online_link : "";
  function enc(t) { return encodeURIComponent(t); }
  /* Salvador fica em UTC-3 o ano todo (sem horário de verão) */
  function bahiaToUtc(date, time) { var d = parseISO(date), t = String(time).split(":"); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), +t[0] + 3, +(t[1] || 0))); }
  function icsStamp(dt) { return dt.getUTCFullYear() + pad(dt.getUTCMonth() + 1) + pad(dt.getUTCDate()) + "T" + pad(dt.getUTCHours()) + pad(dt.getUTCMinutes()) + "00Z"; }
  function icsEsc(t) { return String(t).replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  function icsFold(l) { var o = []; while (l.length > 60) { o.push(l.slice(0, 60)); l = " " + l.slice(60); } o.push(l); return o.join("\r\n"); }
  /* ev: { date, time, modality, protocol, confirmed, name } */
  function agenda(ev) {
    var u = unitOf(ev.unit) || unitOf(ev.modality === "online" ? "online" : "salvador");
    var online = u.modality === "online";
    var s = bahiaToUtc(ev.date, ev.time), e = new Date(s.getTime() + CAL_MIN * 60000);
    var title = "Consulta com a Dra. Aline Souza" + (ev.confirmed ? "" : " (a confirmar)");
    var addr = u.id === "salvador" ? CLINIC_ADDR : ((CFG.addresses && CFG.addresses[u.id]) || (u.label + " (a equipe informa o endereço)"));
    var where = online ? (ONLINE_LINK ? "Online: " + ONLINE_LINK : "Consulta online (a equipe envia o link de acesso)") : addr;
    var det = [
      ev.confirmed ? "Consulta confirmada." : "Pedido de consulta feito pelo site. A equipe confirma o horário pelo WhatsApp.",
      ev.protocol ? "Protocolo " + ev.protocol : "",
      online && ONLINE_LINK ? "Link da consulta online: " + ONLINE_LINK : "",
      "Dra. Aline Souza, gastroenterologista, Salvador-BA"
    ].filter(Boolean).join("\n");
    var iso = function (d) { return d.toISOString().replace(".000Z", "Z"); };
    var ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dra. Aline Souza//Agendamento//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      "UID:" + (ev.protocol || icsStamp(s)) + "@alinesouzagastro.com.br", "DTSTAMP:" + icsStamp(new Date()), "DTSTART:" + icsStamp(s), "DTEND:" + icsStamp(e),
      "SUMMARY:" + icsEsc(title), "LOCATION:" + icsEsc(where), "DESCRIPTION:" + icsEsc(det), "STATUS:" + (ev.confirmed ? "CONFIRMED" : "TENTATIVE"),
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc("Consulta amanhã com a Dra. Aline Souza"), "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ].map(icsFold).join("\r\n") + "\r\n";
    return {
      title: title, where: where, online: online, unit: u, onlineLink: ONLINE_LINK, ics: ics, icsName: "consulta-dra-aline-souza.ics",
      google: "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + enc(title) + "&dates=" + icsStamp(s) + "/" + icsStamp(e) + "&details=" + enc(det) + "&location=" + enc(where) + "&ctz=" + enc(TZ),
      outlook: "https://outlook.live.com/calendar/0/deeplink/compose?path=" + enc("/calendar/action/compose") + "&rru=addevent&subject=" + enc(title) + "&startdt=" + enc(iso(s)) + "&enddt=" + enc(iso(e)) + "&body=" + enc(det) + "&location=" + enc(where)
    };
  }
  /* texto da mensagem; from: "patient" (o próprio paciente guarda para si) ou "team" (a equipe envia ao paciente) */
  function agendaMsg(ev, from) {
    var a = agenda(ev), first = String(ev.name || "").split(" ")[0];
    var when = fmtLong(ev.date) + ", às " + fmtTime(ev.time) + " (" + a.unit.text.charAt(0).toLowerCase() + a.unit.text.slice(1) + ")";
    var place = a.online ? (a.onlineLink ? "Link da consulta: " + a.onlineLink : "O link da consulta online é enviado pela equipe.") : "Local: " + a.where;
    var proto = ev.protocol ? "Protocolo " + ev.protocol : "";
    var lines = from === "team"
      ? ["Olá, " + first + "! Aqui é da equipe da Dra. Aline Souza.", "Sua consulta " + (ev.confirmed ? "está confirmada para " : "está reservada para ") + when + ".", place, proto, "Para guardar na sua agenda do Google: " + a.google, "Se precisar mudar o horário, é só responder por aqui."]
      : ["Consulta com a Dra. Aline Souza", when + (ev.confirmed ? "" : ", a confirmar pela equipe"), place, proto, "Adicionar ao Google Agenda: " + a.google];
    return lines.filter(Boolean).join("\n");
  }
  function waHref(phone, text) { return "https://wa.me/55" + normPhone(phone) + (text ? "?text=" + enc(text) : ""); }
  function mailHref(to, subject, text) { return "mailto:" + (to || "") + "?subject=" + enc(subject) + "&body=" + enc(text); }
  function ageFrom(birth) {
    if (!birth) return null;
    var t = parseISO(todayISO()), b = parseISO(birth);
    var a = t.getUTCFullYear() - b.getUTCFullYear();
    if (t.getUTCMonth() < b.getUTCMonth() || (t.getUTCMonth() === b.getUTCMonth() && t.getUTCDate() < b.getUTCDate())) a--;
    return a;
  }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v || ""); }

  /* horários livres de uma data, dado o calendário público */
  function freeSlots(sch, date, today, unit) {
    today = today || todayISO();
    if (date < addDays(today, sch.min_notice_days) || date > addDays(today, sch.horizon_days)) return [];
    if ((sch.blocked || []).indexOf(date) > -1) return [];
    var all = ((sch.slots && sch.slots[unit || "salvador"]) || {})[String(weekday(date))] || [];
    var taken = (sch.taken && sch.taken[date]) || [];
    return all.filter(function (t) { return taken.indexOf(t) < 0; }).sort();
  }

  var ERRORS = {
    invalid_name: "Informe o nome completo.",
    invalid_phone: "Informe um WhatsApp válido, com DDD.",
    invalid_email: "Informe um e-mail válido.",
    invalid_birth: "Informe a data de nascimento.",
    invalid_modality: "Escolha onde prefere ser atendido(a).",
    invalid_unit: "Escolha onde prefere ser atendido(a).",
    consent_required: "Para enviar o pedido, é preciso concordar com o tratamento dos dados.",
    slot_unavailable: "Esse horário acabou de ser reservado. Escolha outro, por favor.",
    rate_limited: "Recebemos pedidos demais deste contato em pouco tempo. Tente de novo mais tarde ou chame no WhatsApp.",
    unauthorized: "Você não tem permissão para esta ação.",
    not_responsible: "Este prontuário é restrito ao médico responsável pelo paciente.",
    attendance_open: "Você já tem um atendimento em andamento. Encerre-o antes de iniciar outro.",
    bad_login: "CRM, nome ou senha incorretos.",
    invalid_credentials: "E-mail ou senha incorretos.",
    not_staff: "Este usuário não tem acesso à área da equipe.",
    file_too_large: "Arquivo grande demais.",
    invalid_file: "Envie um arquivo PDF, JPG, PNG, WEBP ou de texto.",
    invalid_title: "Dê um nome ao exame, com pelo menos 2 letras.",
    invalid_code: "Código incorreto ou vencido. Confira o e-mail ou peça um novo código.",
    portal_unavailable: "Seu acesso à Área do paciente ainda não foi liberado para este e-mail. Fale com a equipe pelo WhatsApp.",
    email_required: "Cadastre um e-mail na ficha antes de liberar o acesso.",
    network: "Não foi possível conectar. Verifique a internet e tente de novo."
  };
  function errMsg(e) {
    var m = (e && (e.code || e.message)) || "";
    for (var k in ERRORS) { if (String(m).indexOf(k) > -1) return ERRORS[k]; }
    return ERRORS.network;
  }
  function fail(code) { var e = new Error(code); e.code = code; return e; }

  function validateRequest(p, sch) {
    if (!p.name || p.name.trim().length < 5 || p.name.trim().indexOf(" ") < 0) return "invalid_name";
    var ph = normPhone(p.whatsapp);
    if (ph.length < 10 || ph.length > 11) return "invalid_phone";
    if (!validEmail(p.email)) return "invalid_email";
    if (!p.birth_date || p.birth_date > todayISO() || p.birth_date < "1900-01-01") return "invalid_birth";
    if (!unitOf(p.unit)) return "invalid_unit";
    if (!p.consent) return "consent_required";
    if (freeSlots(sch, p.date, null, p.unit).indexOf(p.time) < 0) return "slot_unavailable";
    return null;
  }

  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function protocol() {
    var a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "";
    for (var i = 0; i < 5; i++) s += a.charAt(Math.floor(Math.random() * a.length));
    var t = todayISO();
    return "AS-" + t.slice(2, 4) + t.slice(5, 7) + "-" + s;
  }

  /* ---------------- armazenamento do modo demonstração ---------------- */
  var store = (function () {
    var mem = {}, L = null;
    try { var k = "__aline_t"; window.localStorage.setItem(k, "1"); window.localStorage.removeItem(k); L = window.localStorage; } catch (e) { L = null; }
    function readName() { try { if (window.name && window.name.indexOf("ALINEDEMO:") === 0) return JSON.parse(window.name.slice(10)); } catch (e) { } return null; }
    return {
      get: function (key) {
        if (L) { try { return L.getItem(key); } catch (e) { } }
        var o = readName(); if (o && o[key] != null) return o[key];
        return mem[key] == null ? null : mem[key];
      },
      set: function (key, v) {
        if (L) { try { L.setItem(key, v); return; } catch (e) { } }
        var o = readName() || {}; o[key] = v; mem[key] = v;
        try { window.name = "ALINEDEMO:" + JSON.stringify(o); } catch (e) { }
      },
      del: function (key) {
        if (L) { try { L.removeItem(key); } catch (e) { } }
        var o = readName(); if (o) { delete o[key]; try { window.name = "ALINEDEMO:" + JSON.stringify(o); } catch (e) { } }
        delete mem[key];
      }
    };
  })();

  /* ================= adaptador DEMONSTRAÇÃO ================= */
  function demoAdapter() {
    var KEY = "aline_demo_v3", SKEY = "aline_demo_session", PKEY = "aline_demo_patient";
    var db = null;

    function seed() {
      var today = todayISO();
      function nextDays(from, dir, n) {
        var out = [], d = from, g = 0;
        while (out.length < n && g++ < 90) {
          d = addDays(d, dir);
          var w = weekday(d);
          if (w === 2 || w === 4 || w === 5) out.push(d);
        }
        return out;
      }
      var fut = nextDays(today, 1, 8), past = nextDays(today, -1, 6);
      var pats = [
        ["Marina Duarte Pinheiro", "1987-03-14", "71900000001", "marina.exemplo@exemplo.com", "Salvador"],
        ["Carlos Eduardo Lima", "1975-11-02", "71900000002", "carlos.exemplo@exemplo.com", "Lauro de Freitas"],
        ["Fernanda Rocha Almeida", "1992-07-21", "71900000003", "fernanda.exemplo@exemplo.com", "Salvador"],
        ["Paulo Henrique Matos", "1968-01-30", "71900000004", "paulo.exemplo@exemplo.com", "Camaçari"],
        ["Juliana Prado Santana", "1999-09-09", "71900000005", "juliana.exemplo@exemplo.com", "Salvador"],
        ["Roberto Nascimento", "1981-05-18", "71900000006", "roberto.exemplo@exemplo.com", "São Paulo"],
        ["Camila Teixeira Borges", "1990-12-25", "71900000007", "camila.exemplo@exemplo.com", "Salvador"],
        ["Lucas Andrade Freitas", "1985-06-02", "71900000008", "lucas.exemplo@exemplo.com", "Salvador"],
        ["Beatriz Moura Campos", "1996-02-17", "71900000009", "beatriz.exemplo@exemplo.com", "Salvador"],
        ["Antônio Carvalho Neto", "1959-10-11", "71900000010", "antonio.exemplo@exemplo.com", "Simões Filho"],
        ["Helena Vasconcelos", "1978-08-29", "71900000011", "helena.exemplo@exemplo.com", "Salvador"],
        ["Igor Ribeiro Santos", "2001-04-06", "71900000012", "igor.exemplo@exemplo.com", "Salvador"]
      ].map(function (p, i) {
        return { id: uid(), name: p[0], birth_date: p[1], whatsapp: p[2], email: p[3], cpf: "", city: p[4], admin_notes: "", portal_enabled: i < 2, doctor_id: i >= 9 ? "dr-tiago" : "dr-aline", payer: i % 3 === 2 ? "convenio" : "particular", insurance: i % 3 === 2 ? "Plano de saúde (exemplo)" : "", created_at: new Date(Date.now() - 86400000 * 40).toISOString(), consent_at: new Date(Date.now() - 86400000 * 40).toISOString() };
      });
      var P = function (i) { return pats[i].id; };
      var ap = [];
      function add(i, date, time, mod, status, reason, quiz) {
        ap.push({ id: uid(), protocol: protocol(), patient_id: P(i), date: date, time: time, modality: mod, unit: mod === "online" ? "online" : "salvador", status: status, doctor_id: "dr-aline", duration: 45, room_id: mod === "online" ? "" : "sala-1", reason: reason || "", quiz_summary: quiz || "", first_visit: true, created_at: new Date(Date.now() - 86400000 * 3).toISOString() });
      }
      add(0, past[2], "08:30", "presencial", "realizada", "Inchaço e gases depois das refeições, há mais de um ano.");
      add(1, past[1], "10:30", "online", "realizada", "Azia frequente e dor no estômago.");
      add(3, past[0], "08:30", "presencial", "faltou", "Intestino preso há meses.");
      add(0, fut[0], "08:30", "presencial", "confirmada", "Retorno para resultado do teste respiratório.");
      add(2, fut[0], "10:30", "online", "confirmada", "Sintomas que não passam, mesmo com exames normais.", "Mapa de sintomas: queixa principal: sintomas que persistem; há mais de 6 meses; piora com estresse e sono ruim; impacto frequente no dia a dia; já fez exames, com resultado normal; sinais de alerta: nenhum.");
      add(4, fut[1], "08:30", "presencial", "solicitada", "Barriga inchada e intolerância à lactose?", "Mapa de sintomas: queixa principal: barriga inchada e gases; de 1 a 6 meses; piora com algumas refeições; atrapalha às vezes; nunca fez exames; sinais de alerta: nenhum.");
      add(5, fut[2], "10:30", "online", "solicitada", "Quero acompanhamento de doença celíaca.");
      add(6, fut[3], "08:30", "presencial", "solicitada", "Refluxo e queimação há 3 meses.", "Mapa de sintomas: queixa principal: azia e dor no estômago; de 1 a 6 meses; piora com algumas refeições; atrapalha às vezes; nunca fez exames; sinais de alerta: nenhum.");

      /* histórico fictício das últimas 10 semanas e fila de hoje: alimentam os gráficos e o cronômetro da Área médica */
      var seedN = 20261224;
      function rnd() { seedN = (seedN * 1664525 + 1013904223) % 4294967296; return seedN / 4294967296; }
      function pickOf(arr) { return arr[Math.floor(rnd() * arr.length)]; }
      var TIMES = ["08:30", "09:30", "10:30", "11:30", "14:00", "15:00", "16:00"];
      var REASONS = ["Retorno para avaliar a resposta ao tratamento.", "Inchaço e gases depois das refeições.", "Azia frequente.", "Intestino preso há meses.", "Acompanhamento de intolerância alimentar.", "Resultado de exames.", "Dor abdominal que se repete."];
      function atBahia(dateISO, hhmm, plusMin) { var q = hhmm.split(":"); return new Date(Date.UTC(+dateISO.slice(0, 4), +dateISO.slice(5, 7) - 1, +dateISO.slice(8, 10), +q[0] + 3, +q[1] + (plusMin || 0))); }
      function mk(doc, pat, date, time, status, opts) {
        opts = opts || {};
        var rec = { id: uid(), protocol: protocol(), patient_id: pat.id, date: date, time: time, modality: "presencial", unit: "salvador", status: status, doctor_id: doc, duration: doc === "dr-aline" ? 45 : 30, room_id: doc === "dr-aline" ? "sala-1" : "sala-2", reason: pickOf(REASONS), quiz_summary: "", first_visit: rnd() < 0.3, created_at: new Date(Date.now() - 86400000 * 6).toISOString() };
        if (opts.wait != null) rec.checked_in_at = atBahia(date, time, -opts.wait).toISOString();
        if (opts.start != null) rec.started_at = atBahia(date, time, opts.start).toISOString();
        if (opts.dur != null) rec.ended_at = new Date(Date.parse(rec.started_at) + opts.dur * 60000).toISOString();
        ap.push(rec); return rec;
      }
      ap.forEach(function (a) {
        if (a.status === "realizada" && !a.started_at) { a.checked_in_at = atBahia(a.date, a.time, -8).toISOString(); a.started_at = atBahia(a.date, a.time, 3).toISOString(); a.ended_at = new Date(Date.parse(a.started_at) + 41 * 60000).toISOString(); }
      });
      for (var back = 1; back <= 70; back++) {
        var dd = addDays(today, -back), wd = weekday(dd);
        if (wd === 0 || wd === 6) continue;
        [["dr-aline", 4], ["dr-tiago", 2]].forEach(function (cfg) {
          var n = Math.round(cfg[1] * (0.6 + rnd() * 0.9)), used = {}, mine = pats.filter(function (p) { return p.doctor_id === cfg[0]; });
          for (var k = 0; k < n; k++) {
            var tm = pickOf(TIMES); if (used[tm]) continue; used[tm] = 1;
            var r = rnd(), st = r < 0.82 ? "realizada" : (r < 0.92 ? "faltou" : "cancelada");
            if (st === "realizada") mk(cfg[0], pickOf(mine), dd, tm, st, { wait: 4 + Math.round(rnd() * 12), start: Math.round(rnd() * 8), dur: Math.max(12, Math.round((cfg[0] === "dr-aline" ? 42 : 26) + (rnd() - 0.5) * 24)) });
            else mk(cfg[0], pickOf(mine), dd, tm, st);
          }
        });
      }
      var wdT = weekday(today);
      if (wdT >= 1 && wdT <= 5) {
        var nowMin = new Date().getUTCHours() * 60 + new Date().getUTCMinutes() - 180;   // horário de Salvador (UTC-3)
        mk("dr-aline", pats[0], today, "08:30", "realizada", { wait: 6, start: 2, dur: 38 });
        var w1 = mk("dr-aline", pats[2], today, "09:30", "aguardando"); w1.checked_in_at = new Date(Date.now() - 14 * 60000).toISOString();
        mk("dr-aline", pats[4], today, "11:00", "confirmada");
        mk("dr-aline", pats[7], today, "14:00", "confirmada");
        mk("dr-aline", pats[8], today, "15:30", "solicitada");
        var w2 = mk("dr-tiago", pats[9], today, "09:00", "atendimento"); w2.checked_in_at = new Date(Date.now() - 31 * 60000).toISOString(); w2.started_at = new Date(Date.now() - 17 * 60000).toISOString();
        mk("dr-tiago", pats[10], today, "10:00", "confirmada");
      }
      var reports = [
        { id: uid(), patient_id: P(0), kind: "Relatório médico", title: "Relatório de acompanhamento (exemplo)", body: "Paciente em acompanhamento por distensão abdominal e flatulência pós-prandial. Realizado teste respiratório, com orientações e plano de seguimento definidos em consulta.\n(Texto fictício de demonstração.)", author_name: "Dra. Aline Souza", author_crm: "CRM 24197 BA", created_at: new Date(Date.now() - 86400000 * 5).toISOString() }
      ];
      var notes = [
        { id: uid(), patient_id: P(0), body: "Queixa de distensão abdominal pós-prandial e flatulência. Hábito intestinal irregular. Solicitado teste respiratório. (Anotação fictícia de demonstração.)", author_name: "Dra. Aline Souza", created_at: new Date(Date.now() - 86400000 * 12).toISOString() },
        { id: uid(), patient_id: P(1), body: "Azia diária, melhora parcial com medicação. Orientações dietéticas e reavaliação. (Anotação fictícia de demonstração.)", author_name: "Dra. Aline Souza", created_at: new Date(Date.now() - 86400000 * 9).toISOString() }
      ];
      function txt(t) { return "data:text/plain;charset=utf-8," + encodeURIComponent(t); }
      var laudo = "LAUDO DE EXEMPLO (FICTÍCIO)\nTeste respiratório de hidrogênio, metano e sulfeto de hidrogênio.\nPaciente: Marina Duarte Pinheiro (dados fictícios).\nEste documento existe apenas para demonstrar o arquivo de laudos.";
      var sangue = "RESULTADO DE EXEMPLO (FICTÍCIO)\nHemograma completo e ferritina.\nPaciente: Marina Duarte Pinheiro (dados fictícios).\nEste documento ainda não foi liberado ao paciente: só a equipe o vê.";
      var orient = "ORIENTAÇÕES DE EXEMPLO (FICTÍCIAS)\nPreparo para o teste respiratório: jejum, dieta do dia anterior e cuidados com medicamentos, conforme combinado na consulta.\nTexto de demonstração.";
      function doc(i, title, kind, name, text, visible, days) {
        return { id: uid(), patient_id: P(i), title: title, kind: kind, file_name: name, mime: "text/plain", size: text.length, origin: "equipe", visible_to_patient: visible, created_at: new Date(Date.now() - 86400000 * days).toISOString(), created_by: "Dra. Aline Souza", data: txt(text) };
      }
      var docs = [
        doc(0, "Laudo do teste respiratório (exemplo)", "Laudo", "laudo-exemplo.txt", laudo, true, 5),
        doc(0, "Orientações de preparo (exemplo)", "Orientação", "orientacoes-exemplo.txt", orient, true, 6),
        doc(0, "Hemograma e ferritina (exemplo)", "Exame", "hemograma-exemplo.txt", sangue, false, 2)
      ];
      return {
        v: 5, settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), blocked: [], patients: pats, appointments: ap, notes: notes, reports: reports, documents: docs,
        audit: [{ id: uid(), at: new Date().toISOString(), actor_name: "Sistema", action: "demonstração iniciada", entity: "sistema", entity_id: "", detail: "Dados fictícios carregados." }]
      };
    }
    function load() {
      if (db) return db;
      try { var s = store.get(KEY); if (s) db = JSON.parse(s); } catch (e) { db = null; }
      if (!db || db.v !== 5) { db = seed(); persist(); }
      return db;
    }
    function persist() { store.set(KEY, JSON.stringify(db)); }
    function me() { try { return JSON.parse(store.get(SKEY) || "null"); } catch (e) { return null; } }
    function pme() { try { return JSON.parse(store.get(PKEY) || "null"); } catch (e) { return null; } }
    function pPatient() {
      var s = pme(); if (!s) throw fail("unauthorized");
      var p = load().patients.filter(function (x) { return x.id === s.patient_id; })[0];
      if (!p || !p.portal_enabled || String(p.email || "").toLowerCase() !== s.email) { store.del(PKEY); throw fail("portal_unavailable"); }
      return p;
    }
    function need(role) { var u = me(); if (!u) throw fail("unauthorized"); if (role && u.role !== role) throw fail("unauthorized"); return u; }
    function log(action, entity, id, detail) {
      var u = me();
      load().audit.unshift({ id: uid(), at: new Date().toISOString(), actor_name: u ? u.name : (pme() ? "Paciente (portal)" : "Paciente (site)"), action: action, entity: entity, entity_id: id || "", detail: detail || "" });
      if (db.audit.length > 300) db.audit.length = 300;
    }
    function pubSchedule() {
      var d = load(), taken = {};
      d.appointments.forEach(function (a) {
        if (LIVE.indexOf(a.status) > -1 && (a.doctor_id || "dr-aline") === "dr-aline") (taken[a.date] = taken[a.date] || []).push(a.time);
      });
      return { slots: d.settings.slots, horizon_days: d.settings.horizon_days, min_notice_days: d.settings.min_notice_days, blocked: d.blocked.map(function (b) { return b.date; }), taken: taken };
    }
    function patientOf(a) { var p = load().patients.filter(function (x) { return x.id === a.patient_id; })[0]; return p ? { id: p.id, name: p.name, whatsapp: p.whatsapp, email: p.email } : null; }
    function withPatient(a) { var c = JSON.parse(JSON.stringify(a)); c.patient = patientOf(a); return c; }
    var LIVE = ["solicitada", "confirmada", "aguardando", "atendimento"];
    function slotFree(date, time, exceptId, doctorId) {
      var doc = doctorId || "dr-aline";
      return !load().appointments.some(function (a) { return a.id !== exceptId && a.date === date && a.time === time && LIVE.indexOf(a.status) > -1 && (a.doctor_id || "dr-aline") === doc; });
    }
    function isDocU(u) { return !!u && (u.role === "medico" || u.role === "medica"); }
    function docIdOf(u) { return u.doctor_id || "dr-aline"; }
    /* a médica titular (responsável pelo consultório) enxerga todos; médicos parceiros, só os próprios */
    function restricted(u) { return isDocU(u) && !u.admin; }
    function ownsPatient(u, p) { return !restricted(u) || (p.doctor_id || "dr-aline") === docIdOf(u); }
    function patientById(id) { return load().patients.filter(function (x) { return x.id === id; })[0]; }
    function needResponsible(pid) {
      var u = need(); if (!isDocU(u)) throw fail("unauthorized");
      var p = patientById(pid); if (!p) throw fail("not_found");
      if (!ownsPatient(u, p)) throw fail("not_responsible");
      return u;
    }
    function who(u) { return String(u.name || "").replace(" (demonstração)", ""); }
    var ok = function (v) { return Promise.resolve(v); };
    var bad = function (e) { return Promise.reject(e); };
    function guard(fn) { try { return ok(fn()); } catch (e) { return bad(e); } }

    return {
      mode: "demo",
      getSchedule: function () { return ok(pubSchedule()); },
      requestAppointment: function (p) {
        return guard(function () {
          var d = load();
          if (p.website) return { protocol: protocol(), date: p.date, time: p.time };   // honeypot: finge sucesso
          var code = validateRequest(p, pubSchedule());
          if (code) throw fail(code);
          var ph = normPhone(p.whatsapp), pat = d.patients.filter(function (x) { return normPhone(x.whatsapp) === ph; })[0];
          var recent = d.appointments.filter(function (a) { return pat && a.patient_id === pat.id && (Date.now() - Date.parse(a.created_at)) < 86400000; }).length;
          if (recent >= 3) throw fail("rate_limited");
          if (!pat) {
            pat = { id: uid(), name: p.name.trim(), birth_date: p.birth_date, whatsapp: ph, email: p.email.trim(), cpf: "", city: "", admin_notes: "", doctor_id: "dr-aline", payer: "particular", insurance: "", created_at: new Date().toISOString(), consent_at: new Date().toISOString() };
            d.patients.push(pat);
          }
          var a = { id: uid(), protocol: protocol(), patient_id: pat.id, date: p.date, time: p.time, modality: unitOf(p.unit).modality, unit: p.unit, status: "solicitada", doctor_id: "dr-aline", duration: 45, room_id: p.unit === "salvador" ? "sala-1" : "", reason: (p.reason || "").slice(0, 1000), quiz_summary: (p.quiz_summary || "").slice(0, 3000), first_visit: p.first_visit !== false, created_at: new Date().toISOString() };
          d.appointments.push(a);
          log("pedido de consulta", "consulta", a.id, a.protocol);
          persist();
          return { protocol: a.protocol, date: a.date, time: a.time, unit: a.unit };
        });
      },
      /* equipe */
      session: function () { return ok(me()); },
      signIn: function (email, pass, role, prof) {
        return guard(function () {
          load();
          var u = prof ? { id: prof.id, name: prof.name, role: prof.role, email: prof.email || "", doctor_id: prof.doctor_id || null, crm: prof.crm || "", admin: !!prof.admin }
            : (role === "secretaria" ? { name: "Secretaria (demonstração)", role: "secretaria", email: "secretaria@demo" } : { name: "Dra. Aline Souza (demonstração)", role: "medica", email: "medica@demo" });
          store.set(SKEY, JSON.stringify(u)); log("entrou no sistema", "sessão", "", u.role); persist(); return u;
        });
      },
      signOut: function () { store.del(SKEY); return ok(true); },
      listAppointments: function (f) {
        return guard(function () {
          var u = need(); f = f || {};
          return load().appointments.filter(function (a) {
            var dd = a.doctor_id || "dr-aline";
            return (!f.from || a.date >= f.from) && (!f.to || a.date <= f.to) && (!f.status || a.status === f.status) && (!f.patient_id || a.patient_id === f.patient_id)
              && (!f.doctor_id || dd === f.doctor_id) && (!restricted(u) || dd === docIdOf(u));
          }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }).map(withPatient);
        });
      },
      updateAppointment: function (id, patch) {
        return guard(function () {
          var u = need(), a = load().appointments.filter(function (x) { return x.id === id; })[0]; if (!a) throw fail("not_found");
          var cur = a.doctor_id || "dr-aline";
          if (restricted(u) && cur !== docIdOf(u)) throw fail("unauthorized");
          var doc = patch.doctor_id || cur;
          if (patch.date || patch.time || patch.doctor_id) {
            if (!slotFree(patch.date || a.date, patch.time || a.time, id, doc)) throw fail("slot_unavailable");
          }
          if (patch.status && LIVE.indexOf(patch.status) > -1 && LIVE.indexOf(a.status) < 0 && !slotFree(a.date, a.time, id, doc)) throw fail("slot_unavailable");
          var now = new Date().toISOString();
          if (patch.status === "atendimento") {
            if (!isDocU(u) || cur !== docIdOf(u)) throw fail("unauthorized");
            if (load().appointments.some(function (x) { return x.id !== id && x.status === "atendimento" && (x.doctor_id || "dr-aline") === cur; })) throw fail("attendance_open");
            if (!a.checked_in_at) a.checked_in_at = now;
            a.started_at = now; a.ended_at = null;
          }
          if (patch.status === "aguardando" && !a.checked_in_at) a.checked_in_at = now;
          if (patch.status === "realizada" && a.started_at && !a.ended_at) { if (!isDocU(u) || cur !== docIdOf(u)) throw fail("unauthorized"); a.ended_at = now; }
          ["status", "date", "time", "unit", "reason", "doctor_id", "room_id", "duration"].forEach(function (k) { if (patch[k] != null) a[k] = patch[k]; });
          if (patch.unit && unitOf(patch.unit)) a.modality = unitOf(patch.unit).modality;
          log("consulta atualizada", "consulta", id, (patch.status ? "status: " + patch.status : "dados alterados"));
          persist(); return withPatient(a);
        });
      },
      createAppointment: function (p) {
        return guard(function () {
          var u = need(), pat = patientById(p.patient_id); if (!pat) throw fail("not_found");
          var doc = p.doctor_id || (isDocU(u) ? docIdOf(u) : (pat.doctor_id || "dr-aline"));
          if (restricted(u) && (doc !== docIdOf(u) || !ownsPatient(u, pat))) throw fail("unauthorized");
          if (!slotFree(p.date, p.time, null, doc)) throw fail("slot_unavailable");
          var a = { id: uid(), protocol: protocol(), patient_id: p.patient_id, date: p.date, time: p.time, modality: (unitOf(p.unit) || unitOf("salvador")).modality, unit: unitOf(p.unit) ? p.unit : "salvador", status: p.status || "confirmada", doctor_id: doc, room_id: p.room_id || "", duration: p.duration || 45, reason: p.reason || "", quiz_summary: "", first_visit: p.first_visit != null ? !!p.first_visit : false, created_at: new Date().toISOString() };
          load().appointments.push(a); log("consulta criada pela equipe", "consulta", a.id, a.protocol); persist(); return withPatient(a);
        });
      },
      listPatients: function (q) {
        return guard(function () {
          var u = need(), d = load(), s = String(q || "").toLowerCase().trim(), n = normPhone(q);
          return d.patients.filter(function (p) { return ownsPatient(u, p) && (!s || p.name.toLowerCase().indexOf(s) > -1 || (n && normPhone(p.whatsapp).indexOf(n) > -1) || (p.email || "").toLowerCase().indexOf(s) > -1); })
            .map(function (p) {
              var mine = d.appointments.filter(function (a) { return a.patient_id === p.id; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
              var c = JSON.parse(JSON.stringify(p)); c.appointments_count = mine.length;
              c.last_date = (mine.filter(function (a) { return a.status === "realizada"; })[0] || {}).date || "";
              return c;
            }).sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR"); });
        });
      },
      getPatient: function (id) {
        return guard(function () {
          var u = need(), p = patientById(id); if (!p) throw fail("not_found");
          if (!ownsPatient(u, p)) throw fail("not_responsible");
          log("abriu a ficha", "paciente", id, ""); persist(); return JSON.parse(JSON.stringify(p));
        });
      },
      savePatient: function (p) {
        return guard(function () {
          var u = need(), d = load(), x;
          if (p.id) { x = patientById(p.id); if (!x) throw fail("not_found"); if (!ownsPatient(u, x)) throw fail("not_responsible"); }
          else { x = { id: uid(), created_at: new Date().toISOString(), consent_at: null, doctor_id: isDocU(u) ? docIdOf(u) : "dr-aline", payer: "particular", insurance: "" }; d.patients.push(x); }
          ["name", "birth_date", "whatsapp", "email", "cpf", "city", "admin_notes", "doctor_id", "payer", "insurance"].forEach(function (k) { if (p[k] != null) x[k] = p[k]; });
          x.whatsapp = normPhone(x.whatsapp);
          log(p.id ? "ficha atualizada" : "paciente cadastrado", "paciente", x.id, ""); persist(); return JSON.parse(JSON.stringify(x));
        });
      },
      listNotes: function (pid) {
        return guard(function () {
          needResponsible(pid); log("abriu o prontuário", "paciente", pid, ""); persist();
          return load().notes.filter(function (n) { return n.patient_id === pid; }).sort(function (a, b) { return b.created_at.localeCompare(a.created_at); });
        });
      },
      addNote: function (pid, body) {
        return guard(function () {
          var u = needResponsible(pid); if (!body || !body.trim()) throw fail("invalid_note");
          var n = { id: uid(), patient_id: pid, body: body.trim(), author_name: who(u), created_at: new Date().toISOString() };
          load().notes.push(n); log("anotação clínica adicionada", "paciente", pid, ""); persist(); return n;
        });
      },
      listReports: function (pid) {
        return guard(function () {
          needResponsible(pid);
          return (load().reports || []).filter(function (n) { return n.patient_id === pid; }).sort(function (a, b) { return b.created_at.localeCompare(a.created_at); });
        });
      },
      addReport: function (pid, r) {
        return guard(function () {
          var u = needResponsible(pid); if (!r || !r.body || !r.body.trim() || !r.title || !r.title.trim()) throw fail("invalid_note");
          var d = load(); d.reports = d.reports || [];
          var x = { id: uid(), patient_id: pid, kind: r.kind || "Relatório médico", title: r.title.trim().slice(0, 120), body: r.body.trim(), author_name: who(u), author_crm: u.crm || "", created_at: new Date().toISOString() };
          d.reports.push(x); log("documento médico emitido", "paciente", pid, x.kind); persist(); return x;
        });
      },
      listDocuments: function (pid) { return guard(function () { var u = need(), pt = patientById(pid); if (pt && !ownsPatient(u, pt)) throw fail("not_responsible"); return load().documents.filter(function (x) { return x.patient_id === pid; }).map(function (x) { var c = Object.assign({}, x); delete c.data; return c; }).sort(function (a, b) { return b.created_at.localeCompare(a.created_at); }); }); },
      uploadDocument: function (pid, file, meta) {
        return new Promise(function (resolve, reject) {
          try { var u0 = need(), pt0 = patientById(pid); if (pt0 && !ownsPatient(u0, pt0)) throw fail("not_responsible"); } catch (e) { return reject(e); }
          if (file.size > 600 * 1024) return reject(fail("file_too_large"));
          var r = new FileReader();
          r.onload = function () {
            var u = me(), x = { id: uid(), patient_id: pid, title: meta.title || file.name, kind: meta.kind || "Laudo", file_name: file.name, mime: file.type || "application/octet-stream", size: file.size, origin: "equipe", visible_to_patient: !!meta.visible && isDocU(u), created_at: new Date().toISOString(), created_by: who(u), data: r.result };
            load().documents.push(x); log("documento anexado", "paciente", pid, x.kind); persist(); var c = Object.assign({}, x); delete c.data; resolve(c);
          };
          r.onerror = function () { reject(fail("network")); };
          r.readAsDataURL(file);
        });
      },
      getDocumentView: function (doc) {
        return guard(function () {
          var u1 = need(), x = load().documents.filter(function (y) { return y.id === doc.id; })[0]; if (!x) throw fail("not_found");
          var pt1 = patientById(x.patient_id); if (pt1 && !ownsPatient(u1, pt1)) throw fail("not_responsible");
          log("abriu documento", "paciente", x.patient_id, x.kind); persist();
          var text = null;
          if (/^text\//.test(x.mime)) {
            try {
              var i = x.data.indexOf(","), head = x.data.slice(0, i), payload = x.data.slice(i + 1);
              text = /;base64$/.test(head) ? new TextDecoder("utf-8").decode(Uint8Array.from(atob(payload), function (c) { return c.charCodeAt(0); })) : decodeURIComponent(payload);
            } catch (e) { text = null; }
          }
          return { url: x.data, mime: x.mime, text: text, name: x.file_name };
        });
      },
      deleteDocument: function (doc) { return guard(function () { needResponsible(doc.patient_id); var d = load(); d.documents = d.documents.filter(function (x) { return x.id !== doc.id; }); log("documento removido", "paciente", doc.patient_id, doc.kind); persist(); return true; }); },
      setDocumentVisibility: function (doc, visible) {
        return guard(function () {
          var xd = load().documents.filter(function (y) { return y.id === doc.id; })[0]; if (!xd) throw fail("not_found"); needResponsible(xd.patient_id); var x = xd;
          x.visible_to_patient = !!visible; log(visible ? "documento liberado ao paciente" : "documento ocultado do paciente", "documento", x.id, ""); persist(); return true;
        });
      },
      setPortalAccess: function (pid, enabled) {
        return guard(function () {
          need(); var p = load().patients.filter(function (y) { return y.id === pid; })[0]; if (!p) throw fail("not_found");
          if (enabled && !validEmail(p.email)) throw fail("email_required");
          p.portal_enabled = !!enabled; log(enabled ? "acesso do paciente liberado" : "acesso do paciente suspenso", "paciente", pid, ""); persist(); return true;
        });
      },
      /* Área do paciente (demonstração: o código é sempre 123456) */
      patientSession: function () { return guard(function () { try { var p = pPatient(); return { email: p.email, name: p.name }; } catch (e) { return null; } }); },
      patientRequestCode: function (email) { return guard(function () { if (!validEmail(email)) throw fail("invalid_email"); return { sent: true }; }); },
      patientVerifyCode: function (email, code) {
        return guard(function () {
          var em = String(email || "").trim().toLowerCase();
          if (String(code || "").replace(/\s/g, "") !== "123456") throw fail("invalid_code");
          var p = load().patients.filter(function (x) { return String(x.email || "").toLowerCase() === em && x.portal_enabled; })[0];
          if (!p) throw fail("portal_unavailable");
          store.set(PKEY, JSON.stringify({ patient_id: p.id, email: em })); log("entrou na área do paciente", "paciente", p.id, ""); persist();
          return { email: p.email, name: p.name };
        });
      },
      patientSignOut: function () { store.del(PKEY); return ok(true); },
      portalOverview: function () {
        return guard(function () {
          var p = pPatient(), d = load();
          return {
            patient: { id: p.id, name: p.name, email: p.email, whatsapp: p.whatsapp, birth_date: p.birth_date },
            appointments: d.appointments.filter(function (a) { return a.patient_id === p.id; }).sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); })
              .map(function (a) { return { id: a.id, protocol: a.protocol, date: a.date, time: a.time, modality: a.modality, unit: apptUnit(a), status: a.status }; }),
            documents: d.documents.filter(function (x) { return x.patient_id === p.id && x.visible_to_patient; }).sort(function (a, b) { return b.created_at.localeCompare(a.created_at); })
              .map(function (x) { var c = Object.assign({}, x); delete c.data; return c; })
          };
        });
      },
      portalDocumentView: function (doc) {
        return guard(function () {
          var p = pPatient(), x = load().documents.filter(function (y) { return y.id === doc.id && y.patient_id === p.id && y.visible_to_patient; })[0]; if (!x) throw fail("not_found");
          log("abriu documento", "paciente", p.id, x.kind); persist();
          var text = null;
          if (/^text\//.test(x.mime)) { try { var i = x.data.indexOf(","); text = decodeURIComponent(x.data.slice(i + 1)); } catch (e) { text = null; } }
          return { url: x.data, mime: x.mime, text: text, name: x.file_name };
        });
      },
      portalUpload: function (pid, file, meta) {
        return new Promise(function (resolve, reject) {
          var p; try { p = pPatient(); } catch (e) { return reject(e); }
          if (!meta.title || meta.title.trim().length < 2) return reject(fail("invalid_title"));
          if (["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"].indexOf(file.type) < 0) return reject(fail("invalid_file"));
          if (file.size > 600 * 1024) return reject(fail("file_too_large"));
          var r = new FileReader();
          r.onload = function () {
            var x = { id: uid(), patient_id: p.id, title: meta.title.trim().slice(0, 120), kind: meta.kind || "Exame", file_name: file.name, mime: file.type, size: file.size, origin: "paciente", visible_to_patient: true, created_at: new Date().toISOString(), created_by: "Paciente", data: r.result };
            load().documents.push(x); log("exame enviado pelo paciente", "paciente", p.id, x.kind); persist(); var c = Object.assign({}, x); delete c.data; resolve(c);
          };
          r.onerror = function () { reject(fail("network")); };
          r.readAsDataURL(file);
        });
      },
      getSettings: function () { return guard(function () { need(); var d = load(); return { settings: JSON.parse(JSON.stringify(d.settings)), blocked: JSON.parse(JSON.stringify(d.blocked)) }; }); },
      saveSettings: function (s) { return guard(function () { need(); load().settings = { slots: s.slots, horizon_days: s.horizon_days, min_notice_days: s.min_notice_days }; log("agenda configurada", "configurações", "", ""); persist(); return true; }); },
      addBlocked: function (date, reason) { return guard(function () { need(); var d = load(); if (!d.blocked.some(function (b) { return b.date === date; })) d.blocked.push({ date: date, reason: reason || "" }); log("data bloqueada", "configurações", date, reason || ""); persist(); return true; }); },
      removeBlocked: function (date) { return guard(function () { need(); var d = load(); d.blocked = d.blocked.filter(function (b) { return b.date !== date; }); log("data liberada", "configurações", date, ""); persist(); return true; }); },
      listAudit: function () { return guard(function () { var u = need(); if (!u.admin) throw fail("unauthorized"); return load().audit.slice(0, 200); }); },
      resetDemo: function () { db = null; store.del(KEY); load(); return ok(true); }
    };
  }

  /* ================= adaptador SUPABASE ================= */
  function supabaseAdapter() {
    var client = null, profile = null, ready = null;
    function init() {
      if (ready) return ready;
      ready = new Promise(function (resolve, reject) {
        function go() {
          try {
            client = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
            resolve(client);
          } catch (e) { reject(e); }
        }
        if (window.supabase && window.supabase.createClient) return go();
        var s = document.createElement("script");
        var base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/api\.js.*$/, "") : "assets/js/";
        s.src = base + "vendor/supabase.js";
        s.onload = go; s.onerror = function () { reject(fail("network")); };
        document.head.appendChild(s);
      });
      return ready;
    }
    function q(fn) {
      return init().then(function (c) { return fn(c); }).then(function (r) {
        if (r && r.error) { var e = new Error(r.error.message || "erro"); e.code = r.error.message || r.error.code; throw e; }
        return r && r.data !== undefined ? r.data : r;
      });
    }
    function loadProfile(c) {
      return c.auth.getSession().then(function (r) {
        var s = r.data && r.data.session; if (!s) { profile = null; return null; }
        return c.from("staff").select("name,role,active").eq("user_id", s.user.id).maybeSingle().then(function (x) {
          if (x.error || !x.data || !x.data.active) { profile = null; return null; }
          profile = { name: x.data.name, role: x.data.role, email: s.user.email, id: s.user.id };
          return profile;
        });
      });
    }
    var APPT_SEL = "id,protocol,patient_id,date,time,modality,unit,status,reason,quiz_summary,first_visit,created_at,patient:patients(id,name,whatsapp,email)";
    return {
      mode: "supabase",
      getSchedule: function () { return q(function (c) { return c.rpc("get_public_schedule"); }); },
      requestAppointment: function (p) {
        return q(function (c) {
          return c.rpc("request_appointment", {
            p_name: p.name, p_whatsapp: normPhone(p.whatsapp), p_email: p.email, p_birth: p.birth_date, p_unit: p.unit,
            p_reason: p.reason || "", p_quiz: p.quiz_summary || "", p_date: p.date, p_time: p.time, p_consent: !!p.consent,
            p_first_visit: p.first_visit !== false, p_hp: p.website || ""
          });
        });
      },
      session: function () { return init().then(loadProfile); },
      signIn: function (email, pass) {
        return init().then(function (c) {
          return c.auth.signInWithPassword({ email: email, password: pass }).then(function (r) {
            if (r.error) throw fail("invalid_credentials");
            return loadProfile(c).then(function (p) { if (!p) return c.auth.signOut().then(function () { throw fail("not_staff"); }); return p; });
          });
        });
      },
      signOut: function () { return init().then(function (c) { profile = null; return c.auth.signOut(); }); },
      listAppointments: function (f) {
        f = f || {};
        return q(function (c) {
          var r = c.from("appointments").select(APPT_SEL).order("date").order("time");
          if (f.from) r = r.gte("date", f.from); if (f.to) r = r.lte("date", f.to);
          if (f.status) r = r.eq("status", f.status); if (f.patient_id) r = r.eq("patient_id", f.patient_id);
          return r;
        });
      },
      updateAppointment: function (id, patch) {
        var u = {}; ["status", "date", "time", "unit", "reason"].forEach(function (k) { if (patch[k] != null) u[k] = patch[k]; });
        if (u.unit && unitOf(u.unit)) u.modality = unitOf(u.unit).modality;
        return q(function (c) { return c.from("appointments").update(u).eq("id", id).select(APPT_SEL).single(); }).catch(function (e) {
          if (/duplicate|unique|23505/i.test(e.message)) throw fail("slot_unavailable"); throw e;
        });
      },
      createAppointment: function (p) {
        return q(function (c) { return c.from("appointments").insert({ patient_id: p.patient_id, date: p.date, time: p.time, modality: (unitOf(p.unit) || unitOf("salvador")).modality, unit: unitOf(p.unit) ? p.unit : "salvador", status: p.status || "confirmada", reason: p.reason || "", first_visit: false }).select(APPT_SEL).single(); }).catch(function (e) {
          if (/duplicate|unique|23505/i.test(e.message)) throw fail("slot_unavailable"); throw e;
        });
      },
      listPatients: function (s) {
        return q(function (c) {
          var r = c.from("patients").select("id,name,birth_date,whatsapp,email,city,portal_enabled,created_at,appointments(id,date,status)").order("name").limit(500);
          s = String(s || "").trim();
          if (s) { var n = normPhone(s), safe = s.replace(/[%,()]/g, " "); r = r.or("name.ilike.%" + safe + "%,email.ilike.%" + safe + "%" + (n ? ",whatsapp.ilike.%" + n + "%" : "")); }
          return r;
        }).then(function (rows) {
          return rows.map(function (p) {
            var done = (p.appointments || []).filter(function (a) { return a.status === "realizada"; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
            p.appointments_count = (p.appointments || []).length; p.last_date = done[0] ? done[0].date : ""; delete p.appointments; return p;
          });
        });
      },
      getPatient: function (id) { return q(function (c) { return c.from("patients").select("*").eq("id", id).single(); }); },
      savePatient: function (p) {
        var row = { name: p.name, birth_date: p.birth_date || null, whatsapp: normPhone(p.whatsapp), email: p.email || null, cpf: p.cpf || null, city: p.city || null, admin_notes: p.admin_notes || null };
        return q(function (c) { return p.id ? c.from("patients").update(row).eq("id", p.id).select("*").single() : c.from("patients").insert(row).select("*").single(); });
      },
      listNotes: function (pid) { return q(function (c) { return c.from("patient_notes").select("id,patient_id,body,author_name,created_at").eq("patient_id", pid).order("created_at", { ascending: false }); }); },
      addNote: function (pid, body) { return q(function (c) { return c.from("patient_notes").insert({ patient_id: pid, body: body.trim(), author_name: profile ? profile.name : "" }).select("*").single(); }); },
      listDocuments: function (pid) { return q(function (c) { return c.from("documents").select("id,patient_id,title,kind,file_name,mime,size,path,origin,visible_to_patient,created_at,created_by").eq("patient_id", pid).order("created_at", { ascending: false }); }); },
      uploadDocument: function (pid, file, meta) {
        if (file.size > 10 * 1024 * 1024) return Promise.reject(fail("file_too_large"));
        var safe = file.name.replace(/[^\w.\-]+/g, "_"), path = "patients/" + pid + "/" + Date.now() + "-" + safe;
        return init().then(function (c) {
          return c.storage.from("laudos").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false }).then(function (r) {
            if (r.error) throw new Error(r.error.message);
            return c.from("documents").insert({ patient_id: pid, title: meta.title || file.name, kind: meta.kind || "Laudo", file_name: file.name, mime: file.type || "application/octet-stream", size: file.size, path: path, created_by: profile ? profile.name : "", visible_to_patient: !!meta.visible && !!profile && profile.role === "medica" }).select("*").single();
          }).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
        });
      },
      getDocumentView: function (doc) {
        return init().then(function (c) { return c.storage.from("laudos").createSignedUrl(doc.path, 120); }).then(function (r) {
          if (r.error) throw new Error(r.error.message); return { url: r.data.signedUrl, mime: doc.mime, text: null, name: doc.file_name };
        });
      },
      deleteDocument: function (doc) {
        return init().then(function (c) { return c.storage.from("laudos").remove([doc.path]).then(function () { return c.from("documents").delete().eq("id", doc.id); }); }).then(function (r) { if (r && r.error) throw new Error(r.error.message); return true; });
      },
      setDocumentVisibility: function (doc, visible) {
        return q(function (c) { return c.from("documents").update({ visible_to_patient: !!visible }).eq("id", doc.id).select("id"); }).then(function (rows) {
          if (!rows || !rows.length) throw fail("unauthorized"); return true;
        });
      },
      setPortalAccess: function (pid, enabled) {
        return q(function (c) { return c.from("patients").update({ portal_enabled: !!enabled }).eq("id", pid).select("id"); }).then(function (rows) {
          if (!rows || !rows.length) throw fail("unauthorized"); return true;
        });
      },
      /* Área do paciente: login por código enviado ao e-mail; depois, portal_claim() liga o login à ficha liberada */
      patientSession: function () {
        return init().then(function (c) {
          return c.auth.getSession().then(function (r) {
            var s = r.data && r.data.session; if (!s) return null;
            return c.rpc("portal_claim").then(function (x) { return (x.error || !x.data) ? null : { email: s.user.email }; });
          });
        });
      },
      patientRequestCode: function (email) {
        return init().then(function (c) {
          return c.auth.signInWithOtp({ email: String(email || "").trim(), options: { shouldCreateUser: true } }).then(function (r) {
            if (r.error && (r.error.status === 429 || /rate|seconds|too many/i.test(r.error.message || ""))) throw fail("rate_limited");
            return { sent: true };   // não revela se o e-mail tem ou não acesso liberado
          });
        });
      },
      patientVerifyCode: function (email, code) {
        return init().then(function (c) {
          return c.auth.verifyOtp({ email: String(email || "").trim(), token: String(code || "").replace(/\s/g, ""), type: "email" }).then(function (r) {
            if (r.error) throw fail("invalid_code");
            return c.rpc("portal_claim").then(function (x) {
              if (x.error || !x.data) return c.auth.signOut().then(function () { throw fail("portal_unavailable"); });
              return { email: r.data.user.email };
            });
          });
        });
      },
      patientSignOut: function () { return init().then(function (c) { return c.auth.signOut(); }); },
      portalOverview: function () { return q(function (c) { return c.rpc("portal_overview"); }); },
      portalDocumentView: function (doc) {
        return init().then(function (c) { return c.storage.from("laudos").createSignedUrl(doc.path, 120); }).then(function (r) {
          if (r.error) throw new Error(r.error.message); return { url: r.data.signedUrl, mime: doc.mime, text: null, name: doc.file_name };
        });
      },
      portalUpload: function (pid, file, meta) {
        if (!meta.title || meta.title.trim().length < 2) return Promise.reject(fail("invalid_title"));
        if (["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"].indexOf(file.type) < 0) return Promise.reject(fail("invalid_file"));
        if (file.size > 10 * 1024 * 1024) return Promise.reject(fail("file_too_large"));
        var safe = file.name.replace(/[^A-Za-z0-9.\-_]+/g, "_").slice(-100), path = "portal/" + pid + "/" + Date.now() + "-" + safe;
        return init().then(function (c) {
          return c.storage.from("laudos").upload(path, file, { contentType: file.type, upsert: false }).then(function (r) {
            if (r.error) throw new Error(r.error.message);
            return c.rpc("portal_register_upload", { p_path: path, p_title: meta.title.trim(), p_kind: meta.kind || "Exame", p_file_name: file.name, p_mime: file.type, p_size: file.size });
          }).then(function (r) { if (r.error) { var e = new Error(r.error.message); e.code = r.error.message; throw e; } return r.data; });
        });
      },
      getSettings: function () {
        return q(function (c) { return Promise.all([c.from("schedule_settings").select("*").eq("id", 1).single(), c.from("blocked_dates").select("date,reason").order("date")]); }).then(function (r) {
          var s = r[0].data, b = r[1].data; return { settings: { slots: s.slots, horizon_days: s.horizon_days, min_notice_days: s.min_notice_days }, blocked: b || [] };
        });
      },
      saveSettings: function (s) { return q(function (c) { return c.from("schedule_settings").update({ slots: s.slots, horizon_days: s.horizon_days, min_notice_days: s.min_notice_days }).eq("id", 1); }).then(function () { return true; }); },
      addBlocked: function (date, reason) { return q(function (c) { return c.from("blocked_dates").upsert({ date: date, reason: reason || "" }); }).then(function () { return true; }); },
      removeBlocked: function (date) { return q(function (c) { return c.from("blocked_dates").delete().eq("date", date); }).then(function () { return true; }); },
      listAudit: function () { return q(function (c) { return c.from("audit_log").select("id,at,actor_name,action,entity,entity_id,detail").order("at", { ascending: false }).limit(120); }); },
      resetDemo: function () { return Promise.resolve(false); }
    };
  }

  /* resumo do mapa de sintomas: fica só na sessão do navegador (sessionStorage; se ele estiver bloqueado, usa a reserva de "store") */
  var qstore = (function () {
    var S = null, mem = null;
    try { var k = "__aline_q"; window.sessionStorage.setItem(k, "1"); window.sessionStorage.removeItem(k); S = window.sessionStorage; } catch (e) { S = null; }
    return {
      get: function () {
        try { var v = S ? S.getItem("aline_quiz") : store.get("aline_quiz"); if (v) return JSON.parse(v); } catch (e) { }
        return mem;
      },
      set: function (obj) {
        mem = obj; var v = JSON.stringify(obj);
        try { if (S) S.setItem("aline_quiz", v); else store.set("aline_quiz", v); } catch (e) { }
      },
      del: function () {
        mem = null;
        try { if (S) S.removeItem("aline_quiz"); else store.del("aline_quiz"); } catch (e) { }
      }
    };
  })();

  var configured = !!(CFG.supabaseUrl && CFG.supabaseKey);
  var adapter = configured ? supabaseAdapter() : demoAdapter();
  adapter.util = {
    MONTHS: MONTHS, DAYS: DAYS, DAYS_SHORT: DAYS_SHORT, DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    todayISO: todayISO, addDays: addDays, weekday: weekday, parseISO: parseISO, toISO: toISO, fmtLong: fmtLong, fmtLongCap: fmtLongCap, cap: cap, fmtShort: fmtShort, fmtTime: fmtTime,
    normPhone: normPhone, fmtPhone: fmtPhone, UNITS: UNITS, unitOf: unitOf, apptUnit: apptUnit, agenda: agenda, agendaMsg: agendaMsg, calendars: CAL_LIST, waHref: waHref, mailHref: mailHref, ageFrom: ageFrom, validEmail: validEmail, freeSlots: freeSlots, errMsg: errMsg,
    store: store, qstore: qstore
  };
  window.AlineAPI = adapter;
})();
