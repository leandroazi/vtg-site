/* Mapa de sintomas: seis perguntas, resultado por áreas e resumo para o agendamento. Informativo, sem diagnóstico. */
(function () {
  "use strict";
  var form = document.querySelector("[data-quiz]");
  if (!form) return;
  var card = form.closest(".quiz__card");
  var steps = [].slice.call(form.querySelectorAll(".qstep"));
  var bar = form.querySelector("[data-quiz-bar]");
  var msg = form.querySelector("[data-quiz-msg]");
  var back = form.querySelector("[data-quiz-back]");
  var next = form.querySelector("[data-quiz-next]");
  var nextLabel = form.querySelector("[data-quiz-next-label]");
  var result = card.querySelector("[data-quiz-result]");
  var alertBox = result.querySelector("[data-quiz-alert]");
  var areasBox = result.querySelector("[data-quiz-areas]");
  var summaryEl = result.querySelector("[data-quiz-summary]");
  var store = window.AlineAPI && window.AlineAPI.util.qstore;
  var cur = 0;

  function say(t) { msg.textContent = t || ""; msg.hidden = !t; }

  function show(n) {
    cur = n;
    steps.forEach(function (s, k) { s.hidden = k !== n; });
    bar.style.width = Math.round((n / steps.length) * 100) + "%";
    back.hidden = n === 0;
    nextLabel.textContent = n === steps.length - 1 ? "Ver o meu mapa" : "Continuar";
    say("");
  }

  function checked(step) { return [].slice.call(step.querySelectorAll("input:checked")); }

  /* regras de seleção: no máximo três queixas; "Nenhum destes" exclui os demais */
  form.addEventListener("change", function (e) {
    var t = e.target;
    if (!t || t.type !== "checkbox") return;
    var step = t.closest(".qstep");
    var max = parseInt(step.getAttribute("data-max") || "0", 10);
    if (max && checked(step).length > max) { t.checked = false; say("Escolha até " + max + " opções."); return; }
    if (step.hasAttribute("data-red")) {
      var isNone = t.getAttribute("data-score") === "none";
      [].slice.call(step.querySelectorAll("input")).forEach(function (i) {
        if (i === t) return;
        var none = i.getAttribute("data-score") === "none";
        if (t.checked && ((isNone && !none) || (!isNone && none))) i.checked = false;
      });
    }
    say("");
  });

  next.addEventListener("click", function () {
    if (!checked(steps[cur]).length) { say("Escolha ao menos uma opção para continuar."); return; }
    if (cur < steps.length - 1) { show(cur + 1); steps[cur].querySelector("input").focus({ preventScroll: true }); }
    else finish();
  });
  back.addEventListener("click", function () { if (cur > 0) show(cur - 1); });

  function compute() {
    var scores = {}, red = [], parts = [];
    steps.forEach(function (st) {
      var ch = checked(st), labels = ch.map(function (c) { return c.value; });
      if (st.hasAttribute("data-red")) {
        red = ch.filter(function (c) { return c.getAttribute("data-score") === "!"; }).map(function (c) { return c.value; });
        parts.push("sinais de alerta: " + (red.length ? red.join(" / ").toLowerCase() : "nenhum"));
      } else {
        parts.push(st.getAttribute("data-short") + ": " + labels.join(" / ").toLowerCase());
      }
      ch.forEach(function (c) {
        (c.getAttribute("data-score") || "").split(",").forEach(function (p) {
          var kv = p.split(":");
          if (kv.length === 2 && /^\d+$/.test(kv[1])) scores[kv[0]] = (scores[kv[0]] || 0) + parseInt(kv[1], 10);
        });
      });
    });
    var keys = Object.keys(scores).filter(function (k) { return scores[k] >= 2; }).sort(function (a, b) { return scores[b] - scores[a]; }).slice(0, 2);
    return { keys: keys, red: red, summary: "Mapa de sintomas: " + parts.join("; ") + "." };
  }

  function finish() {
    var r = compute();
    areasBox.textContent = "";
    if (r.keys.length) {
      r.keys.forEach(function (k) {
        var tpl = card.querySelector('template[data-area="' + k + '"]');
        if (tpl) areasBox.appendChild(tpl.content.cloneNode(true));
      });
    } else {
      var p = document.createElement("p");
      p.textContent = "Pelo que você marcou, o melhor caminho é uma conversa com calma sobre a sua história. É dela que parte a investigação, e cada caso pede um plano próprio.";
      areasBox.appendChild(p);
    }
    alertBox.hidden = !r.red.length;
    summaryEl.textContent = r.summary;
    if (store) store.set({ summary: r.summary, areas: r.keys, red: r.red.length > 0, at: Date.now() });
    form.hidden = true;
    result.hidden = false;
    result.focus({ preventScroll: true });
    result.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  result.querySelector("[data-quiz-restart]").addEventListener("click", function () {
    form.reset();
    if (store) store.del();
    result.hidden = true;
    form.hidden = false;
    show(0);
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  show(0);
})();
