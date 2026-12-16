/* Dra. Aline Souza: comportamento mínimo do site (menu no celular e seletor de sintomas). */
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
})();
