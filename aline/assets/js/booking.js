/* Agendamento: próximas datas na home e calendário + formulário na página agendar.html. */
(function () {
  "use strict";
  var A = window.AlineAPI;
  if (!A) return;
  var U = A.util;
  var MON3 = U.MONTHS.map(function (m) { return m.slice(0, 3); });

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function timesText(list) { return list.map(U.fmtTime).join(" · "); }

  var UNITS = U.UNITS;
  function unitParam() { var v = new URLSearchParams(window.location.search).get("local") || ""; return U.unitOf(v) ? v : "salvador"; }
  function nextDates(sch, unit, today, max) {
    var out = [], d = today, guard = 0;
    while (out.length < max && guard++ < sch.horizon_days + 2) {
      d = U.addDays(d, 1);
      var f = U.freeSlots(sch, d, today, unit);
      if (f.length) out.push({ date: d, slots: f });
    }
    return out;
  }
  /* seletor de local: Salvador, São Paulo, Aracaju e Online; quem não tem datas mostra "em breve" */
  function renderUnits(box, sch, current, today, onPick) {
    box.textContent = "";
    UNITS.forEach(function (u) {
      var has = nextDates(sch, u.id, today, 1).length > 0;
      var b = el("button", "unit" + (has ? "" : " unit--soon"));
      b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("data-unit", u.id);
      b.setAttribute("aria-checked", String(u.id === current));
      b.appendChild(el("b", "unit__name", u.label));
      b.appendChild(el("span", "unit__sub", has ? u.short : "Sem datas por enquanto"));
      b.addEventListener("click", function () { onPick(u.id); });
      box.appendChild(b);
    });
  }
  /* setas do teclado entre as opções de local */
  document.addEventListener("keydown", function (e) {
    var b = e.target.closest && e.target.closest(".unit");
    if (!b) return;
    var k = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0);
    if (!k) return;
    e.preventDefault();
    var box = b.parentNode, all = [].slice.call(box.children), id = all[(all.indexOf(b) + k + all.length) % all.length].getAttribute("data-unit");
    box.querySelector('.unit[data-unit="' + id + '"]').click();
    var again = box.querySelector('.unit[data-unit="' + id + '"]'); if (again) again.focus();
  });
  /* convite quando ainda não há datas na praça */
  function soonNote(unit, waBase) {
    var u = U.unitOf(unit), p = el("p", "units__soon");
    p.appendChild(document.createTextNode("Ainda não abri datas em " + u.label + ". Se quiser, avise a equipe e você será lembrado(a) quando a agenda abrir. "));
    var a = el("a", "units__soon-link", "Avisar pelo WhatsApp");
    var txt = "Olá! Tenho interesse em consulta presencial em " + u.label + ". Podem me avisar quando houver datas?";
    a.href = (waBase || "https://wa.me/").split("?")[0] + "?text=" + encodeURIComponent(txt);
    a.target = "_blank"; a.rel = "noopener";
    p.appendChild(a);
    return p;
  }

  /* ---------- próximas datas (home e contato): cartões que levam direto ao calendário ---------- */
  var teaser = document.querySelector("[data-next-dates]");
  if (teaser) {
    var unitsBox = document.querySelector("[data-units-home]");
    var waBase = unitsBox ? unitsBox.getAttribute("data-wa") : "";
    A.getSchedule().then(function (sch) {
      var today = U.todayISO(), cur = "salvador";
      function draw() {
        if (unitsBox) renderUnits(unitsBox, sch, cur, today, function (id) { cur = id; draw(); });
        var out = nextDates(sch, cur, today, 6);
        teaser.textContent = "";
        if (!out.length) { teaser.appendChild(soonNote(cur, waBase)); return; }
        out.forEach(function (o) {
          var p = o.date.split("-"), wd = U.cap(U.DAYS[U.weekday(o.date)].replace("-feira", ""));
          var card = el("div", "date-card");
          var head = el("a", "date-card__head");
          head.href = "agendar.html?data=" + o.date + "&local=" + cur;
          head.setAttribute("aria-label", "Escolher " + U.fmtLong(o.date));
          head.appendChild(el("span", "date-card__wd", wd));
          head.appendChild(el("b", "date-card__day", String(parseInt(p[2], 10))));
          head.appendChild(el("span", "date-card__mon", U.MONTHS[parseInt(p[1], 10) - 1]));
          card.appendChild(head);
          var times = el("div", "date-card__times");
          o.slots.slice(0, 4).forEach(function (t) {
            var a = el("a", "date-time", U.fmtTime(t));
            a.href = "agendar.html?data=" + o.date + "&hora=" + encodeURIComponent(t) + "&local=" + cur;
            a.setAttribute("aria-label", U.fmtLong(o.date) + ", " + U.fmtTime(t));
            times.appendChild(a);
          });
          if (o.slots.length > 4) times.appendChild(el("span", "date-card__more", "+" + (o.slots.length - 4)));
          card.appendChild(times);
          teaser.appendChild(card);
        });
      }
      draw();
    }).catch(function () { /* mantém o texto padrão */ });
  }

  /* ---------- página de agendamento ---------- */
  var cal = document.querySelector("[data-cal]");
  if (!cal) return;

  var body = cal.querySelector("[data-cal-body]");
  var title = cal.querySelector("[data-cal-title]");
  var prev = cal.querySelector("[data-cal-prev]");
  var nextBtn = cal.querySelector("[data-cal-next]");
  var emptyMsg = document.querySelector("[data-cal-empty]");
  var slotsBox = document.querySelector("[data-slots]");
  var slotsTitle = document.querySelector("[data-slots-title]");
  var slotsList = document.querySelector("[data-slots-list]");
  var slotsPh = document.querySelector("[data-slots-ph]");
  var goForm = document.querySelector("[data-go-form]");
  var needEl = document.querySelector("[data-need]");
  function setGo(on) { goForm.disabled = !on; if (needEl) needEl.hidden = on; }
  var backCal = document.querySelector("[data-back-cal]");
  var form = document.querySelector("[data-form]");
  var formErr = document.querySelector("[data-form-error]");
  var panels = [].slice.call(document.querySelectorAll("[data-step]"));
  var stepperItems = [].slice.call(document.querySelectorAll("[data-stepper-item]"));
  var sumDate = document.querySelector("[data-sum-date]"), sumTime = document.querySelector("[data-sum-time]"), sumMod = document.querySelector("[data-sum-mod]");
  var quizBox = document.querySelector("[data-quiz-box]");

  var S = { sch: null, today: U.todayISO(), y: 0, m: 0, date: null, time: null, unit: unitParam() };
  var unitsEl = document.querySelector("[data-units]");
  var waBaseBook = unitsEl ? unitsEl.getAttribute("data-wa") : "";
  function unitText() { return U.unitOf(S.unit).text; }

  var banner = document.querySelector("[data-demo-banner]");
  if (banner && A.mode === "demo") banner.hidden = false;

  function goStep(n) {
    document.documentElement.setAttribute("data-book-step", String(n));
    panels.forEach(function (p) { p.hidden = p.getAttribute("data-step") !== String(n); });
    stepperItems.forEach(function (it) {
      var k = parseInt(it.getAttribute("data-stepper-item"), 10);
      it.classList.toggle("is-current", k === n);
      it.classList.toggle("is-done", k < n);
      if (k === n) it.setAttribute("aria-current", "step"); else it.removeAttribute("aria-current");
    });
    var panel = document.querySelector('[data-step="' + n + '"]');
    var hd = panel.querySelector("h2");
    if (hd) { hd.setAttribute("tabindex", "-1"); hd.focus({ preventScroll: true }); }
    document.getElementById("agendamento").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function updateSummary() {
    sumDate.textContent = S.date ? U.fmtLongCap(S.date) : "Escolha uma data";
    sumTime.textContent = S.time ? U.fmtTime(S.time) : "-";
    sumMod.textContent = unitText();
  }

  /* ---------- calendário ---------- */
  function monthBounds() {
    var t = S.today, last = U.addDays(t, S.sch.horizon_days);
    return { minY: +t.slice(0, 4), minM: +t.slice(5, 7) - 1, maxY: +last.slice(0, 4), maxM: +last.slice(5, 7) - 1 };
  }

  function renderCal() {
    var sch = S.sch, y = S.y, m = S.m, b = monthBounds();
    title.textContent = U.MONTHS[m].charAt(0).toUpperCase() + U.MONTHS[m].slice(1) + " de " + y;
    prev.disabled = (y === b.minY && m <= b.minM) || y < b.minY;
    nextBtn.disabled = (y === b.maxY && m >= b.maxM) || y > b.maxY;
    var first = new Date(Date.UTC(y, m, 1)).getUTCDay(), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    body.textContent = "";
    var tr = null, any = false;
    for (var i = 0; i < first + days; i++) {
      if (i % 7 === 0) { tr = document.createElement("tr"); body.appendChild(tr); }
      var td = document.createElement("td");
      if (i >= first) {
        var dn = i - first + 1, iso = y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + dn).slice(-2);
        var free = U.freeSlots(sch, iso, S.today, S.unit);
        if (free.length) {
          any = true;
          var btn = el("button", "cal__cell", String(dn));
          btn.type = "button";
          btn.setAttribute("data-date", iso);
          btn.setAttribute("aria-pressed", String(S.date === iso));
          btn.setAttribute("aria-label", U.fmtLong(iso) + ", com horários livres");
          if (iso === S.today) btn.classList.add("is-today");
          td.appendChild(btn);
        } else {
          var sp = el("span", "cal__cell", String(dn));
          sp.setAttribute("aria-hidden", "true");
          if (iso === S.today) sp.classList.add("is-today");
          td.appendChild(sp);
        }
      }
      tr.appendChild(td);
    }
    while (tr && tr.children.length < 7) tr.appendChild(document.createElement("td"));
    var anyAtAll = nextDates(sch, S.unit, S.today, 1).length > 0;
    emptyMsg.textContent = "";
    if (!anyAtAll) { emptyMsg.appendChild(soonNote(S.unit, waBaseBook)); }
    else emptyMsg.textContent = "Não há datas livres neste mês. Veja o mês seguinte ou chame a equipe pelo WhatsApp.";
    emptyMsg.hidden = any;
  }

  body.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-date]");
    if (b) selectDate(b.getAttribute("data-date"), true);
  });
  body.addEventListener("keydown", function (e) {
    var b = e.target.closest("button[data-date]");
    if (!b) return;
    var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    var all = [].slice.call(body.querySelectorAll("button[data-date]")), d = b.getAttribute("data-date"), t = U.addDays(d, step);
    var target = body.querySelector('button[data-date="' + t + '"]');
    if (!target) { // anda até a próxima data livre na direção pedida
      var idx = all.indexOf(b) + (step < 0 ? -1 : 1);
      target = all[idx];
    }
    if (target) { e.preventDefault(); target.focus(); }
  });
  prev.addEventListener("click", function () { S.m--; if (S.m < 0) { S.m = 11; S.y--; } renderCal(); });
  nextBtn.addEventListener("click", function () { S.m++; if (S.m > 11) { S.m = 0; S.y++; } renderCal(); });

  function selectDate(iso, focusSlots) {
    S.date = iso; S.time = null;
    S.y = +iso.slice(0, 4); S.m = +iso.slice(5, 7) - 1;
    renderCal();
    var free = U.freeSlots(S.sch, iso, S.today, S.unit);
    slotsTitle.textContent = "Horários em " + U.fmtLong(iso);
    slotsList.textContent = "";
    free.forEach(function (t) {
      var s = el("button", "slot", U.fmtTime(t));
      s.type = "button"; s.setAttribute("role", "radio"); s.setAttribute("aria-checked", "false"); s.setAttribute("data-time", t);
      slotsList.appendChild(s);
    });
    slotsBox.hidden = false;
    if (slotsPh) slotsPh.hidden = true;
    setGo(false);
    updateSummary();
    if (focusSlots) { var f = slotsList.querySelector(".slot"); if (f) f.focus({ preventScroll: true }); slotsBox.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  }

  slotsList.addEventListener("click", function (e) {
    var s = e.target.closest(".slot");
    if (!s) return;
    S.time = s.getAttribute("data-time");
    [].slice.call(slotsList.children).forEach(function (c) { c.setAttribute("aria-checked", String(c === s)); });
    setGo(true);
    updateSummary();
  });
  slotsList.addEventListener("keydown", function (e) {
    var k = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0);
    if (!k) return;
    var all = [].slice.call(slotsList.children), i = all.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    var n = all[(i + k + all.length) % all.length]; n.focus(); n.click();
  });

  /* escolha do local: muda a agenda, então a data e o horário voltam a ser escolhidos */
  function pickUnit(id, keepDate) {
    S.unit = id; S.time = null;
    var first = nextDates(S.sch, id, S.today, 1)[0];
    var ref = keepDate && S.date && U.freeSlots(S.sch, S.date, S.today, id).length ? S.date : (first ? first.date : S.today);
    S.date = null;
    S.y = +ref.slice(0, 4); S.m = +ref.slice(5, 7) - 1;
    renderUnits(unitsEl, S.sch, id, S.today, function (u) { pickUnit(u, false); });
    slotsBox.hidden = true; if (slotsPh) slotsPh.hidden = false;
    setGo(false);
    renderCal(); updateSummary();
  }

  goForm.addEventListener("click", function () { if (S.date && S.time) { goStep(2); } });
  backCal.addEventListener("click", function () { goStep(1); });

  /* ---------- formulário ---------- */
  var phoneEl = form.elements["whatsapp"];
  phoneEl.addEventListener("input", function () {
    var d = U.normPhone(phoneEl.value).slice(0, 11), o = d;
    if (d.length > 2) o = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 7) o = "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    phoneEl.value = o;
  });
  /* data de nascimento: campo próprio (digitar dd/mm/aaaa ou escolher no calendário), no lugar do seletor do navegador */
  var birthEl = null, birthOld = document.getElementById("f-nasc");
  if (birthOld && window.Med && Med.dateField) {
    birthEl = Med.dateField({ id: "f-nasc", max: S.today, birth: true });
    birthEl.querySelector("input").setAttribute("aria-describedby", "err-birth_date"); birthEl.querySelector("input").setAttribute("aria-required", "true");
    birthOld.parentNode.replaceChild(birthEl, birthOld);
    birthEl.addEventListener("change", function () { fieldErr("birth_date", ""); });
  } else if (birthOld) { birthOld.max = S.today; }

  function fieldErr(name, text) {
    var err = document.getElementById("err-" + name);
    if (!err) return;
    err.textContent = text || ""; err.hidden = !text;
    var wrap = err.closest(".field");
    if (wrap) wrap.classList.toggle("is-invalid", !!text);
    var inp = form.elements[name] || (name === "birth_date" && birthEl ? birthEl.querySelector("input") : null);
    if (inp && inp.setAttribute) { if (text) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid"); }
  }

  form.addEventListener("input", function (e) { if (e.target && e.target.name) fieldErr(e.target.name, ""); });
  form.addEventListener("change", function (e) { if (e.target && e.target.name) fieldErr(e.target.name, ""); });

  function readForm() {
    var q = U.qstore.get(), incl = document.getElementById("f-quiz");
    return {
      name: form.elements["name"].value.trim(),
      whatsapp: form.elements["whatsapp"].value,
      email: form.elements["email"].value.trim(),
      birth_date: birthEl ? birthEl.value : form.elements["birth_date"].value,
      unit: S.unit,
      modality: U.unitOf(S.unit).modality,
      first_visit: form.elements["first_visit"].value !== "nao",
      reason: form.elements["reason"].value.trim(),
      quiz_summary: (q && incl && incl.checked) ? q.summary : "",
      consent: form.elements["consent"].checked,
      website: form.elements["website"].value,
      date: S.date, time: S.time
    };
  }

  function validate(p) {
    var bad = [];
    function chk(name, cond, text) { fieldErr(name, cond ? "" : text); if (!cond) bad.push(name); }
    chk("name", p.name.length >= 5 && p.name.indexOf(" ") > 0, "Informe o nome completo.");
    var ph = U.normPhone(p.whatsapp);
    chk("whatsapp", ph.length === 10 || ph.length === 11, "Informe o WhatsApp com DDD.");
    chk("email", U.validEmail(p.email), "Informe um e-mail válido.");
    chk("birth_date", !!p.birth_date && p.birth_date <= S.today && p.birth_date >= "1900-01-01", "Informe a data de nascimento.");
    chk("consent", p.consent, "Marque a concordância para enviar o pedido.");
    return bad;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    formErr.hidden = true;
    var p = readForm(), bad = validate(p);
    if (bad.length) {
      var f = bad[0] === "birth_date" && birthEl ? birthEl : form.elements[bad[0]];
      if (f) f.focus();
      return;
    }
    preparePre();
    goStep(3);
  });

  /* ---------- pré-consulta (checklist para a anamnese) ---------- */
  var pre = document.querySelector("[data-pre]");
  var sendErr = document.querySelector("[data-send-error]");
  var quizNote = document.querySelector("[data-pre-quiznote]");
  var preReady = false;

  function preparePre() {
    var q = U.qstore.get(), incl = document.getElementById("f-quiz");
    if (quizNote) quizNote.hidden = !(q && q.summary && incl && incl.checked);
    if (preReady) return;
    preReady = true;
    // quem já disse no mapa de sintomas que nunca fez exames não precisa marcar de novo
    if (q && q.summary && /ainda n[ãa]o fiz exames/i.test(q.summary)) {
      var no = pre.querySelector('[data-pre-group="exames"] input[value="Ainda não fiz exames"]');
      if (no) no.checked = true;
    }
  }

  pre.addEventListener("change", function (e) {
    var inp = e.target, grp = inp.closest("[data-pre-group]");
    if (!grp || inp.type !== "checkbox") return;
    var ex = grp.getAttribute("data-exclusive");
    if (!ex) return;
    [].slice.call(grp.querySelectorAll("input[type=checkbox]")).forEach(function (c) {
      if (c === inp || !inp.checked) return;
      if (inp.value === ex) c.checked = false; else if (c.value === ex) c.checked = false;
    });
  });

  function preSummary() {
    var parts = [];
    [].slice.call(pre.querySelectorAll("[data-pre-group]")).forEach(function (g) {
      var vals = [].slice.call(g.querySelectorAll("input:checked")).map(function (i) { return i.value; });
      var tx = g.querySelector('input[type="text"]'), t = tx ? tx.value.trim() : "";
      if (t) vals.push(g.getAttribute("data-short") === "medicamentos" ? "citados: " + t : t);
      if (vals.length) parts.push(g.getAttribute("data-short") + ": " + vals.join(", "));
    });
    var obs = pre.elements["obs"].value.trim();
    if (obs) parts.push("observações: " + obs);
    var out = parts.join("; ");
    return parts.length ? "Pré-consulta: " + out + (/[.!?]$/.test(out) ? "" : ".") : "";
  }

  document.querySelector("[data-back-form]").addEventListener("click", function () { goStep(2); });
  pre.addEventListener("submit", function (e) { e.preventDefault(); send(false); });
  document.querySelector("[data-send-skip]").addEventListener("click", function () { send(true); });

  function send(skip) {
    sendErr.hidden = true;
    var p = readForm();
    if (validate(p).length) { goStep(2); return; }
    var extra = skip ? "" : preSummary();
    p.quiz_summary = [p.quiz_summary, extra].filter(Boolean).join("\n").slice(0, 3000);
    var btns = [].slice.call(pre.querySelectorAll("button")), main = pre.querySelector("[data-send]"), old = main.innerHTML;
    btns.forEach(function (b) { b.disabled = true; });
    main.textContent = "Enviando…";
    A.requestAppointment(p).then(function (r) {
      U.qstore.del();
      showConfirm(r, p);
    }).catch(function (err) {
      var msg = U.errMsg(err), code = (err && (err.code || err.message)) || "";
      if (String(code).indexOf("slot_unavailable") > -1) {
        A.getSchedule().then(function (sch) { S.sch = sch; S.time = null; selectDate(S.date, false); goStep(1); setGo(false); alertSlot(msg); });
      } else { sendErr.textContent = msg; sendErr.hidden = false; }
    }).then(function () { btns.forEach(function (b) { b.disabled = false; }); main.innerHTML = old; });
  }

  function alertSlot(msg) {
    var p = document.querySelector("[data-slot-msg]");
    if (!p) { p = el("p", "book__empty"); p.setAttribute("data-slot-msg", ""); p.setAttribute("role", "alert"); slotsBox.insertBefore(p, slotsBox.firstChild); }
    p.textContent = msg;
  }

  function showConfirm(r, p) {
    var c = document.querySelector('[data-step="4"]');
    var u = U.unitOf(p.unit);
    c.querySelector("[data-c-name]").textContent = p.name.split(" ")[0];
    c.querySelector("[data-c-proto]").textContent = r.protocol;
    c.querySelector("[data-c-date]").textContent = U.fmtLong(p.date);
    c.querySelector("[data-c-time]").textContent = U.fmtTime(p.time);
    c.querySelector("[data-c-mod]").textContent = u.text;
    var wa = c.querySelector("[data-c-wa]");
    var text = "Olá! Fiz um pedido de consulta pelo site (protocolo " + r.protocol + ") para " + U.fmtLong(p.date) + ", às " + U.fmtTime(p.time) + " (" + u.ask.toLowerCase() + "). Meu nome é " + p.name + ".";
    wa.href = wa.href.split("?")[0] + "?text=" + encodeURIComponent(text);
    fillRemind(c, { date: p.date, time: p.time, unit: p.unit, modality: u.modality, protocol: r.protocol, confirmed: false, name: p.name }, p);
    goStep(4);
  }

  /* lembrete na agenda (hoje só o Google Agenda; Outlook e .ics voltam pela opção "calendars" do config.js).
     O envio por WhatsApp e e-mail é automático (feito pelo sistema), por isso não há botões de envio aqui. */
  var CAL_LABEL = { google: "Google Agenda", outlook: "Outlook", ics: "Apple e outros (.ics)" };
  function fillRemind(c, ev, p) {
    var box = c.querySelector("[data-remind]");
    if (!box) return;
    var a = U.agenda(ev), btns = box.querySelector("[data-remind-btns]");
    btns.textContent = "";
    U.calendars.forEach(function (k, i) {
      if (!CAL_LABEL[k]) return;
      var cls = "btn" + (i === 0 ? " btn--primary" : "");
      if (k === "ics") {
        var b = el("button", cls, CAL_LABEL[k]); b.type = "button";
        b.addEventListener("click", function () {
          var blob = new Blob([a.ics], { type: "text/calendar;charset=utf-8" }), url = URL.createObjectURL(blob), l = document.createElement("a");
          l.href = url; l.download = a.icsName; document.body.appendChild(l); l.click(); document.body.removeChild(l);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
        });
        btns.appendChild(b);
      } else {
        var l2 = el("a", cls, CAL_LABEL[k]); l2.href = a[k]; l2.target = "_blank"; l2.rel = "noopener";
        btns.appendChild(l2);
      }
    });
    var on = box.querySelector("[data-remind-online]");
    if (on) {
      on.hidden = !a.online;
      on.textContent = a.online ? (a.onlineLink ? "Link da consulta online: " + a.onlineLink : "O link da consulta online é enviado pela equipe, junto com a confirmação.") : "";
    }
    var demo = box.querySelector("[data-remind-demo]");
    if (demo) demo.hidden = A.mode !== "demo";
    var tst = box.querySelector("[data-demo-test]");
    if (tst) tst.hidden = A.mode !== "demo";
  }

  /* ---------- resumo do mapa de sintomas ---------- */
  var q = U.qstore.get();
  if (q && q.summary && quizBox) {
    quizBox.hidden = false;
    quizBox.querySelector("[data-quiz-text]").textContent = q.summary;
  }

  /* ---------- início ---------- */
  A.getSchedule().then(function (sch) {
    S.sch = sch;
    var want = (new URLSearchParams(window.location.search).get("data") || "");
    var start = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(want) && U.freeSlots(sch, want, S.today, S.unit).length) start = want;
    if (!start) { var f1 = nextDates(sch, S.unit, S.today, 1)[0]; if (f1) start = f1.date; }
    if (unitsEl) renderUnits(unitsEl, sch, S.unit, S.today, function (u) { pickUnit(u, true); });
    var ref = start || S.today;
    S.y = +ref.slice(0, 4); S.m = +ref.slice(5, 7) - 1;
    if (start && want === start) {
      selectDate(start, false);
      var hora = new URLSearchParams(window.location.search).get("hora") || "";
      if (/^\d{2}:\d{2}$/.test(hora)) {
        var pre = slotsList.querySelector('.slot[data-time="' + hora + '"]');
        if (pre) pre.click();
      }
    } else renderCal();
    updateSummary();
  }).catch(function (err) {
    body.textContent = "";
    emptyMsg.textContent = "Não foi possível carregar as datas agora. Chame a equipe pelo WhatsApp para agendar.";
    emptyMsg.hidden = false;
    prev.disabled = true; nextBtn.disabled = true;
  });
})();
