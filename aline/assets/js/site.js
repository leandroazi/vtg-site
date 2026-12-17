/* Dra. Aline Souza: comportamento mínimo do site (menu no celular, seletor de sintomas e de condições). */
(function () {
  "use strict";

  /* Menu no celular */
  var toggle = document.querySelector(".nav__toggle");
  var menu = document.getElementById("menu");
  function fechaMenu() {
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Abrir menu");
    menu.classList.remove("is-open");
  }
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      var aberto = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!aberto));
      toggle.setAttribute("aria-label", aberto ? "Abrir menu" : "Fechar menu");
      menu.classList.toggle("is-open", !aberto);
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) fechaMenu();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { fechaMenu(); toggle.focus(); }
    });
  }

  /* Seletor de sintomas: sem JavaScript, todos os painéis ficam visíveis e os itens viram âncoras. */
  var sym = document.querySelector("[data-sym]");
  if (sym) {
    var itens = Array.prototype.slice.call(sym.querySelectorAll(".sym__item"));
    var paineis = Array.prototype.slice.call(sym.querySelectorAll(".sym__panel"));
    var mostra = function (id) {
      itens.forEach(function (a) { a.setAttribute("aria-current", String(a.getAttribute("data-target") === id)); });
      paineis.forEach(function (p) { p.hidden = p.id !== id; });
    };
    itens.forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        mostra(a.getAttribute("data-target"));
        if (window.matchMedia("(max-width: 860px)").matches) {
          var alvo = document.getElementById(a.getAttribute("data-target"));
          if (alvo) alvo.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });
    mostra(paineis[0].id);
  }
  /* Condições (início): cartões + painel. Sem JavaScript, todos os painéis ficam abertos, um abaixo do outro. */
  var conds = document.querySelector("[data-conds]");
  if (conds) {
    var abas = Array.prototype.slice.call(conds.querySelectorAll('[role="tab"]'));
    var paineisC = Array.prototype.slice.call(conds.querySelectorAll('[role="tabpanel"]'));
    var faixa = conds.querySelector("[data-conds-tabs]");
    var atual = function () {
      for (var k = 0; k < abas.length; k++) if (abas[k].getAttribute("aria-selected") === "true") return k;
      return 0;
    };
    var escolhe = function (i, foco) {
      i = (i + abas.length) % abas.length;
      abas.forEach(function (t, k) {
        t.setAttribute("aria-selected", String(k === i));
        t.tabIndex = k === i ? 0 : -1;
      });
      paineisC.forEach(function (p, k) { p.hidden = k !== i; });
      var t = abas[i];
      if (foco) t.focus({ preventScroll: true });
      /* no celular a faixa rola para o lado: centraliza o cartão escolhido sem mover a página */
      if (faixa && faixa.scrollWidth > faixa.clientWidth + 2) {
        faixa.scrollTo({ left: t.offsetLeft - (faixa.clientWidth - t.offsetWidth) / 2, behavior: "smooth" });
      }
    };
    abas.forEach(function (t, k) {
      t.addEventListener("click", function () { escolhe(k, false); });
      t.addEventListener("keydown", function (e) {
        var d = 0;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") d = 1;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") d = -1;
        else if (e.key === "Home") { e.preventDefault(); escolhe(0, true); return; }
        else if (e.key === "End") { e.preventDefault(); escolhe(abas.length - 1, true); return; }
        if (d) { e.preventDefault(); escolhe(k + d, true); }
      });
    });
    Array.prototype.forEach.call(conds.querySelectorAll("[data-cond-prev]"), function (b) {
      b.addEventListener("click", function () { escolhe(atual() - 1, false); });
    });
    Array.prototype.forEach.call(conds.querySelectorAll("[data-cond-next]"), function (b) {
      b.addEventListener("click", function () { escolhe(atual() + 1, false); });
    });
    escolhe(0, false);
  }
})();
