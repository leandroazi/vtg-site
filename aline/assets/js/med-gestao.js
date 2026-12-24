/* Área médica · Salas (reservas e sublocação), Financeiro e Equipe e ajustes */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, icon = Med.icon, btn = Med.btn, A = Med.A, U = Med.U, D = Med.D, C = Med.charts;
  var HOUR0 = 8, HOUR1 = 18, PX = 0.9, TURNOS = [["manha", "Manhã · 8h às 12h", "08:00", "12:00"], ["tarde", "Tarde · 13h às 18h", "13:00", "18:00"], ["dia", "Dia todo · 8h às 18h", "08:00", "18:00"], ["custom", "Outro horário", "", ""]];
  var PCOLORS = ["#8A74B8", "#6B7F3A", "#B8962E", "#7A8A99"];

  function wk(date) { return U.addDays(date, -((U.weekday(date) + 6) % 7)); }
  function bizDays(from, to) { var n = 0; for (var d = from; d <= to; d = U.addDays(d, 1)) { var w = U.weekday(d); if (w > 0 && w < 6) n++; } return n; }
  function dayLabel(d) { return d.slice(8, 10) + "/" + d.slice(5, 7); }
  function monthRange(off) { var d = U.parseISO(U.todayISO()); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + off); var a = U.toISO(d), b = U.toISO(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); return [a, b]; }
  function who(b) { return b.who_name || "—"; }
  function partnerColor(id) { var l = D.partners(true), i = 0; l.forEach(function (p, k) { if (p.id === id) i = k; }); return PCOLORS[i % PCOLORS.length]; }
  function docColor(id) { var l = D.doctors(), i = 0; l.forEach(function (d, k) { if (d.id === id) i = k; }); return [C.C.teal, C.C.terra, C.C.lilac, "#6B7F3A"][i % 4]; }
  function blockColor(b) { return b.kind === "bloqueio" ? "#8B8174" : (b.who_kind === "medico" ? docColor(b.who_id) : partnerColor(b.who_id)); }

  /* ================= SALAS ================= */
  Med.views.salas = function (r, token) {
    var today = U.todayISO(), day = today, root = h("div", { class: "m-stack" }), gridBox = h("div"), listBox = h("div"), side = h("div", { class: "m-stack" }), titleEl = h("h2", { class: "m-cal__title", "aria-live": "polite" });
    var isDoc = Med.user.role === "medico" && !Med.user.admin, canPartners = Med.profile() !== "parceiro";
    function dayBookings() { return D.bookingsBetween(day, day); }
    function drawGrid() {
      var rooms = D.rooms(), bks = dayBookings(), apps = D.apptsOn(day, day).filter(function (a) { return a.status !== "faltou"; });
      titleEl.textContent = U.fmtLongCap(day); gridBox.innerHTML = "";
      if (!rooms.length) { gridBox.appendChild(Med.empty("Nenhuma sala cadastrada. A médica titular cadastra em Equipe e ajustes.", "door")); return; }
      var wrap = h("div", { class: "m-rooms", style: "--n:" + rooms.length }), hours = h("div", { class: "m-week__hours", "aria-hidden": "true" }, h("div", { class: "m-week__corner" })), hb = h("div", { class: "m-week__hbody", style: "height:" + ((HOUR1 - HOUR0) * 60 * PX) + "px" });
      for (var hh = HOUR0; hh < HOUR1; hh++) hb.appendChild(h("span", { style: "top:" + ((hh - HOUR0) * 60 * PX) + "px" }, hh + "h")); hours.appendChild(hb); wrap.appendChild(hours);
      rooms.forEach(function (room) {
        var col = h("div", { class: "m-week__col" }), cb = h("div", { class: "m-week__body", style: "height:" + ((HOUR1 - HOUR0) * 60 * PX) + "px" });
        col.appendChild(h("div", { class: "m-week__head m-week__head--room" }, h("b", null, room.name), h("small", null, room.kind)));
        for (var q = 1; q < HOUR1 - HOUR0; q++) cb.appendChild(h("i", { class: "m-week__line", style: "top:" + (q * 60 * PX) + "px" }));
        cb.addEventListener("dblclick", function (e) { if (e.target !== cb && !e.target.classList.contains("m-week__line")) return; var rc = cb.getBoundingClientRect(), mm = Math.round(((e.clientY - rc.top) / PX + HOUR0 * 60) / 30) * 30; bookForm({ room_id: room.id, date: day, start: D.hhmm(mm), end: D.hhmm(Math.min(mm + 60, HOUR1 * 60)) }); });
        apps.filter(function (a) { return a.room_id === room.id; }).forEach(function (a) {
          var s0 = D.mins(a.time), e0 = s0 + (a.duration || 45), top = (s0 - HOUR0 * 60) * PX, hg = Math.max(22, (e0 - s0) * PX - 2), p = a.patient_id;
          cb.appendChild(h("div", { class: "m-ev m-ev--room m-ev--consulta" + (hg < 34 ? " m-ev--short" : ""), style: "top:" + top + "px;height:" + hg + "px;left:2px;right:2px;--c:" + docColor(a.doctor_id || "dr-aline"), title: "Consulta · " + D.doctorName(a.doctor_id || "dr-aline") }, h("b", null, U.fmtTime(a.time)), h("span", null, "Consulta · " + D.doctorName(a.doctor_id || "dr-aline").replace(/^Dra?\.\s*/, ""))));
        });
        bks.filter(function (b) { return b.room_id === room.id; }).forEach(function (b) {
          var s0 = D.mins(b.start), e0 = D.mins(b.end), top = (s0 - HOUR0 * 60) * PX, hg = Math.max(22, (e0 - s0) * PX - 2);
          cb.appendChild(h("button", { type: "button", class: "m-ev m-ev--room" + (b.kind === "bloqueio" ? " m-ev--bloq" : "") + (hg < 34 ? " m-ev--short" : ""), style: "top:" + top + "px;height:" + hg + "px;left:2px;right:2px;--c:" + blockColor(b), onclick: function () { bookDetail(b); }, "aria-label": b.start + " a " + b.end + ", " + who(b) }, h("b", null, b.start + "–" + b.end), h("span", null, who(b)), hg > 44 ? h("small", null, b.purpose) : null));
        });
        if (day === today) { var nm = new Date().getHours() * 60 + new Date().getMinutes(); if (nm >= HOUR0 * 60 && nm <= HOUR1 * 60) cb.appendChild(h("i", { class: "m-week__now", style: "top:" + ((nm - HOUR0 * 60) * PX) + "px" })); }
        col.appendChild(cb); wrap.appendChild(col);
      });
      gridBox.appendChild(h("div", { class: "m-weekwrap" }, wrap));
      gridBox.appendChild(h("ul", { class: "m-legend m-legend--docs" }, D.doctors().map(function (d) { return [docColor(d.id), "Consulta · " + d.name]; }).concat([[PCOLORS[0], "Reserva de profissional"], ["#8B8174", "Bloqueio"]]).map(function (x) { return h("li", null, h("i", { style: "background:" + x[0] }), x[1]); })));
    }
    function drawList() {
      var from = today, to = U.addDays(today, 30), list = D.bookingsBetween(from, to).filter(function (b) { return !isDoc || b.who_id === Med.user.doctor_id; }), rooms = {}; D.rooms(true).forEach(function (x) { rooms[x.id] = x.name; });
      listBox.innerHTML = "";
      listBox.appendChild(Med.card("Próximas reservas", list.length ? Med.table([
        { label: "Data", cell: function (b) { return h("span", { class: "m-nw" }, h("b", null, U.fmtShort(b.date)), h("br"), b.start + "–" + b.end); } },
        { label: "Sala", cell: function (b) { return h("span", { class: "m-nw" }, rooms[b.room_id] || "—"); } },
        { label: "Quem usa", cell: function (b) { return h("div", { class: "m-pt" }, h("b", null, who(b)), h("small", null, b.kind === "bloqueio" ? "Bloqueio" : (b.who_kind === "parceiro" ? "Profissional parceiro" : (b.who_kind === "medico" ? "Médico do consultório" : "Externo")))); } },
        { label: "Valor", num: true, cell: function (b) { return Med.can("finance") ? (b.price ? Med.money(b.price) : "—") : ""; } },
        { label: "", cell: function (b) { return btn("Detalhes", { cls: "m-btn--xs", onclick: function () { bookDetail(b); } }); } }
      ].filter(function (c) { return Med.can("finance") || c.label !== "Valor"; }), list.slice(0, 8), { label: "Próximas reservas" }) : Med.empty("Nenhuma reserva nos próximos 30 dias.", "calendar-event"), { sub: "Próximos 30 dias" + (list.length > 8 ? " · mostrando 8 de " + list.length : "") }));
    }
    function drawSide() {
      side.innerHTML = "";
      var from = U.addDays(today, -29), nb = bizDays(from, today) * 10 * 60, rooms = D.rooms();
      var used = rooms.map(function (rm) {
        var mins = 0; D.bookingsBetween(from, today, rm.id).forEach(function (b) { if (b.kind !== "bloqueio") mins += D.mins(b.end) - D.mins(b.start); });
        D.apptsOn(from, today).forEach(function (a) { if (a.room_id === rm.id && a.status === "realizada") mins += a.duration || 45; });
        return { label: rm.name, value: Math.round((mins / nb) * 100), note: Math.round(mins / 60) + " h de uso em 30 dias" };
      });
      side.appendChild(C.card("Ocupação das salas", "Últimos 30 dias, das 8h às 18h nos dias úteis", C.hbars({ data: used, max: 100, fmt: function (v) { return v + "%"; }, name: "Ocupação" })));
      if (canPartners) side.appendChild(partnersCard());
    }
    function partnersCard() {
      var list = D.partners(true), body = h("div");
      body.appendChild(list.length ? h("ul", { class: "m-list" }, list.map(function (p) {
        return h("li", { class: p.active ? "" : "is-off" }, h("div", null, h("b", null, p.name), h("small", null, [p.specialty, p.registry, Med.can("finance") && p.rate ? Med.money(p.rate) + " por turno" : ""].filter(Boolean).join(" · ") + (p.active ? "" : " · inativo"))), h("div", { class: "m-list__act" }, btn("Editar", { cls: "m-btn--xs", onclick: function () { partnerForm(p); } })));
      })) : Med.empty("Nenhum profissional cadastrado.", "users"));
      return Med.card("Profissionais parceiros", body, { sub: "Quem usa as salas por turno, sem ser da equipe médica.", actions: btn("Novo", { cls: "m-btn--xs", icon: "user-plus", onclick: function () { partnerForm(null); } }), cls: "m-card--tight" });
    }
    function partnerForm(p) {
      Med.dialog(p ? "Profissional parceiro" : "Novo profissional parceiro", function (b, close) {
        var name = Med.input({ value: p ? p.name : "" }), spec = Med.input({ value: p ? p.specialty : "", placeholder: "Ex.: Nutrição" }), reg = Med.input({ value: p ? p.registry : "", placeholder: "Conselho e número" }), ph = Med.input({ value: p ? p.phone : "", inputmode: "tel" }), em = Med.input({ type: "email", value: p ? p.email : "" }), rate = Med.input({ type: "number", min: "0", step: "0.01", value: p ? p.rate : "", placeholder: "0,00" }), act = Med.select([[true, "Ativo"], [false, "Inativo"]], p ? p.active : true);
        b.appendChild(h("div", { class: "m-form2" }, Med.field("Nome", name, null, "m-span2"), Med.field("Especialidade", spec), Med.field("Registro profissional", reg), Med.field("Telefone", ph), Med.field("E-mail", em), Med.can("finance") ? Med.field("Valor por turno (R$)", rate, "Sugerido ao reservar. Pode ser ajustado em cada reserva.") : null, Med.field("Situação", act)));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Salvar", { cls: "m-btn--primary", onclick: function () { try { D.savePartner({ id: p && p.id, name: name.value, specialty: spec.value, registry: reg.value, phone: ph.value, email: em.value, rate: Med.can("finance") ? rate.value : (p && p.rate), active: act.value === "true" }); Med.toast("Profissional salvo."); close(); drawSide(); } catch (e) { Med.err(e); } } })));
      });
    }
    function bookDetail(b) {
      var room = D.rooms(true).filter(function (x) { return x.id === b.room_id; })[0] || {};
      Med.dialog(b.kind === "bloqueio" ? "Bloqueio de sala" : "Reserva de sala", function (bx, close) {
        bx.appendChild(h("dl", { class: "m-dl" }, [["Sala", room.name || "—"], ["Quando", U.fmtLongCap(b.date) + ", " + b.start + " às " + b.end], ["Quem usa", who(b)], ["Finalidade", b.purpose || "—"], Med.can("finance") ? ["Valor", b.price ? Med.money(b.price) + (b.fin_id ? " · lançado no financeiro" : "") : "sem cobrança"] : null, b.series ? ["Repetição", "Faz parte de uma série semanal"] : null].filter(Boolean).map(function (x) { return [h("dt", null, x[0]), h("dd", null, x[1])]; })));
        var allowed = !isDoc || b.who_id === Med.user.doctor_id;
        bx.appendChild(h("div", { class: "m-modal__actions m-modal__actions--wrap" }, btn("Fechar", { onclick: close }), allowed ? btn("Cancelar esta reserva", { cls: "m-btn--danger", onclick: function () { Med.confirm("Cancelar esta reserva?", who(b) + " · " + U.fmtShort(b.date) + ", " + b.start + "–" + b.end + ".", function () { try { D.cancelBooking(b.id, Med.user, false); close(); Med.toast("Reserva cancelada."); refresh(); } catch (e) { Med.err(e); } }, "Cancelar reserva", true); } }) : null,
          allowed && b.series ? btn("Cancelar esta e as seguintes", { cls: "m-btn--danger", onclick: function () { Med.confirm("Cancelar a série?", "Esta reserva e todas as seguintes dessa série serão canceladas.", function () { try { D.cancelBooking(b.id, Med.user, true); close(); Med.toast("Série cancelada."); refresh(); } catch (e) { Med.err(e); } }, "Cancelar série", true); } }) : null));
      });
    }
    function bookForm(pre) {
      pre = pre || {};
      Med.dialog("Reservar sala", function (b, close) {
        var rooms = D.rooms(), room = Med.select(rooms.map(function (x) { return [x.id, x.name]; }), pre.room_id || (rooms[1] || rooms[0] || {}).id), date = Med.input({ type: "date", value: pre.date || day, min: today });
        var turno = Med.select(TURNOS.map(function (t) { return [t[0], t[1]]; }), pre.start ? "custom" : "tarde"), s = Med.input({ type: "time", value: pre.start || "13:00", step: "900" }), e = Med.input({ type: "time", value: pre.end || "18:00", step: "900" });
        var users = []; D.doctors().forEach(function (d) { users.push(["medico:" + d.id, d.name + " (médico do consultório)"]); }); D.partners().forEach(function (p) { users.push(["parceiro:" + p.id, p.name + (p.specialty ? " · " + p.specialty : "")]); }); users.push(["externo:", "Outro profissional (informar nome)"]); users.push(["bloqueio:", "Bloquear a sala (manutenção, uso interno)"]);
        if (isDoc) users = users.filter(function (u) { return u[0] === "medico:" + Med.user.doctor_id; });
        var who1 = Med.select(users, users[0][0]), ext = Med.input({ placeholder: "Nome do profissional" }), purpose = Med.input({ placeholder: "Ex.: Atendimentos de nutrição" }), price = Med.input({ type: "number", min: "0", step: "0.01", placeholder: "0,00" });
        var weeks = Med.input({ type: "number", min: "1", max: "26", value: "1" }), launch = h("input", { type: "checkbox", id: "launch", checked: true }), launchL = h("label", { class: "m-check", for: "launch" }, launch, "Lançar a cobrança no financeiro");
        var extF = Med.field("Nome do profissional", ext); extF.hidden = true; var warn = h("p", { class: "m-warn", role: "alert", hidden: true }), info = h("p", { class: "m-note m-note--flat", hidden: true });
        var priceF = Med.field("Valor da reserva (R$)", price, "Deixe em branco se não houver cobrança.");
        function applyTurno() { var t = TURNOS.filter(function (x) { return x[0] === turno.value; })[0]; if (t && t[2]) { s.value = t[2]; e.value = t[3]; } }
        function applyWho() { var k = who1.value.split(":")[0], id = who1.value.split(":")[1]; extF.hidden = k !== "externo"; var costs = k === "parceiro" || k === "externo"; priceF.hidden = !costs || !Med.can("finance"); launchL.hidden = priceF.hidden; if (k === "parceiro") { var pp = D.partners(true).filter(function (x) { return x.id === id; })[0]; if (pp && pp.rate && turno.value !== "custom") price.value = pp.rate; } else if (!costs) price.value = ""; if (k === "bloqueio") purpose.placeholder = "Motivo do bloqueio"; }
        function check() {
          var n = Math.max(1, Math.min(26, +weeks.value || 1)), bad = [], first = null;
          for (var i = 0; i < n; i++) { var d1 = U.addDays(date.value, i * 7), c = (date.value && s.value && e.value && D.mins(e.value) > D.mins(s.value)) ? D.conflicts(room.value, d1, s.value, e.value) : []; if (c.length) { bad.push(d1); first = first || c[0].label; } }
          warn.hidden = !bad.length; warn.textContent = bad.length ? (n === 1 ? "A sala está ocupada nesse horário: " + first + "." : bad.length + " de " + n + " datas têm conflito (a primeira: " + U.fmtShort(bad[0]) + ", " + first + "). Essas datas serão puladas.") : "";
          info.hidden = n < 2; info.textContent = n > 1 ? "Serão criadas reservas toda " + U.DAYS[U.weekday(date.value || today)].toLowerCase() + " até " + U.fmtShort(U.addDays(date.value || today, (n - 1) * 7)) + "." : "";
        }
        turno.addEventListener("change", function () { applyTurno(); applyWho(); check(); }); [s, e].forEach(function (el) { el.addEventListener("change", function () { turno.value = "custom"; check(); }); }); [room, date, weeks].forEach(function (el) { el.addEventListener("change", check); }); who1.addEventListener("change", applyWho);
        b.appendChild(h("div", { class: "m-form2" }, Med.field("Sala", room), Med.field("Data", date), Med.field("Período", turno), h("div", { class: "m-form2 m-form2--in" }, Med.field("Das", s), Med.field("Às", e)), Med.field("Quem usa", who1, null, "m-span2"), extF, Med.field("Finalidade", purpose, null, "m-span2"), priceF, Med.field("Repetir por quantas semanas?", weeks, "1 = apenas esta data.")));
        b.appendChild(launchL); b.appendChild(warn); b.appendChild(info);
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Reservar", { cls: "m-btn--primary", icon: "check", onclick: function () {
          var parts = who1.value.split(":"), k = parts[0], id = parts[1], nm = k === "medico" ? D.doctorName(id) : (k === "parceiro" ? (D.partners(true).filter(function (x) { return x.id === id; })[0] || {}).name : (k === "externo" ? ext.value.trim() : "Bloqueio"));
          if (k === "externo" && !nm) { Med.toast("Informe o nome do profissional.", "err"); return; }
          try {
            var res = D.addBookings({ room_id: room.value, date: date.value, start: s.value, end: e.value, kind: k === "bloqueio" ? "bloqueio" : "profissional", who_kind: k === "bloqueio" ? "" : k, who_id: id || "", who_name: k === "bloqueio" ? (purpose.value.trim() || "Bloqueio") : nm, purpose: purpose.value.trim(), price: priceF.hidden ? 0 : price.value }, weeks.value, Med.user, !launchL.hidden && launch.checked);
            if (!res.created.length) { Med.toast("Nenhuma reserva criada: " + (res.skipped[0] ? res.skipped[0].why : "conflito de horário") + ".", "err"); return; }
            close(); Med.toast(Med.plural(res.created.length, "reserva criada", "reservas criadas") + (res.skipped.length ? " · " + Med.plural(res.skipped.length, "data pulada", "datas puladas") + " por conflito" : "") + "."); day = res.created[0].date; refresh();
          } catch (er) { Med.err(er); }
        } })));
        applyTurno(); applyWho(); check();
      }, { wide: true });
    }
    function step(n) { day = U.addDays(day, n); while (U.weekday(day) === 0) day = U.addDays(day, n >= 0 ? 1 : -1); drawGrid(); }
    function refresh() { drawGrid(); drawList(); drawSide(); }
    root.appendChild(Med.pageHead("Salas", "Quem usa cada sala e quando. Clique duas vezes em um horário vazio para reservar.", btn("Reservar sala", { cls: "m-btn--primary", icon: "calendar-plus", onclick: function () { bookForm({ date: day }); } })));
    root.appendChild(Med.card(null, h("div", null, h("div", { class: "m-cal__bar" }, h("div", { class: "m-cal__nav" }, h("button", { type: "button", class: "m-iconbtn", "aria-label": "Dia anterior", onclick: function () { step(-1); } }, icon("chevron-left")), btn("Hoje", { cls: "m-btn--xs", onclick: function () { day = today; drawGrid(); } }), h("button", { type: "button", class: "m-iconbtn", "aria-label": "Próximo dia", onclick: function () { step(1); } }, icon("chevron-right")), titleEl)), gridBox), { cls: "m-card--flush" }));
    root.appendChild(h("div", { class: "m-grid2 m-grid2--wide" }, listBox, side));
    refresh(); return root;
  };

  /* ================= FINANCEIRO ================= */
  var U1 = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"], T1 = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"], H1 = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  function ate999(n) { if (n === 100) return "cem"; var c = Math.floor(n / 100), r = n % 100, p = []; if (c) p.push(H1[c]); if (r) { if (r < 20) p.push(U1[r]); else p.push(T1[Math.floor(r / 10)] + (r % 10 ? " e " + U1[r % 10] : "")); } return p.join(" e "); }
  function extensoInt(n) { if (n === 0) return "zero"; var m = Math.floor(n / 1000), r = n % 1000, s = ""; if (m) s = m === 1 ? "mil" : ate999(m) + " mil"; if (r) s += (s ? (r < 100 || r % 100 === 0 ? " e " : " ") : "") + ate999(r); return s; }
  function extenso(v) {
    var reais = Math.floor(v + 1e-9), cent = Math.round((v - reais) * 100); if (cent === 100) { reais++; cent = 0; }
    if (reais >= 1000000) return Med.money(v);
    var out = []; if (reais) out.push(extensoInt(reais) + (reais === 1 ? " real" : " reais")); if (cent) out.push(extensoInt(cent) + (cent === 1 ? " centavo" : " centavos"));
    return out.join(" e ") || "zero real";
  }
  Med.extenso = extenso;

  Med.views.financeiro = function (r, token) {
    var today = U.todayISO(), preset = "mes", from = monthRange(0)[0], to = monthRange(0)[1], tipo = "", sit = "", q = "", limit = 25, root = h("div", { class: "m-stack" }), body = h("div", { class: "m-stack" });
    function setPreset(v) {
      preset = v; limit = 25; if (v === "mes") { from = monthRange(0)[0]; to = monthRange(0)[1]; } else if (v === "ant") { from = monthRange(-1)[0]; to = monthRange(-1)[1]; } else if (v === "90") { from = U.addDays(today, -89); to = today; }
      customRow.hidden = v !== "custom"; if (v !== "custom") draw();
    }
    var f1 = Med.input({ type: "date", value: from }), f2 = Med.input({ type: "date", value: to }), customRow = h("div", { class: "m-filters__custom", hidden: true }, Med.field("De", f1), Med.field("Até", f2));
    [f1, f2].forEach(function (el) { el.addEventListener("change", function () { if (f1.value && f2.value && f1.value <= f2.value) { from = f1.value; to = f2.value; draw(); } }); });
    function draw() {
      var all = D.finBetween(from, to), paid = function (t) { return all.filter(function (f) { return f.type === t && f.status === "pago"; }).reduce(function (s, f) { return s + f.amount; }, 0); }, prev = function (t) { return all.filter(function (f) { return f.type === t && f.status === "previsto"; }).reduce(function (s, f) { return s + f.amount; }, 0); };
      var inc = paid("receita"), out = paid("despesa"), toRec = prev("receita"), toPay = prev("despesa");
      body.innerHTML = "";
      body.appendChild(h("div", { class: "m-kpis" }, [Med.kpi("Receitas recebidas", Med.money(inc), { icon: "trend-up" }), Med.kpi("Despesas pagas", Med.money(out), { icon: "trend-down" }), Med.kpi("Saldo do período", Med.money(inc - out), { icon: "wallet", cls: inc - out < 0 ? "is-neg" : "", note: inc - out < 0 ? "despesas acima das receitas" : "receitas menos despesas" }), Med.kpi("A receber", Med.money(toRec), { icon: "clock", note: "lançamentos previstos" }), Med.kpi("A pagar", Med.money(toPay), { icon: "calendar-event", note: "lançamentos previstos" })]));
      /* gráficos */
      var span = (U.parseISO(to) - U.parseISO(from)) / 86400000 + 1, stepD = span <= 31 ? 7 : 14, bs = [], d0 = wk(from);
      for (var d = d0; d <= to; d = U.addDays(d, stepD)) bs.push(d);
      var cols = bs.map(function (b0) { var e0 = U.addDays(b0, stepD - 1), i = 0, o = 0; all.forEach(function (f) { if (f.status === "pago" && f.date >= b0 && f.date <= e0) { if (f.type === "receita") i += f.amount; else o += f.amount; } }); return { label: dayLabel(b0), v: [i, o], tipHead: stepD === 7 ? "Semana de " + U.fmtShort(b0) : U.fmtShort(b0) + " a " + U.fmtShort(U.addDays(b0, stepD - 1)) }; });
      var ser = [{ name: "Receitas", color: C.C.teal }, { name: "Despesas", color: C.C.terra }], cum = 0;
      var cumData = cols.map(function (c) { cum += c.v[0] - c.v[1]; return { label: c.label, v: cum, tipHead: c.tipHead }; });
      var cat = function (t) { var m = {}; all.forEach(function (f) { if (f.type === t && f.status === "pago") m[f.category] = (m[f.category] || 0) + f.amount; }); return Object.keys(m).map(function (k) { return { label: k, value: Math.round(m[k]) }; }).sort(function (a, b) { return b.value - a.value; }); };
      var grid = h("div", { class: "m-grid2" });
      grid.appendChild(C.card("Receitas e despesas", "Valores pagos, por " + (stepD === 7 ? "semana" : "quinzena"), C.columns({ data: cols, series: ser, height: 220, fmt: Med.money, fmtAxis: function (v, ax) { return ax ? C.compact(v) : Med.money(v); }, labelW: 40 }), { cols: [{ label: "Período", cell: function (x) { return x.tipHead; } }, { label: "Receitas", num: true, cell: function (x) { return Med.money(x.v[0]); } }, { label: "Despesas", num: true, cell: function (x) { return Med.money(x.v[1]); } }], rows: cols }, C.legend(ser)));
      grid.appendChild(C.card("Saldo acumulado", "Receitas menos despesas ao longo do período", C.line({ data: cumData, height: 220, color: C.C.teal, name: "Saldo acumulado", fmt: Med.money, fmtAxis: function (v, ax) { return ax ? C.compact(v) : Med.money(v); } }), { cols: [{ label: "Até", cell: function (x) { return x.tipHead; } }, { label: "Saldo", num: true, cell: function (x) { return Med.money(x.v); } }], rows: cumData }));
      grid.appendChild(C.card("Receitas por categoria", "Somente valores recebidos", cat("receita").length ? C.hbars({ data: cat("receita"), color: C.C.teal, fmt: Med.money, name: "Receita" }) : Med.empty("Sem receitas recebidas no período.", "cash")));
      grid.appendChild(C.card("Despesas por categoria", "Somente valores pagos", cat("despesa").length ? C.hbars({ data: cat("despesa"), color: C.C.terra, fmt: Med.money, name: "Despesa" }) : Med.empty("Sem despesas pagas no período.", "cash")));
      body.appendChild(grid);
      /* lançamentos */
      var rows = all.filter(function (f) { return (!tipo || f.type === tipo) && (!sit || f.status === sit) && (!q || (f.description + " " + f.category).toLowerCase().indexOf(q.toLowerCase()) > -1); });
      var sInput = h("input", { type: "search", class: "m-search", placeholder: "Buscar lançamento", "aria-label": "Buscar lançamento", value: q }); sInput.addEventListener("input", function () { q = sInput.value; drawRows(); });
      var tbox = h("div");
      function drawRows() {
        var rs = all.filter(function (f) { return (!tipo || f.type === tipo) && (!sit || f.status === sit) && (!q || (f.description + " " + f.category).toLowerCase().indexOf(q.toLowerCase()) > -1); });
        tbox.innerHTML = ""; if (!rs.length) { tbox.appendChild(Med.empty("Nenhum lançamento com esses filtros.", "receipt")); return; }
        tbox.appendChild(Med.table([
          { label: "Data", cell: function (f) { return U.fmtShort(f.date); } },
          { label: "Descrição", cell: function (f) { return h("div", { class: "m-pt" }, h("b", null, f.description), h("small", null, f.category + (f.method ? " · " + f.method : ""))); } },
          { label: "Tipo", cell: function (f) { return Med.chip(f.type === "receita" ? "Receita" : "Despesa", f.type === "receita" ? "ok" : "bad"); } },
          { label: "Situação", cell: function (f) { return h("div", { class: "m-st" }, Med.chip(f.status === "pago" ? (f.type === "receita" ? "Recebido" : "Pago") : "Previsto", f.status === "pago" ? "done" : "warn"), f.rec ? h("small", { title: "Conferido com o extrato bancário" }, "conciliado") : null); } },
          { label: "Valor", num: true, cell: function (f) { return h("b", { class: "m-amt m-amt--" + f.type }, (f.type === "despesa" ? "− " : "+ ") + Med.money(f.amount)); } },
          { label: "Ações", cell: function (f) { return h("div", { class: "m-actions" }, f.status === "previsto" ? btn(f.type === "receita" ? "Recebido" : "Pago", { cls: "m-btn--xs", icon: "check", onclick: function () { try { D.saveFin(Object.assign({}, f, { status: "pago" }), Med.user); Med.toast("Lançamento atualizado."); draw(); } catch (e) { Med.err(e); } } }) : null, f.type === "receita" && f.status === "pago" ? btn("", { cls: "m-btn--xs", icon: "receipt", aria: "Gerar recibo", title: "Gerar recibo", onclick: function () { receipt(f); } }) : null, btn("", { cls: "m-btn--xs", icon: "edit", aria: "Editar lançamento", title: "Editar", onclick: function () { finForm(f); } }), btn("", { cls: "m-btn--xs m-btn--danger-ghost", icon: "trash", aria: "Excluir lançamento", title: "Excluir", onclick: function () { Med.confirm("Excluir este lançamento?", f.description + " · " + Med.money(f.amount), function () { try { D.delFin(f.id, Med.user); Med.toast("Lançamento excluído."); draw(); } catch (e) { Med.err(e); } }, "Excluir", true); } })); } }
        ], rs.slice(0, limit), { label: "Lançamentos" }));
        if (rs.length > limit) tbox.appendChild(h("div", { class: "m-more" }, h("span", null, "Mostrando " + limit + " de " + rs.length), btn("Mostrar mais", { cls: "m-btn--xs", onclick: function () { limit += 25; drawRows(); } })));
      }
      body.appendChild(Med.card("Lançamentos", h("div", null, h("div", { class: "m-filters" }, sInput, Med.seg([["", "Todos"], ["receita", "Receitas"], ["despesa", "Despesas"]], tipo, function (v) { tipo = v; drawRows(); }), Med.seg([["", "Qualquer situação"], ["pago", "Pagos"], ["previsto", "Previstos"]], sit, function (v) { sit = v; drawRows(); })), tbox), { sub: Med.plural(all.length, "lançamento", "lançamentos") + " no período" }));
      drawRows();
    }
    function finForm(f) {
      var edit = !!f; f = f || { type: "receita", date: today, status: "pago" };
      Med.dialog(edit ? "Editar lançamento" : "Novo lançamento", function (b, close) {
        var type = f.type, tipoSeg = Med.seg([["receita", "Receita"], ["despesa", "Despesa"]], type, function (v) { type = v; fillCat(); });
        var cat = Med.select(D.CAT_IN, f.category), desc = Med.input({ value: f.description || "", maxlength: 140, placeholder: "Ex.: Consulta · nome do paciente" }), val = Med.input({ type: "number", min: "0", step: "0.01", value: f.amount || "", placeholder: "0,00", inputmode: "decimal" }), date = Med.input({ type: "date", value: f.date }), met = Med.select([["", "—"]].concat(D.METHODS.map(function (m) { return [m, m]; })), f.method || ""), st = Med.select([["pago", "Já recebido / pago"], ["previsto", "Previsto (a receber / a pagar)"]], f.status);
        function fillCat() { var list = type === "receita" ? D.CAT_IN : D.CAT_OUT; cat.innerHTML = ""; list.forEach(function (c) { cat.appendChild(h("option", { value: c }, c)); }); if (list.indexOf(f.category) > -1 && f.type === type) cat.value = f.category; }
        fillCat();
        b.appendChild(h("div", { class: "m-form2" }, h("div", { class: "m-span2" }, tipoSeg), Med.field("Descrição", desc, null, "m-span2"), Med.field("Valor (R$)", val), Med.field("Data", date), Med.field("Categoria", cat), Med.field("Forma de pagamento", met), Med.field("Situação", st, null, "m-span2")));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Salvar", { cls: "m-btn--primary", onclick: function () { try { D.saveFin({ id: f.id, type: type, category: cat.value, description: desc.value, amount: val.value, date: date.value, method: met.value, status: st.value, ref: f.ref }, Med.user); Med.toast("Lançamento salvo."); close(); draw(); } catch (e) { Med.err(e); } } })));
      });
    }
    function receipt(f) {
      Med.dialog("Recibo", function (b, close) {
        var payer = Med.input({ value: (f.description.split(" · ")[1] || "").trim(), placeholder: "Nome de quem pagou" }), ref = Med.input({ value: f.description.split(" · ")[0] });
        var out = h("div");
        function sheet() { return h("article", { class: "m-sheet" }, h("h2", null, "RECIBO"), h("p", { class: "m-sheet__val" }, Med.money(f.amount)), h("div", { class: "m-sheet__body" }, h("p", null, "Recebi de ", h("b", null, payer.value || "________________"), " a importância de ", h("b", null, Med.money(f.amount)), " (" + extenso(f.amount) + "), referente a " + (ref.value || "________________").toLowerCase() + (f.method ? ", paga em " + f.method : "") + "."), h("p", null, "Para maior clareza, firmo o presente.")), h("p", { class: "m-sheet__date" }, "Salvador, " + U.fmtLong(f.date) + "."), h("div", { class: "m-sheet__sign" }, h("i"), h("span", null, "Dra. Aline Souza"), h("small", null, "CRM 24197 BA"))); }
        function redraw() { out.innerHTML = ""; out.appendChild(sheet()); } payer.addEventListener("input", redraw); ref.addEventListener("input", redraw); redraw();
        b.appendChild(h("div", { class: "m-form2" }, Med.field("Recebido de", payer), Med.field("Referente a", ref))); b.appendChild(out);
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Fechar", { onclick: close }), btn("Imprimir", { cls: "m-btn--primary", icon: "printer", onclick: function () { Med.print(sheet()); } })));
      }, { wide: true });
    }
    function exportCsv() {
      var rows = D.finBetween(from, to).sort(function (a, b) { return a.date.localeCompare(b.date); }), esc = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
      var csv = "\ufeff" + ["Data", "Tipo", "Categoria", "Descrição", "Forma", "Situação", "Valor"].join(";") + "\r\n" + rows.map(function (f) { return [f.date.split("-").reverse().join("/"), f.type === "receita" ? "Receita" : "Despesa", f.category, f.description, f.method, f.status === "pago" ? "Pago" : "Previsto", (f.type === "despesa" ? "-" : "") + String(f.amount.toFixed(2)).replace(".", ",")].map(esc).join(";"); }).join("\r\n");
      Med.download("financeiro-" + from + "-a-" + to + ".csv", csv, "text/csv;charset=utf-8"); Med.toast("Arquivo CSV gerado.");
    }
    root.appendChild(Med.pageHead("Financeiro", "Receitas, despesas e saldo do consultório.", [h("a", { class: "m-btn m-btn--xs", href: "#/financeiro/relatorios" }, icon("chart-bar"), "Emitir relatório"), btn("Exportar CSV", { cls: "m-btn--xs", icon: "download-csv", onclick: exportCsv }), btn("Novo lançamento", { cls: "m-btn--primary", icon: "plus", onclick: function () { finForm(); } })]));
    root.appendChild(h("div", { class: "m-filters" }, Med.seg([["mes", "Este mês"], ["ant", "Mês anterior"], ["90", "90 dias"], ["custom", "Outro período"]], preset, setPreset), customRow));
    root.appendChild(body);
    return D.ensureFinance().then(function () { if (Med.stale(token)) return null; draw(); return root; });
  };

  /* ================= EQUIPE E AJUSTES ================= */
  Med.views.equipe = function (r, token) {
    var tab = r.arg || "acessos", root = h("div", { class: "m-stack" }), body = h("div"), tabs = [["acessos", "Acessos", "users"], ["salas", "Salas", "door"], ["agenda", "Agenda online", "calendar-check"], ["atividade", "Atividade", "shield-lock"]];
    if (A.mode === "demo") tabs.push(["demo", "Demonstração", "refresh"]);
    root.appendChild(Med.pageHead("Equipe e ajustes", "Acessos, salas, horários do agendamento online e registro de atividade."));
    root.appendChild(h("div", { class: "m-tabs", role: "tablist" }, tabs.map(function (t) { return h("a", { role: "tab", href: "#/equipe/" + t[0], "aria-selected": String(t[0] === tab) }, icon(t[2]), t[1]); })));
    root.appendChild(body);
    var fn = { acessos: tabAcessos, salas: tabSalas, agenda: tabAgenda, atividade: tabAtividade, demo: tabDemo }[tab] || tabAcessos;
    return Promise.resolve(fn(body, token)).then(function () { return root; });
  };
  function tabAcessos(body) {
    function userForm(u) {
      Med.dialog(u ? "Editar acesso" : "Novo acesso", function (b, close) {
        var role = Med.select([["medico", "Médico parceiro"], ["secretaria", "Secretaria"]], u ? u.role : "secretaria"), name = Med.input({ value: u ? u.name : "", placeholder: "Nome e sobrenome" }), crm = Med.input({ value: u ? u.crm : "", placeholder: "Ex.: 12345 BA" }), title = Med.input({ value: u ? u.title : "", placeholder: "Ex.: Secretária" }), pass = Med.input({ type: "password", placeholder: u ? "Deixe em branco para manter" : "Mínimo de 6 caracteres", autocomplete: "new-password" }), act = Med.select([[true, "Ativo"], [false, "Sem acesso"]], u ? u.active : true);
        var crmF = Med.field("CRM", crm); crmF.hidden = role.value !== "medico"; role.addEventListener("change", function () { crmF.hidden = role.value !== "medico"; });
        if (u && u.admin) { role.disabled = true; }
        b.appendChild(h("div", { class: "m-form2" }, Med.field("Perfil", role), Med.field("Situação", act), Med.field("Nome completo", name, role.value === "secretaria" ? "O acesso é feito com o primeiro e o último nome." : null, "m-span2"), crmF, Med.field("Cargo", title), Med.field(u ? "Nova senha" : "Senha inicial", pass, "Peça para trocar no primeiro acesso.", "m-span2")));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Salvar", { cls: "m-btn--primary", onclick: function () { try { D.saveUser({ id: u && u.id, role: u && u.admin ? u.role : role.value, name: name.value, crm: crm.value, title: title.value, password: pass.value, active: act.value === "true" }, Med.user); Med.toast("Acesso salvo."); close(); Med.refresh(); } catch (e) { Med.err(e); } } })));
      });
    }
    var us = D.users();
    body.appendChild(Med.card("Acessos à área médica", Med.table([
      { label: "Nome", cell: function (u) { return h("div", { class: "m-pt" }, h("b", null, u.name), h("small", null, u.title || "")); } },
      { label: "Perfil", cell: function (u) { return Med.chip(u.admin ? "Médica titular" : (u.role === "medico" ? "Médico parceiro" : "Secretaria"), u.admin ? "ok" : "mute"); } },
      { label: "Acesso", cell: function (u) { return u.role === "medico" ? "CRM " + u.crm : "Nome e sobrenome"; } },
      { label: "Situação", cell: function (u) { return Med.chip(u.active ? "Ativo" : "Sem acesso", u.active ? "done" : "bad"); } },
      { label: "", cell: function (u) { return btn("Editar", { cls: "m-btn--xs", onclick: function () { userForm(u); } }); } }
    ], us, { label: "Acessos" }), { sub: "Cada pessoa entra com o próprio acesso. Médicos parceiros só veem os próprios pacientes; a secretaria não acessa o prontuário.", actions: btn("Novo acesso", { cls: "m-btn--xs m-btn--primary", icon: "user-plus", onclick: function () { userForm(null); } }) }));
    body.appendChild(h("p", { class: "m-note" }, icon("info"), "Na demonstração as senhas ficam guardadas no navegador. Na versão com servidor, o login, as senhas e as permissões são protegidos no banco de dados."));
  }
  function tabSalas(body) {
    function form(rm) {
      Med.dialog(rm ? "Editar sala" : "Nova sala", function (b, close) {
        var name = Med.input({ value: rm ? rm.name : "" }), kind = Med.select(["Consultório", "Exames", "Procedimentos", "Outra"], rm ? rm.kind : "Consultório"), unit = Med.select(U.UNITS.filter(function (x) { return x.modality === "presencial"; }).map(function (x) { return [x.id, x.label]; }), rm ? rm.unit : "salvador"), note = Med.input({ value: rm ? rm.note : "", placeholder: "Ex.: Uso principal da Dra. Aline" }), act = Med.select([[true, "Em uso"], [false, "Desativada"]], rm ? rm.active : true);
        b.appendChild(h("div", { class: "m-form2" }, Med.field("Nome", name, null, "m-span2"), Med.field("Tipo", kind), Med.field("Cidade", unit), Med.field("Observação", note, null, "m-span2"), Med.field("Situação", act)));
        b.appendChild(h("div", { class: "m-modal__actions" }, btn("Cancelar", { onclick: close }), btn("Salvar", { cls: "m-btn--primary", onclick: function () { try { D.saveRoom({ id: rm && rm.id, name: name.value, kind: kind.value, unit: unit.value, note: note.value, active: act.value === "true" }, Med.user); Med.toast("Sala salva."); close(); Med.refresh(); } catch (e) { Med.err(e); } } })));
      });
    }
    body.appendChild(Med.card("Salas do consultório", Med.table([
      { label: "Sala", cell: function (x) { return h("div", { class: "m-pt" }, h("b", null, x.name), h("small", null, x.note || "")); } }, { label: "Tipo", cell: function (x) { return x.kind; } }, { label: "Cidade", cell: function (x) { return (U.unitOf(x.unit) || {}).label || ""; } },
      { label: "Situação", cell: function (x) { return Med.chip(x.active ? "Em uso" : "Desativada", x.active ? "done" : "mute"); } }, { label: "", cell: function (x) { return btn("Editar", { cls: "m-btn--xs", onclick: function () { form(x); } }); } }
    ], D.rooms(true), { label: "Salas" }), { sub: "As reservas e a sublocação são feitas na seção Salas.", actions: btn("Nova sala", { cls: "m-btn--xs m-btn--primary", icon: "plus", onclick: function () { form(null); } }) }));
  }
  function tabAgenda(body, token) {
    return A.getSettings().then(function (res) {
      var s = res.settings, inputs = {}, units = U.UNITS, wds = [[1, "Seg"], [2, "Ter"], [3, "Qua"], [4, "Qui"], [5, "Sex"], [6, "Sáb"]];
      var hor = Med.input({ type: "number", min: "7", max: "180", value: s.horizon_days }), not = Med.input({ type: "number", min: "0", max: "30", value: s.min_notice_days });
      var blocks = h("div");
      var det = units.map(function (u) {
        var rows = wds.map(function (w) { var el = Med.input({ value: ((s.slots[u.id] || {})[w[0]] || []).join(", "), placeholder: "—" }); el.setAttribute("aria-label", u.label + ", " + w[1]); inputs[u.id + ":" + w[0]] = el; return h("div", { class: "m-slotrow" }, h("span", null, w[1]), el); });
        var n = Object.keys(s.slots[u.id] || {}).filter(function (k) { return (s.slots[u.id][k] || []).length; }).length;
        return h("details", { class: "m-details", open: n > 0 }, h("summary", null, h("b", null, u.label), h("small", null, n ? Med.plural(n, "dia com horários", "dias com horários") : "sem horários abertos")), h("div", { class: "m-slotgrid" }, rows));
      });
      function drawBlocks() { blocks.innerHTML = ""; var bl = res.blocked || []; blocks.appendChild(bl.length ? h("ul", { class: "m-list" }, bl.map(function (x) { return h("li", null, h("div", null, h("b", null, U.fmtLongCap(x.date)), h("small", null, x.reason || "Sem motivo informado")), h("div", { class: "m-list__act" }, btn("Remover", { cls: "m-btn--xs", onclick: function () { A.removeBlocked(x.date).then(function () { res.blocked = bl.filter(function (y) { return y.date !== x.date; }); drawBlocks(); }).catch(Med.err); } }))); })) : h("p", { class: "m-note m-note--flat" }, "Nenhum dia bloqueado.")); }
      var bd = Med.input({ type: "date", min: U.todayISO() }), br = Med.input({ placeholder: "Motivo (opcional)" });
      drawBlocks();
      body.appendChild(h("div", { class: "m-grid2 m-grid2--wide" },
        Med.card("Horários do agendamento online", h("div", null, h("p", { class: "m-note m-note--flat" }, "Valem para os pedidos feitos pelo site na agenda da Dra. Aline. Separe os horários por vírgula, como 08:30, 10:30."), det, h("div", { class: "m-form2" }, Med.field("Abrir agenda com até (dias)", hor), Med.field("Antecedência mínima (dias)", not)), h("div", { class: "m-modal__actions" }, btn("Salvar horários", { cls: "m-btn--primary", icon: "check", onclick: function () {
          var slots = {}, bad = false; units.forEach(function (u) { slots[u.id] = {}; wds.forEach(function (w) { var v = inputs[u.id + ":" + w[0]].value.split(/[,;\s]+/).filter(Boolean); v.forEach(function (t) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) bad = true; }); if (v.length) slots[u.id][w[0]] = v.sort(); }); });
          if (bad) { Med.toast("Use horários no formato 08:30, separados por vírgula.", "err"); return; }
          A.saveSettings({ slots: slots, horizon_days: +hor.value || 60, min_notice_days: +not.value || 0 }).then(function () { Med.toast("Horários salvos."); }).catch(Med.err);
        } })))),
        Med.card("Dias bloqueados", h("div", null, blocks, h("div", { class: "m-form2" }, Med.field("Data", bd), Med.field("Motivo", br)), h("div", { class: "m-modal__actions" }, btn("Bloquear dia", { cls: "m-btn--xs", icon: "plus", onclick: function () { if (!bd.value) { Med.toast("Escolha a data.", "err"); return; } A.addBlocked(bd.value, br.value).then(function () { (res.blocked = res.blocked || []).push({ date: bd.value, reason: br.value }); res.blocked.sort(function (a, b) { return a.date.localeCompare(b.date); }); bd.value = ""; br.value = ""; drawBlocks(); Med.toast("Dia bloqueado."); }).catch(Med.err); } }))), { sub: "Feriados, viagens e congressos." })));
    });
  }
  function tabAtividade(body) {
    return A.listAudit().then(function (list) {
      body.appendChild(Med.card("Registro de atividade", list.length ? Med.table([{ label: "Quando", cell: function (x) { return Med.dt(x.at); } }, { label: "Quem", cell: function (x) { return x.actor_name; } }, { label: "O que fez", cell: function (x) { return x.action + (x.detail ? " · " + x.detail : ""); } }], list.slice(0, 100), { label: "Atividade" }) : Med.empty("Sem registros ainda.", "shield-lock"), { sub: "Entradas no sistema, aberturas de ficha e de prontuário, e alterações. Mostra os últimos 100 registros." }));
    });
  }
  function tabDemo(body) {
    if (Med.can("finance")) body.appendChild(Med.card("Simular a meia-noite", h("div", { class: "m-stack m-stack--tight" }, h("p", null, "Em uso real, o sistema encerra sozinho, à meia-noite, o caixa de todo dia que ninguém fechou, e a Dra. Aline recebe o aviso para conferir. Aqui na demonstração você pode ver como fica sem esperar a virada do dia: o caixa de hoje é encerrado agora pelo sistema."), btn("Simular o fechamento automático de hoje", { icon: "lock", onclick: function () { var made = D.autoClose({ force: true }); Med.toast(made.length ? "Caixa de hoje encerrado automaticamente. A médica titular vê o aviso para conferir." : "Nada a encerrar: hoje já está fechado ou não tem lançamentos."); Med.navBadge("financeiro", Med.profile() === "titular" ? D.pendingReviews().length : 0); } })), { sub: "Somente na demonstração" }));
    body.appendChild(Med.card("Dados de demonstração", h("div", null, h("p", null, "Todos os pacientes, consultas, reservas e lançamentos desta área são fictícios e ficam apenas neste navegador. Você pode devolvê-los ao estado inicial a qualquer momento."), btn("Redefinir demonstração", { cls: "m-btn--danger", icon: "refresh", onclick: function () { Med.confirm("Redefinir a demonstração?", "Tudo o que foi criado ou alterado volta ao estado inicial. Você será levado(a) à tela de entrada.", function () { D.reset(); (A.resetDemo ? A.resetDemo() : Promise.resolve()).then(function () { Med.signOut("Demonstração redefinida."); }); }, "Redefinir", true); } }))));
  }
})();
